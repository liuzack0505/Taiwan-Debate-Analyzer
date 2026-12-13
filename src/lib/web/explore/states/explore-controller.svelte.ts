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
  move(to: { unit: string } | { follow: string; always: boolean }): void;
  seek(t: number): boolean;
  pause(): void;
  unpick(): void;
  hideTip(): void;
  hideEdge(): void;
}

/** 點文章裡的單位之後等多久才移到圖（這段時間裡連點兩下是播影片，不移） */
export const CLICK_WAIT = 220;
/** 剛剛才從同一句開始播：觸控的連點兩下和瀏覽器的 dblclick 可能都送來，不再播一次 */
export const PLAY_AGAIN = 600;
export const SECTION_LOOP: (SectionKind | 'all')[] = ['all', ...SECTION_KINDS];

export class ExploreController {
  mode = $state<Mode>('composition');
  selected = $state<Selection>(null);
  focusId = $state<string | null>(null);
  only = $state<SectionKind | 'all'>('all');
  /** 選了的討論點：不在 selected 裡（Esc 不會取消它），離開討論點模式再回來還是它 */
  pointId = $state('');
  section = $state<'article' | 'graph'>('article');
  graphFocus = $state<string | null>(null);
  replied = $state<{ id: string; spans: [number, number][] }[]>([]);
  /** 要移到圖：圖量好了，頁面才移 */
  pending = $state<{ unit: string | null } | null>(null);
  ideaAt = $state(0);
  attackAt = $state(0);
  concCand = $state<string | null>(null);
  concDir = $state(0);
  follow = $state(true);
  playTime = $state(0);
  /** 播過或點過單位之後才標出正在播的單位 */
  started = $state(false);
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
  lit = $derived.by<ReadonlySet<string> | null>(() => {
    if (this.chain) return new Set(this.chain.ids);
    if (this.idea) return new Set(this.idea.ids);
    if (this.attack) return new Set([this.attack.attack.id, ...this.attack.replies.map((r) => r.id)]);
    return null;
  });
  playingId = $derived(this.started ? (unitAt(this.analysis.units, this.playTime)?.id ?? null) : null);
  conclusion = $derived.by(() => {
    const cands = this.analysis.summary?.candidates ?? [];
    const cand = cands.find((c) => c.id === this.concCand) ?? cands[0] ?? null;
    return { cand, dir: cand ? clampIndex(this.concDir, cand.directions.length) : 0 };
  });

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

  cancel(): void {
    this.#cancelClick();
    this.#io.unpick();
    this.selected = null;
    this.focusId = null;
    this.graphFocus = null;
    this.#io.hideEdge();
  }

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

  takePending(): { unit: string | null } | null {
    const p = this.pending;
    this.pending = null;
    return p;
  }

  locate(id: string): void {
    this.section = 'article';
    this.graphFocus = null;
    this.#io.unpick();
    this.focusId = id;
    this.#goTo(id);
  }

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

  showUnit(id: string): void {
    this.focusId = id;
    this.#goTo(id);
  }

  selectIdea(key: string): void {
    if (this.selected?.kind === 'idea' && this.selected.key === key) return this.cancel();
    this.selected = { kind: 'idea', key };
    this.#io.hideEdge();
    this.ideaAt = 0;
    const first = this.idea?.ids[0];
    this.focusId = first ?? null;
    if (first) this.#goTo(first);
  }

  stepIdea(by: number): void {
    const ids = this.idea?.ids;
    if (!ids?.length) return;
    this.ideaAt = wrap(this.ideaAt + by, ids.length);
    this.focusId = ids[this.ideaAt];
    this.#goTo(this.focusId);
  }

  selectCell(a: string, t: string): void {
    this.selected = { kind: 'attack', a, t };
    this.showAttack(0);
  }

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

  turnSection(by: number): void {
    this.only = cycle(SECTION_LOOP, this.only, by);
  }

  turnCand(by: number): void {
    const cands = this.analysis.summary?.candidates ?? [];
    if (!cands.length) return;
    const i = cands.findIndex((c) => c.id === this.conclusion.cand?.id);
    this.concCand = cands[wrap(i + by, cands.length)].id;
    this.concDir = 0;
  }

  turnDir(by: number): void {
    const n = this.conclusion.cand?.directions.length ?? 0;
    if (n) this.concDir = wrap(this.conclusion.dir + by, n);
  }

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

  userMoved(): void {
    this.follow = false;
  }

  unavailable(): void {
    this.noSync = true;
  }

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
