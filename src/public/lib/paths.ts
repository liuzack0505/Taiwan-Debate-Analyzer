// 建置時由 vite.public.config.ts 注入
declare const __PUBLIC_BASE__: string;
export const BASE: string = typeof __PUBLIC_BASE__ === 'string' ? __PUBLIC_BASE__ : '';
export const href = (p: string) => `${BASE}${p}`;
