/* عيلتنا — خادم خاص: دخول بكلمة واحدة، قاعدة SQLite، وتحديثات فورية. */
'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');

const ROOT = __dirname;
const DATA_DIR = path.join(ROOT, '.data');
fs.mkdirSync(DATA_DIR, { recursive: true });
const db = new DatabaseSync(path.join(DATA_DIR, 'answers.sqlite'));

db.exec(`
  CREATE TABLE IF NOT EXISTS answers (
    person TEXT NOT NULL,
    item TEXT NOT NULL,
    choice TEXT NOT NULL,
    label TEXT,
    client TEXT,
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (person, item)
  );
  CREATE TABLE IF NOT EXISTS access (id INTEGER PRIMARY KEY CHECK (id = 1), hash TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL);
`);
const cols = db.prepare('PRAGMA table_info(answers)').all().map((c) => c.name);
if (!cols.includes('label')) db.exec('ALTER TABLE answers ADD COLUMN label TEXT');

/* كلمة الدخول: متغير بيئة أو ملف خاص. لا تظهر أبدًا في الواجهة. */
const CODE_FILE = path.join(DATA_DIR, 'access-code.txt');
function hashCode(code) {
  const salt = crypto.randomBytes(16).toString('hex');
  return `${salt}:${crypto.scryptSync(code, salt, 64).toString('hex')}`;
}
function verifyCode(code, stored) {
  if (!stored || !stored.includes(':')) return false;
  const [salt, hex] = stored.split(':');
  const expected = Buffer.from(hex, 'hex');
  const actual = crypto.scryptSync(code, salt, expected.length);
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
}
let storedHash = db.prepare('SELECT hash FROM access WHERE id = 1').get()?.hash;
if (!storedHash || (process.env.FAMILY_CODE && !verifyCode(process.env.FAMILY_CODE, storedHash))) {
  const code = process.env.FAMILY_CODE || crypto.randomBytes(5).toString('base64url').slice(0, 8);
  storedHash = hashCode(code);
  db.prepare('INSERT INTO access (id, hash) VALUES (1, ?) ON CONFLICT(id) DO UPDATE SET hash=excluded.hash').run(storedHash);
  if (!process.env.FAMILY_CODE) {
    fs.writeFileSync(CODE_FILE, code + '\n', { mode: 0o600 });
    console.log('تم إنشاء كلمة دخول جديدة — موجودة في .data/access-code.txt');
  }
}

const allowedPeople = new Set(['tarek', 'adham', 'iman', 'salma']);
const clients = new Set();
const failed = new Map();

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png',
  '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8',
};

function json(res, status, body, headers = {}) {
  const payload = JSON.stringify(body);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(payload), ...headers });
  res.end(payload);
}
function cookies(req) {
  const out = {};
  (req.headers.cookie || '').split(';').forEach((part) => {
    const [k, ...v] = part.trim().split('=');
    if (k) out[k] = decodeURIComponent(v.join('='));
  });
  return out;
}
function authed(req) {
  const token = cookies(req).family_session;
  if (!token) return false;
  const row = db.prepare('SELECT expires_at FROM sessions WHERE token = ?').get(token);
  return !!row && row.expires_at > Date.now();
}
function sessionHeaders(token) {
  return { 'Set-Cookie': `family_session=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${7 * 24 * 3600}` };
}
function broadcast(event) {
  const line = `data: ${JSON.stringify(event)}\n\n`;
  for (const res of clients) { try { res.write(line); } catch (_) { clients.delete(res); } }
}
function body(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => { raw += chunk; if (raw.length > 4000) { reject(new Error('too large')); req.destroy(); } });
    req.on('end', () => { try { resolve(raw ? JSON.parse(raw) : {}); } catch (_) { reject(new Error('bad json')); } });
  });
}
function serveStatic(req, res, pathname) {
  let relative;
  try { relative = decodeURIComponent(pathname).replace(/^\/+/, '') || 'index.html'; }
  catch (_) { return json(res, 400, { error: 'bad path' }); }
  if (relative.split('/').some((part) => part.startsWith('.'))) return json(res, 404, { error: 'not found' });
  const file = path.resolve(ROOT, relative);
  if (!file.startsWith(ROOT + path.sep)) return json(res, 403, { error: 'forbidden' });
  fs.stat(file, (err, stat) => {
    if (err || !stat.isFile()) return json(res, 404, { error: 'not found' });
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
      'Content-Length': stat.size,
      'Cache-Control': path.extname(file) === '.html' ? 'no-cache' : 'public, max-age=3600',
    });
    fs.createReadStream(file).pipe(res);
  });
}

