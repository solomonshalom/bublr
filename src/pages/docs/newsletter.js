/** @jsxImportSource @emotion/react */
import Link from 'next/link'
import Head from 'next/head'
import { css, Global } from '@emotion/react'

import SiteFooter from '../../components/site-footer'
import meta from '../../components/meta'

// Global styles - only applies Inter font import
const globalStyles = css`
  @import url('https://fonts.bunny.net/css?family=inter:400,500,600&family=jetbrains-mono:400');
`

// Code block component using CSS variables
const CodeBlock = ({ children }) => (
  <pre
    css={css`
      background: var(--code-bg);
      color: var(--code-text);
      padding: 1rem;
      border-radius: 8px;
      overflow-x: auto;
      font-family: 'JetBrains Mono', monospace;
      font-size: 13px;
      line-height: 1.6;
      margin: 12px 0;
      border: 1px solid var(--border);
    `}
  >
    {children}
  </pre>
)

// Inline code component
const InlineCode = ({ children }) => (
  <code
    css={css`
      background: var(--code-bg);
      padding: 2px 6px;
      border-radius: 4px;
      font-family: 'JetBrains Mono', monospace;
      font-size: 0.9em;
    `}
  >
    {children}
  </code>
)

// Tag component
const Tag = ({ children }) => (
  <span
    css={css`
      background: var(--code-bg);
      border: 1px solid var(--border);
      padding: 4px 10px;
      border-radius: 4px;
      font-size: 13px;
      font-family: 'JetBrains Mono', monospace;
      display: inline-block;
      margin: 4px 4px 4px 0;
    `}
  >
    {children}
  </span>
)

