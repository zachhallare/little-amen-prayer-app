// Serves dist/ with the same headers as Cloudflare Pages, so tests run under the real security policy.
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { GOOGLE, google } from '../server/google.ts';
import { reminder } from '../server/reminder.ts';

const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain', '.xml': 'application/xml' };
const headers = Object.fromEntries(
  readFileSync('dist/_headers', 'utf8').split(/\n(?=\/)/)[0].split('\n').slice(1).filter((l) => l.includes(':'))
    .map((l) => [l.slice(0, l.indexOf(':')).trim(), l.slice(l.indexOf(':') + 1).trim()]),
);
const port = Number(process.env.PORT ?? 4173);
// Settings for signing in come from .dev.vars, as with Cloudflare's own tools. FAKE_GOOGLE points sign-in at a stand-in for tests.
if (existsSync('.dev.vars')) process.loadEnvFile('.dev.vars');
const fake = process.env.FAKE_GOOGLE;
const endpoints = fake ? { auth: `${fake}/auth`, token: `${fake}/token`, revoke: `${fake}/revoke` } : GOOGLE;
createServer(async (req, res) => {
  if (req.url.startsWith('/api/')) {
    const asked = new Request(`http://localhost:${port}${req.url}`, { method: req.method, headers: Object.entries(req.headers).map(([k, v]) => [k, String(v)]) });
    const answer = req.url.startsWith('/api/google/') ? await google(asked, process.env, endpoints) : req.url.startsWith('/api/reminder/') ? reminder(asked) : new Response(null, { status: 404 });
    res.writeHead(answer.status, { ...Object.fromEntries(answer.headers), 'Set-Cookie': answer.headers.getSetCookie() });
    return res.end(await answer.text());
  }

  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^([/\\]*\.\.)+/, '');
  let file = join('dist', path);
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
  const found = existsSync(file);
  if (!found) file = 'dist/404.html';
  res.writeHead(found ? 200 : 404, { ...headers, 'Content-Type': types[extname(file)] ?? 'application/octet-stream' });
  res.end(readFileSync(file));
}).listen(port, '127.0.0.1', () => console.log(`http://localhost:${port}`));
