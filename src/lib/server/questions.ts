// 所有給 Jev 的問題與門檻都集中在這個檔案，方便審閱與調整。
// 分類依據：Benoit 政治競選論述功能理論（自我宣揚／攻擊／防禦 × 政策／人格）
// 防禦方式參考 Benoit 形象修復理論。

export const CONTEXT_BEFORE = 4; // 每句附上前面幾句作為上下文（主持人和媒體的單位也一樣）
export const CONTEXT_AFTER = 2; // 也附上後面幾句：一句可能只是一段話的一部分
// 「回應哪一個單位」不問 Jev：由 OpenRouter 上的模型讀整場逐字稿決定（src/lib/server/reply-links.ts），連結的種類用規則（shared/exchanges.ts）
export const TURN_CHARS = 1200; // 判斷回答時，一輪發言最多送這麼多字（留頭和尾）

export { ANSWERED_LABELS, DEFENSE_LABELS, FOLLOW_UP_LABELS, FUNCTION_LABELS, NON_REPLY_LABELS, SECTION_LABELS, SPEECH_ACT_LABELS, TOPIC_LABELS } from '../shared/labels.ts';

// 每句話一次問完所有問題（Jev 會平行回答，多問幾題幾乎不增加時間）
export interface Question {
  type: 'choice' | 'noul' | 'score';
  instructions: string;
  criteria?: Record<string, string>;
}

export function buildClassifyQuestions(speakerId: string, candidates: { id: string; label?: string }[]): Record<string, Question> {
  const targetCriteria: Record<string, string> = {};
  for (const c of candidates) {
    if (c.id !== speakerId) targetCriteria[c.id] = `Candidate ${c.label}`;
  }
  targetCriteria.other_actor =
    'A party, the government, an official, or anyone who is not one of the listed candidates';
  targetCriteria.none = 'Nobody is criticized and no criticism is being answered';

  return {
    function: {
      type: 'choice',
      instructions:
        'This is a transcript of a Taiwanese election platform presentation (政見發表會). ' +
        '`speaker` is the candidate who says `sentence`. What does `sentence` do? ' +
        '`sentence` can be part of a longer remark. Use `context_before` and `context_after` only to understand what `sentence` refers to; judge `sentence` itself.',
      criteria: {
        acclaim:
          "Self-promotion: `speaker` praises their own record, ability, team or proposals, or says what they will do if elected (自我宣揚)",
        attack:
          "Attack: `speaker` criticizes another candidate, a party, or the government's record, policies or character (攻擊)",
        defense:
          'Defense: `speaker` answers criticism or an accusation made against themselves or their party, for example by denying or explaining it (防禦)',
        other:
          'Greetings, thanks, procedural remarks, neutral background facts, or a plain request for votes with no claim',
      },
    },
    topic: {
      type: 'choice',
      instructions: 'Is the claim made in `sentence` about policy or about character?',
      criteria: {
        policy: 'Policy: past governing record, concrete plans, budgets, or general goals for the city or country',
        character: 'Character: personal qualities, honesty, leadership, experience, values or background of a person',
        none: '`sentence` makes no substantive claim',
      },
    },
    target: {
      type: 'choice',
      instructions:
        'Whom does `sentence` criticize, or whose criticism does `sentence` answer? `speaker` is never the answer.',
      criteria: targetCriteria,
    },
    defense_type: {
      type: 'choice',
      instructions: 'If `sentence` answers criticism of `speaker`, which strategy does it use?',
      criteria: {
        denial: 'Denies the accusation or says it is false (否認)',
        shift_blame: 'Says someone else or circumstances are responsible (推卸責任)',
        minimize: 'Admits it but says it is small, justified, or outweighed by good results (淡化)',
        corrective: 'Promises to fix the problem or describes what was done to fix it (承諾改正)',
        apology: 'Apologizes or admits fault (道歉)',
        counter_attack: 'Turns around and attacks the accuser (反擊)',
        not_defense: '`sentence` does not answer criticism',
      },
    },
    speech_act: {
      type: 'choice',
      instructions:
        'Is `sentence` a question? Judge what `sentence` does, not only its punctuation: a rhetorical or loaded question that attacks is still a question.',
      criteria: {
        question: '`sentence` asks someone something: it can be a real question, a rhetorical question, or a demand to answer',
        assertion: '`sentence` states a claim, a fact, a plan, a record or an opinion',
        other: 'Greetings, thanks, procedural remarks, or anything that is neither a question nor a claim',
      },
    },
  };
}

