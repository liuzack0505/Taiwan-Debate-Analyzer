// 另一個行程裡不斷讀同一個檔案（test/runs-write.test.js 用；放在 scripts/ 是因為 node --test 會把 test/ 底下所有檔案當測試執行）：argv = [檔案, 每次讀完休息幾毫秒]；收到 'stop' 回報讀了幾次、幾次不是完整 JSON
import { readFile } from 'node:fs/promises';

const [file, pause] = process.argv.slice(2);
let reads = 0;
let bad = 0;
let stop = false;
process.on('message', (m) => {
  if (m !== 'stop') return;
  stop = true;
});
while (!stop) {
  try {
    JSON.parse(await readFile(file, 'utf8'));
    reads++;
  } catch (e) {
    if (e.code !== 'ENOENT') bad++;
  }
  await new Promise((r) => setTimeout(r, Number(pause) || 0));
}
process.send({ reads, bad }, () => process.exit(0));
