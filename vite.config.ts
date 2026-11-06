import adapter from '@sveltejs/adapter-node';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [sveltekit({ adapter: adapter() })],
  // 不讓 Vite 管 .env：網站自己讀（src/lib/server/env.ts）。Vite 看到 .env 改了會重啟開發伺服器、整頁重新載入，
  // 設定頁存檔就會寫 .env，正在跑的步驟也會被中斷
  envDir: false,
  test: {
    globalSetup: ['test/global-setup.ts'],
    testTimeout: 30000,
    projects: [
      // 伺服器、共用模組與 API 的測試（Node）
      { extends: true, test: { name: 'server', include: ['test/**/*.test.ts'], exclude: ['test/components/**'], environment: 'node' } },
      // 元件測試：在 jsdom 裡掛上 Svelte 元件（用瀏覽器版的 Svelte）
      { extends: true, resolve: { conditions: ['browser'] }, test: { name: 'components', include: ['test/components/**/*.test.ts'], environment: 'jsdom' } },
    ],
  },
});