/** 主持人和媒體單位的作用：提問（可以當回應的對象）、程序、背景 */
export const HOST_ACTS = ['question', 'procedural', 'context'] as const;

// 第二階段：主持人或媒體的單位是不是在提問（2026-11 在 TVBS 那場量過：92 個單位對 98.9%，7 個媒體提問都找到，見 experiment.md 第 8 節）。
// 狀態：speaker（主持人或媒體提問人）、context_before、sentence、context_after
export function buildHostQuestions(): Record<string, Question> {
  return {
    speech_act: {
      type: 'choice',
      instructions: 'This is a Taiwanese election debate. `speaker` is the moderator or a journalist, not a candidate. What does `sentence` do?',
      criteria: {
        question: 'Asks the candidates for an answer on a topic: a view, a plan, a fact, or a reply. It can be a direct question or a request such as "please tell us your vision for…"',
        procedural: 'Runs the debate: introduces, greets, thanks, invites someone to greet or to speak, gives the time or the rules, announces a break',
        context: 'Gives background or a premise for a question, but does not ask anything itself',
      },
    },
  };
}

// 第四階段：一個問題，某位候選人有沒有回答；沒有回答時是哪一種不回答（Bull 和 Mayer 1993 的類型）。
// 依 Bull 和 Mayer：回答＝給了問題要的資訊；隱含回答＝沒有明說但立場很清楚；只給了一部分或完全沒給都算沒有回答。
// 一個沒有回答可能同時用了好幾種方式，這裡只問最主要的一種
export function buildAnswerQuestions(): Record<string, Question> {
  return {
    answered: {
      type: 'choice',
      instructions:
        'This is a Taiwanese election debate. `question` was asked, and `reply` is what `speaker` said next. Does `reply` give the information that `question` asks for?',
      criteria: {
        reply: '`reply` gives the information that `question` asks for, explicitly',
        implicit: '`reply` does not state it, but makes the view of `speaker` on `question` clear by implication',
        none: '`reply` gives only part of the information or none of it',
      },
    },
    non_reply_type: {
      type: 'choice',
      instructions:
        'If `reply` does not give the information that `question` asks for, which way of not replying does it use most? (Bull and Mayer\'s typology of non-replies.) In a cross-examination the person who asked is the rival candidate.',
      criteria: {
        ignore_question: 'Ignores the question: makes no attempt to answer it and does not acknowledge it',
        acknowledge_only: 'Acknowledges the question but does not answer it',
        question_the_question: 'Questions the question: asks for clarification or asks the question back',
        attack_question: 'Attacks the question: says it is hypothetical, based on a false premise, inaccurate or unfair',
        attack_questioner: 'Attacks the person who asked, instead of the question; in a cross-examination an attack on the rival candidate who asked counts here, not as a political point',
        decline: 'Declines to answer: says it cannot or will not answer',
        political_point: 'Makes a political point instead: attacks an opponent other than the person who asked, presents or justifies policy, gives reassurance, offers political analysis, justifies itself or talks up its own side',
        incomplete_reply: 'Gives an incomplete answer: answers only part of the question or one half of a two-part question, starts but does not finish, or says only what will not be done',
        repeat_previous: 'Repeats an answer given to an earlier question',
        already_answered: 'States or implies that the question has already been answered',
        apologise: 'Apologizes',
        literalism: 'Literalism: answers the literal words of a question that was not meant literally (a later addition to the typology)',
      },
    },
  };
}

// 第五階段：提問的人聽完自己的問題的回答之後，這個單位怎麼反應
export function buildFollowUpQuestion(): Record<string, Question> {
  return {
    follow_up: {
      type: 'choice',
      instructions:
        'This is a Taiwanese election debate. `speaker` asked `question`, the rival replied with `reply`, and then `speaker` says `sentence`. What does `sentence` do with the reply?',
      criteria: {
        accepts: 'Accepts the reply or agrees with it',
        challenges: 'Challenges the reply: says it is wrong, empty, evasive or not an answer',
        re_asks: 'Asks the same question again, or presses for a direct answer',
        moves_on: 'Moves on to another topic or a new question',
      },
    },
  };
}
