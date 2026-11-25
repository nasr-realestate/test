/* عيلتنا — خادم بسيط: ملفات ثابتة + قاعدة بيانات SQLite + تحديثات فورية. */
'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const ROOT = __dirname;
const DATA_DIR = path.join(ROOT, '.data');
fs.mkdirSync(DATA_DIR, { recursive: true });
const db = new DatabaseSync(path.join(DATA_DIR, 'answers.sqlite'));
db.exec(`
  CREATE TABLE IF NOT EXISTS answers (
    person  TEXT NOT NULL,
    item    TEXT NOT NULL,
    choice  TEXT NOT NULL,
    client  TEXT,
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (person, item)
  );
`);

const allowedPeople = new Set(['tarek', 'adham', 'iman', 'salma']);
const allowedChoices = new Set(['yes', 'no', 'later']);
const clients = new Set();

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

function json(res, status, body) {
  const payload = JSON.stringify(body);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(payload) });
  res.end(payload);
}

function broadcast(event) {
  const line = `data: ${JSON.stringify(event)}\n\n`;
  for (const res of clients) {
    try { res.write(line); } catch (_) { clients.delete(res); }
  }
}

function body(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 4000) { reject(new Error('too large')); req.destroy(); }
    });
    req.on('end', () => {
      try { resolve(raw ? JSON.parse(raw) : {}); } catch (_) { reject(new Error('bad json')); }
    });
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

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const pathname = url.pathname;

  if (req.method === 'GET' && pathname === '/health') {
    return json(res, 200, { ok: true, answers: Number(db.prepare('SELECT COUNT(*) AS n FROM answers').get().n) });
  }

  if (req.method === 'GET' && pathname === '/api/answers') {
    const rows = db.prepare('SELECT person, item, choice, updated_at FROM answers ORDER BY updated_at DESC').all();
    return json(res, 200, rows);
  }

  if (req.method === 'POST' && pathname === '/api/answer') {
    let data;
    try { data = await body(req); } catch (_) { return json(res, 400, { error: 'invalid body' }); }
    const { person, item, choice, client } = data;
    if (!allowedPeople.has(person) || !allowedChoices.has(choice) || typeof item !== 'string' || !item || item.length > 120) {
      return json(res, 400, { error: 'invalid answer' });
    }
    const at = Date.now();
    db.prepare(`INSERT INTO answers (person, item, choice, client, updated_at)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(person, item) DO UPDATE SET choice=excluded.choice, client=excluded.client, updated_at=excluded.updated_at`)
      .run(person, item, choice, String(client || '').slice(0, 40), at);
    broadcast({ type: 'answer', person, item, choice, client: String(client || ''), at });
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
