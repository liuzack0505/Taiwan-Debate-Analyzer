import { assignment, cleanCandidates, save } from './assignment-save.ts';
import { badBody } from '../http.ts';
import { mockMode, ModelCallError, modelsOn } from '../model-call.ts';
import * as runs from '../runs.ts';
import { identifyCandidates, mergeCandidates, mergeSuggestedMarks, type Found } from './speaker-marks.ts';
import { runInRequest, trackRequest } from '../stage-jobs.ts';
import { suggestTurns } from './turn-names.ts';
import { refreshUnitsStage } from '../units-job.ts';
import { getVideoMeta, type VideoMeta } from '../youtube/videometa.ts';
import { parseVideoId } from '#lib/rule/youtube.ts';
import { marksFromSpeakers } from '#lib/rule/segment.ts';
import type { SavedRun, SpeakersFile } from '#lib/rule/saved-run.ts';
import type { Cue, VoiceSegment } from '#lib/definition/type/cue.ts';
import type { Run } from '#lib/definition/type/run.ts';
import type { Candidate } from '#lib/definition/type/speaker.ts';

const MAX_SPEAKER_CUES = 6000;

const noModels = (why: string) =>
  mockMode() ? `模擬模式（MOCK=1）不送語言模型的請求，所以${why}` : `沒有設定 OPENROUTER_API_KEY，所以${why}`;
const NO_AUTO_FIND = '沒有自動找候選人；請自己加入候選人';

const savedMeta = (meta: Pick<VideoMeta, 'title' | 'description'>) => ({
  title: meta.title,
  description: String(meta.description || '').slice(0, 10000),
});

async function findCandidates(
  meta: Pick<VideoMeta, 'title' | 'description'> | null,
  cues: Pick<Cue, 'start' | 'text'>[],
  signal?: AbortSignal,
): Promise<{ found: Found & { tier: number | null }; cost: number; warning: string | null }> {
  const none = { found: { candidates: [], moderator: null, tier: null }, cost: 0 };
  if (!modelsOn()) return { ...none, warning: noModels(NO_AUTO_FIND) };
  try {
    const r = await identifyCandidates({ meta, cues, signal });
    return { found: r, cost: r.cost, warning: null };
  } catch (e) {
    if (!(e instanceof ModelCallError)) throw e;
    return { ...none, warning: e.message };
  }
}

function savedSpeakers(got: SavedRun, verb: string): { cues: Cue[]; saved: SpeakersFile } {
  const cues = got.transcript?.cues;
  const saved = got.speakers;
  if (!cues?.length || !saved) throw new runs.RunError('請先完成抓字幕和找候選人', 409);
  if (got.run.source.kind === 'sample') throw new runs.RunError(`範例資料自帶候選人和講者，不能${verb}`, 403);
  runs.refuseWhileRunning(got.run);
  return { cues, saved };
}

async function cancellable<T>(runId: string, work: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const { signal, end } = trackRequest(runId);
  try {
    const out = await work(signal);
    signal.throwIfAborted();
    return out;
  } catch (e) {
    if (signal.aborted) throw new runs.RunError('已取消', 409);
    throw e;
  } finally {
    end();
  }
}

export async function candidatesForUrl(url: unknown): Promise<{
  videoId: string;
  title: string | null;
  candidates: Candidate[];
  moderator: string | null;
  warning: string | null;
}> {
  const videoId = parseVideoId(url);
  if (!videoId) throw badBody('看不出這是 YouTube 影片網址');
  const meta = await getVideoMeta(videoId);
  if (!meta)
    return {
      videoId,
      title: null,
      candidates: [],
      moderator: null,
      warning: '讀不到這部影片的標題和說明，請自己加入候選人',
    };
  const { found, cost, warning } = await findCandidates(meta, []);
  if (cost) console.log(`找候選人花費約 US$${cost.toFixed(4)}（還沒有分析，沒有地方存）`);
  return {
    videoId,
    title: meta.title ?? null,
    candidates: found.candidates,
    moderator: found.moderator ?? null,
    warning,
  };
}

