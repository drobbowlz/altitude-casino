// Altitude Casino multiplayer server.
// One process holds every table in memory. The same rules engine and table host the app uses for solo play
// deal every card here, so a player's own computer never decides an outcome.
'use strict';
const http = require('http');
const { WebSocketServer } = require('ws');
const Host = require('../src/host.js');

const PORT = +process.env.PORT || 8787;
const PROTOCOL = 2;
const lobby = new Host.Lobby(Host.realClock, { maxTables: 300 });
const started = Date.now();

const server = http.createServer((req, res) => {
  const url = req.url.split('?')[0];
  const h = { 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' };
  if (url === '/health') { res.writeHead(200, { ...h, 'Content-Type': 'text/plain' }); return res.end('ok'); }
  if (url === '/tables') { res.writeHead(200, { ...h, 'Content-Type': 'application/json' }); return res.end(JSON.stringify(lobby.list())); }
  if (url === '/' || url === '/status') {
    res.writeHead(200, { ...h, 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ name: 'Altitude Casino server', protocol: PROTOCOL, tables: lobby.tables.size, players: lobby.conns.size, upSeconds: Math.round((Date.now() - started) / 1000) }));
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
      if (m.v !== PROTOCOL) { send({ t: 'error', fatal: true, msg: 'Your casino is out of date. Restart it to update.' }); return ws.close(); }
      const r = lobby.hello(m, send);
      if (r.err) { send({ t: 'error', fatal: true, msg: r.err }); return ws.close(); }
      pid = r.pid; clearTimeout(helloTimer); return;
    }
    try { lobby.handle(pid, m); } catch (e) { console.error('handle', e); send({ t: 'error', msg: 'Something went wrong at the table.' }); }
  });
  ws.on('close', () => { clearTimeout(helloTimer); if (pid) lobby.disconnect(pid, send); });
  ws.on('error', () => {});
});

// drop dead connections, close empty tables
setInterval(() => { for (const ws of wss.clients) { if (!ws.isAlive) { ws.terminate(); continue; } ws.isAlive = false; ws.ping(); } }, 25000);
setInterval(() => lobby.sweep(), 30000);
server.listen(PORT, () => console.log(`Altitude Casino server on :${PORT}`));
process.on('SIGTERM', () => { server.close(); process.exit(0); });
