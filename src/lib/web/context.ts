// 元件從 Svelte 的 context 拿網頁的狀態（AppState），不直接 import 全域的那一個：
// 最外層的 layout 放進去（provideApp），元件用 getApp() 拿；元件測試可以給自己的 AppState（appContext）。
// 沒有放的地方（例如只掛一個元件的測試）拿到全域的那一個
import { getContext, setContext } from 'svelte';
import { app as shared, type AppState } from './app.svelte.ts';

const KEY = Symbol('app');

/** 最外層的 layout 呼叫一次：下面的元件都拿到這一個 */
export function provideApp(a: AppState = shared): AppState {
  setContext(KEY, a);
  return a;
}

/** 元件初始化時呼叫：context 裡的 AppState，沒有就是全域的那一個 */
export function getApp(): AppState {
  return getContext<AppState | undefined>(KEY) ?? shared;
}

/** 元件測試給 mount 的 context：元件和它下面的元件都用這一個 AppState */
export const appContext = (a: AppState): Map<unknown, unknown> => new Map([[KEY, a]]);
