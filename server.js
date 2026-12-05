// Blocky Obby multiplayer server. No packages needed: just Node.
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const PORT = process.env.PORT || 3000, MAXROOM = 30;
const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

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

const rooms = new Map(); let nextId = 1;
function frame(op, payload) {
  const n = payload.length; let h;
  if (n < 126) h = Buffer.from([0x80 | op, n]);
  else { h = Buffer.alloc(4); h[0] = 0x80 | op; h[1] = 126; h.writeUInt16BE(n, 2); }
  return Buffer.concat([h, payload]);
}
const put = (c, buf) => { if (c.sock.writable && !c.sock.destroyed) c.sock.write(buf); };
const sendJSON = (c, o) => put(c, frame(1, Buffer.from(JSON.stringify(o))));
function broadcast(set, o, except) {
  const f = frame(1, Buffer.from(JSON.stringify(o)));
  for (const c of set.values()) if (c !== except) put(c, f);
}
const num = v => Number.isFinite(v) ? Math.max(-1000, Math.min(1000, v)) : 0;
function clean(m) {
  if (!m || typeof m.x !== 'number') return { x: null };
  return { x: num(m.x), y: num(m.y), z: num(m.z), r: num(m.r), m: m.m ? 1 : 0, a: m.a ? 1 : 0,
    c: (m.c | 0) & 0xffffff, n: String(m.n || '').replace(/[^\w \-]/g, '').slice(0, 12) };
}

server.on('upgrade', (req, sock) => {
  const url = new URL(req.url, 'http://x');
  const key = req.headers['sec-websocket-key'];
  if (url.pathname !== '/ws' || !key) { sock.destroy(); return; }
  const room = String(url.searchParams.get('room') || 'lv0').replace(/[^a-z0-9]/gi, '').slice(0, 12) || 'lv0';
  let set = rooms.get(room); if (!set) { set = new Map(); rooms.set(room, set); }
  if (set.size >= MAXROOM) { sock.end('HTTP/1.1 503 Service Unavailable\r\n\r\n'); return; }
  const accept = crypto.createHash('sha1').update(key + GUID).digest('base64');
  sock.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + accept + '\r\n\r\n');
  sock.setNoDelay(true);
  const id = (nextId++).toString(36);
  const c = { id, sock, state: null, last: 0, buf: Buffer.alloc(0), alive: true };
  set.set(id, c);
  sendJSON(c, { t: 'hi', id, n: set.size, peers: [...set.values()].filter(p => p !== c && p.state).map(p => ({ id: p.id, d: p.state })) });
  broadcast(set, { t: 'n', n: set.size }, c);

  let closed = false;
  const cleanup = () => {
    if (closed) return; closed = true;
    set.delete(id);
    if (!set.size) rooms.delete(room);
    else { broadcast(set, { t: 'bye', id }); broadcast(set, { t: 'n', n: set.size }); }
  };
  sock.on('close', cleanup); sock.on('error', () => { sock.destroy(); });

  sock.on('data', d => {
    c.alive = true;
    c.buf = Buffer.concat([c.buf, d]);
    if (c.buf.length > 4096) { sock.destroy(); return; }
    while (c.buf.length >= 2) {
      const b0 = c.buf[0], b1 = c.buf[1], op = b0 & 15, masked = b1 & 128;
      let len = b1 & 127, off = 2;
      if (len === 126) { if (c.buf.length < 4) return; len = c.buf.readUInt16BE(2); off = 4; }
      else if (len === 127) { sock.destroy(); return; }
      if (len > 1024) { sock.destroy(); return; }
      let mask = null;
      if (masked) { if (c.buf.length < off + 4) return; mask = c.buf.slice(off, off + 4); off += 4; }
      if (c.buf.length < off + len) return;
      const p = Buffer.from(c.buf.slice(off, off + len));
      c.buf = c.buf.slice(off + len);
      if (mask) for (let i = 0; i < p.length; i++) p[i] ^= mask[i & 3];
      if (op === 8) { sock.end(frame(8, Buffer.alloc(0))); return; }
      if (op === 9) { put(c, frame(10, p)); continue; }
      if (op !== 1) continue;
      const now = Date.now(); if (now - c.last < 50) continue; c.last = now;
      let m; try { m = JSON.parse(p.toString()); } catch (e) { continue; }
      c.state = clean(m); broadcast(set, { t: 'p', id, d: c.state }, c);
    }
  });
});

setInterval(() => {
  for (const set of rooms.values()) for (const c of set.values()) {
    if (!c.alive) { c.sock.destroy(); continue; }
    c.alive = false; put(c, frame(9, Buffer.alloc(0)));
  }
}, 30000);

server.listen(PORT, () => console.log('Blocky Obby server on port ' + PORT));
