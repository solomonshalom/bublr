/** @jsxImportSource @emotion/react */
import { css } from '@emotion/react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { CheckCircledIcon, CrossCircledIcon, ExternalLinkIcon, CopyIcon, ReloadIcon } from '@radix-ui/react-icons'

import { auth } from '../../lib/firebase'
import { authedFetch } from '../../lib/authed-fetch'
import { useI18n } from '../../lib/i18n'
import { parseDomainInput } from '../../lib/custom-domains'
import Spinner from '../spinner'

/**
 * Settings → Advanced → Custom domain. Subscribe, connect a domain (with its
 * www twin), follow the DNS records one by one (each shows what we found and
 * how to fix it), and watch it go live. While a domain isn't live yet the
 * page checks again on its own. Footer branding, the newsletter template
 * (`renderProExtras`) and billing sit underneath, as before.
 */

const POLL_FAST_MS = 15 * 1000
const POLL_SLOW_MS = 30 * 1000
const POLL_HTTPS_MS = 10 * 1000
const POLL_FAST_FOR_MS = 5 * 60 * 1000
const POLL_STOP_AFTER_MS = 30 * 60 * 1000

const SectionHeader = ({ children }) => (
  <h3
    css={css`
      font-family: 'Inter', sans-serif;
      font-size: 0.72rem;
      font-weight: 500;
      color: var(--accent-foreground);
      margin: 2rem 0 1.1rem 0;
      padding-bottom: 0.6rem;
      border-bottom: 1px dashed var(--border-dashed);
      text-transform: uppercase;
      letter-spacing: 0.09em;
    `}
  >
    {children}
  </h3>
)

const labelStyle = css`
  display: block;
  margin-bottom: 0.4rem;
  font-family: 'Inter', sans-serif;
  font-size: 0.8rem;
  font-weight: 500;
  color: var(--grey-4);
  line-height: 1.4;
`

const inputStyle = css`
  display: block;
  width: 100%;
  font-family: 'Inter', sans-serif;
  font-size: 0.85rem;
  line-height: 1.4;
  color: var(--grey-4);
  background: var(--grey-1);
  border: 1px solid var(--border);
  border-radius: 6px;
  padding: 0.5rem 0.75rem;
  outline: none;
  transition: border-color 150ms ease, box-shadow 150ms ease;

  &::placeholder {
    color: var(--grey-3);
  }
  &:hover:not(:focus):not(:disabled) {
    border-color: var(--grey-3);
  }
  &:focus {
    border-color: var(--accent-border);
    box-shadow: 0 0 0 3px var(--accent-soft);
  }
  &:disabled {
    opacity: 0.6;
  }
`

const primaryButton = disabled => css`
  background: var(--grey-5);
  color: var(--grey-1);
  border: none;
  padding: 0.5rem 0.75rem;
  border-radius: 0.5rem;
  font-size: 0.8rem;
  cursor: pointer;
  white-space: nowrap;
  opacity: ${disabled ? 0.5 : 1};
  &:hover:not(:disabled) {
    opacity: 0.8;
  }
`

const quietButton = css`
  background: none;
  color: var(--grey-3);
  border: 1px solid var(--grey-2);
  padding: 0.35rem 0.6rem;
  border-radius: 0.375rem;
  font-size: 0.75rem;
  cursor: pointer;
  white-space: nowrap;
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  &:hover:not(:disabled) {
    border-color: var(--grey-3);
    color: var(--grey-4);
  }
  &:disabled {
    opacity: 0.6;
  }
`

const dangerButton = css`
  background: none;
  color: #dc2626;
  border: 1px solid #dc2626;
  padding: 0.35rem 0.6rem;
  border-radius: 0.375rem;
  font-size: 0.75rem;
  cursor: pointer;
  white-space: nowrap;
  &:hover:not(:disabled) {
    background: rgba(220, 38, 38, 0.08);
  }
`

const panelStyle = css`
  margin-top: 1rem;
  background: var(--grey-1);
  border: 1px solid var(--grey-2);
  border-radius: 0.5rem;
  padding: 1rem;
  font-size: 0.8rem;
  color: var(--grey-4);
`

const smallCaps = css`
  margin: 0 0 0.5rem 0;
  color: var(--grey-3);
  font-size: 0.72rem;
  text-transform: uppercase;
  letter-spacing: 0.05em;
`

