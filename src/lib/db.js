import { avatarUrl } from './avatar'
import firebase, { firestore } from './firebase'

// Run `fn` over `items`, at most `limit` at a time, keeping the order
async function mapLimit(items, limit, fn) {
  const results = new Array(items.length)
  let next = 0
  const worker = async () => {
    while (next < items.length) {
      const index = next++
      results[index] = await fn(items[index], index)
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker))
  return results
}

// Post documents can be written by anyone, so `author` is only looked up when
// it can be a document id (a "/" would make doc() throw and fail the whole read)
function lookupId(value) {
  return typeof value === 'string' && /^[^/]{1,256}$/.test(value) && value !== '.' && value !== '..' && !/^__.*__$/.test(value)
    ? value
    : null
}

/**
 * Every published post with its writer, for the sitemap and the site-wide
 * feeds: one query for the posts, then each writer's document once, a few at
 * a time. This used to read every user document and then every writer's
 * posts one writer after another, which took over a minute.
 *
 * A post counts only when it's in its writer's `posts` list, since that is how
 * the post page finds it. Returns [{ user, posts }] with full documents (`id`
 * included), posts in the writer's order.
 */
export async function getWritersWithPublishedPosts() {
  const snapshot = await firestore.collection('posts').where('published', '==', true).get()
  const byAuthor = new Map()
  for (const doc of snapshot.docs) {
    const post = { ...doc.data(), id: doc.id }
    const author = lookupId(post.author)
    if (!author) continue
    if (!byAuthor.has(author)) byAuthor.set(author, new Map())
    byAuthor.get(author).set(post.id, post)
  }

  const userDocs = await mapLimit([...byAuthor.keys()], 16, id => firestore.collection('users').doc(id).get())
  const writers = []
  for (const userDoc of userDocs) {
    if (!userDoc.exists) continue
    const user = { ...userDoc.data(), id: userDoc.id }
    const published = byAuthor.get(userDoc.id)
    const listed = Array.isArray(user.posts) ? user.posts : []
    const posts = [...new Set(listed)].map(id => published.get(id)).filter(Boolean)
    if (posts.length > 0) writers.push({ user, posts })
  }
  return writers
}

// Writers with at least one published post, in the shape the site-wide feeds read
export async function getAllUsersWithPublishedPosts() {
  const writers = await getWritersWithPublishedPosts()
  return writers.map(({ user, posts }) => ({
    id: user.id,
    name: user.name,
    photo: user.photo,
    displayName: user.displayName,
    posts: posts.map(post => ({
      id: post.id,
      slug: post.slug,
      lastEdited: post.lastEdited,
      title: post.title,
      content: post.content,
      excerpt: post.excerpt,
    })),
  }))
}

