# Build - Alpha (11 Aug'23)
This is the first, optimized and production build. Although a lot has changed from last year, a key issue that was faced in the development of the website was the `ERR_OSSL_EVP_UNSUPPORTED` issue which can be fixed using NodeJS version `LTS 16.20.2`. 

*A quick but temporary fix for the NodeJS version `18.x` was to try using `NODE_OPTIONS=--openssl-legacy-provider npm run start` under the script tag in `package.json`

Later, I had to mix in Yarn and NPM in the installation and deployment of the site which might not be a good practice, but it sure did fix the issue :D

There's a lot more I need to do, especially the issue with NodeJS version `18.x`. The issues will be noted more thoroughly in the discussions tab!

# Craft - Alpha (12 Aug'23)
This is the second, optimized and production build. Although this has the same issues as the previous version, it did come w/ a lot of makeovers. One of the key points of this build is the use of color, emojis, and a newly added contact page.

OH, I now officially also include an anonymous login :D but I am still trying to figure out how to moderate these contents, as that is a major challenge. 

This is still considered beta due to the now-and-then code changes happening which could potentially break the UI, which is why I suggest using it w/ care and not playing rough, at least for now.

# Alabaster - Beta (14 Aug'23)
FINALLY, we're officially in Beta! W/ a production DB and a Guide tab added - this will be a game-changer! There are still going to be a lot of commits being pushed but nothing that will potentially break (Can't promise!). The styling has also been made better and optimized for both Mobile and Desktop. 

P.S - Every Glory and Honor is to our Lord and Saviour, Jesus Christ! Couldn't have done it w/o him, for he gave me the wisdom that I needed! :D

# Brown - Production (17th Aug'23)
WOHOO! We did it, the production version of Bublr is up and ready to be used! W/ everything set-up and after initial tests, it's ready to run and explore the beautiful world of the Internet.

A major bug that does still exists, is the NodeJS version error (As documented in the first version [Build]). Though, we're launching the production version of Bublr due to the fact that the error not really affecting any users and that we have tons of time to find the ultimate fix. 

P.S - God Is Good, All The Time!

# kimono - Production (28th September'23)
It's been pretty long since the first production launch but ever since then there hasn't exactly been a notable version that could be shown but that has changed, officially and for good. Kimono or v5 fixes a lot of bugs and has a local // global (in-progress) search w/ a unique PFP for every anonymous user :D

We would also love to thank @jennifershinshin who actively worked on the search implementation and bug-fixes, we know that this wouldn't have been possible without her contributions =D

More than everyone, every Glory & Honor's to our Lord & Saviour, Jesus Christ! couldn't have done it w/o God and I and my team are pretty confident about it <3

# Comeback - Pre-release (2nd November'26)
Getting Bublr ready for the December 10th relaunch. Before changing anything we went back to what Bublr is for: *an open-source, distraction-free spot for anyone to write anything, with no ads and no paywalls.* We also looked at what people actually told us. Product Hunt reviewers loved "no ads, no feeds, just pure writing" and "a private space to write without feeling tracked". They struggled to find how to start a post. A paying writer couldn't connect their domain (GitHub issue #7). Across the wider writing world, people ask for the same things: own your words (export), RSS, a calm editor that never loses work, and no spam.

So this release keeps almost every feature, fixes the ones that were quietly broken, removes what nobody used, and closes some serious privacy and security holes. The look and feel stays the same. Anything new reuses the components and colours already in the app.

## Kept
Editor, publishing, profiles and their customisation, Explore, reading list, newsletters, follows, likes and views, guest book, translation, voice input, import, RSS/Atom/JSON feeds, the developer API (and the Freewrite integration), custom domains, dark mode and AI moderation. These are what Bublr is, so they stay. Some of them work properly for the first time now (see Fixed).

## Added
- **Export your writing.** *Settings → Advanced → Your writing → Download export* gives you a .zip with every post and draft as Markdown (with front matter for Hugo, Jekyll, Astro, Obsidian and friends), a README, and a JSON copy that keeps the original HTML. Your words are yours. Take them anywhere.
- **A "Write your first post" button** on the empty dashboard. "Press C" doesn't help on a phone, and people told us they couldn't find how to start.
- **RSS discovery on every post.** Feed readers now find the writer's feed from any of their posts, not just their profile.
- **Tests.** `npm test` runs 64 tests on Node's built-in runner, with no new dependencies. They cover the sign-in checks on every protected API route, the post sanitizer, the export, publishing through the dashboard and the API, and the privacy filter for public pages.

