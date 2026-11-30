import type { RequestHandler } from './$types';
import { json } from '@sveltejs/kit';
import { isMock, jevModel } from '#lib/server/analysis/jev.ts';
import { DEFENSE_LABELS, FUNCTION_LABELS, SECTION_LABELS, TOPIC_LABELS } from '#lib/server/analysis/questions.ts';
import { modelName, modelsOn } from '#lib/server/model-call.ts';
import { settingNum } from '#lib/server/settings.ts';
import { canSplit, splitModel } from '#lib/server/unit-split.ts';
import { canExchange, exchangeModel } from '#lib/server/analysis/exchange-pass.ts';

export const GET: RequestHandler = () =>
  json({
    mode: isMock() ? 'mock' : 'jev',
    speakers: { available: modelsOn(), model: modelsOn() ? modelName() : null },
    units: { model: canSplit() ? splitModel() : null },
    exchanges: { model: canExchange() ? exchangeModel() : null },
    model: isMock() ? null : jevModel(),
    // 設定頁存的值：每次都重新讀
    lowConfidence: settingNum('LOW_CONFIDENCE') / 100,
    contextBefore: settingNum('CONTEXT_BEFORE'),
    minUnitChars: settingNum('MIN_UNIT_CHARS'),
    labels: { function: FUNCTION_LABELS, topic: TOPIC_LABELS, defense: DEFENSE_LABELS, section: SECTION_LABELS },
  });
