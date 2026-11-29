/**
 * Keeps secrets in addresses out of the visit statistics. Umami records the
 * page's address, and two kinds work like keys: a draft's private link
 * (/draft/<token>) and the checkout id a shop payment returns with, which is
 * enough to fetch a paid download. Umami calls this before sending
 * (`data-before-send`, see pages/_document.js).
 */

export const SCRUB_FUNCTION = 'bublrScrubVisit'

const SECRET_PARAMS = 'checkout_id|session_id|subscription_id|customer_id|order_id|signature|token|code|state|email'

export function scrubAddress(value) {
  if (typeof value !== 'string') return value
  var parts = /^([^?#]*)(\?[^#]*)?(#.*)?$/.exec(value)
  if (!parts) return ''
  var path = parts[1].replace(/\/draft\/[^/]+/, '/draft/hidden')
  var secret = new RegExp('^(?:' + SECRET_PARAMS + ')(?:=|$)', 'i')
  var query = (parts[2] || '')
    .slice(1)
    .split('&')
    .filter(function (pair) {
      return pair && !secret.test(pair)
    })
    .join('&')
  return path + (query ? '?' + query : '') + (parts[3] || '')
}

// The same function, as the inline script that must run before Umami's
export const ANALYTICS_SCRUB_SCRIPT = `var SECRET_PARAMS=${JSON.stringify(SECRET_PARAMS)};${scrubAddress.toString()};window.${SCRUB_FUNCTION}=function(type,payload){if(payload){payload.url=scrubAddress(payload.url);payload.referrer=scrubAddress(payload.referrer)}return payload}`