## Changed
- **Explore is open to readers.** You no longer need an account to discover writing. Signed-out visitors used to be bounced to the homepage, even though every footer links to Explore and it's in the sitemap. Posts are now real links, so readers, search engines and screen readers can follow them.
- **Subscribers get one email per post.** Unpublishing to fix a typo and publishing again used to email everyone (and notify every follower) a second time.
- **Links in posts are marked `nofollow ugc`,** and so is the profile website link. This is the standard signal for user-written content. It takes away the backlink payoff that draws SEO spam, and readers won't notice a thing.
- **⌘/Ctrl+B in the editor means Bold while you're typing.** It used to also slide the settings panel open every time you bolded a word.
- **Search covers the 100 most recent posts** instead of an arbitrary 40.
- **One footer for About, Terms, Privacy, Docs and Comeback**, with the same style and the same links everywhere (Terms and Privacy had no About link, Docs had no Explore link…).
- **Your profile footer credits you.** It said "Copyright © Bublr" on your own writing.
- **The About page describes Bublr as it is today**: email sign-up, Explore, newsletters and RSS, import from seven platforms, and export.
- **Translations use the same font as posts** (Inter) instead of the old Newsreader.
- **Reserved usernames.** Names like `explore`, `about` or `docs` can't be taken any more; a profile with one of those names could never be reached.

## Fixed
- **Pop-up callouts, task lists and highlight colours now show on published posts.** The post sanitizer stripped the classes and attributes they need, so callouts showed up as empty boxes, checklists lost their checkboxes and highlights lost their colour. Callouts also never opened on post pages, and their pop-up had no styling.
- **Autosave no longer drops what you just typed.** When a save came back from the server, the editor reset itself and cancelled the next save, so the last words you typed could stay unsaved. It also rewrote the whole post on every save, which could wipe likes or views that arrived at the same moment, and could save a slug that hadn't been validated. It now only writes what changed.
- **Saving settings can't wipe subscribers or followers.** The profile editor rewrote your whole account record on every change. It now only writes the profile fields it owns.
- **Image uploads from the "/" menu and the "+" menu work.** They asked for an upload that nothing was listening for.
- **Image uploads work at all.** The site's Content-Security-Policy blocked uploads to Cloudinary. It also blocked our privacy-friendly analytics, which is why every page logged an error.
- **Posts made through the API (e.g. from Freewrite) no longer 404.** The API saved their date in a format the post page couldn't read. Existing posts with the old format now display too.
- **API-published posts are moderated on the content you actually sent**, and publishing an existing draft via the API works again.
- **The reading list doesn't go blank** when one saved post has been deleted.
- **A profile doesn't 404** when one of its posts was deleted but still referenced.
- **The "Upgrade" card takes you to the custom-domain settings** (it landed on the wrong page), and no longer promises "Priority Support" we don't offer.
- **Publishing never skips moderation.** If the network failed, the editor used to flip the post to published by itself.
- **A missing email or AI key no longer crashes unrelated pages** (publishing, subscription status). Those features just switch off.

## Security & privacy
- **Public pages no longer leak private data.** Profile and post pages shipped the writer's full account record to every visitor: their email address, every newsletter subscriber's email, API-key records and billing details. They now carry only what the page shows (names, bio, counts).
- **Every API route that acts for a writer checks who they are.** Routes trusted whatever user ID the browser sent, so anyone could create API keys for any account (and then edit or delete their posts), publish or unpublish anyone's posts, rewrite a paid writer's newsletter template and email their subscribers, open their billing portal, change their custom domain, forge likes, follows and notifications, or use our paid transcription, translation and upload quotas. The browser now sends the Firebase sign-in token and the server verifies it (`src/lib/server-auth.js`, no service account needed).
- **Notifications are created by the server only**, from the real user's profile, so they can't be forged.
- **Translation works on published posts by id.** It can no longer be used as a free general-purpose translator on our key.
- **Scripts can't sneak into pages** through a post's text in search-engine data, a writer's display name on the unsubscribe page, or a callout's title.
- **The moderation endpoints fail closed.** If their secret wasn't set, sending `Bearer undefined` got in.

## Removed
- A debug endpoint that listed every guest-book entry for any user, including rejected ones (`/api/guestbook/debug`).
- A one-off font migration endpoint (`/api/migrate/fonts`).
- `/api/user/[username]`, which nothing used and which returned a user's drafts.
- Dead code: the old Medium import routes (replaced by the 7-platform importer), an unused link-suggestion route, an unused OG-image route, an old copy of the API-key screen, an unused filter modal, an unused anonymous-login button, an unused newsletter widget and a duplicate sitemap.
- Repo clutter: a committed `dev.log` (with a local machine path in it) and a broken submodule entry.

