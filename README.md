# Little Amen

A one-line prayer journal for Catholic students and young adults. Pick how you feel, write one line about your day, and pray a traditional prayer that fits, followed by the Our Father, three Hail Marys and the Glory Be.

**Live at https://little-amen.pages.dev**

It is a simple web app made for phones first. It can be added to the home screen and works offline.

- **Flowers that open as you pray.** The day's big flower waits as a bud and opens with the Our Father. Each Hail Mary opens a rose, and "Amen" opens the rest.
- **A garden each month.** Each day with a finished page is one flower, chosen by that day's feeling, in a row or not. On the 1st a fresh garden starts, and older months stay in the month view. The line above it says "18 flowers this January. 5 days in a row." After the last "Amen", a watering can crosses the garden, the sky brightens, and the new flower grows.
- **Six backgrounds.** Dawn, Sunny, Dusk, Snow, Starry night and Northern lights, all free from the first day. "Time of day" is the seventh choice and the one everyone begins with: it follows the phone's clock, brings northern lights about one night in seven, and snow from December 24 to January 6. The background stands still behind the garden on the opening page, the finished page and the garden card. Praying stays green. It is chosen on the finished page or in settings.
- **A garden wider than the screen.** About 11 flowers fit on a phone and stand still. With more, the garden grows wider instead of crowded: it glides once to the newest flower, and then a finger or a mouse can drag it, both ways and around.
- **Rain after missed days.** Light rain falls over the background on the opening page after 1 missed day, heavier rain after 3, and a storm with slow, far-off lightning after 7. Today never counts as missed, and nobody sees rain before their first finished page. The line says "It rained while you were away. Rain helps a garden grow." After "Amen" the rain stops at once and no watering can comes, because the rain did the watering. A rainbow stays on the finished page until midnight.
- **Butterflies and bees.** They visit flowers in sight, rest, and fly off when touched. Steady prayer brings one more at 2, 4, 7, 14, 21 and 30 days, a butterfly and a bee in turn, up to 3 of each. Each missed day sends one away, and the count goes back to the step below. They hide while it rains and carry over into a new month. One flower is always left free, so a garden with few flowers shows fewer of them until more have grown.
- **Flowers that move.** They sway when a mouse or finger brushes past, and stay still for people who turn off motion.
- **A month of flowers.** "See all of December" opens the month, where each finished day shows its flower. Move between months with the arrows, or between years with the year.
- **A card for each day.** Tap a flower, in the month or in the garden, and a card slides up with the date, the feeling, the whole line and the name of the prayer. Swipe or use the arrows for the day before or after. "Open this page" leads to the page, where the line can be changed or deleted, and going back shows the same card.
- **The prayer of that day.** A finished page shows the prayer that was prayed with it, and where it is from.
- **Your week.** On Sundays, after "Amen", the last seven days come back: their flowers in a garden and the line from each. Days without a page are "quiet days". It is worked out on the device and never stored or sent.
- **A month summary.** The first time the app opens in a new month, last month plays once before the writing page, in about 15 seconds. Its garden grows again flower by flower, then the flowers gather into bunches, like "9 tulips for peaceful days". Every feeling is treated the same: the bunches stand in the order the feelings first came, never by how many there are, with no chart and no score. It never shows a line. It can be skipped from the first moment, and it stays away when last month has fewer than 3 pages. In the month view, "Watch December grow" plays any past month again. It is worked out on the device and never sent.
- **Past lines.** After "Amen", today's page shows the line from this day last year, a month ago or a week ago, whichever comes first. Tap it to open that page.
- **A trash.** Deleted pages can be restored for 30 days, on any device that uses the same Google Drive. After that their words are removed for good.
- **A daily reminder.** Pick a time and add it to Google, Apple or Outlook Calendar. The calendar does the reminding, so there are no emails and nothing for the app to send.
- **Settings.** Dark mode (same as the device, on or off), the background, the reminder time, Google Drive, the trash, and "Delete everything", which asks first and can also delete the copy in Google Drive.
- **Missed days.** A missed day never takes a flower away. Yesterday can still be filled in, and then it was not missed: the rain it brought ends as well.
- **Private.** Entries stay on the user's device. Signing in with Google is optional and copies finished pages straight to the user's own Google Drive. There is no user database, no AI, and no visit counting in the journal. If something breaks, an error report without anyone's words goes to Sentry.

