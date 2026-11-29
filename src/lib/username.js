import { isReservedUsername } from './reserved-usernames'

/**
 * Forgiving username handling for onboarding: whatever someone types
 * ("@Grace Smith", "grace_smith!") becomes a valid address part
 * ("grace-smith"). Same rule as the profile editor: a-z, 0-9 and dashes.
 */
export function toUsername(value) {
  return String(value || '')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim()
    .replace(/^@+/, '')
    .replace(/[\s_.]+/g, '-')
    .replace(/[^a-z0-9-]/g, '')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 30)
}

/**
 * While typing: same as toUsername, but a space (or dash) at the end becomes
 * a dash straight away, so "Grace Thompson" doesn't turn into
 * "gracethompson" one key at a time.
 */
export function toUsernameDraft(value) {
  const base = toUsername(value)
  return base && /[\s_.-]$/.test(String(value || '')) && base.length < 30 ? `${base}-` : base
}

export function usernameProblem(name) {
  if (!name) return 'Type a name for your address.'
  if (name.length < 2) return 'Make it at least 2 letters long.'
  if (!/^[a-z0-9-]+$/.test(name)) return 'Use letters, numbers and dashes.'
  if (isReservedUsername(name)) return 'That one belongs to Bublr itself. Try another.'
  return null
}

/** Free alternatives to offer when a name is taken: grace-2, grace-home… */
export function usernameAlternatives(name) {
  const base = toUsername(name).slice(0, 24) || 'me'
  return [`${base}-home`, `${base}-${new Date().getFullYear() % 100}`, ...[2, 3, 4, 5, 7, 8].map(n => `${base}${n}`)]
}
