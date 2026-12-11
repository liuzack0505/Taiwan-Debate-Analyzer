import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.resolve(process.env.PUBLIC_OUT || path.join(root, 'build-public'));
process.env.PUBLIC_OUT = out;
const examples = path.resolve(process.env.EXAMPLES_DIR || path.join(process.cwd(), 'examples'));
process.env.EXAMPLES_DIR = examples;

rmSync(out, { recursive: true, force: true });
const r = spawnSync(
  process.execPath,
  [
    path.join(root, 'node_modules/vite/bin/vite.js'),
    'build',
    '--config',
    'vite.public.config.ts',
    '--logLevel',
    'warn',
  ],
  { cwd: root, stdio: 'inherit', env: process.env },
);
if (r.status !== 0) process.exit(r.status ?? 1);

mkdirSync(path.join(out, 'examples'), { recursive: true });
if (existsSync(path.join(examples, 'index.json'))) cpSync(examples, path.join(out, 'examples'), { recursive: true });
else writeFileSync(path.join(out, 'examples', 'index.json'), '[]\n');
console.log(`公開網站建置好了：${out}（資料來自 ${examples}）`);
