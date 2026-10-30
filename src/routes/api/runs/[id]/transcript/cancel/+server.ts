import type { RequestHandler } from './$types';
import { respond } from '#lib/server/http.ts';
import { cancelTranscription } from '#lib/server/transcription.ts';

export const POST: RequestHandler = ({ params }) =>
  respond(() => {
    cancelTranscription(params.id);
    return { cancelling: true };
  }, { okStatus: 202 });
