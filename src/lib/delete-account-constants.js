// The two values the dashboard's delete button shares with the server.
// They live apart from lib/delete-account.js, which is server-only (it
// releases custom domains through lib/custom-domains-server.js).

export const DELETE_CONFIRM_PHRASE = 'delete my account'

// How recently the caller must have signed in. Deleting everything is not
// something a token left open in an old tab should be able to do.
export const RECENT_SIGN_IN_SECONDS = 10 * 60
