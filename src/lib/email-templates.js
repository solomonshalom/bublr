// The HTML of every email Bublr sends, in one minimal look: Bublr's greys and
// Inter, no card or grey box, a text link instead of a dark button.
//
// Dark mode has to work two ways:
// - Apple Mail, iOS Mail, Outlook for Mac, Hey etc. read prefers-color-scheme,
//   so the <style> block swaps in Bublr's dark greys.
// - Gmail (web, Android, iOS) ignores that CSS and recolours the email itself
//   (Android inverts light backgrounds and dark text; iOS inverts everything).
//   So the light design uses only a light background, near-black text and
//   mid greys around 44% lightness, which land on readable greys when
//   inverted. Nothing depends on a dark fill (a dark button would vanish on
//   Android's dark background), and the brand is text, not a logo image.
// Outlook.com's own dark mode gets the same palette through [data-ogs*]
// selectors, in a second <style> block so a client that rejects attribute
// selectors drops only that block.
//
// No Resend import here: the profile settings modal imports
// NEWSLETTER_TEMPLATE in the browser.

import { escapeHtml } from './escape'

const FONT = "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif"

// --grey-1/-3/-5 from src/pages/_app.js, light and dark
const LIGHT = { bg: '#fcfcfc', ink: '#171717', soft: '#6f6f6f', rule: '#e5e5e5' }
const DARK = { bg: '#171717', ink: '#fcfcfc', soft: '#a3a3a3', rule: '#2e2e2e' }

export const DEFAULT_POST_COLOR = '#4D96FF'

const HEAD_STYLES = `<style>
    body { margin: 0; padding: 0; -webkit-text-size-adjust: 100%; }
    @media (max-width: 600px) {
      .em-wrap { padding: 32px 20px !important; }
      .em-title { font-size: 24px !important; }
    }
    @media (prefers-color-scheme: dark) {
      .em-bg { background-color: ${DARK.bg} !important; }
      .em-ink, .em-ink a { color: ${DARK.ink} !important; }
      .em-soft, .em-soft a { color: ${DARK.soft} !important; }
      .em-rule { border-color: ${DARK.rule} !important; }
    }
  </style>
  <style>
    [data-ogsb] .em-bg { background-color: ${DARK.bg} !important; }
    [data-ogsc] .em-ink, [data-ogsc] .em-ink a { color: ${DARK.ink} !important; }
    [data-ogsc] .em-soft, [data-ogsc] .em-soft a { color: ${DARK.soft} !important; }
  </style>`

// Hidden text that inbox lists show after the subject. The trailing
// zero-width characters stop clients from padding it out with body text.
function preheaderHtml(text) {
  if (!text) return ''
  return `<div style="display:none; max-height:0; overflow:hidden; opacity:0; mso-hide:all;">${text}${'&#8199;&#847;'.repeat(40)}</div>`
}

/** The whole document. `rows` are <tr> strings from the helpers below. */
export function emailDocument({ title, preheader = '', rows }) {
  return `<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="x-apple-disable-message-reformatting">
  <meta name="color-scheme" content="light dark">
  <meta name="supported-color-schemes" content="light dark">
  <title>${title}</title>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500&display=swap" rel="stylesheet">
  ${HEAD_STYLES}
</head>
<body class="em-bg" style="margin:0; padding:0; background-color:${LIGHT.bg};">
  ${preheaderHtml(preheader)}
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${LIGHT.bg}" class="em-bg" style="background-color:${LIGHT.bg};">
    <tr>
      <td align="center" class="em-wrap" style="padding:56px 24px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:520px;">
${rows.filter(Boolean).join('\n')}
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
`
}

/** Who it's from: a small round photo (optional) and a name. */
export function bylineRow({ name, photo = '' }) {
  const photoCell = photo
    ? `
                  <td valign="middle" style="padding-right:10px;">
                    <img src="${photo}" width="24" height="24" alt="" style="display:block; width:24px; height:24px; border-radius:50%; border:0;">
                  </td>`
    : ''
  return `          <tr>
            <td style="padding-bottom:20px;">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                <tr>${photoCell}
                  <td valign="middle" class="em-ink" style="font-family:${FONT}; font-size:14px; font-weight:500; color:${LIGHT.ink};">${name}</td>
                </tr>
              </table>
            </td>
          </tr>`
}

