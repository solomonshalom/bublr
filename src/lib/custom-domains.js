import { isPublicSuffix, normalizeDomain, registrableDomain } from './domain-utils'

/**
 * Custom domains: the parts the browser and the server share. Reading what a
 * writer typed, which DNS records a domain needs, what the records we found
 * mean, and which DNS provider the domain is at. No secrets and no network
 * here; custom-domains-server.js does the lookups, Vercel and signing.
 *
 * A writer's domain is stored on their user document:
 *   customDomain: {
 *     domain,        primary host, e.g. "example.com" or "blog.example.com"
 *     twin,          "www.example.com" for an apex (or the apex for a www
 *                    domain), redirected to `domain` at Vercel; null otherwise
 *     status,        'pending' until DNS points at us, then 'verified'
 *     addedAt, verifiedAt, checkedAt (ISO strings)
 *     verification,  the records still missing (older dashboards read this)
 *     sig,           server signature over uid + domain + twin + verifiedAt;
 *                    user documents are world-writable, so a claim without a
 *                    valid signature never routes a domain
 *   }
 */

// Hosts that are Bublr itself. Everything else that reaches the app is a
// writer's domain (next.config.js rewrites those to src/pages/_sites). Keep in
// step with APP_HOSTS in next.config.js; a test checks they agree.
export const APP_HOSTS = ['bublr.life', 'www.bublr.life', 'localhost', '127.0.0.1']
export const APP_HOST_SUFFIXES = ['.bublr.life', '.vercel.app']

// Where Bublr lives, for links that leave a writer's domain.
export const MAIN_ORIGIN = 'https://bublr.life'

// Vercel's long-standing defaults. Each project also has its own recommended
// values (GET /v6/domains/:domain/config), which take precedence.
export const DEFAULT_A = '76.76.21.21'
export const DEFAULT_CNAME = 'cname.vercel-dns.com'

// The TXT record that proves a writer owns a domain someone else on Bublr has
// claimed (see ownershipToken in custom-domains-server.js).
export const OWNERSHIP_PREFIX = '_bublr'
export const OWNERSHIP_VALUE_PREFIX = 'bublr-verify='

// A pending claim stops blocking others after this long.
export const PENDING_CLAIM_TTL_MS = 7 * 24 * 60 * 60 * 1000

/** "Example.COM:443" or "example.com." -> "example.com". */
export function normalizeHost(value) {
  let host = String(Array.isArray(value) ? value[0] : value || '').trim().toLowerCase()
  if (host.startsWith('[')) return host.slice(0, host.indexOf(']') + 1) // IPv6 literal
  host = host.split(':')[0]
  return host.replace(/\.+$/, '')
}

function envAppHosts() {
  const extra = String(process.env.NEXT_PUBLIC_APP_HOSTS || '')
    .split(',')
    .map(normalizeHost)
    .filter(Boolean)
  try {
    if (process.env.NEXT_PUBLIC_BASE_URL) extra.push(new URL(process.env.NEXT_PUBLIC_BASE_URL).hostname)
  } catch (_) {
    // not a URL; ignore
  }
  return extra
}

/** Whether a request's host is Bublr itself (not a writer's domain). */
export function isAppHost(value) {
  const host = normalizeHost(value)
  if (!host) return true
  if (APP_HOSTS.includes(host)) return true
  if (APP_HOST_SUFFIXES.some(suffix => host.endsWith(suffix))) return true
  return envAppHosts().includes(host)
}

