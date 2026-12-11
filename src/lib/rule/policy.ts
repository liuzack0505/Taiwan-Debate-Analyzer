// 政見摘要要送給模型的句子，以及摘要是否過時。伺服器（組請求、存 inputIds）和網頁（判斷過時）用同一支，兩邊才會算出一樣的結果。
import type { Candidate } from '#lib/definition/type/speaker.ts';
import type { SummaryFile } from '#lib/definition/type/summary.ts';
import type { Label, Sentence } from '#lib/definition/type/unit.ts';

/** 送給模型的一句話 */
export interface PolicyInput {
  id: string;
  time: number;
  text: string;
}

export interface CandidateInputs {
  id: string;
  inputs: PolicyInput[];
}

/** 摘要只看這兩種功能：自我宣揚（自己的政見與政績）和防禦（回應對自己政績的質疑）。攻擊別人的句子不送 */
export const SUMMARY_FUNCTIONS = ['acclaim', 'defense'];

// 每位候選人自己說的、主題是政策、有效類別（使用者手動改過的優先）是自我宣揚或防禦的句子，依逐字稿順序
export function policyInputs({
  sentences,
  labels,
  overrides,
  candidates,
}: {
  sentences: Sentence[];
  labels: ReadonlyMap<string, Label>;
  overrides: ReadonlyMap<string, string>;
  candidates: Pick<Candidate, 'id'>[];
}): CandidateInputs[] {
  return candidates.map((c) => ({
    id: c.id,
    inputs: sentences
      .filter((s) => {
        const label = labels.get(s.id);
        return (
          s.speaker === c.id &&
          label?.topic === 'policy' &&
          SUMMARY_FUNCTIONS.includes(overrides.get(s.id) ?? label.function)
        );
      })
      .map((s) => ({ id: s.id, time: s.start, text: s.text })),
  }));
}

// 摘要已經做好、但現在會送出的句子和當時不一樣的候選人（依 inputs 的順序）。還沒有摘要或這位失敗的不算過時
export function staleCandidates(summary: SummaryFile | null | undefined, current: CandidateInputs[]): string[] {
  if (!summary) return [];
  return current
    .filter((c) => {
      const saved = summary.candidates.find((x) => x.id === c.id);
      if (!saved || saved.error) return false;
      return saved.inputIds.length !== c.inputs.length || saved.inputIds.some((id, i) => id !== c.inputs[i].id);
    })
    .map((c) => c.id);
}

export const MAX_SENTENCES = 600; // 一位候選人最多送這麼多句（前面的）
export const MAX_CHARS = 40000;

// 送出去的句子太多時只留前面的：回傳實際送出的句子，和有沒有被截掉
export function capInputs(inputs: PolicyInput[]): { inputs: PolicyInput[]; truncated: boolean } {
  const out: PolicyInput[] = [];
  let chars = 0;
  for (const i of inputs) {
    if (out.length >= MAX_SENTENCES || chars + i.text.length > MAX_CHARS) return { inputs: out, truncated: true };
    out.push(i);
    chars += i.text.length;
  }
  return { inputs: out, truncated: false };
}
