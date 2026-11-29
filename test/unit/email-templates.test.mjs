import { test } from 'node:test'
import assert from 'node:assert/strict'

import {
  newPostEmailHtml,
  confirmationEmailHtml,
  subscriptionEmailHtml,
  shopOrderEmailHtml,
  NEWSLETTER_TEMPLATE,
  DEFAULT_POST_COLOR,
  toPlainText,
  clip,
} from '../../src/lib/email-templates.js'

const post = {
  authorName: 'Maya <b>Ellis</b>',
  authorPhoto: 'https://example.com/me.png',
  postTitle: '<p>Tea &amp; <i>toast</i></p>',
  postExcerpt: '<p>Short and sweet.</p>',
  postContent: '<p>First paragraph.</p><p>Second &amp; last.</p>',
  postUrl: 'https://bublr.life/maya/tea',
  postColor: '#E8505B',
  unsubscribeUrl: 'https://bublr.life/api/newsletter/unsubscribe?u=maya&t=abc',
}

const allEmails = () => ({
  post: newPostEmailHtml(post),
  confirm: confirmationEmailHtml({ name: 'Maya', url: 'https://bublr.life/api/newsletter/confirm?t=1' }),
  subscription: subscriptionEmailHtml({ heading: 'Your subscription is active', userName: 'Maya', message: 'Thanks!', ctaText: 'Set Up Your Domain', ctaUrl: 'https://bublr.life/dashboard' }),
  shop: shopOrderEmailHtml({ writerName: 'Maya', provider: 'Stripe', rows: [['Item', 'Zine'], ['Paid', '$12.00']], ordersUrl: 'https://bublr.life/dashboard/settings/shop' }),
  template: NEWSLETTER_TEMPLATE,
})

test('toPlainText drops tags, keeps words apart and decodes entities', () => {
  assert.equal(toPlainText('<p>One.</p><p>Two &amp; three&nbsp;&#39;four&#39; &#x2014; five</p>'), "One. Two & three 'four' — five")
  assert.equal(toPlainText(null), '')
})

test('clip cuts at a word and adds an ellipsis only when it cut', () => {
  assert.equal(clip('short', 10), 'short')
  assert.equal(clip('the quick brown fox jumps', 18), 'the quick brown…')
})

test('the newsletter email escapes what writers type and keeps the post colour', () => {
  const html = newPostEmailHtml(post)
  assert.doesNotMatch(html, /<b>|<i>|<p>First/)
  assert.match(html, /Maya &lt;b&gt;Ellis&lt;\/b&gt;/)
  assert.match(html, /Tea &amp; toast/)
  assert.match(html, /First paragraph\. Second &amp; last\./)
  assert.match(html, /text-decoration-color:#E8505B/)
  assert.match(html, /unsubscribe\?u=maya&amp;t=abc/)
  assert.match(html, /Short and sweet\./) // inbox preview line
  assert.match(html, /Keep reading/)
})

test('the newsletter email refuses odd photo URLs and colours', () => {
  const html = newPostEmailHtml({ ...post, authorPhoto: 'javascript:alert(1)', postColor: 'red;background:url(x)' })
  assert.doesNotMatch(html, /javascript:/)
  assert.doesNotMatch(html, /<img/)
  assert.match(html, new RegExp(`text-decoration-color:${DEFAULT_POST_COLOR}`))
})

test('episode emails show the listen label from resend.js', () => {
  const html = newPostEmailHtml({ ...post, ctaLabel: '▶&nbsp; Listen · 34 min', actionText: 'published a new episode' })
  assert.match(html, /▶&nbsp; Listen · 34 min/)
  assert.doesNotMatch(html, /Keep reading/)
})

test('order details are escaped', () => {
  const html = shopOrderEmailHtml({ writerName: 'M', provider: 'Stripe', rows: [['Buyer', '<img src=x onerror=1>']], ordersUrl: 'https://bublr.life/x' })
  assert.doesNotMatch(html, /<img src=x/)
  assert.match(html, /&lt;img src=x onerror=1&gt;/)
})

test('every email carries its own dark mode and survives Gmail inverting it', () => {
  for (const [name, html] of Object.entries(allEmails())) {
    assert.match(html, /<meta name="color-scheme" content="light dark">/, name)
    assert.match(html, /@media \(prefers-color-scheme: dark\)/, name)
    // Gmail ignores that CSS and inverts colours itself, so nothing may rely
    // on a dark fill (it would sink into Gmail's dark background)
    const fills = [...html.matchAll(/background(?:-color)?:\s*(#[0-9a-f]{3,8})/gi)].map(m => m[1].toLowerCase())
    const inlineFills = fills.filter(c => c !== '#171717') // #171717 only appears inside the dark-mode CSS
    assert.ok(inlineFills.every(c => c === '#fcfcfc'), `${name}: ${inlineFills}`)
    assert.doesNotMatch(html, /<img[^>]+logo/i, name)
  }
})

test('the custom-template starting point uses every placeholder and passes the template API checks', () => {
  for (const tag of ['title', 'excerpt', 'content', 'authorName', 'authorPhoto', 'postUrl', 'postColor', 'unsubscribeUrl']) {
    assert.ok(NEWSLETTER_TEMPLATE.includes(`{{${tag}}}`), tag)
  }
  assert.ok(NEWSLETTER_TEMPLATE.length < 50000)
  // Same design as the default email
  const filled = NEWSLETTER_TEMPLATE.replace(/\{\{\w+\}\}/g, 'x')
  assert.doesNotMatch(filled, /\{\{/)
  assert.ok(NEWSLETTER_TEMPLATE.includes('Keep reading'))
})
