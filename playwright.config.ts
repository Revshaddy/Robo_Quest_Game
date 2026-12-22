import { defineConfig, devices } from '@playwright/test';

// The built site is served from a subfolder, as it will be on GitHub Pages.
const site = 'http://localhost:4173/robot-quest/';
// Set DEV_URL to reuse a dev server that is already running.
const dev = process.env.DEV_URL ?? 'http://localhost:5199/';
export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  workers: 4,
  timeout: 45_000,
  reporter: 'list',
  use: { baseURL: site },
  webServer: [
    { command: 'npx vite build && npx vite preview --base /robot-quest/ --port 4173 --strictPort', url: site, reuseExistingServer: true },
    { command: 'npx vite --port 5199 --strictPort', url: dev, reuseExistingServer: true },
  ],
  projects: [
    { name: 'laptop', use: { ...devices['Desktop Chrome'], viewport: { width: 1366, height: 768 } } },
    { name: 'tablet', use: { ...devices['Desktop Chrome'], viewport: { width: 1024, height: 768 }, hasTouch: true } },
    { name: 'tablet-upright', use: { ...devices['Desktop Chrome'], viewport: { width: 768, height: 1024 }, hasTouch: true } },
  ],
});