export default function NewsletterDocs() {

  return (
    <>
      <Global styles={globalStyles} />
      <Head>
        {meta({
          title: 'Newsletter Email Templates | Bublr Docs',
          description: 'Learn how to customize your newsletter email templates with placeholder tags for a personalized subscriber experience.',
          url: '/docs/newsletter',
        })}
        <link rel="canonical" href="https://bublr.life/docs/newsletter" />
      </Head>

      <div
        css={css`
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

          *, ::after, ::before {
            box-sizing: border-box;
          }

          a {
            color: inherit;
            cursor: pointer;
          }

          p {
            display: block;
            margin-top: 0px;
            margin-bottom: 0px;
            text-align: left;
          }
        `}
      >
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
              max-width: 700px;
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
                <a css={css`text-decoration: none; font-size: 2rem;`}>
                  🍱
                </a>
              </Link>

              <p css={css`color: var(--grey-3); margin-top: 32px; font-size: 12px;`}>
                <Link href="/docs"><a css={css`border-bottom: 1px dotted var(--grey-3);`}>Docs</a></Link>
                {' → Newsletter Templates'}
              </p>

              <h1
                css={css`
                  font-size: 1.25rem;
                  font-weight: 500;
                  margin-top: 12px;
                  margin-bottom: 8px;
                  line-height: 1.2;
                `}
              >
                Custom Newsletter Email Templates
              </h1>

              <p css={css`color: var(--grey-3); margin-bottom: 32px;`}>
                Personalize the emails sent to your subscribers
              </p>

              <hr css={css`opacity: 0.15; margin-top: 32px; margin-bottom: 32px; border-color: var(--grey-4);`} />

              {/* Overview */}
              <p css={css`font-weight: 500; margin-bottom: 8px;`}>
                Overview
              </p>
              <p css={css`color: var(--grey-3); margin-top: 16px; line-height: 1.7;`}>
                With a paid subscription, you can fully customize the HTML email template that gets sent to your newsletter subscribers when you publish a new post. Use placeholder tags to dynamically insert post content, your author info, and more.
              </p>

              <p css={css`color: var(--grey-3); margin-top: 16px; line-height: 1.7;`}>
                Access this feature from <Link href="/dashboard"><a css={css`border-bottom: 1px dotted var(--grey-3);`}>Profile Settings</a></Link> → Custom Domain section → Newsletter Email Template.
              </p>

              <hr css={css`opacity: 0.15; margin-top: 32px; margin-bottom: 32px; border-color: var(--grey-4);`} />

              {/* Placeholder Tags */}
              <p css={css`font-weight: 500; margin-bottom: 8px;`}>
                Placeholder Tags
              </p>
              <p css={css`color: var(--grey-3); margin-top: 16px; line-height: 1.7;`}>
                Use these tags in your HTML template. They will be replaced with actual content when the email is sent:
              </p>

              <div css={css`margin-top: 16px;`}>
                <Tag>{'{{title}}'}</Tag>
                <Tag>{'{{excerpt}}'}</Tag>
                <Tag>{'{{content}}'}</Tag>
                <Tag>{'{{authorName}}'}</Tag>
                <Tag>{'{{authorPhoto}}'}</Tag>
                <Tag>{'{{postUrl}}'}</Tag>
                <Tag>{'{{postColor}}'}</Tag>
                <Tag>{'{{unsubscribeUrl}}'}</Tag>
              </div>

              <div css={css`margin-top: 24px;`}>
                <p css={css`font-weight: 500; margin-bottom: 12px; font-size: 13px;`}>
                  Tag Reference
                </p>
                <ul css={css`color: var(--grey-3); margin-top: 8px; margin-left: 1.25rem; line-height: 2;`}>
                  <li><InlineCode>{'{{title}}'}</InlineCode> — Post title (plain text)</li>
                  <li><InlineCode>{'{{excerpt}}'}</InlineCode> — Post excerpt, max 300 characters</li>
                  <li><InlineCode>{'{{content}}'}</InlineCode> — Content preview, max 500 characters</li>
                  <li><InlineCode>{'{{authorName}}'}</InlineCode> — Your display name</li>
                  <li><InlineCode>{'{{authorPhoto}}'}</InlineCode> — URL to your profile photo</li>
                  <li><InlineCode>{'{{postUrl}}'}</InlineCode> — Full URL to read the post</li>
                  <li><InlineCode>{'{{postColor}}'}</InlineCode> — Post&apos;s accent color (hex, e.g. #4D96FF)</li>
                  <li><InlineCode>{'{{unsubscribeUrl}}'}</InlineCode> — Unsubscribe link <strong>(required)</strong></li>
                </ul>
              </div>

              <p css={css`color: var(--grey-3); margin-top: 16px; line-height: 1.7;`}>
                Snake_case versions are also supported: <InlineCode>{'{{post_url}}'}</InlineCode>, <InlineCode>{'{{author_name}}'}</InlineCode>, etc.
              </p>

              <hr css={css`opacity: 0.15; margin-top: 32px; margin-bottom: 32px; border-color: var(--grey-4);`} />

              {/* Important Note */}
              <p css={css`font-weight: 500; margin-bottom: 8px;`}>
                Unsubscribe Link Requirement
              </p>
              <p css={css`color: var(--grey-3); margin-top: 16px; line-height: 1.7;`}>
                Your template <strong>must</strong> include the <InlineCode>{'{{unsubscribeUrl}}'}</InlineCode> placeholder. This is required for email compliance (CAN-SPAM, GDPR). Templates without this tag will be rejected.
              </p>

              <CodeBlock>{`<a href="{{unsubscribeUrl}}">Unsubscribe</a>`}</CodeBlock>

              <hr css={css`opacity: 0.15; margin-top: 32px; margin-bottom: 32px; border-color: var(--grey-4);`} />

              {/* Example Template */}
              <p css={css`font-weight: 500; margin-bottom: 8px;`}>
                Example Template
              </p>
              <p css={css`color: var(--grey-3); margin-top: 16px; line-height: 1.7;`}>
                Here&apos;s a minimal example you can customize. For best email client compatibility, use table-based layouts:
              </p>

              <CodeBlock>{`<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="light dark">
</head>
<body style="margin: 0; background: #fcfcfc;">
  <table width="100%" cellpadding="0" cellspacing="0" bgcolor="#fcfcfc">
    <tr>
      <td align="center" style="padding: 56px 24px;">
        <table width="100%" cellpadding="0" cellspacing="0" style="max-width: 520px; font-family: Inter, -apple-system, 'Segoe UI', Roboto, sans-serif;">
          <!-- Author -->
          <tr><td style="padding-bottom: 20px; font-size: 14px; font-weight: 500; color: #171717;">
            <img src="{{authorPhoto}}" width="24" height="24" alt="" style="border-radius: 50%; vertical-align: middle; margin-right: 8px;">{{authorName}}
          </td></tr>

          <!-- Post -->
          <tr><td style="padding-bottom: 20px; font-size: 26px; font-weight: 500; line-height: 1.3;">
            <a href="{{postUrl}}" style="color: #171717; text-decoration: none;">{{title}}</a>
          </td></tr>
          <tr><td style="padding-bottom: 32px; font-size: 16px; line-height: 1.7; color: #6f6f6f;">{{excerpt}}</td></tr>
          <tr><td style="padding-bottom: 56px; font-size: 15px; font-weight: 500;">
            <a href="{{postUrl}}" style="color: #171717; text-decoration-color: {{postColor}};">Keep reading &rarr;</a>
          </td></tr>

          <!-- Footer -->
          <tr><td style="border-top: 1px solid #e5e5e5; padding-top: 24px; font-size: 12px; color: #6f6f6f;">
            <a href="{{unsubscribeUrl}}" style="color: #6f6f6f;">Unsubscribe</a>
          </td></tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`}</CodeBlock>

              <hr css={css`opacity: 0.15; margin-top: 32px; margin-bottom: 32px; border-color: var(--grey-4);`} />

              {/* Tips */}
              <p css={css`font-weight: 500; margin-bottom: 8px;`}>
                Tips for Email Templates
              </p>
              <ul css={css`color: var(--grey-3); margin-top: 16px; margin-left: 1.25rem; line-height: 1.9;`}>
                <li>Use <strong>inline styles</strong> — most email clients strip &lt;style&gt; tags</li>
                <li>Use <strong>table layouts</strong> — flexbox and grid aren&apos;t well supported</li>
                <li>Keep it <strong>under 50KB</strong> — large emails may be clipped</li>
                <li>Test with <strong>multiple email clients</strong> (Gmail, Outlook, Apple Mail)</li>
                <li>Use <strong>web-safe fonts</strong> or system font stacks</li>
                <li>Keep a <strong>light background with dark text</strong> — Gmail&apos;s dark mode ignores your CSS and inverts the colours itself, so dark buttons and dark logos can disappear</li>
                <li>Always include <strong>alt text</strong> for images</li>
              </ul>

              <hr css={css`opacity: 0.15; margin-top: 32px; margin-bottom: 32px; border-color: var(--grey-4);`} />

              {/* How to Use */}
              <p css={css`font-weight: 500; margin-bottom: 8px;`}>
                How to Set Your Template
              </p>
              <ol css={css`color: var(--grey-3); margin-top: 16px; margin-left: 1.25rem; line-height: 1.9;`}>
                <li>Go to your <Link href="/dashboard"><a css={css`border-bottom: 1px dotted var(--grey-3);`}>Dashboard</a></Link></li>
                <li>Click the settings icon (gear) to open Profile Settings</li>
                <li>Scroll to the Custom Domain section</li>
                <li>Expand &quot;Newsletter Email Template&quot;</li>
                <li>Click &quot;Load Default&quot; to start with our template, or paste your own</li>
                <li>Click &quot;Save Template&quot;</li>
              </ol>

              <p css={css`color: var(--grey-3); margin-top: 16px; line-height: 1.7;`}>
                Your custom template will be used for all future newsletter emails. You can reset to the default at any time.
              </p>

              {/* Footer */}
              <SiteFooter current="/docs/newsletter" />
            </div>
          </div>
        </section>
      </div>
    </>
  )
}
