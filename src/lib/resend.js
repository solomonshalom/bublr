import { Resend } from 'resend'
import { unsubscribeUrl as buildUnsubscribeUrl, confirmUrl as buildConfirmUrl } from './unsubscribe-token'
import {
  newPostEmailHtml as generateNewPostEmailHTML,
  confirmationEmailHtml,
  subscriptionEmailHtml,
  shopOrderEmailHtml,
} from './email-templates'

// Initialize Resend with API key
// Created on first use. Building it at import threw "Missing API key" and
// took down every route that imports this file (publishing included) on any
// deployment without RESEND_API_KEY. The send functions below already skip
// sending when the key is missing.
let client = null
function resend() {
  if (!client) client = new Resend(process.env.RESEND_API_KEY)
  return client
}

// From email address (must be verified in Resend)
const FROM_EMAIL = process.env.RESEND_FROM_EMAIL || 'Bublr <notifications@stuff.bublr.life>'

/**
 * Available placeholder tags for custom templates:
 * {{title}} - Post title (plain text)
 * {{excerpt}} - Post excerpt (plain text, max 300 chars)
 * {{content}} - Post content preview (plain text, max 500 chars)
 * {{authorName}} - Author's display name
 * {{authorPhoto}} - Author's profile photo URL
 * {{postUrl}} - Full URL to the post
 * {{postColor}} - Post's custom color (or default #4D96FF)
 * {{unsubscribeUrl}} - REQUIRED: Unsubscribe link for email compliance
 */

/**
 * Replace placeholders in a custom email template
 */
function replaceTemplatePlaceholders(template, data) {
  const {
    authorName,
    authorPhoto,
    postTitle,
    postExcerpt,
    postContent,
    postUrl,
    postColor,
    unsubscribeUrl,
  } = data

  // Clean HTML content for email (basic sanitization)
  const cleanTitle = postTitle
    ? postTitle.replace(/<[^>]*>/g, '')
    : 'New Post'

  const cleanExcerpt = postExcerpt
    ? postExcerpt.replace(/<[^>]*>/g, '').substring(0, 300)
    : ''

  const cleanContent = postContent
    ? postContent.replace(/<[^>]*>/g, '').substring(0, 500)
    : ''

  // Replace all placeholders (case-insensitive matching for flexibility)
  let result = template
    .replace(/\{\{title\}\}/gi, cleanTitle)
    .replace(/\{\{excerpt\}\}/gi, cleanExcerpt)
    .replace(/\{\{content\}\}/gi, cleanContent)
    .replace(/\{\{authorName\}\}/gi, authorName || '')
    .replace(/\{\{authorPhoto\}\}/gi, authorPhoto || '')
    .replace(/\{\{postUrl\}\}/gi, postUrl || '')
    .replace(/\{\{postColor\}\}/gi, postColor || '#4D96FF')
    .replace(/\{\{unsubscribeUrl\}\}/gi, unsubscribeUrl || '')
    // Also support snake_case versions for flexibility
    .replace(/\{\{post_url\}\}/gi, postUrl || '')
    .replace(/\{\{post_color\}\}/gi, postColor || '#4D96FF')
    .replace(/\{\{unsubscribe_url\}\}/gi, unsubscribeUrl || '')
    .replace(/\{\{author_name\}\}/gi, authorName || '')
    .replace(/\{\{author_photo\}\}/gi, authorPhoto || '')

  return result
}

/**
 * Generate plain text version from custom HTML template
 */
function generatePlainTextFromCustomTemplate(data) {
  const {
    authorName,
    postTitle,
    postExcerpt,
    postContent,
    postUrl,
    unsubscribeUrl,
  } = data

  const cleanTitle = postTitle
    ? postTitle.replace(/<[^>]*>/g, '')
    : 'New Post'

  const cleanExcerpt = postExcerpt
    ? postExcerpt.replace(/<[^>]*>/g, '').substring(0, 300)
    : ''

  const cleanContent = postContent
    ? postContent.replace(/<[^>]*>/g, '').substring(0, 500)
    : ''

  return `
${authorName} published a new post

${cleanTitle}

${cleanExcerpt || cleanContent}

Read the full post: ${postUrl}

---
You're receiving this because you subscribed to ${authorName}'s newsletter on Bublr.
Unsubscribe: ${unsubscribeUrl}
`
}

/**
 * Generate plain text version of the email
 */
