// Custom domains, the pure parts: reading what writers type, the records a
// domain needs, what the records we found mean, DNS providers, and the
// host-based rewrite in next.config.js that sends writers' domains to
// src/pages/_sites.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const cd = await import('../../src/lib/custom-domains.js')
const { rebaseUrls, withoutBublrSuffix } = await import('../../src/lib/site-pages.js')

test('domain input: URLs, capitals, ports, paths and trailing dots are cleaned up', () => {
  const cases = {
    'https://www.Example.com/about?x=1': 'www.example.com',
    'http://example.com:8080': 'example.com',
    'Example.COM.': 'example.com',
    '  blog.example.co.uk  ': 'blog.example.co.uk',
    '//example.org/': 'example.org',
    'https://user:pass@example.net/x': 'example.net',
  }
  for (const [typed, domain] of Object.entries(cases)) {
    const parsed = cd.parseDomainInput(typed)
    assert.equal(parsed.error, undefined, typed)
    assert.equal(parsed.domain, domain, typed)
  }
  assert.equal(cd.parseDomainInput('https://example.com/x').note, 'We’ll use example.com.')
  assert.equal(cd.parseDomainInput('example.com').note, null)
})

test('domain input: international domains become punycode and are shown in their own letters', () => {
  const parsed = cd.parseDomainInput('Bücher.de')
  assert.equal(parsed.domain, 'xn--bcher-kva.de')
  assert.equal(parsed.display, 'bücher.de')
  assert.equal(cd.displayDomain('xn--mnchen-3ya.de'), 'münchen.de')
  assert.equal(cd.displayDomain('blog.xn--bcher-kva.de'), 'blog.bücher.de')
  assert.equal(cd.displayDomain('example.com'), 'example.com')
  assert.equal(cd.displayDomain('xn--!!.com'), 'xn--!!.com')
})

test('domain input: things that can never work get a plain-words reason', () => {
  const refused = [
    ['', /Type the domain/],
    ['me@example.com', /email address/],
    ['192.168.1.10', /IP address/],
    ['[::1]', /IP address/],
    ['*.example.com', /Wildcard/],
    ['example', /Add the ending/],
    ['exa mple.com', /no spaces/],
    ['-bad-.com', /dash/],
    ['co.uk', /domain ending/],
    ['myblog.test', /can’t be reached/],
    ['bublr.life', /Bublr’s own/],
    ['grace.bublr.life', /Bublr’s own/],
    ['grace.vercel.app', /Vercel/],
    ['grace.substack.com', /Substack/],
    ['grace.github.io', /GitHub Pages/],
    [`${'a'.repeat(64)}.com`, /doesn’t look like a domain/],
  ]
  for (const [typed, reason] of refused) {
    const parsed = cd.parseDomainInput(typed)
    assert.ok(parsed.error, `${typed} should be refused`)
    assert.match(parsed.error, reason, typed)
  }
  assert.equal(cd.parseDomainInput('me@example.com').suggestion, 'example.com')
  assert.equal(cd.parseDomainInput('*.example.com').suggestion, 'example.com')
})

test('domain kinds and www twins', () => {
  assert.equal(cd.domainKind('example.com'), 'apex')
  assert.equal(cd.domainKind('example.co.uk'), 'apex')
  assert.equal(cd.domainKind('www.example.co.uk'), 'www')
  assert.equal(cd.domainKind('blog.example.com'), 'subdomain')
  assert.equal(cd.wwwTwin('example.com'), 'www.example.com')
  assert.equal(cd.wwwTwin('www.example.com'), 'example.com')
  assert.equal(cd.wwwTwin('blog.example.com'), null)
  assert.equal(cd.relativeName('_vercel.example.com', 'example.com'), '_vercel')
  assert.equal(cd.relativeName('a.b.example.co.uk', 'example.co.uk'), 'a.b')
  assert.equal(cd.relativeName('example.com', 'example.com'), '@')
})

