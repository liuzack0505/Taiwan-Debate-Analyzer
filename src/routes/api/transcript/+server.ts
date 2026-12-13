import type { RequestHandler } from './$types';
import { readBody, respond } from '#lib/server/http.ts';
import { startTranscription } from '#lib/server/transcript/transcription.ts';

export const POST: RequestHandler = ({ request }) =>
  respond(async () => startTranscription((await readBody(request)) || {}), { okStatus: 202 });
