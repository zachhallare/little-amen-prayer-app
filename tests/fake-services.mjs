// A stand-in for Google's sign-in, Cloudflare's bot check and Resend, for tests only. Google says yes to everyone.
import { createServer } from 'node:http';
const port = Number(process.env.PORT), sent = [];
createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${port}`);
  const answer = (status, body) => res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(body));
  const asked = async () => JSON.parse(Buffer.concat(await req.toArray()).toString());
  if (url.pathname === '/auth') {
    const back = new URL(url.searchParams.get('redirect_uri'));
    back.searchParams.set('state', url.searchParams.get('state'));
    back.searchParams.set('code', 'good');
    res.writeHead(302, { Location: String(back) }).end();
  } else if (url.pathname === '/siteverify') {
    // The second is what Cloudflare's own test key gives.
    const person = ['good', 'XXXX.DUMMY.TOKEN.XXXX'].includes((await asked()).response);
    answer(200, person ? { success: true, hostname: 'localhost', action: 'feedback' } : { success: false });
  } else if (url.pathname === '/emails') {
    const mail = await asked();
    if (mail.text.includes('Resend is down')) return answer(500, {});
    sent.push(mail);
    answer(200, { id: String(sent.length) });
  } else if (url.pathname === '/sent') answer(200, sent);
  else answer(200, { access_token: 'pass', refresh_token: 'long-lived', expires_in: 3600, scope: 'https://www.googleapis.com/auth/drive.appdata' });
}).listen(port, '127.0.0.1');
