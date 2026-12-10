import { defineConfig, devices } from '@playwright/test';

// ビルド済みの dist を静的配信して E2E を流す（事前に npm run build が必要）。
// astro preview は 1 プロジェクトにつき 1 つしか起動できず開発中のプレビューとぶつかるため、自前の静的サーバー（scripts/serve-dist.mjs）を使う。
export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: 'http://127.0.0.1:4330',
    trace: 'retain-on-failure',
  },
  // CI は chromium のみ（npm run e2e）。Safari 相当・Firefox はローカルで npm run e2e:all
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
  ],
  webServer: {
    command: 'node scripts/serve-dist.mjs 4330',
    url: 'http://127.0.0.1:4330',
    reuseExistingServer: !process.env.CI,
  },
});