## Status

As of January 2, 2027, the app is online for testing. It has not launched.

- **Public pages:** Home, How it works, The prayers, Questions, About, Contact, Terms, Privacy, an install guide, Need to talk to someone, and the 404 page. They are online. They share a header, breadcrumbs, a start button that stays in reach, and a sitemap.
- **Feedback form:** on the Contact page. It is built and tested. Its accounts are set up as in [docs/feedback-setup.md](docs/feedback-setup.md). It is online, and a real message and its reply address were checked on January 1, 2027.
- **Built:** the daily flow with 9 feelings, the garden with grass and butterflies, Google sign-in and the Google Drive copy, the month of flowers, changing a finished line, and "Your week". The daily reminder, past lines and the trash are online too. Settings, with dark mode and "Delete everything", is online.
- **Online since January 1, 2027:** the quiet "Need to talk to someone?" link for Lonely, Guilty and Angry too, not only Sad and Anxious.
- **Online since January 2, 2027:** the monthly garden, where a missed day removes no flower.
- **Online since January 2, 2027, too:** the wide garden, on the opening page, after "Amen" and on the garden card, then the card for each day and the prayer on finished pages.
- **Online since January 2, 2027, as well:** the Our Father in every day's prayers.
- **Also online since January 2, 2027:** the six backgrounds and "Time of day". They replace the garden scenes that unlocked by days of prayer. Dawn, Dusk or Starry night stays for anyone who had chosen it, and every other choice becomes "Time of day".
- **Online since January 2, 2027, and the newest:** rain, the rainbow, bees and the count of visitors.
- **Built on January 2, 2027, not online yet:** the month summary.
- **Speed test:** it failed on GitHub until January 2, 2027, because it counted the first drawing of the opening page as the month's. It now waits for that and passes there: the month opens in 86 ms in Safari's engine, and the limit is 500.
- **Next, in this order:** sharing the month as a video or picture, final checks, and tests on an Android phone. The iPhone checks must be done before a public launch.
- **Checked by hand:** signing in and saving with a real Google account on a computer, then bringing the journal back on an Android phone. The automatic tests use a stand-in for Google.
- **Still to test:** an iPhone, the whole daily flow in airplane mode on Android, and adding the reminder on real phones. On an iPhone, check that the Apple button opens the calendar from the home screen app. In Google Calendar on Android, check that the event still repeats daily. Also delete a made-up page on one device and check that it reaches the trash on another through real Google Drive. Try "Delete everything" with a real Google account only on a device whose pages are made up.
- **Before friends test:** publish the Google project. Until then only listed test users can sign in, and Google signs them out after 7 days.
- **Before launch:** check all 900 prayers and the Our Father against a prayer book and have a priest review them, run the iPhone storage test, and add a rate limit for `/api/google/`. Have a qualified person check Terms and Privacy, and confirm that the 10 prayers marked "Believed public domain, to be confirmed" are free to use.
- **Done:** all 900 prayers, 100 for each feeling, and the Our Father for every day.
- **Visits and error reports:** Umami counts visits to the public pages, and Sentry hears about errors. They are built and tested, and their accounts are set up as in [docs/watching-setup.md](docs/watching-setup.md). They are online, and both services accept what the live site sends. What they show still has to be checked in their dashboards.

## Run it

```
npm install
npm run dev        # http://localhost:4321
```

`npm run build && npm run preview` serves the real build at http://localhost:4173, with offline support and the live security headers.

## Put it online