const BADGES = {
  live: { label: 'Live', bg: '#dcfce7', text: '#166534', border: '#86efac', icon: 'check' },
  pending: { label: 'Waiting for DNS', bg: '#fef9c3', text: '#854d0e', border: '#fde047', icon: 'dot' },
  securing: { label: 'Securing', bg: '#fef9c3', text: '#854d0e', border: '#fde047', icon: 'dot' },
  attention: { label: 'Needs attention', bg: '#fee2e2', text: '#991b1b', border: '#fca5a5', icon: 'cross' },
  paused: { label: 'Paused', bg: 'var(--grey-2)', text: 'var(--grey-4)', border: 'var(--grey-3)', icon: 'dot' },
}

function StatusBadge({ phase }) {
  const c = BADGES[phase] || BADGES.pending
  return (
    <span
      css={css`
        display: inline-flex;
        align-items: center;
        gap: 0.25rem;
        padding: 0.25rem 0.5rem;
        font-size: 0.7rem;
        font-weight: 500;
        text-transform: uppercase;
        letter-spacing: 0.03em;
        border-radius: 9999px;
        background: ${c.bg};
        color: ${c.text};
        border: 1px solid ${c.border};
        white-space: nowrap;
      `}
    >
      {c.icon === 'check' && <CheckCircledIcon width={12} height={12} />}
      {c.icon === 'cross' && <CrossCircledIcon width={12} height={12} />}
      {c.icon === 'dot' && <span css={css`width: 8px; height: 8px; border-radius: 50%; background: ${c.text};`} />}
      {c.label}
    </span>
  )
}

function CopyButton({ value, label = 'Copy' }) {
  const [copied, setCopied] = useState(false)
  const timer = useRef(null)
  useEffect(() => () => clearTimeout(timer.current), [])
  return (
    <button
      type="button"
      aria-label={copied ? 'Copied' : `${label}: ${value}`}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value)
        } catch (_) {
          const area = document.createElement('textarea')
          area.value = value
          document.body.appendChild(area)
          area.select()
          try {
            document.execCommand('copy')
          } catch (__) {
            // nothing else to try
          }
          area.remove()
        }
        setCopied(true)
        clearTimeout(timer.current)
        timer.current = setTimeout(() => setCopied(false), 1500)
      }}
      css={css`
        ${quietButton};
        padding: 0.2rem 0.45rem;
        font-size: 0.7rem;
        font-family: 'Inter', sans-serif;
      `}
    >
      {copied ? <CheckCircledIcon width={11} height={11} /> : <CopyIcon width={11} height={11} />}
      {copied ? 'Copied' : 'Copy'}
    </button>
  )
}

const STATE_TEXT = {
  ok: { label: 'Found', color: '#16a34a' },
  wrong: { label: 'Needs a change', color: '#dc2626' },
  missing: { label: 'Not found yet', color: '#a16207' },
  unknown: { label: 'Not checked', color: 'var(--grey-3)' },
}

const PURPOSE_TEXT = {
  routing: null,
  'vercel-ownership': 'Proves the domain is yours to our hosting provider',
  'bublr-ownership': 'Proves the domain is yours (keep it after your domain is live)',
}

function RecordRow({ record }) {
  const state = STATE_TEXT[record.state] || null
  return (
    <div
      css={css`
        background: var(--grey-2);
        border-radius: 0.375rem;
        padding: 0.75rem;
        margin-bottom: 0.6rem;
      `}
    >
      {record.twin || PURPOSE_TEXT[record.purpose] ? (
        <p css={css`margin: 0 0 0.5rem; font-size: 0.72rem; color: var(--grey-3);`}>
          {record.twin ? `For ${record.host} (sends visitors to your main domain)` : PURPOSE_TEXT[record.purpose]}
        </p>
      ) : null}
      <div
        css={css`
          display: grid;
          grid-template-columns: 64px minmax(0, 1fr);
          gap: 0.45rem 0.5rem;
          align-items: center;
          font-family: 'JetBrains Mono', monospace;
          font-size: 0.78rem;
          color: var(--grey-4);
        `}
      >
        <span css={css`color: var(--grey-3); font-family: 'Inter', sans-serif;`}>Type</span>
        <span>{record.type}</span>
        <span css={css`color: var(--grey-3); font-family: 'Inter', sans-serif;`}>Name</span>
        <span css={css`display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap; min-width: 0;`}>
          <span css={css`word-break: break-all;`}>{record.name}</span>
          <CopyButton value={record.name} label="Copy name" />
          {record.name !== record.host ? (
            <span css={css`color: var(--grey-3); font-size: 0.7rem; word-break: break-all;`} title="If your provider asks for the full name">
              ({record.host})
            </span>
          ) : null}
        </span>
        <span css={css`color: var(--grey-3); font-family: 'Inter', sans-serif;`}>Value</span>
        <span css={css`display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap; min-width: 0;`}>
          <span css={css`word-break: break-all;`}>{record.value}</span>
          <CopyButton value={record.value} label="Copy value" />
        </span>
      </div>
      {state ? (
        <p
          css={css`
            margin: 0.6rem 0 0;
            font-size: 0.75rem;
            font-family: 'Inter', sans-serif;
            color: var(--grey-4);
            line-height: 1.5;
          `}
        >
          <span css={css`color: ${state.color}; font-weight: 500;`}>
            {record.state === 'ok' ? '✓ ' : record.state === 'wrong' ? '✕ ' : '… '}
            {state.label}
          </span>
          {record.hint ? <> · {record.hint}</> : null}
        </p>
      ) : null}
    </div>
  )
}

