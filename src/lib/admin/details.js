import { firestore } from '../firebase'
import { sanitizePostHtml } from '../sanitize-post'
import { toMillis } from '../timestamps'
import { summarizePost, summarizeUser, statsByAuthor, textOf, clip } from './summaries'

/**
 * Everything the console's side panels show about one post or one writer.
 * Server only. Still no secrets: sealed integrations are reduced to "what is
 * connected", API keys to their names, subscribers to counts.
 */

const ms = value => toMillis(value)

async function userDoc(uid) {
  if (!uid) return null
  const snap = await firestore.collection('users').doc(uid).get()
  return snap.exists ? { id: snap.id, ...snap.data() } : null
}

async function postsBy(uid) {
  const snap = await firestore.collection('posts').where('author', '==', uid).get()
  return snap.docs.map(doc => ({ id: doc.id, ...doc.data() }))
}

export async function getPostDetail(id) {
  const snap = await firestore.collection('posts').doc(id).get()
  if (!snap.exists) return null
  const raw = snap.data() || {}
  const post = summarizePost(id, raw)
  const authorRaw = await userDoc(raw.author)
  const authorPosts = authorRaw ? (await postsBy(authorRaw.id)).map(p => summarizePost(p.id, p)) : []
  const author = authorRaw ? summarizeUser(authorRaw.id, authorRaw, statsByAuthor(authorPosts).get(authorRaw.id)) : null
  const audio = raw.audio && typeof raw.audio === 'object' && raw.audio.url ? raw.audio : null

  return {
    post: {
      ...post,
      // Plain text for the edit form (stored values are the editor's inline HTML)
      titleText: textOf(raw.title),
      excerptText: textOf(raw.excerpt),
      html: sanitizePostHtml(raw.content || ''),
      shareToken: typeof raw.shareToken === 'string' ? raw.shareToken : null,
      textDirection: raw.textDirection || null,
      newsletterSentAt: ms(raw.newsletterSentAt),
      emailSubscribers: raw.emailSubscribers !== false,
      audio: audio
        ? {
            url: String(audio.url),
            duration: Number(audio.duration) || 0,
            inFeed: audio.inFeed !== false,
            kind: audio.kind || null,
            transcript: Boolean(audio.transcript && (audio.transcript.cues || audio.transcript.length)),
          }
        : null,
    },
    author,
  }
}

function integrationStatus(user) {
  const integrations = user.integrations && typeof user.integrations === 'object' ? user.integrations : {}
  const payments = integrations.payments && typeof integrations.payments === 'object' ? integrations.payments : null
  const spotify = integrations.spotify && typeof integrations.spotify === 'object' ? integrations.spotify : null
  return {
    payments: payments ? { provider: payments.provider || 'unknown', mode: payments.mode || null } : null,
    spotify: spotify ? { status: spotify.status || 'unknown' } : null,
  }
}

export async function getWriterDetail(id) {
  const raw = await userDoc(id)
  if (!raw) return null
  const posts = (await postsBy(id)).map(p => summarizePost(p.id, p))
  const writer = summarizeUser(id, raw, statsByAuthor(posts).get(id))
  const listed = Array.isArray(raw.posts) ? raw.posts : []
  const found = new Set(posts.map(p => p.id))
  const sub = raw.subscription && typeof raw.subscription === 'object' ? raw.subscription : null
  const domain = raw.customDomain && typeof raw.customDomain === 'object' && raw.customDomain.domain ? raw.customDomain : null
  const products = Array.isArray(raw.shop?.products) ? raw.shop.products : []

  return {
    writer: {
      ...writer,
      aboutFull: clip(textOf(raw.about), 2000),
      aboutRaw: typeof raw.about === 'string' ? raw.about : '',
      link: typeof raw.link === 'string' ? raw.link : '',
      // Ids in their list whose post is gone (an interrupted delete)
      dangling: listed.filter(pid => typeof pid === 'string' && !found.has(pid)).length,
      subscription: sub
        ? {
            status: sub.status || null,
            productId: sub.productId || null,
            currentPeriodStart: ms(sub.currentPeriodStart),
            currentPeriodEnd: ms(sub.currentPeriodEnd),
            cancelAtPeriodEnd: Boolean(sub.cancelAtPeriodEnd),
            lastEventAt: ms(sub.lastEventAt),
            hasCustomDomainAccess: raw.hasCustomDomainAccess === true,
            hasShopAccess: raw.hasShopAccess === true,
          }
        : null,
      domainDetail: domain
        ? {
            domain: String(domain.domain),
            twin: domain.twin || null,
            status: domain.status || 'pending',
            signed: Boolean(domain.sig),
            addedAt: ms(domain.addedAt),
            verifiedAt: ms(domain.verifiedAt),
            checkedAt: ms(domain.checkedAt),
          }
        : null,
      integrations: integrationStatus(raw),
      apiKeyList: (Array.isArray(raw.apiKeys) ? raw.apiKeys : []).map(k => ({
        name: clip(String(k?.name || 'Unnamed key'), 60),
        prefix: typeof k?.keyPrefix === 'string' ? k.keyPrefix : '',
        createdAt: ms(k?.createdAt),
        lastUsedAt: ms(k?.lastUsedAt),
      })),
      blocks: {
        gallery: Array.isArray(raw.gallery?.albums) ? raw.gallery.albums.length : 0,
        music: Array.isArray(raw.music?.tracks) ? raw.music.tracks.length : 0,
        products: products.length,
        orders: Array.isArray(raw.shopOrders) ? raw.shopOrders.length : 0,
        places: Array.isArray(raw.map?.places) ? raw.map.places.length : 0,
        podcast: Boolean(raw.podcast && raw.podcast.title),
      },
      onboarding: raw.onboarding
        ? {
            completedAt: ms(raw.onboarding.completedAt),
            skippedAt: ms(raw.onboarding.skippedAt),
            goals: Array.isArray(raw.onboarding.goals) ? raw.onboarding.goals.slice(0, 12).map(String) : [],
          }
        : null,
      readingList: Array.isArray(raw.readingList) ? raw.readingList.length : 0,
    },
    posts: posts.sort((a, b) => (b.lastEdited || 0) - (a.lastEdited || 0)),
  }
}
