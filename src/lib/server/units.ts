// 切分單位是 run 的第三個步驟（transcript → speakers → units → analysis → summary）：使用者按了才做的背景工作。
// 每一輪發言（同一位講者連續、沒略過的 cue）問一次切單位的模型，每切好一輪就存進 data/<uuid>/units.json，所以取消、失敗都不會丟掉做完的。
// 一輪用「講者、第一個 cue、最後一個 cue」認；講者改了之後，沒改到的輪次照樣用原本的單位，改到的要再切。
import './env.ts';
import type { Cue, Run, SpeakerId } from '../shared/types.ts';
import { candidateLabels, speakerName } from '../shared/candidates.ts';
import { speakerCues, type SpeakersFile, type TranscriptFile } from '../shared/saved-run.ts';
import { mapPool } from './jev.ts';
import * as runs from './runs.ts';
import { runningJob, startJob } from './stage-jobs.ts';
import { groupsFrom, splitTurns, turnKey as keyOf, unitsOf, type SplitTurn, type UnitsFile, type UnitTurn } from '../shared/units.ts';
import { canSplit, splitConcurrency, splitModel, splitTurn } from './unit-split.ts';
import { settingNum } from './settings.ts';
import { MIN_UNIT_CHARS } from '../shared/segment.ts';

export { groupsFrom, unitsOf, type UnitsFile, type UnitTurn };

/** 目前講者分段下要切的輪次（和分析用的一樣：同一位講者連續、有文字、沒略過的 cue） */
export function currentTurns(source: { transcript: Pick<TranscriptFile, 'cues'>; speakers: Pick<SpeakersFile, 'candidates' | 'speakers' | 'segments'> }, minChars?: number): { turns: SplitTurn[]; cues: Cue[]; name: (id: SpeakerId) => string } {
  const { cues, who } = speakerCues(source.transcript, source.speakers);
  return { turns: splitTurns(cues, who, minChars), cues, name: speakerName(candidateLabels(source.speakers.candidates || [])) };
}

/** 有幾輪「需要使用者選講者」的換人點（說話者辨識建議、規則找不到是誰的） */
export const unknownMarks = (speakers: { marks?: { unknown?: boolean }[] } | null | undefined) => (speakers?.marks ?? []).filter((m) => m.unknown).length;

// 講者改了之後：切分單位這一步，只有每一輪都還有單位時才算做完。留著的 units.json 不動
export async function refreshUnitsStage(runId: string): Promise<void> {
  const got = await runs.getRun(runId);
  if (got.run.stages.speakers?.status !== 'done' || !got.transcript || !got.speakers || runningJob(runId) === 'units') return;
  const { turns } = currentTurns({ transcript: got.transcript, speakers: got.speakers }, got.units?.minUnitChars);
  const complete = turns.length > 0 && groupsFrom(got.units, turns) !== null;
  const status = got.run.stages.units?.status;
  if (complete && status !== 'done') await runs.setStage(runId, 'units', { status: 'done' });
}

const progressOf = (done: number, total: number) => ({ phase: 'split', done, total });

/** changed：只切還沒有單位的輪次（包括第 2 步改到的輪次）；all：丟掉存好的單位，每一輪都重切 */
export type UnitsMode = 'changed' | 'all';
export const UNIT_MODES: UnitsMode[] = ['changed', 'all'];

export async function startUnits(runId: string, { mode = 'changed' }: { mode?: UnitsMode } = {}): Promise<Run> {
  if (!UNIT_MODES.includes(mode)) throw new runs.RunError("mode 必須是 'changed' 或 'all'", 400);
  const got = await runs.getRun(runId);
  const st = got.run.stages;
  if (st.transcript?.status !== 'done' || st.speakers?.status !== 'done' || !got.transcript || !got.speakers) throw new runs.RunError('請先完成抓字幕和切分講者', 409);
  const unknown = unknownMarks(got.speakers);
  if (unknown) throw new runs.RunError(`還有 ${unknown} 個換人點不知道是誰，請先在「講者與段落」選講者`, 409);
  const source = { transcript: got.transcript, speakers: got.speakers };
  // 短句併入鄰句的字數：接著切（changed）時用已經切好的單位當時的值，單位才會一致；全部重切或第一次切時用現在的設定
  const keepOld = mode !== 'all' && Boolean(got.units?.turns?.length);
  const minChars = keepOld ? (got.units!.minUnitChars ?? MIN_UNIT_CHARS) : settingNum('MIN_UNIT_CHARS');
  const { turns, cues, name } = currentTurns(source, minChars);
  if (!turns.length) throw new runs.RunError('沒有發言可以切分', 409);
  const have = mode === 'all' ? turns.map(() => null) : unitsOf(got.units, turns);
  const todo = turns.filter((_, k) => !have[k]);
  // 每一輪都已經有單位：不送任何請求（有別的步驟在跑時 setStage 會 409）
  if (!todo.length) {
    if (st.units?.status !== 'done') await runs.setStage(runId, 'units', { status: 'done' });
    return (await runs.getRun(runId)).run;
  }

  // 這一步開始時讀設定：模型、同時切幾輪；做到一半改了設定也不換
  const model = canSplit() ? splitModel() : null;
  const concurrency = splitConcurrency();
  // 只留對得上目前輪次的單位，新切好的一輪一輪加進去
  const kept: UnitTurn[] = turns.flatMap((t, k) => (have[k] ? [have[k]!] : []));
  // 花費：只切改到的輪次時接著加，全部重切從 0 算
  const keptCost = mode === 'all' ? 0 : (got.units?.modelCost ?? 0);
  const order = new Map(turns.map((t, k) => [keyOf(t), k]));
  const withTurn = (entry: UnitTurn, cost: number) => (cur: UnitsFile | null) => {
    const list = [...(cur?.turns ?? kept).filter((u) => keyOf(u) !== keyOf(entry)), entry];
    return { model: model ?? cur?.model ?? null, minUnitChars: minChars, turns: list.filter((u) => order.has(keyOf(u))).sort((a, b) => order.get(keyOf(a))! - order.get(keyOf(b))!), modelCost: (cur?.modelCost ?? keptCost) + cost } satisfies UnitsFile;
  };

  return startJob(runId, 'units', {
    work: async (job) => {
      if (!(await job.save(() => ({ model, minUnitChars: minChars, turns: kept, modelCost: keptCost }) satisfies UnitsFile))) return;
      let done = turns.length - todo.length;
      await job.progress(progressOf(done, turns.length));
      let reset = false; // 這一步被重設了：其他輪也不再寫任何東西
      await mapPool(
        todo,
        concurrency,
        async (t) => {
          if (reset) return;
          // 模擬模式或沒有金鑰：一句一個單位
          const r = canSplit() ? await splitTurn(t, cues, name(t.speaker), { signal: job.signal, model: model ?? undefined }) : { starts: t.sentenceStarts, fallback: t.cues.length > 1, cost: 0 };
          job.signal.throwIfAborted();
          if (!(await job.save(withTurn({ speaker: t.speaker, from: t.cues[0], to: t.cues.at(-1)!, starts: r.starts, fallback: r.fallback }, r.cost)))) return void (reset = true);
          await job.progress(progressOf(++done, turns.length));
        },
        job.signal
      );
      job.signal.throwIfAborted();
      if (!reset) await job.finish();
    },
  });
}

