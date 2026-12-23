/** @jsxImportSource @emotion/react */
import { css } from '@emotion/react'
import { useRouter } from 'next/router'
import { useEffect, useState } from 'react'

import { firestore } from '../../lib/firebase'
import { authedFetch } from '../../lib/authed-fetch'
import { domainNudge, mayNeedProof } from '../../lib/domain-nudge'
import DsButton from './ds-button'

function NudgeCard({ icon, title, children, action }) {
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
      <span aria-hidden="true" css={css`font-size: 1.4rem;`}>{icon}</span>
      <span css={css`flex: 1; min-width: 200px;`}>
        <b css={css`font-weight: 500; color: var(--grey-5);`}>{title}</b> {children}
      </span>
      {action}
    </div>
  )
}

/**
 * A custom domain from before domains were proved with a TXT record stops
 * working on a set date. Only the server can tell whether it still needs the
 * record, so it's asked once, and only for a domain that might.
 */
function DomainNudge({ uid }) {
  const [nudge, setNudge] = useState(null)

  useEffect(() => {
    let alive = true
    authedFetch('/api/domain/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: uid }),
    })
      .then(res => (res.ok ? res.json() : null))
      .then(report => alive && setNudge(domainNudge(report)))
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [uid])

  if (!nudge) return null
  const action = <DsButton href="/dashboard/settings/advanced">Open domain settings</DsButton>

  if (nudge.kind === 'stopped') {
    return (
      <NudgeCard icon="🌐" title={`${nudge.domain} no longer opens your home.`} action={action}>
        It was missing the TXT record that proves it’s yours. Remove it in Settings and connect it again to bring it back.
      </NudgeCard>
    )
  }
  const deadline = new Date(nudge.deadline).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })
  return (
    <NudgeCard icon="🌐" title={`${nudge.domain} needs one more DNS record by ${deadline}.`} action={action}>
      Without it, your domain stops opening your home. Settings shows the TXT record to add.
    </NudgeCard>
  )
}

/**
 * Homes that never went through onboarding still have the account ID as
 * their address (bublr.life/Xk29…). A brand-new, empty one is sent to
 * onboarding once; any other gets a card offering a real address. Writers
 * whose custom domain still needs its TXT record are told here too.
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

  if (!doc || (unnamed && !doc.onboarding && postCount === 0)) return null

  return (
    <>
      {mayNeedProof(doc.customDomain) ? <DomainNudge uid={uid} /> : null}
      {unnamed ? (
        <NudgeCard icon="🏡" title="Give your home a real address." action={<DsButton href="/onboarding">Set up my home</DsButton>}>
          It’s still bublr.life/{String(uid).slice(0, 6)}…, which is hard to share. It takes a minute.
        </NudgeCard>
      ) : null}
    </>
  )
}
