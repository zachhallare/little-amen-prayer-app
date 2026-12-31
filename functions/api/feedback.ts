import { feedback, type Env } from '../../server/feedback';

/** Cloudflare Pages runs this for /api/feedback */
export const onRequest = ({ request, env }: { request: Request; env: Env }) => feedback(request, env);