function generateNewPostEmailText({ authorName, postTitle, postExcerpt, postContent, postUrl, unsubscribeUrl, actionText = 'published a new post', textCta = 'Read the full post' }) {
  const cleanExcerpt = postExcerpt
    ? postExcerpt.replace(/<[^>]*>/g, '').substring(0, 300)
    : ''

  const cleanContent = postContent
    ? postContent.replace(/<[^>]*>/g, '').substring(0, 500)
    : ''

  return `
${authorName} ${actionText}

${postTitle}

${cleanExcerpt || cleanContent}

${textCta}: ${postUrl}

---
You're receiving this because you subscribed to ${authorName}'s newsletter on Bublr.
Unsubscribe: ${unsubscribeUrl}
`
}

/**
 * Send a new post notification email to a subscriber
 * @param {Object} options - Email options
 * @param {string} options.subscriberEmail - Subscriber's email address
 * @param {string} options.authorName - Author's display name
 * @param {string} options.authorPhoto - Author's profile photo URL
 * @param {string} options.authorUsername - Author's username
 * @param {string} options.postTitle - Post title
 * @param {string} options.postExcerpt - Post excerpt
 * @param {string} options.postContent - Post content
 * @param {string} options.postSlug - Post URL slug
 * @param {string} options.postColor - Post's custom color
 * @param {string} [options.customTemplate] - Optional custom HTML template
 */
export async function sendNewPostNotification({
  subscriberEmail,
  authorName,
  authorPhoto,
  authorUsername,
  postTitle,
  postExcerpt,
  postContent,
  postSlug,
  postColor,
  customTemplate,
}) {
  if (!process.env.RESEND_API_KEY) {
    console.error('RESEND_API_KEY not configured')
    return { success: false, error: 'Email service not configured' }
  }

  const postUrl = `https://bublr.life/${authorUsername}/${postSlug}`
  const unsubscribeUrl = buildUnsubscribeUrl(subscriberEmail, authorUsername)

  const templateData = {
    authorName,
    authorPhoto,
    postTitle,
    postExcerpt,
    postContent,
    postUrl,
    postColor,
    unsubscribeUrl,
  }

  // Use custom template if provided, otherwise use default
  let htmlContent
  if (customTemplate) {
    htmlContent = replaceTemplatePlaceholders(customTemplate, templateData)
  } else {
    htmlContent = generateNewPostEmailHTML(templateData)
  }

  // Generate plain text (always use standard format for accessibility)
  const textContent = customTemplate
    ? generatePlainTextFromCustomTemplate(templateData)
    : generateNewPostEmailText(templateData)

  // Clean post title for subject line
  const cleanTitle = postTitle ? postTitle.replace(/<[^>]*>/g, '') : 'New Post'

  try {
    const { data, error } = await resend().emails.send({
      from: FROM_EMAIL,
      to: subscriberEmail,
      subject: `New post from ${authorName}: ${cleanTitle}`,
      html: htmlContent,
      text: textContent,
      headers: { 'List-Unsubscribe': `<${unsubscribeUrl}>` },
    })

    if (error) {
      console.error('Resend error:', error)
      return { success: false, error: error.message }
    }

    return { success: true, data }
  } catch (err) {
    console.error('Email send error:', err)
    return { success: false, error: err.message }
  }
}

/**
 * Send batch notifications to all subscribers
 * Resend allows up to 100 emails per batch
 * @param {Object} options - Batch notification options
 * @param {Array} options.subscribers - Array of subscriber objects or email strings
 * @param {string} options.authorName - Author's display name
 * @param {string} options.authorPhoto - Author's profile photo URL
 * @param {string} options.authorUsername - Author's username
 * @param {string} options.postTitle - Post title
 * @param {string} options.postExcerpt - Post excerpt
 * @param {string} options.postContent - Post content
 * @param {string} options.postSlug - Post URL slug
 * @param {string} options.postColor - Post's custom color
 * @param {string} [options.customTemplate] - Optional custom HTML template
 */
