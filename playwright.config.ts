import { defineConfig } from '@playwright/test';

// 網頁測試：每個檔案自己啟動建置好的網站（假的 OpenRouter、假的音訊），用本機安裝的 Chrome。先建置一次
export default defineConfig({
  testDir: 'e2e',
  globalSetup: './test/global-setup.ts',
  timeout: 60000,
  workers: 2,
  reporter: [['list']],
  use: { channel: 'chrome', headless: true, locale: 'zh-TW', viewport: { width: 1280, height: 900 } },
});