export const createPostWithSearch = async (postData) => {
  const searchQueries = generateSearchQueries(postData);
  
  const postWithSearch = {
    ...postData,
    searchQueries,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
  
  const docRef = await firestore.collection('posts').add(postWithSearch);
  return docRef.id;
};

export const updatePostWithSearch = async (postId, postData) => {
  const searchQueries = generateSearchQueries(postData);
  
  const updateData = {
    ...postData,
    searchQueries,
    updatedAt: Date.now(),
  };
  
  await firestore.collection('posts').doc(postId).update(updateData);
};

export const generateSearchQueries = (postData) => {
  // Extract text from title and content
  const title = postData.title || '';
  const content = postData.content || '';
  const excerpt = postData.excerpt || '';
  
  // Combine all text for tokenization
  const fullText = `${title} ${excerpt} ${content}`.toLowerCase();
  
  // Tokenize and filter for unique terms
  const terms = fullText
    .replace(/[^\w\s]/g, '') // Remove special chars
    .split(/\s+/) // Split by whitespace
    .filter(term => term.length > 2) // Only terms with 3+ chars
    .filter((term, i, arr) => arr.indexOf(term) === i); // Unique terms
  
  // Generate phonetic variants and common prefixes for fuzzy matching
  const fuzzyTerms = [];
  terms.forEach(term => {
    // Add the original term
    fuzzyTerms.push(term);
    
    // Add term prefixes for partial matching (if term length > 4)
    if (term.length > 4) {
      // Add prefixes of different lengths (minimum 3 chars)
      for (let i = 3; i < term.length; i++) {
        fuzzyTerms.push(term.substring(0, i));
      }
    }
    
    // Add common misspelling patterns
    // Double letter to single letter
    if (/(.)\1/.test(term)) {
      fuzzyTerms.push(term.replace(/(.)\1+/g, '$1'));
    }
    
    // Single letter to double letter for common doubled letters
    ['l', 'r', 's', 't', 'p', 'n', 'm'].forEach(letter => {
      if (term.includes(letter)) {
        fuzzyTerms.push(term.replace(letter, letter + letter));
      }
    });
    
    // Common vowel substitutions
    if (term.includes('a')) fuzzyTerms.push(term.replace(/a/g, 'e'));
    if (term.includes('e')) fuzzyTerms.push(term.replace(/e/g, 'a'));
    if (term.includes('i')) fuzzyTerms.push(term.replace(/i/g, 'y'));
  });
  
  // Filter again for uniqueness and limit to 30 terms
  return [...new Set(fuzzyTerms)].slice(0, 30); // Firebase limit is 30 values in array-contains-any
};

// Most recently edited published posts. New posts never get a `createdAt`,
// so ordering on it (as search used to) silently left them out.
const SEARCH_SCOPE = 100
async function recentPublishedPosts(limit) {
  const published = firestore.collection('posts').where('published', '==', true)
  try {
    const snapshot = await published.orderBy('lastEdited', 'desc').limit(limit).get()
    return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }))
  } catch (_) {
    // Without the composite index, fall back to an unordered read
    const snapshot = await published.limit(limit).get()
    return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }))
  }
}

export const searchPosts = async (searchInput, limit = 20) => {
  if (!searchInput || searchInput.trim() === '') {
    // Return recent published posts if no search term
    return recentPublishedPosts(limit);
  }
  
  const originalInput = searchInput.trim();
  
  // Process search input
  const searchTerms = searchInput
    .trim()
    .toLowerCase()
    .replace(/[^\w\s]/g, '')
    .split(/\s+/)
    .filter(term => term.length > 2);
  
  if (searchTerms.length === 0) {
    // If no valid search terms after processing, return recent posts
    return recentPublishedPosts(limit);
  }
  
  try {
    // Score the most recent posts client-side (it used to be an arbitrary
    // 40, so most of the archive was never searched)
    let allPosts = await recentPublishedPosts(Math.max(limit * 2, SEARCH_SCOPE));
    
    // Apply fuzzy search with scoring
    const scoredPosts = allPosts.map(post => {
      let score = 0;
      const postTitle = post.title ? post.title.toLowerCase() : '';
      const postContent = post.content ? post.content.toLowerCase() : '';
      const postExcerpt = post.excerpt ? post.excerpt.toLowerCase() : '';
      
      // Exact title match gets highest score
      if (postTitle === originalInput.toLowerCase()) {
        score += 100;
      }
      
      // Title contains full search query
      if (postTitle.includes(originalInput.toLowerCase())) {
        score += 75;
      }
      
      // Check for individual terms in title (highest priority)
      for (const term of searchTerms) {
        if (postTitle.includes(term)) {
          score += 50;
        }
        
        // Partial matching in title
        if (term.length > 3) {
          const partialMatchScore = calculatePartialMatchScore(postTitle, term);
          score += partialMatchScore * 20; // Higher weight for title matches
        }
      }
      
      // Check for terms in excerpt
      for (const term of searchTerms) {
        if (postExcerpt.includes(term)) {
          score += 30;
        }
        
        // Partial matching in excerpt
        if (term.length > 3) {
          const partialMatchScore = calculatePartialMatchScore(postExcerpt, term);
          score += partialMatchScore * 10;
        }
      }
      
      // Check for terms in content
      for (const term of searchTerms) {
        if (postContent.includes(term)) {
          score += 20;
        }
        
        // Partial matching in content
        if (term.length > 3) {
          const partialMatchScore = calculatePartialMatchScore(postContent, term);
          score += partialMatchScore * 5;
        }
      }
      
      // Use searchQueries if available (for backward compatibility)
      if (post.searchQueries && Array.isArray(post.searchQueries)) {
        for (const term of searchTerms) {
          if (post.searchQueries.includes(term)) {
            score += 15;
          }
        }
      }
      
      return { ...post, _score: score };
    });
    
    // Filter out posts with zero score
    const matchedPosts = scoredPosts.filter(post => post._score > 0);
    
    // Sort by score (descending)
    matchedPosts.sort((a, b) => b._score - a._score);
    
    // Return top results up to limit
    return matchedPosts
      .slice(0, limit)
      .map(({ _score, ...post }) => post);
  } catch (error) {
    console.error('Error searching posts:', error);
    return [];
  }
};

