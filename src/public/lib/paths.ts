// 公開網站的網址前綴：放在子路徑底下時（PUBLIC_BASE，例如 /repo-name）所有連結和 fetch 都要加。建置時由 vite.public.config.ts 注入
declare const __PUBLIC_BASE__: string;
export const BASE: string = typeof __PUBLIC_BASE__ === 'string' ? __PUBLIC_BASE__ : '';
export const href = (p: string) => `${BASE}${p}`;
