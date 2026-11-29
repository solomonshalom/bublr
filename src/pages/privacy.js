/** @jsxImportSource @emotion/react */
import Link from 'next/link'

import LegalPage from '../components/legal/legal-page'
import {
  BROWSER_STORAGE,
  CONTACT_EMAIL,
  CREEM_PRIVACY,
  MINIMUM_AGE,
  OPERATOR_COUNTRY,
  OPERATOR_NAME,
  OPERATOR_TRADE_NAME,
  SERVICE_PROVIDERS,
} from '../lib/legal'

const mail = subject => `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(subject)}`

const Out = ({ href, children }) => (
  <a href={href} target="_blank" rel="noopener noreferrer">
    {children}
  </a>
)

const intro = (
  <>
    <p>
      This policy says what Bublr collects, why, who else gets it and what you can do about it. It covers bublr.life, the
      homes writers publish on it (including on their own domains), Bublr’s emails, podcast feeds and API.
    </p>
    <p>
      Bublr is run by {OPERATOR_NAME}, operating as {OPERATOR_TRADE_NAME}, in {OPERATOR_COUNTRY} (“Bublr”, “we”, “us”),
      who decides how the data described here is used. We don’t sell your personal data, show ads, or track you across
      other sites. Our{' '}
      <Link href="/terms">
        <a>Terms of Service</a>
      </Link>{' '}
      cover the rest.
    </p>
  </>
)