// Helper function to calculate partial match score
function calculatePartialMatchScore(text, term) {
  if (!text || !term) return 0;
  
  // Check for partial matches at word boundaries
  const words = text.split(/\s+/);
  for (const word of words) {
    // Word starts with the term
    if (word.startsWith(term)) return 0.9;
    
    // Term starts with the word
    if (term.startsWith(word) && word.length >= 3) return 0.8;
    
    // Contains at least 70% of the term (for longer terms)
    if (term.length >= 5) {
      const neededChars = Math.ceil(term.length * 0.7);
      for (let i = 0; i <= word.length - neededChars; i++) {
        const subWord = word.substring(i, i + neededChars);
        if (term.includes(subWord)) return 0.7;
      }
    }
  }
  
  // More flexible fuzzy matching for title
  const maxErrors = Math.floor(term.length / 3);
  if (maxErrors >= 1) {
    // Simple Levenshtein distance for fuzzy matching
    for (const word of words) {
      if (word.length >= term.length - maxErrors && 
          word.length <= term.length + maxErrors) {
        if (getEditDistance(word, term) <= maxErrors) {
          return 0.6;
        }
      }
    }
  }
  
  return 0;
}

// Simple Levenshtein distance implementation for fuzzy matching
function getEditDistance(str1, str2) {
  const m = str1.length;
  const n = str2.length;
  
  // Create a matrix of size (m+1) x (n+1)
  const dp = Array(m + 1).fill().map(() => Array(n + 1).fill(0));
  
  // Fill the first row and column
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  
  // Fill the rest of the matrix
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      if (str1[i - 1] === str2[j - 1]) {
        dp[i][j] = dp[i - 1][j - 1];
      } else {
        dp[i][j] = 1 + Math.min(
          dp[i - 1][j],     // deletion
          dp[i][j - 1],     // insertion
          dp[i - 1][j - 1]  // substitution
        );
      }
    }
  }
  
  return dp[m][n];
}


export async function userWithIDExists(id) {
  const doc = await firestore.collection('users').doc(id).get()
  return doc.exists
}

export async function userWithNameExists(name) {
  const query = await firestore
    .collection('users')
    .where('name', '==', name)
    .get()

  return !query.empty
}

// Load a user's posts by id, skipping ids whose post no longer exists. One
// dangling id (e.g. a delete that removed the post but not the reference)
// used to make the whole profile 404.
async function loadPostsByIds(ids) {
  const posts = await Promise.all(
    (Array.isArray(ids) ? ids : []).map(postId => getPostByID(postId).catch(() => null))
  )
  return posts.filter(Boolean)
}

