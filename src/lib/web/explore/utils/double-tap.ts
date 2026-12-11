// 有的手機瀏覽器點兩下不會送出 dblclick（例如 iPhone 的 Safari），所以自己認。滑鼠和觸控筆不管（它們有 dblclick）
export const DOUBLE_TAP_MS = 350;
let last: { key: string; t: number } | null = null;

export function tapTwice(e: PointerEvent, key: string, fn: () => void): void {
  if (e.pointerType !== 'touch') return;
  if (last && last.key === key && e.timeStamp - last.t < DOUBLE_TAP_MS) {
    last = null;
    fn();
  } else last = { key, t: e.timeStamp };
}
