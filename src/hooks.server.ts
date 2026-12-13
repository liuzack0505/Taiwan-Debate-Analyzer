import '#lib/server/env.ts';
import type { ServerInit } from '@sveltejs/kit/hooks';
import { jevModel } from '#lib/server/analysis/jev.ts';
import { mockMode, modelsOn } from '#lib/server/model-call.ts';
import { recoverInterrupted } from '#lib/server/runs.ts';
import { state } from '#lib/server/state.ts';

// 開發模式下改了程式會重新載入模組，但不是重新啟動，所以用全域狀態上的旗標確保每個行程只做一次
export const init: ServerInit = async () => {
  if (state.recovered) return;
  state.recovered = true;
  const recovered = await recoverInterrupted();
  if (recovered) console.log(`上次中斷的步驟 ${recovered} 個，已標成失敗，可以重新開始`);
  if (mockMode()) console.log('模擬模式（MOCK=1）：不送任何要付費的請求');
  else
    console.log(
      `逐句分類：${process.env.TYPESAFE_API_KEY ? `Jev ${jevModel()}` : '沒有（沒有 TYPESAFE_API_KEY，只有範例資料能用模擬的分類）'}；語言模型：${modelsOn() ? 'OpenRouter' : '沒有（沒有 OPENROUTER_API_KEY）'}`,
    );
};
