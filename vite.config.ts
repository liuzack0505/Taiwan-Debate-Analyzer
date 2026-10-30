import adapter from '@sveltejs/adapter-node';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [sveltekit({ adapter: adapter() })],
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
