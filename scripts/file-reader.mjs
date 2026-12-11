// 放在 scripts/ 是因為 test/ 底下的檔案會被當成測試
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
