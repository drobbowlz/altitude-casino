// Altitude Casino multiplayer server.
// One process holds every table in memory. The same rules engine and table host the app uses for solo play
// deal every card here, so a player's own computer never decides an outcome.
'use strict';
const http = require('http');
const { WebSocketServer } = require('ws');
const Host = require('../src/host.js');

const PORT = +process.env.PORT || 8787;
const PROTOCOL = 4;
// The developer console signs in with a secret key. Only its SHA-256 fingerprint is kept here (or set ADMIN_KEY_HASH on
// Render to use another key); the key itself lives only in Danny's developer tool.
const ADMIN_HASHES = process.env.ADMIN_KEY_HASH ? [process.env.ADMIN_KEY_HASH] : ['83a3bcc2da5d7a237528f57de155f4ea1a97872373debcd50fad23113b1bbe83', '2130d14e96b1c0e2ccde4eb79b5bc100a67c0770c00ebb2db3258e2eee067101'];
const crypto = require('crypto');
const checkAdmin = key => { const h = Buffer.from(crypto.createHash('sha256').update(String(key)).digest('hex')); return ADMIN_HASHES.some(a => a.length === h.length && crypto.timingSafeEqual(Buffer.from(a), h)); };
// Cosmic cosmetics are gifts, signed for one player. The signing key is worked out from the developer key when Danny signs in (it is never
// stored); this is its public half, which can only check a signature. A restart changes nothing: players carry their signed gifts.
const GIFT_PUB = crypto.createPublicKey({ key: Buffer.from(process.env.GIFT_PUB || 'MCowBQYDK2VwAyEAOIo6mgTr/LcSqJ8D0H4/GCF7mFALexWUSU6aXLh98P0=', 'base64'), format: 'der', type: 'spki' });
const giftKey = key => { const seed = crypto.createHash('sha256').update('altitude-gifts:' + key).digest(), k = crypto.createPrivateKey({ key: Buffer.concat([Buffer.from('302e020100300506032b657004220420', 'hex'), seed]), format: 'der', type: 'pkcs8' }); return crypto.createPublicKey(k).export({ format: 'der', type: 'spki' }).equals(GIFT_PUB.export({ format: 'der', type: 'spki' })) ? k : null; };
const lobby = new Host.Lobby(Host.realClock, { maxTables: 300, checkAdmin,
  signGift: key => { const k = giftKey(key); return k ? txt => crypto.sign(null, Buffer.from(txt), k).toString('base64url') : null; },
  checkGift: (txt, sig) => { try { return sig.length < 120 && crypto.verify(null, Buffer.from(txt), GIFT_PUB, Buffer.from(sig, 'base64url')); } catch (e) { return false; } },
  info: () => ({ version: VERSION, up: Math.round((Date.now() - started) / 1000), mem: Math.round(process.memoryUsage().rss / 1048576), node: process.version }) });
const started = Date.now();

// The phone and browser version of the casino (built into server/public by build.py). Every page load checks with the
// server (no-cache + ETag), so players always get the newest version; their saves stay in their own browser.
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const PUB = path.join(__dirname, 'public'), TYPES = { '.html': 'text/html; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.webp': 'image/webp', '.js': 'text/javascript; charset=utf-8' };
const FILES = new Map(), sub = d => fs.existsSync(path.join(PUB, d)) ? fs.readdirSync(path.join(PUB, d)).map(f => d + '/' + f) : [];
// the page, its pictures (art/: named by content, so they never change and are kept for a year) and 4K pictures for big screens
const pubFiles = (fs.existsSync(PUB) ? fs.readdirSync(PUB) : []).filter(f => f !== 'img4k' && f !== 'art').concat(sub('art'), sub('img4k'));
for (const f of pubFiles) {
  if (!fs.statSync(path.join(PUB, f)).isFile()) continue;
  let body = fs.readFileSync(path.join(PUB, f)); const type = TYPES[path.extname(f)]; if (!type) continue;
  // A playtest server (PLAYTEST=1 on its host) turns on the test tools in the page it serves
  if (process.env.PLAYTEST && f === 'index.html') body = Buffer.from(body.toString('utf8').replace('window.__WEB=true;', 'window.__WEB=true;window.__PLAYTEST=true;'));
  FILES.set('/' + f, { body, gz: /html|json|manifest|javascript/.test(type) ? zlib.gzipSync(body, { level: 9 }) : null, type, etag: '"' + crypto.createHash('sha1').update(body).digest('hex').slice(0, 16) + '"' });
}
let DEV_JS = null, devFails = 0; try { DEV_JS = zlib.gzipSync(fs.readFileSync(path.join(__dirname, 'dev.js')), { level: 9 }); } catch (e) { /* not built */ }
setInterval(() => { devFails = 0; }, 3600e3).unref();
let VERSION = ''; try { VERSION = JSON.parse(fs.readFileSync(path.join(PUB, 'version.json'), 'utf8')).version; } catch (e) { /* no web build */ }

