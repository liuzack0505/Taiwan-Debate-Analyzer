import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  globalSetup: './test/global-setup.ts',
  timeout: 60000,
  workers: 2,
  reporter: [['list']],
  use: { channel: 'chrome', headless: true, locale: 'zh-TW', viewport: { width: 1280, height: 900 } },
});
