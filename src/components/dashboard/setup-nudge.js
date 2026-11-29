/** @jsxImportSource @emotion/react */
import { css } from '@emotion/react'
import { useRouter } from 'next/router'
import { useEffect, useState } from 'react'

import { firestore } from '../../lib/firebase'
import DsButton from './ds-button'

/**
 * Homes that never went through onboarding still have the account ID as
 * their address (bublr.life/Xk29…). A brand-new, empty one is sent to
 * onboarding once; any other gets a card offering a real address.
 */
export default function SetupNudge({ uid, postCount }) {
  const router = useRouter()
  const [doc, setDoc] = useState(null)

  useEffect(() => {
    if (!uid) return undefined
    let alive = true
    firestore
      .collection('users')
      .doc(uid)
      .get()
      .then(snapshot => alive && setDoc(snapshot.exists ? snapshot.data() : null))
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [uid])

  const unnamed = doc && doc.name === uid
  useEffect(() => {
    if (unnamed && !doc.onboarding && postCount === 0) router.replace('/onboarding')
  }, [unnamed, doc, postCount, router])

  if (!unnamed || (!doc.onboarding && postCount === 0)) return null

  return (
    <div
      css={css`
        display: flex;
        align-items: center;
        gap: 1rem;
        flex-wrap: wrap;
        margin: 0 0 1.5rem 0;
        padding: 0.9rem 1rem;
        border-radius: 8px;
        border: 1px solid var(--accent-border);
        background: var(--accent-soft);
        font-size: 0.85rem;
        color: var(--grey-4);
        line-height: 1.5;
      `}
    >
      <span aria-hidden="true" css={css`font-size: 1.4rem;`}>🏡</span>
      <span css={css`flex: 1; min-width: 200px;`}>
        <b css={css`font-weight: 500; color: var(--grey-5);`}>Give your home a real address.</b> It’s still bublr.life/{String(uid).slice(0, 6)}…, which is hard to share. It takes a minute.
      </span>
      <DsButton href="/onboarding">Set up my home</DsButton>
    </div>
  )
}
