/* =========================================================
 * MEN'S SPA CHAOS - オンライン協力プレイ用サーバー
 *  - 依存パッケージ無し（Node.js 18以上の標準機能だけで動く）
 *  - 静的ファイル配信 + WebSocket(/ws) + 権威型ゲームループ
 * ========================================================= */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
// 公開用セット（server.js / game.js / index.html / package.json を同じ場所に置いた構成）にも対応
const FLAT = fs.existsSync(path.join(__dirname, 'game.js'));
const MSC = require(FLAT ? './game.js' : '../shared/game.js');

const PORT = Number(process.env.PORT) || 3000;
const ROOT = FLAT ? __dirname : path.join(__dirname, '..');
const PUBLIC = FLAT ? __dirname : path.join(ROOT, 'public');
const SAVE_DIR = process.env.SAVE_DIR || path.join(ROOT, 'saves');
const TICK = 1000 / 20;          // シミュレーション 20Hz
const SNAP_EVERY = 2;            // スナップショット 10Hz
const META_EVERY = 10;           // 予約表などは 1秒ごと
const ROOM_TTL = 15 * 60 * 1000; // 全員いなくなってから破棄までの時間
try { fs.mkdirSync(SAVE_DIR, { recursive: true }); } catch (e) { /* 読み取り専用環境 */ }

// ------------------------------------------------------------ 静的ファイル
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.json': 'application/json', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json' };
function serveStatic(req, res) {
  let url = decodeURIComponent((req.url || '/').split('?')[0]);
  if (url === '/health') { res.writeHead(200, { 'Content-Type': 'text/plain' }); res.end('ok ' + rooms.size); return; }
  let file;
  if (FLAT) { // 公開用セットは index.html だけを配信（サーバーのファイルやセーブは見せない）
    if (url === '/' || url === '/index.html') file = path.join(PUBLIC, 'index.html');
    else { res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('not found'); return; }
  } else if (url === '/' || url === '') file = path.join(PUBLIC, 'index.html');
  else if (url.startsWith('/shared/')) file = path.join(ROOT, 'shared', path.basename(url));
  else file = path.join(PUBLIC, path.normalize(url).replace(/^(\.\.[\/\\])+/, ''));
  if (!file.startsWith(ROOT)) { res.writeHead(403); res.end(); return; }
  if (!file) { res.writeHead(404); res.end(); return; }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('not found'); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  });
}
const server = http.createServer(serveStatic);