export function titleRow(text, href = '') {
  const inner = href
    ? `<a href="${href}" class="em-ink" style="color:${LIGHT.ink}; text-decoration:none;">${text}</a>`
    : text
  return `          <tr>
            <td class="em-title em-ink" style="padding-bottom:20px; font-family:${FONT}; font-size:26px; line-height:1.3; font-weight:500; letter-spacing:-0.01em; color:${LIGHT.ink};">${inner}</td>
          </tr>`
}

/** A paragraph in the soft grey. `space` is the gap below it. */
export function textRow(html, { size = 16, space = 20 } = {}) {
  return `          <tr>
            <td class="em-soft" style="padding-bottom:${space}px; font-family:${FONT}; font-size:${size}px; line-height:1.7; color:${LIGHT.soft};">${html}</td>
          </tr>`
}

/** The one call to action: an underlined link, the underline in `accent` (the text colour by default, so it follows dark mode). */
export function linkRow(label, href, { accent = 'currentColor' } = {}) {
  return `          <tr>
            <td style="padding-top:12px; padding-bottom:56px; font-family:${FONT}; font-size:15px; font-weight:500;">
              <a href="${href}" class="em-ink" style="color:${LIGHT.ink}; text-decoration:underline; text-underline-offset:4px; text-decoration-color:${accent};">${label}</a>
            </td>
          </tr>`
}

/** Label/value lines with hairlines between them (order details). */
export function detailRows(pairs) {
  return pairs
    .map(
      ([label, value]) => `          <tr>
            <td class="em-rule" style="border-top:1px solid ${LIGHT.rule}; padding:10px 0; font-family:${FONT}; font-size:14px; line-height:1.5;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td valign="top" width="84" class="em-soft" style="width:84px; font-family:${FONT}; font-size:14px; color:${LIGHT.soft};">${label}</td>
                  <td valign="top" class="em-ink" style="font-family:${FONT}; font-size:14px; color:${LIGHT.ink};">${value}</td>
                </tr>
              </table>
            </td>
          </tr>`
    )
    .join('\n')
}

export function footerRow(html) {
  return `          <tr>
            <td class="em-rule em-soft" style="border-top:1px solid ${LIGHT.rule}; padding-top:24px; font-family:${FONT}; font-size:12px; line-height:1.6; color:${LIGHT.soft};">${html}</td>
          </tr>`
}

function footerLink(label, href) {
  return `<a href="${href}" class="em-soft" style="color:${LIGHT.soft}; text-decoration:underline;">${label}</a>`
}

// ---------------------------------------------------------------------------
// Text helpers

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'" }

/** Post HTML to one line of plain text (tags out, entities decoded). */
export function toPlainText(html) {
  return String(html ?? '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+\d*);/gi, (m, code) => {
      if (code[0] === '#') {
        const n = code[1] === 'x' || code[1] === 'X' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10)
        return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m
      }
      return ENTITIES[code.toLowerCase()] ?? m
    })
    .replace(/\s+/g, ' ')
    .trim()
}

/** Cut at a word boundary, adding "…" when anything was cut. */
export function clip(text, max) {
  if (text.length <= max) return text
  const cut = text.slice(0, max)
  const space = cut.lastIndexOf(' ')
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s.,;:!?-]+$/, '')}…`
}

const safeUrl = url => (/^https?:\/\//i.test(String(url || '')) ? escapeHtml(url) : '')
const safeColor = color => (/^#[0-9a-f]{3,8}$/i.test(String(color || '')) ? color : DEFAULT_POST_COLOR)

// ---------------------------------------------------------------------------
// Newsletter: a writer's new post (or podcast episode)

// Values arrive already escaped, or as {{placeholders}} for the custom template
function newsletterHtml({ authorName, authorPhoto, title, preview, preheader, postUrl, postColor, unsubscribeUrl, ctaLabel }) {
  return emailDocument({
    title,
    preheader,
    rows: [
      bylineRow({ name: authorName, photo: authorPhoto }),
      titleRow(title, postUrl),
      preview ? textRow(preview, { space: 20 }) : '',
      linkRow(ctaLabel, postUrl, { accent: postColor }),
      footerRow(`You're getting this because you subscribed to ${authorName} on Bublr.<br>${footerLink('Unsubscribe', unsubscribeUrl)}`),
    ],
  })
}

/**
 * The newsletter email for a published post.
 * `ctaLabel` is HTML from our own code (the episode email passes
 * "▶&nbsp; Listen · 12 min"); everything else is escaped here.
 */
