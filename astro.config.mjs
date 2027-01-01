import { defineConfig } from 'astro/config';

// Who read each prayer, and when, stays in the project. Visitors never download it. `scripts/build-sw.mjs` checks this.
const privateReviews = {
  name: 'private-reviews',
  enforce: 'pre',
  transform(code, id) {
    if (!/\/src\/content\/prayers\.json$/.test(id.split('?')[0])) return;
    return { code: JSON.stringify(JSON.parse(code).map(({ reviewed_by, reviewed_on, ...prayer }) => prayer)), map: null };
  },
};

export default defineConfig({
  trailingSlash: 'ignore',
  // Source maps let Sentry show which line broke. Browsers only fetch them for developer tools.
  // Nothing is inlined, so the Content Security Policy can forbid inline code.
  build: { inlineStylesheets: 'never' },
  vite: { build: { assetsInlineLimit: 0, sourcemap: true }, plugins: [privateReviews] },
  devToolbar: { enabled: false },
});
