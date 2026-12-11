import { fillKinds, validateSections, type Section, type SectionKind } from '#lib/rule/exchanges.ts';
import { sectionTurns } from '#lib/rule/turns.ts';
import type { SavedRun, SpeakersFile } from '#lib/rule/saved-run.ts';
import type { Cue } from '#lib/definition/type/cue.ts';
import type { Candidate, Mark } from '#lib/definition/type/speaker.ts';
import { badBody } from '../http.ts';
import * as runs from '../runs.ts';
import { refreshUnitsStage } from '../units-job.ts';
import {
  MOD,
  OTHER,
  SKIP,
  segmentsFromMarks,
  speakersFromMarks,
  trimmedFlags,
  trimmedSeconds,
  validateMarks,
} from './speaker-marks.ts';

export const MAX_SAVED_CANDIDATES = 12;

export function cleanCandidates(list: unknown): Candidate[] {
  if (!Array.isArray(list) || list.length > MAX_SAVED_CANDIDATES) throw badBody('candidates 格式不對');
  const seen = new Set<string>();
  return list.map((c) => {
    const name = typeof c?.name === 'string' ? c.name.trim().slice(0, 40) : '';
    if (
      typeof c?.id !== 'string' ||
      !/^[\w-]{1,20}$/.test(c.id) ||
      [MOD, OTHER, SKIP].includes(c.id) ||
      seen.has(c.id) ||
      !name
    )
      throw badBody('candidates 格式不對');
    seen.add(c.id);
    const num = Number(c.number);
    return { id: c.id, number: Number.isInteger(num) && num >= 1 && num <= 99 ? num : null, name };
  });
}

export function assignment({
  candidates,
  marks,
  cues,
  saved = {},
  sections,
  kinds,
}: {
  candidates: Candidate[];
  marks: unknown;
  cues: Cue[];
  saved?: Partial<SpeakersFile>;
  sections?: unknown;
  kinds?: Map<number, SectionKind>;
}): SpeakersFile {
  let cleanSections: Section[] | undefined;
  try {
    cleanSections =
      sections !== undefined
        ? validateSections(sections, cues.length)
        : saved.sections && validateSections(saved.sections, cues.length);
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
  const speakers = speakersFromMarks(clean, cues.length);
  if (kinds?.size) cleanSections = fillKinds(kindTurns(cues, speakers, segments), cleanSections, kinds);
  return {
    manual: true,
    tier: saved.tier ?? null,
    candidates,
    moderator: saved.moderator ?? null,
    marks: clean,
    segments,
    speakers,
    trimmedSeconds: trimmedSeconds(segments),
    usedMeta: saved.usedMeta ?? false,
    meta: saved.meta ?? null,
    ...(cleanSections?.length ? { sections: cleanSections } : {}),
    ...(saved.modelCost ? { modelCost: saved.modelCost } : {}),
  };
}

const kindTurns = (cues: Cue[], speakers: string[], segments: ReturnType<typeof segmentsFromMarks>) =>
  sectionTurns(cues, speakers, trimmedFlags(segments, cues.length));

// 講者都沒變（例如只是確認了建議的標記，或只改了段落種類）就只更新檔案，不讓已完成的步驟作廢：
// 分析的結果（單位、類別、交鋒）都不看段落；段落只用在標題和依段落的統計。
const sameSpeakers = (a: Partial<SpeakersFile> | null | undefined, b: SpeakersFile) =>
  JSON.stringify([a?.speakers, a?.segments, (a?.candidates || []).map((c) => [c.id, c.name, c.number])]) ===
  JSON.stringify([b.speakers, b.segments, b.candidates.map((c) => [c.id, c.name, c.number])]);

export async function save(id: string, got: SavedRun, data: SpeakersFile, candidates: Candidate[]) {
  if (got.speakers && got.run.stages.speakers?.status === 'done' && sameSpeakers(got.speakers, data)) {
    await runs.updateStageFile(id, 'speakers', () => data);
    return (await runs.getRun(id)).run;
  }
  await runs.completeStage(id, 'speakers', data, { candidates });
  await refreshUnitsStage(id);
  return (await runs.getRun(id)).run;
}