test('required records: the project’s own A/CNAME values, the www twin and ownership TXT records', () => {
  const records = cd.requiredRecords({
    domain: 'example.com',
    twin: 'www.example.com',
    recommended: { ipv4: ['216.198.79.1'], cname: 'd1d4fc829fe7bc7c.vercel-dns-017.com.' },
    verification: [{ type: 'TXT', domain: '_vercel.example.com', value: 'vc-domain-verify=example.com,abc' }, { type: 'TXT', domain: '_vercel.example.com', value: 'vc-domain-verify=example.com,abc' }],
  })
  assert.deepEqual(
    records.map(r => [r.type, r.name, r.value, r.purpose]),
    [
      ['A', '@', '216.198.79.1', 'routing'],
      ['CNAME', 'www', 'd1d4fc829fe7bc7c.vercel-dns-017.com', 'routing'],
      ['TXT', '_vercel', 'vc-domain-verify=example.com,abc', 'vercel-ownership'],
    ]
  )
  const sub = cd.requiredRecords({ domain: 'blog.example.co.uk' })
  assert.deepEqual(sub.map(r => [r.type, r.name, r.value]), [['CNAME', 'blog', 'cname.vercel-dns.com']])
  const apex = cd.requiredRecords({ domain: 'example.com' })
  assert.deepEqual(apex.map(r => [r.type, r.name, r.value]), [['A', '@', '76.76.21.21']])
})

const records = cd.requiredRecords({ domain: 'example.com', twin: 'www.example.com' })
const host = (over = {}) => ({ exists: true, a: [], aaaa: [], cname: null, ...over })

test('diagnosis: records that point at Vercel are found, and the domain is ready', () => {
  const result = cd.diagnose({
    records,
    observed: { hosts: { 'example.com': host({ a: ['76.76.21.21'] }), 'www.example.com': host({ cname: 'cname.vercel-dns.com.' }) }, caa: [], ns: [] },
  })
  assert.deepEqual(result.records.map(r => r.state), ['ok', 'ok'])
  assert.equal(result.ready, true)
  assert.deepEqual(result.problems, [])
})

test('diagnosis: an old host, a second A record, IPv6 and a parking CNAME each get their own fix', () => {
  const old = cd.diagnose({ records, observed: { hosts: { 'example.com': host({ a: ['34.102.136.180'] }), 'www.example.com': host({ cname: 'parkingpage.namecheap.com' }) } } })
  assert.equal(old.records[0].state, 'wrong')
  assert.match(old.records[0].hint, /points to 34\.102\.136\.180 now\. Change it to 76\.76\.21\.21/)
  assert.match(old.records[1].hint, /parkingpage\.namecheap\.com/)
  assert.equal(old.ready, false)

  const extra = cd.diagnose({ records, observed: { hosts: { 'example.com': host({ a: ['76.76.21.21', '1.2.3.4'] }), 'www.example.com': host({ cname: 'cname.vercel-dns.com' }) } } })
  assert.equal(extra.records[0].state, 'wrong')
  assert.match(extra.records[0].hint, /Delete the other A record \(1\.2\.3\.4\)/)

  const v6 = cd.diagnose({ records, observed: { hosts: { 'example.com': host({ a: ['76.76.21.21'], aaaa: ['2606:4700::1'] }), 'www.example.com': host({ cname: 'cname.vercel-dns.com' }) } } })
  assert.equal(v6.ready, false)
  assert.ok(v6.problems.some(p => p.code === 'aaaa' && /Delete it/.test(p.message)))
})

test('diagnosis: Cloudflare’s proxy, a CNAME with the domain glued on, and a name typed in full', () => {
  const proxied = cd.diagnose({ records, observed: { hosts: { 'example.com': host({ a: ['104.21.3.4', '172.67.1.2'], aaaa: ['2606:4700::1'] }), 'www.example.com': host({ a: ['104.21.3.4'], aaaa: ['2606:4700::1'] }) } } })
  assert.match(proxied.records[0].hint, /DNS only/)
  assert.ok(proxied.problems.some(p => p.code === 'cloudflare-proxy'))
  // The proxy's own IPv6 addresses go away with it: one fix, not three
  assert.deepEqual(proxied.problems.map(p => p.code), ['cloudflare-proxy'])

  const sub = cd.requiredRecords({ domain: 'blog.example.com' })
  const glued = cd.diagnose({ records: sub, observed: { hosts: { 'blog.example.com': host({ cname: 'cname.vercel-dns.com.example.com' }) } } })
  assert.match(glued.records[0].hint, /dot at the end/)

  const doubled = cd.diagnose({ records: sub, observed: { hosts: { 'blog.example.com': host({ doubled: { cname: 'cname.vercel-dns.com', a: [] } }) } } })
  assert.equal(doubled.records[0].state, 'missing')
  assert.match(doubled.records[0].hint, /type only “blog”/)
})

