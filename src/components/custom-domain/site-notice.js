/** @jsxImportSource @emotion/react */
import Head from 'next/head'
import Link from 'next/link'
import { css } from '@emotion/react'

/**
 * What a writer's own domain shows when there's no page to show: a path that
 * doesn't exist (in the writer's name, linking to their home), or a domain
 * that's still being set up. Plain on purpose: it's their domain, not Bublr's.
 */
export default function SiteNotice({ kind = 'not-found', domain = '', name = '', photo = '' }) {
  const pending = kind === 'pending'
  const title = pending ? `${domain} is almost ready` : 'Page not found'

  return (
    <main
      css={css`
        min-height: 100vh;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 2rem 1rem;
        font-family: 'Inter', sans-serif;
        background: var(--grey-1);
        color: var(--grey-4);
      `}
    >
      <Head>
        <title>{pending ? title : name ? `Page not found · ${name}` : 'Page not found'}</title>
        <meta name="robots" content="noindex" />
        {photo ? <link rel="icon" href={photo} key="favicon" /> : null}
      </Head>
      <div
        css={css`
          max-width: 26rem;
          text-align: center;
        `}
      >
        {photo && !pending ? (
          <img
            src={photo}
            alt=""
            width="56"
            height="56"
            css={css`
              width: 56px;
              height: 56px;
              border-radius: 50%;
              object-fit: cover;
              margin: 0 auto 1.25rem;
              display: block;
            `}
          />
        ) : null}
        <h1
          css={css`
            font-size: 1.25rem;
            font-weight: 500;
            color: var(--grey-5);
            margin-bottom: 0.75rem;
            overflow-wrap: anywhere;
          `}
        >
          {title}
        </h1>
        <p
          css={css`
            font-size: 0.95rem;
            line-height: 1.6;
            color: var(--grey-3);
          `}
        >
          {pending
            ? 'This site is being connected right now. Check back in a few minutes.'
            : 'There’s nothing at this address. It may have moved, or the link has a typo.'}
        </p>
        {!pending ? (
          <Link href="/" passHref>
          <a
            css={css`
              display: inline-block;
              margin-top: 1.5rem;
              font-size: 0.9rem;
              color: var(--grey-5);
              text-decoration: none;
              border-bottom: 1px dotted var(--grey-3);
              &:hover {
                border-bottom-style: solid;
              }
            `}
          >
            {name ? `Go to ${name}’s home` : 'Go to the home page'}
          </a>
          </Link>
        ) : null}
      </div>
    </main>
  )
}
