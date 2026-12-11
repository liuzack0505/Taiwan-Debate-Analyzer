// 存檔的形狀和從存檔算的東西（rule/saved-run.ts）：略過的 cue、分析的單位（和分析分類時一模一樣）、有效類別、
// 「分析做完了」的判斷、範例資料的講者檔，和伺服器的模組沒有互相載入（環）
import assert from 'node:assert/strict';
import fs, { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'vitest';
import { splitUnits } from '../helpers/units.ts';
import { analysisFile, full, savedRunOf, speakersFile } from '../helpers/saved-run.ts';

process.env.MOCK = '1';
process.env.DATA_DIR = path.join(mkdtempSync(path.join(tmpdir(), 'debate-saved-run-')), 'data');

const { analysedRun, effectiveLabels, speakerCues, unitsAsAnalysed } = await import('#lib/rule/saved-run.ts');
const { marksFromSpeakers } = await import('#lib/rule/segment.ts');
const runs = await import('#lib/server/runs.ts');
const { buildItems, startAnalysis } = await import('#lib/server/analysis/analysis-job.ts');
const { assignment } = await import('#lib/server/speakers/assignment-save.ts');
type Cue = import('#lib/definition/type/cue.ts').Cue;
type Candidate = import('#lib/definition/type/speaker.ts').Candidate;
type Label = import('#lib/definition/type/unit.ts').Label;

const sample = JSON.parse(readFileSync(new URL('../../static/sample.json', import.meta.url), 'utf8')) as {
  cues: Cue[];
  candidates: { name: string; number?: number | null }[];
};
const truth: string[] = JSON.parse(readFileSync(new URL('../../scripts/sample-truth.json', import.meta.url), 'utf8'));
const candidates = sample.candidates.map(
  (c, i): Candidate => ({ id: `c${i + 1}`, number: c.number ?? null, name: c.name }),
);
const transcript = { cues: sample.cues };

const label = (id: string, fn: string): Label => ({
  id,
  function: fn,
  functionConfidence: 0.9,
  functionProbs: {},
  topic: 'policy',
  topicConfidence: 0.9,
  target: 'none',
  targetConfidence: 0.9,
  defenseType: 'not_defense',
  defenseConfidence: 0.9,
});

test('speakerCues marks the skipped cues and gives them the speaker trimmed', () => {
  const cues = [0, 1, 2, 3].map((i) => ({ start: i, end: i + 1, text: `第${i}句。` }));
  const seg = {
    state: 0,
    speaker: 'mod',
    from: 1,
    to: 2,
    time: { start: 1, end: 3 },
    trimmed: true,
    reason: 'pre-show',
    note: null,
  };
  const { cues: out, who } = speakerCues({ cues }, { speakers: ['mod', 'mod', 'c1', 'c1'], segments: [seg] });
  assert.deepEqual(
    out.map((c) => Boolean(c.trimmed)),
    [false, true, true, false],
  );
  assert.deepEqual(who, ['mod', 'trimmed', 'trimmed', 'c1']);
});

test('effectiveLabels applies an edit to the label and an override to the category', () => {
  const eff = effectiveLabels(
    analysisFile({
      labels: [
        ['s0', label('s0', 'attack')],
        ['s1', label('s1', 'acclaim')],
      ],
      overrides: [['s1', 'defense']],
      edits: { s0: { topic: 'character' } },
    }),
  );
  assert.deepEqual(
    [eff.labels.get('s0')!.topic, eff.fn('s0'), eff.fn('s1'), eff.fn('s9')],
    ['character', 'attack', 'defense', undefined],
  );
});

test('analysedRun: a finished, complete analysis with its transcript and speakers, otherwise null', () => {
  const ok = savedRunOf({ transcript, speakers: speakersFile(), analysis: analysisFile() }, { analysis: 'done' });
  assert.equal(analysedRun(ok), ok);
  assert.equal(analysedRun({ ...ok, transcript: null }), null);
  assert.equal(analysedRun({ ...ok, analysis: analysisFile({ complete: false }) }), null);
  assert.equal(
    analysedRun(
      savedRunOf({ transcript, speakers: speakersFile(), analysis: analysisFile() }, { analysis: 'running' }),
    ),
    null,
  );
});

test('the units of a saved analysis are exactly the units the analysis job classified', async () => {
  const speakers = speakersFile({ candidates, speakers: truth });
  const { id } = await runs.createRun({ source: { kind: 'sample' } });
  await runs.completeStage(id, 'transcript', transcript);
  await runs.completeStage(id, 'speakers', speakers, { candidates });
  await splitUnits(id);
  await startAnalysis(id);
  let g = full(await runs.getRun(id));
  for (let i = 0; i < 200 && g.run.stages.analysis.status !== 'done'; i++) {
    await new Promise((r) => setTimeout(r, 25));
    g = full(await runs.getRun(id));
  }
  const classified = buildItems({
    transcript,
    speakers,
    groups: g.analysis.groups,
    minChars: g.analysis.settings.minUnitChars,
  });
  const units = unitsAsAnalysed(g);
  assert.deepEqual(
    units.map((u) => [u.id, u.speaker, u.text]),
    classified.sents.map((u) => [u.id, u.speaker, u.text]),
  );
  assert.equal(classified.fingerprint, g.analysis.fingerprint);
  const ids = new Set(units.map((u) => u.id));
  assert.ok(g.analysis.labels.length > 0 && g.analysis.labels.every(([k]) => ids.has(k)), 'every label is a unit');
});

test('the sample speakers file has marks and gives the same units and fingerprint as the old shape without marks', () => {
  const { manual: _manual, ...made } = assignment({ candidates, marks: marksFromSpeakers(truth), cues: sample.cues });
  const now = { ...made, model: 'sample' };
  assert.ok(now.marks.length > 0);
  assert.deepEqual(now.speakers, truth);
  const before = { candidates, speakers: truth, segments: [] };
  const groups = buildItems({ transcript, speakers: before }).sents.map((s) => s.cue);
  assert.equal(
    buildItems({ transcript, speakers: now, groups }).fingerprint,
    buildItems({ transcript, speakers: before, groups }).fingerprint,
  );
});

test('no module in src/lib loads itself back through its imports', () => {
  const root = path.resolve('src/lib');
  const files: string[] = [];
  const walk = (d: string) => {
    for (const f of fs.readdirSync(d)) {
      const p = path.join(d, f);
      if (fs.statSync(p).isDirectory()) walk(p);
      else if (p.endsWith('.ts')) files.push(p);
    }
  };
  walk(root);
  // 只看執行時的載入（import type 不算）
  const deps = new Map(
    files.map((f) => {
      const src = fs.readFileSync(f, 'utf8');
      const out = [...src.matchAll(/^(?:import|export)\s+(type\s+)?[^'"]*?from\s+['"](\.[^'"]+)['"]/gm)]
        .filter((m) => !m[1])
        .map((m) => path.resolve(path.dirname(f), m[2]));
      for (const m of src.matchAll(/^import\s+['"](\.[^'"]+)['"]/gm)) out.push(path.resolve(path.dirname(f), m[1]));
      return [f, out.filter((d) => fs.existsSync(d))];
    }),
  );
  const cycles: string[] = [];
  const done = new Set<string>();
  const visit = (f: string, stack: string[]) => {
    const at = stack.indexOf(f);
    if (at >= 0) return void cycles.push([...stack.slice(at), f].map((p) => path.relative(root, p)).join(' → '));
    if (done.has(f)) return;
    stack.push(f);
    for (const d of deps.get(f) ?? []) visit(d, stack);
    stack.pop();
    done.add(f);
  };
  for (const f of files) visit(f, []);
  assert.deepEqual(cycles, []);
});
