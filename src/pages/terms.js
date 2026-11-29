/** @jsxImportSource @emotion/react */
import Link from 'next/link'

import LegalPage from '../components/legal/legal-page'
import {
  CONTACT_EMAIL,
  CREEM_BUYER_TERMS,
  GRIEVANCE_APPEALS_URL,
  MINIMUM_AGE,
  OPERATOR_COUNTRY,
  OPERATOR_NAME,
  OPERATOR_TRADE_NAME,
} from '../lib/legal'

const mail = subject => `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(subject)}`

const Out = ({ href, children }) => (
  <a href={href} target="_blank" rel="noopener noreferrer">
    {children}
  </a>
)

const Privacy = ({ children = 'Privacy Policy' }) => (
  <Link href="/privacy">
    <a>{children}</a>
  </Link>
)

const intro = (
  <>
    <p>
      These are the terms for using Bublr: bublr.life, the homes, posts and shops writers publish on it (also on their
      own domains), its newsletter emails, its podcast feeds and its developer API.
    </p>
    <p>
      Bublr is run by {OPERATOR_NAME}, operating as {OPERATOR_TRADE_NAME}, in {OPERATOR_COUNTRY} (“Bublr”, “we”, “us”).
      By using Bublr you agree to these terms. If you don’t agree, please don’t use it. How we handle personal data is
      explained in the <Privacy />.
    </p>
  </>
)

