// npm start：執行建置好的網站。沒有建置就說明要先執行 npm run build。
// 執行的資料夾裡的 .env 在這裡讀進來（環境變數裡已經有的值優先），請求內容上限預設 8 MB。
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const entry = path.join(root, 'build', 'index.js');
if (!existsSync(entry)) {
  console.error('還沒有建置網站：請先執行 npm run build，再執行 npm start。');
  process.exit(1);
}
const envFile = path.join(process.cwd(), '.env'); // 執行網站的資料夾（npm start 就是專案資料夾），data/ 的預設位置也一樣
if (existsSync(envFile)) process.loadEnvFile(envFile);
process.env.BODY_SIZE_LIMIT ??= '8M';
await import(pathToFileURL(entry).href);
