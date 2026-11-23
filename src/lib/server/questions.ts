// 所有給 Jev 的問題與門檻都集中在這個檔案，方便審閱與調整。
// 分類依據：Benoit 政治競選論述功能理論（自我宣揚／攻擊／防禦 × 政策／人格）
// 防禦方式參考 Benoit 形象修復理論。

export const CONTEXT_BEFORE = 4; // 每句附上前面幾句作為上下文
export const CONTEXT_AFTER = 2; // 也附上後面幾句：一句可能只是一段話的一部分
// 每個單位回應誰、有沒有要對方回答不問 Jev：由 OpenRouter 上的模型讀整場逐字稿決定（src/lib/server/exchanges.ts）。
// Jev 不判斷「是不是問題」
export const TURN_CHARS = 1200; // 判斷回答時，回應最多送這麼多字（留頭和尾）

export { ANSWERED_LABELS, DEFENSE_LABELS, FUNCTION_LABELS, NON_REPLY_LABELS, REACTION_LABELS, SECTION_LABELS, TOPIC_LABELS } from '../shared/labels.ts';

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
  };
}

// 一個問題（要對方回答的開啟單位），某位候選人有沒有回答；沒有回答時是哪一種不回答（Bull 和 Mayer 1993 的類型）。
// `reply` 是這位候選人在這個交鋒裡回應的單位（可能在好幾個時間點）。問題有好幾個子題時，回應了大部分就算回答（擁有者 2026-11-15）。
// 依 Bull 和 Mayer：回答＝給了問題要的資訊；隱含回答＝沒有明說但立場很清楚；只給了一部分或完全沒給都算沒有回答。
// 一個沒有回答可能同時用了好幾種方式，這裡只問最主要的一種
export function buildAnswerQuestions(): Record<string, Question> {
  return {
    answered: {
      type: 'choice',
      instructions:
        'This is a Taiwanese election debate. `question` was asked, and `reply` is everything `speaker` said in response to it (it can come from several moments of the debate). Does `reply` give the information that `question` asks for?',
      criteria: {
        reply: '`reply` gives the information that `question` asks for, explicitly. When `question` has several parts, `reply` addresses most of them',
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

// 對回應的反應：提問的人聽完回答之後，或一位候選人評論對手的回答。換話題的單位是新的開啟，不會到這裡
export function buildReactionQuestion(): Record<string, Question> {
  return {
    reaction: {
      type: 'choice',
      instructions:
        'This is a Taiwanese election debate. `question` was put to a rival of `speaker`, the rival replied with `reply`, and then `speaker` says `sentence` about that reply. What does `sentence` do with the reply?',
      criteria: {
        accepts: 'Accepts the reply or agrees with it',
        challenges: 'Challenges the reply: says it is wrong, empty, evasive or not an answer',
        re_asks: 'Asks the same question again, or presses for a direct answer',
      },
    },
  };
}
