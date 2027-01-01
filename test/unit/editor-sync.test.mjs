import test from 'node:test'
import assert from 'node:assert/strict'
import { fieldsToRefresh, hasUnsavedWords, unsavedFields } from '../../src/lib/editor-sync.js'

const post = (content, extra = {}) => ({ id: 'p1', title: 'T', excerpt: '', content, ...extra })

test('editor sync: text changed elsewhere is shown when nothing is waiting here', () => {
  assert.deepEqual(fieldsToRefresh({ base: post('old'), server: post('new') }), ['content'])
  assert.deepEqual(
    fieldsToRefresh({ base: post('old'), server: post('new', { title: 'T2' }), typed: { content: 'old' } }),
    ['title', 'content'],
  )
})

test('editor sync: words typed here and not saved yet are never replaced', () => {
  assert.deepEqual(fieldsToRefresh({ base: post('old'), server: post('new'), typed: { content: 'old and more' } }), [])
  // ...while a field nobody touched here still follows the server
  assert.deepEqual(
    fieldsToRefresh({ base: post('old'), server: post('new', { title: 'T2' }), typed: { content: 'mine' } }),
    ['title'],
  )
})

test('editor sync: the echo of this tab’s own save leaves the editor alone', () => {
  assert.deepEqual(fieldsToRefresh({ base: post('a'), server: post('ab'), typed: { content: 'ab' } }), [])
  assert.deepEqual(fieldsToRefresh({ base: post('a'), server: post('ab'), typed: { content: 'abc' } }), [])
})

test('editor sync: a refused save does not take the text off the screen', () => {
  const args = { base: post('mine'), server: post('old'), typed: { content: 'mine' } }
  assert.deepEqual(fieldsToRefresh({ ...args, unconfirmed: { content: 'mine' } }), [])
  // Once the server has accepted it, a later change elsewhere is a real one
  assert.deepEqual(fieldsToRefresh(args), ['content'])
})

test('editor sync: first load, another post and unrelated changes do nothing', () => {
  assert.deepEqual(fieldsToRefresh({ base: null, server: post('x') }), [])
  assert.deepEqual(fieldsToRefresh({ base: { ...post('x'), id: 'p0' }, server: post('y') }), [])
  assert.deepEqual(fieldsToRefresh({ base: post('x'), server: post('x', { views: 9, excerpt: undefined }) }), [])
})

test('editor sync: only what was typed here is saved', () => {
  assert.deepEqual(unsavedFields(post('a'), post('a')), {})
  assert.deepEqual(unsavedFields(post('a'), post('ab', { slug: 'x', published: true })), { content: 'ab' })
  assert.deepEqual(unsavedFields(post('a'), post('a', { excerpt: undefined })), {})
  // Clearing a field is a change
  assert.deepEqual(unsavedFields(post('a'), post('a', { title: '' })), { title: '' })
})

test('editor sync: closing the page only asks while words are not saved', () => {
  assert.equal(hasUnsavedWords(post('a'), post('a')), false)
  assert.equal(hasUnsavedWords(post('a'), post('ab')), true)
  // Sent, shown as saved by Firestore, not yet confirmed by the server
  assert.equal(hasUnsavedWords(post('ab'), post('ab'), { content: 'ab' }), true)
  // A refused save the writer has since undone
  assert.equal(hasUnsavedWords(post('a'), post('a'), { content: 'ab' }), false)
})
