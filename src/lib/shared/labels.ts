// 類別、主題、防禦方式的中文名稱（本機網站的設定 API 和公開網站共用）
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

// 句子的言語行為：是不是一個問題
export const SPEECH_ACT_LABELS: Record<string, string> = { question: '提問', assertion: '陳述', other: '其他' };

// 一個問題，某位候選人有沒有回答（Bull 和 Mayer 1993：回答、隱含回答、沒有回答；只答了一部分算沒有回答，方式是「回答不完整」）
export const ANSWERED_LABELS: Record<string, string> = { reply: '有回答', implicit: '隱含回答', none: '沒有回答' };

// 沒有回答時的方式（Bull 和 Mayer 1993 的 11 種；literalism 是後來加進去的）
export const NON_REPLY_LABELS: Record<string, string> = {
  ignore_question: '忽略問題',
  acknowledge_only: '承認問題但不回答',
  question_the_question: '質疑問題',
  attack_question: '攻擊問題',
  attack_questioner: '攻擊提問者',
  decline: '拒絕回答',
  political_point: '轉而談自己的政治論點',
  incomplete_reply: '回答不完整',
  repeat_previous: '重複之前的回答',
  already_answered: '說已經回答過了',
  apologise: '道歉',
  literalism: '只照字面回答',
};

// 提問的人聽完回答之後的反應
export const FOLLOW_UP_LABELS: Record<string, string> = { accepts: '接受回答', challenges: '質疑回答', re_asks: '再問一次', moves_on: '換下一個話題' };

// 辯論的段落
export const SECTION_LABELS: Record<string, string> = { statement: '申論', question: '提問', cross: '交叉詰問' };

/** 回應連結的種類（規則算的，見 shared/exchanges.ts） */
export const LINK_KIND_LABELS: Record<string, string> = { answer: '回答', follow_up: '追問', rebut: '反駁' };

/** 回應鏈裡每個單位前面的角色標籤：第一個單位是問題（問）或其他發言（發言），其他的是連結的種類 */
export const CHAIN_ROLE_LABELS: Record<string, string> = { question: '問', start: '發言', answer: '答', follow_up: '追問', rebut: '反駁' };

/** 回答判斷的圖示（和類別的顏色分開：中性的底色，只靠形狀和文字分） */
export const VERDICT_ICONS: Record<string, string> = { reply: '✓', implicit: '◐', none: '✕' };
/** 「隱含回答」的說明 */
export const IMPLICIT_NOTE = '隱含：沒有直接說，但從內容可推出答案';
