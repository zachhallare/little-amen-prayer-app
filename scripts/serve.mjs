// Serves dist/ with the same headers as Cloudflare Pages, so tests run under the real security policy.
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, resolve, sep } from 'node:path';
import { SERVICES, feedback } from '../server/feedback.ts';
import { GOOGLE, google } from '../server/google.ts';
import { reminder } from '../server/reminder.ts';

const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain', '.xml': 'application/xml' };
const rules = readFileSync('dist/_headers', 'utf8').split(/\r?\n(?=\/)/).map((block) => {
  const [path, ...lines] = block.split(/\r?\n/).filter((l) => l.trim() && !l.startsWith('#')).map((l) => l.trim());
  return { path, lines };
});
/** As Cloudflare does it: every rule that fits, in order. "! Name" takes a header away again. */
function headersFor(path) {
  const all = {};
  for (const rule of rules) {
    if (rule.path.endsWith('*') ? !path.startsWith(rule.path.slice(0, -1)) : path !== rule.path) continue;
    for (const line of rule.lines) {
      const at = line.indexOf(':'), name = line.slice(0, at);
      if (line.startsWith('!')) delete all[line.slice(1).trim()];
      else all[name] = (name in all ? `${all[name]}, ` : '') + line.slice(at + 1).trim();
    }
  }
  return all;
}
const root = resolve('dist');
const port = Number(process.env.PORT ?? 4173);
// Settings come from .dev.vars, as with Cloudflare's own tools. FAKE_SERVICES points sign-in and feedback at a stand-in for tests.
if (existsSync('.dev.vars')) process.loadEnvFile('.dev.vars');
const fake = process.env.FAKE_SERVICES;
const endpoints = fake ? { auth: `${fake}/auth`, token: `${fake}/token`, revoke: `${fake}/revoke` } : GOOGLE;
const services = fake ? { verify: `${fake}/siteverify`, send: `${fake}/emails` } : SERVICES;
// A stand-in for the counter in Cloudflare KV. It lasts as long as this server runs.
const kept = new Map(), FEEDBACK_ATTEMPTS = { get: async (key) => kept.get(key) ?? null, put: async (key, value) => { kept.set(key, value); } };
createServer(async (req, res) => {
  if (req.url.startsWith('/api/')) {
    const body = Buffer.concat(await req.toArray());
    const asked = new Request(`http://localhost:${port}${req.url}`, { method: req.method, ...(body.length && { body }), headers: Object.entries(req.headers).map(([k, v]) => [k, String(v)]) });
    const answer = req.url.startsWith('/api/google/') ? await google(asked, process.env, endpoints) : req.url.startsWith('/api/reminder/') ? reminder(asked) : req.url === '/api/feedback' ? await feedback(asked, { ...process.env, FEEDBACK_ATTEMPTS }, services) : new Response(null, { status: 404 });
    res.writeHead(answer.status, { ...Object.fromEntries(answer.headers), 'Set-Cookie': answer.headers.getSetCookie() });
    return res.end(await answer.text());
  }

  // Nothing outside dist/ is ever read, however the address is written.
  let file = root;
  try { file = resolve(root, `.${sep}${decodeURIComponent(new URL(req.url, 'http://x').pathname)}`); } catch { file = join(root, 'not-an-address'); }
  if (file !== root && !file.startsWith(root + sep)) file = join(root, 'not-an-address');
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
  const found = existsSync(file), headers = headersFor(new URL(req.url, 'http://x').pathname);
  if (!found) file = 'dist/404.html';
  res.writeHead(found ? 200 : 404, { ...headers, 'Content-Type': types[extname(file)] ?? 'application/octet-stream' });
  res.end(readFileSync(file));
}).listen(port, '127.0.0.1', () => console.log(`http://localhost:${port}`));