export async function sendBatchNotifications({
  subscribers,
  authorName,
  authorPhoto,
  authorUsername,
  postTitle,
  postExcerpt,
  postContent,
  postSlug,
  postColor,
  customTemplate,
  // A podcast episode: { duration } (seconds). Changes the wording and the button.
  episode = null,
}) {
  if (!process.env.RESEND_API_KEY) {
    console.error('RESEND_API_KEY not configured')
    return { success: false, error: 'Email service not configured', sent: 0 }
  }

  if (!subscribers || subscribers.length === 0) {
    return { success: true, sent: 0 }
  }

  const minutes = episode ? Math.max(1, Math.round((Number(episode.duration) || 0) / 60)) : 0
  const episodeWords = episode
    ? {
        actionText: 'published a new episode',
        ctaLabel: episode.duration ? `▶&nbsp; Listen · ${minutes} min` : '▶&nbsp; Listen',
        textCta: 'Listen',
      }
    : {}

  const postUrl = `https://bublr.life/${authorUsername}/${postSlug}`

  // Clean post title for subject line
  const cleanTitle = postTitle ? postTitle.replace(/<[^>]*>/g, '') : 'New Post'

  // Send emails in batches of 50 (to stay well under limits)
  const batchSize = 50
  let totalSent = 0
  let errors = []

  for (let i = 0; i < subscribers.length; i += batchSize) {
    const batch = subscribers.slice(i, i + batchSize)

    // Send each email in the batch
    const promises = batch.map(async (subscriber) => {
      const email = typeof subscriber === 'string' ? subscriber : subscriber.email
      const unsubscribeUrl = buildUnsubscribeUrl(email, authorUsername)

      const templateData = {
        authorName,
        authorPhoto,
        postTitle,
        postExcerpt,
        postContent,
        postUrl,
        postColor,
        unsubscribeUrl,
        ...episodeWords,
      }

      // Use custom template if provided, otherwise use default
      let htmlContent
      if (customTemplate) {
        htmlContent = replaceTemplatePlaceholders(customTemplate, templateData)
      } else {
        htmlContent = generateNewPostEmailHTML(templateData)
      }

      // Generate plain text (always use standard format for accessibility)
      const textContent = customTemplate
        ? generatePlainTextFromCustomTemplate(templateData)
        : generateNewPostEmailText(templateData)

      try {
        const { error } = await resend().emails.send({
          from: FROM_EMAIL,
          to: email,
          subject: `${episode ? 'New episode' : 'New post'} from ${authorName}: ${cleanTitle}`,
          html: htmlContent,
          text: textContent,
          headers: { 'List-Unsubscribe': `<${unsubscribeUrl}>` },
        })

        if (error) {
          errors.push({ email, error: error.message })
          return false
        }
        return true
      } catch (err) {
        errors.push({ email, error: err.message })
        return false
      }
    })

    const results = await Promise.all(promises)
    totalSent += results.filter(Boolean).length

    // Small delay between batches to avoid rate limits
    if (i + batchSize < subscribers.length) {
      await new Promise(resolve => setTimeout(resolve, 100))
    }
  }

  return {
    success: errors.length === 0,
    sent: totalSent,
    total: subscribers.length,
    errors: errors.length > 0 ? errors : undefined,
  }
}

/**
 * Ask a new newsletter sign-up to confirm their address. Nothing is sent to
 * them until they press the button, so nobody can be signed up by a stranger.
 */
export async function sendConfirmationEmail({ subscriberEmail, authorName, authorUsername }) {
  if (!process.env.RESEND_API_KEY) {
    return { success: false, error: 'Email service not configured' }
  }
  const url = buildConfirmUrl(subscriberEmail, authorUsername)
  const name = authorName || authorUsername
  const html = confirmationEmailHtml({ name, url })
  const text = `Confirm your subscription\n\nOpen this link to get an email whenever ${name} publishes a new post on Bublr:\n${url}\n\nIf this wasn't you, ignore this email and nothing will happen.\n`
  try {
    const { error } = await resend().emails.send({
      from: FROM_EMAIL,
      to: subscriberEmail,
      subject: `Confirm your subscription to ${String(name).replace(/[\r\n]+/g, ' ')}`,
      html,
      text,
    })
    if (error) {
      console.error('Confirmation email error:', error)
      return { success: false, error: error.message }
    }
    return { success: true }
  } catch (err) {
    console.error('Confirmation email send error:', err)
    return { success: false, error: err.message }
  }
}

/**
 * Send subscription status email (activated, canceled, expired)
 * @param {Object} options - Email options
 * @param {string} options.userEmail - User's email address
 * @param {string} [options.userName] - User's display name
 * @param {string} options.type - Email type: 'activated', 'canceled', or 'expired'
 * @param {string} [options.periodEndDate] - End date for grace period (ISO string)
 */
