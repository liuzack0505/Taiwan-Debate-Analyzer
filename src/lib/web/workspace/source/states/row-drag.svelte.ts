// 候選人那一列的拖曳（和講者與段落拖曳換人點同一種做法：瀏覽器原生的拖放）。
// 抓住號次圓圈拖到另一列；放開時 onMove(從第幾列, 到第幾列)。圓圈得到焦點時，上下鍵也能移動
export class RowDrag {
  from = $state(-1);
  over = $state(-1);
  #onMove: (from: number, to: number) => void;
  constructor(onMove: (from: number, to: number) => void) {
    this.#onMove = onMove;
  }
  start = (e: DragEvent, i: number) => {
    this.from = i;
    e.dataTransfer!.effectAllowed = 'move';
    e.dataTransfer!.setData('text/plain', String(i));
    const row = (e.currentTarget as HTMLElement).closest('.pre-row');
    if (row) e.dataTransfer!.setDragImage(row, 20, 20);
  };
  enter = (e: DragEvent, i: number) => {
    if (this.from < 0) return;
    e.preventDefault();
    e.dataTransfer!.dropEffect = 'move';
    this.over = i;
  };
  drop = (e: DragEvent, i: number) => {
    if (this.from < 0) return;
    e.preventDefault();
    const from = this.from;
    this.end();
    if (from !== i) this.#onMove(from, i);
  };
  end = () => {
    this.from = -1;
    this.over = -1;
  };
  key = (e: KeyboardEvent, i: number, count: number) => {
    const to = e.key === 'ArrowUp' ? i - 1 : e.key === 'ArrowDown' ? i + 1 : -1;
    if (to < 0 || to >= count) return;
    e.preventDefault();
    this.#onMove(i, to);
    const handle = e.currentTarget as HTMLElement;
    queueMicrotask(() =>
      requestAnimationFrame(() => handle.closest('.pre-rows')?.querySelectorAll<HTMLElement>('.cbadge')[to]?.focus()),
    );
  };
}
