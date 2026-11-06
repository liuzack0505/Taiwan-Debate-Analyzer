import type { RequestHandler } from './$types';
import { json } from '@sveltejs/kit';
import { isMock, MODEL } from '#lib/server/jev.ts';
import { ANSWERED_LABELS, CONTEXT_BEFORE, DEFENSE_LABELS, FOLLOW_UP_LABELS, FUNCTION_LABELS, LOW_CONFIDENCE, MAX_LINK_CANDIDATES, NON_REPLY_LABELS, SECTION_LABELS, SPEECH_ACT_LABELS, TOPIC_LABELS } from '#lib/server/questions.ts';
import { hasKey, modelName } from '#lib/server/speakers.ts';
import { canSplit, splitModel } from '#lib/server/unit-split.ts';

export const GET: RequestHandler = () =>
  json({
    mode: isMock() ? 'mock' : 'jev',
    speakers: { available: hasKey(), model: hasKey() ? modelName() : null },
    units: { model: canSplit() ? splitModel() : null },
    model: isMock() ? null : MODEL,
    lowConfidence: LOW_CONFIDENCE,
    contextBefore: CONTEXT_BEFORE,
    maxLinkCandidates: MAX_LINK_CANDIDATES,
    labels: { function: FUNCTION_LABELS, topic: TOPIC_LABELS, defense: DEFENSE_LABELS, speechAct: SPEECH_ACT_LABELS, answered: ANSWERED_LABELS, nonReply: NON_REPLY_LABELS, followUp: FOLLOW_UP_LABELS, section: SECTION_LABELS },
  });
