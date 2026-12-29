import { google, type Env } from '../../../server/google';

/** Cloudflare Pages runs this for /api/google/... */
export const onRequest = ({ request, env }: { request: Request; env: Env }) => google(request, env);