function httpsHint(https) {
  switch (https) {
    case 'redirect':
      return 'Your domain sends visitors somewhere else before they reach Bublr. If you use Cloudflare, turn the proxy off (DNS only); otherwise remove any forwarding at your DNS provider.'
    case 'other':
      return 'Something other than Bublr answered at your domain. Check that no old A or CNAME record is left at your DNS provider.'
    case 'dns':
      return 'Our server can’t look up your domain yet. DNS changes can take a little while to spread; we’ll keep checking.'
    case 'error':
      return 'We couldn’t load your domain over HTTPS yet. We’ll keep checking.'
    default:
      return null
  }
}

function phaseOf(report, access) {
  if (!report?.domain) return 'none'
  if (access === false) return 'paused'
  // What was saved last time, while the fresh check runs
  if (report.stale) return report.status === 'verified' ? 'live' : 'pending'
  if (report.live) return report.health === 'misconfigured' || report.needsProof ? 'attention' : 'live'
  if (report.status === 'verified') {
    if (report.health === 'misconfigured') return 'attention'
    if (report.https === 'pending' || report.https === null || report.https === undefined) return 'securing'
    return 'attention'
  }
  return 'pending'
}

function relativeTime(iso, now) {
  const ms = new Date(iso || 0).getTime()
  if (!ms) return null
  const s = Math.max(0, Math.round((now - ms) / 1000))
  if (s < 10) return 'just now'
  if (s < 60) return `${s} seconds ago`
  const m = Math.round(s / 60)
  return m === 1 ? 'a minute ago' : m < 60 ? `${m} minutes ago` : new Date(ms).toLocaleString()
}

