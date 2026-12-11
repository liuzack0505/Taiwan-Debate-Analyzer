// 探索頁選了什麼、怎麼換（不管畫布怎麼畫）：模式、選了的討論點／主張／攻擊格、焦點單位、段落篩選、看得到的是逐字稿還是圖、
// 結論面板的候選人和方向、點單位的等待（連點兩下是播影片）、播影片和跟隨。
// 讀一份 AnalysisView（兩個網站都一樣），不 import app。要移畫布、播影片、收起卡片都經過 ExploreIO（頁面算位置）
import { SECTION_KINDS, type SectionKind } from '#lib/rule/exchanges.ts';
import { unitAt } from '../utils/explore-layout.ts';
import {
  currentPoint,
  cycle,
  ideaOf,
  pointForUnit,
  pointsOfUnit,
  wrap,
  clampIndex,
} from '../../shared/utils/selection.ts';
import type { AnalysisView } from '../../shared/utils/analysis-view.ts';

export type Mode = 'composition' | 'chains' | 'attacks' | 'conclusion' | 'video';
export type Selection = { kind: 'idea'; key: string } | { kind: 'attack'; a: string; t: string } | null;

export interface ExploreIO {
  /** 移到一個單位（文章欄在空白的中間）；follow：跟著正在播的單位（always：已經看得到也移） */
  move(to: { unit: string } | { follow: string; always: boolean }): void;
  /** 影片跳到這個時間；不能跳（沒有播放器）是 false */
  seek(t: number): boolean;
  pause(): void;
  /** 取消圖上用手指選的方塊 */
  unpick(): void;
  /** 收起單位的說明卡片 */
  hideTip(): void;
  /** 收起連線的說明卡片 */
  hideEdge(): void;
}

/** 點文章裡的單位之後等多久才移到圖（這段時間裡連點兩下是播影片，不移） */
export const CLICK_WAIT = 220;
/** 剛剛才從同一句開始播：觸控的連點兩下和瀏覽器的 dblclick 可能都送來，不再播一次 */
export const PLAY_AGAIN = 600;
/** 發言組成看哪一種段落：‹ › 是一個圈（全部 → 申論 → 提問 → 交叉詰問 → 全部） */
export const SECTION_LOOP: (SectionKind | 'all')[] = ['all', ...SECTION_KINDS];

export class ExploreController {
  mode = $state<Mode>('composition');
  selected = $state<Selection>(null);
  focusId = $state<string | null>(null);
  only = $state<SectionKind | 'all'>('all');
  /** 選了的討論點：不在 selected 裡（Esc 不會取消它），離開討論點模式再回來還是它；第一次是第一個 */
  pointId = $state('');
  /** 畫布上看得到的那一區：逐字稿，或選了的討論點的圖 */
  section = $state<'article' | 'graph'>('article');
  /** 圖上標出來的方塊（從逐字稿或「回頭提」過來的） */
  graphFocus = $state<string | null>(null);
  /** 圖上選了的方塊（或線）回應的單位：面板把清單換成「回應的是」 */
  replied = $state<{ id: string; spans: [number, number][] }[]>([]);
  /** 要移到圖：圖量好了，頁面才移（takePending）；unit 是要放在中間的方塊 */
  pending = $state<{ unit: string | null } | null>(null);
  ideaAt = $state(0);
  attackAt = $state(0);
  /** 結論面板的候選人（null 是第一位）和政見方向 */
  concCand = $state<string | null>(null);
  concDir = $state(0);
  follow = $state(true);
  playTime = $state(0);
  /** 播過或點過單位之後才標出正在播的單位 */
  started = $state(false);
  /** 播放器載不進來：只有一般嵌入，不會同步 */
  noSync = $state(false);

  #view: () => AnalysisView;
  #io: ExploreIO;
  #now: () => number;
  #clickTimer: ReturnType<typeof setTimeout> | null = null;
  #lastPlay = { id: '', t: 0 };

  constructor(view: () => AnalysisView, io: ExploreIO, { now = () => performance.now() }: { now?: () => number } = {}) {
    this.#view = view;
    this.#io = io;
    this.#now = now;
  }

  get analysis(): AnalysisView {
    return this.#view();
  }

