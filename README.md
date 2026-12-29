# Little Amen

A one-line prayer journal for Catholic students and young adults. Pick how you feel, write one line about your day, and pray a traditional prayer that fits, followed by three Hail Marys and a Glory Be.

It is a simple web app made for phones first. It can be added to the home screen and works offline.

- **A garden of days.** Each day in a row adds a flower, chosen by that day's feeling. After the last "Amen", the garden is watered, the sun comes out, and the new flower grows.
- **Missed days.** One missed day dries the garden out. Filling in yesterday brings it back. After a longer gap a new garden starts, and every line is still kept.
- **Private.** Entries stay on the user's device. Signing in with Google is optional and copies finished pages straight to the user's own Google Drive. There is no user database, no AI, and no tracking in the journal.

## Status

As of December 29, 2026, nothing is online yet.

- **Built:** the daily flow, the garden, Google sign-in and the Google Drive copy, the home page, and a first privacy page.
- **Still to test:** real Google sign-in, and any real phone. Tests use a stand-in for Google.
- **Before launch:** check all 30 prayers against a prayer book and have a priest review them, run the iPhone storage test, and add a rate limit for `/api/google/`.
- **Not started:** the archive, trash, calendar reminder, settings, feedback form, and the other public pages.

## Run it

```
npm install
npm run dev        # http://localhost:4321
```

`npm run build && npm run preview` serves the real build at http://localhost:4173, with offline support and the live security headers.

## Google sign-in

The sign-in button stays hidden until it is set up. Follow [docs/google-setup.md](docs/google-setup.md) to create a free Google project, then copy `.dev.vars.example` to `.dev.vars` and fill it in. Never commit `.dev.vars`.

When two devices have a finished page for the same day, the later one is kept. A copy in Google Drive that the app cannot fully read is never overwritten.

## Check it

```
npm run check      # types
npm test           # storage, dates, prayers, streaks, sign-in and joining copies
npx playwright install chromium webkit
npm run build && npm run test:e2e
```

## Where things are

- `src/app/Journal.tsx`: the daily flow
- `src/lib/garden.ts`: draws every flower. Each feeling has its own, and each Hail Mary opens a rose.
- `src/lib/streak.ts`: works out the garden from the finished days. One missed day dries it out; filling in yesterday brings it back.
- `src/app/Growing.tsx`: the scene after Amen (water, sun, growth). `src/app/Meadow.tsx` draws one plant per day in a row.
- `src/lib/db.ts`: on-device storage. Never edit a released database version, add a new one.
- `src/lib/drive.ts`: saves finished pages to Google Drive and joins them with this device. `src/app/useDrive.ts` and `src/app/DriveCard.tsx` are its screens.
- `server/google.ts`: the sign-in, and the only server code. It never receives journal text. Cloudflare runs it through `functions/api/google/`.
- `docs/google-setup.md`: how to switch on Google sign-in
- `src/content/prayers.json`: the 30 prayers. All need review before launch (`reviewed_by` is empty).
- `src/pages/storage-test.astro`: the Phase 0 iPhone test, at `/storage-test/`
- `public/_headers`: security headers for Cloudflare Pages