export async function getUserByID(id) {
  const doc = await firestore.collection('users').doc(id).get()
  if (!doc.exists) {
    throw { code: 'user/not-found' }
  }

  const user = doc.data()
  user.posts = await loadPostsByIds(user.posts)

  return { id: doc.id, ...user }
}

export async function getUserByName(name) {
  const query = await firestore
    .collection('users')
    .where('name', '==', name)
    .get()

  if (query.empty || !query.docs[0].exists) {
    throw { code: 'user/not-found' }
  }

  const user = { id: query.docs[0].id, ...query.docs[0].data() }
  user.posts = await loadPostsByIds(user.posts)

  return user
}

export async function getPostByID(id) {
  const doc = await firestore.collection('posts').doc(id).get()
  if (!doc.exists) {
    throw { code: 'post/not-found' }
  }

  return { id: doc.id, ...doc.data() }
}

export async function removePostForUser(uid, pid) {
  await firestore.collection('posts').doc(pid).delete()
  await firestore
    .collection('users')
    .doc(uid)
    .update({ posts: firebase.firestore.FieldValue.arrayRemove(pid) })
}

export async function postWithIDExists(id) {
  const doc = await firestore.collection('posts').doc(id).get()
  return doc.exists
}

export async function postWithUsernameAndSlugExists(username, slug) {
  const user = await getUserByName(username)
  return user.posts.find(post => post.slug === slug)
}

export async function postWithUserIDAndSlugExists(uid, slug) {
  const user = await getUserByID(uid)
  return user.posts.find(post => post.slug === slug)
}

export async function getPostByUsernameAndSlug(username, slug) {
  const user = await getUserByName(username)
  const post = user.posts.find(post => post.slug === slug)
  if (!post) {
    throw { code: 'post/not-found' }
  }

  return post
}

export async function setUser(id, data) {
  await firestore.collection('users').doc(id).set(data)
}

// Every new home gets a generated face (lib/avatar.js), changeable in onboarding
export function generateDiceBearAvatar(uid) {
  return avatarUrl(uid)
}

/**
 * Ensure a Firestore user document exists for an authenticated Firebase user.
 * Creates a fresh profile (with a generated avatar) for first-time users, and
 * backfills the email field for older accounts that predate email capture.
 * Returns true when a new profile was created.
 */
export async function ensureUserDocument(user, overrides = {}) {
  const exists = await userWithIDExists(user.uid)

  if (!exists) {
    await setUser(user.uid, {
      name: user.uid,
      displayName: overrides.displayName || user.displayName || 'Anonymous',
      email: user.email || null,
      about: 'Nothing to say about you.',
      posts: [],
      photo: generateDiceBearAvatar(user.uid),
      readingList: [],
    })
    return true
  }

  if (user.email) {
    const doc = await firestore.collection('users').doc(user.uid).get()
    if (!doc.data()?.email) {
      await firestore
        .collection('users')
        .doc(user.uid)
        .update({ email: user.email })
    }
  }

  return false
}

export async function setPost(id, data) {
  await firestore.collection('posts').doc(id).set(data)
}

export async function createPostForUser(userId) {
  const doc = await firestore.collection('posts').add({
    title: '',
    excerpt: '',
    content: '',
    author: userId,
    published: false,
    lastEdited: firebase.firestore.Timestamp.now(),
  })

  await firestore.collection('posts').doc(doc.id).update({ slug: doc.id })

  await firestore
    .collection('users')
    .doc(userId)
    .update({ posts: firebase.firestore.FieldValue.arrayUnion(doc.id) })

  return doc.id
}

/**
 * Update profile decorations for a user
 * @param {string} userId - The user's document ID
 * @param {Array} items - Array of decoration objects
 */
export async function updateProfileDecorations(userId, items) {
  await firestore.collection('users').doc(userId).update({
    profileDecorations: {
      enabled: items.length > 0,
      updatedAt: Date.now(),
      items: items,
    },
  })
}