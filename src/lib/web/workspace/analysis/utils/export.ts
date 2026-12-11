// 下載分析結果（CSV 或 JSON）：每個單位一列，類別和細項是手動修正後的，另外保留模型原本的類別。
// 討論點：這個單位在的每個討論點的標題，用「；」隔開；JSON 另外有整份討論點。
// 交鋒：是不是要對方回答、它對著說的單位（用空白隔開）
import type { AppState } from '../../../app.svelte.ts';

export function exportRows(app: AppState) {
  const titleOf = new Map((app.results.points ?? []).map((p) => [p.id, p.title]));
  return app.results.sentences.map((s) => {
    const l = app.results.viewLabels.get(s.id);
    const model = app.results.labels.get(s.id);
    return {
      id: s.id,
      start: +s.start.toFixed(2),
      speaker: app.who(s.speaker).label,
      text: s.text,
      function: app.results.eff(s.id) ?? '',
      function_model: model?.function ?? '',
      confidence: l?.functionConfidence != null ? +l.functionConfidence.toFixed(3) : '',
      topic: l?.topic ?? '',
      target: l?.target ? (l.target.startsWith('c') ? app.who(l.target).label : l.target) : '',
      defense_type: l?.defenseType ?? '',
      asks: app.results.exchanges.isQuestion(s.id) ? 'true' : '',
      points_at: app.results.exchanges.pointsAt(s.id).join(' '),
      points: (app.results.unitPoints.get(s.id) ?? []).map((p) => titleOf.get(p) ?? '').join('；'),
    };
  });
}

// JSON 下載的內容：做過政見摘要就一起放進去（CSV 是每句一列，不放摘要）
export function exportPayload(app: AppState) {
  return {
    source: app.source,
    candidates: app.cands,
    meta: app.results.meta,
    sentences: exportRows(app),
    ...(app.assignment.sections ? { sections: app.assignment.sections } : {}),
    ...(app.results.points ? { points: app.results.points } : {}),
    ...(app.results.summary ? { summary: app.results.summary } : {}),
  };
}

export function exportData(app: AppState, kind: 'csv' | 'json') {
  const rows = exportRows(app);
  let blob: Blob;
  let name: string;
  if (kind === 'json') {
    blob = new Blob([JSON.stringify(exportPayload(app), null, 2)], { type: 'application/json' });
    name = 'debate-analysis.json';
  } else {
    const cols = Object.keys(rows[0] || {});
    const cell = (v: unknown) => `"${String(v).replace(/"/g, '""')}"`;
    const csv = [
      cols.join(','),
      ...rows.map((r) => cols.map((c) => cell((r as Record<string, unknown>)[c])).join(',')),
    ].join('\r\n');
    blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' });
    name = 'debate-analysis.csv';
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
