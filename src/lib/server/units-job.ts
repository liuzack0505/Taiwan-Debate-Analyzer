import './env.ts';
import type { Cue } from '#lib/definition/type/cue.ts';
import type { Run } from '#lib/definition/type/run.ts';
import type { SpeakerId } from '#lib/definition/type/speaker.ts';
import { candidateLabels, speakerName } from '#lib/rule/candidates.ts';
import { speakerCues, type SpeakersFile, type TranscriptFile } from '#lib/rule/saved-run.ts';
import { pool } from './pool.ts';
import * as runs from './runs.ts';
import { JobStopped, runningJob, startJob } from './stage-jobs.ts';
import { turnKey as keyOf, unitPlan, unitsOf, type UnitPlan, type UnitsFile, type UnitTurn } from '#lib/rule/units.ts';
import { canSplit, splitConcurrency, splitModel, splitTurn } from './unit-split.ts';
import { settingNum } from './settings.ts';

export { unitsOf, type UnitsFile, type UnitTurn };

export function currentPlan(
  source: {
    transcript: Pick<TranscriptFile, 'cues'>;
    speakers: Pick<SpeakersFile, 'candidates' | 'speakers' | 'segments'>;
  },
  file: UnitsFile | null | undefined,
): UnitPlan & { cues: Cue[]; name: (id: SpeakerId) => string } {
  const sc = speakerCues(source.transcript, source.speakers);
  return {
    ...unitPlan(sc, file, settingNum('MIN_UNIT_CHARS')),
    cues: sc.cues,
    name: speakerName(candidateLabels(source.speakers.candidates || [])),
  };
}

export const unknownMarks = (speakers: { marks?: { unknown?: boolean }[] } | null | undefined) =>
  (speakers?.marks ?? []).filter((m) => m.unknown).length;

export async function refreshUnitsStage(runId: string): Promise<void> {
  const got = await runs.getRun(runId);
  if (got.run.stages.speakers?.status !== 'done' || !got.transcript || !got.speakers || runningJob(runId) === 'units')
    return;
  const { complete } = currentPlan({ transcript: got.transcript, speakers: got.speakers }, got.units);
  const status = got.run.stages.units?.status;
  if (complete && status !== 'done') await runs.setStage(runId, 'units', { status: 'done' });
}

const progressOf = (done: number, total: number) => ({ phase: 'split', done, total });

export type UnitsMode = 'changed' | 'all';
export const UNIT_MODES: UnitsMode[] = ['changed', 'all'];

export async function startUnits(runId: string, { mode = 'changed' }: { mode?: UnitsMode } = {}): Promise<Run> {
  if (!UNIT_MODES.includes(mode)) throw new runs.RunError("mode 必須是 'changed' 或 'all'", 400);
  const got = await runs.getRun(runId);
  const st = got.run.stages;
  if (st.transcript?.status !== 'done' || st.speakers?.status !== 'done' || !got.transcript || !got.speakers)
    throw new runs.RunError('請先完成抓字幕和切分講者', 409);
  const unknown = unknownMarks(got.speakers);
  if (unknown) throw new runs.RunError(`還有 ${unknown} 個換人點不知道是誰，請先在「講者與段落」選講者`, 409);
  const source = { transcript: got.transcript, speakers: got.speakers };
  // 接著切（changed）時字數用已經切好的單位當時的值，單位才會一致；全部重切時用現在的設定
  const { turns, cues, name, have, minChars } = currentPlan(source, mode === 'all' ? null : got.units);
  if (!turns.length) throw new runs.RunError('沒有發言可以切分', 409);
  const todo = turns.filter((_, k) => !have[k]);
  if (!todo.length) {
    if (st.units?.status !== 'done') await runs.setStage(runId, 'units', { status: 'done' });
    return (await runs.getRun(runId)).run;
  }

  // 這一步開始時讀設定：模型、同時切幾輪；做到一半改了設定也不換
  const model = canSplit() ? splitModel() : null;
  const concurrency = splitConcurrency();
  const kept: UnitTurn[] = turns.flatMap((t, k) => (have[k] ? [have[k]!] : []));
  const keptCost = mode === 'all' ? 0 : (got.units?.modelCost ?? 0);
  const order = new Map(turns.map((t, k) => [keyOf(t), k]));
  const withTurn = (entry: UnitTurn, cost: number) => (cur: UnitsFile | null) => {
    const list = [...(cur?.turns ?? kept).filter((u) => keyOf(u) !== keyOf(entry)), entry];
    return {
      model: model ?? cur?.model ?? null,
      minUnitChars: minChars,
      turns: list.filter((u) => order.has(keyOf(u))).sort((a, b) => order.get(keyOf(a))! - order.get(keyOf(b))!),
      modelCost: (cur?.modelCost ?? keptCost) + cost,
    } satisfies UnitsFile;
  };

  return startJob(runId, 'units', {
    work: async (job) => {
      if (
        !(await job.save(
          () => ({ model, minUnitChars: minChars, turns: kept, modelCost: keptCost }) satisfies UnitsFile,
        ))
      )
        return;
      let done = turns.length - todo.length;
      await job.progress(progressOf(done, turns.length));
      // 這一步被重設了（job.save 回傳 false）：JobStopped 讓其他輪也停下來，什麼都不再寫
      await pool(todo, { concurrency, signal: job.signal }, async (t, signal) => {
        const r = canSplit()
          ? await splitTurn(t, cues, name(t.speaker), { signal, model: model ?? undefined })
          : { starts: t.sentenceStarts, fallback: t.cues.length > 1, cost: 0 };
        signal.throwIfAborted();
        if (
          !(await job.save(
            withTurn(
              { speaker: t.speaker, from: t.cues[0], to: t.cues.at(-1)!, starts: r.starts, fallback: r.fallback },
              r.cost,
            ),
          ))
        )
          throw new JobStopped();
        await job.progress(progressOf(++done, turns.length));
      });
      await job.finish();
    },
  });
}