export async function discoverSpeakers(body: {
  cues?: unknown;
  videoId?: unknown;
  runId?: unknown;
}): Promise<SpeakersFile & { warning: string | null; runId?: string }> {
  const { cues: given, videoId: rawId, runId } = body;
  if (!Array.isArray(given) || !given.length || given.length > MAX_SPEAKER_CUES)
    throw badBody(`cues 需為 1–${MAX_SPEAKER_CUES} 筆`);
  if (!given.every((c: { text?: unknown; start?: unknown }) => typeof c?.text === 'string' && Number.isFinite(c.start)))
    throw badBody('cues 格式不對');
  const videoId = typeof rawId === 'string' && /^[\w-]{11}$/.test(rawId) ? rawId : null;

  // 確認過但清單是空的（標題和說明已經找過了）：只從逐字稿開頭找
  const suggest = async (
    cues: Cue[],
    voices: VoiceSegment[] | undefined,
    reuse: { candidates: Candidate[]; moderator?: string | null; confirmed: boolean } | null,
    signal?: AbortSignal,
  ) => {
    const meta = videoId ? await getVideoMeta(videoId) : null;
    const { found, cost, warning } = reuse?.candidates.length
      ? {
          found: { candidates: reuse.candidates, moderator: reuse.moderator ?? null, tier: null },
          cost: 0,
          warning: null,
        }
      : await findCandidates(reuse?.confirmed ? null : meta, given as Cue[], signal);
    const turns = await suggestTurns({
      voices,
      cues,
      candidates: found.candidates,
      moderator: found.moderator,
      description: meta?.description,
      signal,
    });
    signal?.throwIfAborted();
    const data = assignment({
      candidates: found.candidates,
      marks: turns.marks,
      kinds: turns.kinds,
      cues,
      // 重做這一步：花費從這一次算起
      saved: {
        tier: found.tier,
        moderator: found.moderator,
        usedMeta: Boolean(meta),
        meta: meta ? savedMeta(meta) : null,
        modelCost: cost + turns.cost,
      },
    });
    return { data, warning };
  };

  if (runId === undefined) {
    const { data, warning } = await suggest(given as Cue[], undefined, null);
    return { ...data, warning };
  }
  const got = await runs.getRun(runId as string);
  const id = got.run.id;
  const cues = got.transcript?.cues ?? (given as Cue[]); // 說話者辨識的時間對應存著的逐字稿
  const reuse = {
    candidates: got.run.candidates ?? [],
    moderator: got.run.moderator,
    confirmed: Boolean(got.run.source.confirmed),
  };
  let warning: string | null = null;
  const data = await runInRequest(id, 'speakers', async (signal) => {
    const r = await suggest(cues, got.transcript?.cues ? got.transcript.voices : undefined, reuse, signal).catch(
      (e) => {
        if (signal.aborted) throw new runs.RunError('已取消', 409);
        throw e;
      },
    );
    warning = r.warning;
    return { result: r.data, data: r.data, extra: { candidates: r.data.candidates } };
  });
  await refreshUnitsStage(id);
  return { ...data, runId: id, warning };
}

export async function suggestAgain(runId: string): Promise<{ run: Run; speakers: SpeakersFile; suggested: number }> {
  const got = await runs.getRun(runId);
  const { cues, saved } = savedSpeakers(got, '重新建議');
  const out = await cancellable(runId, (signal) =>
    suggestTurns({
      voices: got.transcript?.voices,
      cues,
      candidates: saved.candidates,
      moderator: saved.moderator,
      description: saved.meta?.description,
      signal,
    }),
  );
  const marks = mergeSuggestedMarks({ saved, suggestions: out.marks });
  const data = assignment({
    candidates: saved.candidates,
    marks,
    kinds: out.kinds,
    cues,
    saved: { ...saved, modelCost: (saved.modelCost ?? 0) + out.cost },
  });
  return {
    run: await save(runId, got, data, saved.candidates),
    speakers: data,
    suggested: marks.filter((m) => m.suggested).length,
  };
}

