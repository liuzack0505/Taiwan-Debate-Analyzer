import './env.ts';
import { policyInputs } from '#lib/rule/policy.ts';
import type { Run } from '#lib/definition/type/run.ts';
import type { SummaryCandidate, SummaryFile } from '#lib/definition/type/summary.ts';
import { candidateLabels } from '#lib/rule/candidates.ts';
import { analysedRun, effectiveLabels, unitsAsAnalysed } from '#lib/rule/saved-run.ts';
import { summarizeCandidate } from './policy-summary.ts';
import * as runs from './runs.ts';
import { settingNum } from './settings.ts';
import { mockMode, modelName, ModelCallError, modelsOn } from './model-call.ts';
import { pool } from './pool.ts';
import { JobStopped, startJob } from './stage-jobs.ts';

const progressOf = (done: number, total: number) => ({ phase: 'summary', done, total });

export async function startSummary(runId: string, { mode = 'restart' }: { mode?: string } = {}): Promise<Run> {
  if (!['restart', 'continue'].includes(mode)) throw new runs.RunError("mode 必須是 'restart' 或 'continue'", 400);
  const got = analysedRun(await runs.getRun(runId));
  if (!got) throw new runs.RunError('請先完成分析', 409);
  // 沒有語言模型可以問：不開始（一位一位失敗沒有意義）
  if (!modelsOn())
    throw new runs.RunError(
      mockMode()
        ? '模擬模式（MOCK=1）不送政見摘要的請求'
        : '沒有設定 OPENROUTER_API_KEY：請在設定頁或 .env 設定後再按一次',
      409,
    );

  const eff = effectiveLabels(got.analysis);
  const cands = candidateLabels(got.speakers.candidates);
  const perCandidate = policyInputs({
    sentences: unitsAsAnalysed(got),
    labels: eff.labels,
    overrides: eff.overrides,
    candidates: cands,
  });
  const labelOf = new Map(cands.map((c) => [c.id, c.label]));

  const keep: SummaryCandidate[] =
    mode === 'continue'
      ? (got.summary?.candidates ?? []).filter((c) => !c.error && perCandidate.some((p) => p.id === c.id))
      : [];
  const total = perCandidate.length;
  const keptCost = mode === 'continue' ? (got.summary?.modelCost ?? 0) : 0;

  // 這一步開始時讀設定（設定頁存的值）：模型和同時做幾位候選人；做到一半改了設定也不換
  const model = modelName();
  const concurrency = settingNum('SUMMARY_CONCURRENCY');
  const order = perCandidate.map((p) => p.id);
  const withEntry =
    (entry: SummaryCandidate, cost: number) =>
    (cur: SummaryFile | null): SummaryFile => {
      const others = (cur?.candidates ?? keep).filter((c) => c.id !== entry.id);
      return {
        model,
        at: new Date().toISOString(),
        candidates: [...others, entry].sort((x, y) => order.indexOf(x.id) - order.indexOf(y.id)),
        modelCost: (cur?.modelCost ?? keptCost) + cost,
      };
    };

  return startJob(runId, 'summary', {
    prepare: async (job) => {
      if (mode === 'restart') await job.discard();
      await job.progress(progressOf(keep.length, total));
    },
    work: async (job) => {
      // 接續時先把留下來的結果寫回檔案（restart 時檔案已刪掉）
      if (
        mode === 'continue' &&
        keep.length &&
        !(await job.save(
          (cur: SummaryFile | null) =>
            cur ?? { model, at: new Date().toISOString(), candidates: keep, modelCost: keptCost },
        ))
      )
        return;
      const results = new Map(keep.map((c) => [c.id, c]));
      let done = keep.length;
      const queue = perCandidate.filter((p) => !results.has(p.id));
      await pool(queue, { concurrency, signal: job.signal }, async (p, signal) => {
        let entry: SummaryCandidate;
        let cost = 0;
        if (!p.inputs.length) entry = { id: p.id, inputIds: [], directions: [] };
        else {
          try {
            const r = await summarizeCandidate({ label: labelOf.get(p.id) || p.id, inputs: p.inputs, signal, model });
            cost = r.cost;
            entry = {
              id: p.id,
              inputIds: r.inputIds,
              ...(r.truncated ? { truncated: true as const } : {}),
              directions: r.directions,
            };
          } catch (e) {
            signal.throwIfAborted();
            cost = (e as { cost?: number }).cost ?? 0;
            if (!(e instanceof ModelCallError)) console.error(e);
            entry = { id: p.id, inputIds: [], directions: [], error: (e as Error).message.slice(0, 300) };
          }
        }
        signal.throwIfAborted();
        if (!(await job.save(withEntry(entry, cost)))) throw new JobStopped();
        results.set(p.id, entry);
        await job.progress(progressOf(++done, total));
      });
      const failed = [...results.values()].filter((c) => c.error);
      if (failed.length) await job.fail(`${failed.length} 位候選人沒有做成：${failed[0].error}`);
      else await job.finish();
    },
  });
}
