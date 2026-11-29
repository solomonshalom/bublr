import { authedFetch } from './authed-fetch'

/**
 * Upload an episode's audio (or video) straight from the browser to
 * Cloudinary, with progress. Files over 20 MB go up in 6 MB chunks (each
 * retried a few times), so a long episode survives a flaky connection and
 * isn't limited by Cloudinary's 100 MB single-request cap. Signed by
 * /api/cloudinary-sign, like every other upload.
 *
 * Resolves to { url, bytes, duration, format, isAudio }.
 */

const CHUNK = 6 * 1024 * 1024
const SINGLE_MAX = 20 * 1024 * 1024

function send({ url, form, headers = {}, onProgress, signal }) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', url)
    for (const [key, value] of Object.entries(headers)) xhr.setRequestHeader(key, value)
    xhr.upload.onprogress = event => {
      if (event.lengthComputable && onProgress) onProgress(event.loaded)
    }
    xhr.onload = () => {
      let data = null
      try {
        data = JSON.parse(xhr.responseText)
      } catch (_) {
        // not JSON
      }
      if (xhr.status >= 200 && xhr.status < 300) resolve(data || {})
      else reject(Object.assign(new Error(data?.error?.message || `Upload failed (${xhr.status})`), { status: xhr.status }))
    }
    xhr.onerror = () => reject(Object.assign(new Error('The connection dropped.'), { retry: true }))
    xhr.onabort = () => reject(Object.assign(new Error('Upload cancelled.'), { cancelled: true }))
    if (signal) {
      if (signal.aborted) return xhr.abort()
      signal.addEventListener('abort', () => xhr.abort(), { once: true })
    }
    xhr.send(form)
  })
}

function friendly(error) {
  const message = String(error?.message || '')
  if (/file size too large|too large/i.test(message)) {
    return new Error('That file is bigger than Bublr’s storage allows. Export it as an MP3 (about 1 MB per minute) and try again.')
  }
  return error
}

export async function uploadEpisodeMedia(file, { onProgress, signal } = {}) {
  const signRes = await authedFetch('/api/cloudinary-sign', { method: 'POST' })
  if (!signRes.ok) throw new Error('Couldn’t start the upload. Sign in again and retry.')
  const { signature, timestamp, apiKey, cloudName, folder } = await signRes.json()
  const url = `https://api.cloudinary.com/v1_1/${cloudName}/video/upload`

  const fields = form => {
    form.append('api_key', apiKey)
    form.append('timestamp', timestamp)
    form.append('signature', signature)
    if (folder) form.append('folder', folder)
    return form
  }

  const total = file.size
  const report = loaded => onProgress && onProgress(Math.min(1, loaded / total))

  let data
  try {
    if (total <= SINGLE_MAX) {
      const form = fields(new FormData())
      form.append('file', file)
      data = await send({ url, form, onProgress: report, signal })
    } else {
      const uploadId = `bublr-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
      for (let start = 0; start < total; start += CHUNK) {
        const end = Math.min(total, start + CHUNK)
        const form = fields(new FormData())
        form.append('file', file.slice(start, end), file.name)
        let attempt = 0
        for (;;) {
          try {
            data = await send({
              url,
              form,
              headers: { 'X-Unique-Upload-Id': uploadId, 'Content-Range': `bytes ${start}-${end - 1}/${total}` },
              onProgress: loaded => report(start + loaded),
              signal,
            })
            break
          } catch (error) {
            if (error.cancelled || attempt >= 3 || (!error.retry && error.status && error.status < 500)) throw error
            attempt++
            await new Promise(resolve => setTimeout(resolve, 1500 * attempt))
          }
        }
      }
    }
  } catch (error) {
    throw friendly(error)
  }

  if (!data?.secure_url) throw new Error('The upload finished, but Cloudinary didn’t send the file’s address back. Try again.')
  report(total)
  return {
    url: data.secure_url,
    bytes: data.bytes || total,
    duration: Number(data.duration) || 0,
    format: data.format || '',
    isAudio: data.is_audio === true || /^audio\//.test(file.type),
  }
}

/** How long an audio file is, read by the browser itself (0 if it can't tell). */
export function readMediaDuration(src) {
  return new Promise(resolve => {
    const audio = new Audio()
    audio.preload = 'metadata'
    let settled = false
    const done = value => {
      if (settled) return
      settled = true
      audio.removeAttribute('src')
      resolve(value)
    }
    audio.onloadedmetadata = () => done(Number.isFinite(audio.duration) ? Math.round(audio.duration) : 0)
    audio.onerror = () => done(0)
    setTimeout(() => done(0), 15000)
    audio.src = src
  })
}
