import type { RequestHandler } from './$types';
import { badBody, readBody, respond } from '#lib/server/http.ts';
import { parseEdits, POINT_ID } from '#lib/shared/label-edits.ts';
import * as runs from '#lib/server/runs.ts';
import { buildItems, savedBuild } from '#lib/server/analysis.ts';
import type { LabelEdits } from '#lib/shared/label-edits.ts';

// 改「回應哪一個單位」：上層要是這個單位之前、別人說的單位
async function checkParents(runId: string, edits: LabelEdits) {
  const asked = Object.entries(edits).filter(([, e]) => e.repliesTo && e.repliesTo !== 'none');
  if (!asked.length) return;
  const got = await runs.getRun(runId);
  const a = got.analysis;
  if (!a || !got.transcript || !got.speakers) throw new runs.RunError('這筆還沒有分析結果', 409);
  const { sents } = buildItems({ transcript: got.transcript, speakers: got.speakers, groups: a.groups, ...savedBuild(a) });
  const byId = new Map(sents.map((s) => [s.id, s]));
  for (const [id, e] of asked) {
    const u = byId.get(id);
    const p = byId.get(e.repliesTo!);
    if (!u || !p || p.idx >= u.idx || p.speaker === u.speaker) throw badBody(`${id} 回應的單位要在它之前，而且是別人說的`);
  }
}

// 改討論點：討論點要是這份分析有的，單位要是這份分析的單位（不是略過的內容）；改標題的討論點也要存在
async function checkPoints(runId: string, edits: LabelEdits) {
  const asked = Object.entries(edits).filter(([k, e]) => e.points !== undefined || POINT_ID.test(k));
  if (!asked.length) return;
  const got = await runs.getRun(runId);
  const a = got.analysis;
  if (!a || !got.transcript || !got.speakers) throw new runs.RunError('這筆還沒有分析結果', 409);
  const known = new Set<string>((a.points ?? []).map((p: { id: string }) => p.id));
  const { sents } = buildItems({ transcript: got.transcript, speakers: got.speakers, groups: a.groups, ...savedBuild(a) });
  const units = new Set(sents.filter((s) => s.speaker !== 'trimmed').map((s) => s.id));
  for (const [id, e] of asked) {
    if (POINT_ID.test(id)) {
      if (!known.has(id)) throw badBody(`沒有討論點 ${id}`);
      continue;
    }
    if (!units.has(id)) throw badBody(`沒有單位 ${id}`);
    const bad = e.points!.find((p) => !known.has(p));
    if (bad) throw badBody(`沒有討論點 ${bad}`);
  }
}

const isPair = (x: unknown) => Array.isArray(x) && x.length === 2 && x.every((v) => typeof v === 'string');

// 使用者手動改類別和細節（主題、攻擊對象、防禦方式、言語行為、回應哪一個單位、討論點和它的標題、追問、問題的回答）：只改 overrides 和 edits，不收標記結果。
// 兩個欄位都是選填；沒帶的不動
export const PUT: RequestHandler = ({ params, request }) =>
  respond(async () => {
    const b = (await readBody(request)) || {};
    const o = b.overrides;
    if (o !== undefined && (!Array.isArray(o) || o.length > 50000 || !o.every(isPair))) throw badBody('overrides 格式不對');
    const edits = b.edits === undefined ? undefined : parseEdits(b.edits);
    if (b.edits !== undefined && !edits) throw badBody('edits 格式不對');
    if (o === undefined && edits === undefined) throw badBody('overrides 格式不對');
    if (edits) await checkParents(params.id, edits);
    if (edits) await checkPoints(params.id, edits);
    const saved = await runs.updateStageFile(params.id, 'analysis', (cur) => (cur ? { ...cur, ...(o !== undefined ? { overrides: o } : {}), ...(edits !== undefined ? { edits } : {}) } : undefined));
    if (!saved) throw new runs.RunError('這筆還沒有分析結果', 409);
    return { ok: true };
  });