// Addresses people sometimes paste that they can't add DNS records to.
const PLATFORM_SUFFIXES = [
  ['vercel.app', 'Vercel'],
  ['now.sh', 'Vercel'],
  ['netlify.app', 'Netlify'],
  ['github.io', 'GitHub Pages'],
  ['pages.dev', 'Cloudflare Pages'],
  ['workers.dev', 'Cloudflare Workers'],
  ['web.app', 'Firebase'],
  ['firebaseapp.com', 'Firebase'],
  ['herokuapp.com', 'Heroku'],
  ['onrender.com', 'Render'],
  ['fly.dev', 'Fly.io'],
  ['substack.com', 'Substack'],
  ['medium.com', 'Medium'],
  ['blogspot.com', 'Blogger'],
  ['wordpress.com', 'WordPress.com'],
  ['tumblr.com', 'Tumblr'],
  ['wixsite.com', 'Wix'],
  ['squarespace.com', 'Squarespace'],
  ['webflow.io', 'Webflow'],
  ['framer.website', 'Framer'],
  ['framer.app', 'Framer'],
  ['carrd.co', 'Carrd'],
  ['notion.site', 'Notion'],
  ['ghost.io', 'Ghost'],
  ['hashnode.dev', 'Hashnode'],
  ['beehiiv.com', 'beehiiv'],
  ['linktr.ee', 'Linktree'],
  ['bento.me', 'Bento'],
  ['read.cv', 'Read.cv'],
  ['myshopify.com', 'Shopify'],
  ['ngrok.io', 'ngrok'],
  ['ngrok-free.app', 'ngrok'],
]

// Endings that never resolve on the public internet (RFC 6761 and friends).
const RESERVED_TLDS = ['localhost', 'local', 'internal', 'test', 'example', 'invalid', 'onion', 'lan', 'home', 'corp', 'intranet']

const LABEL = /^(?!-)[a-z0-9-]{1,63}(?<!-)$/

/**
 * Read whatever a writer typed ("https://www.Example.com/about", "bücher.de",
 * "example.com.") as a domain. Returns { domain, display, kind, twin, apex,
 * note } or { error, suggestion? }.
 */