const sections = [
  {
    id: 'collect',
    title: 'What we collect',
    body: (
      <>
        <p>
          <strong>If you have an account:</strong>
        </p>
        <ul>
          <li>
            your email address, and your name and sign-in identifier. If you use a password, Google Firebase handles it;
            we never see or store it. If you use Google, we receive your name, email and profile picture;
          </li>
          <li>
            what you put on Bublr: your address, bio, photo, links, work and other profile details, posts and drafts,
            uploads, gallery, music, map places, shop, podcast, layouts, drawings and settings;
          </li>
          <li>what you told us you wanted to make while setting up your home;</li>
          <li>your reading list, who you follow, what you like and your notifications;</li>
          <li>
            if you turn them on: your custom domain, your newsletter design, API keys (stored only as a fingerprint),
            your own payment provider’s key and your Spotify app details and token (stored encrypted);
          </li>
          <li>
            if you pay for a plan: your subscription’s status, dates and identifiers from Creem. Card details never reach
            us.
          </li>
        </ul>
        <p>
          <strong>If you only visit or read:</strong>
        </p>
        <ul>
          <li>
            <strong>newsletter:</strong> the email address you type and when. It is held as unconfirmed, and gets nothing
            but the confirmation email, until you confirm from your inbox;
          </li>
          <li>
            <strong>guest book:</strong> the name, message and drawn signature you submit, which are shown publicly;
          </li>
          <li>
            <strong>buying from a shop:</strong> your name, email, phone number and delivery address as you or the payment
            page give them, and what you bought. Bublr stores these encrypted, and shows and emails them to the writer you
            bought from;
          </li>
          <li>
            <strong>views and podcast downloads:</strong> totals only. To count a visitor once, your IP address (and, for
            podcasts, your browser or app name) is used for a short time in the server’s memory. For podcasts we keep how
            many downloads there were per day and per app, not who made them;
          </li>
          <li>
            <strong>technical data:</strong> like every website, our hosting and database providers receive your IP
            address, browser and the pages requested, and may keep them in their logs. We also use IP addresses briefly to
            stop abuse.
          </li>
        </ul>
        <p>
          <strong>If you write to us,</strong> we keep your message and address so we can answer.
        </p>
      </>
    ),
  },
  {
    id: 'public',
    title: 'What is public',
    body: (
      <>
        <p>
          Your home, published posts and everything you place on them (including your map places, music, gallery,
          products, podcast, follower counts if you show them, and guest book) are public, and search engines and others
          can copy them. A draft you share by private link can be read by anyone with the link.
        </p>
        <p>
          If you publish a podcast, the owner email you enter for it is included in its public feed, because Apple,
          Spotify and others use it to check that the show is yours.
        </p>
        <p>Don’t put anything in your content, map or profile that you wouldn’t want strangers to see.</p>
      </>
    ),
  },
  {
    id: 'why',
    title: 'Why we use it',
    body: (
      <>
        <ul>
          <li>
            <strong>To provide what you asked for</strong> (our contract with you): your account and pages, publishing,
            newsletters, shops, domains, podcasts, billing.
          </li>
          <li>
            <strong>To keep Bublr safe and working</strong> (our legitimate interest): preventing spam and abuse,
            moderating content, fixing problems, counting visits.
          </li>
          <li>
            <strong>With your consent:</strong> newsletter sign-ups, and the location, microphone and connected services
            you choose to use. You can withdraw it at any time.
          </li>
          <li>
            <strong>To meet legal duties:</strong> handling complaints, lawful requests, tax and accounting records.
          </li>
        </ul>
        <p>We don’t make decisions with legal effects about you by automated means alone.</p>
      </>
    ),
  },
  {
    id: 'writers',
    title: 'Writers, their subscribers and their buyers',
    body: (
      <p>
        <strong>A writer can see and download the email addresses of their subscribers</strong> (including ones still
        waiting to be confirmed, marked as such), and see the details of orders placed in their shop. When you subscribe or buy, that writer decides what to do with your details, and we
        handle them to provide the service. Ask the writer about their use of your data, or write to us and we’ll help.
        Writers may only use these details for what you signed up for.
      </p>
    ),
  },
  {
    id: 'sharing',
    title: 'Who else gets data',
    body: (
      <>
        <p>These companies handle data so Bublr can run:</p>
        <ul>
          {SERVICE_PROVIDERS.map(provider => (
            <li key={provider.name}>
              <strong>{provider.name}.</strong> {provider.does}. Receives: {provider.gets}.
            </li>
          ))}
        </ul>
        <p>
          Creem is responsible in its own right for the purchase data it handles; see{' '}
          <Out href={CREEM_PRIVACY}>its privacy policy</Out>.
        </p>
        <p>
          <strong>Pages load some things straight from others,</strong> which then see your IP address and browser:
        </p>
        <ul>
          <li>fonts from Google Fonts and Bunny Fonts;</li>
          <li>generated faces from DiceBear (we don’t send it your email address);</li>
          <li>some icons, button art and background images from Flaticon, CodePen and Pexels;</li>
          <li>website icons from Google, where a profile shows the icon of a workplace or school’s site;</li>
          <li>images, covers and media that writers have linked or chosen, from wherever they are hosted;</li>
          <li>
            maps and place search from OpenFreeMap and Photon (also OpenStreetMap data), when a page has a map; on some
            networks these go through Bublr instead;
          </li>
          <li>music previews from Apple and cover art from Apple or Spotify, when a page shows music;</li>
          <li>
            podcast audio through a measurement service such as OP3, if the writer has turned one on. It sees listeners’
            IP addresses and apps and may publish totals.
          </li>
        </ul>
        <p>
          <strong>At your request:</strong> payments in a writer’s shop go to their Stripe or Creem account; connecting
          Spotify or a domain contacts Spotify, Vercel and public DNS services; finding a song on other platforms asks
          Apple and song.link; importing sends the address you give to the site you’re importing from, and for some blog
          imports to rss2json.
        </p>
        <p>
          We also disclose information when the law, a court or an authorised agency requires it, to protect people’s
          safety or our rights, and to a new owner if Bublr is ever transferred, which we would tell you about.
        </p>
      </>
    ),
  },
  {
    id: 'ai',
    title: 'AI features',
    body: (
      <>
        <p>We send these to Groq, an AI provider, to get a result back:</p>
        <ul>
          <li>the title and text of a post when it is published, and guest book names and messages, to check them;</li>
          <li>when a writer imports a podcast, the show’s description and its episodes’ titles and opening notes, to check them;</li>
          <li>the title and text of a published post when a reader asks for a translation;</li>
          <li>your recording when you use voice typing;</li>
          <li>
            episode audio (with the episode title and guest names, to spell them right) or its transcript, when a writer
            asks for a transcript, chapters or show notes.
          </li>
        </ul>
        <p>
          Groq says it doesn’t keep this data by default, though it may log it for up to 30 days to fix faults or look
          into abuse. We don’t use your content to train AI models.
        </p>
      </>
    ),
  },
  {
    id: 'storage',
    title: 'Cookies and browser storage',
    body: (
      <>
        <p>
          Bublr doesn’t use advertising or tracking cookies, and Umami’s statistics use none. Signing in stores your
          session in your browser (Firebase), and Google may set its own cookies if you sign in with Google. Payment pages
          and linked services have their own.
        </p>
        <p>Bublr itself keeps these on your device. Clearing your browser’s site data removes them:</p>
        <ul>
          {BROWSER_STORAGE.map(item => (
            <li key={item.key}>
              <code>{item.key.endsWith('-') ? `${item.key}…` : item.key}</code> {item.what}.
            </li>
          ))}
        </ul>
        <p>
          Maps ask for your location only when you press the locate button, and the microphone is used only when you start
          voice typing or recording.
        </p>
      </>
    ),
  },
  {
    id: 'email',
    title: 'Email',
    body: (
      <p>
        We send sign-up confirmations, writers’ posts and episodes to their confirmed subscribers, messages about your
        plan, and order notices to shop owners. Every newsletter email has an unsubscribe link. We don’t add tracking
        pixels to our emails. Some mail apps load their font from Google Fonts and pictures from where they are hosted,
        and a writer’s own custom design may load images from elsewhere.
      </p>
    ),
  },
  {
    id: 'keeping',
    title: 'How long we keep it',
    body: (
      <>
        <p>
          We keep your account and content while your account is open. A shop keeps up to 200 of its most recent orders.
          An email address stays on a writer’s list until it is unsubscribed or removed, or the writer’s account is
          deleted.
        </p>
        <p>
          <strong>Deleting your account</strong> (Customize → Advanced) removes your profile, posts and drafts, subscriber
          list, shop orders, API keys, guest book, notifications, follows and likes. Some things aren’t removed
          automatically:
        </p>
        <ul>
          <li>files you uploaded to our media host, and entries you signed in other people’s guest books;</li>
          <li>your address on other writers’ newsletter lists (use the unsubscribe link);</li>
          <li>emails already sent, copies others made, and cached pages for a short while;</li>
          <li>records held by Creem, Stripe or other providers for their own legal duties, and provider logs;</li>
          <li>anything the law requires us to keep, for as long as it does.</li>
        </ul>
        <p>
          <a href={mail('Please remove my data')}>Email us</a> to have uploads or guest book entries removed.
        </p>
      </>
    ),
  },
  {
    id: 'security',
    title: 'Security',
    body: (
      <p>
        Bublr is served over HTTPS. Payment keys, Spotify tokens, shop buyers’ details and download links are encrypted,
        and API keys are stored only as fingerprints. No online service is perfectly secure, so keep your sign-in safe.
        If we learn of a breach that affects you, we’ll tell you and the authorities as the law requires.
      </p>
    ),
  },
  {
    id: 'transfers',
    title: 'Where data goes',
    body: (
      <p>
        We run from India and our providers store and process data in the United States, the European Union and other
        countries, whose laws may differ from yours. Where the law requires safeguards for such transfers, we rely on the
        ones our providers offer, such as standard contractual clauses.
      </p>
    ),
  },
  {
    id: 'rights',
    title: 'Your choices and rights',
    body: (
      <>
        <p>
          You can edit your profile and content, export your writing, podcast and subscriber list, unsubscribe from any newsletter,
          disconnect services and delete your account yourself.
        </p>
        <p>
          Depending on where you live, including under India’s data protection law, the GDPR and UK GDPR, and US state
          laws such as California’s, you may also ask to: see the data we hold about you; correct it; delete it; get a
          copy to take elsewhere; restrict or object to a use; withdraw consent; and name someone to act for you. We don’t
          sell or share personal data for advertising, and won’t treat you differently for using these rights.
        </p>
        <p>
          <a href={mail('Privacy request')}>Email {CONTACT_EMAIL}</a>. We may check that you are who you say. We answer
          within the time the law gives, and within 30 days where we can. If you’re not satisfied you can complain to your
          data protection authority.
        </p>
      </>
    ),
  },
  {
    id: 'children',
    title: 'Children',
    body: (
      <p>
        Bublr is not for children under {MINIMUM_AGE}, and under-18s need a parent or guardian’s permission. If you
        believe a child under {MINIMUM_AGE}, or a child without that permission, has given us data,{' '}
        <a href={mail('A child’s data')}>tell us</a> and we’ll delete it. We don’t target ads at anyone.
      </p>
    ),
  },
  {
    id: 'changes',
    title: 'Changes to this policy',
    body: (
      <p>
        When what we do changes, we update this page and the date at the top. If a change matters to you, we’ll tell you
        by email or on Bublr. Bublr’s source code is public on{' '}
        <Out href="https://github.com/solomonshalom/bublr">GitHub</Out> if you want to check how something works.
      </p>
    ),
  },
  {
    id: 'contact',
    title: 'Contact and grievances',
    body: (
      <p>
        Questions, requests and complaints about privacy go to {OPERATOR_NAME}, Grievance Officer, at{' '}
        <a href={mail('Privacy')}>{CONTACT_EMAIL}</a>. How complaints are handled is set out in the{' '}
        <Link href="/terms#complaints">
          <a>Terms</a>
        </Link>
        .
      </p>
    ),
  },
]

export default function Privacy() {
  return (
    <LegalPage
      title="Privacy Policy"
      description="What Bublr collects, why, which services receive it, what stays in your browser, and your rights."
      path="/privacy"
      intro={intro}
      sections={sections}
    />
  )
}
