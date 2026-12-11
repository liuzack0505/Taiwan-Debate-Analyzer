// 測試前先建置一次網站：啟動伺服器的測試都用建置好的版本（build/），和 npm start 一樣。
// 設 SKIP_BUILD=1 可以略過（例如剛建置過）。
import { execFileSync } from 'node:child_process';
import path from 'node:path';

export default function setup() {
  if (process.env.SKIP_BUILD === '1') return;
  const root = path.resolve(import.meta.dirname, '..');
  execFileSync(process.execPath, [path.join(root, 'node_modules/vite/bin/vite.js'), 'build', '--logLevel', 'error'], {
    cwd: root,
    stdio: 'inherit',
  });
}