  chains = $derived(this.analysis.points ?? []);
  /** 單位 → 有它的討論點 */
  pointsOf = $derived(pointsOfUnit(this.chains));
  chain = $derived(this.mode === 'chains' ? currentPoint(this.chains, this.pointId) : null);
  inGraph = $derived(this.section === 'graph' && !!this.chain);
  idea = $derived(
    this.selected?.kind === 'idea'
      ? ideaOf(this.analysis.summary, this.selected.key, (id) => this.analysis.byId.has(id))
      : null,
  );
  ideaUnits = $derived(this.idea ? this.idea.ids.flatMap((id) => this.analysis.byId.get(id) ?? []) : []);
  cell = $derived(this.selected?.kind === 'attack' ? { a: this.selected.a, t: this.selected.t } : null);
  attackItems = $derived(this.cell ? this.analysis.attacks(this.cell.a, this.cell.t) : []);
  attackIdx = $derived(clampIndex(this.attackAt, this.attackItems.length));
  attack = $derived(this.cell ? (this.attackItems[this.attackIdx] ?? null) : null);
  /** 畫布上標出來的單位：討論點、主張的依據，或一句攻擊和它的回應 */
  lit = $derived.by<ReadonlySet<string> | null>(() => {
    if (this.chain) return new Set(this.chain.ids);
    if (this.idea) return new Set(this.idea.ids);
    if (this.attack) return new Set([this.attack.attack.id, ...this.attack.replies.map((r) => r.id)]);
    return null;
  });
  playingId = $derived(this.started ? (unitAt(this.analysis.units, this.playTime)?.id ?? null) : null);
  /** 結論面板：看哪一位候選人、第幾個政見方向 */
  conclusion = $derived.by(() => {
    const cands = this.analysis.summary?.candidates ?? [];
    const cand = cands.find((c) => c.id === this.concCand) ?? cands[0] ?? null;
    return { cand, dir: cand ? clampIndex(this.concDir, cand.directions.length) : 0 };
  });

  // ---- 模式和取消 ----

  /** 換模式：清掉前一個模式選的東西；進討論點就看選了的討論點的圖，從圖離開就回到逐字稿上它的第一個單位（在逐字稿就不動） */
  setMode(m: Mode): void {
    this.#io.hideTip();
    const left = this.inGraph ? this.chain : null;
    this.cancel();
    this.mode = m;
    if (m === 'chains') {
      const id = currentPoint(this.chains, this.pointId)?.id;
      if (id) this.showPoint(id);
      return;
    }
    this.section = 'article';
    const first = left?.ids.find((id) => this.analysis.byId.has(id));
    if (first) this.#goTo(first);
  }

  /** 取消（Esc、取消按鈕、點畫布的空白）：只取消選擇；討論點留著，畫布停在原地 */
  cancel(): void {
    this.#cancelClick();
    this.#io.unpick();
    this.selected = null;
    this.focusId = null;
    this.graphFocus = null;
    this.#io.hideEdge();
  }

  // ---- 討論點 ----

  /** 看一個討論點的圖：unit 是要標出來、放在中間的方塊（沒有就從圖的最上面開始）。圖量好了頁面才移 */
  showPoint(id: string, unit: string | null = null): void {
    this.#cancelClick();
    this.#io.hideTip();
    this.pointId = id;
    this.section = 'graph';
    this.graphFocus = unit;
    this.focusId = null;
    this.#io.hideEdge();
    this.pending = { unit };
  }

  /** 頁面量好圖了，要移過去：拿走等著的那一次 */
  takePending(): { unit: string | null } | null {
    const p = this.pending;
    this.pending = null;
    return p;
  }

  /** 方塊上的按鈕：到逐字稿的那個單位（模式還是討論點，這個討論點的單位還是標著） */
  locate(id: string): void {
    this.section = 'article';
    this.graphFocus = null;
    this.#io.unpick();
    this.focusId = id;
    this.#goTo(id);
  }

