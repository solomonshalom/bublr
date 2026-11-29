// Stand-in for the groq-sdk package: returns a scripted moderation verdict.
// Podcast tests can also script chat answers (setChatResponder) and Whisper
// transcriptions (setTranscriber); by default nothing changes.
export const calls = []
let verdict = { shouldUnpublish: false, reason: '', category: 'none' }
let chatResponder = null
let transcriber = null

export function setModerationVerdict(next) {
  verdict = next
}

export function setChatResponder(fn) {
  chatResponder = fn
}

export function setTranscriber(fn) {
  transcriber = fn
}

export function resetGroq() {
  calls.length = 0
  verdict = { shouldUnpublish: false, reason: '', category: 'none' }
  chatResponder = null
  transcriber = null
}

export async function toFile(value, name, options = {}) {
  return { value, name, ...options }
}

export default class Groq {
  constructor(options) {
    this.options = options
    this.chat = {
      completions: {
        create: async params => {
          calls.push(params)
          if (chatResponder) return { choices: [{ message: { content: await chatResponder(params) } }] }
          return { choices: [{ message: { content: JSON.stringify(verdict) } }] }
        },
      },
    }
    this.audio = {
      transcriptions: {
        create: async params => {
          calls.push(params)
          if (!transcriber) return { text: '', segments: [] }
          return transcriber(params)
        },
      },
    }
  }
}