export function parseDomainInput(input) {
  const typed = String(input ?? '').trim()
  if (!typed) return { error: 'Type the domain you want to use, like yourname.com.' }

  let raw = typed
  // An email address: offer the part after the @
  if (/^[^\s/@]+@[^\s/@]+\.[^\s/@]+$/.test(raw)) {
    const after = raw.split('@').pop()
    return { error: `That's an email address. Your domain is the part after the @: ${after.toLowerCase()}.`, suggestion: after.toLowerCase() }
  }

  raw = raw.replace(/^[a-z][a-z0-9+.-]*:\/\//i, '').replace(/^\/\//, '')
  raw = raw.split(/[/?#\\]/)[0]
  if (raw.includes('@')) raw = raw.slice(raw.lastIndexOf('@') + 1)
  raw = raw.replace(/:\d*$/, '').replace(/\.+$/, '').trim()

  if (!raw) return { error: 'Type the domain you want to use, like yourname.com.' }
  if (/\s/.test(raw)) return { error: 'Domains have no spaces in them. Check what you typed.' }
  if (raw.startsWith('*.')) {
    return { error: 'Wildcard domains can’t be used. Type one address, like blog.yourname.com.', suggestion: raw.slice(2).toLowerCase() }
  }
  if (/^\[?[0-9a-f:.]+\]?$/i.test(raw) && (raw.includes(':') || /^\d+(\.\d+){3}$/.test(raw))) {
    return { error: 'That’s an IP address. Type a domain name instead, like yourname.com.' }
  }

  let ascii
  try {
    ascii = new URL(`http://${raw}`).hostname
  } catch (_) {
    return { error: 'That doesn’t look like a domain. It should look like yourname.com or blog.yourname.com.' }
  }
  ascii = normalizeDomain(ascii)

  const labels = ascii.split('.')
  if (labels.length < 2) {
    return { error: `Add the ending too, like ${ascii || 'yourname'}.com.` }
  }
  if (ascii.length > 253 || labels.some(label => !LABEL.test(label))) {
    return { error: 'That doesn’t look like a domain. Each part can use letters, numbers and dashes, but can’t start or end with a dash.' }
  }
  const tld = labels[labels.length - 1]
  if (/^\d+$/.test(tld)) return { error: 'That’s an IP address. Type a domain name instead, like yourname.com.' }
  if (RESERVED_TLDS.includes(tld)) return { error: `.${tld} addresses can’t be reached on the internet. Type a domain you’ve registered.` }
  if (isPublicSuffix(ascii)) return { error: `.${ascii} is a domain ending. Type the whole domain, like yourname.${ascii}.` }

  if (ascii === 'bublr.life' || ascii.endsWith('.bublr.life')) {
    return { error: 'That’s Bublr’s own address. Your home is already at bublr.life/you; type a domain you own.' }
  }
  for (const [suffix, platform] of PLATFORM_SUFFIXES) {
    if (ascii === suffix || ascii.endsWith(`.${suffix}`)) {
      return { error: `That’s an address on ${platform}, so you can’t point it at Bublr. You need a domain of your own, from a registrar like Cloudflare, Porkbun or Namecheap.` }
    }
  }

  const display = displayDomain(ascii)
  const cleaned = typed.toLowerCase() !== ascii && typed.toLowerCase() !== display
  return {
    domain: ascii,
    display,
    kind: domainKind(ascii),
    apex: registrableDomain(ascii),
    twin: wwwTwin(ascii),
    note: cleaned ? `We’ll use ${display}.` : null,
  }
}

// RFC 3492 (Punycode) decoding, so "xn--bcher-kva.de" can be shown as "bücher.de".
// The URL parser only goes the other way.
function adaptBias(delta, points, first) {
  let k = 0
  delta = first ? Math.floor(delta / 700) : delta >> 1
  delta += Math.floor(delta / points)
  for (; delta > 455; k += 36) delta = Math.floor(delta / 35)
  return Math.floor(k + (36 * delta) / (delta + 38))
}

function decodePunycodeLabel(input) {
  const output = []
  let i = 0
  let n = 128
  let bias = 72
  const basic = Math.max(0, input.lastIndexOf('-'))
  for (let j = 0; j < basic; j++) output.push(input.charCodeAt(j))
  for (let index = basic > 0 ? basic + 1 : 0; index < input.length; ) {
    const old = i
    for (let w = 1, k = 36; ; k += 36) {
      if (index >= input.length) throw new Error('bad punycode')
      const c = input.charCodeAt(index++)
      const digit = c >= 48 && c <= 57 ? c - 22 : c >= 65 && c <= 90 ? c - 65 : c >= 97 && c <= 122 ? c - 97 : 36
      if (digit >= 36) throw new Error('bad punycode')
      i += digit * w
      const t = k <= bias ? 1 : k >= bias + 26 ? 26 : k - bias
      if (digit < t) break
      w *= 36 - t
    }
    const length = output.length + 1
    bias = adaptBias(i - old, length, old === 0)
    n += Math.floor(i / length)
    i %= length
    output.splice(i++, 0, n)
  }
  return String.fromCodePoint(...output)
}

/** "xn--bcher-kva.de" -> "bücher.de"; anything else comes back as it was. */
export function displayDomain(domain) {
  if (!domain || !domain.includes('xn--')) return domain || ''
  try {
    return domain
      .split('.')
      .map(label => (label.startsWith('xn--') ? decodePunycodeLabel(label.slice(4)) : label))
      .join('.')
  } catch (_) {
    return domain
  }
}

/** 'apex' (example.com), 'www' (www.example.com) or 'subdomain' (blog.example.com). */
export function domainKind(domain) {
  const host = normalizeDomain(domain)
  const apex = registrableDomain(host)
  if (host === apex) return 'apex'
  if (host === `www.${apex}`) return 'www'
  return 'subdomain'
}

/** The other half of the apex/www pair, or null for other subdomains. */
export function wwwTwin(domain) {
  const host = normalizeDomain(domain)
  const kind = domainKind(host)
  if (kind === 'apex') return `www.${host}`
  if (kind === 'www') return host.slice(4)
  return null
}

/** The record's name as most DNS providers want it: "@", "www", "blog", "_vercel". */
export function relativeName(fqdn, apex) {
  const host = normalizeDomain(fqdn)
  const zone = normalizeDomain(apex)
  if (host === zone) return '@'
  return host.endsWith(`.${zone}`) ? host.slice(0, -(zone.length + 1)) : host
}

const stripDot = value => String(value || '').trim().toLowerCase().replace(/\.+$/, '')

/** The record that sends `host` to Vercel: an A record at the apex, a CNAME anywhere else. */
export function routingRecord(host, { ipv4 = [], cname = '' } = {}) {
  const name = normalizeDomain(host)
  const apex = registrableDomain(name)
  if (name === apex) {
    return { id: `A:${name}`, type: 'A', host: name, name: '@', value: ipv4[0] || DEFAULT_A, purpose: 'routing' }
  }
  return {
    id: `CNAME:${name}`,
    type: 'CNAME',
    host: name,
    name: relativeName(name, apex),
    value: stripDot(cname) || DEFAULT_CNAME,
    purpose: 'routing',
  }
}

/**
 * Every record a writer has to add: routing for the domain (and its www twin),
 * plus any ownership TXT records Vercel or Bublr asked for.
 * `verification` is Vercel's list ({ type, domain, value }).
 */
export function requiredRecords({ domain, twin = null, recommended = {}, verification = [], ownership = null }) {
  const records = [routingRecord(domain, recommended)]
  if (twin) records.push({ ...routingRecord(twin, recommended), twin: true })
  const apex = registrableDomain(domain)
  const seen = new Set(records.map(r => r.id))
  for (const v of Array.isArray(verification) ? verification : []) {
    if (!v || String(v.type).toUpperCase() !== 'TXT' || !v.domain || !v.value) continue
    const host = normalizeDomain(v.domain)
    const id = `TXT:${host}:${v.value}`
    if (seen.has(id)) continue
    seen.add(id)
    records.push({ id, type: 'TXT', host, name: relativeName(host, apex), value: String(v.value), purpose: 'vercel-ownership' })
  }
  if (ownership) {
    const host = `${OWNERSHIP_PREFIX}.${normalizeDomain(domain)}`
    records.push({ id: `TXT:${host}`, type: 'TXT', host, name: relativeName(host, apex), value: ownership, purpose: 'bublr-ownership' })
  }
  return records
}

// --- What we found in DNS ---------------------------------------------------

function v4ToInt(ip) {
  const parts = String(ip).split('.').map(Number)
  if (parts.length !== 4 || parts.some(n => !Number.isInteger(n) || n < 0 || n > 255)) return null
  return parts.reduce((acc, n) => (acc << 8) + n, 0) >>> 0
}

function inRange(ip, cidr) {
  const [base, bitsText] = cidr.split('/')
  const bits = Number(bitsText)
  const n = v4ToInt(ip)
  const b = v4ToInt(base)
  if (n === null || b === null) return false
  const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0
  return (n & mask) === (b & mask)
}

// https://www.cloudflare.com/ips-v4
const CLOUDFLARE_V4 = [
  '173.245.48.0/20', '103.21.244.0/22', '103.22.200.0/22', '103.31.4.0/22', '141.101.64.0/18',
  '108.162.192.0/18', '190.93.240.0/20', '188.114.96.0/20', '197.234.240.0/22', '198.41.128.0/17',
  '162.158.0.0/15', '104.16.0.0/13', '104.24.0.0/14', '172.64.0.0/13', '131.0.72.0/22',
]
// Vercel's anycast ranges seen in its docs (76.76.21.21, 216.198.79.1)
const VERCEL_V4 = ['76.76.21.0/24', '216.198.79.0/24']

export const isCloudflareIp = ip => CLOUDFLARE_V4.some(range => inRange(ip, range))
export const isVercelIp = (ip, recommended = []) => recommended.includes(ip) || VERCEL_V4.some(range => inRange(ip, range))
export const isVercelCname = (target, recommended = '') => {
  const t = stripDot(target)
  return Boolean(t) && (t === stripDot(recommended) || /(^|\.)vercel-dns(-\d+)?\.com$/.test(t))
}

const aaaaProblem = (host, values) => ({
  code: 'aaaa',
  severity: 'error',
  host,
  message: `${host} has an AAAA (IPv6) record (${values.join(', ')}). Delete it: Bublr’s hosting doesn’t use IPv6, so visitors on IPv6 would land somewhere else.`,
})

const txtValues = list => (Array.isArray(list) ? list : []).map(v => String(v).trim())

/**
 * Compare what DNS says with what the domain needs.
 *
 * observed: {
 *   hosts: { [host]: { exists, a: [], aaaa: [], cname: string|null, doubled: { cname, a: [] } | null } },
 *   txt: { [host]: [values] },
 *   caa: [{ tag, value }],          the CAA records that apply to the domain
 *   ns: [nameservers of the zone],
 * }
 * vercel: { misconfigured, configuredBy, ipv4: [], cname } from Vercel, if known.
 *
 * Returns { records: [record + { state, found, hint }], problems: [{ code, severity, message }], ready }
 * where state is 'ok', 'missing', 'wrong' or 'unknown', and `ready` means
 * every routing record points at Vercel.
 */
export function diagnose({ records, observed = {}, vercel = {} }) {
  const problems = []
  const hosts = observed.hosts || {}
  const recommendedIps = vercel.ipv4 || []
  const out = records.map(record => {
    if (record.type === 'TXT') {
      const found = txtValues(observed.txt?.[record.host])
      if (!observed.txt || !(record.host in observed.txt)) return { ...record, state: 'unknown', found }
      const ok = found.some(v => v === record.value || v.replace(/^"|"$/g, '') === record.value)
      return {
        ...record,
        state: ok ? 'ok' : found.length ? 'wrong' : 'missing',
        found,
        hint: ok ? null : found.length ? `We found ${found.map(v => `“${v}”`).join(', ')} there instead.` : null,
      }
    }

    const seen = hosts[record.host]
    if (!seen) return { ...record, state: 'unknown', found: [] }
    const a = seen.a || []
    const aaaa = seen.aaaa || []
    const cname = seen.cname ? stripDot(seen.cname) : null
    const found = cname ? [cname] : a

    if (record.type === 'A') {
      const vercelA = a.filter(ip => isVercelIp(ip, recommendedIps))
      const otherA = a.filter(ip => !isVercelIp(ip, recommendedIps))
      let state = 'missing'
      let hint = null
      if (cname && isVercelCname(cname, vercel.cname)) {
        // A CNAME (or ALIAS/flattened record) at the apex that already reaches Vercel works too
        state = 'ok'
      } else if (vercelA.length && !otherA.length) {
        state = 'ok'
      } else if (vercelA.length && otherA.length) {
        state = 'wrong'
        hint = `Delete the other A record${otherA.length > 1 ? 's' : ''} (${otherA.join(', ')}). With more than one, some visitors land on the old one.`
      } else if (otherA.length) {
        state = 'wrong'
        hint = otherA.every(isCloudflareIp)
          ? 'It points to Cloudflare’s proxy. Set this record to “DNS only” (the grey cloud) in Cloudflare.'
          : `It points to ${otherA.join(', ')} now. Change it to ${record.value}.`
      } else if (cname) {
        state = 'wrong'
        hint = `It’s a CNAME to ${cname} now. Replace it with an A record to ${record.value}.`
      }
      // Cloudflare's proxy brings its own AAAA records; switching it off removes them
      const proxied = a.length > 0 && a.every(isCloudflareIp)
      if (aaaa.length && !proxied) {
        problems.push(aaaaProblem(record.host, aaaa))
        if (state === 'ok') state = 'wrong'
      }
      if (state === 'missing' && seen.doubled?.a?.length) {
        hint = `We found it at ${record.host}.${registrableDomain(record.host)} instead. Your DNS provider adds the domain for you, so leave Name empty or type @.`
      }
      return { ...record, state, found, hint }
    }

    // CNAME
    let state = 'missing'
    let hint = null
    if (cname && isVercelCname(cname, vercel.cname)) {
      state = 'ok'
    } else if (cname && cname.startsWith(`${stripDot(record.value)}.`)) {
      state = 'wrong'
      hint = `Your DNS provider added your domain to the end of the value (${cname}). Type the value with a dot at the end: ${stripDot(record.value)}.`
    } else if (cname) {
      state = 'wrong'
      hint = `It points to ${cname} now. Change the value to ${record.value}.`
    } else if (a.length) {
      if (a.every(ip => isVercelIp(ip, recommendedIps))) {
        state = 'ok'
      } else {
        state = 'wrong'
        hint = a.every(isCloudflareIp)
          ? 'It points to Cloudflare’s proxy. Set this record to “DNS only” (the grey cloud) in Cloudflare.'
          : `There’s an A record to ${a.join(', ')} there now. Delete it and add the CNAME instead.`
      }
    }
    if (state === 'missing' && seen.doubled?.cname) {
      hint = `We found it at ${record.host}.${registrableDomain(record.host)} instead. In the Name field, type only “${record.name}”.`
    }
    if (aaaa.length && state !== 'ok' && !(a.length && a.every(isCloudflareIp))) {
      problems.push(aaaaProblem(record.host, aaaa))
    }
    return { ...record, state, found, hint }
  })

  const primary = out[0]
  const primaryHost = primary ? hosts[primary.host] : null
  if (primaryHost && primaryHost.exists === false && primary.state !== 'ok') {
    problems.unshift({
      code: 'nxdomain',
      severity: 'error',
      host: primary.host,
      message: `We can’t find ${registrableDomain(primary.host)} in DNS at all. Check the spelling, and that the domain is registered and paid for.`,
    })
  }

  const caa = Array.isArray(observed.caa) ? observed.caa : []
  const issuers = caa.filter(r => ['issue', 'issuewild'].includes(String(r.tag).toLowerCase()))
  if (issuers.length && !issuers.some(r => /^letsencrypt\.org\b/i.test(String(r.value).replace(/^"|"$/g, '').trim()))) {
    problems.push({
      code: 'caa',
      severity: 'error',
      message: 'Your domain has CAA records that don’t allow Let’s Encrypt, so it can’t get an HTTPS certificate. Add a CAA record: 0 issue "letsencrypt.org".',
    })
  }

  if (out.some(r => r.purpose === 'routing' && r.hint && r.hint.includes('Cloudflare’s proxy'))) {
    problems.push({ code: 'cloudflare-proxy', severity: 'error', message: 'Cloudflare’s proxy (the orange cloud) is on. Switch these records to “DNS only”, or the HTTPS certificate can’t be issued.' })
  }

  const routing = out.filter(r => r.purpose === 'routing')
  const ready = routing.length > 0 && routing.every(r => r.state === 'ok') && !problems.some(p => p.code === 'aaaa')
  return { records: out, problems, ready }
}

// --- DNS providers ------------------------------------------------------------

const PROVIDERS = [
  {
    id: 'cloudflare',
    name: 'Cloudflare',
    ns: /\.ns\.cloudflare\.com$/,
    url: () => 'https://dash.cloudflare.com/',
    steps: [
      'Open your domain, then DNS → Records.',
      'Add each record below. Set Proxy status to “DNS only” (grey cloud), not “Proxied”.',
    ],
  },
  {
    id: 'godaddy',
    name: 'GoDaddy',
    ns: /\.domaincontrol\.com$/,
    url: apex => `https://dcc.godaddy.com/manage/${apex}/dns`,
    steps: [
      'Open My Products → your domain → DNS.',
      'GoDaddy usually has an A record for @ set to “Parked”. Edit that one instead of adding a second, and delete any “Forwarding”.',
    ],
  },
  {
    id: 'namecheap',
    name: 'Namecheap',
    ns: /\.registrar-servers\.com$/,
    url: apex => `https://ap.www.namecheap.com/Domains/DomainControlPanel/${apex}/advancedns`,
    steps: [
      'Open Domain List → Manage → Advanced DNS.',
      'Delete the parking records Namecheap adds (“URL Redirect Record” and “CNAME www → parkingpage.namecheap.com”), then add the records below. Use @ for the root.',
    ],
  },
  {
    id: 'squarespace',
    name: 'Squarespace Domains',
    ns: /(\.googledomains\.com|\.squarespacedns\.com)$/,
    url: apex => `https://account.squarespace.com/domains/managed/${apex}/dns/dns-settings`,
    steps: ['Open Domains → your domain → DNS → DNS Settings.', 'Remove the Squarespace defaults for @ and www if they’re there, then add the records below as custom records.'],
  },
  {
    id: 'porkbun',
    name: 'Porkbun',
    ns: /\.porkbun\.com$/,
    url: () => 'https://porkbun.com/account/domainsSpeedy',
    steps: ['Open Domain Management → DNS next to your domain.', 'Leave “Host” empty for the root, and delete Porkbun’s parking ALIAS and CNAME records first.'],
  },
  {
    id: 'route53',
    name: 'Amazon Route 53',
    ns: /\.awsdns-\d+\.(com|net|org|co\.uk)$/,
    url: () => 'https://console.aws.amazon.com/route53/v2/hostedzones',
    steps: ['Open Hosted zones → your domain → Create record.', 'Leave “Record name” empty for the root.'],
  },
  {
    id: 'vercel',
    name: 'Vercel',
    ns: /\.vercel-dns\.com$/,
    url: () => 'https://vercel.com/dashboard/domains',
    steps: ['Your domain uses Vercel’s nameservers. Add the records in the Vercel account that owns the domain (Domains → your domain → DNS Records).'],
  },
  {
    id: 'hostinger',
    name: 'Hostinger',
    ns: /(\.dns-parking\.com|\.hostinger\.com)$/,
    url: apex => `https://hpanel.hostinger.com/domain/${apex}/dns`,
    steps: ['Open Domains → your domain → DNS / Nameservers.', 'Delete the existing A record for @ (and the CNAME for www) before adding the ones below.'],
  },
  {
    id: 'digitalocean',
    name: 'DigitalOcean',
    ns: /^ns[1-3]\.digitalocean\.com$/,
    url: apex => `https://cloud.digitalocean.com/networking/domains/${apex}`,
    steps: ['Open Networking → Domains → your domain.', 'Type @ for the root in the hostname field.'],
  },
  { id: 'netlify', name: 'Netlify DNS', ns: /\.nsone\.net$/, url: () => 'https://app.netlify.com/', steps: ['Open Domains → your domain → DNS records, and add the records below.'] },
  { id: 'ionos', name: 'IONOS', ns: /\.ui-dns\.(com|de|org|biz)$/, url: () => 'https://my.ionos.com/domains', steps: ['Open Domains & SSL → your domain → DNS.'] },
  { id: 'ovh', name: 'OVHcloud', ns: /\.ovh\.(net|ca)$/, url: () => 'https://www.ovh.com/manager/', steps: ['Open Web Cloud → Domain names → your domain → DNS zone.'] },
  { id: 'gandi', name: 'Gandi', ns: /\.gandi\.net$/, url: apex => `https://admin.gandi.net/domain/${apex}/records`, steps: ['Open Domain → your domain → DNS Records.'] },
  { id: 'namecom', name: 'Name.com', ns: /\.name\.com$/, url: apex => `https://www.name.com/account/domain/details/${apex}#dns`, steps: ['Open My Domains → your domain → Manage DNS Records.'] },
  { id: 'dynadot', name: 'Dynadot', ns: /\.dynadot\.com$/, url: () => 'https://www.dynadot.com/account/domain/name/list.html', steps: ['Open My Domains → your domain → DNS Settings.'] },
  { id: 'hover', name: 'Hover', ns: /\.hover\.com$/, url: () => 'https://www.hover.com/control_panel', steps: ['Open your domain → DNS → Add a record.'] },
  { id: 'spaceship', name: 'Spaceship', ns: /\.spaceship\.net$/, url: () => 'https://www.spaceship.com/application/domain-list-application/', steps: ['Open Domain list → your domain → Advanced DNS.'] },
  { id: 'namesilo', name: 'NameSilo', ns: /\.dnsowl\.com$/, url: () => 'https://www.namesilo.com/account_domains.php', steps: ['Open Domain Manager → the DNS icon next to your domain. Delete the parking records first.'] },
  { id: 'wix', name: 'Wix', ns: /\.wixdns\.net$/, url: () => 'https://manage.wix.com/account/domains', steps: ['Open Domains → ⋯ → Manage DNS Records.'] },
  { id: 'bluehost', name: 'Bluehost', ns: /\.bluehost\.com$/, url: () => 'https://my.bluehost.com/', steps: ['Open Domains → your domain → DNS.'] },
  { id: 'hostgator', name: 'HostGator', ns: /\.hostgator\.com$/, url: () => 'https://portal.hostgator.com/domains', steps: ['Open Domains → your domain → DNS records.'] },
  { id: 'dreamhost', name: 'DreamHost', ns: /\.dreamhost\.com$/, url: () => 'https://panel.dreamhost.com/', steps: ['Open Domains → Manage Websites → DNS.'] },
  { id: 'azure', name: 'Azure DNS', ns: /\.azure-dns\.(com|net|org|info)$/, url: () => 'https://portal.azure.com/', steps: ['Open your DNS zone → Record sets.'] },
  { id: 'hetzner', name: 'Hetzner', ns: /(\.hetzner\.com|\.your-server\.de|\.first-ns\.de|\.second-ns\.(com|de))$/, url: () => 'https://dns.hetzner.com/', steps: ['Open your zone and add the records below.'] },
  { id: 'dnsimple', name: 'DNSimple', ns: /\.dnsimple(-edge)?\.(com|net|org)$/, url: () => 'https://dnsimple.com/dashboard', steps: ['Open your domain → DNS → Manage records.'] },
  { id: 'cloudns', name: 'ClouDNS', ns: /\.cloudns\.net$/, url: () => 'https://www.cloudns.net/main/', steps: ['Open DNS Hosting → your zone.'] },
  { id: 'strato', name: 'STRATO', ns: /\.(rzone\.de|stratoserver\.net)$/, url: () => 'https://www.strato.de/apps/CustomerService', steps: ['Open Domains → Manage domain → DNS.'] },
  { id: 'onecom', name: 'one.com', ns: /\.one\.com$/, url: () => 'https://www.one.com/admin/', steps: ['Open Advanced settings → DNS settings.'] },
  { id: '123reg', name: '123 Reg', ns: /\.123-reg\.co\.uk$/, url: () => 'https://www.123-reg.co.uk/secure/', steps: ['Open your domain → Manage DNS → Advanced DNS.'] },
  { id: 'wordpress', name: 'WordPress.com', ns: /\.wordpress\.com$/, url: () => 'https://wordpress.com/domains/manage', steps: ['Open Upgrades → Domains → your domain → DNS records.'] },
]

/** Which DNS provider the zone's nameservers belong to, or null. */
export function detectProvider(nameservers, apex = '') {
  const list = (Array.isArray(nameservers) ? nameservers : []).map(stripDot).filter(Boolean)
  if (!list.length) return null
  for (const provider of PROVIDERS) {
    if (list.some(ns => provider.ns.test(ns))) {
      return { id: provider.id, name: provider.name, url: provider.url(apex), steps: provider.steps }
    }
  }
  return { id: 'other', name: null, url: null, steps: [], nameservers: list.slice(0, 4) }
}

// --- Where a writer's pages live ------------------------------------------------

/**
 * A writer's URLs: on their live domain when they have one (`origin` =
 * "https://example.com"), on bublr.life/<name> otherwise.
 */
export function siteUrls(username, origin = null) {
  const base = origin ? String(origin).replace(/\/+$/, '') : `${MAIN_ORIGIN}/${username}`
  return {
    onCustomDomain: Boolean(origin),
    home: base,
    post: slug => `${base}/${slug}`,
    product: id => `${base}/shop/${id}`,
    feed: `${base}/feed.xml`,
    podcastFeed: `${base}/podcast.xml`,
  }
}

/**
 * Where a path on a writer's domain lives on bublr.life, for when the domain
 * can't serve it (the subscription ended): "/" -> "/<name>", "/a-post" ->
 * "/<name>/a-post", "/shop/x" -> "/<name>/shop/x".
 */
export function mainSitePath(username, path = '/') {
  const clean = `/${String(path || '').replace(/^\/+/, '')}`.replace(/\/+$/, '')
  const first = clean.split(/[/?#]/)[1] || ''
  // Already a bublr.life-style path, or one of Bublr's own pages
  if (first === username) return clean
  if (APP_ROUTES.includes(first) || clean === '/sitemap.xml' || clean === '/robots.txt') return clean
  return clean ? `/${username}${clean}` : `/${username}`
}

// Bublr's own pages: on a writer's domain these send the visitor to bublr.life.
export const APP_ROUTES = [
  'dashboard', 'explore', 'signup', 'login', 'onboarding', 'settings', 'about', 'docs', 'changelog',
  'compare', 'privacy', 'terms', 'comeback', 'draft', 'admin', 'logout',
]
