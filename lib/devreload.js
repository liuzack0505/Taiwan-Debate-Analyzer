// 開發用的自動重新整理（npm run dev）：public/ 裡的檔案一有變動就通知所有開著的頁面重新載入；
// 伺服器本身被 node --watch 重新啟動時，頁面的連線會斷掉再接回來，接回來就重新載入。
// 只在 --dev / DEV_RELOAD=1 時啟用，正式使用完全不會載入這個檔案。
import { readFileSync, watch } from 'node:fs';
import path from 'node:path';

export const CLIENT_SCRIPT = `(() => {
  let seen = false;
  const es = new EventSource('/__livereload');
  es.onopen = () => (seen ? location.reload() : (seen = true)); // 第二次連上 = 伺服器重新啟動過
  es.addEventListener('reload', () => location.reload());
})();
`;
const TAG = '<script src="/__livereload.js"></script>';

export function injectScript(html) {
  return /<\/body>/i.test(html) ? html.replace(/<\/body>/i, `${TAG}</body>`) : html + TAG;
}

export function devReload(app, dir, { debounceMs = 100 } = {}) {
  const clients = new Set();
  let timer;
  const watcher = watch(dir, { recursive: true }, (_event, file) => {
    if (!file || path.basename(String(file)).startsWith('.')) return; // .DS_Store、編輯器暫存檔
    clearTimeout(timer);
    timer = setTimeout(() => {
      for (const res of clients) res.write(`event: reload\ndata: ${path.basename(String(file))}\n\n`);
    }, debounceMs);
  });
  app.get('/__livereload', (req, res) => {
    res.set({ 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive' });
    res.flushHeaders();
    res.write('retry: 500\n\n');
    clients.add(res);
    req.on('close', () => clients.delete(res));
  });
  app.get('/__livereload.js', (_req, res) => res.type('js').send(CLIENT_SCRIPT));
  app.get(['/', '/index.html'], (_req, res) => res.type('html').send(injectScript(readFileSync(path.join(dir, 'index.html'), 'utf8'))));
  return {
    close() {
      watcher.close();
      clearTimeout(timer);
      for (const res of clients) res.end();
    },
  };
}
