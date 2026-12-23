# Product notes

Memory for the nightly product run. Read this first, then `CLAUDE.md` and the newest entries in `changelog.md`. Keep it short and current.

## From the owner

*(The owner writes here: priorities, freezes, answers. The nightly run follows it and never edits it.)*

## Research

**Last full round: 18th December 2026.** Next one is due on or after 25th December. On other nights, check only issues and whether main is healthy.

18th December round: nothing new from users. Issue #7 and PRs #1–#3 unchanged (last touched 29th November), the same 2 Product Hunt reviews (one asks for a clearer save tick when editing a slug, 3 years old), and searches found only launch and directory listings. No branch from the last week is ahead of main except the nightly run's own. Peers: [Bear Blog](https://docs.bearblog.dev/changelog/) added an author field, a rendering speed-up, granular API keys and 301s to custom domains (December, undated; see Backlog 2). [Pika](https://releasebot.io/updates/pika) added Pulse Gallery, a community photo grid (16th Dec): a discovery feed, louder than Bublr wants. [Ghost](https://ghost.org/changelog/) posted only a year-end recap (15th Dec). [Write.as](https://write.as/@updates) has nothing since 25th Nov. Mataroa has no public changelog page. Main healthy: 41e4fe8 green on Vercel, the usual ten pages answered 200 (/feed.xml 5.8 s, home 2.2 s on a cold hit). The site-wide feed's newest posts are now a run of book-promotion posts ("Next Favorite …", "Hidden Gem …"), probably bulk SEO posting: added to the Explore spam item under Waiting on the owner. No code shipped: nothing broken, nobody asked, and the two open branches still hold code back.

11th December round: nothing new from users; Pika and Write.as quiet; Ghost shipped newsletter-marketing tools (lead magnets, member segments), louder than Bublr wants; Bear Blog's 301s to custom domains became Backlog 2.

4th December round: nothing new from users. Write.as's RSS summary fix led to Clean Summaries (shipped that night). Pika added a photos gallery variable (Bublr has the Gallery block).

Daily checks 12th–17th December: no new issues, main green each night, no code shipped.

24th December check: no new issues, main green, the usual ten pages answered 200. Found by reading the code: custom domains connected before 29th November stop opening the writer's home on 1st January 2027 unless their TXT record is in, and only Customize → Advanced said so. Shipped a reminder on the Posts page (One More Record; `src/lib/domain-nudge.js`). It also covers domains that have already stopped. How many writers this affects is unknown (no database access).

22nd December check: **deploys work again.** 08970ab (last night's notes) is green on Vercel, and the usual ten pages answered 200 (/feed.xml 5.3 s, /sitemap.xml 3.0 s). Tests and lint pass on main. No new issues, no branches from the last week ahead of main. No code shipped: nothing broken, nobody asked, and the two open branches still hold code back.

19th–21st December: the site was down on the 19th and 20th (402 `DEPLOYMENT_DISABLED`, a Vercel account block, not code) and was serving again by the 21st. No code shipped.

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
- **Older custom domains, by 1st January 2027.** Writers who don't open their dashboard before then won't see the reminder. Two choices only the owner can make: email the affected writers (a new kind of email), or move the date (`LEGACY_ROUTING_ENDS` in `src/lib/custom-domains-server.js`, and the date in the changelog). After the date, a writer has to remove the domain and connect it again. Asked by notification on 24th December; don't notify again for this.
- **Issue #7.** Needs Vercel access, or the writer's domain, to find out what the verify step actually returned.
- **Firestore rules.** Not in this repo. Needs the Firebase console.
- **Explore spam clean-up.** Deletes existing posts, so it's the owner's call. Needs database access. Still visible on 18th December: the site-wide feed's newest posts are a run of book-promotion posts, after gambling and SEO posts earlier in the month. The admin console (30th November) can take them down.
- **Items 4 to 6 in the backlog.** They change existing pages, so each needs a yes.