// ------------------------------------------------------------ WebSocket (RFC6455 最小実装)
const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
class Conn {
  constructor(socket) {
    this.socket = socket; this.buf = Buffer.alloc(0); this.frags = []; this.alive = true; this.open = true;
    this.room = null; this.slot = -1; this.onmessage = null; this.onclose = null;
    socket.setNoDelay(true);
    socket.on('data', (d) => this.onData(d));
    socket.on('close', () => this.closed());
    socket.on('error', () => this.closed());
  }
  onData(d) {
    this.buf = this.buf.length ? Buffer.concat([this.buf, d]) : d;
    for (;;) {
      const b = this.buf;
      if (b.length < 2) return;
      const fin = (b[0] & 0x80) !== 0, op = b[0] & 0x0f, masked = (b[1] & 0x80) !== 0;
      let len = b[1] & 0x7f, off = 2;
      if (len === 126) { if (b.length < 4) return; len = b.readUInt16BE(2); off = 4; }
      else if (len === 127) { if (b.length < 10) return; len = Number(b.readBigUInt64BE(2)); off = 10; }
      if (len > 2 * 1024 * 1024) { this.close(); return; }
      let mask = null;
      if (masked) { if (b.length < off + 4) return; mask = b.subarray(off, off + 4); off += 4; }
      if (b.length < off + len) return;
      const payload = Buffer.from(b.subarray(off, off + len));
      if (mask) for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i & 3];
      this.buf = b.subarray(off + len);
      if (op === 8) { this.close(); return; }
      if (op === 9) { this.frame(10, payload); continue; }
      if (op === 10) { this.alive = true; continue; }
      if (op === 1 || op === 2 || op === 0) {
        this.frags.push(payload);
        if (fin) {
          const msg = Buffer.concat(this.frags).toString('utf8'); this.frags = [];
          this.alive = true;
          if (this.onmessage) { try { this.onmessage(msg); } catch (e) { console.error('message error', e); } }
        }
      }
    }
  }
  frame(op, data) {
    if (!this.open) return;
    const len = data.length; let head;
    if (len < 126) { head = Buffer.alloc(2); head[1] = len; }
    else if (len < 65536) { head = Buffer.alloc(4); head[1] = 126; head.writeUInt16BE(len, 2); }
    else { head = Buffer.alloc(10); head[1] = 127; head.writeBigUInt64BE(BigInt(len), 2); }
    head[0] = 0x80 | op;
    try { this.socket.write(Buffer.concat([head, data])); } catch (e) { this.closed(); }
  }
  send(obj) { this.frame(1, Buffer.from(typeof obj === 'string' ? obj : JSON.stringify(obj))); }
  close() { if (this.open) { try { this.frame(8, Buffer.alloc(0)); this.socket.end(); } catch (e) { /* */ } } this.closed(); }
  closed() { if (!this.open) return; this.open = false; try { this.socket.destroy(); } catch (e) { /* */ } if (this.onclose) this.onclose(); }
}
server.on('upgrade', (req, socket) => {
  if (!(req.url || '').startsWith('/ws') || (req.headers.upgrade || '').toLowerCase() !== 'websocket') { socket.destroy(); return; }
  const key = req.headers['sec-websocket-key'];
  if (!key) { socket.destroy(); return; }
  const accept = crypto.createHash('sha1').update(key + GUID).digest('base64');
  socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + accept + '\r\n\r\n');
  const c = new Conn(socket);
  c.onmessage = (m) => handleMessage(c, m);
  c.onclose = () => handleClose(c);
});
setInterval(() => { // 生存確認 (Renderなどのプロキシでの切断防止)
  for (const r of rooms.values()) for (const c of r.conns.values()) {
    if (!c.alive) { c.close(); continue; }
    c.alive = false; c.frame(9, Buffer.alloc(0));
  }
}, 20000);

