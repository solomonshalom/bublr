// Keeps an open editor in step with changes to the post made somewhere else
// (another tab, another device, the API).
//
// TipTap only reads `content` once, so a tab left open went on showing the old
// text after the post had changed. The next key pressed there saved that old
// text over the new words.

/** The parts of a post that have a TipTap editor on the edit screen. */
export const EDITOR_FIELDS = ['title', 'content', 'excerpt']

/**
 * Which editors should be given the server's copy.
 *
 * @param base        the server copy this screen last saw
 * @param server      the server copy that just arrived
 * @param typed       { field: html } last typed here (absent = nothing typed)
 * @param unconfirmed { field: html } sent to the server and not accepted yet
 *
 * Words typed here that the server doesn't have are never replaced. That
 * includes a save the server refused: Firestore shows it as saved for a moment
 * and then puts the old copy back, and the writer's text must survive that.
 */
export function fieldsToRefresh({ base, server, typed = {}, unconfirmed = {} }) {
  if (!base || !server || base.id !== server.id) return []
  return EDITOR_FIELDS.filter(field => {
    const before = base[field] ?? ''
    const now = server[field] ?? ''
    if (now === before) return false
    const here = typed[field] ?? before
    if (here === now) return false
    if (unconfirmed[field] !== undefined && unconfirmed[field] === here) return false
    return here === before
  })
}

/** Show `html` in the editor, keeping the cursor about where it was. */
export function refreshEditor(editor, html) {
  if (!editor || editor.isDestroyed) return
  const { from, to } = editor.state.selection
  editor.commands.setContent(html ?? '', false)
  const end = editor.state.doc.content.size
  editor.commands.setTextSelection({ from: Math.min(from, end), to: Math.min(to, end) })
}

/** What was typed here and isn't in the server's copy yet: { field: html }. */
export function unsavedFields(server, here) {
  const changed = {}
  for (const field of EDITOR_FIELDS) {
    if (here[field] !== undefined && here[field] !== server[field]) changed[field] = here[field]
  }
  return changed
}

/**
 * Would closing the page now lose words? Firestore shows a save as done before
 * the server has it, so a save still on its way (`unconfirmed`) counts too.
 */
export function hasUnsavedWords(server, here, unconfirmed = {}) {
  return (
    Object.keys(unsavedFields(server, here)).length > 0 ||
    EDITOR_FIELDS.some(field => unconfirmed[field] !== undefined && unconfirmed[field] === here[field])
  )
}
