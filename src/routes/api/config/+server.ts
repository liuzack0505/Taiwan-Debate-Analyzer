import type { RequestHandler } from './$types';
import { json } from '@sveltejs/kit';
import { isMock, MODEL } from '#lib/server/jev.ts';
import { CONTEXT_BEFORE, DEFENSE_LABELS, FUNCTION_LABELS, LOW_CONFIDENCE, MAX_LINK_CANDIDATES, TOPIC_LABELS } from '#lib/server/questions.ts';
import { hasKey, modelName } from '#lib/server/speakers.ts';

export const GET: RequestHandler = () =>
  json({
    mode: isMock() ? 'mock' : 'jev',
    speakers: { available: hasKey(), model: hasKey() ? modelName() : null },
    model: isMock() ? null : MODEL,
    lowConfidence: LOW_CONFIDENCE,
    contextBefore: CONTEXT_BEFORE,
    maxLinkCandidates: MAX_LINK_CANDIDATES,
    labels: { function: FUNCTION_LABELS, topic: TOPIC_LABELS, defense: DEFENSE_LABELS },
  });
