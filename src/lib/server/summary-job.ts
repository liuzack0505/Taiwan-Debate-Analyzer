// 政見摘要是伺服器上的背景工作（run 的第五個步驟）：由一次請求啟動，之後不依賴任何瀏覽器連線。
// 一位候選人一位候選人做，每做完一位就存進 data/<uuid>/summary.json，所以取消、失敗或伺服器被停掉，已經做完的都還在。
// 它只讀分析的結果（標記、類別、使用者手動改的類別），完全不改分析。
import './env.ts';
import { withEdits } from '../shared/label-edits.ts';
import { policyInputs } from '../shared/policy.ts';
import type { Label, SummaryCandidate, SummaryFile } from '../shared/types.ts';
import { buildItems, savedBuild, candidateLabels } from './analysis.ts';
import { summarizeCandidate, type SummaryChatFn } from './policy-summary.ts';
import * as runs from './runs.ts';
import { settingNum } from './settings.ts';
import { chat, modelName, SpeakerError } from './speakers.ts';
import { startJob } from './stage-jobs.ts';

// 測試可以換掉真的模型呼叫
export const deps: { chatFn: SummaryChatFn } = { chatFn: chat };

const progressOf = (done: number, total: number) => ({ phase: 'summary', done, total });

// mode: 'restart' 每位候選人都重做（丟掉舊結果）；'continue' 只做還沒有結果（失敗或沒做到）的候選人

export async function startSummary(runId: string, { mode = 'restart' }: { mode?: string } = {}): Promise<runs.FullRun['run']> {
  if (!['restart', 'continue'].includes(mode)) throw new runs.RunError("mode 必須是 'restart' 或 'continue'", 400);
  const got = await runs.getRun(runId);
  const a = got.analysis;
  if (got.run.stages.analysis?.status !== 'done' || !a || a.complete === false || !got.transcript || !got.speakers) throw new runs.RunError('請先完成分析', 409);

  // 和網頁看到的一樣：從存好的檔案重建句子，再依標記、類別和使用者改過的類別選出每位候選人的政見句子
  const built = buildItems({ transcript: got.transcript, speakers: got.speakers, groups: a.groups, ...savedBuild(a) });
  const cands = candidateLabels(got.speakers.candidates || []);
  const perCandidate = policyInputs({
    sentences: built.sents,
    labels: withEdits(a.labels as [string, Label][], a.edits),
    overrides: new Map<string, string>(a.overrides ?? []),
    candidates: cands,
  });
  const labelOf = new Map(cands.map((c) => [c.id, c.label]));

  const keep: SummaryCandidate[] = mode === 'continue' ? ((got.summary as SummaryFile | null)?.candidates ?? []).filter((c) => !c.error && perCandidate.some((p) => p.id === c.id)) : [];
  const total = perCandidate.length;

  // 這一步開始時讀設定（設定頁存的值）：模型和同時做幾位候選人；做到一半改了設定也不換
  const model = modelName(); // 和找候選人、講者模型同一個
  const concurrency = settingNum('SUMMARY_CONCURRENCY');
  const order = perCandidate.map((p) => p.id);
  // 一位候選人的結果（換掉同一位候選人舊的）
  const withEntry = (entry: SummaryCandidate) => (cur: SummaryFile | null): SummaryFile => {
    const others = (cur?.candidates ?? keep).filter((c) => c.id !== entry.id);
    return { model, at: new Date().toISOString(), candidates: [...others, entry].sort((x, y) => order.indexOf(x.id) - order.indexOf(y.id)) };
  };

  return startJob(runId, 'summary', {
    prepare: async (job) => {
      if (mode === 'restart') await job.discard();
      await job.progress(progressOf(keep.length, total));
    },
    work: async (job) => {
      // 接續時先把留下來的結果寫回檔案（restart 時檔案已刪掉）
      if (mode === 'continue' && keep.length && !(await job.save((cur: SummaryFile | null) => cur ?? { model, at: new Date().toISOString(), candidates: keep }))) return;
      const results = new Map(keep.map((c) => [c.id, c]));
      let done = keep.length;
      let reset = false; // 這一步被重設了：其他候選人也不再寫任何東西
      // 候選人同時做（最多 concurrency 位）：每位是獨立的一次請求，完成一位就存一位
      const one = async (p: (typeof perCandidate)[number]) => {
        job.signal.throwIfAborted();
        let entry: SummaryCandidate;
        if (!p.inputs.length) entry = { id: p.id, inputIds: [], directions: [] }; // 沒有政見句子：不送請求
        else {
          try {
            const r = await summarizeCandidate({ label: labelOf.get(p.id) || p.id, inputs: p.inputs, signal: job.signal, chatFn: deps.chatFn, model });
            entry = { id: p.id, inputIds: r.inputIds, ...(r.truncated ? { truncated: true as const } : {}), directions: r.directions };
          } catch (e) {
            job.signal.throwIfAborted();
            if (!(e instanceof SpeakerError)) console.error(e);
            entry = { id: p.id, inputIds: [], directions: [], error: (e as Error).message.slice(0, 300) };
          }
        }
        job.signal.throwIfAborted();
        if (reset || !(await job.save(withEntry(entry)))) return void (reset = true);
        results.set(p.id, entry);
        await job.progress(progressOf(++done, total));
      };
      const queue = perCandidate.filter((p) => !results.has(p.id));
      let cancelledErr: unknown;
      await Promise.all(
        Array.from({ length: Math.min(concurrency, queue.length) }, async () => {
          for (let p = queue.shift(); p && !reset && !cancelledErr; p = queue.shift()) {
            try {
              await one(p);
            } catch (e) {
              cancelledErr ??= e; // 取消：其他位的請求也已經中止，等它們都結束再丟出去
            }
          }
        })
      );
      if (cancelledErr) throw cancelledErr;
      if (reset) return;
      const failed = [...results.values()].filter((c) => c.error);
      if (failed.length) await job.fail(`${failed.length} 位候選人沒有做成：${failed[0].error}`);
      else await job.finish();
    },
  });
}

