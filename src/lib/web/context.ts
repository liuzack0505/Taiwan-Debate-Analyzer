import { getContext, setContext } from 'svelte';
import { app as shared, type AppState } from './app.svelte.ts';

const KEY = Symbol('app');

export function provideApp(a: AppState = shared): AppState {
  setContext(KEY, a);
  return a;
}

export function getApp(): AppState {
  return getContext<AppState | undefined>(KEY) ?? shared;
}

export const appContext = (a: AppState): Map<unknown, unknown> => new Map([[KEY, a]]);
