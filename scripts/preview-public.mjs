// npm run preview:public：用一個很小的靜態伺服器在本機看建好的公開網站（build-public/）。
// 和一般的靜態主機一樣：網址對到檔案、資料夾回 index.html、找不到回 404.html（狀態 404）。
// PORT 換連接埠（預設 4173），PUBLIC_OUT 是建置的資料夾，PUBLIC_BASE 要和建置時用的一樣（網址子路徑）
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

export function createPreview(dir, base = '') {
  const prefix = base.replace(/\/+$/, '');
  return createServer((req, res) => {
    let url = '/';
    try {
      url = decodeURIComponent((req.url || '/').split('?')[0]);
    } catch {}
    if (prefix && (url === prefix || url.startsWith(prefix + '/'))) url = url.slice(prefix.length) || '/';
    let file = path.join(dir, url);
    let status = 200;
    if (file.startsWith(dir) && existsSync(file) && statSync(file).isDirectory()) file = path.join(file, 'index.html');
    if (!file.startsWith(dir) || !existsSync(file) || statSync(file).isDirectory()) {
      file = path.join(dir, '404.html');
      status = 404;
    }
    if (!existsSync(file)) {
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
      return res.end('Not found');
    }
    res.writeHead(status, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream' });
    res.end(readFileSync(file));
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const dir = path.resolve(process.env.PUBLIC_OUT || path.join(root, 'build-public'));
  if (!existsSync(path.join(dir, 'index.html'))) {
    console.error(`找不到建好的公開網站：${dir}。請先執行 npm run build:public`);
    process.exit(1);
  }
  const base = (process.env.PUBLIC_BASE || '').replace(/\/+$/, '');
  const port = Number(process.env.PORT) || 4173;
  createPreview(dir, base).listen(port, '127.0.0.1', () =>
    console.log(`公開網站預覽：http://localhost:${port}${base}/（Ctrl+C 結束）`),
  );
}
