import type { RequestHandler } from './$types';
import { json } from '@sveltejs/kit';
import { isMock, jevModel } from '#lib/server/jev.ts';
import { ANSWERED_LABELS, DEFENSE_LABELS, FUNCTION_LABELS, NON_REPLY_LABELS, REACTION_LABELS, SECTION_LABELS, TOPIC_LABELS } from '#lib/server/questions.ts';
import { hasKey, modelName } from '#lib/server/speakers.ts';
import { settingNum } from '#lib/server/settings.ts';
import { canSplit, splitModel } from '#lib/server/unit-split.ts';
import { canExchange, exchangeModel } from '#lib/server/exchanges.ts';

export const GET: RequestHandler = () =>
  json({
    mode: isMock() ? 'mock' : 'jev',
    speakers: { available: hasKey(), model: hasKey() ? modelName() : null },
    units: { model: canSplit() ? splitModel() : null },
    exchanges: { model: canExchange() ? exchangeModel() : null },
    model: isMock() ? null : jevModel(),
    // 設定頁存的值：每次都重新讀
    lowConfidence: settingNum('LOW_CONFIDENCE') / 100,
    contextBefore: settingNum('CONTEXT_BEFORE'),
    minUnitChars: settingNum('MIN_UNIT_CHARS'),
    labels: { function: FUNCTION_LABELS, topic: TOPIC_LABELS, defense: DEFENSE_LABELS, answered: ANSWERED_LABELS, nonReply: NON_REPLY_LABELS, reaction: REACTION_LABELS, section: SECTION_LABELS },
  });