const LOGIN_PAGE = `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>عيلتنا — دخول</title>
<style>*{box-sizing:border-box}body{margin:0;min-height:100svh;display:grid;place-items:center;background:radial-gradient(circle at 20% 10%,#5d3524,transparent 45%),linear-gradient(150deg,#241812,#0f0d0b);color:#fff6e8;font-family:'Segoe UI',Tahoma,sans-serif;padding:20px}
.box{width:min(100%,400px);background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.18);border-radius:26px;padding:34px 24px;text-align:center;backdrop-filter:blur(12px)}
.heart{font-size:3rem}h1{margin:4px 0;font-size:2.4rem}p{margin:0 0 22px;color:#e6cbb4;font-size:.9rem}
input{width:100%;height:52px;border-radius:14px;border:1px solid rgba(255,255,255,.3);background:rgba(255,255,255,.1);color:#fff;font-size:1.1rem;text-align:center;outline:0;letter-spacing:.08em}
input:focus{border-color:#ff9a7d;box-shadow:0 0 0 3px rgba(255,154,125,.18)}
button{width:100%;height:52px;margin-top:12px;border:0;border-radius:14px;background:linear-gradient(135deg,#e08a5a,#c26040);color:#fff;font-size:1rem;font-weight:800;cursor:pointer}
small{display:block;margin-top:16px;color:#bfa994;font-size:.72rem}</style></head><body>
<div class="box"><div class="heart">❤️</div><h1>عيلتنا</h1><p>الصفحة دي لينا لوحدنا.. اكتب كلمة الدخول عشان تفتح.</p>
<form id="f"><input id="code" type="password" autocomplete="current-password" placeholder="كلمة الدخول" required autofocus><button type="submit">افتح العيلة 😍</button></form>
<small>من غير كلمة مش هتفتح الصور.</small></div>
<script>document.getElementById('f').addEventListener('submit',async e=>{e.preventDefault();const r=await fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code:document.getElementById('code').value})});if(r.ok)location.href='/';else{const i=document.getElementById('code');i.value='';i.placeholder='غلط، حاول تاني';i.focus();}});</script></body></html>`;

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const pathname = url.pathname;
  const ip = req.socket.remoteAddress || '?';

  if (req.method === 'GET' && pathname === '/health') {
    return json(res, 200, { ok: true, answers: Number(db.prepare('SELECT COUNT(*) AS n FROM answers').get().n) });
  }
  if (req.method === 'GET' && pathname === '/login') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    return res.end(LOGIN_PAGE);
  }
  if (req.method === 'POST' && pathname === '/api/login') {
    const rec = failed.get(ip) || { n: 0, until: 0 };
    if (rec.until > Date.now()) return json(res, 429, { error: 'حاول بعد قليل' });
    let data; try { data = await body(req); } catch (_) { return json(res, 400, { error: 'invalid' }); }
    if (!verifyCode(String(data.code || ''), storedHash)) {
      rec.n += 1; if (rec.n >= 5) { rec.until = Date.now() + 30000; rec.n = 0; }
      failed.set(ip, rec);
      return json(res, 401, { error: 'كلمة غلط' });
    }
    failed.delete(ip);
    const token = crypto.randomBytes(24).toString('hex');
    const now = Date.now();
    db.prepare('INSERT INTO sessions (token, created_at, expires_at) VALUES (?, ?, ?)').run(token, now, now + 7 * 24 * 3600 * 1000);
    return json(res, 200, { ok: true }, sessionHeaders(token));
  }
  if (req.method === 'POST' && pathname === '/api/logout') {
    const token = cookies(req).family_session;
    if (token) db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    return json(res, 200, { ok: true }, { 'Set-Cookie': 'family_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0' });
  }

  if (!authed(req)) {
    if (pathname.startsWith('/api/') || pathname === '/api/stream') return json(res, 401, { error: 'login required' });
    res.writeHead(302, { Location: '/login' });
    return res.end();
  }

  if (req.method === 'GET' && pathname === '/api/answers') {
    const rows = db.prepare('SELECT person, item, choice, label, updated_at FROM answers ORDER BY updated_at DESC').all();
    return json(res, 200, rows);
  }
  if (req.method === 'POST' && pathname === '/api/answer') {
    let data; try { data = await body(req); } catch (_) { return json(res, 400, { error: 'invalid body' }); }
    const { person, item, choice, label, client } = data;
    if (!allowedPeople.has(person) || typeof item !== 'string' || !item || item.length > 120 ||
        typeof choice !== 'string' || !choice || choice.length > 120) {
      return json(res, 400, { error: 'invalid answer' });
    }
    const at = Date.now();
    db.prepare(`INSERT INTO answers (person, item, choice, label, client, updated_at) VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(person, item) DO UPDATE SET choice=excluded.choice, label=excluded.label, client=excluded.client, updated_at=excluded.updated_at`)
      .run(person, item, choice, String(label || '').slice(0, 120), String(client || '').slice(0, 40), at);
    broadcast({ type: 'answer', person, item, choice, label: String(label || ''), client: String(client || ''), at });
    return json(res, 200, { ok: true });
  }
  if (req.method === 'GET' && pathname === '/api/stream') {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    res.write(': connected\n\n');
    clients.add(res);
    const ping = setInterval(() => { try { res.write(': ping\n\n'); } catch (_) {} }, 25000);
    req.on('close', () => { clearInterval(ping); clients.delete(res); });
    return;
  }
  if (req.method === 'GET' || req.method === 'HEAD') return serveStatic(req, res, pathname);
  return json(res, 405, { error: 'method not allowed' });
});

const port = Number(process.env.PORT || 8000);
server.listen(port, '0.0.0.0', () => console.log(`عيلتنا جاهز على http://0.0.0.0:${port}`));
