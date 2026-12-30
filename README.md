# Little Amen

A one-line prayer journal for Catholic students and young adults. Pick how you feel, write one line about your day, and pray a traditional prayer that fits, followed by three Hail Marys and a Glory Be.

**Live at https://little-amen.pages.dev**

It is a simple web app made for phones first. It can be added to the home screen and works offline.

- **A garden of days.** Each day in a row adds a flower, chosen by that day's feeling. After the last "Amen", a watering can crosses the garden, the sky brightens, and the new flower grows.
- **Flowers that move.** They sway when a mouse or finger brushes past, and stay still for people who turn off motion.
- **A month of flowers.** "See all of December" opens the month, where each finished day shows its flower. Tap one to open that page and change its line. Move between months with the arrows, or between years with the year.
- **Your week.** On Sundays, after "Amen", the last seven days come back: their flowers in a garden and the line from each. Days without a page are "quiet days". It is worked out on the device and never stored or sent.
- **Missed days.** One missed day dries the garden out. Filling in yesterday brings it back. After a longer gap a new garden starts, and every line is still kept.
- **Private.** Entries stay on the user's device. Signing in with Google is optional and copies finished pages straight to the user's own Google Drive. There is no user database, no AI, and no tracking in the journal.

## Status

As of December 31, 2026, the app is online for testing. It has not launched.

- **Built:** the daily flow with 9 feelings, the garden with grass and butterflies, Google sign-in and the Google Drive copy, the home page, and a first privacy page. The month of flowers, changing a finished line, and "Your week" are built and tested, and go online with the next push.
- **Checked by hand:** signing in and saving with a real Google account on a computer, then bringing the journal back on an Android phone. The automatic tests use a stand-in for Google.
- **Still to test:** an iPhone, and the whole daily flow in airplane mode on Android.
- **Before friends test:** publish the Google project. Until then only listed test users can sign in, and Google signs them out after 7 days.
- **Before launch:** check all 45 prayers against a prayer book and have a priest review them, run the iPhone storage test, and add a rate limit for `/api/google/`.
- **Next:** the calendar reminder.
- **Not started:** trash, settings, feedback form, and the other public pages.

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

When two devices have a finished page for the same day, the later one is kept. A copy in Google Drive that the app cannot fully read is never overwritten.

## Check it

```
npm run check      # types
npm test           # storage, dates, prayers, streaks, swaying, sign-in and joining copies
npx playwright install chromium webkit
npm run build && npm run test:e2e
```

To see the app with awkward pages, run `npm run dev` and open http://localhost:4321/app/?data=worst. The switch at the top also has everyday pages, one page, none, and ten years of them. "On a Sunday" moves the clock to the next Sunday, to see "Your week". These live in a separate sample journal, so your own pages are never touched, and none of it is in the live app.

## Where things are

- `src/app/Journal.tsx`: the daily flow
- `src/app/Month.tsx`: the month of flowers. It works from the pages already in memory, so it opens at once.
- `src/app/YourWeek.tsx`: Sunday's look back. `src/lib/week.ts` decides when it shows and how quiet days are worded.
- `src/lib/garden.ts`: draws every flower and the grass. Each feeling has its own, and each Hail Mary opens a rose.
- `src/lib/streak.ts`: works out the garden from the finished days. One missed day dries it out; filling in yesterday brings it back.
- `src/lib/breeze.ts`: makes the flowers and grass sway. `src/app/still.ts` starts it on the pages without the journal.
- `src/lib/butterfly.ts`: one or two butterflies that rest on open flowers and leave when something comes near. They keep clear of the words.
- `src/app/Growing.tsx`: the scene after Amen (water, light, growth). `src/app/Meadow.tsx` draws one plant per day in a row.
- `src/lib/db.ts`: on-device storage. Never edit a released database version, add a new one.
- `src/lib/drive.ts`: saves finished pages to Google Drive and joins them with this device. `src/app/useDrive.ts` and `src/app/DriveCard.tsx` are its screens.
- `server/google.ts`: the sign-in, and the only server code. It never receives journal text. Cloudflare runs it through `functions/api/google/`.
- `tests/samples.ts`: the made-up journals for `?data=` and the tests. `src/app/Samples.tsx` is the switch.
- `docs/google-setup.md`: how to switch on Google sign-in
- `src/content/prayers.json`: the 45 prayers, 5 for each feeling, each with its source. All need review before launch (`reviewed_by` is empty).
- `src/lib/content.ts`: the 9 feelings, in the order of the grid. Never change an id, because saved pages use it. Guilty keeps its old id, `sorry`.
- `src/pages/storage-test.astro`: the Phase 0 iPhone test, at `/storage-test/`
- `public/_headers`: security headers for Cloudflare Pages
