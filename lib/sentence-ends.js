// 找句子結尾：對逐字稿的每一個 cue，問 Jev「這個 cue 後面是不是一句話的結尾」，回傳每個 cue 的機率。
// 有些轉錄模型（Breeze）完全沒有標點、cue 之間也沒有停頓，不能靠標點或長度切句。
import { callJev, CONCURRENCY, mapPool } from './jev.js';

export const CONTEXT_CUES_BEFORE = 3;
export const CONTEXT_CUES_AFTER = 2;

export const END_QUESTION = {
  sentence_end: {
    type: 'choice',
    instructions:
      'This is a speech transcript in Traditional Chinese made by speech recognition. It has NO punctuation, and it is cut into short lines (cues). ' +
      '`context_before` are the lines just before `sentence`; `context_after` are the lines just after it. ' +
      'Decide whether a complete sentence ends exactly at the end of `sentence`, so that the first line of `context_after` starts a new sentence.',
    criteria: {
      ends: 'The sentence is complete at the end of `sentence`. The first line of `context_after` begins a new sentence, a new question, or a new point.',
      continues:
        'The sentence is NOT complete. The grammar or the meaning goes on into the first line of `context_after` (for example a subject without its verb, a list that goes on, or a clause that waits for its main clause).',
    },
  },
};

export const PUNCT_MARKS = { none: '', comma: '，', enumeration: '、', period: '。', question: '？' };
export const PUNCT_QUESTION = {
  punctuation: {
    type: 'choice',
    instructions:
      'This is a speech transcript in Traditional Chinese made by speech recognition. It has NO punctuation, and it is cut into short lines (cues). ' +
      '`context_before` are the lines just before `sentence`; `context_after` are the lines just after it. ' +
      'Which punctuation mark would a careful writer put right after the end of `sentence`?',
    criteria: {
      none: 'No mark: the line stops in the middle of a phrase and the text goes on without a break.',
      comma: 'A comma (，): a clause or phrase ends here, but the sentence goes on.',
      enumeration: 'An enumeration comma (、): one item of a list ends here and the next item of the same list follows, for example a list of names or places.',
      period: 'A period (。): the sentence is complete and states something.',
      question: 'A question mark (？): the sentence is a question.',
    },
  },
};

const round2 = (x) => Math.round(x * 100) / 100;

// 回傳 { ends, marks }。ends：Jev 認為「是句尾」的機率；marks：Jev 預測這個 cue 後面的標點（'' ， 。 ？）。沒有文字的 cue 不問（0、''）。signal 中止就丟 { cancelled: true }
export async function findEnds(cues, { signal, onProgress, call = callJev, concurrency = CONCURRENCY } = {}) {
  const texts = cues.map((c) => c.text.trim());
  const ends = new Array(cues.length).fill(0);
  const marks = new Array(cues.length).fill('');
  let done = 0;
  await mapPool(
    texts,
    concurrency,
    async (text, i) => {
      if (text) {
        const state = {
          context_before: texts.slice(Math.max(0, i - CONTEXT_CUES_BEFORE), i),
          sentence: text,
          context_after: texts.slice(i + 1, i + 1 + CONTEXT_CUES_AFTER),
        };
        const res = await call(state, { ...END_QUESTION, ...PUNCT_QUESTION });
        const a = res.answers?.sentence_end;
        marks[i] = PUNCT_MARKS[res.answers?.punctuation?.choice] ?? '';
        const p = a?.probabilities?.ends ?? (a?.choice === 'ends' ? a.confidence ?? 1 : 1 - (a?.confidence ?? 0));
        ends[i] = round2(Math.min(1, Math.max(0, p)));
      }
      onProgress?.(++done, texts.length);
    },
    signal
  );
  if (signal?.aborted) throw Object.assign(new Error('已取消'), { cancelled: true });
  return { ends, marks };
}
