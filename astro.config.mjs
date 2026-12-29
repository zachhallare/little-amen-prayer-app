import { defineConfig } from 'astro/config';

export default defineConfig({
  trailingSlash: 'ignore',
  // Nothing is inlined, so the Content Security Policy can forbid inline code.
  build: { inlineStylesheets: 'never' },
  vite: { build: { assetsInlineLimit: 0 } },
  devToolbar: { enabled: false },
});
