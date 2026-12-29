# Little Amen

A one-line prayer journal for Catholic students and young adults. Pick how you feel, write one line about your day, and pray a traditional prayer that fits, followed by three Hail Marys and a Glory Be.

Entries stay on the user's device. There is no account, no AI, and no tracking in the journal.

## Run it

```
npm install
npm run dev        # http://localhost:4321
```

`npm run build && npm run preview` serves the real build at http://localhost:4173, with offline support and the live security headers.

## Check it

```
npm run check      # types
npm test           # storage, dates and prayers
npx playwright install chromium webkit
npm run build && npm run test:e2e
```

## Where things are

- `src/app/Journal.tsx`: the daily flow
- `src/lib/garden.ts`: draws every flower. Each feeling has its own, and each Hail Mary opens a rose.
- `src/lib/streak.ts`: works out the garden from the finished days. One missed day dries it out; filling in yesterday brings it back.
- `src/app/Growing.tsx`: the scene after Amen (water, sun, growth). `src/app/Meadow.tsx` draws one plant per day in a row.
- `src/lib/db.ts`: on-device storage. Never edit a released database version, add a new one.
- `src/content/prayers.json`: the 30 prayers. All need review before launch (`reviewed_by` is empty).
- `src/pages/storage-test.astro`: the Phase 0 iPhone test, at `/storage-test/`
- `public/_headers`: security headers for Cloudflare Pages