test('diagnosis: a missing domain, a CAA record that blocks the certificate, and ALIAS records at the apex', () => {
  const gone = cd.diagnose({ records, observed: { hosts: { 'example.com': host({ exists: false }), 'www.example.com': host({ exists: false }) } } })
  assert.equal(gone.problems[0].code, 'nxdomain')

  const caa = cd.diagnose({
    records,
    observed: { hosts: { 'example.com': host({ a: ['76.76.21.21'] }), 'www.example.com': host({ cname: 'cname.vercel-dns.com' }) }, caa: [{ tag: 'issue', value: 'digicert.com' }] },
  })
  assert.ok(caa.problems.some(p => p.code === 'caa' && /letsencrypt\.org/.test(p.message)))
  const allowed = cd.diagnose({
    records,
    observed: { hosts: { 'example.com': host({ a: ['76.76.21.21'] }), 'www.example.com': host({ cname: 'cname.vercel-dns.com' }) }, caa: [{ tag: 'issue', value: 'letsencrypt.org' }] },
  })
  assert.deepEqual(allowed.problems, [])

  const alias = cd.diagnose({ records, observed: { hosts: { 'example.com': host({ cname: 'abc.vercel-dns-017.com' }), 'www.example.com': host({ cname: 'abc.vercel-dns-017.com' }) } } })
  assert.equal(alias.ready, true)

  const txt = cd.requiredRecords({ domain: 'example.com', verification: [{ type: 'TXT', domain: '_vercel.example.com', value: 'vc=1' }] })
  const txtSeen = cd.diagnose({ records: txt, observed: { hosts: { 'example.com': host({ a: ['76.76.21.21'] }) }, txt: { '_vercel.example.com': ['vc=0'] } } })
  assert.equal(txtSeen.records[1].state, 'wrong')
  assert.match(txtSeen.records[1].hint, /vc=0/)
})

test('DNS providers are recognised from the nameservers', () => {
  assert.equal(cd.detectProvider(['ada.ns.cloudflare.com', 'bob.ns.cloudflare.com'], 'example.com').name, 'Cloudflare')
  assert.equal(cd.detectProvider(['ns51.domaincontrol.com.'], 'example.com').url, 'https://dcc.godaddy.com/manage/example.com/dns')
  assert.match(cd.detectProvider(['dns1.registrar-servers.com'], 'example.com').url, /example\.com\/advancedns$/)
  assert.equal(cd.detectProvider(['ns-1.awsdns-01.org'], 'x.com').id, 'route53')
  assert.equal(cd.detectProvider(['ns1.example-dns.net'], 'x.com').id, 'other')
  assert.equal(cd.detectProvider([], 'x.com'), null)
})

test('app hosts: Bublr itself and previews are never treated as a writer’s domain', () => {
  for (const h of ['bublr.life', 'WWW.bublr.life', 'www.bublr.life:443', 'staging.bublr.life', 'bublr-git-main.vercel.app', 'localhost:3000', '127.0.0.1', '']) {
    assert.equal(cd.isAppHost(h), true, h)
  }
  for (const h of ['example.com', 'evilbublr.life', 'bublr.life.evil.com', 'myblog.localhost']) {
    assert.equal(cd.isAppHost(h), false, h)
  }
  assert.equal(cd.normalizeHost('Example.com.:443'), 'example.com')
})

