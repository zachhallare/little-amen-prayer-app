import { reminder } from '../../../server/reminder';

/** Cloudflare Pages runs this for /api/reminder/little-amen.ics */
export const onRequest = ({ request }: { request: Request }) => reminder(request);
