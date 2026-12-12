// 開發模式（pnpm run dev）時 Vite 不會把 .env 放進 process.env，所以在載入時讀設定的模組都要先 import 這個檔案。
// 跑測試（Vitest）時不讀：測試不會用到真的金鑰。
import { existsSync } from 'node:fs';
import path from 'node:path';

const g = globalThis as typeof globalThis & { __debateEnvLoaded?: boolean };
if (!g.__debateEnvLoaded && !process.env.VITEST) {
  g.__debateEnvLoaded = true;
  const file = path.join(process.cwd(), '.env');
  if (existsSync(file)) process.loadEnvFile(file);
}