const server = http.createServer((req, res) => {
  const url = req.url.split('?')[0];
  const h = { 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' };
  if (url === '/health') { res.writeHead(200, { ...h, 'Content-Type': 'text/plain' }); return res.end('ok'); }
  if (url === '/tables') { res.writeHead(200, { ...h, 'Content-Type': 'application/json' }); return res.end(JSON.stringify(lobby.list())); }
  // Danny's dev panel: the page asks for it with the developer key, and nobody else is told that it exists
  if (url === '/dev.js') { const k = String(req.headers['x-dev-key'] || ''); if (!DEV_JS || !k || devFails > 200 || !checkAdmin(k)) { if (k) devFails++; res.writeHead(404, h); return res.end(); } res.writeHead(200, { ...h, 'Content-Type': 'text/javascript; charset=utf-8', 'Content-Encoding': 'gzip' }); return res.end(DEV_JS); }
  const f = FILES.get(url === '/' || url === '/play' ? '/index.html' : url);
  if (f && (req.method === 'GET' || req.method === 'HEAD')) {
    const hd = { 'Content-Type': f.type, 'Cache-Control': url.startsWith('/art/') ? 'public, max-age=31536000, immutable' : 'no-cache', ETag: f.etag, Vary: 'Accept-Encoding' };
    if (req.headers['if-none-match'] === f.etag) { res.writeHead(304, hd); return res.end(); }
    const gz = f.gz && /\bgzip\b/.test(req.headers['accept-encoding'] || '');
    res.writeHead(200, Object.assign(hd, gz ? { 'Content-Encoding': 'gzip' } : {}, { 'Content-Length': (gz ? f.gz : f.body).length }));
    return res.end(req.method === 'HEAD' ? undefined : gz ? f.gz : f.body);
  }
  if (url === '/status' || (url === '/' && !FILES.size)) {
    res.writeHead(200, { ...h, 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ name: 'Altitude Casino server', protocol: PROTOCOL, tables: lobby.tables.size, players: lobby.conns.size, version: VERSION, upSeconds: Math.round((Date.now() - started) / 1000) }));
  }
  res.writeHead(404, h); res.end();
});

const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 8 * 1024 });
wss.on('connection', ws => {
  let pid = null, tokens = 40, last = Date.now();
  ws.isAlive = true;
  const send = msg => { if (ws.readyState === 1) ws.send(JSON.stringify(msg)); };
  const helloTimer = setTimeout(() => { if (!pid) ws.close(4000, 'hello timeout'); }, 10000);
  ws.on('pong', () => { ws.isAlive = true; });
  ws.on('message', raw => {
    // rate limit: refill 8 messages a second, burst of 40
    const now = Date.now(); tokens = Math.min(40, tokens + (now - last) * 0.008); last = now;
    if (tokens < 1) { send({ t: 'error', msg: 'Slow down a little.' }); return; }
    tokens--;
    let m; try { m = JSON.parse(raw); } catch (e) { return; }
    if (!m || typeof m !== 'object') return;
    if (!pid) {
      if (m.t !== 'hello') return;
      if (m.v !== PROTOCOL && !/^devconsole/.test(String(m.pid))) { // Danny's own program speaks to every version of the server
        send({ t: 'server', version: VERSION }); send({ t: 'error', fatal: true, msg: 'Your casino is out of date. Refresh the page, or restart the app, to update.' }); return ws.close(); }
      const r = lobby.hello(m, send);
      if (r.err) { send({ t: 'error', fatal: true, msg: r.err }); return ws.close(); }
      pid = r.pid; clearTimeout(helloTimer); send({ t: 'server', version: VERSION }); return;
    }
    try { lobby.handle(pid, m); } catch (e) { console.error('handle', e); lobby.addOops('Server: ' + (e && e.message), String(e && e.stack).split('\n')[1] || '', VERSION); send({ t: 'error', msg: 'Something went wrong at the table.' }); }
  });
  ws.on('close', () => { clearTimeout(helloTimer); if (pid) lobby.disconnect(pid, send); });
  ws.on('error', () => {});
});

// drop dead connections, close empty tables
setInterval(() => { for (const ws of wss.clients) { if (!ws.isAlive) { ws.terminate(); continue; } ws.isAlive = false; ws.ping(); } }, 25000);
setInterval(() => lobby.sweep(), 30000);
server.listen(PORT, () => console.log(`Altitude Casino server on :${PORT}`));
process.on('SIGTERM', () => { server.close(); process.exit(0); });
