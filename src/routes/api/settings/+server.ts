import type { RequestHandler } from './$types';
import { readBody, respond } from '#lib/server/http.ts';
import { publicSettings, saveSettings } from '#lib/server/settings.ts';

export const GET: RequestHandler = () => respond(() => publicSettings());
export const PUT: RequestHandler = ({ request }) => respond(async () => saveSettings(await readBody(request)));
