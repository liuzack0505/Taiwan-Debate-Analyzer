// 觸控螢幕的「連點兩下」：有的手機瀏覽器點兩下不會送出 dblclick（例如 iPhone 的 Safari），所以自己認：
// 同一個東西在 DOUBLE_TAP_MS 之內被點了兩下就呼叫 fn。滑鼠和觸控筆不管（它們有 dblclick）。
// 瀏覽器也送出 dblclick 時會再播一次：ExplorePage 的 play() 不理剛剛才從同一句開始的播放
export const DOUBLE_TAP_MS = 350;
let last: { key: string; t: number } | null = null;

export function tapTwice(e: PointerEvent, key: string, fn: () => void): void {
  if (e.pointerType !== 'touch') return;
  if (last && last.key === key && e.timeStamp - last.t < DOUBLE_TAP_MS) {
    last = null;
    fn();
  } else last = { key, t: e.timeStamp };
}
