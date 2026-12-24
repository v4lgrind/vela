import { defineConfig, devices } from '@playwright/test';

/**
 * User journeys against the built app and the test Jellyfin
 * (scripts/e2e/seed-jellyfin.sh), once per interface: phone, tablet, television.
 * Native players, downloads and offline mode stay in Maestro. See docs/testing-interactions.md.
 */
const touch = { ...devices['Pixel 7'], locale: 'en-US' };

export default defineConfig({
  testDir: './e2e',
  globalSetup: './e2e/support/global-setup.ts',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 3,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://localhost:4173',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  projects: [
    // 360 px: the narrowest common Android phone, where layouts break first.
    { name: 'mobile', testMatch: ['**/touch/*.spec.ts', '**/support/*.spec.ts'], use: { ...touch, viewport: { width: 360, height: 740 } } },
    { name: 'tablet', testMatch: '**/touch/*.spec.ts', use: { ...touch, viewport: { width: 1024, height: 768 } } },
    // Same page width as on a real television (TV_PAGE_WIDTH).
    { name: 'tv', testMatch: '**/tv/*.spec.ts', use: { locale: 'en-US', viewport: { width: 1280, height: 720 } } },
  ],
  // Built once: the dev server sends hundreds of files to each test. NODE_ENV keeps `?tv=1`, a development switch.
  webServer: {
    command: 'npx vite build --mode development --outDir .e2e/dist --logLevel warn && npx vite preview --outDir .e2e/dist --port 4173 --strictPort',
    env: { NODE_ENV: 'development' },
    url: 'http://localhost:4173',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