export async function rediscover(runId: string): Promise<{
  run: Run;
  speakers: SpeakersFile;
  addedCandidates: number;
  skippedCandidates: number;
  suggested: number;
}> {
  const got = await runs.getRun(runId);
  const { cues, saved } = savedSpeakers(got, '重新找');
  if (!modelsOn())
    throw new runs.RunError(
      mockMode() ? noModels('不能重新找') : '沒有設定 OPENROUTER_API_KEY：請在 .env 設定後重新啟動伺服器，再按一次',
      409,
    );
  const videoId = got.run.source.videoId;
  const fresh = videoId ? await getVideoMeta(videoId) : null;
  const meta = fresh ?? (saved.meta ? { title: saved.meta.title, description: saved.meta.description } : null);
  const { found, merged, moderator, out } = await cancellable(runId, async (signal) => {
    let found;
    try {
      found = await identifyCandidates({ meta, cues, signal });
    } catch (e) {
      if (e instanceof ModelCallError && !signal.aborted) throw new runs.RunError(e.message, 502);
      throw e;
    }
    signal.throwIfAborted();
    const merged = mergeCandidates(saved.candidates, found.candidates);
    const moderator = saved.moderator ?? found.moderator;
    const out = await suggestTurns({
      voices: got.transcript?.voices,
      cues,
      candidates: merged.candidates,
      moderator,
      description: meta?.description,
      signal,
    });
    return { found, merged, moderator, out };
  });
  const marks = mergeSuggestedMarks({ saved, suggestions: out.marks });
  const data = assignment({
    candidates: merged.candidates,
    marks,
    kinds: out.kinds,
    cues,
    saved: {
      ...saved,
      tier: saved.tier ?? found.tier,
      modelCost: (saved.modelCost ?? 0) + found.cost + out.cost,
      moderator,
      usedMeta: Boolean(meta) || saved.usedMeta,
      meta: meta ? savedMeta(meta) : saved.meta,
    },
  });
  return {
    run: await save(runId, got, data, merged.candidates),
    speakers: data,
    addedCandidates: merged.added,
    skippedCandidates: merged.skipped,
    suggested: marks.filter((m) => m.suggested).length,
  };
}

export async function saveSpeakers(
  runId: string,
  body: { marks?: unknown; candidates?: unknown; sections?: unknown; speakers?: unknown },
): Promise<{ run: Run; speakers?: SpeakersFile }> {
  const got = await runs.getRun(runId);
  const cues = got.transcript?.cues;
  if (!cues?.length) throw badBody('請先存好逐字稿');
  if (Array.isArray(body.marks)) {
    const candidates = cleanCandidates(body.candidates);
    const data = assignment({
      candidates,
      marks: body.marks,
      cues,
      saved: got.speakers ?? undefined,
      sections: body.sections,
    });
    return { run: await save(runId, got, data, candidates), speakers: data };
  }
  if (got.run.source.kind !== 'sample') throw new runs.RunError('只有範例資料可以直接寫入講者結果', 403);
  const sp = body.speakers;
  if (!Array.isArray(sp) || sp.length !== cues.length || !sp.every((x: unknown) => typeof x === 'string'))
    throw badBody('speakers 的筆數要和逐字稿一樣');
  const list = body.candidates;
  if (
    !Array.isArray(list) ||
    list.length > 12 ||
    !list.every((c: { id?: unknown; name?: unknown }) => typeof c?.id === 'string' && typeof c?.name === 'string')
  )
    throw badBody('candidates 格式不對');
  const candidates = list.map((c: { id: string; name: string; number?: number | null }) => ({
    id: c.id,
    number: c.number ?? null,
    name: c.name.slice(0, 40),
  }));
  // 範例資料自帶每個 cue 的講者：換成換人點，和使用者標的分析存成同一個形狀（範例沒有略過的內容）
  const { manual: _manual, ...made } = assignment({ candidates, marks: marksFromSpeakers(sp), cues });
  const data: SpeakersFile = { ...made, model: 'sample' };
  return { run: await runs.completeStage(runId, 'speakers', data, { candidates }) };
}
