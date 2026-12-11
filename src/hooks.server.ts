import '#lib/server/env.ts';
import type { ServerInit } from '@sveltejs/kit/hooks';
import { isMock, jevModel } from '#lib/server/analysis/jev.ts';
import { mockMode, modelsOn } from '#lib/server/model-call.ts';
import { recoverInterrupted } from '#lib/server/runs.ts';
import { state } from '#lib/server/state.ts';

// 伺服器啟動時做一次：上次被中斷（還停在進行中）的步驟標成失敗，才能重新開始。
// 開發模式下改了程式會重新載入模組，但不是重新啟動，所以用全域狀態上的旗標確保每個行程只做一次
export const init: ServerInit = async () => {
  if (state.recovered) return;
  state.recovered = true;
  const recovered = await recoverInterrupted();
  if (recovered) console.log(`上次中斷的步驟 ${recovered} 個，已標成失敗，可以重新開始`);
  if (mockMode()) console.log('模擬模式（MOCK=1）：不送任何要付費的請求');
  else
    console.log(
      `逐句分類：${isMock() ? '關鍵字（沒有 TYPESAFE_API_KEY）' : `Jev ${jevModel()}`}；語言模型：${modelsOn() ? 'OpenRouter' : '沒有（沒有 OPENROUTER_API_KEY）'}`,
    );
};