## For whoever deploys this
- Writers with a tab open from before the deploy need to refresh once. Old pages don't send the sign-in token, so their requests get a "please sign in again" answer.
- `.env.sample` now lists every variable the app reads (the old one still mentioned Dodo Payments; we use Polar).

## Known issues (need a decision or access we don't have here)
- **Firestore rules.** API routes use the browser Firebase SDK with no admin credentials, so the database rules must allow writes without sign-in for them to work. That means someone could still write to the database directly. The real fix is moving server routes to `firebase-admin` with a service account and locking the rules down. The rules aren't in this repo, so this needs the Firebase console.
- **Explore needs a spam clean-up.** Many existing published posts are SEO spam (gambling, "Top 10" listicles, tour packages). New links can't pass search ranking any more, but the existing posts need a moderation pass.
- **Custom domain verification (#7).** We couldn't reproduce it without Vercel access. One thing to check: two-part domain endings like `example.co.uk` are treated as subdomains by `api/domain/verify`, so they're asked for a CNAME instead of an A record.
- **Unsubscribe links carry no token** (anyone who knows an address can unsubscribe it), and email link scanners can trigger them. There's no rate limiting on public endpoints (newsletter sign-up, guest book, views) beyond the guest book's in-memory limit.

# Changelog - Weekly check-in (4th November'26)
Every release note now lives in one place inside Bublr: the new [Changelog](/changelog) page. It reads `changelog.md` directly, so anything added there shows up on the site, newest first, with no copy-pasting. It's linked from every footer.

## Added
- **A Changelog page** at `/changelog`, linked from the footer of About, Terms, Privacy, Docs and the Comeback page, and listed in the sitemap.

## Changed
- `changelog` is now a reserved username, since it's a page.

# Domains - Pre-release (5th November'26)
A short follow-up to the comeback release, aimed at the custom-domain problem reported in GitHub issue #7.

## Fixed
- **Root domains with two-part endings get the right DNS record.** `example.co.uk`, `example.com.au` and similar were treated as subdomains, so Bublr asked for a CNAME when it should have asked for an A record. They now get the A record, and real subdomains like `blog.example.co.uk` still get a CNAME.
- **Deeper subdomains keep their full name.** For `a.b.example.com` the CNAME instructions showed only `a`. They now show `a.b`.
- **Tests.** `npm test` now runs 69 tests, including the domain rules above.

# Anchors - Update (6th November'26)
A weekly check on what writers ask for and what other writing tools offer. Long essays were the gap: you couldn't send someone to one section of a post. Platforms like Ghost, Bear Blog and Write.as all let you link to a heading. A table of contents, scheduling and comments are on other platforms too, but they pull away from a quiet, single-purpose writing space, so we're leaving them out for now.

## Added
- **Link to any section.** Every heading (H1 to H3) in a published post now has its own link. Hover a heading and click the `#` to copy a link that opens the post scrolled right to that section. It's there in the preview too.

## Fixed
- **`npm test` documentation.** Tests need `npm install --force` first; the CLAUDE.md note now matches reality (70 tests).

# Unsubscribe - Update (7th November'26)
Newsletter unsubscribe links were one of the open items in the comeback release's known issues. This week's check closes it. Readers should be able to leave a newsletter in one click, and nobody else should be able to do it for them.

## Fixed
- **Only the owner of an email address can unsubscribe it.** Unsubscribe links used to be just an address and a writer's name, so anyone who knew an address could remove it from a list. Links in newsletter emails are now signed by the server, and links without a valid signature do nothing.
- **Mail scanners can't unsubscribe people by accident.** Opening the link now shows an "Unsubscribe" button, and only pressing it removes the address. Security scanners that pre-open every link in an email used to do it for the reader.
- **Unsubscribing also works for addresses typed with capital letters** (`Reader@Example.com`).

## Added
- **A `List-Unsubscribe` header on every newsletter.** Gmail, Apple Mail and others now show their own "Unsubscribe" button next to the sender, which keeps your emails out of the spam folder.
- **Tests.** `npm test` now runs 72 tests, including the signed-link checks above.

## For whoever deploys this
- Links in emails sent before this release have no signature, so they show "Invalid Unsubscribe Link". Newsletter emails sent from now on work normally. The signing key is `UNSUBSCRIBE_SECRET`, falling back to `RESEND_API_KEY`, so no setup is needed. If you rotate that key, older emails' links stop working.

## Known issues
- Spam clean-up of Explore, the Firestore rules and rate limiting on public endpoints are still open (see the comeback release).
- We looked at comments, scheduling, a table of contents, paid subscriptions and analytics dashboards on other platforms again. They don't fit a quiet, ad-free writing space, so we're leaving them out.

# Guardrails - Update (8th November'26)
Rate limiting on public endpoints was the last open item from the comeback release that we could close without database access. Writers' lists and view counts shouldn't be easy to flood.

## Fixed
- **Newsletter sign-up can't be spammed.** One visitor can make 10 sign-up attempts per 10 minutes. After that they get a "try again in a few minutes" message. This stops scripts from filling a writer's list with made-up addresses.
- **View counts can't be inflated by refreshing.** A visitor counts as one view per post every 30 minutes.

## Added
- **Tests.** `npm test` now runs 73 tests, including the rate limits above.

## Known issues
- Limits are kept in each server's memory, so they slow down casual abuse rather than stop a determined attacker. Sign-ups also still have no email confirmation step. The Firestore rules and the Explore spam clean-up are still open.
- We looked at comments, scheduling and analytics dashboards again. They still don't fit a quiet writing space.

# Confirmed - Update (9th November'26)
Newsletter sign-up had no email confirmation, which was an open item in the last three notes. Anyone could type someone else's address into a writer's form, and that address then got the writer's emails. Substack, Ghost and Buttondown all ask readers to confirm first. We now do too.

## Added
- **Readers confirm their subscription by email.** After signing up they get one email with a "Confirm subscription" button. Only after pressing it do they join the list. Nobody can be subscribed by a stranger, and fake addresses no longer fill up a writer's list.
- **Pending sign-ups show in Subscribers.** The count only includes confirmed readers. People still waiting are marked "(unconfirmed)" and show up as a note under the count. The CSV export has a new `status` column.
- **Tests.** `npm test` now runs 78 tests, including the confirmation flow.

## Changed
- **Writers are notified when a reader confirms,** not when they type their address.
- **Only confirmed subscribers get your posts,** and only confirmed readers count in subscriber numbers on your profile and in the API.
- **Asking again is safe.** Signing up twice before confirming sends the email again (at most once a minute) and never creates a duplicate. As with unsubscribing, opening the link only shows a button, so mail scanners can't confirm anyone.

## For whoever deploys this
- Everyone already on a list stays subscribed, with no action needed. Only new sign-ups need to confirm.
- If `RESEND_API_KEY` isn't set there is no way to send the email, so sign-ups join the list straight away, as before.

## Known issues
- The Firestore rules and the Explore spam clean-up are still open (see the comeback release).
- We looked at comments, scheduling and analytics dashboards again. They still don't fit a quiet writing space.

# Inbox - Update (10th November'26)
Most readers find a writer through one post: a shared link, a search result, a feed. But the only place to subscribe to a writer's newsletter was their profile page, and nothing on a post pointed there. Substack, Ghost, Buttondown and Bear Blog all put the sign-up at the end of every post. Now Bublr does too.

## Added
- **Subscribe from any post.** Every published post now ends with the same "Subscribe to …'s newsletter" button that's on the writer's profile. Readers confirm by email, just like on the profile.
- **It follows your settings.** If you hid the newsletter button on your profile, it's hidden on your posts too. Your custom button text shows here as well. You won't see it on your own posts.
- **Tests.** `npm test` now runs 79 tests, including the setting check above.

## Known issues
- The Firestore rules and the Explore spam clean-up are still open (see the comeback release).
- We looked at comments, scheduling and analytics dashboards again. They still don't fit a quiet writing space.

# Second Reader - Update (11th November'26)
This week's check went back to what people said about Bublr on Product Hunt. Two things stood out. One reader couldn't tell whether Bublr was for private notes or for publishing. Another asked for a way to share a draft and get feedback before it goes live, and we said we'd build it. Medium, Ghost and Write.as all have a private link for drafts. Now Bublr does too, without adding comments or accounts for readers.

## Added
- **Share a draft with a private link.** Open post settings (the ⋮ button) on any draft and press *Create link* under Visibility. Send the link to a friend or an editor and they can read the draft exactly as it will look when published. They don't need an account.
- **You stay in control.** *Turn off* stops the link working straight away. If you create a link again later it's a brand new one, so an old link never comes back to life.
- **Private means private.** The link is a long random address nobody can guess. Search engines are told not to index it, the page isn't cached, and sites you link to from the draft can't see the address. Views, likes and the newsletter button stay off until you publish.
- **After you publish, the same link opens the live post,** so nobody you sent it to ends up on a dead page.
- **Tests.** `npm test` now runs 90 tests, including who can create a link and what a link shows.

## Changed
- **The About page says how drafts work:** nothing is public until you publish, and you can share a draft privately first.
- `draft` is now a reserved username, since it's a page.

## Fixed
- **Voice input can use the microphone again.** A security setting on the site told browsers to block the microphone on every page, including the editor, so voice input could never start recording. The microphone is now allowed on Bublr's own pages only. The camera and location stay blocked.

## Known issues
- A draft link is only as private as the people you send it to. Anyone who has the link can read the draft until you turn it off.
- The Firestore rules and the Explore spam clean-up are still open (see the comeback release).
- We looked at comments, scheduling and analytics dashboards again. They still don't fit a quiet writing space. Feedback on a shared draft happens wherever you already talk to your reader.

# Clean Exit - Update (12th November'26)
This week's check started from Bublr's own privacy page. It says you can "request account deletion", but there was nowhere to do that, and no reply address on the page either. Bear Blog, Write.as, Mataroa, Ghost, Medium and Substack all let a writer delete their account from settings. People told us they like Bublr as "a private space to write without feeling tracked". A place like that should let you leave without asking anyone. The comeback release made it easy to take your words with you. Now you can also take them down.

## Added
- **Delete your account yourself.** *Settings → Advanced → Account → Delete account* removes your profile, every post and draft, your subscriber list, API keys, guest book, notifications, follows and likes. Your sign-in is removed too. There's no waiting period and nobody to email.
- **Hard to do by accident.** You type *delete my account* and confirm it's you (your password, or signing in with Google once more). A tab left open on a shared computer can't delete anything, because the server only accepts a sign-in from the last 10 minutes.
- **No surprise charges.** If your custom domain subscription would renew, Bublr asks you to cancel it first, so you're never billed for an account that no longer exists. Your domain is released when the account goes.
- **Tests.** `npm test` now runs 103 tests, including who can delete an account and that nothing of the writer is left while everyone else's data stays untouched.

## Changed
- **The privacy page says what's true:** you can export everything and delete your account yourself, at any time.
- **The About page lists it** next to Export.

## Known issues
- Published posts can stay visible for up to a minute after deletion, and feeds and the sitemap for up to an hour, until their saved copies refresh. Search engines take longer to forget a page.
- Images you uploaded stay on our image host for now. Bublr doesn't keep a list of which images belong to which writer, so it can't remove them automatically yet.
- Emails already sent to your subscribers can't be recalled.
- If the last step (removing the sign-in) fails, you're signed out and your data is still gone. Signing in again with the same address starts an empty account.
- The Firestore rules and the Explore spam clean-up are still open (see the comeback release).
- We looked at comments, scheduling and analytics dashboards again. They still don't fit a quiet writing space.

# Tiny Home - Update (25th November'26)
Bublr is meant to be a tiny home for anyone on the internet. A home has more in it than writing: the photos on the fridge, the record that's playing, the things you make. So profiles can now hold three new things, each an optional section you switch on from settings. Their look and feel is ported from the gallery, music and supply pages of Jeremy Bosma's site (jeremybosma.nl), down to the timing of every animation.

## Added
- **Gallery.** *Settings → Gallery.* Make albums of photos and short videos. On your profile each album is a little fanned stack; tap it and the stack opens into a grid, tap a photo and it grows to fill the screen. Or show everything as one grid.
- **Music.** *Settings → Music.* Pick songs and albums from Apple's catalogue (covers included) and visitors choose where to listen: Apple Music, Spotify or YouTube. Songs from one album fold into a single row that opens.
- **Music, live from Spotify.** Connect your own Spotify app and your profile shows the song you're playing right now, with a moving progress bar, then what you played last. If Spotify isn't connected, your picks show instead. Your Client Secret and Spotify sign-in are stored encrypted.
- **A shop on your page.** *Settings → Shop.* Sell tees, zines, prints or downloads, with photos, colours and sizes, a product page and a checkout. Buyers pay you directly, through your own Stripe (anything, including things you ship; connect it with a restricted key) or Creem (digital things). Bublr takes no cut and never holds the money. You get an email for every order, and orders are listed in settings with the address to ship to. Digital items can hand the buyer a download link right after they pay.
- **Pro + Shop plan, $3 a month.** Everything in Pro (custom domain, your own footer) plus the shop. If you already pay for Pro, *Add the shop* moves your plan over and charges the difference.
- **Try it with test keys.** Connect a Stripe or Creem test key and only you can buy, with a test card; visitors see "Not available yet" until you switch to a live key.
- **Tests.** `npm test` now runs 180 tests, including that prices come from your saved products and never from the buyer, that what was actually paid is checked before an order counts, that payment keys, Spotify tokens, buyer details, checkout receipts and download links never reach a public page, and that only Pro + Shop writers can open a shop.

## Fixed
- **Profiles on a custom domain loaded again.** The home page of a writer's own domain crashed while adding search-engine data it had never been given.

## Known issues
- Spotify only lets an app like this run for its owner if they have Spotify Premium, and asks you to sign in again every six months.
- An order is recorded when the buyer comes back from paying. If they close the tab on the payment page, you're still paid and see it in Stripe or Creem, but it won't show in Bublr's order list.
- A shop holds up to 200 products.
- The Firestore rules and the Explore spam clean-up are still open (see the comeback release).

# Make Yourself at Home - Update (29th November'26)
Bublr is a home on the internet for anyone, and that should be true for a five-year-old and for their grandparent. This update is about getting in, making the place yours, and having it open instantly. Before building, we read what people told us after earlier launches: they couldn't tell how to start, a new home's address was a random string of letters, the buttons at the top were hard to spot, and they wanted to know what's public and what isn't. Then six testers (a five-year-old with a parent, an eight-year-old, a 72-year-old on an iPad, a 78-year-old at 200% zoom, a phone-only user and a speed auditor) tried everything, and we fixed what tripped them up.

## Added
- **A welcome that builds your home with you.** New sign-ups go through a few quick screens, one question each, with Enter to move on and Skip on every screen. Pick your name and a real address (*bublr.life/your-name*, checked as you type, with a free one suggested if yours is taken), pick a face, pick what you want in your home (writing, newsletter, photos, music, podcast, shop, map, guest book), then pick a look. It ends on your address, a Copy link button, and the next steps for what you picked. Your answers survive a reload.
- **Layouts.** *Settings → Layout & Theme.* Keep the classic **One page**, or switch to **Tabs** (your name on top, a tab for each thing), **Sidebar** (you and a menu on the left) or **Free-flow**. You can mix two: **Sidebar + Tabs**, or a Free-flow canvas with a **Tabs card** on it.
- **Free-flow canvas.** Put every part of your home anywhere, draw on it, stick sticky notes, handwritten notes and stickers. Every tool has a word next to its picture. Anything you can drag you can also move with buttons or the arrow keys, and Undo brings back whatever you took off. On phones it stacks neatly in reading order, or shrinks whole if you prefer.
- **Themes.** Nine looks for your home, from Bublr's own to Paper, Marigold, Oxblood, Midnight, Ember, Sky, Bubblegum and Meadow (borrowed from 1PM Workout), plus a look for your dashboard that only you see.
- **The home page says what you can do here.** "A home on the internet for anyone to…" ends with a phrase that changes (*start a newsletter!*, *open a little shop!*, *start a podcast!*…), in an italic serif.
- **Friendly faces.** New homes, and anyone without a photo, get a cheerful cartoon face.
- **Your address, always at hand.** The dashboard shows *bublr.life/you* with Copy and Share buttons, and your own home has an *Edit my home* button back to the dashboard.
- **Undo in the gallery.** Deleting an album or a photo shows an Undo button.

## Changed
- **Much faster.** The home page loads about 70% less code and profiles about 60% less. Visitors who never signed in don't download the sign-in system at all. Profiles and the home page are served from the edge. Photos are fetched at the size they're shown, in modern formats, instead of at their full upload size. Fonts no longer hold the page blank while they load, and the database connection no longer forces its slowest mode on everyone.
- **The "We're back" banner** replaces "Back by Dec 10th", and it no longer shows on writers' own pages.
- **The home page fits any screen.** The walking crowd never covers the buttons, on short laptop windows or small phones.
- **Homes without a real address** get a nudge on the dashboard to pick one.
- **Tests.** New tests cover layouts, canvases, themes, usernames, faces, image sizes and the trimmed profile data.

## Fixed
- **Customization no longer says "Unsaved" forever** after it has saved (it compared your edits with the saved copy in a different key order).
- **Faces for subscribers and guest-book signers** no longer send their email address to the avatar service.
- **The "Get Started" button** no longer runs off the edge of small phones.
- **The phone dashboard drawer** is no longer see-through.

## Known issues
- On phones, drawings and stickers are hidden when a Free-flow canvas stacks; "Shrink the canvas" keeps them but makes text small.
- An edited profile can take up to a minute to show its changes to visitors (links from your dashboard always show the latest).

# On Air - Update (29th November'26)
Your home can now have a podcast, and every episode is a post: its page, its show notes, its email to your subscribers. It works the way Substack's podcasts do, and then goes further where podcasters and listeners told us they're let down: chapters, a transcript you can read and search, a player that never loses your place, honest download numbers, and a show you can take with you. We also brought over the spinning CD from JABP, so your Podcast and Music sections can be a disc your visitors play by hand.

## Added
- **Podcast episodes.** Press *Audio* in the editor and upload a file, record, or link audio hosted elsewhere. The post becomes an episode: it plays on its page, goes out in your podcast feed and to your subscribers with a Listen button. Keep it out of the feed and it's simply a narrated post.
- **Read your post aloud.** *Record → Read my post* shows your post a paragraph at a time. Fluff a line? Press R and read just that paragraph again. Your headings become chapters and your text becomes the transcript, already timed.
- **Transcripts.** One button makes one (in any language), or upload a VTT, SRT or text file and edit it, with speaker names. It's readable and searchable under the show notes, follows along while the episode plays, and goes to Apple Podcasts, Pocket Casts and other apps.
- **Chapters.** From the timestamps in your show notes, from the transcript, or by hand. They show on the episode page and in Apple Podcasts, Spotify and other apps, in place of the ones apps guess.
- **A player made for listening.** Pick up where you left off, 0.8× to 3× speed (remembered per show), a sleep timer, skip 15 and 30 seconds, lock-screen controls, a small player that follows you down the page, and "Share from 12:34" links. Timestamps in show notes play from that moment.
- **Your podcast feed**, ready for Apple Podcasts, Spotify, YouTube Music, Amazon Music and every other app, with a checklist of what Apple needs and the steps for each. Followers can add the show to their app in one tap.
- **Listens.** Downloads and plays per episode and per app, over 7, 30 or 90 days, counted the way podcast measurement guidelines ask (bots and app pre-checks don't count) without keeping anyone's IP address. Download them as CSV, or turn on OP3 for numbers anyone can check.
- **Bring your show over.** Paste your current feed and every episode comes over as a post with its notes, date, transcript and chapters links, keeping its ID so podcast apps don't list it twice. Nobody gets emailed about old episodes. Moving away later works the same way: a redirect and a download of everything.
- **Guests, seasons, trailers and bonus episodes**, explicit per episode, episode artwork, a support link, and series-style shows that play oldest first.
- **The CD.** *Settings → Podcast* and *Settings → Music*: show the section as a disc. Spin it to move through, hold it to stop it, tap to play; faster spins go further and a flick carries on. Print the episode's or album's art on it, use a silver CD, or upload your own. Play buttons underneath are optional. Music plays Apple's 30-second previews, with a link to the full song.

## Changed
- **The post editor's Published switch** answers straight away and says "Publishing…" while it checks your post.

## Known issues
- Episodes can't be scheduled yet, and there are no paid or subscriber-only episodes.
- Bublr makes transcripts for audio uploaded to Bublr; for audio hosted elsewhere, upload a transcript file.
- Audio over 100 MB needs a bigger Cloudinary plan, so export long episodes as MP3.

# Fine Print (29th November'26)
The Terms and the Privacy Policy are rewritten to match what Bublr actually does now, in plain words.

## Changed
- **Terms of Service** cover what you own, what isn't allowed, how to report something and how fast we answer, copyright complaints, newsletters, shops, paid plans, renewal and refunds, and your age.
- **Privacy Policy** names every service that receives data and why, what is public, what AI features send, what stays in your browser, what deleting your account removes and what it doesn't, and your rights.
- **Security reports** now go to us privately by email instead of a public issue.

## Fixed
- **"Last updated"** showed today's date on every visit. It now shows when the page last changed.
- **Private draft links and shop checkout ids** are no longer recorded in visit statistics.

# Your Own Address - Update (29th November'26)
Custom domains, done properly. Your home and your posts live at your domain with nothing of Bublr's in the way. Connecting a domain tells you exactly what to change at your DNS provider, and keeps checking until it works.

## Added
- **Posts at your domain.** yourdomain.com/your-post, not yourdomain.com/you/your-post. Old links still work and move to the short address.
- **Your feed, sitemap and robots.txt at your domain**, so search engines index yourdomain.com and feed readers find /feed.xml. Your podcast feed is at /podcast.xml there too.
- **www and the bare domain both work.** Connect example.com and www.example.com sends its visitors to it (or the other way round), with nothing extra to set up at Bublr.
- **A DNS check that tells you what's wrong.** Each record says what we found ("it points to your old host", "Cloudflare's proxy is on", "your provider added your domain to the end of the value", "an IPv6 record is in the way") and how to fix it. About 30 DNS providers are recognised, with their steps and a link straight to their DNS page. Records are read from your domain's own nameservers, so a change shows up within a minute.
- **It checks for you.** While a domain isn't live, Settings checks again every 15 seconds and shows when HTTPS is ready. A domain whose DNS already works goes live the first time someone visits it.
- **Switch domains in one go.** The old one keeps working until the new one is added, then lets go.
- **Your domain can only ever be yours.** Along with the usual records you add one TXT record that only your account can use, so nobody else can connect your domain, even if they get to it first. If another Bublr account has it, that same record moves it to you.

## Changed
- **Your domain shows only your pages.** Other writers' homes and Bublr's own pages no longer open on it; /dashboard and the like take you to bublr.life.
- **When a subscription ends**, your domain sends visitors to the same page on bublr.life/you instead of Bublr's home page, and comes back as soon as you subscribe again.
- **Your domain is the address search engines see.** Pages on your domain name it as their canonical address, and so does your bublr.life home.
- **A page that doesn't exist** on your domain says so in your name, with a link to your home.

## Fixed
- **Settings could show your current DNS records** as the ones to add (for a domain on an old host, it told you to keep pointing there).
- **Adding a domain again** after a failed try no longer errors.
- **Feed descriptions** read "300" for posts without an excerpt.
- **A domain can only be attached through Bublr's own checks.** Editing account data by hand no longer routes someone else's domain to you.

## Known issues
- One domain (plus its www twin) per home.
- Bublr's hosting doesn't serve IPv6, so an AAAA record on your domain has to go.
- Domains connected before today keep working, but need the new TXT record by 1 January 2027. Settings shows it.

# Clean Summaries - Update (4th December'26)
Feed readers show a short summary under each post's title. Those summaries now always come from your own words.

## Fixed
- **"300" as a summary.** In Bublr's site-wide feeds (/feed.xml, /atom.xml and /feed.json), a post without an excerpt and with only a line or two of text could show "300" instead of its words. Your own feed was fixed on 29th November; these now match it.
- **Web addresses in summaries.** A post that opens with a picture or a link no longer shows the image's address or the link's URL in brackets, in feeds or in the preview search engines and link previews show. The link's words stay.

# One More Record - Update (24th December'26)
If you connected your own domain before 29th November, it needs one extra DNS record by 1 January 2027 to keep opening your home. Until now only the domain settings said so.

## Added
- **A reminder on your Posts page** if your domain still needs the record. It takes you to *Customize → Advanced*, which shows the TXT record to add at your DNS provider. Once Bublr sees the record, the reminder goes away.
- **A note if your domain has already stopped**, with what to do to bring it back.

# Every Photo Shows - Update (25th December'26)
Photos straight from an iPhone are often saved as HEIC, a format that Safari can show and most other browsers can't.

## Fixed
- **iPhone photos (HEIC) now show in every browser.** Add one to a post, your profile picture, your gallery or your shop, and Bublr serves it as a JPEG. TIFF scans work the same way.
- **Posts you've already published** with one of these photos show it too. There's nothing to upload again.

# Two Tabs, One Post - Update (1st January'27)
A post left open in a second tab, or on another device, could undo your newest words.

## Fixed
- **An open post now keeps up with itself.** If you wrote in one tab and then came back to the same post in another, the second one still showed the old text, and typing there saved it over the new. Now it shows your latest words by itself.
- **What you're typing stays put.** Words you haven't saved yet are never replaced by a change from somewhere else.

# Last Words - Update (2nd January'27)
Bublr saves while you write, a moment after you stop typing. If you left the editor inside that moment, your last few words could be lost.

## Fixed
- **Leaving the editor saves straight away.** Go back to your posts, or switch to another tab or app, and everything you typed is saved first. A web address you've just changed is saved too when you go back to your posts.
- **Closing the tab too soon asks first.** If something isn't saved yet, your browser checks that you want to leave. Once it says *Saved*, you can close the tab as usual.
