// Tiny multiplayer relay + static host for Blocky Obby. One room per level.
const http = require('http'), fs = require('fs'), path = require('path');
const { WebSocketServer } = require('ws');
const PORT = process.env.PORT || 3000, MAXROOM = 30;
const server = http.createServer((req, res) => {
  const u = (req.url || '/').split('?')[0];
  if (u === '/health') { res.end('ok'); return; }
  if (u !== '/' && u !== '/index.html') { res.writeHead(404); res.end('Not found'); return; }
  fs.readFile(path.join(__dirname, 'index.html'), (e, d) => {
    if (e) { res.writeHead(500); res.end('Missing index.html'); return; }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' });
    res.end(d);
  });
});
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 1024 });
const rooms = new Map(); let nextId = 1;
const send = (ws, o) => { if (ws.readyState === 1) ws.send(JSON.stringify(o)); };
const broadcast = (set, o, except) => { const s = JSON.stringify(o); for (const c of set.values()) if (c !== except && c.readyState === 1) c.send(s); };
const num = v => Number.isFinite(v) ? Math.max(-1000, Math.min(1000, v)) : 0;
function clean(m) {
  if (!m || typeof m.x !== 'number') return { x: null };
  return { x: num(m.x), y: num(m.y), z: num(m.z), r: num(m.r), m: m.m ? 1 : 0, a: m.a ? 1 : 0,
    c: (m.c | 0) & 0xffffff, n: String(m.n || '').replace(/[^\w \-]/g, '').slice(0, 12) };
}
wss.on('connection', (ws, req) => {
  const q = new URL(req.url, 'http://x').searchParams;
  const room = String(q.get('room') || 'lv0').replace(/[^a-z0-9]/gi, '').slice(0, 12) || 'lv0';
  let set = rooms.get(room); if (!set) { set = new Map(); rooms.set(room, set); }
  if (set.size >= MAXROOM) { ws.close(1013, 'room full'); return; }
  const id = (nextId++).toString(36); ws.last = 0; ws.state = null; ws.dead = false; set.set(id, ws);
  ws.on('pong', () => { ws.dead = false; });
  send(ws, { t: 'hi', id, n: set.size, peers: [...set.entries()].filter(([k, c]) => c !== ws && c.state).map(([k, c]) => ({ id: k, d: c.state })) });
  broadcast(set, { t: 'n', n: set.size }, ws);
  ws.on('message', buf => {
    const now = Date.now(); if (now - ws.last < 50) return; ws.last = now;
    let m; try { m = JSON.parse(buf.toString()); } catch (e) { return; }
    ws.state = clean(m); broadcast(set, { t: 'p', id, d: ws.state }, ws);
  });
  ws.on('close', () => {
    set.delete(id);
    if (!set.size) rooms.delete(room); else { broadcast(set, { t: 'bye', id }); broadcast(set, { t: 'n', n: set.size }); }
  });
  ws.on('error', () => {});
});
setInterval(() => { for (const set of rooms.values()) for (const c of set.values()) { if (c.dead) { c.terminate(); continue; } c.dead = true; try { c.ping(); } catch (e) {} } }, 30000);
server.listen(PORT, () => console.log('Blocky Obby server on port ' + PORT));