  /** 點文章裡的單位。討論點模式：在討論點裡的單位等一下才到圖上它的方塊（現在選的那個有它就留著，不然第一個有它的），
   *  不在任何討論點的只標成焦點。其他模式只有標出來的單位可以點（標成焦點） */
  clickUnit(id: string): void {
    if (this.mode !== 'chains') {
      if (this.lit?.has(id)) this.focusId = id;
      return;
    }
    this.#cancelClick();
    this.focusId = id;
    this.#io.hideEdge();
    if (!this.pointsOf.has(id)) return;
    this.#clickTimer = setTimeout(() => {
      this.#clickTimer = null;
      const point = pointForUnit(this.pointsOf, this.chain?.id ?? null, id);
      if (point) this.showPoint(point, id);
    }, CLICK_WAIT);
  }

  /** 面板清單裡點一個單位（主張的依據、攻擊和回應）：移到那個單位 */
  showUnit(id: string): void {
    this.focusId = id;
    this.#goTo(id);
  }

  // ---- 主張和攻擊 ----

  /** 點一項主張：標出依據、移到第一句；再點一次是取消 */
  selectIdea(key: string): void {
    if (this.selected?.kind === 'idea' && this.selected.key === key) return this.cancel();
    this.selected = { kind: 'idea', key };
    this.#io.hideEdge();
    this.ideaAt = 0;
    const first = this.idea?.ids[0];
    this.focusId = first ?? null;
    if (first) this.#goTo(first);
  }

  /** 依據的上一句、下一句（一個圈） */
  stepIdea(by: number): void {
    const ids = this.idea?.ids;
    if (!ids?.length) return;
    this.ideaAt = wrap(this.ideaAt + by, ids.length);
    this.focusId = ids[this.ideaAt];
    this.#goTo(this.focusId);
  }

  /** 點矩陣的一格：看它的第一句攻擊 */
  selectCell(a: string, t: string): void {
    this.selected = { kind: 'attack', a, t };
    this.showAttack(0);
  }

  /** 看這一格的第 i 句攻擊，移到那一句 */
  showAttack(i: number): void {
    this.attackAt = i;
    this.#io.hideEdge();
    const id = this.attackItems[i]?.attack.id;
    this.focusId = id ?? null;
    if (id) this.#goTo(id);
  }

  /** 手動改了類別，選了的格子一句攻擊也沒有了：回到表格 */
  dropEmptyCell(): void {
    if (this.cell && !this.attackItems.length) this.cancel();
  }

  // ---- 面板的 ‹ › ----

  turnSection(by: number): void {
    this.only = cycle(SECTION_LOOP, this.only, by);
  }

  /** 結論面板換候選人（一個圈），方向回到第一個 */
  turnCand(by: number): void {
    const cands = this.analysis.summary?.candidates ?? [];
    if (!cands.length) return;
    const i = cands.findIndex((c) => c.id === this.conclusion.cand?.id);
    this.concCand = cands[wrap(i + by, cands.length)].id;
    this.concDir = 0;
  }

  /** 結論面板換政見方向（一個圈） */
  turnDir(by: number): void {
    const n = this.conclusion.cand?.directions.length ?? 0;
    if (n) this.concDir = wrap(this.conclusion.dir + by, n);
  }

  // ---- 影片和跟隨 ----

  /** 從這個單位開始播，並且重新跟隨 */
  play(id: string): void {
    const u = this.analysis.byId.get(id);
    this.#cancelClick();
    const now = this.#now();
    if (this.#lastPlay.id === id && now - this.#lastPlay.t < PLAY_AGAIN) return;
    if (!u || !this.analysis.videoId || this.noSync || !this.#io.seek(u.start)) return;
    this.#lastPlay = { id, t: now };
    this.playTime = u.start;
    this.started = true;
    this.follow = true;
  }

  /** 圖上方塊的時間：從那裡播（不改跟隨） */
  playAt(t: number): void {
    if (!this.#io.seek(t)) return;
    this.playTime = t;
    this.started = true;
  }

  onTime(t: number): void {
    this.playTime = t;
    if (t > 0) this.started = true;
  }

  toggleFollow(): void {
    this.follow = !this.follow;
    if (this.follow && this.playingId) this.#io.move({ follow: this.playingId, always: true });
  }

  /** 使用者自己移了畫布（拖曳、縮放、全部顯示、小地圖）：不再跟隨 */
  userMoved(): void {
    this.follow = false;
  }

  unavailable(): void {
    this.noSync = true;
  }

  /** 頁面關掉：不再等點單位的計時器 */
  dispose(): void {
    this.#cancelClick();
  }

  #goTo(id: string): void {
    this.follow = false;
    this.#io.move({ unit: id });
  }

  #cancelClick(): void {
    if (this.#clickTimer) clearTimeout(this.#clickTimer);
    this.#clickTimer = null;
  }
}
