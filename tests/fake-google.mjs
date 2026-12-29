// A stand-in for Google's sign-in pages, for tests only. It says yes to everyone.
import { createServer } from 'node:http';
const port = Number(process.env.PORT);
createServer((req, res) => {
  const url = new URL(req.url, `http://localhost:${port}`);
  if (url.pathname === '/auth') {
    const back = new URL(url.searchParams.get('redirect_uri'));
    back.searchParams.set('state', url.searchParams.get('state'));
    back.searchParams.set('code', 'good');
    res.writeHead(302, { Location: String(back) }).end();
  } else {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ access_token: 'pass', refresh_token: 'long-lived', expires_in: 3600, scope: 'https://www.googleapis.com/auth/drive.appdata' }));
  }
}).listen(port, '127.0.0.1');
