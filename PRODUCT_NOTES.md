# Product notes

Memory for the nightly product run. Read this first, then `CLAUDE.md` and the newest entries in `changelog.md`. Keep it short and current.

## From the owner

*(The owner writes here: priorities, freezes, answers. The nightly run follows it and never edits it.)*

## Research

**Last full round: 11th December 2026.** Next one is due on or after 18th December. On other nights, check only issues and whether main is healthy.

11th December round: nothing new from users. Issue #7 and PRs #1–#3 unchanged, the same 2 Product Hunt reviews, and searches found only launch listings and generated directory pages. Peers: [Pika](https://releasebot.io/updates/pika) and [Write.as](https://write.as/@updates) have nothing since the 4th. [Ghost](https://ghost.org/changelog/) shipped lead magnets, editor presence and member segments (8th–10th Dec): newsletter-marketing tools, louder than Bublr wants. [Bear Blog's changelog](https://docs.bearblog.dev/changelog/) lists "301 redirects to custom domains" under an undated December heading (see Backlog 2). Main healthy: f1d4cc2 green on Vercel, `npm test` passes (Node 22), the usual ten pages answer 200. The Explore spam is still the bulk of the site-wide feed's newest posts (SEO articles on banking, proxies, crypto). No code shipped: nothing broken and nobody asked.