// ------------------------------------------------------------ ルーム
const rooms = new Map();
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function newCode() {
  for (;;) {
    let s = ''; for (let i = 0; i < 5; i++) s += CODE_CHARS[crypto.randomInt(CODE_CHARS.length)];
    if (!rooms.has(s) && !fs.existsSync(savePath(s))) return s;
  }
}
const savePath = (code) => path.join(SAVE_DIR, code.replace(/[^A-Z0-9]/g, '') + '.json');
function saveRoom(r) {
  try {
    fs.writeFileSync(savePath(r.code), JSON.stringify({ code: r.code, tokens: [...r.tokens], game: JSON.parse(MSC.serialize(r.g)) }));
    return true;
  } catch (e) { console.error('save failed', e.message); return false; }
}
function loadRoom(code) {
  try {
    const d = JSON.parse(fs.readFileSync(savePath(code), 'utf8'));
    const g = MSC.load(d.game);
    for (const p of g.players) p.conn = false;
    const r = makeRoom(code, g);
    r.tokens = new Map(d.tokens || []);
    return r;
  } catch (e) { return null; }
}
function makeRoom(code, g) {
  const r = { code, g, conns: new Map(), tokens: new Map(), inputs: {}, tick: 0, emptySince: Date.now(), lastPhase: g.phase, saveT: 0 };
  rooms.set(code, r);
  return r;
}
function sendErr(c, m) { c.send({ t: 'err', m }); }
function attach(c, r, name, token, want) {
  const g = r.g;
  let slot = -1;
  if (token && r.tokens.has(token)) {
    const s = r.tokens.get(token);
    if (!r.conns.has(s)) slot = s;
  }
  const resumed = slot >= 0;
  if (slot < 0) {
    // 空いている(切断中の)既存キャラ → 新規キャラ
    const free = g.players.find(p => !r.conns.has(p.slot) && ![...r.tokens.values()].includes(p.slot));
    const freeAny = g.players.find(p => !r.conns.has(p.slot));
    if (g.players.length < 4) slot = MSC.addPlayer(g, name, want).slot;
    else if (free) slot = free.slot;
    else if (freeAny) slot = freeAny.slot;
  }
  if (slot < 0) { sendErr(c, 'ルームが満員です（最大4人）'); return; }
  token = crypto.randomBytes(12).toString('hex');
  for (const [k, v] of r.tokens) if (v === slot) r.tokens.delete(k);
  r.tokens.set(token, slot);
  c.room = r; c.slot = slot;
  r.conns.set(slot, c);
  const p = g.players.find(x => x.slot === slot);
  if (want != null && !resumed) MSC.setChar(g, p, MSC.freeChar(g, +want, slot));
  if (name) p.name = String(name).slice(0, 8);
  MSC.setConnected(g, slot, true);
  r.inputs[slot] = null;
  c.send({ t: 'joined', code: r.code, slot, token, snap: MSC.snapshot(g) });
  console.log(`[${r.code}] slot${slot} ${p.name} joined (${r.conns.size}人)`);
}
function handleMessage(c, raw) {
  let m; try { m = JSON.parse(raw); } catch (e) { return; }
  if (!m || typeof m !== 'object') return;
  const r = c.room;
  switch (m.t) {
    case 'create': {
      if (r) return;
      let g;
      if (false && m.save) { // マルチプレイは常に挑戦モード
        try { g = MSC.load(m.save); for (const p of g.players) p.conn = false; g.mode = 'online'; }
        catch (e) { sendErr(c, 'セーブデータを読み込めませんでした'); return; }
      } else g = MSC.createGame({ players: 0, mode: 'online', challenge: true });
      const room = makeRoom(newCode(), g);
      attach(c, room, m.name, null, m.char);
      saveRoom(room);
      return;
    }
    case 'join': {
      if (r) return;
      const code = String(m.code || '').toUpperCase().trim();
      const room = rooms.get(code) || loadRoom(code);
      if (!room) { sendErr(c, 'ルームが見つかりません: ' + code); return; }
      attach(c, room, m.name, m.token, m.char);
      return;
    }
    case 'in': if (r) r.inputs[c.slot] = m; return;
    case 'cmd': {
      if (!r) return;
      const err = MSC.command(r.g, c.slot, m.c || {});
      if (err) sendErr(c, err);
      return;
    }
    case 'save': {
      if (!r) return;
      const ok = saveRoom(r);
      c.send({ t: 'saved', ok, data: MSC.serialize(r.g) });
      return;
    }
    case 'ping': c.send({ t: 'pong', ts: m.ts }); return;
  }
}
function handleClose(c) {
  const r = c.room; if (!r) return;
  if (r.conns.get(c.slot) === c) {
    r.conns.delete(c.slot);
    r.inputs[c.slot] = null;
    MSC.setConnected(r.g, c.slot, false);
    console.log(`[${r.code}] slot${c.slot} left (${r.conns.size}人)`);
    if (!r.conns.size) { r.emptySince = Date.now(); saveRoom(r); }
  }
}

// ------------------------------------------------------------ ゲームループ
let last = Date.now();
setInterval(() => {
  const now = Date.now(); const dt = Math.min(0.1, (now - last) / 1000); last = now;
  for (const r of rooms.values()) {
    if (!r.conns.size) {
      if (now - r.emptySince > ROOM_TTL) { saveRoom(r); rooms.delete(r.code); console.log(`[${r.code}] closed`); }
      continue; // 誰もいない間は時間を止める
    }
    try { MSC.step(r.g, dt, r.inputs); }
    catch (e) { console.error(`[${r.code}] step error`, e); }
    r.tick++;
    if (r.g.phase !== r.lastPhase) { r.lastPhase = r.g.phase; if (r.g.phase === 'result' || r.g.phase === 'prep') saveRoom(r); }
    if ((r.saveT += dt) > 60) { r.saveT = 0; saveRoom(r); }
    if (r.tick % SNAP_EVERY === 0) {
      const full = r.tick % META_EVERY === 0;
      const s = MSC.snapshot(r.g);
      if (!full) { delete s.reservations; delete s.candidates; delete s.totals; delete s.expD; }
      for (const cu of s.customers) { delete cu.mods; }
      const msg = JSON.stringify({ t: 'snap', full, s, now });
      for (const c of r.conns.values()) c.send(msg);
    }
  }
}, TICK);

process.on('SIGTERM', () => { for (const r of rooms.values()) saveRoom(r); process.exit(0); });
server.listen(PORT, () => console.log(`MEN'S SPA CHAOS server: http://localhost:${PORT}`));
