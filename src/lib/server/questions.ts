// 所有給 Jev 的問題與門檻都集中在這個檔案，方便審閱與調整。
// 分類依據：Benoit 政治競選論述功能理論（自我宣揚／攻擊／防禦 × 政策／人格）
// 防禦方式參考 Benoit 形象修復理論。

export const LOW_CONFIDENCE = 0.5; // 低於此信心值的句子在介面上標記為「建議複查」
export const LINK_MIN_CONFIDENCE = 0.4; // 配對「回應哪一句質疑」時，低於此值視為未配對
export const CONTEXT_BEFORE = 4; // 每句附上前面幾句作為上下文
export const CONTEXT_AFTER = 2; // 也附上後面幾句：一句可能只是一段話的一部分
export const MAX_LINK_CANDIDATES = 30; // 配對時最多提供幾句先前的攻擊作為選項

export const FUNCTION_LABELS: Record<string, string> = {
  acclaim: '自我宣揚',
  attack: '攻擊',
  defense: '防禦',
  other: '其他',
};

export const TOPIC_LABELS: Record<string, string> = { policy: '政策', character: '人格', none: '無' };

export const DEFENSE_LABELS: Record<string, string> = {
  denial: '否認',
  shift_blame: '推卸責任',
  minimize: '淡化',
  corrective: '承諾改正',
  apology: '道歉',
  counter_attack: '反擊',
  not_defense: '—',
};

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
    has_evidence: {
      type: 'noul',
      instructions:
        'Does `sentence` support its claim with a specific number, date, named source, or named past event?',
    },
    is_promise: {
      type: 'noul',
      instructions: 'Does `sentence` commit `speaker` to a specific action if elected?',
    },
  };
}

// 第二階段：「挑一張牌」——從先前針對他的攻擊中，選出這句防禦在回應哪一句
export function buildLinkQuestion(attackOptions: { speakerLabel?: string; text: string }[]): Record<string, Question> {
  const criteria: Record<string, string> = {};
  attackOptions.forEach((a, i) => {
    criteria[`a${i}`] = `${a.speakerLabel}: ${a.text}`;
  });
  criteria.none = 'It answers none of these criticisms';
  return {
    responds_to: {
      type: 'choice',
      instructions:
        'Which earlier criticism listed in the options does `sentence`, said by `speaker`, answer? Choose none if it answers none of them.',
      criteria,
    },
  };
}