export function newPostEmailHtml({
  authorName,
  authorPhoto,
  postTitle,
  postExcerpt,
  postContent,
  postUrl,
  postColor,
  unsubscribeUrl,
  ctaLabel = 'Keep reading&nbsp;&rarr;',
  actionText = 'published a new post',
}) {
  const name = escapeHtml(authorName || 'A writer')
  const title = escapeHtml(toPlainText(postTitle) || 'New post')
  const preview = escapeHtml(clip(toPlainText(postContent), 320))
  const excerpt = escapeHtml(clip(toPlainText(postExcerpt), 200))
  return newsletterHtml({
    authorName: name,
    authorPhoto: safeUrl(authorPhoto),
    title,
    preview,
    preheader: excerpt || `${name} ${escapeHtml(actionText)}`,
    postUrl: escapeHtml(postUrl),
    postColor: safeColor(postColor),
    unsubscribeUrl: escapeHtml(unsubscribeUrl),
    ctaLabel,
  })
}

/**
 * The same email as a writer's starting point for a custom template
 * (Profile settings → Newsletter email template). Every value is a
 * {{placeholder}} that replaceTemplatePlaceholders() in resend.js fills in.
 */
export const NEWSLETTER_TEMPLATE = newsletterHtml({
  authorName: '{{authorName}}',
  authorPhoto: '{{authorPhoto}}',
  title: '{{title}}',
  preview: '{{content}}…',
  preheader: '{{excerpt}}',
  postUrl: '{{postUrl}}',
  postColor: '{{postColor}}',
  unsubscribeUrl: '{{unsubscribeUrl}}',
  ctaLabel: 'Keep reading&nbsp;&rarr;',
})

// ---------------------------------------------------------------------------
// Bublr's own emails

const BUBLR_URL = 'https://bublr.life'

/** Double opt-in for a newsletter sign-up. */
export function confirmationEmailHtml({ name, url }) {
  const who = escapeHtml(name)
  return emailDocument({
    title: 'Confirm your subscription',
    preheader: `Confirm to get ${who}'s new posts by email.`,
    rows: [
      bylineRow({ name: who }),
      titleRow('Confirm your subscription'),
      textRow(
        `Confirm below to get an email whenever ${who} publishes a new post on Bublr. If this wasn't you, ignore this email and nothing will happen.`
      ),
      linkRow('Confirm subscription&nbsp;&rarr;', escapeHtml(url)),
      footerRow(`Someone entered this address on ${who}'s ${footerLink('Bublr', BUBLR_URL)} home.`),
    ],
  })
}

/** Pro subscription activated / canceled / expired. */
export function subscriptionEmailHtml({ heading, userName, message, ctaText, ctaUrl, baseUrl = BUBLR_URL }) {
  return emailDocument({
    title: escapeHtml(heading),
    preheader: escapeHtml(message),
    rows: [
      bylineRow({ name: 'Bublr' }),
      titleRow(escapeHtml(heading)),
      textRow(`Hi${userName ? ` ${escapeHtml(userName)}` : ''},`, { space: 12 }),
      textRow(escapeHtml(message)),
      linkRow(`${escapeHtml(ctaText)}&nbsp;&rarr;`, escapeHtml(ctaUrl)),
      footerRow(`${footerLink('Bublr', escapeHtml(baseUrl))} · A minimal writing platform`),
    ],
  })
}

/** A writer's shop made a sale. `rows` are [label, value] pairs in plain text. */
export function shopOrderEmailHtml({ writerName, provider, rows, ordersUrl, baseUrl = BUBLR_URL }) {
  return emailDocument({
    title: 'You made a sale',
    preheader: escapeHtml(rows[0] ? `${rows[0][1]}` : 'Someone bought from your Bublr shop.'),
    rows: [
      bylineRow({ name: 'Bublr' }),
      titleRow('You made a sale'),
      textRow(
        `Hi${writerName ? ` ${escapeHtml(writerName)}` : ''}, someone bought from your Bublr shop. The payment went straight to your ${escapeHtml(provider)} account.`,
        { space: 24 }
      ),
      detailRows(rows.map(([k, v]) => [escapeHtml(k), escapeHtml(v)])),
      linkRow('See all orders&nbsp;&rarr;', escapeHtml(ordersUrl)),
      footerRow(`${footerLink('Bublr', escapeHtml(baseUrl))} · A minimal writing platform`),
    ],
  })
}
