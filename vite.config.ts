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
      // 伺服器、規則與 API 的測試（Node）：test/server、test/rule 和 test/ 根目錄
      {
        extends: true,
        test: {
          name: 'node',
          include: ['test/**/*.test.ts'],
          exclude: ['test/web/**', 'test/public/**'],
          environment: 'node',
        },
      },
      // 網頁的程式（test/web、test/public）：在 jsdom 裡跑，用瀏覽器版的 Svelte
      {
        extends: true,
        resolve: { conditions: ['browser'] },
        test: { name: 'jsdom', include: ['test/web/**/*.test.ts', 'test/public/**/*.test.ts'], environment: 'jsdom' },
      },
    ],
  },
});
