// 資料包（公開網站讀到的檔案）→ 共用元件要的資料：候選人、句子、類別（Map）、連結（Map）、名稱
import { labeled, whoOf, type Who } from '#lib/client/util.ts';
import { DEFENSE_LABELS, FUNCTION_LABELS, TOPIC_LABELS } from '#lib/shared/labels.ts';
import type { Bundle } from '#lib/shared/publish.ts';
import type { Candidate, Label, Sentence } from '#lib/shared/types.ts';

const NAMES: Record<string, Record<string, string>> = { function: FUNCTION_LABELS, topic: TOPIC_LABELS, defense: DEFENSE_LABELS };

export interface View {
  candidates: Candidate[];
  cands: ReturnType<typeof labeled>;
  who: (id: string) => Who;
  L: (kind: string, key: string) => string;
  sentences: Sentence[];
  labels: Map<string, Label>;
  links: Map<string, string>;
  eff: (id: string) => string | undefined;
}

export function toView(b: Bundle): View {
  const candidates: Candidate[] = b.candidates.map((c) => ({ id: c.id, number: c.number, name: c.name }));
  const sentences: Sentence[] = b.sentences.map((s, i) => ({ id: s.id, idx: i, speaker: s.speaker, start: s.start, end: s.end, text: s.text, cue: i, ...(s.display ? { display: s.display } : {}) }));
  // 信心數字不公開：共用元件要的欄位用固定值補上（公開頁面不顯示信心，也不用它排序）
  const labels = new Map<string, Label>(
    Object.entries(b.labels).map(([id, l]) => [id, { id, function: l.function, functionConfidence: 1, functionProbs: {}, topic: l.topic, topicConfidence: 1, target: l.target, targetConfidence: 1, defenseType: l.defenseType, defenseConfidence: 1, hasEvidence: l.hasEvidence ? 1 : 0, isPromise: l.isPromise ? 1 : 0 }])
  );
  return {
    candidates,
    cands: labeled(candidates),
    who: (id) => whoOf(candidates, id),
    L: (kind, key) => NAMES[kind]?.[key] ?? key,
    sentences,
    labels,
    links: new Map(Object.entries(b.links)),
    eff: (id) => labels.get(id)?.function,
  };
}