const sections = [
  {
    id: 'who',
    title: 'Who can use Bublr',
    body: (
      <>
        <p>
          You must be at least {MINIMUM_AGE} years old. If you are under 18 (or the age of majority where you live), a
          parent or guardian must agree to these terms for you before you use Bublr, and is responsible for your use of
          it.
        </p>
        <p>If you are under 18, a parent or guardian has to make any purchase and take charge of any shop.</p>
        <p>If you use Bublr for a company or organisation, you confirm that you may accept these terms for it.</p>
      </>
    ),
  },
  {
    id: 'account',
    title: 'Your account',
    body: (
      <>
        <p>
          Sign up with Google or with an email address and password. Give accurate information, keep your sign-in and any
          API keys to yourself, and tell us if you think someone else has used them. You are responsible for what happens
          under your account.
        </p>
        <p>
          Your Bublr address (bublr.life/name) is not property. Don’t take one to impersonate someone or to sit on it.
          We may reclaim addresses that do either, or that we need for Bublr’s own pages.
        </p>
      </>
    ),
  },
  {
    id: 'content',
    title: 'Your content',
    body: (
      <>
        <p>
          <strong>You own what you make.</strong> Posts, pages, photos, audio, video, designs, products and everything
          else you put on Bublr stay yours.
        </p>
        <p>
          To run Bublr, you give us a worldwide, non-exclusive, royalty-free licence to host, store, copy, format,
          translate, transcribe and show your content, and to deliver it the ways the features you use deliver it: your
          pages, link previews, RSS and podcast feeds, newsletter emails, search, Explore and the API. We may use your
          published work to feature it within Bublr. We don’t sell your content.
        </p>
        <p>
          The licence ends when you delete the content or your account. Copies already sent (emails, feed items, podcast
          downloads) or saved by other people stay with them, cached pages can take a little while to disappear, and we
          may keep what the law requires us to keep.
        </p>
        <p>
          What you publish is public. Anyone, including search engines and other automated services, can read it.
        </p>
        <p>
          Only upload what you made or have permission to use. That includes the music, pictures and writing of other
          people, and the photos and voices of the people in your work.
        </p>
      </>
    ),
  },
  {
    id: 'rules',
    title: 'What isn’t allowed',
    body: (
      <>
        <p>Don’t publish, upload, send, sell or share anything that:</p>
        <ul>
          <li>belongs to someone else and you have no right to use, or infringes a copyright, trademark, patent or other right;</li>
          <li>is obscene, pornographic or sexually explicit;</li>
          <li>sexualises or endangers children, or is harmful to a child in any way;</li>
          <li>shows or describes someone in an intimate way without their consent, including edited or AI-made images;</li>
          <li>invades someone’s privacy, including their bodily privacy, or shares their personal details without permission;</li>
          <li>harasses, bullies, threatens or insults people, including because of gender, race, ethnicity, religion, caste, disability or sexuality, or promotes hatred or violence;</li>
          <li>impersonates a person or organisation, or misleads people about where a message comes from;</li>
          <li>knowingly spreads false or misleading information, including deceptive AI-generated or edited audio, video or images;</li>
          <li>is a scam, phishing, spam, or advertises money laundering, gambling or prohibited online games;</li>
          <li>threatens the unity, security or sovereignty of India, its relations with other countries or public order, encourages a crime or gets in the way of its investigation;</li>
          <li>contains malware or code meant to damage or break into a computer or service;</li>
          <li>otherwise breaks the law.</li>
        </ul>
        <p>And don’t:</p>
        <ul>
          <li>break into, overload or probe Bublr, or get around its limits, checks or payments;</li>
          <li>collect other people’s details from Bublr, or contact people who haven’t asked to hear from you;</li>
          <li>use Bublr to build lists, inflate views, likes, follows or downloads, or run bots that publish at scale.</li>
        </ul>
        <p>
          If you find a security problem, please report it as described in our{' '}
          <Out href="https://github.com/solomonshalom/bublr/blob/main/SECURITY.md">security policy</Out> rather than
          testing it on other people’s data.
        </p>
      </>
    ),
  },
  {
    id: 'moderation',
    title: 'Moderation',
    body: (
      <>
        <p>
          Posts are checked automatically by an AI model when you publish, and guest book messages when they are signed.
          An imported podcast is checked from its episodes’ titles and opening notes. The check can be wrong in both directions. It doesn’t mean we have read or approve of something. If you think
          your work was held back by mistake, <a href={mail('Please review my post')}>ask us to look at it</a>.
        </p>
        <p>
          If something breaks these terms or the law, we may remove or hide it, stop emails from going out, take away a
          feature or an address, suspend an account or close it. Where we reasonably can, we’ll tell you why. We report
          offences to the authorities where the law requires it, and give them information when they lawfully ask.
        </p>
      </>
    ),
  },
  {
    id: 'complaints',
    title: 'Reporting content and complaints',
    body: (
      <>
        <p>
          To report content, an account or a shop, or to complain about Bublr, write to our Grievance Officer,{' '}
          <strong>{OPERATOR_NAME}</strong>, at <a href={mail('Complaint')}>{CONTACT_EMAIL}</a>. You don’t need an
          account.
        </p>
        <p>Please include:</p>
        <ul>
          <li>the link to what you’re reporting;</li>
          <li>what is wrong with it, and which right or law you think it breaks;</li>
          <li>your name and a way to reach you.</li>
        </ul>
        <p>
          We acknowledge complaints within 24 hours and resolve them within 7 days, and sooner where the law sets a
          shorter time. A complaint about intimate or sexual images of you shared without your consent is acted on within
          2 hours. We act on orders from courts and authorised government agencies within the time the law gives.
        </p>
        <p>
          If you’re in India and aren’t satisfied with the answer, or don’t get one, you can appeal within 30 days to the{' '}
          <Out href={GRIEVANCE_APPEALS_URL}>Grievance Appellate Committee</Out>.
        </p>
      </>
    ),
  },
  {
    id: 'copyright',
    title: 'Copyright complaints',
    body: (
      <>
        <p>
          If something on Bublr copies your work without permission, email{' '}
          <a href={mail('Copyright complaint')}>{CONTACT_EMAIL}</a> with: the work that is yours; the link to the copy;
          your name, address and email; a statement that you believe in good faith the use isn’t authorised by you, your
          agent or the law; a statement that your notice is accurate and that you own the right or may act for the owner;
          and your signature (typing your full name is enough).
        </p>
        <p>
          We’ll remove or disable what the notice covers and tell the writer. A writer who believes it was removed by
          mistake or misidentification can reply with a counter-notice saying so, with their name, address, email and
          signature. We may pass either notice to the other side, and may restore the content unless the owner takes legal
          action. Accounts that infringe repeatedly are closed. Knowingly false notices can make you liable for the harm
          they cause.
        </p>
      </>
    ),
  },
  {
    id: 'newsletters',
    title: 'Newsletters and your subscribers',
    body: (
      <>
        <p>
          When you publish, Bublr can email your post to people who subscribed to you. You are the sender of your
          newsletter and responsible for what is in it, including any custom email design.
        </p>
        <p>
          Use subscribers’ details only to send them what they signed up for. Don’t sell or share them, don’t add people
          who haven’t asked, keep the unsubscribe link, and follow the anti-spam and data protection laws that apply to
          you and your readers.
        </p>
        <p>We may limit or stop sending for an account that draws complaints or bounces.</p>
      </>
    ),
  },
  {
    id: 'shop',
    title: 'Shops',
    body: (
      <>
        <p>
          <strong>When you buy from a writer’s shop, you buy from that writer, not from Bublr.</strong> You pay them
          directly through their own Stripe or Creem account. Bublr never holds the money and takes no cut of the sale.
          Questions about an item, delivery or a refund go to the writer; their payment provider’s terms apply too.
        </p>
        <p>If you sell, you are the seller of record and you are responsible for:</p>
        <ul>
          <li>describing your items and prices honestly, and delivering what you sell;</li>
          <li>refunds, returns, warranties and customer questions;</li>
          <li>taxes, invoices, licences and the consumer and shipping laws that apply;</li>
          <li>using buyers’ details only to fulfil their orders and meet your legal duties;</li>
          <li>following your payment provider’s rules (Creem allows digital goods only).</li>
        </ul>
        <p>
          Don’t sell anything illegal, dangerous, counterfeit or forbidden by “What isn’t allowed”. We may take down a
          product or close a shop. Bublr is not a party to sales and doesn’t guarantee any item, buyer or seller.
        </p>
      </>
    ),
  },
  {
    id: 'billing',
    title: 'Paid plans, renewal and refunds',
    body: (
      <>
        <p>
          Bublr is free to write on. Paid plans add things such as a custom domain (Pro) and a shop (Pro + Shop). The
          price and how often you’re charged are shown before you pay.
        </p>
        <p>
          Creem sells our plans as merchant of record: it takes the payment, handles tax and appears on your statement,
          and <Out href={CREEM_BUYER_TERMS}>its buyer terms</Out> apply to the purchase.
        </p>
        <ul>
          <li>
            <strong>Plans renew automatically</strong> until you cancel.
          </li>
          <li>
            Cancel any time from the billing portal (Settings → Advanced). You keep the plan until the end of the period
            you paid for. If you don’t see the portal there, for example after a failed payment,{' '}
            <a href={mail('Cancel my plan')}>email us</a> and we’ll cancel it.
          </li>
          <li>Moving from monthly Pro to Pro + Shop charges the difference.</li>
          <li>If a price changes, we’ll tell you before it applies to you, and you can cancel first.</li>
          <li>
            <strong>Refunds are decided case by case.</strong>{' '}
            <a href={mail('Refund request')}>Email us</a> and we’ll look at it. This doesn’t limit any refund or
            withdrawal right the law gives you, and Creem may also refund a payment under its own terms.
          </li>
          <li>If a payment fails or is reversed, paid features may stop.</li>
        </ul>
      </>
    ),
  },
  {
    id: 'domains',
    title: 'Custom domains',
    body: (
      <p>
        Only connect a domain you own or control. You keep it, and you’re responsible for registering and renewing it. If
        your plan ends or the domain’s settings change, it may stop showing your home. These terms apply to what is
        served on it.
      </p>
    ),
  },
  {
    id: 'features',
    title: 'AI features, the API and other services',
    body: (
      <>
        <p>
          Translation, transcription, voice typing and suggested chapters or show notes are made by AI and can be wrong.
          Check them before you rely on them or publish them.
        </p>
        <p>
          Keep within the API’s limits. You’re responsible for what is done with your keys.
        </p>
        <p>
          Some features connect to services run by others: for example Spotify, Apple Music, podcast apps, maps, payment
          providers and links writers add. Their terms and policies apply to what they do, and we don’t control them.
        </p>
      </>
    ),
  },
  {
    id: 'ending',
    title: 'Leaving, and ending accounts',
    body: (
      <>
        <p>
          You can export your writing and delete your account yourself at any time in Settings → Advanced. Cancel a paid
          plan first so it doesn’t renew.
        </p>
        <p>
          We may suspend or close an account that breaks these terms or the law, puts others or Bublr at risk, or that we
          are required to close. The parts of these terms that by their nature should continue (such as ownership,
          disclaimers and liability) continue after an account ends.
        </p>
      </>
    ),
  },
  {
    id: 'bublr',
    title: 'Bublr’s own work',
    body: (
      <p>
        Bublr’s name, design and service belong to us or our licensors. The source code is public on{' '}
        <Out href="https://github.com/solomonshalom/bublr">GitHub</Out>, and what you may do with it is set by the
        licence in that repository, not by these terms. If you send us ideas or feedback, we may use them without owing
        you anything.
      </p>
    ),
  },
  {
    id: 'warranty',
    title: 'No warranties',
    body: (
      <p>
        Bublr is provided “as is” and “as available”. As far as the law allows, we make no promises, express or implied,
        that it will always work, be secure or error free, keep your content safe from loss, or be fit for a particular
        purpose. Keep your own copies of what matters. We may change or discontinue features; if we discontinue something
        you pay for, we’ll tell you first.
      </p>
    ),
  },
  {
    id: 'liability',
    title: 'Limits on liability',
    body: (
      <>
        <p>
          As far as the law allows, Bublr is not liable for indirect, incidental, special, consequential or punitive
          damages, or for lost profits, revenue, data or goodwill, and is not liable for what writers, readers, buyers,
          sellers or other services do.
        </p>
        <p>
          Our total liability for anything connected to Bublr is limited to the greater of what you paid us in the 12
          months before the claim and US$50.
        </p>
        <p>
          If someone makes a claim against us because of your content, your shop, your newsletter or your breach of these
          terms or the law, you agree to cover the reasonable costs and losses that result.
        </p>
        <p>
          Nothing here limits liability that cannot be limited by law, or takes away rights you have as a consumer.
        </p>
      </>
    ),
  },
  {
    id: 'law',
    title: 'Law and disputes',
    body: (
      <p>
        These terms are governed by the law of India, and the courts of India have jurisdiction. If you’re a consumer,
        you also keep the protections of the law where you live, and may bring a claim in your local courts where that law
        gives you the right. Please <a href={mail('A dispute')}>write to us first</a>; most things can be sorted out that
        way. If one part of these terms can’t be enforced, the rest still applies.
      </p>
    ),
  },
  {
    id: 'changes',
    title: 'Changes to these terms',
    body: (
      <p>
        We may update these terms. The date at the top shows the latest version. If a change matters to you, we’ll tell
        you, by email or on Bublr, before it takes effect where we can. If you keep using Bublr after that, you accept
        the new terms; if you don’t, you can export your work and leave.
      </p>
    ),
  },
  {
    id: 'credits',
    title: 'Credits',
    body: (
      <ul>
        <li>
          Generated faces: <Out href="https://www.dicebear.com/styles/dylan/">“Dylan” by Natalia Spivak</Out>, via
          DiceBear, licensed <Out href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</Out>; Bublr changes the
          background colours and moods.
        </li>
        <li>
          Maps: © <Out href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</Out>, © OpenMapTiles,
          served by <Out href="https://openfreemap.org">OpenFreeMap</Out>; place search by{' '}
          <Out href="https://photon.komoot.io">Photon</Out>.
        </li>
        <li>Music previews and artwork provided courtesy of iTunes.</li>
      </ul>
    ),
  },
]

export default function Terms() {
  return (
    <LegalPage
      title="Terms of Service"
      description="The terms for using Bublr: your content, what isn't allowed, complaints, newsletters, shops and paid plans."
      path="/terms"
      intro={intro}
      sections={sections}
    />
  )
}
