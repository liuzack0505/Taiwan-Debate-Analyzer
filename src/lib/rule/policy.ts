import type { Candidate } from '#lib/definition/type/speaker.ts';
import type { SummaryFile } from '#lib/definition/type/summary.ts';
import type { Label, Sentence } from '#lib/definition/type/unit.ts';

export interface PolicyInput {
  id: string;
  time: number;
  text: string;
}

export interface CandidateInputs {
  id: string;
  inputs: PolicyInput[];
}

export const SUMMARY_FUNCTIONS = ['acclaim', 'defense'];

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

export const MAX_SENTENCES = 600;
export const MAX_CHARS = 40000;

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
