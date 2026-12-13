import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const entry = path.join(root, 'build', 'index.js');
if (!existsSync(entry)) {
  console.error('還沒有建置網站：請先執行 pnpm run build，再執行 pnpm start。');
  process.exit(1);
}
const envFile = path.join(process.cwd(), '.env'); // 執行網站的資料夾（pnpm start 就是專案資料夾），data/ 的預設位置也一樣
if (existsSync(envFile)) process.loadEnvFile(envFile);
process.env.BODY_SIZE_LIMIT ??= '8M';
await import(pathToFileURL(entry).href);
