import { defineConfig, devices } from '@playwright/test';

const PORT = Number(process.env.PORT ?? 4173);
export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  workers: 4,
  // On GitHub, each failed test is also named on the run's page, where no sign-in is needed to read it.
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  // Signing in loads several pages in a row, which takes a while on a busy computer.
  timeout: 60_000,
  expect: { timeout: 10_000 },
  use: { baseURL: `http://localhost:${PORT}`, trace: 'retain-on-failure' },
  projects: [
    { name: 'chrome', use: { ...devices['Pixel 7'] } },
    { name: 'webkit', use: { ...devices['iPhone 13'] } },
  ],
  webServer: [
    { command: 'node tests/fake-services.mjs', port: PORT + 1000, reuseExistingServer: false, env: { PORT: String(PORT + 1000) } },
    { command: 'node scripts/serve.mjs', port: PORT, reuseExistingServer: false,
      env: { PORT: String(PORT), FAKE_SERVICES: `http://localhost:${PORT + 1000}`, GOOGLE_CLIENT_ID: 'test-id', GOOGLE_CLIENT_SECRET: 'test-only', COOKIE_KEY: 'only-for-tests-only-for-tests-only-for-tests', TURNSTILE_SECRET_KEY: 'test-only', RESEND_API_KEY: 'test-only' } },
  ],
});
