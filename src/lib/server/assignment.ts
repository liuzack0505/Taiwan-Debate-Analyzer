// 講者標記存檔前的整理：檢查候選人和換人點，算出每個 cue 的講者與段落，以及「講者有沒有變」的判斷。
// 講者相關的路由共用（PUT /api/runs/:id/speakers、/suggest、/rediscover、POST /api/speakers）。
import { validateBreaks, validateSections, type Section } from '../shared/exchanges.ts';
import type { Candidate, Cue, Mark } from '../shared/types.ts';
import { badBody } from './http.ts';
import * as runs from './runs.ts';
import { MOD, OTHER, SKIP, segmentsFromMarks, speakersFromMarks, trimmedSeconds, validateMarks } from './speakers.ts';

export const MAX_SAVED_CANDIDATES = 12;

export function cleanCandidates(list: unknown): Candidate[] {
  if (!Array.isArray(list) || list.length > MAX_SAVED_CANDIDATES) throw badBody('candidates 格式不對');
  const seen = new Set<string>();
  return list.map((c) => {
    const name = typeof c?.name === 'string' ? c.name.trim().slice(0, 40) : '';
    if (typeof c?.id !== 'string' || !/^[\w-]{1,20}$/.test(c.id) || [MOD, OTHER, SKIP].includes(c.id) || seen.has(c.id) || !name) throw badBody('candidates 格式不對');
    seen.add(c.id);
    const num = Number(c.number);
    return { id: c.id, number: Number.isInteger(num) && num >= 1 && num <= 99 ? num : null, name };
  });
}

/** speakers.json（使用者標記的版本） */
export interface SpeakersData {
  manual: true;
  tier: number | null;
  candidates: Candidate[];
  moderator: string | null;
  marks: Mark[];
  segments: ReturnType<typeof segmentsFromMarks>;
  speakers: string[];
  corrections: { from: string; to: string }[];
  trimmedSeconds: number;
  usedMeta: boolean;
  meta: { title: string; description: string } | null;
  /** 使用者確認過的段落（申論、提問、交叉詰問）；沒有就是整份一段申論 */
  sections?: Section[];
  /** 使用者把一輪發言分開的地方（cue 編號），段落清單用；沒分類也留著，不影響分析 */
  breaks?: number[];
}

// 算出要存的講者結果。saved：這筆原本存的（保留舊的 corrections、meta 等）。sections、breaks：使用者這次送來的段落和分開點（沒送就保留原本存的）
export function assignment({ candidates, marks, cues, saved = {}, sections, breaks }: { candidates: Candidate[]; marks: unknown; cues: Cue[]; saved?: Partial<SpeakersData> & Record<string, unknown>; sections?: unknown; breaks?: unknown }): SpeakersData {
  let cleanBreaks: number[] | undefined;
  try {
    cleanBreaks = breaks !== undefined ? validateBreaks(breaks, cues.length) : saved.breaks && validateBreaks(saved.breaks, cues.length);
  } catch (e) {
    if (breaks !== undefined) throw badBody((e as Error).message);
    cleanBreaks = undefined; // 和新的逐字稿對不上：丟掉
  }
  let cleanSections: Section[] | undefined;
  try {
    cleanSections = sections !== undefined ? validateSections(sections, cues.length) : saved.sections && validateSections(saved.sections, cues.length);
  } catch (e) {
    if (sections !== undefined) throw badBody((e as Error).message);
    cleanSections = undefined; // 存著的段落和新的逐字稿對不上：丟掉
  }
  let clean: Mark[];
  try {
    clean = validateMarks(marks, { n: cues.length, speakerIds: candidates.map((c) => c.id) });
  } catch (e) {
    throw badBody((e as Error).message);
  }
  const segments = segmentsFromMarks(clean, candidates, cues);
  return {
    manual: true,
    tier: saved.tier ?? null,
    candidates,
    moderator: saved.moderator ?? null,
    marks: clean,
    segments,
    speakers: speakersFromMarks(clean, cues.length),
    corrections: saved.corrections ?? [],
    trimmedSeconds: trimmedSeconds(segments),
    usedMeta: saved.usedMeta ?? false,
    meta: saved.meta ?? null,
    ...(cleanSections?.length ? { sections: cleanSections } : {}),
    ...(cleanBreaks?.length ? { breaks: cleanBreaks } : {}),
  };
}

// 講者與段落都沒變（例如只是確認了建議的標記，或只改了分開點）就只更新檔案，不讓已完成的分析作廢
const sameAssignment = (a: Partial<SpeakersData> | null | undefined, b: SpeakersData) =>
  JSON.stringify([a?.speakers, a?.segments, (a?.candidates || []).map((c) => [c.id, c.name, c.number]), a?.sections ?? null]) ===
  JSON.stringify([b.speakers, b.segments, b.candidates.map((c) => [c.id, c.name, c.number]), b.sections ?? null]);

export async function save(id: string, got: runs.FullRun, data: SpeakersData, candidates: Candidate[]) {
  if (got.run.stages.summary?.status === 'running') throw new runs.RunError('政見摘要進行中，請先取消摘要再改講者', 409);
  if (got.speakers && got.run.stages.speakers?.status === 'done' && sameAssignment(got.speakers, data)) {
    await runs.updateStageFile(id, 'speakers', () => data);
    return (await runs.getRun(id)).run;
  }
  return runs.completeStage(id, 'speakers', data, { candidates });
}
