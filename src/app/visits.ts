/** Counts a visit to a public page. The journal never loads this, and its security policy blocks Umami. */
import { UMAMI, visitOf } from '../lib/visit';
import { maySend, quietly, send } from './quiet';

quietly(() => {
  const visit = maySend() ? visitOf(new URL(location.href), document.referrer) : undefined;
  if (visit) send(UMAMI.to, JSON.stringify(visit), { 'Content-Type': 'application/json', 'x-umami-website-id': UMAMI.website, 'x-umami-hostname': visit.payload.hostname });
});