test('next.config.js: the rewrite sends writers’ domains to _sites and leaves Bublr, files and the API alone', async () => {
  const config = require('../../next.config.js')
  assert.deepEqual(config._appHosts.APP_HOSTS, cd.APP_HOSTS)
  assert.deepEqual(config._appHosts.APP_HOST_SUFFIXES, cd.APP_HOST_SUFFIXES)

  const hostRe = new RegExp(`^${config._customDomainHost()}$`)
  for (const h of ['bublr.life', 'www.bublr.life', 'localhost', '127.0.0.1', 'staging.bublr.life', 'x.vercel.app', 'example.com', 'evilbublr.life', 'blog.example.co.uk']) {
    assert.equal(hostRe.test(h), !cd.isAppHost(h), h)
  }
  assert.equal('example.com'.match(hostRe).groups.site, 'example.com')

  const { pathToRegexp } = require('next/dist/compiled/path-to-regexp')
  const { beforeFiles, afterFiles } = await config.rewrites()
  assert.ok(afterFiles.some(r => r.source === '/map-tiles/:path*'))
  const routed = path => beforeFiles.find(r => pathToRegexp(r.source).test(path))?.destination || null
  assert.equal(routed('/'), '/_sites/:site')
  assert.equal(routed('/a-post'), '/_sites/:site/:path')
  assert.equal(routed('/shop/abc123'), '/_sites/:site/:path')
  assert.equal(routed('/grace/a-post'), '/_sites/:site/:path')
  assert.equal(routed('/feed.xml'), '/_sites/:site/:file')
  assert.equal(routed('/robots.txt'), '/_sites/:site/:file')
  assert.equal(routed('/rss.xml'), '/_sites/:site/feed.xml')
  for (const untouched of ['/_next/static/chunks/main.js', '/_next/data/b/x.json', '/api/newsletter/subscribe', '/favicon.ico', '/images/logo.png', '/.well-known/acme-challenge/x', '/map-tiles/planet', '/manifest.json', '/_sites/example.com']) {
    assert.equal(routed(untouched), null, untouched)
  }
})

test('next.config.js: writers’ domains get HSTS for their own host only', async () => {
  const config = require('../../next.config.js')
  const rules = await config.headers()
  const hsts = rules.map(r => [r.has ? 'custom' : 'all', r.headers.find(h => h.key === 'Strict-Transport-Security')?.value]).filter(([, v]) => v)
  assert.deepEqual(hsts, [
    ['all', 'max-age=31536000; includeSubDomains; preload'],
    ['custom', 'max-age=31536000'],
  ])
  assert.equal(rules[rules.length - 1].has[0].value, config._customDomainHost())
})

test('site URLs and bublr.life fallbacks', () => {
  const onDomain = cd.siteUrls('grace', 'https://grace.com/')
  assert.equal(onDomain.post('hello'), 'https://grace.com/hello')
  assert.equal(onDomain.feed, 'https://grace.com/feed.xml')
  const onBublr = cd.siteUrls('grace')
  assert.equal(onBublr.home, 'https://bublr.life/grace')
  assert.equal(onBublr.product('p1'), 'https://bublr.life/grace/shop/p1')
  assert.equal(cd.mainSitePath('grace', '/'), '/grace')
  assert.equal(cd.mainSitePath('grace', '/hello'), '/grace/hello')
  assert.equal(cd.mainSitePath('grace', '/shop/p1/'), '/grace/shop/p1')
  assert.equal(cd.mainSitePath('grace', '/grace/hello'), '/grace/hello')
  assert.equal(cd.mainSitePath('grace', '/dashboard'), '/dashboard')
  assert.equal(cd.mainSitePath('grace', '/sitemap.xml'), '/sitemap.xml')
  assert.equal(cd.mainSitePath('grace', '/hello?ref=x'), '/grace/hello?ref=x')
})

test('post pages on a writer’s domain: bublr.life URLs move to the domain, the post itself is untouched', () => {
  const props = {
    post: { content: '<a href="https://bublr.life/grace/other">link</a>', author: { name: 'grace' } },
    seo: {
      title: 'Hello - Grace | Bublr',
      url: '/grace/hello',
      canonicalUrl: 'https://bublr.life/grace/hello',
      authorUrl: 'https://bublr.life/grace',
      blogPostingSchema: { url: 'https://bublr.life/grace/hello', publisher: { '@id': 'https://bublr.life/#organization' }, list: ['https://bublr.life/grace?x=1'] },
    },
    other: 'https://bublr.life/graceful/hello',
  }
  const out = rebaseUrls(props, { username: 'grace', origin: 'https://grace.com' })
  assert.equal(out.seo.url, '/hello')
  assert.equal(out.seo.canonicalUrl, 'https://grace.com/hello')
  assert.equal(out.seo.authorUrl, 'https://grace.com')
  assert.equal(out.seo.blogPostingSchema.url, 'https://grace.com/hello')
  assert.equal(out.seo.blogPostingSchema.publisher['@id'], 'https://bublr.life/#organization')
  assert.equal(out.seo.blogPostingSchema.list[0], 'https://grace.com/?x=1')
  assert.equal(out.other, 'https://bublr.life/graceful/hello')
  assert.equal(out.post.content, props.post.content)
  assert.equal(withoutBublrSuffix(out.seo.title), 'Hello - Grace')
})
