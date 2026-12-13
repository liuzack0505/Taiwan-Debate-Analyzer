import type { RequestHandler } from './$types';
import { json } from '@sveltejs/kit';
import { isMock, jevModel } from '#lib/server/analysis/jev.ts';
import { FUNCTION_LABELS, SECTION_LABELS, TOPIC_LABELS } from '#lib/server/analysis/questions.ts';
import { modelName, modelsOn } from '#lib/server/model-call.ts';
import { settingNum } from '#lib/server/settings.ts';
import { canSplit, splitModel } from '#lib/server/unit-split.ts';
import { canExchange, exchangeModel } from '#lib/server/analysis/exchange-pass.ts';

export const GET: RequestHandler = () =>
  json({
    mode: isMock() ? 'mock' : 'jev',
    jevKey: Boolean(process.env.TYPESAFE_API_KEY),
    speakers: { available: modelsOn(), model: modelsOn() ? modelName() : null },
    units: { model: canSplit() ? splitModel() : null },
    exchanges: { model: canExchange() ? exchangeModel() : null },
    model: isMock() || !process.env.TYPESAFE_API_KEY ? null : jevModel(),
    lowConfidence: settingNum('LOW_CONFIDENCE') / 100,
    contextBefore: settingNum('CONTEXT_BEFORE'),
    minUnitChars: settingNum('MIN_UNIT_CHARS'),
    labels: { function: FUNCTION_LABELS, topic: TOPIC_LABELS, section: SECTION_LABELS },
  });
