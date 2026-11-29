import dns from 'dns'
import net from 'net'

/**
 * Fetch a public https URL a writer gave us (a podcast feed to import),
 * without letting it reach anything private: only https, only public IP
 * addresses (checked again on every redirect), a time limit and a size limit.
 */

const PRIVATE_V4 = [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['224.0.0.0', 4],
  ['240.0.0.0', 4],
]

function v4ToInt(ip) {
  return ip.split('.').reduce((acc, part) => (acc << 8) + Number(part), 0) >>> 0
}

export function isPrivateAddress(ip) {
  if (net.isIPv4(ip)) {
    const n = v4ToInt(ip)
    return PRIVATE_V4.some(([base, bits]) => {
      const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0
      return (n & mask) === (v4ToInt(base) & mask)
    })
  }
  if (net.isIPv6(ip)) {
    const lower = ip.toLowerCase()
    if (lower === '::' || lower === '::1') return true
    if (lower.startsWith('::ffff:')) return isPrivateAddress(lower.slice(7))
    // IPv4-compatible (::a.b.c.d) and NAT64 (64:ff9b::a.b.c.d) addresses hide an IPv4 one
    if (/^::(\d+\.){3}\d+$/.test(lower)) return isPrivateAddress(lower.slice(2))
    if (lower.startsWith('64:ff9b:')) return true
    return /^(fc|fd|fe8|fe9|fea|feb|ff|::)/.test(lower)
  }
  return true
}

let lookup = (hostname, options) => dns.promises.lookup(hostname, options)

/** Tests only: answer DNS lookups without the network. */
export function _setLookupForTesting(fn) {
  lookup = fn || ((hostname, options) => dns.promises.lookup(hostname, options))
}

async function assertPublicHost(hostname) {
  if (!hostname || hostname === 'localhost' || hostname.endsWith('.localhost') || hostname.endsWith('.internal') || hostname.endsWith('.local')) {
    throw new Error('That address isn’t public.')
  }
  if (net.isIP(hostname)) {
    if (isPrivateAddress(hostname)) throw new Error('That address isn’t public.')
    return
  }
  const records = await lookup(hostname, { all: true })
  if (!records.length || records.some(r => isPrivateAddress(r.address))) {
    throw new Error('That address isn’t public.')
  }
}

export async function safeFetchText(rawUrl, { maxBytes = 8 * 1024 * 1024, timeoutMs = 10000, maxRedirects = 4, accept = '*/*' } = {}) {
  let url
  try {
    url = new URL(String(rawUrl).trim())
  } catch (_) {
    throw new Error('That doesn’t look like a web address.')
  }
  if (url.protocol === 'http:') url.protocol = 'https:'
  if (url.protocol !== 'https:') throw new Error('Use an https:// address.')
  if (url.port && url.port !== '443') throw new Error('That address uses an unusual port.')

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    for (let hop = 0; hop <= maxRedirects; hop++) {
      await assertPublicHost(url.hostname)
      const res = await fetch(url.toString(), {
        redirect: 'manual',
        signal: controller.signal,
        headers: { 'User-Agent': 'Bublr/1.0 (podcast import; +https://bublr.life)', Accept: accept },
      })
      if (res.status >= 300 && res.status < 400 && res.headers.get('location')) {
        url = new URL(res.headers.get('location'), url)
        if (url.protocol === 'http:') url.protocol = 'https:'
        if (url.protocol !== 'https:' || (url.port && url.port !== '443')) throw new Error('That feed redirects somewhere we can’t follow.')
        continue
      }
      if (!res.ok) throw new Error(`The feed answered with an error (${res.status}).`)
      const length = Number(res.headers.get('content-length') || 0)
      if (length > maxBytes) throw new Error('That feed is too big to import.')
      const reader = res.body?.getReader?.()
      if (!reader) return await res.text()
      const chunks = []
      let total = 0
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        total += value.byteLength
        if (total > maxBytes) {
          controller.abort()
          throw new Error('That feed is too big to import.')
        }
        chunks.push(value)
      }
      return Buffer.concat(chunks.map(c => Buffer.from(c))).toString('utf8')
    }
    throw new Error('That feed redirects too many times.')
  } catch (error) {
    if (error.name === 'AbortError') throw new Error('The feed took too long to answer.')
    throw error
  } finally {
    clearTimeout(timer)
  }
}
