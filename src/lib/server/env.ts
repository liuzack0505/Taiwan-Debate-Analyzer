// 讀取 .env：開發模式（npm run dev）時 Vite 不會把 .env 放進 process.env，伺服器的模組又在載入時就讀設定，
// 所以每個在載入時讀設定的模組都要先 import 這個檔案。環境變數裡已經有的值優先（npm start 也已經讀過一次，不會重複覆蓋）。
// 跑測試（Vitest）時不讀，測試自己設定需要的值，不會用到真的金鑰。
import { existsSync } from 'node:fs';
import path from 'node:path';

const g = globalThis as typeof globalThis & { __debateEnvLoaded?: boolean };
if (!g.__debateEnvLoaded && !process.env.VITEST) {
  g.__debateEnvLoaded = true;
  const file = path.join(process.cwd(), '.env');
  if (existsSync(file)) process.loadEnvFile(file);
}