export default function CustomDomainSettings({ userId, userName, renderProExtras = null }) {
  const { t } = useI18n()
  const [subscriptionStatus, setSubscriptionStatus] = useState(null)
  const [loading, setLoading] = useState(true)
  const [report, setReport] = useState(null)
  const [input, setInput] = useState('')
  const [touched, setTouched] = useState(false)
  const [includeWww, setIncludeWww] = useState(true)
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState(null) // 'connect' | 'check' | 'remove' | 'branding' | 'billing' | 'subscribe' | 'takeover'
  const [error, setError] = useState(null)
  const [success, setSuccess] = useState(null)
  const [conflict, setConflict] = useState(null)
  const [confirmRemove, setConfirmRemove] = useState(false)
  const [footerText, setFooterText] = useState('')
  const [userEmail, setUserEmail] = useState('')
  const [emailFromAuth, setEmailFromAuth] = useState(false)
  const [nextCheckAt, setNextCheckAt] = useState(null)
  const [now, setNow] = useState(Date.now())
  const [tick, setTick] = useState(0)
  const pollStartedAt = useRef(null)
  const mounted = useRef(true)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  // The billing email, from the Firebase sign-in
  useEffect(() => {
    const unsubscribe = auth.onAuthStateChanged(user => {
      const email = user?.email || user?.providerData?.[0]?.email || null
      if (email) {
        setUserEmail(email)
        setEmailFromAuth(true)
      }
    })
    return () => unsubscribe()
  }, [])

  const loadStatus = useCallback(async () => {
    const res = await authedFetch(`/api/subscription/status?userId=${encodeURIComponent(userId)}`)
    const data = await res.json()
    if (!mounted.current) return data
    setSubscriptionStatus(data)
    if (data.customBranding?.footerText !== undefined) setFooterText(data.customBranding.footerText)
    return data
  }, [userId])

  const runCheck = useCallback(
    async ({ quiet = false } = {}) => {
      if (!quiet) {
        setBusy('check')
        setError(null)
        setSuccess(null)
      }
      try {
        const res = await authedFetch('/api/domain/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ userId }),
        })
        const data = await res.json()
        if (!mounted.current) return
        if (res.ok) {
          setReport(data)
          setNow(Date.now())
        } else if (data.code === 'no-domain') {
          setReport(null)
        } else if (!quiet) {
          setError(data.error || 'We couldn’t check your domain just now.')
        }
      } catch (_) {
        if (!quiet && mounted.current) setError('We couldn’t check your domain just now. Check your connection and try again.')
      } finally {
        if (!quiet && mounted.current) setBusy(null)
      }
    },
    [userId]
  )

  useEffect(() => {
    if (!userId) return
    let cancelled = false
    ;(async () => {
      try {
        const data = await loadStatus()
        if (cancelled) return
        if (data?.customDomain?.domain) {
          // What we knew last time, until the fresh check comes back
          setReport({ ...data.customDomain, display: data.customDomain.domain, records: [], problems: [], stale: true })
          runCheck({ quiet: true })
        }
      } catch (err) {
        console.error('Error fetching subscription status:', err)
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [userId, loadStatus, runCheck])

  const access = subscriptionStatus ? subscriptionStatus.hasCustomDomainAccess === true : null
  const phase = phaseOf(report, access)

  // Check again on our own while the domain isn't live
  useEffect(() => {
    if (!report?.domain || report.stale || phase === 'live' || phase === 'paused') {
      setNextCheckAt(null)
      pollStartedAt.current = null
      return undefined
    }
    if (!pollStartedAt.current) pollStartedAt.current = Date.now()
    const elapsed = Date.now() - pollStartedAt.current
    if (elapsed > POLL_STOP_AFTER_MS) {
      setNextCheckAt(null)
      return undefined
    }
    const wait = phase === 'securing' ? POLL_HTTPS_MS : elapsed < POLL_FAST_FOR_MS ? POLL_FAST_MS : POLL_SLOW_MS
    setNextCheckAt(Date.now() + wait)
    const id = setTimeout(() => {
      if (typeof document !== 'undefined' && document.hidden) setTick(n => n + 1)
      else runCheck({ quiet: true })
    }, wait)
    return () => clearTimeout(id)
  }, [report, phase, tick, runCheck])

  useEffect(() => {
    if (!nextCheckAt) return undefined
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [nextCheckAt])

  const parsed = useMemo(() => (input.trim() ? parseDomainInput(input) : null), [input])

  const connect = async ({ takeover = false } = {}) => {
    const candidate = parsed?.domain ? parsed.domain : input
    if (!candidate.trim()) return
    if (parsed?.error) {
      setTouched(true)
      return
    }
    setBusy(takeover ? 'takeover' : 'connect')
    setError(null)
    setSuccess(null)
    try {
      const res = await authedFetch('/api/domain/set', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, domain: candidate, includeWww, takeover }),
      })
      const data = await res.json()
      if (res.ok) {
        setConflict(null)
        setEditing(false)
        setInput('')
        setTouched(false)
        pollStartedAt.current = null
        setReport(data)
        setSuccess(data.twinProblem ? `${data.message} ${data.twinProblem}` : data.message)
        loadStatus().catch(() => {})
      } else if (data.code === 'claimed') {
        setConflict({ domain: parsed?.domain || candidate, display: parsed?.display || candidate, ownership: data.ownership, message: data.error })
      } else {
        setError(data.error || 'Failed to set domain')
        if (data.suggestion) setInput(data.suggestion)
      }
    } catch (_) {
      setError('Failed to set domain. Check your connection and try again.')
    } finally {
      setBusy(null)
    }
  }

  const remove = async () => {
    setBusy('remove')
    setError(null)
    setSuccess(null)
    try {
      const res = await authedFetch('/api/domain/remove', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId }),
      })
      const data = await res.json()
      if (res.ok) {
        setReport(null)
        setConfirmRemove(false)
        setEditing(false)
        setSuccess('Domain removed. Your home is at bublr.life/' + (userName || 'you') + ' as always.')
        loadStatus().catch(() => {})
      } else {
        setError(data.error || 'Failed to remove domain')
      }
    } catch (_) {
      setError('Failed to remove domain')
    } finally {
      setBusy(null)
    }
  }

  const subscribe = async () => {
    if (!userId) {
      setError('User ID not available. Please try refreshing the page.')
      return
    }
    if (!userEmail || !userEmail.includes('@')) {
      setError('Please enter a valid email address.')
      return
    }
    setBusy('subscribe')
    setError(null)
    try {
      const res = await authedFetch('/api/subscription/create-checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, userEmail, userName }),
      })
      const data = await res.json()
      if (data.checkoutUrl) {
        window.location.href = data.checkoutUrl
      } else {
        setError(data.error || 'Failed to create checkout session')
      }
    } catch (_) {
      setError('Failed to create checkout session')
    } finally {
      setBusy(null)
    }
  }

  const saveBranding = async () => {
    setBusy('branding')
    setError(null)
    setSuccess(null)
    try {
      const res = await authedFetch('/api/domain/branding', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, footerText }),
      })
      const data = await res.json()
      if (res.ok) {
        if (typeof data.footerText === 'string') setFooterText(data.footerText)
        setSuccess('Branding updated successfully!')
      } else {
        setError(data.error || 'Failed to update branding')
      }
    } catch (_) {
      setError('Failed to update branding')
    } finally {
      setBusy(null)
    }
  }

  const openBilling = async () => {
    setBusy('billing')
    setError(null)
    try {
      const res = await authedFetch('/api/subscription/portal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId }),
      })
      const data = await res.json()
      if (data.portalUrl) window.open(data.portalUrl, '_blank')
      else setError(data.error || 'Failed to open billing portal')
    } catch (_) {
      setError('Failed to open billing portal')
    } finally {
      setBusy(null)
    }
  }

  if (loading) {
    return (
      <>
        <SectionHeader>{t('profileSettings.customDomain')}</SectionHeader>
        <div css={css`display: flex; justify-content: center; padding: 2rem;`}>
          <Spinner />
        </div>
      </>
    )
  }

  const hasDomain = Boolean(report?.domain)
  const showForm = access && (!hasDomain || editing)
  const showWwwOption = parsed?.domain && parsed.twin
  const records = report?.records || []
  const problems = report?.problems || []
  const notLive = hasDomain && phase !== 'live'
  const secondsLeft = nextCheckAt ? Math.max(0, Math.ceil((nextCheckAt - now) / 1000)) : null

  return (
    <>
      <SectionHeader>{t('profileSettings.customDomain')}</SectionHeader>

      {!access ? (
        <>
          {hasDomain ? (
            <div css={[panelStyle, css`margin: 0 0 1rem;`]}>
              <div css={css`display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; flex-wrap: wrap;`}>
                <strong css={css`font-weight: 500; word-break: break-all;`}>{report.display || report.domain}</strong>
                <StatusBadge phase="paused" />
              </div>
              <p css={css`margin: 0.6rem 0 0; color: var(--grey-3); line-height: 1.5;`}>
                Your subscription has ended, so visitors to {report.display || report.domain} are sent to bublr.life/{userName}.
                Subscribe again and it comes straight back.
              </p>
            </div>
          ) : null}
          <div
            css={css`
              position: relative;
              background: #dd814c;
              background: linear-gradient(315deg, #dd814c, #bc3c00);
              border-radius: 0.75rem;
              padding: 1.25rem;
              color: white;
              margin-bottom: 1rem;
              overflow: hidden;

            `}
          >
            <div css={css`position: relative; z-index: 1;`}>
              <h4 css={css`margin: 0 0 0.5rem 0; font-size: 1rem; font-weight: 600; color: white;`}>Upgrade to Custom Domain</h4>
              <p css={css`font-size: 0.85rem; margin: 0 0 1rem 0; opacity: 0.9;`}>
                Use your own domain (e.g., blog.yoursite.com) and customize the &quot;Made with Bublr&quot; footer text.
              </p>

              {!emailFromAuth && (
                <div css={css`margin-bottom: 1rem;`}>
                  <input
                    type="email"
                    value={userEmail}
                    onChange={e => setUserEmail(e.target.value)}
                    placeholder="Enter your email for billing"
                    css={css`
                      width: 100%;
                      padding: 0.6rem 0.75rem;
                      border: none;
                      border-radius: 0.5rem;
                      font-size: 0.85rem;
                      background: rgba(255, 255, 255, 0.9);
                      color: #333;
                      &::placeholder {
                        color: #999;
                      }
                      &:focus {
                        outline: none;
                        background: white;
                      }
                    `}
                  />
                </div>
              )}

              <div css={css`display: flex; align-items: center; justify-content: space-between;`}>
                <span css={css`font-size: 1.25rem; font-weight: 700;`}>$2/month</span>
                <button
                  onClick={subscribe}
                  disabled={busy === 'subscribe' || (!emailFromAuth && !userEmail.includes('@'))}
                  css={css`
                    background: white;
                    color: #bc3c00;
                    border: none;
                    padding: 0.6rem 1.25rem;
                    border-radius: 0.5rem;
                    font-weight: 600;
                    font-size: 0.85rem;
                    cursor: pointer;
                    transition: all 0.2s ease;
                    opacity: ${busy === 'subscribe' || (!emailFromAuth && !userEmail.includes('@')) ? 0.7 : 1};
                    &:hover:not(:disabled) {
                      transform: translateY(-1px);
                      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
                    }
                  `}
                >
                  {busy === 'subscribe' ? 'Loading...' : 'Subscribe'}
                </button>
              </div>
            </div>
          </div>
        </>
      ) : (
        <>
          {/* The connected domain */}
          {hasDomain && !editing ? (
            <div css={css`margin-bottom: 1.25rem;`}>
              <span css={labelStyle}>Your Domain</span>
              <div
                css={css`
                  display: flex;
                  align-items: center;
                  justify-content: space-between;
                  gap: 0.75rem;
                  flex-wrap: wrap;
                  padding: 0.6rem 0.75rem;
                  border: 1px solid var(--border);
                  border-radius: 6px;
                  background: var(--grey-1);
                `}
              >
                <div css={css`display: flex; align-items: center; gap: 0.6rem; flex-wrap: wrap; min-width: 0;`}>
                  <span css={css`font-size: 0.9rem; color: var(--grey-5); word-break: break-all;`}>{report.display || report.domain}</span>
                  <StatusBadge phase={phase} />
                </div>
                <div css={css`display: flex; align-items: center; gap: 0.35rem; flex-wrap: wrap;`}>
                  {phase === 'live' ? (
                    <a href={`https://${report.domain}`} target="_blank" rel="noreferrer" css={[quietButton, css`text-decoration: none;`]}>
                      Visit <ExternalLinkIcon width={11} height={11} />
                    </a>
                  ) : null}
                  <button type="button" onClick={() => runCheck()} disabled={busy === 'check'} css={quietButton}>
                    <ReloadIcon width={11} height={11} />
                    {busy === 'check' ? 'Checking…' : 'Check now'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditing(true)
                      setInput('')
                      setTouched(false)
                      setConfirmRemove(false)
                    }}
                    css={quietButton}
                  >
                    Change
                  </button>
                  <button type="button" onClick={() => setConfirmRemove(true)} css={dangerButton}>
                    Remove
                  </button>
                </div>
              </div>
              {report.twin ? (
                <p css={css`margin: 0.45rem 0 0; font-size: 0.75rem; color: var(--grey-3); word-break: break-all;`}>
                  {report.twin} sends visitors to {report.display || report.domain}.
                </p>
              ) : null}

              {confirmRemove ? (
                <div role="alertdialog" aria-label="Remove domain" css={[panelStyle, css`border-color: #fca5a5;`]}>
                  <p css={css`margin: 0 0 0.75rem; line-height: 1.5;`}>
                    Remove {report.display || report.domain}? It stops showing your home right away. Your home stays at bublr.life/{userName}.
                  </p>
                  <div css={css`display: flex; gap: 0.5rem;`}>
                    <button type="button" onClick={remove} disabled={busy === 'remove'} css={dangerButton}>
                      {busy === 'remove' ? 'Removing…' : 'Yes, remove it'}
                    </button>
                    <button type="button" onClick={() => setConfirmRemove(false)} css={quietButton}>
                      Cancel
                    </button>
                  </div>
                </div>
              ) : null}

              {phase === 'live' ? (
                <div css={panelStyle}>
                  <p css={css`margin: 0; line-height: 1.6;`}>
                    <span css={css`color: #16a34a; font-weight: 500;`}>✓ Your home is live at </span>
                    <a href={`https://${report.domain}`} target="_blank" rel="noreferrer" css={css`color: var(--grey-5);`}>
                      https://{report.display || report.domain}
                    </a>
                    . Posts are at {report.display || report.domain}/your-post, with a feed at /feed.xml and a sitemap for search engines.
                  </p>
                  {report.checkedAt ? (
                    <p css={css`margin: 0.4rem 0 0; color: var(--grey-3); font-size: 0.72rem;`}>Checked {relativeTime(report.checkedAt, now)}.</p>
                  ) : null}
                </div>
              ) : null}

              {phase === 'securing' ? (
                <div css={[panelStyle, css`display: flex; gap: 0.6rem; align-items: center;`]}>
                  <Spinner />
                  <p css={css`margin: 0; line-height: 1.5;`}>
                    DNS is set. We’re getting the HTTPS certificate for {report.display || report.domain}; this usually takes a minute or two.
                  </p>
                </div>
              ) : null}

              {notLive && phase !== 'securing' && !report.stale ? (
                <div css={panelStyle}>
                  {phase === 'attention' ? (
                    <p css={css`margin: 0 0 0.9rem; font-weight: 500; color: #b91c1c; line-height: 1.5;`}>
                      {report.needsProof
                        ? `${report.display || report.domain} works, but add the TXT record below by ${new Date(report.proofDeadline).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })} to keep it connected. It proves the domain is yours.`
                        : report.health === 'misconfigured'
                          ? `${report.display || report.domain} has stopped pointing to Bublr. Fix the records below and it comes back.`
                          : httpsHint(report.https) || 'Something in your domain’s DNS needs fixing.'}
                    </p>
                  ) : (
                    <p css={css`margin: 0 0 0.9rem; font-weight: 500; color: var(--grey-4);`}>Add these records at your DNS provider</p>
                  )}

                  {report.provider?.name ? (
                    <div css={css`margin-bottom: 0.9rem;`}>
                      <p css={smallCaps}>Your DNS is at {report.provider.name}</p>
                      {report.provider.steps?.length ? (
                        <ol css={css`margin: 0 0 0.5rem; padding-left: 1.2rem; line-height: 1.6;`}>
                          {report.provider.steps.map(step => (
                            <li key={step}>{step}</li>
                          ))}
                        </ol>
                      ) : null}
                      {report.provider.url ? (
                        <a href={report.provider.url} target="_blank" rel="noreferrer" css={[quietButton, css`text-decoration: none;`]}>
                          Open {report.provider.name} <ExternalLinkIcon width={11} height={11} />
                        </a>
                      ) : null}
                    </div>
                  ) : (
                    <ol css={css`margin: 0 0 0.9rem; padding-left: 1.2rem; line-height: 1.6;`}>
                      <li>Go to where you bought your domain (Namecheap, GoDaddy, Cloudflare…) and open its DNS settings.</li>
                      <li>Add each record below, and delete any old A, AAAA or CNAME records with the same name.</li>
                    </ol>
                  )}

                  {records.map(record => (
                    <RecordRow key={record.id} record={record} />
                  ))}

                  {problems.length ? (
                    <ul css={css`margin: 0.4rem 0 0.8rem; padding-left: 1.1rem; color: #b91c1c; line-height: 1.55;`}>
                      {problems.map(problem => (
                        <li key={`${problem.code}:${problem.host || ''}`}>{problem.message}</li>
                      ))}
                    </ul>
                  ) : null}

                  <p css={css`margin: 0.6rem 0 0; font-size: 0.75rem; color: var(--grey-3); line-height: 1.55;`}>
                    {secondsLeft !== null
                      ? `We check on our own while this page is open. Next check in ${secondsLeft}s.`
                      : 'Press “Check now” after you’ve changed your records.'}{' '}
                    Most changes show up within minutes; some providers take a few hours.
                  </p>
                </div>
              ) : null}

              {report.stale && notLive ? (
                <div css={[panelStyle, css`display: flex; gap: 0.6rem; align-items: center;`]}>
                  <Spinner />
                  <span>Checking {report.display || report.domain}…</span>
                </div>
              ) : null}
            </div>
          ) : null}

          {/* Connect a domain (or change to another) */}
          {showForm ? (
            <form
              onSubmit={e => {
                e.preventDefault()
                connect()
              }}
              css={css`margin-bottom: 1.25rem;`}
            >
              <label htmlFor="custom-domain" css={labelStyle}>
                {hasDomain ? 'Your new domain' : 'Your Domain'}
              </label>
              <div css={css`display: flex; gap: 0.5rem; align-items: flex-start;`}>
                <div css={css`flex: 1; min-width: 0;`}>
                  <input
                    id="custom-domain"
                    type="text"
                    inputMode="url"
                    autoComplete="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    value={input}
                    onChange={e => {
                      setInput(e.target.value)
                      setError(null)
                      setSuccess(null)
                      setConflict(null)
                    }}
                    onBlur={() => setTouched(true)}
                    placeholder="yourname.com or blog.yourname.com"
                    aria-invalid={touched && parsed?.error ? 'true' : 'false'}
                    aria-describedby="custom-domain-hint"
                    css={inputStyle}
                  />
                </div>
                <button type="submit" disabled={busy === 'connect' || !input.trim()} css={primaryButton(busy === 'connect' || !input.trim())}>
                  {busy === 'connect' ? 'Adding...' : hasDomain ? 'Switch' : 'Add Domain'}
                </button>
                {hasDomain ? (
                  <button type="button" onClick={() => setEditing(false)} css={quietButton}>
                    Cancel
                  </button>
                ) : null}
              </div>
              <p id="custom-domain-hint" css={css`margin: 0.45rem 0 0; font-size: 0.75rem; color: var(--grey-3); line-height: 1.5;`}>
                {touched && parsed?.error ? (
                  <span css={css`color: #dc2626;`}>
                    {parsed.error}{' '}
                    {parsed.suggestion ? (
                      <button
                        type="button"
                        onClick={() => setInput(parsed.suggestion)}
                        css={css`background: none; border: none; padding: 0; color: inherit; text-decoration: underline; font-size: inherit; cursor: pointer;`}
                      >
                        Use {parsed.suggestion}
                      </button>
                    ) : null}
                  </span>
                ) : parsed?.note ? (
                  parsed.note
                ) : hasDomain ? (
                  `${report.display || report.domain} keeps working until the new domain is added.`
                ) : (
                  'A domain you own. Bought one yet? Cloudflare, Porkbun and Namecheap all sell them.'
                )}
              </p>
              {showWwwOption ? (
                <label css={css`display: flex; gap: 0.45rem; align-items: center; margin-top: 0.6rem; font-size: 0.8rem; color: var(--grey-4); cursor: pointer;`}>
                  <input type="checkbox" checked={includeWww} onChange={e => setIncludeWww(e.target.checked)} />
                  <span>
                    Also connect {parsed.twin}, and send its visitors to {parsed.display}
                  </span>
                </label>
              ) : null}
            </form>
          ) : null}

          {/* Someone else on Bublr has this domain */}
          {conflict ? (
            <div css={[panelStyle, css`margin: -0.25rem 0 1.25rem; border-color: #fde047;`]}>
              <p css={css`margin: 0 0 0.75rem; line-height: 1.5;`}>{conflict.message}</p>
              {conflict.ownership ? (
                <RecordRow record={{ ...conflict.ownership, id: 'ownership', purpose: 'bublr-ownership' }} />
              ) : null}
              <div css={css`display: flex; gap: 0.5rem; align-items: center; flex-wrap: wrap;`}>
                <button type="button" onClick={() => connect({ takeover: true })} disabled={busy === 'takeover'} css={primaryButton(busy === 'takeover')}>
                  {busy === 'takeover' ? 'Checking…' : 'I’ve added it, check now'}
                </button>
                <span css={css`font-size: 0.72rem; color: var(--grey-3);`}>The other account loses the domain once the record checks out.</span>
              </div>
            </div>
          ) : null}

          {/* Custom branding section */}
          <div css={css`margin-bottom: 1rem;`}>
            <label htmlFor="footer-text" css={labelStyle}>
              Custom Footer Text
            </label>
            <div css={css`display: flex; gap: 0.5rem;`}>
              <input
                id="footer-text"
                type="text"
                value={footerText}
                onChange={e => {
                  setFooterText(e.target.value)
                  setError(null)
                  setSuccess(null)
                }}
                placeholder="Made with Bublr"
                maxLength={100}
                css={inputStyle}
              />
              <button type="button" onClick={saveBranding} disabled={busy === 'branding'} css={primaryButton(busy === 'branding')}>
                Save
              </button>
            </div>
            <p css={css`font-size: 0.75rem; color: var(--grey-3); margin-top: 0.5rem;`}>
              Replace &quot;Made with Bublr&quot; in your profile and post footers. Leave empty to hide it entirely.
            </p>
          </div>

          {typeof renderProExtras === 'function'
            ? renderProExtras({ status: subscriptionStatus, onError: setError, onSuccess: setSuccess })
            : null}

          {/* Subscription info */}
          <div
            css={css`
              background: var(--grey-1);
              border: 1px solid var(--grey-2);
              border-radius: 0.5rem;
              padding: 0.75rem;
              font-size: 0.8rem;
              color: var(--grey-4);
              display: flex;
              align-items: center;
              justify-content: space-between;
              gap: 0.5rem;
            `}
          >
            <div css={css`display: flex; align-items: center; gap: 0.5rem;`}>
              <CheckCircledIcon css={css`color: #22c55e; flex-shrink: 0;`} />
              <span>Subscription is active</span>
            </div>
            <button type="button" onClick={openBilling} disabled={busy === 'billing'} css={quietButton}>
              Manage Billing
            </button>
          </div>
        </>
      )}

      {error && (
        <p
          role="alert"
          css={css`
            font-size: 0.8rem;
            color: #dc2626;
            margin-top: 0.75rem;
            padding: 0.5rem;
            background: #fef2f2;
            border-radius: 0.25rem;
          `}
        >
          {error}
        </p>
      )}
      {success && (
        <p
          role="status"
          css={css`
            font-size: 0.8rem;
            color: #166534;
            margin-top: 0.75rem;
            padding: 0.5rem;
            background: #f0fdf4;
            border-radius: 0.25rem;
          `}
        >
          {success}
        </p>
      )}
    </>
  )
}
