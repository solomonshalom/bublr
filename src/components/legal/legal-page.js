/** @jsxImportSource @emotion/react */
import { Fragment } from 'react'
import Link from 'next/link'
import Head from 'next/head'
import { css, Global } from '@emotion/react'

import SiteFooter from '../site-footer'
import meta from '../meta'
import { LEGAL_UPDATED } from '../../lib/legal'

// The shared shell of /terms and /privacy. Same look the two pages always
// had; it only adds a contents list and an anchor on each section, so a
// section can be linked to.

// Global styles - only applies Inter font import
const globalStyles = css`
  @import url('https://fonts.bunny.net/css?family=inter:400,500');
`

const pageStyles = css`
  margin: 0;
  font-family: Inter, sans-serif;
  font-size: 14px;
  font-weight: 400;
  line-height: 1.5;
  color: var(--grey-4);
  text-align: left;
  background-color: var(--grey-1);
  min-height: 100vh;
  -webkit-text-size-adjust: 100%;
  -webkit-tap-highlight-color: transparent;
  transition: background-color 0.3s ease, color 0.3s ease;
  overflow-wrap: break-word;

  *, ::after, ::before {
    box-sizing: border-box;
  }

  a {
    color: inherit;
    cursor: pointer;
    text-underline-offset: 2px;
  }

  a:hover {
    opacity: 0.8;
  }

  p {
    display: block;
    margin-top: 0px;
    margin-bottom: 0px;
    text-align: left;
  }
`

const bodyStyles = css`
  color: var(--grey-3);
  line-height: 1.7;

  p,
  ul,
  ol {
    margin-top: 12px;
  }

  ul,
  ol {
    margin-left: 1.25rem;
  }

  a {
    text-decoration: underline;
  }

  strong {
    font-weight: 500;
    color: var(--grey-4);
  }

  code {
    font-size: 12px;
    background: var(--code-bg);
    color: var(--code-text);
    border-radius: 4px;
    padding: 1px 5px;
  }
`

const ruleStyles = css`
  opacity: 0.15;
  margin-top: 32px;
  margin-bottom: 32px;
  border-color: var(--grey-4);
`

export default function LegalPage({ title, description, path, intro, sections }) {
  return (
    <>
      <Global styles={globalStyles} />
      <Head>
        {meta({ title: `${title} | Bublr`, description, url: path })}
        <link rel="canonical" href={`https://bublr.life${path}`} />
      </Head>

      <div css={pageStyles}>
        <section
          css={css`
            padding-top: 1.5rem;
            padding-bottom: 1.5rem;

            @media (min-width: 992px) {
              padding: 3rem;
            }
          `}
        >
          <div
            css={css`
              max-width: 550px;
              width: 100%;
              padding-right: 0.75rem;
              padding-left: 0.75rem;
              margin-right: auto;
              margin-left: auto;
            `}
          >
            <div
              css={css`
                padding: 1.5rem;

                @media (min-width: 992px) {
                  padding: 3rem;
                }
              `}
            >
              <Link href="/">
                <a css={css`text-decoration: none; font-size: 2rem;`}>🍱</a>
              </Link>

              <h1
                css={css`
                  font-size: 1.25rem;
                  font-weight: 500;
                  margin-top: 32px;
                  margin-bottom: 8px;
                  line-height: 1.2;
                `}
              >
                {title}
              </h1>

              <p css={css`color: var(--grey-3);`}>Last updated: {LEGAL_UPDATED}</p>

              <div css={bodyStyles}>{intro}</div>

              <nav aria-label="Contents" css={bodyStyles}>
                <ol>
                  {sections.map(section => (
                    <li key={section.id}>
                      <a href={`#${section.id}`}>{section.title}</a>
                    </li>
                  ))}
                </ol>
              </nav>

              {sections.map(section => (
                <Fragment key={section.id}>
                  <hr css={ruleStyles} />
                  <section id={section.id} css={css`scroll-margin-top: 64px;`}>
                    <h2 css={css`font-size: 14px; font-weight: 500; margin-bottom: 8px; line-height: 1.5;`}>
                      {section.title}
                    </h2>
                    <div css={bodyStyles}>{section.body}</div>
                  </section>
                </Fragment>
              ))}

              <SiteFooter current={path} />
            </div>
          </div>
        </section>
      </div>
    </>
  )
}