export async function sendSubscriptionEmail({ userEmail, userName, type, periodEndDate }) {
  if (!process.env.RESEND_API_KEY) {
    console.error('RESEND_API_KEY not configured')
    return { success: false, error: 'Email service not configured' }
  }

  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'https://bublr.life'

  let subject, heading, message, ctaText, ctaUrl

  switch (type) {
    case 'activated':
      subject = 'Welcome to Bublr Pro!'
      heading = 'Your subscription is active'
      message = 'Thank you for subscribing! You now have access to custom domains, custom branding, and custom newsletter templates.'
      ctaText = 'Set Up Your Domain'
      ctaUrl = `${baseUrl}/dashboard`
      break

    case 'canceled':
      subject = 'Your Bublr Pro subscription has been canceled'
      heading = 'Subscription canceled'
      message = periodEndDate
        ? `Your subscription has been canceled. You'll continue to have access to Pro features until ${new Date(periodEndDate).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}.`
        : 'Your subscription has been canceled. Your Pro features have been deactivated.'
      ctaText = 'Resubscribe'
      ctaUrl = `${baseUrl}/dashboard`
      break

    case 'expired':
      subject = 'Your Bublr Pro access has ended'
      heading = 'Pro access expired'
      message = 'Your subscription period has ended. Your custom domain and branding features have been deactivated, but all your settings are saved and will be restored if you resubscribe.'
      ctaText = 'Resubscribe'
      ctaUrl = `${baseUrl}/dashboard`
      break

    default:
      return { success: false, error: 'Invalid email type' }
  }

  const html = subscriptionEmailHtml({
    heading,
    userName,
    message,
    ctaText,
    ctaUrl,
    baseUrl,
  })

  const text = generateSubscriptionEmailText({
    heading,
    userName,
    message,
    ctaUrl,
  })

  try {
    const { data, error } = await resend().emails.send({
      from: FROM_EMAIL,
      to: userEmail,
      subject,
      html,
      text,
    })

    if (error) {
      console.error('Subscription email error:', error)
      return { success: false, error: error.message }
    }

    return { success: true, data }
  } catch (err) {
    console.error('Subscription email send error:', err)
    return { success: false, error: err.message }
  }
}

/**
 * Generate plain text email for subscription status emails
 */
function generateSubscriptionEmailText({ heading, userName, message, ctaUrl }) {
  return `
${heading}

Hi${userName ? ` ${userName}` : ''},

${message}

${ctaUrl}

---
Bublr - A minimal writing platform
https://bublr.life
`
}

function formatOrderAmount(amount, currency) {
  if (!Number.isFinite(amount)) return ''
  try {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: String(currency || 'usd').toUpperCase() }).format(amount / 100)
  } catch (_) {
    return `${(amount / 100).toFixed(2)} ${String(currency || '').toUpperCase()}`
  }
}

/**
 * Tell a writer someone bought from their shop. The money is already in
 * their own Stripe/Creem account; this is so they know what to send where.
 */
export async function sendShopOrderEmail({ writerEmail, writerName, order, buyer }) {
  if (!process.env.RESEND_API_KEY) {
    console.error('RESEND_API_KEY not configured')
    return { success: false, error: 'Email service not configured' }
  }
  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'https://bublr.life'
  const amount = formatOrderAmount(order.amount, order.currency)
  const item = order.variant ? `${order.productTitle} (${order.variant})` : order.productTitle
  const address = buyer?.address
    ? [buyer.address.line1, buyer.address.line2, [buyer.address.postal_code, buyer.address.city].filter(Boolean).join(' '), buyer.address.state, buyer.address.country]
        .filter(Boolean)
        .join(', ')
    : ''
  const provider = order.provider === 'creem' ? 'Creem' : 'Stripe'
  const rows = [
    ['Item', item],
    ['Paid', `${amount}${order.mode === 'test' ? ' (test mode)' : ''}`],
    ['Buyer', [buyer?.name, buyer?.email].filter(Boolean).join(' · ')],
    buyer?.phone ? ['Phone', buyer.phone] : null,
    address ? ['Ship to', address] : null,
    ['Payment', `${provider} · ${order.checkoutId}`],
  ].filter(Boolean)

  const html = shopOrderEmailHtml({ writerName, provider, rows, ordersUrl: `${baseUrl}/dashboard/settings/shop`, baseUrl })
  const text = `You made a sale\n\n${rows.map(([k, v]) => `${k}: ${v}`).join('\n')}\n\nAll orders: ${baseUrl}/dashboard/settings/shop`

  try {
    const { error } = await resend().emails.send({
      from: FROM_EMAIL,
      to: writerEmail,
      subject: `New order: ${item}${amount ? ` (${amount})` : ''}`,
      html,
      text,
    })
    if (error) return { success: false, error: error.message || String(error) }
    return { success: true }
  } catch (error) {
    return { success: false, error: error.message }
  }
}

export default {
  get emails() {
    return resend().emails
  },
}
