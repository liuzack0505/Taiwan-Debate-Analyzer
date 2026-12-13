import { readFileSync } from 'node:fs';

export interface DebateTurn {
  row: number;
  label: string;
  speaker: string;
  act: string;
  section: 'statement' | 'cross' | 'question';
  text: string;
  expectedParentRow: number | null;
}
export interface DebateFixture {
  turns: DebateTurn[];
  handSplit: Record<string, number[]>;
  claudeSplit: Record<string, number[]>;
}

export const debate = JSON.parse(
  readFileSync(new URL('../fixtures/taipei-debate-2026.json', import.meta.url), 'utf8'),
) as DebateFixture;

export const turnText = (row: number | string) => debate.turns.find((t) => String(t.row) === String(row))!.text;

const cut = (text: string, at: number[]) => at.map((s, k) => text.slice(s, at[k + 1] ?? text.length));

export const handUnits = (row: number | string): string[] => cut(turnText(row), debate.handSplit[String(row)]);

export const claudeUnits = (row: number | string): string[] => cut(turnText(row), debate.claudeSplit[String(row)]);

export interface VoiceFixture {
  pieces: { start: number; end: number }[];
  voices: import('#lib/definition/type/cue.ts').VoiceSegment[];
  turns: { row: number; speaker: string; start: number | null }[];
}
export const tvbs = JSON.parse(
  readFileSync(new URL('../fixtures/tvbs-voices-2026.json', import.meta.url), 'utf8'),
) as VoiceFixture;