Cloudflare Pages builds and publishes every push to `main`. It does not wait for the GitHub checks. Settings: framework preset Astro, build command `npm run build`, output folder `dist`. `.nvmrc` sets the Node version.

In Cloudflare's dashboard, create the project through **Pages**. The main **Connect GitHub** button makes a Worker, which this project is not set up for.

## Google sign-in

The sign-in button stays hidden until it is set up. Follow [docs/google-setup.md](docs/google-setup.md) to create a free Google project, then copy `.dev.vars.example` to `.dev.vars` and fill it in. Never commit `.dev.vars`.

When two devices have a finished page for the same day, the later one is kept. Deleting and restoring count as changes too, so an old copy cannot bring a deleted page back. After 30 days the words of a deleted page are removed from every device and from Google Drive the next time the app opens there, and only its date and the time it was deleted stay as a marker. A copy in Google Drive that the app cannot fully read is never overwritten.

## Feedback form

A message goes from the Contact page to `/api/feedback`, which emails it with Resend. Follow [docs/feedback-setup.md](docs/feedback-setup.md) to set up its accounts. If one is missing, sending fails and the message stays in the form.

The server checks three things in order and stops at the first problem: at most 5 attempts in 15 minutes per visitor, then Cloudflare Turnstile, then the fields. The count can lag for up to a minute between Cloudflare's locations, so a fast burst can get a few more through to the bot check. Nothing about the message or its writer is stored or logged.

## Visits and error reports

Both are sent by a few lines of our own, so no outside script ever runs on the site. Follow [docs/watching-setup.md](docs/watching-setup.md) to set up the accounts. Only the live address sends anything. A copy on a computer never does, and neither does a browser that asks not to be tracked.

- **Visits** go to Umami from the public pages: the page, the site someone came from, and the `utm_` label of a shared link. The journal and "Need to talk to someone?" are never counted. The journal does not load that code, and its security policy blocks Umami.
- **Errors** go to Sentry from every page, at most 3 for each page that is opened. `reportOf` in `src/lib/report.ts` builds a report from a fixed list of facts: the kind of error, the file, line and column, the page, the browser and the version. It never copies the error's message, because someone's words can end up in it. Call `report(error)` where the code catches something that should not have happened.

To see where a link was shared, add a label to it, such as `https://little-amen.pages.dev/?utm_source=parish`.

The version in a report is the code in the name of that page's script. Sentry finds the real line through the source maps next to each script.

## Check it

```
npm run check      # types
npm test           # storage, dates, prayers and their order, the month's garden and where its flowers stand, the month summary, which background shows when, rain and visitors, swaying and gliding, swiping the card, reminders, past lines, trash, deleting everything, sign-in, feedback, error reports and joining copies
npx playwright install chromium webkit
npm run build && npm run test:e2e
npm run test:speed # on its own, because it measures time
```

`test:speed` opens ten years of pages and has limits of 500 and 300 ms, and 2 seconds for the first drawing of the opening page. Other tests running beside it take the computer's time, so `test:e2e` leaves it out. GitHub runs it, the Chrome tests and the tests in Safari's engine as three separate jobs, so one that fails does not stop the others.

To see the app with awkward pages, run `npm run dev` and open http://localhost:4321/app/?data=demo. The first list at the top picks the pages: most days, every day, 1, 3 or 7 missed days for each kind of rain, 2, 4, 7, 14, 21 or 30 days in a row for one more visitor each, hard lines, none, one, ten years of them, or a full trash. The second moves the clock: to a Sunday for "Your week", the 1st for a fresh garden, or the 31st for a full one. "Every day" with today finished shows 6, 11, 18 and 31 flowers on those days of the month. The third says whether today is finished. The fourth moves the clock to the morning, the day, the evening or the night, to a night with northern lights, or to a day at Christmas, so "Time of day" shows each background. The fifth plays last month first, so nobody has to wait for a new month: http://localhost:4321/app/?data=full&on=first&look=play. To see the scene after "Amen" on a rainy day, pick missed days and pray the page. These live in a separate sample journal, so your own pages are never touched, and none of it is in the live app.

