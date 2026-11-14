// 下載分析結果（CSV 或 JSON）：每個單位一列，類別和細項是手動修正後的，另外保留模型原本的類別。
// 討論點：這個單位在的每個討論點的標題（改過之後的），用「；」隔開；JSON 另外有整份討論點。
// 提問與交叉詰問：言語行為、回應哪一個單位和連結的種類（回答、追問、反駁）、追問的反應；問題對每位候選人的判斷寫在問題那一列（「候選人=回答了多少/方式」，用分號隔開）
import type { AppState } from './app.svelte.ts';

export function exportRows(app: AppState) {
  const titleOf = new Map(app.viewPoints.map((p) => [p.id, p.title]));
  return app.sentences.map((s) => {
    const l = app.viewLabels.get(s.id);
    const model = app.labels.get(s.id);
    return {
      id: s.id,
      start: +s.start.toFixed(2),
      speaker: app.who(s.speaker).label,
      text: s.text,
      function: app.eff(s.id) ?? '',
      function_model: model?.function ?? '',
      confidence: l?.functionConfidence != null ? +l.functionConfidence.toFixed(3) : '',
      topic: l?.topic ?? '',
      target: l?.target ? (l.target.startsWith('c') ? app.who(l.target).label : l.target) : '',
      defense_type: l?.defenseType ?? '',
      speech_act: l?.speechAct ?? '',
      replies_to: app.parentOf(s.id) ?? '',
      reply_kind: app.kindOf(s.id) ?? '',
      follow_up: app.followUpOf(s.id) ?? '',
      points: (app.unitPoints.get(s.id) ?? []).map((p) => titleOf.get(p) ?? '').join('；'),
      answers: app.judgmentKeys
        .filter((k) => k.startsWith(`${s.id}:`))
        .map((k) => {
          const j = app.judgmentOf(k);
          return j ? `${app.who(k.split(':')[1]).label}=${j.answered}${j.nonReply ? `/${j.nonReply}` : ''}` : '';
        })
        .filter(Boolean)
        .join('; '),
    };
  });
}

// 問題對每位候選人的判斷（手動修正後的）
export function exportJudgments(app: AppState) {
  return app.judgmentKeys
    .map((k) => {
      const [question, candidate] = k.split(':');
      const j = app.judgmentOf(k);
      return j ? { question, candidate, answered: j.answered, non_reply: j.nonReply ?? '' } : null;
    })
    .filter((x) => x !== null);
}

// JSON 下載的內容：做過政見摘要就一起放進去（CSV 是每句一列，不放摘要）
export function exportPayload(app: AppState) {
  return { source: app.source, candidates: app.cands, meta: app.meta, sentences: exportRows(app), ...(app.sections ? { sections: app.sections } : {}), ...(app.hasExchanges ? { judgments: exportJudgments(app) } : {}), ...(app.points ? { points: app.viewPoints.filter((p) => p.units.length) } : {}), ...(app.summary ? { summary: app.summary } : {}) };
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
    const csv = [cols.join(','), ...rows.map((r) => cols.map((c) => cell((r as Record<string, unknown>)[c])).join(','))].join('\r\n');
    blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' });
    name = 'debate-analysis.csv';
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
