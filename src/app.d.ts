declare global {
  namespace App {}
  // 只有公開網站的建置會定義；其他地方用 typeof 先確認
  const __SITE_URL__: string;
}

export {};