## Where things are

- `src/app/Journal.tsx`: the daily flow
- `src/app/Month.tsx`: the month of flowers. It works from the pages already in memory, so it opens at once.
- `src/app/DayCard.tsx`: the card of one day, over the month or the garden. `src/lib/sheet.ts` moves it: sliding up, following the hand, sliding on after a swipe, and coming back. The browser's Back button leads from a page to the card it was opened from (`openFromCard` in `Journal.tsx`).
- `src/app/YourWeek.tsx`: Sunday's look back. `src/lib/week.ts` decides when it shows and how quiet days are worded.
- `src/app/Recap.tsx`: the month summary. `src/lib/recap.ts` decides when it plays, which flowers belong together, the words under each bunch and when everything moves. The last month that played is remembered on this device (`summary` in the settings table), never in Google Drive. With reduced motion, or where the bunches need more than one screen, it is a still picture.
- `src/app/Trash.tsx`: deleted pages and the days they have left. The rules are in `src/lib/db.ts`. A deleted page waits behind a half-written line for the same day until that line is finished.
- `src/app/Settings.tsx`: settings, and the page after everything is deleted. `src/app/Ask.tsx` asks before anything that cannot be undone.
- `src/app/Icon.tsx`: the thin drawn icons on the smaller buttons (`.soft` in `global.css`). Red is only for a button that cannot be undone.
- `src/app/offline.ts`: offline support, and new versions. The journal moves to a new version by itself, only in the background, with today's page finished and nothing open on it, and while no other tab is in use. Otherwise the new version starts once every tab is closed.
- `src/lib/theme.ts`: keeps the dark mode choice in `localStorage`, because the colors must be known before the page is drawn. `public/theme.js` shows them. The two lists of dark colors in `src/styles/global.css` must stay the same, and a test checks it.
- `src/lib/past.ts`: picks the past line for today's page
- `src/lib/order.ts`: the order of a day's prayers, and which flowers each one opens.
- `src/lib/garden.ts`: draws every flower and the grass. Each feeling has its own. `plantMonth` lets the month's flowers stand by date, the 1st at the left, decides when the garden becomes wider than the screen, and keeps all of them below the words.
- `src/lib/glide.ts`: the glide to the newest flower, dragging, sliding on after a flick, the loop, and which flower a tap touches. Each plant is a drawing of its own that is only moved, never drawn again, and only the plants in sight are shown.
- `src/lib/backgrounds.ts`: the backgrounds. `byClock` works out the time of day, the nights with northern lights and the days with snow from the date alone. The choice is remembered on this device (`scene` in the settings table, the name it had before), never in Google Drive. It also draws the sky, clouds, snow, stars and northern lights. `src/app/Background.tsx` shows them and the choice. Everything that moves is a layer of its own, so nothing is drawn again. Their colors are the `data-sky` rules in `global.css`, the same in light and dark mode. In five of them everything behind the flowers stays dark, and only the glow and the hills, lower than any flower, are bright. Sunny is the one light sky, as light as its white words allow: its leaves are deeper, and no cloud passes behind small words. Flowers never get an outline to stand out from a sky. Their own colors do it, the same on every page: the iris is purple, the violet pale lilac and the forget-me-not icy blue, because the old blue ones disappeared in Sunny. Tests check that every flower and word stands out against each background.
- `src/lib/streak.ts`: works out a month's garden, the days in a row and the line about them, from the finished days alone. `rainOn`, `rainedOn` and `visitorsOn` do the same for the rain, the rainbow and the visitors, so nothing about them is ever stored. `created_at` is the time a page was finished, which tells whether yesterday's page was only filled in today.
- `src/lib/weather.ts`: draws the rain, the clouds, the far storm and the rainbow. `src/app/Weather.tsx` shows them. The rain is a picture of its own in front of the background, so it only has to fade when it stops. Its colors are the `data-rain` rules in `global.css`. The bolt comes up and fades over seconds, once in 16. Never make it flash, because fast flashes can cause seizures.
- `src/lib/breeze.ts`: makes the flowers and grass sway. `src/app/still.ts` starts it on the pages without the journal.
- `src/lib/butterfly.ts`: the butterflies and bees. They visit open flowers in sight and leave when something comes near. They keep clear of the words. Their colors stand out from every sky and from the roses, and a test checks it.
- `src/app/Growing.tsx`: the scene after Amen (water, light, growth, or on a rainy day the end of the rain, the rainbow and growth). `src/app/Meadow.tsx` draws one plant for each finished day, and measures the words so that none is covered. The opening page, the scene after Amen and the garden card all use it.
- `src/lib/db.ts`: on-device storage. Never edit a released database version, add a new one.
- `src/lib/drive.ts`: saves finished pages to Google Drive and joins them with this device. "Delete everything" is here too (`eraseAll`), so that a save that is still running can never put pages back. `src/app/useDrive.ts` and `src/app/DriveCard.tsx` are its screens.
- `src/lib/reminder.ts`: writes the calendar file and the Google Calendar link. `src/app/Reminder.tsx` is its screen.
- `server/google.ts`: the sign-in. `server/reminder.ts`: the same calendar file at a real address, because an iPhone home screen app may not open a file made by the page. It gets a time and a date and keeps nothing. `server/feedback.ts`: the feedback form. These three are the only server code, and none receives journal text. Cloudflare runs them through `functions/api/`.
- `tests/samples.ts`: the made-up journals for `?data=` and the tests. `src/app/Samples.tsx` is the switch.
- `docs/google-setup.md`: how to switch on Google sign-in. `docs/feedback-setup.md`: the same for the feedback form. `docs/watching-setup.md`: the same for visits and error reports.
- `src/content/prayers.json`: the 900 prayers, 100 for each feeling, and the Our Father, each with its source. The Our Father was one for Angry until January 2027, so it is marked `retired` there, and `order.ts` adds it to every day. Never delete a retired prayer, because older pages still show it. `reviewed_by` says who has read each one: Zach has read all of them except `brotherly-love`, which was added for Angry on January 2, 2027. No priest has reviewed any of them. The build leaves `reviewed_by` and `reviewed_on` out, so visitors never download them, and it stops if they get through. The app loads this file in the background, so the journal does not wait for it, and the offline copy includes it.
- `src/lib/content.ts`: the 9 feelings, in the order of the grid. Never change an id, because saved pages use it. Guilty keeps its old id, `sorry`.
- `src/layouts/Site.astro`: the header, breadcrumb data, start button and footer around every public page. Its styles are in `src/styles/site.css`, which the journal does not load.
- `src/lib/site.ts`: the owner, the minimum age, the date on Terms and Privacy, and the list of public pages. The menus and the sitemap are made from that list. Change the date whenever the meaning of Terms or Privacy changes.
- `src/app/contact.ts`: the feedback form in the browser. It fetches Cloudflare's bot check only once someone starts writing. `src/lib/feedback.ts` holds the limits that the form and the server share.
- `src/lib/visit.ts` and `src/lib/report.ts`: what is sent to Umami and Sentry. `src/app/visits.ts` and `src/app/errors.ts` send it.
- `src/lib/faq.ts`: the questions and answers. The page and the data for search engines both use them.
- `src/components/Flowers.astro`: draws each flower once per page, and every other drawing on the page points to it. Without it, How it works is more than twice as big.
- `src/pages/privacy.astro`: must match what the app really sends. Update it in the same change as anything new that leaves the device.
- `src/pages/storage-test.astro`: the Phase 0 iPhone test, at `/storage-test/`
- `public/_headers`: security headers for Cloudflare Pages. Only `/contact/` may load anything from Cloudflare's bot check, and the journal may not reach Umami.