4th December round: nothing new from users. Still one open issue (#7, unchanged since May), PRs #1–#3 unchanged, the same 2 Product Hunt reviews, and searches found no new mentions (only launch listings; "bubbles.town" results are a different project). Peers: [Pika](https://releasebot.io/updates/pika) added a `{{ photos }}` gallery variable (30th Nov; Bublr has the Gallery block) and Pulse TV (24th Nov). [Write.as](https://write.as/@updates) made links on blogs without a custom domain nofollow again (25th Nov; Bublr already marks post links `nofollow ugc`), cleaned up RSS summaries (20th Nov) and tidied newsletter emails on phones (19th Nov). [Ghost](https://ghost.org/changelog/) shipped comment analytics, shipping addresses and custom member fields: all louder than Bublr wants, nothing to take. Write.as's RSS fix prompted a look at Bublr's own site-wide feed, which still showed "300" as some posts' summaries (the 29th November fix covered writers' feeds only) and image URLs in brackets. Shipped the fix tonight (Clean Summaries). The feed also shows the Explore spam (gambling, SEO promotion) is still there; see Waiting on the owner.

17th December check: no new or updated issues (#7 and PRs #1–#3 unchanged), no branch from the last week ahead of main (only the nightly run's own). 4b497f7 green on Vercel; the usual ten pages answered 200, all under a second (/feed.xml 0.4 s, down from 4–6 s). No code shipped: nothing broken, nobody asked. Full research round is due tomorrow, the 18th.

16th December check: no new or updated issues (#7 and PRs #1–#3 unchanged), no branch from the last week ahead of main (only the nightly run's own). 9232c4e green on Vercel; the usual ten pages answered 200 (/feed.xml about 4.7 s). No code shipped: nothing broken, nobody asked. Full research round is due on the 18th.

15th December check: no new or updated issues (#7 and PRs #1–#3 unchanged), no branch from the last week ahead of main (only the nightly run's own). 0b457f6 green on Vercel; the usual ten pages answered 200 (/feed.xml about 4.5 s). No code shipped: nothing broken, nobody asked.

14th December check: no new or updated issues (#7 and PRs #1–#3 unchanged), no branch from the last week ahead of main (only the nightly run's own). 22a3dad green on Vercel; the usual ten pages answered 200 (/feed.xml about 6 s, as before). No code shipped: nothing broken, nobody asked.

13th December check: no new or updated issues (#7 and PRs #1–#3 unchanged), no branch from the last week ahead of main. 59d00aa green on Vercel; the usual ten pages answered 200 (/feed.xml slowest at about 6 s). No code shipped: nothing broken, nobody asked.

12th December check: no new or updated issues (#7 and PRs #1–#3 unchanged), no branch from the last week ahead of main. c2e4260 green on Vercel; the usual ten pages answered 200 (/about timed out once, then answered in under a second three times). Main's code hasn't changed since the 4th December fix, so no code shipped.

6th–10th December checks (nightly): no new or updated issues (#7 and PRs #1–#3 unchanged). Main healthy each night; on 10th December cab86f3 was green on Vercel and the home page, /changelog, /explore, /feed.xml, /sitemap.xml, /robots.txt, /about, /terms, /privacy and /compare answered 200. No branch pushed in the last week is ahead of main (only the nightly run's own branches). No code shipped: nothing broken, nobody asked for anything, and the backlog's top items are still guesses.

Main was healthy on 4th December before that night's change: f434710/cc04f72 green on Vercel; bublr.life, /changelog, /explore, /sitemap.xml and /feed.xml answered 200. The hold on building under the two rewrite branches is relaxed for small, contained fixes: neither has been pushed in over a week, and tonight's change touches only the three site-wide feed pages and `seo-utils.js`.

27th November round: nothing new from users. Product Hunt still has the same 2 reviews; searches found only the old launch listings. [SaaSHub](https://www.saashub.com/compare-lex-vs-bublr) lists Bublr at "$5/month", which isn't a Bublr price; it's their listing, not ours to fix. Peers: [Pika](https://releasebot.io/updates/pika) shipped focus and typewriter modes (8th Oct), a "/" menu (9th Oct), masonry galleries (6th Nov) and default social preview images (16th Nov). Bublr already has slash commands, a gallery and per-post preview images; a typewriter mode is a guess with no Bublr writer asking (see Backlog). [Write.as](https://write.as/@updates) reopened free accounts (Aug); Bublr is free already. Nothing for Bear Blog or Mataroa.

20th November round: nothing new from users. Product Hunt still has the same 2 reviews; a search found only launch listings ([innolope](https://innolope.com/pulse/startups/691569a5f915b3ab4c718fdc) adds no comments). Peers: no new features found for November. Write.as [lets writers download their subscriber list](https://write.as/updates/); Bublr already does (Subscribers → export CSV). Bear Blog went [source-available in Sept 2025](https://alternativeto.net/news/2025/9/blogging-platform-bear-is-no-longer-open-source-moves-to-source-available-elastic-license), which makes Bublr's open source a clearer difference, not a gap.

What users said:

- **GitHub issues.** One open issue, [#7](https://github.com/solomonshalom/bublr/issues/7) (Feb 2026): a paying writer set the A record, pressed verify and got an error. The owner replied in May asking them to email. No reply since. The two-part-ending bug (`example.co.uk`) was fixed on 5th November, but nobody has confirmed that it was this writer's problem.
- **Product Hunt reviews** ([2 reviews, both 5.0](https://www.producthunt.com/products/bublr/reviews)). One reviewer couldn't tell how to save after changing a slug, and asked for the save tick to be a word instead. Already answered: the editor shows "Saved" / "Unsaved" in words and the slug saves by itself.
- **Product Hunt launch comments** ([highlights of the August 2025 launch](https://hunted.space/product/bublr/launches/bublr-2)). People liked "no ads, no pressure" and "a private space to write without feeling tracked". Requests and complaints:
  - Share a draft for feedback. Shipped 11th November.
  - Is what I type public or private? About page answered it on 11th November. The landing page still doesn't say.
  - "The navigation buttons at the top are very difficult to spot." Open.
  - After signing in, the home page shows "Dashboard" and "Log out" buttons. One person suggested going straight to the dashboard. Open.
- **Elsewhere.** No independent reviews found. Listings ([Feedbagel](https://feedbagel.com/post/bublr-a-minimalist-open-source-writing-community), SaaSHub, Peerlist) only repeat the launch text.

Peers (Bear Blog, Write.as, Mataroa, Pika, Ghost, Medium, Substack):

- Earlier runs compared features one by one. The gaps that mattered are closed: export, heading links, signed unsubscribe, double opt-in, subscribe at the end of a post, private draft links, account deletion.
- [Bear Blog's docs](https://docs.bearblog.dev/) list a "migration without losing traffic" guide, and Mataroa advertises a redirect to your new address when you leave. Bublr has no equivalent. See Backlog.
- What writers leaving Substack and Medium ask for, according to this year's round-ups, is less interface, privacy, and owning their domain. Bublr already aims at all three. Nothing new to build from this.

## Decisions

Not building. Reopen only with new evidence.

- **Comments.** Bublr has a guest book. Comment threads bring moderation and noise to every post.
- **Scheduled publishing.** Checked on five separate nights. Nobody has asked.
- **Table of contents.** Heading links cover the need without adding anything to the page.
- **Analytics dashboards.** Writers praised not feeling tracked.
- **Paid subscriptions / paywalls.** Against the mission.
- **Upvoting (PR #2).** Stale since May, built on old code. Likes already exist.
- **PR #1 (ImgBot) and PR #3 (Dodo Payments domains).** Stale. Billing moved to Polar, then to Creem on 19th November. The owner may want to close them.

## Backlog

Small, contained fixes may ship on main; anything that reaches across the app still waits for the two rewrite branches (see Waiting on the owner). In order:

1. **"I've moved" redirect for writers who leave.** A writer could set a new address so their Bublr profile and posts point readers there. Evidence: Mataroa and Bear Blog offer it. No Bublr writer has asked, so this is a guess. Fits "your words are yours".
2. **Send bublr.life/you and its posts to the writer's own domain with a 301** once the domain is live. Evidence: Bear Blog added it (December). Bublr already names the domain as the canonical address, so search engines are covered; this would only move human visitors. Touches custom-domain routing and paused-domain fallbacks, so it's not small. A guess: nobody has asked.
3. **Remove a writer's uploaded images when they delete their account.** The changelog lists it as a known issue. Needs a record of who uploaded what, and real Cloudinary to test. Partly outside setup.
4. **Proposal, the look: skip the "Dashboard / Log out" choice** on the home page for signed-in writers and go to the dashboard. Evidence: one Product Hunt comment.
5. **Proposal, the look: make the top navigation buttons easier to see.** Evidence: one Product Hunt comment.
6. **Proposal, the look: one line on the landing page** saying nothing is public until you publish. Evidence: one Product Hunt comment.
7. **Typewriter mode in the editor** (keep the line you're typing in the middle of the screen). Evidence: Pika added it on 8th October 2026. No Bublr writer has asked, so this is a guess. It would be off by default and add nothing to the page.

## Waiting on the owner

- **The relaunch branch.** `relaunch/next-16-yearly-plan-launch-assets` was pushed on 13th November. It moves the app to Next 16, React 19, Firebase 13 and Tiptap 3, adds the yearly plan, and changes 139 files, including two new entries at the bottom of `changelog.md`. Anything built on main now would be built underneath it, so the nightly run ships no code and doesn't touch the changelog until it is merged, or until you say otherwise in "From the owner". The owner was notified once, on 13th November. Don't notify again for this.
  - New on 26th November: the owner now ships on main themselves (Tiny Home and /compare, 25th November), so the branch is further behind: it also lacks the profile blocks, the shop and the comparison pages. Question for the owner, in "From the owner": is the relaunch branch still planned, or may the nightly run build on main again?
  - Before merging: it needs Node 24.12 or newer, so check the Node version in the Vercel project settings. Main's billing moved from Polar to Creem on 19th November (`src/lib/creem.js`, `src/lib/creem-webhook.js`); the branch still has the Polar code, so it needs the same move before it merges. Its yearly plan will then read `CREEM_CUSTOM_DOMAIN_YEARLY_PRODUCT_ID`, which is already set in Vercel.
- **The paid newsletter and fediverse branch.** `ccr-f0888bdc-g3lx5o` (26th November, 2 commits, 99 files, one behind main). It edits these notes too: it reverses the paywall decision (writers on Pro + Shop may charge, Bublr takes no cut) and lists what it needs before shipping (Firestore rules for `fediverseFollowers`). Until it is merged or dropped, the nightly run ships no code underneath it. The Decisions section here still says paywalls are against the mission; the branch's wording takes over when it merges.
- **Issue #7.** Needs Vercel access, or the writer's domain, to find out what the verify step actually returned.
- **Firestore rules.** Not in this repo. Needs the Firebase console.
- **Explore spam clean-up.** Deletes existing posts, so it's the owner's call. Needs database access Still visible on 4th December: the site-wide feed's newest posts include gambling and SEO-promotion posts. The admin console (30th November) can take them down.
- **Items 4 to 6 in the backlog.** They change existing pages, so each needs a yes.
