import firebase from 'firebase/app'
import 'firebase/auth'
import 'firebase/firestore'

import FIREBASE_CONFIG from './firebase-config'

if (firebase.apps.length === 0) {
  firebase.initializeApp(FIREBASE_CONFIG)
  // Long polling only where the network needs it. Forcing it everywhere (as
  // before) made every read and listener slower for everyone.
  firebase.firestore().settings({ experimentalAutoDetectLongPolling: true, merge: true })
}

export const auth = firebase.auth()
export const firestore = firebase.firestore()

// Remember whether this browser is signed in, so pages that don't need
// Firebase to show themselves (profiles, the home page) can skip loading it
// for visitors who never signed in (lib/lazy-auth.js).
if (typeof window !== 'undefined') {
  auth.onAuthStateChanged(user => {
    try {
      if (user) window.localStorage.setItem('bublr-signed-in', '1')
      else window.localStorage.removeItem('bublr-signed-in')
    } catch (_) {
      // private mode
    }
  })
}

export default firebase
