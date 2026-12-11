// 公開網站的建置：靜態檔案（adapter-static），路由在 src/public/routes（本機網站的 API 和伺服器程式碼都不會進來）。
// npm run build:public 會用這支設定建置到 build-public/，再把 examples/ 複製進去（scripts/build-public.mjs）。
// PUBLIC_BASE：放在網址子路徑底下時用（例如 /repo-name）；PUBLIC_OUT：輸出的資料夾（預設 build-public）
import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vite';

const examples = path.resolve(process.env.EXAMPLES_DIR || 'examples');
// 每一筆發佈的分析在建置時各預先產生一頁
const ids: string[] = (() => {
  try {
    return (JSON.parse(readFileSync(path.join(examples, 'index.json'), 'utf8')) as { id: string }[]).map((e) => e.id);
  } catch {
    return [];
  }
})();

const base = process.env.PUBLIC_BASE ?? '';
const out = process.env.PUBLIC_OUT || 'build-public';

export default defineConfig({
  // SITE_URL：網站的完整網址（例如 https://example.pages.dev），給分享預覽圖（og:image）用，要完整網址才有效
  define: {
    __PUBLIC_BASE__: JSON.stringify(base),
    __SITE_URL__: JSON.stringify((process.env.SITE_URL ?? '').replace(/\/$/, '')),
  },
  plugins: [
    sveltekit({
      // 404.html：沒有預先產生的網址由瀏覽器自己讀資料並畫出來（建置之後才發佈的分析、或是找不到）
      adapter: adapter({ pages: out, assets: out, fallback: '404.html', strict: true }),
      // 本機網站的 hooks（伺服器、讀 .env）和 static/ 都不要進來：公開網站沒有伺服器程式碼，也不帶本機的範例資料
      files: {
        routes: 'src/public/routes',
        assets: 'src/public/static',
        hooks: { server: 'src/public/hooks.server', client: 'src/public/hooks.client', universal: 'src/public/hooks' },
      },
      outDir: '.svelte-kit-public',
      paths: { base: base as '' | `/${string}` },
      // 沒有任何發佈的分析（或沒有 examples/）時 /a/[id] 一頁都不會產生，這不是錯誤：網站只顯示空的清單
      prerender: {
        entries: ['/', ...ids.flatMap((id) => [`/a/${id}/` as const, `/a/${id}/explore/` as const])],
        handleUnseenRoutes: 'ignore',
      },
    }),
  ],
});
