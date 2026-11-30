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

// 辯論的段落
export const SECTION_LABELS: Record<string, string> = { statement: '申論', question: '提問', cross: '交叉詰問' };
