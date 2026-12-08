/* =========================================================
 * MEN'S SPA CHAOS - 共通ゲームロジック
 * サーバー(Node.js)とブラウザ(ローカルプレイ)の両方で動く。
 * 描画には一切依存しない。
 * ========================================================= */
(function (root) {
'use strict';

// ---------------------------------------------------------------- 定数
const W = 36, H = 24;
const STREET_Z = 20;            // z>=20 は道路
const CLOCK_RATE = 2;           // ゲーム内分 / 実秒
const DAY_MIN = 720;            // 13:00 → 25:00（深夜1時）
const OPEN_HOUR = 13;
const LAST_ENTRY = 680;         // 24:20 以降は飛び込み無し
const TREAT_RATE = 0.4;         // コース1分あたりの実秒
const RANGE = 0.8;              // 作業できる距離
const P_SPEED = 4.3;
const SAVE_VERSION = 3;

const ZONES = [
  { id: 'K4', name: '廊下', x0: 1, z0: 9, x1: 5, z1: 10, stage: 4, kind: 'corr' },
  { id: 'K3a', name: '廊下', x0: 6, z0: 9, x1: 11, z1: 10, stage: 3, kind: 'corr' },
  { id: 'K1', name: '廊下', x0: 12, z0: 9, x1: 20, z1: 10, stage: 1, kind: 'corr' },
  { id: 'K2', name: '廊下', x0: 21, z0: 9, x1: 30, z1: 10, stage: 2, kind: 'corr' },
  { id: 'K3b', name: '廊下', x0: 31, z0: 9, x1: 34, z1: 10, stage: 3, kind: 'corr' },
  { id: 'P', name: 'VIPルーム', x0: 1, z0: 1, x1: 5, z1: 7, stage: 4, kind: 'vip' },
  { id: 'X', name: '施術室3', x0: 7, z0: 1, x1: 10, z1: 7, stage: 3, kind: 'treat' },
  { id: 'T', name: '施術室1', x0: 12, z0: 1, x1: 15, z1: 7, stage: 1, kind: 'treat' },
  { id: 'B', name: 'バックヤード', x0: 17, z0: 1, x1: 20, z1: 7, stage: 1, kind: 'back' },
  { id: 'U', name: '施術室2', x0: 22, z0: 1, x1: 25, z1: 7, stage: 2, kind: 'treat' },
  { id: 'WL', name: '洗濯室', x0: 27, z0: 1, x1: 30, z1: 7, stage: 2, kind: 'laundry' },
  { id: 'Y', name: '施術室4', x0: 32, z0: 1, x1: 34, z1: 7, stage: 3, kind: 'treat' },
  { id: 'Q', name: '高級ラウンジ', x0: 1, z0: 12, x1: 5, z1: 18, stage: 4, kind: 'lounge' },
  { id: 'R', name: '待合室', x0: 7, z0: 12, x1: 10, z1: 18, stage: 2, kind: 'wait' },
  { id: 'L', name: '受付ロビー', x0: 12, z0: 12, x1: 20, z1: 18, stage: 1, kind: 'lobby' },
  { id: 'S', name: '浴室・トイレ', x0: 22, z0: 12, x1: 25, z1: 18, stage: 2, kind: 'bath' },
  { id: 'F', name: '休憩ラウンジ', x0: 27, z0: 12, x1: 30, z1: 18, stage: 3, kind: 'staff' },
  { id: 'G', name: '送迎ガレージ', x0: 32, z0: 12, x1: 34, z1: 18, stage: 3, kind: 'garage' },
];
// [x, z, 解放段階]
const DOORS = [
  [15, 19, 1], [16, 19, 1],
  [14, 11, 1], [15, 11, 1], [16, 11, 1], [17, 11, 1], [18, 11, 1],
  [13, 8, 1], [14, 8, 1], [18, 8, 1], [19, 8, 1],
  [23, 8, 2], [24, 8, 2], [28, 8, 2], [29, 8, 2], [23, 11, 2], [24, 11, 2],
  [11, 14, 2], [11, 15, 2], [11, 16, 2],
  [8, 11, 3], [9, 11, 3], [8, 8, 3], [9, 8, 3], [28, 11, 3], [29, 11, 3], [33, 11, 3], [33, 8, 3],
  [32, 19, 3], [33, 19, 3], [34, 19, 3],
  [3, 8, 4], [4, 8, 4], [3, 11, 4], [4, 11, 4], [6, 14, 4], [6, 15, 4], [6, 16, 4],
];
const ENTRANCE = { x: 16, z: 19.5 };
const STREET_SPAWNS = [{ x: 0.6, z: 20.5 }, { x: 35.4, z: 20.5 }];
const PICKUP_POINTS = {
  station: { x: 2.0, z: 22.4, name: '駅' },
  hotel: { x: 29.0, z: 22.6, name: 'ホテル' },
};
const CAR_SPOTS = [
  { x: 21.5, z: 21.8, stage: 1, ry: Math.PI / 2 },
  { x: 25.0, z: 21.8, stage: 1, ry: Math.PI / 2 },
  { x: 33.5, z: 13.6, stage: 3, ry: 0 },
  { x: 33.5, z: 16.4, stage: 3, ry: 0 },
];
// 客が並ぶ場所の予約タイル（家具の配置禁止）
const RESERVED_TILES = [[14, 14], [14, 15], [14, 16], [14, 17], [14, 18], [13, 14], [13, 15], [13, 16], [13, 17], [13, 18], [18, 14], [18, 15], [18, 16], [18, 17], [18, 18], [15, 18], [16, 18]];

const STAGES = [
  null,
  { name: '小規模店舗', cost: 0, rep: 0, rent: 8000 },
  { name: '中規模店舗', cost: 120000, rep: 2.6, rent: 20000, desc: '施術室2・浴室・洗濯室・待合室を増設。プレミアムコース、指名客・クレーマーが来店。' },
  { name: '大型店舗', cost: 320000, rep: 3.0, rent: 42000, desc: '施術室3・4・大型受付・休憩ラウンジ・送迎ガレージ。VIP客が来店。' },
  { name: '高級大型店', cost: 750000, rep: 3.5, rent: 80000, desc: 'VIPルーム・高級ラウンジ・高級内装。VIPロイヤルコース解放、送迎車1台プレゼント。' },
];

// 設備定義  buy:購入可能 move:移動可能
const ST = {
  desk: { name: '受付カウンター', w: 2, h: 1 },
  phone: { name: '電話', w: 1, h: 1 },
  register: { name: 'レジ', w: 1, h: 1 },
  pc: { name: '受付PC', w: 1, h: 1, price: 15000, upkeep: 500, buy: true, move: true, desc: 'ネット予約の確認。受付の近く(3マス)に置くとチェックインが速くなる' },
  bed: { name: '施術ベッド', w: 1, h: 2, price: 30000, upkeep: 1500, buy: true, move: true, desc: '施術できる人数が増える。来店客も増える' },
  sofa: { name: '待合ソファ', w: 2, h: 1, price: 10000, upkeep: 300, buy: true, move: true, desc: '2人座れる。座った客はイライラしにくい' },
  shelf: { name: 'タオル棚', w: 1, h: 1, price: 8000, upkeep: 200, buy: true, move: true, cap: 10, desc: '清潔なタオルを10枚保管' },
  washer: { name: '洗濯機', w: 1, h: 1, price: 25000, upkeep: 1000, buy: true, move: true, cap: 6, desc: '汚れタオルを洗う。乾燥機が無いと乾燥まで行う(遅い)' },
  dryer: { name: '乾燥機', w: 1, h: 1, price: 22000, upkeep: 900, buy: true, move: true, cap: 6, desc: '洗濯済みの濡れタオルを乾かす。洗濯が速くなる' },
  supply: { name: '備品収納棚', w: 1, h: 1, price: 7000, upkeep: 200, buy: true, move: true, cap: 12, desc: 'オイルなどの備品を保管。施術1回で1個使う' },
  lamp: { name: '高級照明', w: 1, h: 1, price: 12000, upkeep: 400, buy: true, move: true, desc: '同じ部屋の施術の満足度UP・待ち客のイライラ軽減' },
  locker: { name: 'スタッフロッカー', w: 1, h: 1, price: 9000, upkeep: 200, buy: false, move: true, desc: '（旧データ用）' },
  bin: { name: 'ゴミ箱', w: 1, h: 1, price: 3000, upkeep: 0, buy: true, move: true, cap: 4, desc: '施術後のゴミが溜まる。満杯だと満足度DOWN' },
  basket: { name: 'ランドリーかご', w: 1, h: 1, price: 4000, upkeep: 0, buy: true, move: true, cap: 12, desc: '汚れタオルの一時置き場' },
  dumpster: { name: 'ゴミ集積所', w: 1, h: 1 },
  counter: { name: '仕切りカウンター', w: 1, h: 1 },
  shower: { name: 'シャワー', w: 1, h: 1 },
  toilet: { name: 'トイレ', w: 1, h: 1 },
  plant: { name: '観葉植物', w: 1, h: 1, price: 2500, upkeep: 0, buy: true, move: true, desc: '飾り。お店の雰囲気が少し良くなる' },
};
const CAR_DEF = { name: '送迎車', price: 60000, upkeep: 2500, desc: '駅・ホテルからお客様を送迎する' };
const BUY_LIST = ['bed', 'sofa', 'shelf', 'washer', 'dryer', 'supply', 'pc', 'lamp', 'bin', 'basket', 'plant', 'car'];

const COURSES = [
  { id: 'c60', name: 'スタンダード60分', price: 8000, min: 60, stage: 1 },
  { id: 'c90', name: 'リラックス90分', price: 12000, min: 90, stage: 1 },
  { id: 'c120', name: 'プレミアム120分', price: 18000, min: 120, stage: 2, shower: true },
  { id: 'vip', name: 'VIPロイヤル150分', price: 35000, min: 150, stage: 4, shower: true, vip: true },
];
const PRICE_LEVELS = [
  { name: '安め', mult: 0.85, demand: 1.25, sat: 5 },
  { name: '標準', mult: 1.0, demand: 1.0, sat: 0 },
  { name: '高め', mult: 1.2, demand: 0.78, sat: -6 },
];
const CTYPES = {
  normal: { name: '一般客', pat: 1.0, budget: [9000, 20000], tip: 0.05 },
  regular: { name: '常連客', pat: 1.35, budget: [12000, 24000], tip: 0.08 },
  nominee: { name: '指名客', pat: 1.1, budget: [12000, 24000], tip: 0.08 },
  vip: { name: 'VIP客', pat: 0.8, budget: [40000, 80000], tip: 0.2 },
  hasty: { name: 'せっかちな客', pat: 0.55, budget: [8000, 15000], tip: 0.04 },
  indecisive: { name: '優柔不断な客', pat: 1.2, budget: [9000, 20000], tip: 0.05 },
  claimer: { name: 'クレーマー', pat: 0.8, budget: [9000, 18000], tip: 0 },
};
const CHARS = [
  { name: 'きょうや', hair: '#2c2531', style: 'spiky', color: '#ff5a6e' },
  { name: 'うる', hair: '#dcb37c', style: 'blond', color: '#3fa9ff' },
  { name: 'りょうせい', hair: '#9a9aa4', style: 'ahoge', color: '#ffc531' },
  { name: 'かいな', hair: '#a2826a', style: 'short', color: '#4ade80' },
];
const ROLES = { auto: 'おまかせ', rec: '受付・会計', ther: 'セラピスト', clean: '清掃', laundry: '洗濯', drive: '送迎' };
const SURNAMES = ['田中', '佐藤', '鈴木', '高橋', '伊藤', '渡辺', '山本', '中村', '小林', '加藤', '吉田', '山田', '佐々木', '松本', '井上', '木村', '林', '清水', '斎藤', '森', '池田', '橋本', '石川', '前田'];
const STAFF_NAMES = ['タクミ', 'ソラ', 'ユウマ', 'カイト', 'ナオ', 'リョウ', 'アキラ', 'ミナト', 'トウマ', 'ハル', 'シン', 'ユキ', 'レン', 'ダイチ', 'ツバサ', 'セナ'];
const SHIRTS = ['#4a7bd0', '#d0574a', '#3f9a6b', '#c98b2f', '#7a59c2', '#2f8fa0', '#b84d86', '#6b6b6b', '#e0e0e0', '#2c3e66', '#8a5a3c'];
const HAIRS = ['#1d1a1f', '#3a2a22', '#6b4a2b', '#a77b4a', '#2b2b3a', '#555', '#c4a36a', '#7d2f2f'];

// ---------------------------------------------------------------- ユーティリティ
const rnd = (a, b) => a + Math.random() * (b - a);
const rndi = (a, b) => Math.floor(rnd(a, b + 1));
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const idx = (x, z) => z * W + x;
function wpick(items) { // [[value, weight]]
  let s = 0; for (const it of items) s += Math.max(0, it[1]);
  let r = Math.random() * s;
  for (const it of items) { r -= Math.max(0, it[1]); if (r <= 0) return it[0]; }
  return items[items.length - 1][0];
}
function yen(n) { return '¥' + Math.round(n).toLocaleString('ja-JP'); }
function clockText(min) {
  const m = Math.floor(min);
  const h = OPEN_HOUR + Math.floor(m / 60);
  return String(h).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
}
// 朝・昼・夕方・夜（準備中＝朝、閉店後＝深夜）
const NIGHT_MULT = 1.15;
function rateOf(g) { return g.challenge ? 3 : CLOCK_RATE; } // 挑戦モードは1日＝4分
function realLeft(g) { return g.phase === 'open' ? Math.max(0, (DAY_MIN - g.clock) / rateOf(g)) : null; }
const TOWEL_ORDER = { n: 6, price: 2400 }; // タオルの追加購入（6枚）        // 19時以降のお会計はナイト料金
function timeOfDay(g) {
  if (g.phase === 'prep') return { k: 'morning', name: '朝', icon: '🌅', h: 9.5 };
  if (g.phase === 'closing' || g.phase === 'result') return { k: 'late', name: '深夜', icon: '🌙', h: 25.5 };
  const h = OPEN_HOUR + g.clock / 60;
  if (h < 16.5) return { k: 'day', name: '昼', icon: '☀️', h };
  if (h < 19) return { k: 'evening', name: '夕方', icon: '🌇', h };
  return { k: 'night', name: '夜', icon: '🌙', h };
}
function nid(g) { return ++g.nextId; }
function log(g, msg, kind) {
  g.logN = (g.logN || 0) + 1;
  g.log.push({ n: g.logN, m: msg, k: kind || 'info' });
  if (g.log.length > 12) g.log.shift();
}
function fx(g, x, z, text, color) {
  g.fxN = (g.fxN || 0) + 1;
  g.fx.push({ n: g.fxN, x, z, s: text, c: color || '#fff' });
  if (g.fx.length > 16) g.fx.shift();
}

// ---------------------------------------------------------------- グリッド
function zoneAt(x, z) {
  for (let i = 0; i < ZONES.length; i++) {
    const zn = ZONES[i];
    if (x >= zn.x0 && x <= zn.x1 && z >= zn.z0 && z <= zn.z1) return i;
  }
  return -1;
}
function fpOf(st) {
  const d = ST[st.type];
  return st.rot ? { w: d.h, h: d.w } : { w: d.w, h: d.h };
}
function buildGrid(g) {
  const t = new Uint8Array(W * H); // 0:不可 1:床 2:ドア 3:道路
  const zone = new Int8Array(W * H).fill(-1);
  const occ = new Int32Array(W * H);
  for (let i = 0; i < ZONES.length; i++) {
    const zn = ZONES[i];
    for (let z = zn.z0; z <= zn.z1; z++) for (let x = zn.x0; x <= zn.x1; x++) {
      zone[idx(x, z)] = i;
      if (zn.stage <= g.stage) t[idx(x, z)] = 1;
    }
  }
  for (const d of DOORS) if (d[2] <= g.stage) t[idx(d[0], d[1])] = 2;
  for (let z = STREET_Z; z < H; z++) for (let x = 0; x < W; x++) t[idx(x, z)] = 3;
  for (const st of g.stations) {
    const f = fpOf(st);
    for (let z = st.z; z < st.z + f.h; z++) for (let x = st.x; x < st.x + f.w; x++) {
      if (x >= 0 && z >= 0 && x < W && z < H) occ[idx(x, z)] = st.id;
    }
  }
  return { t, zone, occ, ver: g.layoutVer, stage: g.stage };
}
function grid(g) {
  if (!g._grid || g._grid.ver !== g.layoutVer || g._grid.stage !== g.stage) g._grid = buildGrid(g);
  return g._grid;
}
function walkable(gr, x, z) {
  if (x < 0 || z < 0 || x >= W || z >= H) return false;
  const i = idx(x, z);
  return gr.t[i] > 0 && gr.occ[i] === 0;
}
function carWalkable(gr, x, z) {
  if (x < 0 || z < 0 || x >= W || z >= H) return false;
  const i = idx(x, z);
  if (gr.t[i] === 3) return true;
  if (gr.t[i] === 2 && z === 19 && x >= 32) return true;
  const zi = gr.zone[i];
  return gr.t[i] === 1 && zi >= 0 && ZONES[zi].kind === 'garage' && gr.occ[i] === 0;
}
function blockedCircle(gr, x, z, r, car) {
  const f = car ? carWalkable : walkable;
  const x0 = Math.floor(x - r), x1 = Math.floor(x + r), z0 = Math.floor(z - r), z1 = Math.floor(z + r);
  for (let tz = z0; tz <= z1; tz++) for (let tx = x0; tx <= x1; tx++) if (!f(gr, tx, tz)) return true;
  return false;
}
// 衝突付き移動 (プレイヤー/車)
function moveWithCollision(gr, o, dx, dz, r, car) {
  if (blockedCircle(gr, o.x, o.z, r, car)) {
    // 設備に埋まっている → 押し出し方向へは自由に動ける
    const nx = o.x + dx, nz = o.z + dz;
    const f = car ? carWalkable : walkable;
    if (nx >= 0 && nz >= 0 && nx < W && nz < H && (gr.t[idx(Math.floor(nx), Math.floor(nz))] > 0)) { o.x = nx; o.z = nz; }
    return;
  }
  const nx = o.x + dx;
  if (!blockedCircle(gr, nx, o.z, r, car)) o.x = nx;
  const nz = o.z + dz;
  if (!blockedCircle(gr, o.x, nz, r, car)) o.z = nz;
}
function unstuck(g, a, r) {
  const gr = grid(g);
  r = r || 0.27;
  if (!blockedCircle(gr, a.x, a.z, r)) return false;
  for (let d = 0.25; d <= 3; d += 0.25) {
    for (let k = 0; k < 16; k++) {
      const ang = a.ry + Math.PI + k * Math.PI / 8;
      const x = a.x + Math.sin(ang) * d, z = a.z + Math.cos(ang) * d;
      if (!blockedCircle(gr, x, z, r)) { a.x = x; a.z = z; return true; }
    }
  }
  return false;
}
function unstuckAll(g) {
  for (const p of g.players) if (!p.car) unstuck(g, p);
  for (const s of g.staff) if (!s.car && !s.absent) { if (unstuck(g, s)) s.path = null; }
}
function zoneKindAt(g, x, z) {
  const gr = grid(g);
  const tx = Math.floor(x), tz = Math.floor(z);
  if (tx < 0 || tz < 0 || tx >= W || tz >= H) return null;
  const zi = gr.zone[idx(tx, tz)];
  return zi >= 0 ? ZONES[zi] : null;
}

// ---------------------------------------------------------------- 経路探索 (A*)
function astar(gr, sx, sz, isGoal, hx, hz, car) {
  const walk = car ? carWalkable : walkable;
  sx = clamp(Math.floor(sx), 0, W - 1); sz = clamp(Math.floor(sz), 0, H - 1);
  const N = W * H;
  const gs = new Float32Array(N).fill(1e9);
  const came = new Int32Array(N).fill(-1);
  const closed = new Uint8Array(N);
  const heap = []; // [f, i]
  const push = (f, i) => {
    heap.push([f, i]); let k = heap.length - 1;
    while (k > 0) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; }
  };
  const pop = () => {
    const top = heap[0]; const last = heap.pop();
    if (heap.length) {
      heap[0] = last; let k = 0;
      for (;;) {
        const l = 2 * k + 1, r = l + 1; let m = k;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; k = m;
      }
    }
    return top;
  };
  const h = (x, z) => Math.hypot(x + 0.5 - hx, z + 0.5 - hz);
  const s = idx(sx, sz); gs[s] = 0; push(h(sx, sz), s);
  let found = -1, it = 0;
  while (heap.length && it++ < 4000) {
    const [, i] = pop();
    if (closed[i]) continue; closed[i] = 1;
    const x = i % W, z = (i / W) | 0;
    if (isGoal(x, z)) { found = i; break; }
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dz) continue;
      const nx = x + dx, nz = z + dz;
      if (nx < 0 || nz < 0 || nx >= W || nz >= H) continue;
      const ok = walk(gr, nx, nz) || isGoal(nx, nz);
      if (!ok) continue;
      if (dx && dz && (!walk(gr, x + dx, z) || !walk(gr, x, z + dz))) continue;
      const ni = idx(nx, nz);
      const cost = gs[i] + (dx && dz ? 1.414 : 1);
      if (cost < gs[ni]) { gs[ni] = cost; came[ni] = i; push(cost + h(nx, nz), ni); }
    }
  }
  if (found < 0) return null;
  const path = [];
  for (let i = found; i !== s && i >= 0; i = came[i]) path.push({ x: (i % W) + 0.5, z: ((i / W) | 0) + 0.5 });
  path.reverse();
  return path;
}
function pathToPoint(g, a, px, pz, car) {
  const gr = grid(g);
  const tx = Math.floor(px), tz = Math.floor(pz);
  const p = astar(gr, a.x, a.z, (x, z) => x === tx && z === tz, px, pz, car);
  if (p && p.length) { p[p.length - 1] = { x: px, z: pz }; }
  else if (p) p.push({ x: px, z: pz });
  return p;
}
function rectOf(st) { const f = fpOf(st); return { x0: st.x, z0: st.z, x1: st.x + f.w, z1: st.z + f.h }; }
function pathToStation(g, a, st) {
  const gr = grid(g); const r = rectOf(st);
  const isGoal = (x, z) => {
    if (!walkable(gr, x, z)) return false;
    const dx = Math.max(r.x0 - (x + 0.5), 0, (x + 0.5) - r.x1);
    const dz = Math.max(r.z0 - (z + 0.5), 0, (z + 0.5) - r.z1);
    return Math.hypot(dx, dz) <= 0.55;
  };
  return astar(gr, a.x, a.z, isGoal, (r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2, false);
}
function followPath(a, dt, speed) {
  if (!a.path || !a.path.length) return true;
  let remain = speed * dt;
  while (remain > 0 && a.path.length) {
    const p = a.path[0];
    const dx = p.x - a.x, dz = p.z - a.z; const d = Math.hypot(dx, dz);
    if (d < 0.02) { a.path.shift(); continue; }
    a.ry = Math.atan2(dx, dz);
    if (d <= remain) { a.x = p.x; a.z = p.z; remain -= d; a.path.shift(); }
    else { a.x += dx / d * remain; a.z += dz / d * remain; remain = 0; }
  }
  a.moving = true;
  return !a.path.length;
}
function distRect(x, z, st) {
  const r = rectOf(st);
  const dx = Math.max(r.x0 - x, 0, x - r.x1);
  const dz = Math.max(r.z0 - z, 0, z - r.z1);
  return Math.hypot(dx, dz);
}
function stCenter(st) { const r = rectOf(st); return { x: (r.x0 + r.x1) / 2, z: (r.z0 + r.z1) / 2 }; }

// ---------------------------------------------------------------- 生成
function newStation(g, type, x, z, rot, extra) {
  const st = Object.assign({ id: nid(g), type, x, z, rot: rot || 0 }, extra || {});
  switch (type) {
    case 'bed': Object.assign(st, { st: 'ready', cid: 0, t: 0, dur: 0, lux: st.lux || false }); break;
    case 'shelf': if (st.n == null) st.n = 6; break;
    case 'washer': case 'dryer': Object.assign(st, { st: 'idle', n: 0, t: 0, out: 'towel', prev: null }); break;
    case 'supply': if (st.n == null) st.n = 12; break;
    case 'bin': st.n = 0; break;
    case 'basket': st.n = 0; break;
    case 'shower': case 'toilet': st.clean = 100; st.busy = 0; break;
    case 'sofa': st.lux = st.lux || false; break;
  }
  g.stations.push(st);
  g.layoutVer++;
  return st;
}
function tilesFree(g, type, x, z, rot) {
  const gr = buildGrid(g);
  const d = ST[type]; const w = rot ? d.h : d.w, h = rot ? d.w : d.h;
  for (let tz = z; tz < z + h; tz++) for (let tx = x; tx < x + w; tx++) {
    if (tx < 0 || tz < 0 || tx >= W || tz >= H) return false;
    if (gr.t[idx(tx, tz)] !== 1 || gr.occ[idx(tx, tz)]) return false;
  }
  return true;
}
function addStageStations(g, stage) {
  const S = (type, x, z, rot, ex) => {
    if (!tilesFree(g, type, x, z, rot) || !canPlace(g, type, x, z, rot)) {
      const zi = zoneAt(x, z); const zn = ZONES[zi];
      let found = null, best = 1e9; // 置けないときは、希望の場所にいちばん近い置ける場所へ
      if (zn) for (let tz = zn.z0; tz <= zn.z1; tz++) for (let tx = zn.x0; tx <= zn.x1; tx++) {
        const d = Math.hypot(tx - x, tz - z);
        if (d < best && tilesFree(g, type, tx, tz, rot) && canPlace(g, type, tx, tz, rot)) { found = { x: tx, z: tz }; best = d; }
      }
      if (!found) return null;
      x = found.x; z = found.z;
    }
    return newStation(g, type, x, z, rot, ex);
  };
  // 部屋ごとに「見せる配置」：ベッドは頭を奥の壁へ、左右に照明や植物で対称に。受付は1本のカウンターに揃え、入口からの導線を空ける
  if (stage === 1) {
    // 受付ロビー：左に電話・受付・PCの一列、右にレジ。中央は入口からの通り道、手前にソファ
    S('phone', 12, 13); S('desk', 13, 13); S('pc', 15, 13); S('register', 18, 13);
    S('sofa', 19, 16); S('plant', 12, 18); S('plant', 20, 18); S('plant', 20, 12); S('plant', 12, 12);
    // 施術室1：ベッドは奥の壁に頭、左に照明・右に植物
    S('lamp', 12, 1); S('bed', 13, 1); S('plant', 15, 1); S('bin', 12, 6);
    // バックヤード：奥の壁にタオル棚・備品棚・洗濯機、手前にかごとゴミ置き場
    S('shelf', 17, 1); S('supply', 18, 1); S('washer', 20, 1); S('basket', 20, 4); S('dumpster', 17, 6);
  } else if (stage === 2) {
    S('plant', 22, 1); S('bed', 23, 1); S('plant', 25, 1); S('bin', 25, 6);
    S('washer', 27, 1); S('dryer', 28, 1); S('shelf', 30, 1); S('basket', 27, 6);
    S('shower', 22, 13); S('shower', 22, 16); S('toilet', 25, 13); S('plant', 25, 18); S('plant', 22, 18);
    // 待合室：左の壁にソファを2つ（入口の方を向く）、四隅に植物
    S('sofa', 7, 12, 1); S('sofa', 7, 17, 1); S('plant', 10, 12); S('plant', 10, 18);
  } else if (stage === 3) {
    S('plant', 7, 1); S('bed', 8, 1); S('plant', 10, 1); S('bin', 10, 6);
    S('plant', 32, 1); S('bed', 33, 1); S('bin', 34, 6);
    S('shelf', 27, 12); S('plant', 30, 12); S('sofa', 28, 14); S('sofa', 28, 17); S('plant', 30, 18);
    S('washer', 30, 3); S('dryer', 30, 4);
  } else if (stage === 4) {
    // VIPルーム：大きなベッドを中央に、左右に照明と植物で対称
    S('plant', 1, 1); S('lamp', 2, 1); S('bed', 3, 1, 0, { lux: true }); S('lamp', 4, 1); S('plant', 5, 1); S('bin', 1, 7);
    S('sofa', 1, 13, 1, { lux: true }); S('sofa', 1, 16, 1, { lux: true }); S('lamp', 5, 12); S('lamp', 5, 18); S('plant', 1, 12); S('plant', 1, 18);
    S('lamp', 19, 12);
    addCar(g, true);
  }
}
function addCar(g, free) {
  const spot = freeCarSpot(g);
  if (!spot) return null;
  const car = { id: nid(g), x: spot.x, z: spot.z, ry: spot.ry, home: { x: spot.x, z: spot.z, ry: spot.ry }, driver: null, pax: [], cap: g.cars.length >= 1 ? 2 : 1, broken: false };
  g.cars.push(car);
  if (!free) log(g, '🚐 送迎車を購入しました', 'good');
  return car;
}
function freeCarSpot(g) {
  for (const s of CAR_SPOTS) {
    if (s.stage > g.stage) continue;
    if (!g.cars.some(c => Math.abs(c.home.x - s.x) < 0.5 && Math.abs(c.home.z - s.z) < 0.5)) return s;
  }
  return null;
}
function makePlayer(slot, name) {
  const ch = CHARS[slot];
  return {
    slot, key: 'p' + slot, name: name || ch.name, char: slot,
    x: 14.5 + slot, z: 12.5, ry: Math.PI, carry: null, act: null, conn: true,
    car: 0, place: null, mv: false, expr: null, moving: false, skill: 3.5,
    _an: 0, _dn: 0, _hold: false,
  };
}
function createGame(opts) {
  opts = opts || {};
  const g = {
    ver: SAVE_VERSION, mode: opts.mode || 'local', nextId: 0, layoutVer: 1,
    day: 1, phase: 'prep', clock: 0, time: 0, stage: 1,
    cash: 50000, sales: 0, exp: 0, expD: {}, rep: 2.5, priceLevel: 1, regulars: 0,
    goal: 0, players: [], staff: [], customers: [], stations: [], cars: [], spots: [], items: [],
    reservations: [], calls: [], inbox: [], deliveries: [], candidates: [],
    stats: { visitors: 0, served: 0, lost: 0, complaints: 0, sats: [] },
    totals: { sales: 0, served: 0, days: 0 },
    log: [], fx: [], banner: null, result: null,
    evT: 50, spawnAcc: 0, dirtAcc: 0, bigDesk: false, luxLobby: false,
  };
  if (opts.challenge) setupChallenge(g, opts.layout, opts.perm);
  else { addStageStations(g, 1); addCar(g, true); }
  const n = opts.players == null ? 1 : opts.players;
  for (let i = 0; i < n; i++) g.players.push(makePlayer(i, opts.names && opts.names[i]));
  newDayInit(g);
  if (opts.starter) { // 最初の相棒スタッフ（無料で1人）
    const c = makeCandidate(g); c.name = 'ハル'; c.skills = { rec: 3, ther: 3, clean: 3, speed: 3, drive: 3 }; c.best = 'clean'; c.salary = 6000;
    g.candidates.unshift(c); hire(g, 0); g.log = [];
  }
  log(g, g.challenge ? '挑戦モード：4分間でどれだけ稼げるか！' : '開店準備中。準備ができたら「営業を始める」', 'info');
  return g;
}
// ---- 挑戦モード：1回4分・星3つ。内装（床の色・家具の配置）と仕掛けは毎回ランダム
const GIMMICKS = { counters: '仕切りカウンター（物は投げて渡そう）', slippery: '濡れた床（滑る・物を落とす）', steam: '湯気（ときどき部屋が見えにくい）', blackout: '停電（ときどき真っ暗）' };
// 挑戦モードの配置（2段階目の店）。[種類, x, z, 向き, タオル数]
const CH_LAYOUTS = [
  { name: 'クラシック', st: [
    ['lamp', 12, 1], ['bed', 13, 1], ['plant', 15, 1], ['bin', 12, 6],
    ['shelf', 17, 1, 0, 6], ['supply', 18, 1], ['washer', 20, 1], ['basket', 20, 4], ['dumpster', 17, 6],
    ['plant', 22, 1], ['bed', 23, 1], ['plant', 25, 1], ['bin', 25, 6],
    ['washer', 27, 1], ['dryer', 28, 1], ['shelf', 30, 1, 0, 4], ['basket', 27, 6],
    ['shower', 22, 13], ['shower', 22, 16], ['toilet', 25, 13], ['plant', 25, 18],
    ['sofa', 7, 12, 1], ['sofa', 7, 17, 1], ['plant', 10, 12], ['plant', 10, 18],
    ['sofa', 19, 16], ['plant', 12, 18], ['plant', 20, 18], ['plant', 20, 12], ['plant', 12, 12]],
    counters: [[16, 9], [17, 9], [21, 10], [22, 10], [26, 9], [27, 9]], wet: [[14, 10], [19, 10], [24, 9], [18, 4], [15, 15]] },
  { name: 'ミラー', st: [
    ['plant', 12, 1], ['lamp', 14, 1], ['bed', 15, 1], ['bin', 15, 6],
    ['washer', 17, 1], ['supply', 19, 1], ['shelf', 20, 1, 0, 6], ['basket', 17, 4], ['dumpster', 20, 6],
    ['bed', 22, 1], ['lamp', 23, 1], ['plant', 25, 1], ['bin', 22, 6],
    ['shelf', 27, 1, 0, 4], ['washer', 29, 1], ['dryer', 30, 1], ['basket', 30, 6],
    ['shower', 25, 13], ['shower', 25, 16], ['toilet', 22, 13], ['plant', 22, 18],
    ['sofa', 9, 12], ['sofa', 9, 18], ['plant', 7, 12], ['plant', 7, 18],
    ['sofa', 19, 15, 1], ['plant', 12, 18], ['plant', 20, 18], ['plant', 12, 12], ['plant', 20, 12]],
    counters: [[12, 10], [13, 10], [20, 9], [21, 9], [25, 10], [26, 10], [30, 9]], wet: [[16, 10], [22, 9], [27, 10], [23, 5], [17, 16]] },
  { name: 'センター', st: [
    ['bed', 13, 3, 1], ['lamp', 12, 1], ['plant', 15, 1], ['plant', 12, 6], ['bin', 15, 6],
    ['shelf', 17, 1, 0, 6], ['supply', 18, 1], ['washer', 20, 1], ['basket', 20, 3], ['dumpster', 17, 6],
    ['bed', 23, 3, 1], ['lamp', 25, 1], ['plant', 22, 1], ['plant', 25, 6], ['bin', 22, 6],
    ['washer', 27, 3], ['dryer', 27, 4], ['shelf', 30, 1, 0, 4], ['basket', 30, 6],
    ['shower', 22, 13], ['shower', 25, 13], ['toilet', 25, 17], ['plant', 22, 18],
    ['sofa', 7, 14, 1], ['sofa', 9, 12], ['plant', 10, 18], ['plant', 7, 18],
    ['sofa', 19, 15, 1], ['plant', 12, 18], ['plant', 20, 18], ['plant', 20, 12]],
    counters: [[15, 9], [15, 10], [19, 10], [25, 9], [26, 9], [27, 9], [30, 10]], wet: [[13, 9], [21, 10], [28, 10], [29, 3], [16, 14]] },
  { name: 'コーナー', st: [
    ['bed', 12, 1], ['lamp', 13, 1], ['plant', 15, 1], ['plant', 12, 6], ['bin', 15, 4],
    ['dumpster', 17, 1], ['shelf', 20, 1, 0, 6], ['supply', 20, 2], ['washer', 17, 4], ['basket', 17, 6],
    ['plant', 22, 1], ['lamp', 24, 1], ['bed', 25, 1], ['bin', 22, 4], ['plant', 25, 6],
    ['washer', 30, 1], ['dryer', 30, 2], ['shelf', 27, 1, 0, 4], ['basket', 30, 6],
    ['toilet', 22, 13], ['shower', 25, 13], ['shower', 25, 16], ['plant', 22, 18],
    ['sofa', 7, 12, 1], ['sofa', 9, 18], ['plant', 10, 12], ['plant', 7, 18],
    ['sofa', 19, 16], ['plant', 12, 18], ['plant', 20, 18], ['plant', 20, 12], ['plant', 12, 12]],
    counters: [[17, 9], [17, 10], [22, 9], [26, 10], [27, 10], [30, 9]], wet: [[15, 9], [20, 10], [24, 10], [19, 5], [24, 15]] },
  { name: 'ロング', st: [
    ['plant', 12, 1], ['bed', 13, 1], ['bed', 15, 4], ['lamp', 15, 1], ['bin', 12, 6],
    ['shelf', 17, 1, 0, 6], ['supply', 20, 1], ['basket', 20, 6], ['dumpster', 17, 6],
    ['plant', 22, 1], ['lamp', 25, 1], ['bin', 25, 6], ['plant', 22, 6],
    ['washer', 27, 1], ['washer', 30, 1], ['dryer', 28, 1], ['dryer', 29, 1], ['shelf', 30, 4, 0, 4], ['basket', 27, 6],
    ['shower', 22, 13], ['shower', 22, 16], ['toilet', 25, 13], ['toilet', 25, 17],
    ['sofa', 7, 12, 1], ['sofa', 7, 17, 1], ['plant', 10, 12], ['plant', 10, 18],
    ['sofa', 19, 16], ['plant', 12, 18], ['plant', 20, 18], ['plant', 20, 12], ['plant', 12, 12]],
    counters: [[14, 9], [18, 9], [22, 10], [23, 10], [27, 9], [29, 10]], wet: [[16, 10], [21, 9], [26, 10], [13, 5], [16, 16]] },
];
// 上の4部屋（同じ大きさ・同じ扉の位置）は役割を入れ替えられる
const SWAP_ROOMS = ['T', 'B', 'U', 'WL'];
function zoneView(g, zn) {
  const r = g.roomRole && g.roomRole[zn.id];
  if (!r || r === zn.id) return zn;
  const src = ZONES.find(z => z.id === r);
  return Object.assign({}, zn, { kind: src.kind, name: g.roomName[zn.id] || src.name });
}
function zonesOf(g) { return g.roomRole ? ZONES.map(z => zoneView(g, z)) : ZONES; }
function setupChallenge(g, layout, perm) {
  g.challenge = true; g.stage = 2; g.cash = 999999; g.rep = 3.2;
  g.stations = []; g.cars = []; g.spots = []; g.items = [];
  g.theme = Math.floor(Math.random() * 4);
  g.layoutVer++; g._grid = null;
  const R = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  const put = (type, zid, rot, ex, tries = 60) => {
    const zn = ZONES.find(z => z.id === zid);
    for (let k = 0; k < tries; k++) {
      const x = R(zn.x0, zn.x1), z = R(zn.z0, zn.z1);
      if (tilesFree(g, type, x, z, rot || 0) && canPlace(g, type, x, z, rot || 0)) return newStation(g, type, x, z, rot || 0, ex);
    }
    return null;
  };
  // 受付まわりは並び列のために固定
  newStation(g, 'phone', 12, 13); newStation(g, 'desk', 13, 13); newStation(g, 'pc', 15, 13); newStation(g, 'register', 18, 13);
  g.layoutVer++; g._grid = null;
  // 5通りの決まった配置から1つ（ランダム配置だと散らかって見えるため）
  const L = CH_LAYOUTS[g.layoutId = layout != null ? layout : Math.floor(Math.random() * CH_LAYOUTS.length)];
  // 部屋の入れ替え：roles[i] = i番目の位置に来る部屋（元の役割）
  const roles = perm ? perm.slice() : SWAP_ROOMS.slice();
  if (!perm) for (let i = roles.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [roles[i], roles[j]] = [roles[j], roles[i]]; }
  g.roomRole = {}; g.roomName = {};
  let tn = 0;
  SWAP_ROOMS.forEach((slot, i) => { g.roomRole[slot] = roles[i]; const src = ZONES.find(z => z.id === roles[i]); g.roomName[slot] = src.kind === 'treat' ? '施術室' + (++tn) : src.name; });
  const moveX = (x, z) => { // 元の部屋の家具を、その部屋が移った先へ
    if (z > 7) return x;
    const from = ZONES.find(zn => SWAP_ROOMS.includes(zn.id) && x >= zn.x0 && x <= zn.x1); if (!from) return x;
    const to = ZONES.find(zn => zn.id === SWAP_ROOMS[roles.indexOf(from.id)]);
    return x - from.x0 + to.x0;
  };
  g.wetSpots = L.wet.map(([x, z]) => [moveX(x, z), z]);
  for (const [type, x0, z, rot, n] of L.st) {
    const x = moveX(x0, z);
    const r = rot || 0;
    if (tilesFree(g, type, x, z, r) && canPlace(g, type, x, z, r)) { newStation(g, type, x, z, r, n != null ? { n } : undefined); g.layoutVer++; g._grid = null; }
  }
  // 仕掛けを2つ選ぶ
  const keys = Object.keys(GIMMICKS);
  g.gimmicks = [];
  while (g.gimmicks.length < 2) { const k = keys[Math.floor(Math.random() * keys.length)]; if (!g.gimmicks.includes(k)) g.gimmicks.push(k); }
  if (g.gimmicks.includes('counters')) { // 仕切り：遠回りさせるが、部屋がつながらなくなる置き方はしない
    for (const [x, z] of L.counters) {
      if (!tilesFree(g, 'counter', x, z, 0)) continue;
      const before = reachCount(g);
      const st = newStation(g, 'counter', x, z, 0); g.layoutVer++; g._grid = null;
      if (reachCount(g) !== before - 1) { g.stations = g.stations.filter(o => o !== st); g.layoutVer++; g._grid = null; }
    }
  }
  g.gimT = 25;
}
function reachCount(g) { // 入口から歩いて行けるマスの数
  const gr = grid(g), seen = new Uint8Array(W * H), q = [[16, 18]]; seen[idx(16, 18)] = 1; let n = 0;
  while (q.length) {
    const [x, z] = q.pop(); n++;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, nz = z + dz; if (nx < 0 || nz < 0 || nx >= W || nz >= 20) continue; const i = idx(nx, nz); if (!seen[i] && walkable(gr, nx, nz)) { seen[i] = 1; q.push([nx, nz]); } }
  }
  return n;
}
function resetChallenge(g) { // 同じメンバーで、新しい内装でもう1回
  const players = g.players, mode = g.mode;
  const ng = createGame({ challenge: true, players: 0, mode });
  for (const k of Object.keys(g)) delete g[k];
  Object.assign(g, ng);
  g.players = players;
  for (const p of g.players) { p.carry = null; p.act = null; p.place = null; p.mv = false; p.car = 0; p.x = 14.5 + p.slot; p.z = 12.5; p.ready = false; }
  newDayInit(g);
}
// 人数で難しさを変える（2人を基準）：お客さんの来る量・電話/ネット予約・売上目標
const PARTY = { 1: { crowd: 0.7, call: 0.75, goal: 0.72 }, 2: { crowd: 1, call: 1, goal: 1 }, 3: { crowd: 1.25, call: 1.15, goal: 1.24 }, 4: { crowd: 1.48, call: 1.3, goal: 1.45 } };
function partySize(g) { return Math.max(1, Math.min(4, g.players.filter(p => p.conn).length)); }
function party(g) { return PARTY[partySize(g)]; }
function updateGoal(g) {
  if (g.baseGoal == null) g.baseGoal = g.goal;
  g.goal = Math.round(g.baseGoal * party(g).goal / 1000) * 1000;
}
// 全員の「準備OK」がそろったら開店
function openShop(g) {
  if (g.phase !== 'prep') return;
  updateGoal(g);
  g.phase = 'open'; g.tod = 'day';
  for (const p of g.players) p.ready = false;
  const n = partySize(g);
  log(g, `🔔 営業開始！ ${n}人で営業（目標 ${yen(g.goal)}）`, 'good');
}
function checkReady(g) {
  const on = g.players.filter(p => p.conn);
  if (on.length && on.every(p => p.ready)) openShop(g);
}
function newDayInit(g) {
  g.baseGoal = g.challenge ? 46000 : Math.round((22000 + (g.day - 1) * 5000 + (g.stage - 1) * 35000) / 1000) * 1000;
  g.goal = g.baseGoal;
  for (const p of g.players || []) p.ready = false;
  g.sales = 0; g.exp = 0; g.expD = {};
  g.stats = { visitors: 0, served: 0, lost: 0, complaints: 0, sats: [] };
  g.pstats = {};
  g.clock = 0; g.phase = 'prep'; g.result = null; g.banner = null;
  g.reservations = []; g.calls = []; g.inbox = [];
  g.evT = rnd(40, 60); g.spawnAcc = 0;
  g.candidates = [];
  for (let i = 0; i < 3; i++) g.candidates.push(makeCandidate(g));
  // 事前予約(前日のネット予約)
  const pre = 1 + Math.floor(g.rep / 1.5) + (g.stage - 1);
  for (let i = 0; i < pre; i++) {
    const r = makeReservation(g, 'net', rnd(40, 600));
    if (r) r.status = 'booked';
  }
}
function addExpense(g, key, amount) {
  g.exp += amount; g.cash -= amount;
  g.expD[key] = (g.expD[key] || 0) + amount;
}

// ---------------------------------------------------------------- 集計ヘルパー
const stationsOf = (g, type) => g.stations.filter(s => s.type === type);
function supplyTotal(g) { let n = 0; for (const s of g.stations) if (s.type === 'supply') n += s.n; return n; }
function staffCap(g) { return 1 + 2 * stationsOf(g, 'locker').length; }
function bedCount(g) { return stationsOf(g, 'bed').length; }
function hasDryer(g) { return g.stations.some(s => s.type === 'dryer'); }
function activeTherapists(g) {
  const list = [];
  for (const p of g.players) if (p.conn) list.push({ key: p.key, name: p.name });
  for (const s of g.staff) if (!s.absent && (s.role === 'ther' || s.role === 'auto')) list.push({ key: s.key, name: s.name });
  return list;
}
function actorByKey(g, key) {
  if (!key) return null;
  if (key[0] === 'p') return g.players.find(p => p.key === key) || null;
  return g.staff.find(s => s.key === key) || null;
}
function custById(g, id) { return g.customers.find(c => c.id === id) || null; }
function stById(g, id) { return g.stations.find(s => s.id === id) || null; }
function cleanliness(g) {
  let v = 100;
  for (const s of g.spots) v -= s.t === 'dirt' ? 5 : s.t === 'puddle' ? 6 : 3;
  for (const it of g.items) if (it.t === 'dirty' || it.t === 'trash') v -= 4;
  for (const s of g.stations) {
    if ((s.type === 'shower' || s.type === 'toilet') && s.clean < 40) v -= 6;
    if (s.type === 'bed' && s.st === 'dirty') v -= 3;
    if (s.type === 'bin' && s.n >= ST.bin.cap) v -= 4;
  }
  return clamp(v, 0, 100);
}

// ---------------------------------------------------------------- 予約・客
function chooseCourse(g, budget, vip) {
  const mult = PRICE_LEVELS[g.priceLevel].mult;
  const ok = COURSES.filter(c => c.stage <= g.stage && c.price * mult <= budget);
  if (!ok.length) return COURSES[0];
  if (vip && ok.some(c => c.vip)) return ok.find(c => c.vip);
  if (ok.length > 1 && Math.random() < 0.35) return ok[ok.length - 2];
  return ok[ok.length - 1];
}
function makeLook(type) {
  return {
    hair: pick(HAIRS), shirt: type === 'vip' ? '#d6b25e' : type === 'claimer' ? '#b23a3a' : pick(SHIRTS),
    pants: pick(['#2d2f3a', '#3b3f52', '#5a4a3a', '#1f2a3a', '#6a6a6a']), style: rndi(0, 3),
    skin: pick(['#f6d2b8', '#f0c5a5', '#e8b998', '#d9a782']), glasses: Math.random() < 0.2,
  };
}
function makeReservation(g, src, time, pickupLoc) {
  if (time > LAST_ENTRY) return null;
  const type = Math.random() < 0.25 && g.regulars > 1 ? 'regular' : 'normal';
  const budget = rnd(10000, 26000) * (g.stage >= 3 && Math.random() < 0.15 ? 3 : 1);
  const course = chooseCourse(g, budget, budget > 35000);
  const thers = activeTherapists(g);
  const nom = g.stage >= 2 && Math.random() < 0.3 && thers.length ? pick(thers) : null;
  const r = {
    id: nid(g), name: pick(SURNAMES) + '様', time: Math.round(time / 10) * 10, course: course.id,
    src, status: 'booked', nom: nom ? nom.key : null, nomName: nom ? nom.name : null,
    pickup: pickupLoc || null, budget, type, cid: 0,
  };
  g.reservations.push(r);
  g.reservations.sort((a, b) => a.time - b.time);
  return r;
}
function spawnCustomer(g, opt) {
  opt = opt || {};
  let type = opt.type;
  if (!type) {
    type = wpick([
      ['normal', 40], ['regular', Math.min(25, g.regulars * 2.5)], ['hasty', 14], ['indecisive', 12],
      ['nominee', g.stage >= 2 ? 12 : 0], ['claimer', g.stage >= 2 ? 7 : 2], ['vip', g.stage >= 4 ? 8 : g.stage >= 3 ? 4 : 0],
    ]);
  }
  const def = CTYPES[type];
  const budget = opt.budget || rnd(def.budget[0], def.budget[1]);
  const course = opt.course ? COURSES.find(c => c.id === opt.course) : chooseCourse(g, budget, type === 'vip');
  let nom = opt.nom || null, nomName = opt.nomName || null;
  if (!nom && (type === 'nominee' || (type === 'regular' && Math.random() < 0.4))) {
    const t = activeTherapists(g); if (t.length) { const x = pick(t); nom = x.key; nomName = x.name; }
  }
  const sp = opt.at || pick(STREET_SPAWNS);
  const c = {
    id: nid(g), type, name: opt.name || pick(SURNAMES) + '様', look: makeLook(type),
    x: sp.x, z: sp.z, ry: 0, st: opt.st || 'enter', pat: 1, budget, course: course.id,
    nom, nomName, res: opt.res || 0, sat: 75, mods: [], checked: false, seat: null,
    leader: null, bed: 0, req: 0, nextReq: 0, reqs: 0, qT: g.time, bub: null, t: 0,
    showerDone: false, toiletDone: Math.random() < 0.7, pickup: opt.pickup || null, moving: false,
    patMul: (opt.res ? 1.3 : 1) * def.pat, angry: false,
  };
  if (type === 'claimer') addMod(c, -10, 'クレーマー');
  g.customers.push(c);
  g.stats.visitors++;
  return c;
}
function addMod(c, v, why) { c.sat += v; c.mods.push([Math.round(v), why]); }

function deskQueue(g) {
  return g.customers.filter(c => c.st === 'enter' || c.st === 'qdesk' || c.st === 'checkin' || c.st === 'complain').sort((a, b) => a.qT - b.qT);
}
function regQueue(g) {
  return g.customers.filter(c => c.st === 'toReg' || c.st === 'qreg' || c.st === 'pay').sort((a, b) => a.qT - b.qT);
}
function deskSlot(g, i) {
  const d = stationsOf(g, 'desk')[0];
  i = Math.min(i, 9);
  if (i < 5) return { x: d.x + 1, z: d.z + 1.5 + i * 0.85 };
  return { x: d.x + 0.5, z: d.z + 5.6 - (i - 5) * 0.85 };
}
function regSlot(g, i) { const r = stationsOf(g, 'register')[0]; i = Math.min(i, 5); return { x: r.x + 0.5, z: r.z + 1.5 + i * 0.85 }; }
function frontOf(q) { const f = q[0]; return f || null; }

function seatTaken(g, sid, k, except) {
  return g.customers.some(c => c !== except && c.seat && c.seat.sid === sid && c.seat.k === k);
}
function assignSeat(g, c) {
  const sofas = stationsOf(g, 'sofa').sort((a, b) => Math.hypot(a.x - c.x, a.z - c.z) - Math.hypot(b.x - c.x, b.z - c.z));
  for (const s of sofas) {
    const f = fpOf(s);
    for (let k = 0; k < f.w * f.h; k++) {
      if (!seatTaken(g, s.id, k, c)) {
        const sx = s.x + (f.w > 1 ? k : 0) + 0.5, sz = s.z + (f.h > 1 ? k : 0) + 0.5;
        c.seat = { sid: s.id, k, x: sx, z: sz, sit: true };
        return;
      }
    }
  }
  // 立ち待ち
  const gr = grid(g);
  for (let tries = 0; tries < 40; tries++) {
    const zn = pick(ZONES.filter(z => (z.kind === 'lobby' || z.kind === 'wait' || z.kind === 'lounge') && z.stage <= g.stage));
    const x = rndi(zn.x0, zn.x1), z = rndi(zn.kind === 'lobby' ? 15 : zn.z0, zn.z1);
    if (!walkable(gr, x, z)) continue;
    if (RESERVED_TILES.some(t => t[0] === x && t[1] === z)) continue;
    if (g.customers.some(o => o !== c && o.seat && Math.floor(o.seat.x) === x && Math.floor(o.seat.z) === z)) continue;
    c.seat = { sid: 0, k: 0, x: x + 0.5, z: z + 0.5, sit: false };
    return;
  }
  c.seat = { sid: 0, k: 0, x: 16.5, z: 17.5, sit: false };
}
function customerLeave(g, c, angry, why) {
  const canRant = angry && !c.ranted && !['treat', 'car', 'pwait', 'follow'].includes(c.st) && stationsOf(g, 'desk').length;
  c.st = canRant ? 'toRant' : 'leave'; c.path = null; c.seat = null; c.angry = !!angry; if (canRant) { c.ranted = true; c.rantT = 2.8; }
  if (c.leader) { const a = actorByKey(g, c.leader); if (a && a.carry && a.carry.t === 'guest') a.carry = null; c.leader = null; }
  if (angry) {
    g.stats.lost++;
    c.bub = '💢';
    g.rep = clamp(g.rep - (c.res ? 0.06 : 0.025), 0.5, 5);
    log(g, `😠 ${c.name}が${why || '待ちきれず'}帰ってしまった`, 'bad');
    fx(g, c.x, c.z, '帰宅…', '#ff6b6b');
    for (const p of g.players) p.expr = { k: 'angry', t: 1.5 };
    if (c.res) { const r = g.reservations.find(r => r.id === c.res); if (r) r.status = 'lost'; }
  }
}
function exitPoint(c) { return c.x < 18 ? STREET_SPAWNS[0] : STREET_SPAWNS[1]; }

function updateMishaps(g, dt) {
  for (const b of g.stations) {
    if (b.type === 'basket') {
      if (b.n >= ST.basket.cap) b.fullT = (b.fullT || 0) + dt; else b.fullT = 0;
      if (b.fullT > 10) {
        b.fullT = 0; b.n -= 4;
        for (let i = 0; i < 2 && g.items.length <= 30; i++) g.items.push({ id: nid(g), t: 'dirty', n: 2, x: b.x + 0.5 + (i ? 0.7 : -0.7), z: b.z + 1.2 });
        fx(g, b.x + 0.5, b.z + 0.5, 'タオルの山が崩れた！', '#e9a283'); log(g, '🧺 かごがあふれてタオルの山が崩れた！', 'bad'); g.sfxEv = (g.sfxEv || 0) + 1;
      }
    }
  }
  if (g.blackout > 0) { g.blackout -= dt; if (g.blackout <= 0) { g.blackout = 0; log(g, '💡 電気が戻った', 'good'); } }
  if (g.steam && g.steam.t > 0) { g.steam.t -= dt; if (g.steam.t <= 0) g.steam = null; }
  // 濡れた床：営業中に、配置ごとに決まった場所がときどき濡れる（モップで拭ける）
  if (g.challenge && g.phase === 'open' && g.gimmicks && g.gimmicks.includes('slippery')) {
    g.wetT = (g.wetT == null ? 12 : g.wetT) - dt;
    if (g.wetT <= 0) {
      g.wetT = 14 + Math.random() * 10;
      const gr = grid(g);
      const free = (g.wetSpots || []).filter(([x, z]) => walkable(gr, x, z) && !g.spots.some(s => Math.floor(s.x) === x && Math.floor(s.z) === z));
      if (free.length && g.spots.filter(s => s.t === 'wet').length < 3) { const [x, z] = pick(free); g.spots.push({ id: nid(g), t: 'wet', x: x + 0.5, z: z + 0.5 }); fx(g, x + 0.5, z + 0.5, '床が濡れた！', '#7fb3d1'); }
    }
  }
  // 挑戦モードの仕掛け（停電・湯気）を時々起こす
  if (g.challenge && g.phase === 'open' && g.gimmicks) {
    g.gimT = (g.gimT == null ? 25 : g.gimT) - dt;
    if (g.gimT <= 0) {
      g.gimT = 38 + Math.random() * 20;
      const opts = g.gimmicks.filter(k => k === 'blackout' || k === 'steam');
      if (opts.length) triggerGimmick(g, pick(opts));
    }
  }
}
function triggerGimmick(g, k) {
  if (k === 'blackout') { g.blackout = 16; banner(g, '停電！', 'しばらく真っ暗。作業も少し遅くなる'); }
  if (k === 'steam') {
    const zs = zonesOf(g).filter(z => z.stage <= g.stage && z.kind !== 'corr');
    const zn = pick(zs); g.steam = { zone: zn.id, t: 20 };
    banner(g, '湯気がもくもく！', `${zn.name}が湯気で見えにくい`);
  }
}
function updateCustomers(g, dt) {
  const gr = grid(g);
  const dq = deskQueue(g), rq = regQueue(g);
  const lampZones = {};
  for (const s of g.stations) if (s.type === 'lamp') { const zn = zoneKindAt(g, s.x + 0.5, s.z + 0.5); if (zn) lampZones[zn.id] = (lampZones[zn.id] || 0) + 1; }
  const clean = cleanliness(g);
  const remove = [];
  for (const c of g.customers) {
    c.moving = false;
    const speed = c.type === 'hasty' ? 3.0 : 2.4;
    let drain = 0;
    switch (c.st) {
      case 'enter': case 'qdesk': {
        const i = dq.indexOf(c); const slot = deskSlot(g, i);
        if (!c.path || c._slot !== i) { c.path = pathToPoint(g, c, slot.x, slot.z); c._slot = i; }
        const arrived = followPath(c, dt, speed);
        if (arrived) { c.st = 'qdesk'; c.ry = Math.PI; c.moving = false; }
        drain = c.st === 'qdesk' ? 1 : 0.3;
        c.bub = i === 0 && c.st === 'qdesk' ? '🛎️' : null;
        break;
      }
      case 'checkin': c.bub = c.type === 'indecisive' ? '🤔' : '📝'; break;
      case 'complain': {
        drain = 1.6; c.bub = '💢';
        c.ry = Math.PI;
        break;
      }
      case 'toShower': {
        const sh = stById(g, c.target);
        if (!sh) { c.st = 'toWait'; c.path = null; break; }
        if (!c.path) c.path = pathToStation(g, c, sh);
        if (!c.path) { c.st = 'toWait'; break; }
        if (followPath(c, dt, speed)) {
          c.st = 'shower'; c.t = 6; sh.busy = c.id;
          if (sh.clean < 40) addMod(c, sh.clean < 15 ? -20 : -12, 'シャワーが汚い');
          sh.clean = Math.max(0, sh.clean - 30);
        }
        c.bub = '🚿';
        break;
      }
      case 'shower': case 'toilet': {
        c.t -= dt; c.bub = c.st === 'shower' ? '🚿' : '🚽';
        if (c.t <= 0) {
          const s = stById(g, c.target); if (s) s.busy = 0;
          c.st = 'toWait'; c.path = null;
        }
        break;
      }
      case 'toToilet': {
        const tl = stById(g, c.target);
        if (!tl || tl.busy) { c.st = 'toWait'; c.path = null; break; }
        if (!c.path) c.path = pathToStation(g, c, tl);
        if (!c.path) { c.st = 'toWait'; break; }
        if (followPath(c, dt, speed)) {
          c.st = 'toilet'; c.t = 4; tl.busy = c.id;
          if (tl.clean < 40) addMod(c, -10, 'トイレが汚い');
          tl.clean = Math.max(0, tl.clean - 25);
        }
        break;
      }
      case 'toWait': case 'wait': {
        if (!c.seat || (c.seat.sid && !stById(g, c.seat.sid))) { assignSeat(g, c); c.path = null; }
        if (c.st === 'toWait') {
          if (!c.path) c.path = pathToPoint(g, c, c.seat.x, c.seat.z) || [];
          if (followPath(c, dt, speed)) { c.st = 'wait'; c.t = 0; }
        } else {
          c.t += dt;
          // トイレ
          if (!c.toiletDone && c.t > 6) {
            c.toiletDone = true;
            const tl = stationsOf(g, 'toilet').find(s => !s.busy);
            if (tl) { c.st = 'toToilet'; c.target = tl.id; c.path = null; c.seat = null; break; }
          }
          // 待っている間に空いた良い席へ
          if (c.seat && !c.seat.sit && Math.random() < dt * 0.3) {
            const old = c.seat; assignSeat(g, c);
            if (c.seat.sit) { c.st = 'toWait'; c.path = null; } else c.seat = old;
          }
        }
        const zn = zoneKindAt(g, c.x, c.z);
        const lamps = zn ? Math.min(2, lampZones[zn.id] || 0) : 0;
        drain = (c.seat && c.seat.sit ? 0.65 : 1.0) * (1 - lamps * 0.12) * (zn && zn.kind === 'lounge' ? 0.6 : 1);
        if (c.seat && c.seat.sit && c.st === 'wait') { const s = stById(g, c.seat.sid); if (s && s.lux) drain *= 0.7; }
        c.bub = c.st === 'wait' ? (c.pat < 0.35 ? '😤' : '💤') : null;
        break;
      }
      case 'follow': {
        const a = actorByKey(g, c.leader);
        if (!a || !a.carry || a.carry.t !== 'guest' || a.carry.cid !== c.id || (a.conn === false)) {
          c.leader = null; c.st = 'toWait'; c.path = null; break;
        }
        const tx = a.x - Math.sin(a.ry) * 0.75, tz = a.z - Math.cos(a.ry) * 0.75;
        const d = Math.hypot(tx - c.x, tz - c.z);
        if (d > 0.3) {
          c._ft = (c._ft || 0) - dt;
          if (!c.path || c._ft <= 0) { c.path = pathToPoint(g, c, tx, tz) || [{ x: tx, z: tz }]; c._ft = 0.4; }
          followPath(c, dt, Math.max(speed, P_SPEED * 1.05) * (d > 3 ? 1.5 : 1));
        }
        c.bub = '🚶';
        break;
      }
      case 'treat': {
        const bed = stById(g, c.bed);
        if (!bed) { c.st = 'toReg'; break; }
        const ctr = stCenter(bed); c.x = ctr.x; c.z = ctr.z; c.ry = bed.rot ? Math.PI / 2 : 0;
        c.bub = c.req > 0 ? '💆' : null;
        break;
      }
      case 'toReg': case 'qreg': {
        const i = rq.indexOf(c); const slot = regSlot(g, i);
        if (!c.path || c._slot !== i) { c.path = pathToPoint(g, c, slot.x, slot.z); c._slot = i; }
        if (followPath(c, dt, speed)) { c.st = 'qreg'; c.ry = Math.PI; }
        drain = c.st === 'qreg' ? 0.5 : 0;
        c.bub = i === 0 && c.st === 'qreg' ? '💳' : null;
        break;
      }
      case 'pay': c.bub = '💳'; break;
      case 'toRant': { // 受付の横まで詰め寄る
        const d = stationsOf(g, 'desk')[0]; const tx = d.x + 2.4, tz = d.z + 1.4;
        if (!c.path) c.path = pathToPoint(g, c, tx, tz) || [{ x: tx, z: tz }];
        c.bub = '💢';
        if (followPath(c, dt, speed * 1.35) || c.path.length === 0) { c.st = 'rant'; c.ry = Math.PI; fx(g, c.x, c.z, '責任者を呼べ！', '#d2614a'); for (const p of g.players) p.expr = { k: 'surprised', t: 1.4 }; g.rep = clamp(g.rep - 0.02, 0.5, 5); }
        break;
      }
      case 'rant': c.bub = '💢'; c.rantT -= dt; c.ry = Math.PI + Math.sin(g.time * 14) * 0.25; if (c.rantT <= 0) { c.st = 'leave'; c.path = null; } break;
      case 'leave': {
        const ep = exitPoint(c);
        if (!c.path) c.path = pathToPoint(g, c, ep.x, ep.z) || [{ x: ep.x, z: ep.z }];
        if (followPath(c, dt, speed * 1.1) || c.path.length === 0) remove.push(c);
        if (!c.angry) c.bub = c.bubLeave || null;
        break;
      }
      case 'pwait': {
        drain = 0.5; c.bub = '🚏';
        const pp = PICKUP_POINTS[c.pickup]; c.x = pp.x; c.z = pp.z; c.ry = 0;
        break;
      }
      case 'car': {
        const car = g.cars.find(k => k.id === c.car);
        if (car) { c.x = car.x; c.z = car.z; } else { c.st = 'enter'; c.qT = g.time; c.path = null; }
        c.bub = null;
        break;
      }
    }
    if (drain > 0 && (g.phase === 'open' || g.phase === 'closing')) {
      let rate = drain / (70 * c.patMul);
      if (clean < 60) rate *= 1.2;
      c.pat -= rate * dt;
      if (c.pat <= 0) {
        if (c.st === 'qreg') { // 支払いはするが大不満
          addMod(c, -25, '会計で待たされた');
          payCustomer(g, c, null);
        } else if (c.st === 'complain') {
          g.rep = clamp(g.rep - 0.12, 0.5, 5);
          customerLeave(g, c, true, 'クレームを放置されて');
        } else {
          customerLeave(g, c, true, c.st === 'pwait' ? '迎えが来ず' : '待ちきれず');
        }
      }
    }
    if (c.st === 'leave' && c.path && c.path.length === 0) remove.push(c);
  }
  if (remove.length) g.customers = g.customers.filter(c => !remove.includes(c));
}

function payCustomer(g, c, actor) {
  const course = COURSES.find(k => k.id === c.course);
  const lv = PRICE_LEVELS[g.priceLevel];
  if (lv.sat) addMod(c, lv.sat, lv.sat > 0 ? 'お手頃価格' : '料金が高い');
  const sat = clamp(Math.round(c.sat), 0, 100);
  const night = timeOfDay(g).k === 'night';
  const price = Math.round(course.price * lv.mult * (night ? NIGHT_MULT : 1) / 100) * 100;
  const def = CTYPES[c.type];
  let tip = sat > 60 ? Math.round(price * def.tip * (sat - 60) / 40 / 100) * 100 : 0;
  if (c.type === 'vip' && sat > 75) tip += 5000;
  const total = price + tip;
  { const ps = pstat(g, actor); if (ps) ps.sales += total; }
  g.cash += total; g.sales += total; g.totals.sales += total;
  g.stats.served++; g.totals.served++;
  g.stats.sats.push(sat); if (g.stats.sats.length > 40) g.stats.sats.shift();
  g.rep = clamp(g.rep + (sat - 58) / 380 * (c.type === 'vip' ? 2 : 1), 0.5, 5);
  if (sat >= 55) g.regulars = Math.min(12, g.regulars + (sat - 40) / 100);
  const face = sat >= 85 ? '😍' : sat >= 65 ? '😊' : sat >= 45 ? '😐' : '😠';
  c.bubLeave = face;
  fx(g, c.x, c.z, (night ? '🌙' : '') + '+' + yen(total) + (tip ? ' (チップ' + yen(tip) + ')' : ''), '#ffe066');
  const worst = c.mods.filter(m => m[0] < 0).sort((a, b) => a[0] - b[0])[0];
  const best = c.mods.filter(m => m[0] > 0).sort((a, b) => b[0] - a[0])[0];
  const why = sat >= 65 && best ? `「${best[1]}」` : worst ? `「${worst[1]}」` : '';
  log(g, `${face} ${c.name} 満足度${sat} ${yen(total)} ${why}`, sat >= 60 ? 'good' : 'bad');
  if (actor) actor.expr = { k: sat >= 60 ? 'happy' : 'surprised', t: 1.6 };
  if (c.res) { const r = g.reservations.find(r => r.id === c.res); if (r) r.status = 'done'; }
  c.st = 'leave'; c.path = null; c.angry = false;
}

// ---------------------------------------------------------------- インタラクション
function custOfBed(g, bed) { return bed.cid ? custById(g, bed.cid) : null; }
function deskFront(g) {
  const q = deskQueue(g); const f = q[0];
  if (!f) return null;
  const s = deskSlot(g, 0);
  if ((f.st === 'qdesk' || f.st === 'complain' || f.st === 'checkin') && Math.hypot(f.x - s.x, f.z - s.z) < 0.7) return f;
  return null;
}
function regFront(g) {
  const q = regQueue(g); const f = q[0];
  if (!f) return null;
  const s = regSlot(g, 0);
  if ((f.st === 'qreg' || f.st === 'pay') && Math.hypot(f.x - s.x, f.z - s.z) < 0.7) return f;
  return null;
}
function pcBoost(g) {
  const d = stationsOf(g, 'desk')[0]; if (!d) return 1;
  const n = stationsOf(g, 'pc').filter(p => Math.hypot(p.x - d.x, p.z - d.z) <= 3.5).length;
  return 1 / (1 + 0.3 * Math.min(2, n));
}
function staffSkill(a, kind) {
  if (a.key[0] === 'p') return a.skill;
  const s = a.skills;
  switch (kind) {
    case 'answer': case 'calm': case 'checkin': case 'checkout': case 'confirm': return s.rec;
    case 'start': case 'care': return s.ther;
    case 'drive': return s.drive;
    default: return s.clean;
  }
}
function cands(g, a) {
  const out = [];
  const c = a.carry; const ax = a.x, az = a.z;
  if (a.car) return out;
  for (const st of g.stations) {
    const d = distRect(ax, az, st);
    if (d > RANGE) continue;
    const add = (k, need, pri, rep) => out.push({ tk: 's' + st.id, k, need, pri, d, rep: !!rep, st });
    if (a.mv && !c && ST[st.type].move && stationIdle(g, st)) { add('grab', 0, 20); continue; }
    switch (st.type) {
      case 'phone': if (!c && g.calls.length) add('answer', 1.0, 9); break;
      case 'desk': {
        if (c) break;
        const f = deskFront(g);
        if (f && f.st === 'complain') add('calm', 2.2, 9);
        else if (f && f.st === 'qdesk') {
          let need = f.type === 'indecisive' ? 3.4 : 1.6;
          if (f.res) need *= 0.7;
          if (g.bigDesk) need *= 0.7;
          need *= pcBoost(g);
          add('checkin', need, 8);
        }
        break;
      }
      case 'register': if (!c) { const f = regFront(g); if (f && f.st === 'qreg') add('checkout', 1.3, 8); } break;
      case 'pc':
        if (!c && g.inbox.length) add('confirm', 1.2, 7);
        else if (!c && needOrder(g)) add('order', 1.0, 5);
        else if (!c && needTowelOrder(g)) add('ordertowel', 1.0, 5);
        break;
      case 'bed': {
        if (!c && st.st === 'dirty') add('bedclean', 2.0, 7);
        else if (!c && st.st === 'busy') { const cu = custOfBed(g, st); if (cu && cu.req > 0) add('care', 1.0, 9); }
        else if (c && c.t === 'towel' && st.st === 'notowel') add('towel', 0.6, 8);
        else if (c && c.t === 'guest' && st.st === 'ready') add('start', 1.5, 9);
        break;
      }
      case 'shelf':
        if (!c && st.n > 0) add('take', 0.35, 4, true);
        else if (c && c.t === 'towel' && st.n < ST.shelf.cap) add('deposit', 0.3, 5, true);
        break;
      case 'washer': case 'dryer': {
        const want = st.type === 'washer' ? 'dirty' : 'wet';
        if (st.st === 'broken') { if (!c) add('repair', 4.0, 6); break; }
        if (!c && st.st === 'done') add('unload', 0.5, 7);
        else if (c && c.t === want && (st.st === 'idle' || (st.st === 'load' && st.n < ST[st.type].cap))) add('load', 0.5, 7);
        break;
      }
      case 'basket':
        if (c && c.t === 'dirty' && st.n < ST.basket.cap) add('deposit', 0.3, 6);
        else if (!c && st.n > 0) add('take', 0.3, 3, true);
        break;
      case 'bin': if (!c && st.n > 0) add('trash', 0.6, st.n >= ST.bin.cap ? 6 : 3); break;
      case 'dumpster': if (c && c.t === 'trash') add('dump', 0.3, 8); break;
      case 'supply': if (c && c.t === 'box') add('restock', 0.8, 8); break;
      case 'shower': case 'toilet': if (!c && st.clean < 95 && !st.busy) add('bathclean', 2.0, st.clean < 40 ? 6 : 4); break;
    }
  }
  if (!c) {
    for (const cu of g.customers) {
      if ((cu.st === 'wait' || cu.st === 'toWait') && cu.checked) {
        const d = Math.hypot(cu.x - ax, cu.z - az);
        if (d < 1.1) out.push({ tk: 'c' + cu.id, k: 'lead', need: 0, pri: 6, d, cu });
      }
    }
    for (const sp of g.spots) {
      const d = Math.hypot(sp.x - ax, sp.z - az);
      if (d < 0.9) out.push({ tk: 'x' + sp.id, k: sp.t === 'leak' ? 'fix' : 'mop', need: sp.t === 'leak' ? 3.0 : sp.t === 'puddle' || sp.t === 'foam' || sp.t === 'wet' ? 1.4 : 1.1, pri: sp.t === 'leak' ? 7 : 4, d, sp });
    }
    for (const it of g.items) {
      const d = Math.hypot(it.x - ax, it.z - az);
      if (d < 0.9) out.push({ tk: 'i' + it.id, k: 'pick', need: 0, pri: 5, d, it });
    }
    for (const car of g.cars) {
      const d = Math.hypot(car.x - ax, car.z - az);
      if (d < 1.5) {
        if (car.broken) out.push({ tk: 'k' + car.id, k: 'repair', need: 4.0, pri: 6, d, car });
        else if (!car.driver) out.push({ tk: 'k' + car.id, k: 'enter', need: 0, pri: 3, d, car });
      }
    }
  }
  return out;
}
function needTowelOrder(g) {
  const tw = g.stations.filter(s => s.type === 'shelf').reduce((a, s) => a + (s.n || 0), 0);
  return tw < 3 && !g.deliveries.some(d => d.k === 'towel') && !g.items.some(i => i.t === 'towel' && i.n >= 3) && g.cash >= TOWEL_ORDER.price && g.phase !== 'result';
}
function needOrder(g) {
  return supplyTotal(g) < 4 && !g.deliveries.length && !g.items.some(i => i.t === 'box') && g.cash >= 3000 && g.phase !== 'result';
}
function stationIdle(g, st) {
  if (st.type === 'bed') return st.st !== 'busy';
  if (st.type === 'washer' || st.type === 'dryer') return st.st === 'idle';
  if (st.type === 'shower' || st.type === 'toilet') return !st.busy;
  if (st.type === 'sofa') return !g.customers.some(c => c.seat && c.seat.sid === st.id);
  return true;
}
function bestCand(g, a, list) {
  if (!list.length) return null;
  const fx_ = Math.sin(a.ry), fz = Math.cos(a.ry);
  let best = null, bs = -1e9;
  for (const c of list) {
    let tx, tz;
    if (c.st) { const ct = stCenter(c.st); tx = ct.x; tz = ct.z; }
    else { const o = c.cu || c.sp || c.it || c.car; tx = o.x; tz = o.z; }
    const vx = tx - a.x, vz = tz - a.z; const l = Math.hypot(vx, vz) || 1;
    const facing = (vx * fx_ + vz * fz) / l; // -1..1
    const s = c.pri * 10 - c.d * 4 + facing * 3;
    if (s > bs) { bs = s; best = c; }
  }
  return best;
}
function carryCap(t) { return t === 'towel' ? 4 : (t === 'dirty' || t === 'wet') ? 6 : 1; }

// ---- その日の働きぶり（MVP・称号用）
const WORK_CAT = { order: 'desk', ordertowel: 'desk', start: 'ther', care: 'ther', checkin: 'desk', checkout: 'desk', lead: 'desk', answer: 'desk', confirm: 'desk', calm: 'calm',
  towel: 'towel', take: 'towel', deposit: 'towel', load: 'towel', unload: 'towel', bedclean: 'towel',
  bathclean: 'clean', mop: 'clean', fix: 'clean', repair: 'clean', trash: 'clean', dump: 'clean', restock: 'clean', pick: 'clean', enter: 'drive' };
function pstat(g, a) {
  if (!a || !a.key || a.key[0] !== 'p') return null;
  g.pstats = g.pstats || {};
  return g.pstats[a.slot] || (g.pstats[a.slot] = { ther: 0, desk: 0, calm: 0, towel: 0, clean: 0, drive: 0, sales: 0 });
}
function applyCand(g, a, cd) {
  const r = applyCand0(g, a, cd);
  if (r !== false) { const ps = pstat(g, a), cat = WORK_CAT[cd.k]; if (ps && cat) ps[cat]++; }
  return r;
}
const TITLES = { ther: 'ゴッドハンド', desk: '受付の顔', calm: 'クレーム処理係', towel: 'タオル運びの鬼', clean: 'お掃除番長', drive: '送迎ドライバー', sales: '売上王' };
function dayAwards(g) {
  const ps = g.pstats || {};
  const list = g.players.filter(p => ps[p.slot] || p.conn).map(p => {
    const s = Object.assign({ ther: 0, desk: 0, calm: 0, towel: 0, clean: 0, drive: 0, sales: 0 }, ps[p.slot] || {});
    const score = Math.round(s.sales / 1000 + s.ther * 4 + s.desk * 1.5 + s.calm * 3 + s.towel + s.clean * 1.5 + s.drive * 2);
    return { slot: p.slot, name: p.name, char: p.char, s, score, title: '' };
  });
  // 称号：その人が「みんなの中で一番得意だった項目」から、強い順に重ならないよう配る
  const cats = ['sales', 'ther', 'calm', 'desk', 'towel', 'clean', 'drive'];
  const mx = {}; for (const c of cats) mx[c] = Math.max(0, ...list.map(x => x.s[c]));
  const cand = [];
  for (const x of list) for (const c of cats) if (x.s[c] > 0 && (c !== 'calm' || x.s.calm >= 2)) cand.push({ x, c, v: x.s[c] / mx[c] + (x.s[c] === mx[c] ? 1 : 0) });
  cand.sort((a, b) => b.v - a.v);
  const usedC = new Set();
  for (const k of cand) if (!k.x.title && !usedC.has(k.c)) { k.x.title = TITLES[k.c]; usedC.add(k.c); }
  for (const x of list) if (!x.title) x.title = x.score > 0 ? 'なんでも屋' : '見習い';
  list.sort((a, b) => b.score - a.score);
  if (list.length && list[0].score > 0) list[0].mvp = true;
  return list;
}
function applyCand0(g, a, cd) {
  const st = cd.st;
  switch (cd.k) {
    case 'grab': {
      g.stations = g.stations.filter(s => s !== st); g.layoutVer++;
      a.carry = { t: 'furn', s: st };
      break;
    }
    case 'answer': {
      g.calls.shift();
      const r = Math.random();
      const canPickup = g.cars.some(k => !k.broken);
      if (r < 0.15 && g.clock > 0) {
        g.rep = clamp(g.rep + 0.01, 0.5, 5);
        log(g, '📞 問い合わせに丁寧に対応した', 'good');
      } else {
        const loc = canPickup && Math.random() < 0.4 ? pick(['station', 'hotel']) : null;
        const t = g.clock + rnd(loc ? 40 : 50, 180);
        const res = makeReservation(g, 'phone', t, loc);
        if (res) log(g, `📞 電話予約 ${clockText(res.time)} ${res.name} ${COURSES.find(x => x.id === res.course).name}${loc ? ' 【' + PICKUP_POINTS[loc].name + 'へ送迎】' : ''}${res.nomName ? ' 指名:' + res.nomName : ''}`, 'info');
        else log(g, '📞 本日は予約がいっぱいとお伝えした', 'info');
      }
      break;
    }
    case 'confirm': {
      const m = g.inbox.shift();
      if (m) {
        const res = makeReservation(g, 'net', m.time);
        if (res) log(g, `💻 ネット予約を確定 ${clockText(res.time)} ${res.name}`, 'info');
      }
      break;
    }
    case 'order': if (needOrder(g)) command(g, -1, { c: 'order' }); break;
    case 'ordertowel': if (needTowelOrder(g)) command(g, -1, { c: 'order', kind: 'towel' }); break;
    case 'calm': {
      const f = deskFront(g);
      if (f) { f.st = 'qdesk'; f.calmed = true; f.pat = Math.max(f.pat, 0.6); addMod(f, 8, '丁寧に対応してくれた'); fx(g, f.x, f.z, 'なだめた!', '#9be7ff'); }
      break;
    }
    case 'checkin': {
      const f = deskFront(g);
      if (!f) break;
      if (f.type === 'claimer' && !f.calmed && Math.random() < 0.6) {
        f.st = 'complain'; g.stats.complaints++;
        log(g, `💢 ${f.name}がクレーム中！受付でなだめよう`, 'bad');
        break;
      }
      f.checked = true;
      if (f.pat < 0.5) addMod(f, -(0.5 - f.pat) * 30, '受付で待たされた');
      const cl = cleanliness(g);
      addMod(f, (cl - 70) / (f.type === 'vip' ? 2 : 3.5), cl >= 70 ? '店内が清潔' : '店内が汚い');
      f.pat = Math.min(1, f.pat + 0.45);
      const course = COURSES.find(x => x.id === f.course);
      const sh = stationsOf(g, 'shower');
      if (course.shower && sh.length) {
        const s = sh.find(x => !x.busy) || sh[0];
        f.st = 'toShower'; f.target = s.id; f.path = null;
      } else { f.st = 'toWait'; f.path = null; f.seat = null; }
      fx(g, f.x, f.z, course.name, '#c9b6ff');
      break;
    }
    case 'checkout': {
      const f = regFront(g);
      if (f) payCustomer(g, f, a);
      break;
    }
    case 'lead': {
      const cu = cd.cu;
      cu.st = 'follow'; cu.leader = a.key; cu.seat = null; cu.path = null;
      a.carry = { t: 'guest', cid: cu.id };
      break;
    }
    case 'start': {
      const cu = custById(g, a.carry.cid);
      if (!cu) { a.carry = null; break; }
      if (supplyTotal(g) <= 0) { log(g, '⚠️ 備品切れ！施術できない。備品を発注しよう', 'bad'); fx(g, a.x, a.z, '備品切れ!', '#ff6b6b'); return false; }
      const sup = stationsOf(g, 'supply').filter(s => s.n > 0).sort((x, y) => y.n - x.n)[0]; sup.n--;
      const course = COURSES.find(x => x.id === cu.course);
      cu.st = 'treat'; cu.bed = st.id; cu.leader = null; cu.path = null;
      st.st = 'busy'; st.cid = cu.id; st.t = 0; st.dur = course.min * TREAT_RATE; st.ther = a.key;
      st.therName = a.name;
      const sk = staffSkill(a, 'start');
      addMod(cu, (sk - 3) * 5, sk >= 3 ? '施術が上手' : '施術がいまいち');
      if (cu.nom) { if (cu.nom === a.key) addMod(cu, 12, '指名のセラピスト'); else addMod(cu, -8, '指名と違う'); }
      if (st.lux) addMod(cu, 8, '高級ベッド');
      const zn = zoneKindAt(g, st.x + 0.5, st.z + 0.5);
      const lamps = g.stations.filter(s => s.type === 'lamp' && zoneKindAt(g, s.x + 0.5, s.z + 0.5) === zn).length;
      if (lamps) addMod(cu, Math.min(2, lamps) * 4, '素敵な照明');
      if (zn && zn.kind === 'vip') addMod(cu, cu.type === 'vip' ? 14 : 5, 'VIPルーム');
      else if (cu.type === 'vip' && g.stage >= 4) addMod(cu, -6, 'VIPルームじゃない');
      if (course.vip && !(zn && zn.kind === 'vip')) addMod(cu, -10, 'VIPルームが使えない');
      const bin = binFor(g, st);
      if (bin && bin.n >= ST.bin.cap) addMod(cu, -6, 'ゴミ箱があふれていた');
      cu.nextReq = rnd(st.dur * 0.25, st.dur * 0.55); cu.reqs = course.min >= 120 ? 2 : 1;
      a.carry = null;
      fx(g, st.x + 0.5, st.z + 0.5, '施術開始', '#b7f5c4');
      if (supplyTotal(g) <= 2) log(g, '⚠️ 備品が残りわずか', 'bad');
      break;
    }
    case 'care': {
      const cu = custOfBed(g, st);
      if (cu) { cu.req = 0; addMod(cu, 3, '気配りが良い'); fx(g, cu.x, cu.z, 'ケアOK', '#b7f5c4'); }
      break;
    }
    case 'bedclean': st.st = 'notowel'; a.carry = { t: 'dirty', n: 1 }; break;
    case 'towel': st.st = 'ready'; a.carry.n--; if (a.carry.n <= 0) a.carry = null; break;
    case 'take': {
      if (st.type === 'shelf') {
        if (a.carry && a.carry.t !== 'towel') return false;
        if (!a.carry) a.carry = { t: 'towel', n: 0 };
        if (a.carry.n >= carryCap('towel')) return false;
        st.n--; a.carry.n++;
      } else if (st.type === 'basket') {
        if (a.carry && a.carry.t !== 'dirty') return false;
        if (!a.carry) a.carry = { t: 'dirty', n: 0 };
        if (a.carry.n >= carryCap('dirty')) return false;
        st.n--; a.carry.n++;
      }
      break;
    }
    case 'deposit': {
      if (st.type === 'shelf') { st.n++; a.carry.n--; }
      else if (st.type === 'basket') { const k = Math.min(a.carry.n, ST.basket.cap - st.n); st.n += k; a.carry.n -= k; }
      if (a.carry.n <= 0) a.carry = null;
      break;
    }
    case 'load': {
      const cap = ST[st.type].cap;
      const k = Math.min(a.carry.n, cap - st.n);
      st.n += k; a.carry.n -= k; if (a.carry.n <= 0) a.carry = null;
      st.st = 'load'; st.t = 2.5;
      break;
    }
    case 'unload': {
      if (a.carry) return false;
      a.carry = { t: st.out, n: st.n }; st.n = 0; st.st = 'idle';
      break;
    }
    case 'repair': {
      if (cd.car) { cd.car.broken = false; log(g, '🔧 送迎車を修理した', 'good'); }
      else { st.st = st.prev || 'idle'; st.prev = null; log(g, `🔧 ${ST[st.type].name}を修理した`, 'good'); }
      break;
    }
    case 'trash': a.carry = { t: 'trash', n: st.n }; st.n = 0; break;
    case 'dump': a.carry = null; fx(g, st.x + 0.5, st.z + 0.5, 'ポイ', '#ddd'); break;
    case 'restock': {
      const k = Math.min(10, ST.supply.cap - st.n);
      if (k <= 0) return false;
      st.n += k; a.carry = null; fx(g, st.x + 0.5, st.z + 0.5, '備品+' + k, '#b7f5c4');
      break;
    }
    case 'bathclean': st.clean = 100; fx(g, st.x + 0.5, st.z + 0.5, 'ピカピカ✨', '#9be7ff'); break;
    case 'mop': g.spots = g.spots.filter(s => s !== cd.sp); break;
    case 'fix': {
      g.spots = g.spots.filter(s => s !== cd.sp);
      log(g, '🔧 水漏れを修理した！水たまりも拭こう', 'good');
      break;
    }
    case 'pick': {
      const it = cd.it;
      g.items = g.items.filter(x => x !== it);
      a.carry = { t: it.t, n: it.n };
      break;
    }
    case 'enter': {
      const car = cd.car;
      car.driver = a.key; a.car = car.id; a.x = car.x; a.z = car.z;
      break;
    }
  }
  return true;
}
function binFor(g, bed) {
  const zn = zoneKindAt(g, bed.x + 0.5, bed.z + 0.5);
  let best = null, bd = 1e9;
  for (const b of g.stations) {
    if (b.type !== 'bin') continue;
    const d = Math.hypot(b.x - bed.x, b.z - bed.z) + (zoneKindAt(g, b.x + 0.5, b.z + 0.5) === zn ? 0 : 20);
    if (d < bd) { bd = d; best = b; }
  }
  return best;
}

// 作業の進行 (プレイヤー・NPC共通)
// 一度始めた作業は範囲内にいる限り自動で進む（離れるとキャンセル）
function tickAction(g, a, dt, start, onlyTk) {
  if (a.act) {
    const list = cands(g, a);
    const cd = list.find(x => x.tk === a.act.tk && x.k === a.act.k);
    if (!cd) { a.act = null; return false; }
    a.act.t += dt;
    if (a.act.t >= a.act.need) {
      const ok = applyCand(g, a, cd);
      a.act = null;
      if (ok !== false && cd.rep) {
        const nx = cands(g, a).find(x => x.tk === cd.tk && x.k === cd.k);
        if (nx) a.act = { tk: nx.tk, k: nx.k, need: nx.need * actorMul(a, nx.k), t: 0 };
      }
    }
    return true;
  }
  if (!start) return false;
  let list = cands(g, a);
  if (onlyTk) list = list.filter(x => x.tk === onlyTk.tk && (!onlyTk.k || x.k === onlyTk.k));
  const cd = bestCand(g, a, list);
  if (!cd) return false;
  if (cd.need <= 0) { applyCand(g, a, cd); return true; }
  a.act = { tk: cd.tk, k: cd.k, need: cd.need * actorMul(a, cd.k), t: 0 };
  return true;
}
function actorMul(a, k) {
  const sk = staffSkill(a, k);
  return 1 / (0.55 + sk * 0.15) * (curG && curG.blackout > 0 ? 1.3 : 1);
}

// ---------------------------------------------------------------- 置く/捨てる/配置
function frontTile(a) {
  const dx = Math.sin(a.ry), dz = Math.cos(a.ry);
  let sx = 0, sz = 0;
  if (Math.abs(dx) > Math.abs(dz)) sx = Math.sign(dx); else sz = Math.sign(dz);
  return { tx: Math.floor(a.x) + sx, tz: Math.floor(a.z) + sz, sx, sz };
}
function placementRect(a, type, rot) {
  const d = ST[type]; const w = rot ? d.h : d.w, h = rot ? d.w : d.h;
  const f = frontTile(a);
  let x0, z0;
  if (f.sz > 0) { x0 = f.tx - ((w - 1) >> 1); z0 = f.tz; }
  else if (f.sz < 0) { x0 = f.tx - ((w - 1) >> 1); z0 = f.tz - h + 1; }
  else if (f.sx > 0) { x0 = f.tx; z0 = f.tz - ((h - 1) >> 1); }
  else { x0 = f.tx - w + 1; z0 = f.tz - ((h - 1) >> 1); }
  return { x: x0, z: z0, w, h };
}
function canPlace(g, type, x, z, rot) {
  const gr = grid(g);
  const d = ST[type]; const w = rot ? d.h : d.w, h = rot ? d.w : d.h;
  for (let tz = z; tz < z + h; tz++) for (let tx = x; tx < x + w; tx++) {
    if (tx < 0 || tz < 0 || tx >= W || tz >= H) return false;
    const i = idx(tx, tz);
    if (gr.t[i] !== 1 || gr.occ[i]) return false;
    if (RESERVED_TILES.some(r => r[0] === tx && r[1] === tz)) return false;
    const pl = g.players.concat(g.staff).concat(g.customers);
    if (pl.some(o => !o.absent && Math.floor(o.x) === tx && Math.floor(o.z) === tz)) return false;
  }
  // 連結チェック: 置いたことで「新しく」行けなくなる設備・ドアが無いか（元から行けない所は問わない）
  const before = unreachable(g, gr, null);
  const after = unreachable(g, gr, { type, x, z, rot });
  for (const k of after) if (!before.has(k)) return false;
  return true;
}
// 入口から行けない設備・ドアの一覧（extra: 仮に置く設備）
function unreachable(g, gr, extra) {
  const occ = new Int32Array(gr.occ);
  if (extra) { const d = ST[extra.type]; const w = extra.rot ? d.h : d.w, h = extra.rot ? d.w : d.h; for (let tz = extra.z; tz < extra.z + h; tz++) for (let tx = extra.x; tx < extra.x + w; tx++) occ[idx(tx, tz)] = -1; }
  const seen = new Uint8Array(W * H);
  const q = [idx(15, 18)]; seen[q[0]] = 1;
  const ok = (i) => gr.t[i] > 0 && gr.t[i] !== 3 && occ[i] === 0;
  while (q.length) {
    const i = q.pop(); const cx = i % W, cz = (i / W) | 0;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx, nz = cz + dz; if (nx < 0 || nz < 0 || nx >= W || nz >= H) continue;
      const ni = idx(nx, nz); if (seen[ni] || !ok(ni)) continue; seen[ni] = 1; q.push(ni);
    }
  }
  const out = new Set();
  for (let i = 0; i < W * H; i++) if (gr.t[i] === 2 && !seen[i] && ((i / W) | 0) !== 19) out.add('d' + i);
  const all = extra ? g.stations.concat([Object.assign({ id: 'new' }, extra)]) : g.stations;
  for (const st of all) {
    const f = fpOf(st); let reach = false;
    for (let tz = st.z - 1; tz <= st.z + f.h && !reach; tz++) for (let tx = st.x - 1; tx <= st.x + f.w && !reach; tx++) {
      if (tx < 0 || tz < 0 || tx >= W || tz >= H) continue;
      const inside = tx >= st.x && tx < st.x + f.w && tz >= st.z && tz < st.z + f.h;
      const diag = (tx < st.x || tx >= st.x + f.w) && (tz < st.z || tz >= st.z + f.h);
      if (inside || diag) continue;
      if (seen[idx(tx, tz)]) reach = true;
    }
    if (!reach) out.add('s' + st.id);
  }
  return out;
}
// 増設で開いたドアの前をふさぐ家具を、近くの空いている場所へ移動（無理なら売却扱いで返金）
function clearDoorways(g, stage) {
  for (const d of DOORS) {
    if (d[2] !== stage) continue;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const tx = d[0] + dx, tz = d[1] + dz;
      const st = g.stations.find(s => { const f = fpOf(s); return tx >= s.x && tx < s.x + f.w && tz >= s.z && tz < s.z + f.h; });
      if (!st || !ST[st.type].move) continue;
      g.stations = g.stations.filter(s => s !== st); g.layoutVer++;
      let spot = null;
      const zi = zoneAt(st.x, st.z);
      const zonesTry = (zi >= 0 ? [ZONES[zi]] : []).concat(ZONES.filter(z => z.stage <= g.stage && z.kind !== 'corr'));
      for (const zn of zonesTry) {
        for (let z = zn.z0; z <= zn.z1 && !spot; z++) for (let x = zn.x0; x <= zn.x1 && !spot; x++) {
          if (Math.abs(x - d[0]) + Math.abs(z - d[1]) <= 1) continue;
          if (canPlace(g, st.type, x, z, st.rot)) spot = { x, z };
        }
        if (spot) break;
      }
      if (spot) { st.x = spot.x; st.z = spot.z; g.stations.push(st); g.layoutVer++; log(g, `🪑 新しい通路の前にあった${ST[st.type].name}を移動しました`, 'info'); }
      else { g.cash += ST[st.type].price || 0; log(g, `🪑 通路をふさぐ${ST[st.type].name}を片付けました（返金）`, 'info'); }
    }
  }
}
function tryPlace(g, a) {
  if (a.place) {
    const type = a.place.type; const def = ST[type];
    if (g.cash < def.price) { log(g, 'お金が足りません', 'bad'); a.place = null; return; }
    const r = placementRect(a, type, a.place.rot);
    if (!canPlace(g, type, r.x, r.z, a.place.rot)) { fx(g, a.x, a.z, 'ここには置けない', '#ff6b6b'); return; }
    addExpense(g, '設備購入', def.price);
    const st = newStation(g, type, r.x, r.z, a.place.rot);
    if (type === 'shelf') st.n = 0;
    if (type === 'supply') st.n = 0;
    log(g, `🛒 ${def.name}を設置 (-${yen(def.price)})`, 'info');
    fx(g, r.x + 0.5, r.z + 0.5, '-' + yen(def.price), '#ff9f9f');
    a.place = null;
    unstuckAll(g);
    return;
  }
  if (a.carry && a.carry.t === 'furn') {
    const s = a.carry.s;
    const rot = a.carry.rot != null ? a.carry.rot : s.rot;
    const r = placementRect(a, s.type, rot);
    if (!canPlace(g, s.type, r.x, r.z, rot)) { fx(g, a.x, a.z, 'ここには置けない', '#ff6b6b'); return; }
    s.x = r.x; s.z = r.z; s.rot = rot; g.stations.push(s); g.layoutVer++;
    a.carry = null;
    unstuckAll(g);
  }
}
function restoreFurniture(g, a) {
  if (a.carry && a.carry.t === 'furn') { g.stations.push(a.carry.s); g.layoutVer++; a.carry = null; unstuckAll(g); }
}
function doDrop(g, a) {
  if (a.car) { exitCar(g, a); return; }
  if (a.place) { a.place = null; return; }
  if (!a.carry) return;
  const c = a.carry;
  if (c.t === 'guest') {
    const cu = custById(g, c.cid);
    if (cu) { cu.leader = null; cu.st = 'toWait'; cu.path = null; cu.seat = null; }
    a.carry = null; return;
  }
  if (c.t === 'furn') { restoreFurniture(g, a); return; }
  if (g.items.length > 30) return;
  g.items.push({ id: nid(g), t: c.t, n: c.n || 1, x: a.x + Math.sin(a.ry) * 0.4, z: a.z + Math.cos(a.ry) * 0.4 });
  a.carry = null;
}
// ---- 投げる：まっすぐ飛ばして、壁・家具に当たったらその手前に落ちる
// 当たった設備が受け取れる物（かご←汚れタオル、棚←タオル、ゴミ置き場←ゴミ など）なら、そのまま入る
const THROWABLE = new Set(['towel', 'dirty', 'wet', 'trash', 'box']);
const CATCH_KINDS = new Set(['deposit', 'load', 'dump', 'restock', 'towel']);
function stationAtPoint(g, x, z) {
  return g.stations.find(st => { const f = fpOf(st); return x >= st.x && x < st.x + f.w && z >= st.z && z < st.z + f.h; }) || null;
}
function throwPlan(g, a, dx, dz, pw) {
  const l = Math.hypot(dx, dz); if (!a || !a.carry || !THROWABLE.has(a.carry.t) || l < 1e-6) return null;
  dx /= l; dz /= l;
  const gr = grid(g), maxD = 1 + Math.max(0, Math.min(1, pw)) * 6;
  let px = a.x, pz = a.z, hit = null;
  for (let d = 0.25; d <= maxD + 1e-6; d += 0.08) {
    const x = a.x + dx * d, z = a.z + dz * d;
    if (!walkable(gr, Math.floor(x), Math.floor(z))) { const st = stationAtPoint(g, x, z); if (st && st.type === 'counter') continue; hit = st; break; }
    px = x; pz = z;
  }
  let accept = null;
  if (hit) {
    const fake = { key: a.key, slot: a.slot, x: px, z: pz, carry: Object.assign({}, a.carry), car: 0, mv: false, skill: a.skill };
    const cd = cands(g, fake).find(c => c.tk === 's' + hit.id && CATCH_KINDS.has(c.k));
    if (cd) accept = cd.k;
  }
  return { x0: a.x, z0: a.z, x: px, z: pz, st: hit, accept };
}
function doThrow(g, a, dx, dz, pw) {
  const plan = throwPlan(g, a, dx, dz, pw);
  if (!plan) { doDrop(g, a); return; }
  const c = a.carry;
  let left = Object.assign({}, c), into = false;
  if (plan.st && plan.accept) {
    const fake = { key: a.key, slot: a.slot, x: plan.x, z: plan.z, carry: left, car: 0, mv: false, skill: a.skill };
    for (let i = 0; i < 20 && fake.carry; i++) {
      const cd = cands(g, fake).find(k => k.tk === 's' + plan.st.id && CATCH_KINDS.has(k.k));
      if (!cd || applyCand(g, fake, cd) === false) break;
    }
    left = fake.carry; into = !left || (left.n || 1) < (c.n || 1);
  }
  const f = plan.st && into ? fpOf(plan.st) : null;
  const tx = f ? plan.st.x + f.w / 2 : plan.x, tz = f ? plan.st.z + f.h / 2 : plan.z;
  g.throws = (g.throws || []).filter(t => g.time - t.at < 2);
  g.throws.push({ id: nid(g), t: c.t, n: c.n || 1, x0: plan.x0, z0: plan.z0, x1: tx, z1: tz, at: g.time, into });
  if (left && g.items.length <= 30) g.items.push({ id: nid(g), t: left.t, n: left.n || 1, x: plan.x, z: plan.z, fly: g.time });
  a.carry = null; a.act = null;
  if (into) fx(g, tx, tz, 'ナイスシュート！', '#8dba9b');
}
function exitCar(g, a) {
  const car = g.cars.find(k => k.id === a.car);
  a.car = 0;
  if (!car) return;
  car.driver = null;
  // 降りる位置
  const gr = grid(g);
  let bx = car.x, bz = car.z, bd = 1e9;
  for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) {
    const tx = Math.floor(car.x) + dx, tz = Math.floor(car.z) + dz;
    if (!walkable(gr, tx, tz)) continue;
    const d = Math.hypot(dx, dz) + (gr.t[idx(tx, tz)] === 3 && tz > 20 ? 1.5 : 0);
    if (d < bd && d > 0.5) { bd = d; bx = tx + 0.5; bz = tz + 0.5; }
  }
  a.x = bx; a.z = bz;
  for (const cid of car.pax) {
    const cu = custById(g, cid);
    if (cu) { cu.st = 'enter'; cu.qT = g.time; cu.path = null; cu.x = bx; cu.z = bz; cu.car = 0; fx(g, bx, bz, '到着', '#b7f5c4'); }
  }
  car.pax = [];
}

// ---------------------------------------------------------------- 入力・プレイヤー
const DASH = { t: 0.2, cd: 0.6, mul: 2.7 };
function isSlippery(g, x, z) { return g.spots.some(s => (s.t === 'puddle' || s.t === 'foam' || s.t === 'wet') && Math.hypot(s.x - x, s.z - z) < 0.62); }
// 歩く1ステップ。o.vx/o.vz に速度を持ち、滑る床では慣性が強くなる。dashT>0 の間は速い
function walkStep(g, gr, o, mx, mz, dt) {
  const ml = Math.hypot(mx, mz);
  let tx = 0, tz = 0;
  if (ml > 0.1) { tx = mx / Math.max(1, ml); tz = mz / Math.max(1, ml); }
  if ((o.dashT || 0) > 0) { if (ml <= 0.1) { tx = Math.sin(o.ry || 0); tz = Math.cos(o.ry || 0); } }
  const slip = isSlippery(g, o.x, o.z);
  const sp = P_SPEED * ((o.dashT || 0) > 0 ? DASH.mul : 1) * (slip ? 1.1 : 1);
  const k = slip ? Math.min(1, dt * 2.2) : 1; // 滑る床はゆっくりしか向きが変わらない
  o.vx = (o.vx || 0) + (tx * sp - (o.vx || 0)) * k; o.vz = (o.vz || 0) + (tz * sp - (o.vz || 0)) * k;
  if (Math.hypot(o.vx, o.vz) < 0.05) { o.vx = 0; o.vz = 0; return false; }
  moveWithCollision(gr, o, o.vx * dt, o.vz * dt, 0.27);
  if (ml > 0.1) o.ry = Math.atan2(mx, mz);
  return true;
}
function applyPlayer(g, p, inp, dt) {
  p.moving = false;
  if (p.expr) { p.expr.t -= dt; if (p.expr.t <= 0) p.expr = null; }
  if (!p.conn) { p.act = null; return; }
  inp = inp || {};
  const gr = grid(g);
  const car = p.car ? g.cars.find(k => k.id === p.car) : null;
  if (p.car && !car) p.car = 0;
  // 移動
  const mx = clamp(inp.mx || 0, -1, 1), mz = clamp(inp.mz || 0, -1, 1);
  const ml = Math.hypot(mx, mz);
  if (car) {
    if (car.broken) { /* 動かない */ }
    else if (inp.x != null && inp.z != null) {
      // クライアント予測位置の検証
      const d = Math.hypot(inp.x - car.x, inp.z - car.z);
      if (d < 3 && !blockedCircle(gr, inp.x, inp.z, 0.45, true)) { car.x = inp.x; car.z = inp.z; }
      if (inp.ry != null) car.ry = inp.ry;
    } else if (ml > 0.1) {
      const sp = 7.0;
      moveWithCollision(gr, car, mx / Math.max(1, ml) * sp * dt, mz / Math.max(1, ml) * sp * dt, 0.45, true);
      car.ry = Math.atan2(mx, mz);
    }
    p.x = car.x; p.z = car.z; p.ry = car.ry; p.moving = ml > 0.1;
  } else if (inp.x != null && inp.z != null) {
    const d = Math.hypot(inp.x - p.x, inp.z - p.z);
    if (d < 2.5 && (!blockedCircle(gr, inp.x, inp.z, 0.27) || blockedCircle(gr, p.x, p.z, 0.27))) { p.x = inp.x; p.z = inp.z; }
    else if (d >= 2.5) { /* 大きすぎるズレは無視(サーバー位置に戻る) */ }
    if (inp.ry != null) p.ry = inp.ry;
    p.moving = ml > 0.1;
  } else {
    p.moving = walkStep(g, gr, p, mx, mz, dt);
  }
  // ダッシュ（ボタンを押した瞬間）
  const ds = inp.ds || 0;
  if (p._ds !== undefined && ds !== p._ds && (p.dashCD || 0) <= 0 && !p.car) { p.dashT = DASH.t; p.dashCD = DASH.cd; p.dashN = (p.dashN || 0) + 1; }
  p._ds = ds;
  if (p.dashT > 0) p.dashT -= dt; if (p.dashCD > 0) p.dashCD -= dt;
  // 濡れた床で、物を持って走ると滑って落とす
  if (!car && p.carry && THROWABLE.has(p.carry.t) && p.moving && isSlippery(g, p.x, p.z)) {
    p._slipT = (p._slipT || 0) + dt;
    if (p._slipT > 0.5 && Math.random() < dt * 0.9) {
      p._slipT = 0; const c = p.carry; p.carry = null; p.act = null;
      if (g.items.length <= 30) g.items.push({ id: nid(g), t: c.t, n: c.n || 1, x: p.x + Math.sin(p.ry) * 0.6, z: p.z + Math.cos(p.ry) * 0.6 });
      fx(g, p.x, p.z, 'つるっ！', '#7fb3d1'); p.expr = { k: 'surprised', t: 1.2 }; g.sfxEv = (g.sfxEv || 0) + 1;
    }
  } else p._slipT = 0;
  if (!car && blockedCircle(gr, p.x, p.z, 0.27)) { p._stuckT = (p._stuckT || 0) + dt; if (p._stuckT > 0.6) { unstuck(g, p); p._stuckT = 0; } } else p._stuckT = 0;
  // ボタン
  const an = inp.an || 0, dn = inp.dn || 0;
  const pressed = p._an !== undefined && an !== p._an; p._an = an;
  const dropped = p._dn !== undefined && dn !== p._dn; p._dn = dn;
  if (dropped) { p.act = null; doDrop(g, p); return; }
  if (pressed && (p.place || (p.carry && p.carry.t === 'furn'))) { tryPlace(g, p); return; }
  if (p.car) return;
  tickAction(g, p, dt, pressed);
}

// ---------------------------------------------------------------- NPCスタッフ
function makeCandidate(g) {
  const keys = ['rec', 'ther', 'clean', 'speed', 'drive'];
  const s = {}; for (const k of keys) s[k] = rndi(1, 3);
  const best = pick(keys); s[best] = rndi(4, 5);
  if (Math.random() < 0.5) { const k2 = pick(keys); s[k2] = Math.max(s[k2], rndi(3, 4)); }
  const sum = keys.reduce((a, k) => a + s[k], 0);
  return {
    id: nid(g), name: pick(STAFF_NAMES), skills: s, best,
    salary: Math.round((3500 + sum * 750) / 100) * 100,
    look: { hair: pick(HAIRS.concat(['#c2c7d6', '#8b5a2b', '#3d5a80'])), style: rndi(0, 3), skin: pick(['#f6d2b8', '#f0c5a5', '#e8b998']) },
  };
}
function hire(g, idx_) {
  const c = g.candidates[idx_];
  if (!c) return 'いません';
  if (g.staff.length >= staffCap(g)) return 'ロッカーが足りません（スタッフ上限 ' + staffCap(g) + '人）';
  g.candidates.splice(idx_, 1);
  const s = Object.assign({}, c, {
    key: 's' + c.id, role: 'auto', x: ENTRANCE.x, z: 18.5, ry: Math.PI, carry: null, act: null,
    job: null, path: null, absent: 0, car: 0, moving: false, idleT: 0,
  });
  g.staff.push(s);
  log(g, `👋 ${s.name}を雇用しました（日給${yen(s.salary)}）`, 'good');
  return null;
}
function fire(g, id) {
  const s = g.staff.find(x => x.id === id); if (!s) return;
  dropAll(g, s);
  g.staff = g.staff.filter(x => x !== s);
  log(g, `${s.name}が退職しました`, 'info');
}
function dropAll(g, a) {
  if (a.car) exitCar(g, a);
  if (a.carry) {
    if (a.carry.t === 'furn') restoreFurniture(g, a);
    else doDrop(g, a);
  }
  a.act = null;
}
function claimed(g, tk, self) { return g.staff.some(s => s !== self && s.job && s.job.tk === tk); }
function readyBed(g) { return g.stations.find(b => b.type === 'bed' && b.st === 'ready'); }
function staffJobs(g, s) {
  const J = [];
  const role = s.role;
  const R = (r) => role === 'auto' || role === r;
  const addSt = (st, k, u) => { if (!claimed(g, 's' + st.id, s)) J.push({ tk: 's' + st.id, k, u, x: stCenter(st).x, z: stCenter(st).z, st }); };
  const c = s.carry;
  if (c) {
    if (c.t === 'towel') {
      const b = g.stations.filter(b => b.type === 'bed' && b.st === 'notowel');
      for (const x of b) addSt(x, 'towel', 9);
      if (!b.length) for (const x of stationsOf(g, 'shelf')) if (x.n < ST.shelf.cap) addSt(x, 'deposit', 4);
    } else if (c.t === 'dirty') {
      for (const x of stationsOf(g, 'washer')) if (x.st === 'idle' || (x.st === 'load' && x.n < ST.washer.cap)) addSt(x, 'load', 8);
      for (const x of stationsOf(g, 'basket')) if (x.n < ST.basket.cap) addSt(x, 'deposit', 6);
    } else if (c.t === 'wet') {
      for (const x of stationsOf(g, 'dryer')) if (x.st === 'idle' || (x.st === 'load' && x.n < ST.dryer.cap)) addSt(x, 'load', 8);
    } else if (c.t === 'trash') {
      for (const x of stationsOf(g, 'dumpster')) addSt(x, 'dump', 8);
    } else if (c.t === 'box') {
      for (const x of stationsOf(g, 'supply')) if (x.n < ST.supply.cap) addSt(x, 'restock', 8);
    } else if (c.t === 'guest') {
      for (const x of g.stations) if (x.type === 'bed' && x.st === 'ready') addSt(x, 'start', 10);
    }
    return J;
  }
  if (R('rec')) {
    for (const x of stationsOf(g, 'phone')) if (g.calls.length) addSt(x, 'answer', 10);
    const df = deskFront(g);
    if (df) for (const x of stationsOf(g, 'desk')) addSt(x, df.st === 'complain' ? 'calm' : 'checkin', df.st === 'complain' ? 9 : 8);
    const rf = regFront(g);
    if (rf && rf.st === 'qreg') for (const x of stationsOf(g, 'register')) addSt(x, 'checkout', 8.5);
    if (g.inbox.length) for (const x of stationsOf(g, 'pc')) addSt(x, 'confirm', 6);
    else if (needOrder(g)) for (const x of stationsOf(g, 'pc')) addSt(x, 'order', 6);
  }
  if (R('ther')) {
    for (const b of g.stations) if (b.type === 'bed' && b.st === 'busy') { const cu = custOfBed(g, b); if (cu && cu.req > 0) addSt(b, 'care', 9.5); }
    const beds = g.stations.filter(b => b.type === 'bed' && b.st === 'ready').length;
    const leading = g.staff.filter(o => o !== s && o.job && o.job.k === 'lead').length + g.players.filter(p => p.carry && p.carry.t === 'guest').length;
    if (beds > leading && supplyTotal(g) > 0) {
      for (const cu of g.customers) {
        if (cu.st === 'wait' && cu.checked && !claimed(g, 'c' + cu.id, s)) {
          J.push({ tk: 'c' + cu.id, k: 'lead', u: 7 + (cu.nom === s.key ? 3 : 0) + (1 - cu.pat) * 2, x: cu.x, z: cu.z, cu });
        }
      }
    }
  }
  if (R('clean')) {
    for (const b of g.stations) {
      if (b.type === 'bed' && b.st === 'dirty') addSt(b, 'bedclean', 7);
      if ((b.type === 'shower' || b.type === 'toilet') && b.clean < 60 && !b.busy) addSt(b, 'bathclean', 5);
      if (b.type === 'bin' && b.n >= 3) addSt(b, 'trash', 5);
    }
    const need = g.stations.filter(b => b.type === 'bed' && b.st === 'notowel').length;
    const carriers = g.staff.filter(o => o !== s && o.carry && o.carry.t === 'towel').length;
    if (need > carriers) for (const sh of stationsOf(g, 'shelf')) if (sh.n > 0) addSt(sh, 'take', 7.5);
    for (const sp of g.spots) if (!claimed(g, 'x' + sp.id, s)) J.push({ tk: 'x' + sp.id, k: sp.t === 'leak' ? 'fix' : 'mop', u: sp.t === 'leak' ? 8 : sp.t === 'puddle' ? 5 : 3, x: sp.x, z: sp.z });
    const lowSup = supplyTotal(g) < 3;
    for (const it of g.items) if (hasDest(g, it.t) && !claimed(g, 'i' + it.id, s)) J.push({ tk: 'i' + it.id, k: 'pick', u: it.t === 'box' ? (lowSup ? 9.5 : 6) : 4.5, x: it.x, z: it.z });
    for (const m of g.stations) if ((m.type === 'washer' || m.type === 'dryer') && m.st === 'broken') addSt(m, 'repair', 7.5);
    for (const car of g.cars) if (car.broken && !claimed(g, 'k' + car.id, s)) J.push({ tk: 'k' + car.id, k: 'repair', u: 5, x: car.x, z: car.z });
  }
  if (R('laundry')) {
    for (const m of g.stations) {
      if ((m.type === 'washer' || m.type === 'dryer') && m.st === 'done') addSt(m, 'unload', 7);
    }
    const freeWasher = stationsOf(g, 'washer').some(m => m.st === 'idle');
    if (freeWasher) for (const b of stationsOf(g, 'basket')) if (b.n > 0) addSt(b, 'take', 5);
    if (role === 'laundry') for (const m of g.stations) if ((m.type === 'washer' || m.type === 'dryer') && m.st === 'broken') addSt(m, 'repair', 6);
  }
  if (R('drive')) {
    const waiting = g.customers.filter(cu => cu.st === 'pwait' && !g.staff.some(o => o !== s && o.job && o.job.pick === cu.id));
    if (waiting.length) {
      for (const car of g.cars) if (!car.driver && !car.broken && !claimed(g, 'k' + car.id, s)) {
        J.push({ tk: 'k' + car.id, k: 'enter', u: 8, x: car.x, z: car.z, pick: waiting[0].id });
      }
    }
  }
  return J;
}
function hasDest(g, t) {
  switch (t) {
    case 'towel': return g.stations.some(b => (b.type === 'bed' && b.st === 'notowel') || (b.type === 'shelf' && b.n < ST.shelf.cap));
    case 'dirty': return g.stations.some(b => (b.type === 'basket' && b.n < ST.basket.cap) || (b.type === 'washer' && (b.st === 'idle' || (b.st === 'load' && b.n < ST.washer.cap))));
    case 'wet': return g.stations.some(b => b.type === 'dryer' && (b.st === 'idle' || b.st === 'load'));
    case 'box': return g.stations.some(b => b.type === 'supply' && b.n < ST.supply.cap);
    default: return true;
  }
}
function pickJob(g, s) {
  const J = staffJobs(g, s);
  if (!J.length) return null;
  let best = null, bs = -1e9;
  for (const j of J) { if (s._bad && s._bad[j.tk + j.k] > g.time) continue; const sc = j.u - Math.hypot(j.x - s.x, j.z - s.z) * 0.18; if (sc > bs) { bs = sc; best = j; } }
  return best;
}
function updateStaff(g, dt) {
  for (const s of g.staff) {
    s.moving = false;
    if (s.absent > 0) {
      s.absent -= dt;
      if (s.absent <= 0) { s.absent = 0; s.x = ENTRANCE.x; s.z = 18.5; log(g, `🏃 ${s.name}が出勤しました`, 'info'); }
      continue;
    }
    if (s.expr) { s.expr.t -= dt; if (s.expr.t <= 0) s.expr = null; }
    const speed = 3.0 * (0.8 + s.skills.speed * 0.08);
    if (s.car) { driveAI(g, s, dt); continue; }
    if (s.act) { tickAction(g, s, dt, false); continue; }
    s._jt = (s._jt || 0) - dt;
    if (s.job && !jobValid(g, s, s.job)) { s.job = null; s.path = null; }
    if (!s.job && s._jt <= 0) {
      s.job = pickJob(g, s); s.path = null; s._jt = 0.3;
      if (!s.job && s.carry && s.carry.t !== 'furn') {
        // 運び先がない → かごや棚の近くに置く
        if (s.carry.t === 'guest') doDrop(g, s);
        else if (s._stuck == null) s._stuck = 6;
      }
    }
    if (s._stuck != null) { s._stuck -= dt; if (s._stuck <= 0) { doDrop(g, s); s._stuck = null; } if (s.job) s._stuck = null; }
    if (!s.job) {
      // 待機場所へ
      const home = g.stage >= 3 ? { x: 28.5, z: 15.5 } : { x: 17.5, z: 12.5 };
      if (Math.hypot(home.x - s.x, home.z - s.z) > 1.2) {
        if (!s.path || !s.path.length) s.path = pathToPoint(g, s, home.x, home.z) || [];
        followPath(s, dt, speed * 0.7);
      }
      continue;
    }
    const j = s.job;
    // 到達判定
    const inRange = cands(g, s).some(x => x.tk === j.tk && x.k === j.k);
    if (inRange) {
      s.path = null;
      const started = tickAction(g, s, dt, true, { tk: j.tk, k: j.k });
      if (j.k === 'enter') s.job = { tk: 'drive', k: 'drive', pick: j.pick, x: 0, z: 0 };
      else if (!s.act) s.job = null;
      else s.job = null;
      if (!started) s.job = null;
      continue;
    }
    if (!s.path) {
      if (j.st) s.path = pathToStation(g, s, j.st);
      else s.path = pathToPoint(g, s, j.x, j.z);
      if (!s.path) { s._bad = s._bad || {}; s._bad[j.tk + j.k] = g.time + 6; s.job = null; s._jt = 0.5; continue; }
      if (j.cu) j.x = j.cu.x;
    }
    // 客の場合は追跡
    if (j.cu) {
      const cu = j.cu;
      if (Math.hypot(cu.x - (j._lx || 0), cu.z - (j._lz || 0)) > 0.8) { j._lx = cu.x; j._lz = cu.z; s.path = pathToPoint(g, s, cu.x, cu.z) || []; }
    }
    if (followPath(s, dt, speed)) { if (!inRange) { s.path = null; s._miss = (s._miss || 0) + 1; if (s._miss > 3) { s.job = null; s._miss = 0; s._jt = 0.8; } } }
  }
}
function jobValid(g, s, j) {
  if (j.k === 'drive') return true;
  if (j.st && !g.stations.includes(j.st)) return false;
  if (j.cu && (!g.customers.includes(j.cu) || j.cu.st !== 'wait')) return false;
  if (j.k === 'lead' && !readyBed(g)) return false;
  if (j.tk[0] === 'x' && !g.spots.some(sp => 'x' + sp.id === j.tk)) return false;
  if (j.tk[0] === 'i' && !g.items.some(it => 'i' + it.id === j.tk)) return false;
  // 状況が変わったら取り直す
  if (j.st) {
    const st = j.st;
    switch (j.k) {
      case 'answer': return g.calls.length > 0;
      case 'checkin': case 'calm': return !!deskFront(g);
      case 'checkout': return !!regFront(g);
      case 'confirm': return g.inbox.length > 0;
      case 'order': return needOrder(g);
      case 'bedclean': return st.st === 'dirty';
      case 'towel': return st.st === 'notowel' && s.carry && s.carry.t === 'towel';
      case 'start': return st.st === 'ready' && s.carry && s.carry.t === 'guest';
      case 'unload': return st.st === 'done' && !s.carry;
      case 'load': return (st.st === 'idle' || (st.st === 'load' && st.n < ST[st.type].cap)) && !!s.carry;
      case 'care': { const cu = custOfBed(g, st); return !!(cu && cu.req > 0); }
      case 'take': return st.n > 0 && !s.carry;
    }
  }
  return true;
}
function driveAI(g, s, dt) {
  const car = g.cars.find(k => k.id === s.car);
  if (!car) { s.car = 0; return; }
  const sp = 6.0 * (0.8 + s.skills.drive * 0.08);
  const j = s.job || {};
  const target = j.pick ? custById(g, j.pick) : null;
  let goal;
  if (target && target.st === 'pwait' && car.pax.length < car.cap) goal = { x: target.x, z: target.z - 0.9 };
  else goal = car.home;
  if (car.broken) return;
  const d = Math.hypot(goal.x - car.x, goal.z - car.z);
  if (goal === car.home && d < 0.4) {
    car.ry = car.home.ry; exitCar(g, s); s.job = null; return;
  }
  s._rp = (s._rp || 0) - dt;
  if (!car.path || s._rp <= 0) { car.path = pathToPoint(g, car, goal.x, goal.z, true) || []; s._rp = 1.5; }
  const before = { x: car.x, z: car.z };
  followPath(car, dt, sp);
  s.x = car.x; s.z = car.z; s.ry = car.ry; s.moving = Math.hypot(before.x - car.x, before.z - car.z) > 0.001;
}
function updateCars(g, dt) {
  for (const car of g.cars) {
    if (car.pax.length >= car.cap) continue;
    for (const c of g.customers) {
      if (c.st !== 'pwait') continue;
      if (Math.hypot(c.x - car.x, c.z - car.z) < 2.2 && car.driver) {
        c.st = 'car'; c.car = car.id; car.pax.push(c.id);
        c.pat = Math.min(1, c.pat + 0.5);
        fx(g, c.x, c.z, '乗車', '#b7f5c4');
        log(g, `🚐 ${c.name}を乗せた。店まで送ろう`, 'good');
        if (car.pax.length >= car.cap) break;
      }
    }
  }
}

// ---------------------------------------------------------------- 設備の更新
function updateStations(g, dt) {
  const dry = hasDryer(g);
  for (const st of g.stations) {
    switch (st.type) {
      case 'washer':
        if (st.st === 'load') { st.t -= dt; if (st.t <= 0) { st.st = 'run'; st.dur = dry ? 14 : 24; st.t = st.dur; st.out = dry ? 'wet' : 'towel'; } }
        else if (st.st === 'run') { st.t -= dt; if (st.t <= 0) { st.st = 'done'; fx(g, st.x + 0.5, st.z + 0.5, '洗濯完了', '#9be7ff'); } }
        break;
      case 'dryer':
        if (st.st === 'load') { st.t -= dt; if (st.t <= 0) { st.st = 'run'; st.dur = 10; st.t = 10; st.out = 'towel'; } }
        else if (st.st === 'run') { st.t -= dt; if (st.t <= 0) { st.st = 'done'; fx(g, st.x + 0.5, st.z + 0.5, '乾燥完了', '#9be7ff'); } }
        break;
      case 'bed':
        if (st.st === 'busy') {
          const cu = custOfBed(g, st);
          if (!cu) { st.st = 'dirty'; st.cid = 0; break; }
          st.t += dt;
          if (cu.req > 0) {
            cu.req -= dt;
            if (cu.req <= 0) { cu.req = 0; addMod(cu, -10, '呼んでも来てくれない'); fx(g, cu.x, cu.z, 'ケア逃し…', '#ff6b6b'); }
          } else if (cu.reqs > 0 && st.t >= cu.nextReq) {
            cu.reqs--; cu.req = 14; cu.nextReq = st.t + rnd(st.dur * 0.2, st.dur * 0.35);
          }
          if (st.t >= st.dur) {
            st.st = 'dirty'; st.cid = 0;
            const bin = binFor(g, st); if (bin) bin.n = Math.min(ST.bin.cap, bin.n + 1);
            const ctr = stCenter(st);
            cu.x = ctr.x + (st.rot ? 0 : 0.9); cu.z = ctr.z + (st.rot ? 0.9 : 0);
            cu.st = 'toReg'; cu.qT = g.time; cu.path = null; cu.bed = 0; cu.req = 0;
            cu.pat = Math.max(cu.pat, 0.75);
            fx(g, ctr.x, ctr.z, '施術完了', '#b7f5c4');
          }
        }
        break;
    }
  }
}

// ---------------------------------------------------------------- 営業: 来店・電話・イベント
function updateBusiness(g, dt) {
  if (g.phase === 'open') {
    g.clock += dt * rateOf(g);
    const tod = timeOfDay(g).k;
    if (g.tod !== tod) {
      if (tod === 'evening') banner(g, '夕方になりました', 'これから お客さんが増えてくる。タオルと備品を補充しておこう', 'good');
      if (tod === 'night') banner(g, '夜の部スタート', '19時からはナイト料金（+15%）。ピークタイムを乗り切ろう！', 'good');
      g.tod = tod;
    }
    // 飛び込み客
    if (g.clock < LAST_ENTRY) {
      const hour = OPEN_HOUR + g.clock / 60;
      const tod = hour < 16 ? 0.8 : hour < 19 ? 1.05 : hour < 24 ? 1.35 : 0.8;
      const beds = bedCount(g);
      const repF = 0.45 + g.rep * 0.22;
      const lam = 0.5 * Math.pow(beds, 0.85) * repF * PRICE_LEVELS[g.priceLevel].demand * tod * (1 + (g.stage - 1) * 0.12) * party(g).crowd;
      const crowd = g.customers.filter(c => ['enter', 'qdesk', 'wait', 'toWait'].includes(c.st)).length;
      const cap = Math.round((3 + beds * 2) * Math.sqrt(party(g).crowd));
      const rate = lam / 60 * rateOf(g) * (crowd > cap ? 0.3 : 1);
      if (Math.random() < rate * dt) spawnCustomer(g, {});
      // 電話
      const callRate = (0.35 + g.stage * 0.15) / 60 * rateOf(g) * party(g).call;
      if (Math.random() < callRate * dt && g.calls.length < 2) g.calls.push({ id: nid(g), ttl: 13 });
      const netRate = (0.25 + g.stage * 0.12) / 60 * rateOf(g) * party(g).call;
      if (Math.random() < netRate * dt && g.inbox.length < 5) g.inbox.push({ id: nid(g), ttl: 45, time: Math.min(LAST_ENTRY, g.clock + rnd(60, 220)) });
    }
    // 予約客の来店
    for (const r of g.reservations) {
      if (r.status !== 'booked') continue;
      if (r.pickup && g.clock >= r.time - 30) {
        const pp = PICKUP_POINTS[r.pickup];
        const c = spawnCustomer(g, { type: r.type, name: r.name, course: r.course, budget: r.budget, nom: r.nom, nomName: r.nomName, res: r.id, st: 'pwait', at: pp, pickup: r.pickup });
        c.patMul *= 1.4;
        r.status = 'pickup'; r.cid = c.id;
        log(g, `🚏 ${r.name}が${pp.name}で送迎を待っています！`, 'warn');
      } else if (!r.pickup && g.clock >= r.time - 8) {
        const c = spawnCustomer(g, { type: r.type, name: r.name, course: r.course, budget: r.budget, nom: r.nom, nomName: r.nomName, res: r.id });
        r.status = 'arrived'; r.cid = c.id;
      }
    }
    // 電話・メールの期限
    for (const c of g.calls) c.ttl -= dt;
    if (g.calls.length && g.calls[0].ttl <= 0) {
      g.calls.shift(); g.rep = clamp(g.rep - 0.03, 0.5, 5);
      log(g, '📵 電話に出られなかった…', 'bad');
    }
    for (const m of g.inbox) m.ttl -= dt;
    const exp = g.inbox.filter(m => m.ttl <= 0);
    if (exp.length) { g.inbox = g.inbox.filter(m => m.ttl > 0); g.rep = clamp(g.rep - 0.02 * exp.length, 0.5, 5); log(g, '📧 ネット予約の確認が遅れて流れてしまった', 'bad'); }
    // イベント
    g.evT -= dt;
    if (g.evT <= 0) { g.evT = rnd(45, 80); randomEvent(g); }
    // 汚れ
    const inShop = g.customers.filter(c => c.st !== 'pwait' && c.st !== 'car').length;
    g.dirtAcc += dt * (0.012 + inShop * 0.009);
    if (g.dirtAcc >= 1) { g.dirtAcc = 0; spawnDirt(g); }
    if (g.clock >= DAY_MIN) startClosing(g);
  } else if (g.phase === 'closing') {
    g.closeT -= dt;
    const busy = g.customers.some(c => ['treat', 'follow', 'toReg', 'qreg', 'pay', 'car'].includes(c.st));
    if (!busy || g.closeT <= 0) endDay(g);
  }
  // 水漏れ
  for (const sp of g.spots) {
    if (sp.t !== 'leak') continue;
    sp.t2 = (sp.t2 || 4) - dt;
    if (sp.t2 <= 0) {
      sp.t2 = 5;
      if (g.spots.filter(x => x.t === 'puddle').length < 10) {
        const gr = grid(g);
        for (let k = 0; k < 8; k++) {
          const x = Math.floor(sp.x) + rndi(-2, 2), z = Math.floor(sp.z) + rndi(-2, 2);
          if (walkable(gr, x, z) && gr.t[idx(x, z)] === 1 && !g.spots.some(o => Math.floor(o.x) === x && Math.floor(o.z) === z)) {
            g.spots.push({ id: nid(g), t: 'puddle', x: x + 0.5, z: z + 0.5 }); break;
          }
        }
      }
    }
  }
  // 配達
  for (const d of g.deliveries) d.t -= dt;
  const arrived = g.deliveries.filter(d => d.t <= 0);
  if (arrived.length) {
    g.deliveries = g.deliveries.filter(d => d.t > 0);
    for (const d of arrived) {
      if (d.k === 'towel') { g.items.push({ id: nid(g), t: 'towel', n: TOWEL_ORDER.n, x: 16.2 + Math.random() * 0.6, z: 18.3 }); log(g, `📦 タオル${TOWEL_ORDER.n}枚が届いた！入口からタオル棚へ運ぼう`, 'warn'); }
      else { g.items.push({ id: nid(g), t: 'box', n: 1, x: 16.2 + Math.random() * 0.6, z: 18.3 }); log(g, '📦 備品が届いた！入口から備品棚へ運ぼう', 'warn'); }
    }
  }
  if (g.banner) { g.banner.t -= dt; if (g.banner.t <= 0) g.banner = null; }
}
function spawnDirt(g) {
  if (g.spots.filter(s => s.t === 'dirt').length >= 10) return;
  const gr = grid(g);
  for (let k = 0; k < 10; k++) {
    const zn = pick(zonesOf(g).filter(z => z.stage <= g.stage && ['lobby', 'corr', 'wait', 'lounge', 'bath', 'treat'].includes(z.kind)));
    const x = rndi(zn.x0, zn.x1), z = rndi(zn.z0, zn.z1);
    if (!walkable(gr, x, z)) continue;
    if (g.spots.some(o => Math.floor(o.x) === x && Math.floor(o.z) === z)) continue;
    g.spots.push({ id: nid(g), t: 'dirt', x: x + 0.3 + Math.random() * 0.4, z: z + 0.3 + Math.random() * 0.4 });
    return;
  }
}
function banner(g, title, desc, kind) {
  g.bannerN = (g.bannerN || 0) + 1;
  g.banner = { n: g.bannerN, title, desc, kind: kind || 'warn', t: 6 };
  log(g, '⚡ ' + title + '：' + desc, kind === 'good' ? 'good' : 'warn');
  for (const p of g.players) p.expr = { k: 'surprised', t: 1.5 };
}
function randomEvent(g) {
  const washers = g.stations.filter(s => (s.type === 'washer' || s.type === 'dryer') && s.st !== 'broken');
  const presentStaff = g.staff.filter(s => !s.absent);
  const booked = g.reservations.filter(r => r.status === 'booked' && !r.pickup && r.time > g.clock + 20);
  const goodCars = g.cars.filter(c => !c.broken && !c.driver);
  const ev = wpick([
    ['rush', 3], ['late', presentStaff.length ? 2 : 0], ['washer', washers.length ? 2 : 0],
    ['leak', g.spots.some(s => s.t === 'leak') ? 0 : 2], ['vip', 1.6], ['supply', supplyTotal(g) > 3 ? 1.6 : 0],
    ['noshow', booked.length ? 1.6 : 0], ['car', goodCars.length ? 1.2 : 0], ['review', g.stats.sats.length >= 3 ? 2 : 0],
    ['blackout', g.blackout ? 0 : 1.2], ['steam', g.steam ? 0 : 1.2],
  ]);
  switch (ev) {
    case 'rush':
      banner(g, '予約ラッシュ！', '電話とネット予約が殺到中');
      g.calls.push({ id: nid(g), ttl: 13 }); if (g.calls.length < 2) g.calls.push({ id: nid(g), ttl: 18 });
      for (let i = 0; i < 3; i++) if (g.inbox.length < 6) g.inbox.push({ id: nid(g), ttl: 45, time: Math.min(LAST_ENTRY, g.clock + rnd(40, 200)) });
      if (g.clock < LAST_ENTRY) { spawnCustomer(g, {}); if (Math.random() < 0.5) spawnCustomer(g, {}); }
      break;
    case 'late': {
      const s = pick(presentStaff); dropAll(g, s); s.job = null; s.path = null;
      s.absent = 50; s.x = -50; s.z = -50;
      banner(g, 'スタッフの遅刻', `${s.name}が遅刻！しばらく人手が足りない`);
      break;
    }
    case 'washer': {
      const m = pick(washers); m.prev = m.st; m.st = 'broken';
      const gr2 = grid(g);
      for (const [dx, dz] of [[0.5, 1.5], [-0.5, 1.4], [1.5, 1.2], [0.6, 2.3]]) { const x = m.x + dx, z = m.z + dz; if (walkable(gr2, Math.floor(x), Math.floor(z))) g.spots.push({ id: nid(g), t: 'foam', x, z }); }
      banner(g, `${ST[m.type].name}が泡を噴いた！`, '修理して、泡を拭き取ろう（泡の上は滑る）');
      break;
    }
    case 'leak': {
      const gr = grid(g);
      for (let k = 0; k < 20; k++) {
        const zn = pick(zonesOf(g).filter(z => z.stage <= g.stage && ['corr', 'bath', 'lobby', 'back', 'laundry'].includes(z.kind)));
        const x = rndi(zn.x0, zn.x1), z = rndi(zn.z0, zn.z1);
        if (!walkable(gr, x, z)) continue;
        g.spots.push({ id: nid(g), t: 'leak', x: x + 0.5, z: z + 0.5, t2: 2 });
        banner(g, '水漏れ発生！', `${zn.name}で水漏れ。修理して水たまりを拭こう`);
        break;
      }
      break;
    }
    case 'blackout': triggerGimmick(g, 'blackout'); break;
    case 'steam': triggerGimmick(g, 'steam'); break;
    case 'vip':
      if (g.clock < LAST_ENTRY) { spawnCustomer(g, { type: 'vip' }); banner(g, 'VIP客が来店！', '大口のお客様。待たせず最高のサービスを', 'gold'); }
      break;
    case 'supply':
      for (const s of g.stations) if (s.type === 'supply') s.n = Math.floor(s.n / 3);
      banner(g, '備品不足', '在庫が足りない！経営メニューから発注しよう');
      break;
    case 'noshow': {
      const r = pick(booked); r.status = 'noshow';
      banner(g, '無断キャンセル', `${clockText(r.time)}の${r.name}が無断キャンセル…`);
      break;
    }
    case 'car': {
      const c = pick(goodCars); c.broken = true;
      banner(g, '送迎車の故障', '車の近くで長押しして修理しよう');
      break;
    }
    case 'review': {
      const s = g.stats.sats.slice(-8); const avg = s.reduce((a, b) => a + b, 0) / s.length;
      const d = clamp((avg - 62) / 120, -0.3, 0.3);
      g.rep = clamp(g.rep + d, 0.5, 5);
      if (d >= 0) banner(g, '口コミで高評価！', `平均満足度${Math.round(avg)}。評判が上がった`, 'good');
      else banner(g, '口コミで低評価…', `平均満足度${Math.round(avg)}。評判が下がった`);
      break;
    }
  }
}
function startClosing(g) {
  g.phase = 'closing'; g.closeT = g.challenge ? 20 : 60; g.calls = []; g.inbox = [];
  for (const r of g.reservations) if (r.status === 'booked') r.status = 'cancel';
  for (const c of g.customers) {
    if (['enter', 'qdesk', 'wait', 'toWait', 'complain', 'toShower', 'shower', 'toilet', 'toToilet', 'pwait', 'checkin'].includes(c.st)) {
      customerLeave(g, c, false); c.bubLeave = '🌙';
    }
  }
  log(g, '🌙 閉店時間です。施術中のお客様の対応を終わらせよう', 'info');
}
function endDay(g) {
  for (const c of g.customers) if (c.st !== 'leave') {
    if (c.st === 'treat' || c.st === 'toReg' || c.st === 'qreg' || c.st === 'pay') payCustomer(g, c, null);
    else customerLeave(g, c, false);
  }
  for (const b of g.stations) if (b.type === 'bed' && b.st === 'busy') { b.st = 'dirty'; b.cid = 0; }
  for (const a of g.players.concat(g.staff)) { if (a.carry && a.carry.t === 'guest') a.carry = null; }
  const salary = g.staff.reduce((s, x) => s + x.salary, 0);
  let upkeep = 0;
  for (const s of g.stations) upkeep += (ST[s.type].upkeep || 0);
  upkeep += g.cars.length * CAR_DEF.upkeep;
  const rent = STAGES[g.stage].rent;
  const util = 1000 + bedCount(g) * 600 + stationsOf(g, 'washer').length * 400 + stationsOf(g, 'dryer').length * 400;
  const daily = { '給与': salary, '設備維持費': upkeep, '家賃': rent, '水道光熱費': util };
  if (!g.challenge) for (const k in daily) if (daily[k] > 0) addExpense(g, k, daily[k]);
  const stars = g.challenge ? (g.sales >= g.goal ? 3 : g.sales >= g.goal * 0.7 ? 2 : g.sales >= g.goal * 0.4 ? 1 : 0)
    : g.sales >= g.goal * 1.8 ? 3 : g.sales >= g.goal * 1.35 ? 2 : g.sales >= g.goal ? 1 : 0;
  if (stars === 0) g.rep = clamp(g.rep - 0.1, 0.5, 5);
  if (g.cash < 0) { g.rep = clamp(g.rep - 0.15, 0.5, 5); }
  g.totals.days++;
  g.result = {
    day: g.day, sales: g.sales, goal: g.goal, stars, exp: g.exp, expD: Object.assign({}, g.expD),
    profit: g.sales - g.exp, cash: g.cash, served: g.stats.served, lost: g.stats.lost,
    visitors: g.stats.visitors, complaints: g.stats.complaints, rep: g.rep,
    avgSat: g.stats.sats.length ? Math.round(g.stats.sats.reduce((a, b) => a + b, 0) / g.stats.sats.length) : 0,
    awards: dayAwards(g), challenge: !!g.challenge, gimmicks: g.gimmicks || null,
  };
  g.phase = 'result';
  log(g, `📊 ${g.day}日目終了 売上${yen(g.sales)} / 目標${yen(g.goal)}`, stars ? 'good' : 'bad');
}
function nextDay(g) {
  if (g.phase !== 'result') return;
  g.day++;
  g.customers = [];
  // 朝はきれいな状態から（床の汚れ・水たまり・泡は片付け済み、ベッドとお風呂も掃除済み）
  g.spots = g.spots.filter(sp => sp.t === 'leak');
  for (const st of g.stations) {
    if (st.type === 'bed' && st.st === 'dirty') st.st = 'notowel';
    if (st.type === 'shower' || st.type === 'toilet') st.clean = 100;
  }
  newDayInit(g);
  log(g, `☀️ ${g.day}日目の開店準備。目標 ${yen(g.goal)}`, 'info');
}

// ---------------------------------------------------------------- コマンド (UI操作)
// 営業中の経営メニューは、受付のPCの近くに立っている時だけ（経営モード）
function atPC(g, slot) {
  const p = g.players.find(x => x.slot === slot); if (!p || p.car) return false;
  return g.stations.some(s => s.type === 'pc' && Math.hypot(s.x + 0.5 - p.x, s.z + 0.5 - p.z) < 1.9);
}
function command(g, slot, cmd) {
  const p = g.players.find(x => x.slot === slot);
  if (!cmd || !cmd.c) return null;
  // 経営メニューは開店前と閉店後だけ（営業中は体を動かす。発注はPCで）。挑戦モードは店をいじれない
  const MGMT = ['buy', 'mv', 'sell', 'price', 'expand'];
  const busy = g.phase === 'open' || g.phase === 'closing';
  if (MGMT.includes(cmd.c) && (g.challenge || (busy && !atPC(g, slot)))) return g.challenge ? '挑戦モードでは店の模様替えはできません' : '営業中は受付のPCの前で使えます';
  if (cmd.c === 'order' && slot >= 0 && busy && !atPC(g, slot)) return '営業中の発注は受付のPCでどうぞ';
  switch (cmd.c) {
    case 'start':
      openShop(g);
      return null;
    case 'throw':
      if (!p) return null;
      if (p.car || p.place || !p.carry || !THROWABLE.has(p.carry.t)) { doDrop(g, p); return null; }
      doThrow(g, p, +cmd.dx || 0, +cmd.dz || 0, +cmd.p || 0);
      return null;
    case 'ready':
      if (g.phase !== 'prep' || !p) return null;
      p.ready = !p.ready;
      checkReady(g);
      return null;
    case 'next': if (g.challenge) { if (g.phase === 'result') resetChallenge(g); return null; } nextDay(g); return null;
    case 'buy': {
      if (!p) return null;
      if (cmd.type === 'car') {
        if (g.cash < CAR_DEF.price) return 'お金が足りません';
        if (!freeCarSpot(g)) return '駐車スペースがありません（送迎ガレージで増えます）';
        addExpense(g, '設備購入', CAR_DEF.price);
        addCar(g, false);
        return null;
      }
      const d = ST[cmd.type];
      if (!d || !d.buy) return '購入できません';
      if (g.cash < d.price) return 'お金が足りません';
      dropAll(g, p);
      p.place = { type: cmd.type, rot: 0 }; p.mv = false;
      return null;
    }
    case 'rot':
      if (!p) return null;
      if (p.place) p.place.rot = p.place.rot ? 0 : 1;
      else if (p.carry && p.carry.t === 'furn') { const s = p.carry.s; const cur = p.carry.rot != null ? p.carry.rot : s.rot; p.carry.rot = cur ? 0 : 1; }
      return null;
    case 'mv':
      if (!p) return null;
      if (p.carry && p.carry.t === 'furn') restoreFurniture(g, p);
      p.mv = !p.mv; p.place = null;
      return null;
    case 'sell': {
      if (!p || !p.carry || p.carry.t !== 'furn') return '売却する設備を持っていません';
      const s = p.carry.s; const d = ST[s.type];
      if (!d.buy) return null;
      if (s.type === 'bed' && bedCount(g) < 1) return 'ベッドは最低1台必要です';
      const back = Math.round(d.price * 0.5);
      g.cash += back; p.carry = null;
      log(g, `${d.name}を売却 (+${yen(back)})`, 'info');
      return null;
    }
    case 'char': { // キャラを選ぶ（他の人が使っているキャラは選べない）
      const v = Math.floor(+cmd.v);
      if (!p || !(v >= 0 && v < 4)) return null;
      if (g.players.some(o => o.slot !== slot && o.conn && o.char === v)) return `${CHARS[v].name}は他の人が使っています`;
      setChar(g, p, v);
      return null;
    }
    case 'hire': case 'fire': return 'このゲームにスタッフ雇用はありません（4人協力で回そう）';
    case 'role': { const s = g.staff.find(x => x.id === cmd.id); if (s && ROLES[cmd.role]) { s.role = cmd.role; s.job = null; } return null; }
    case 'price': if (PRICE_LEVELS[cmd.lv]) { g.priceLevel = cmd.lv; log(g, `💴 料金設定を「${PRICE_LEVELS[cmd.lv].name}」に変更`, 'info'); } return null;
    case 'order': {
      const towel = cmd.kind === 'towel';
      const price = towel ? TOWEL_ORDER.price : 3000;
      if (g.cash < price) return 'お金が足りません';
      if (g.deliveries.length >= 3) return '配達待ちが多すぎます';
      addExpense(g, towel ? 'タオル購入' : '備品発注', price);
      g.deliveries.push({ t: 12, k: towel ? 'towel' : 'box' });
      log(g, towel ? `📦 タオル${TOWEL_ORDER.n}枚を注文しました（約12秒後に入口へ）` : '📦 備品を発注しました（約12秒後に入口へ）', 'info');
      return null;
    }
    case 'expand': {
      const next = g.stage + 1; const S_ = STAGES[next];
      if (!S_) return 'これ以上拡張できません';
      if (g.cash < S_.cost) return 'お金が足りません（' + yen(S_.cost) + '）';
      if (g.rep < S_.rep) return '評価が足りません（★' + S_.rep.toFixed(1) + '以上）';
      addExpense(g, '店舗拡張', S_.cost);
      g.stage = next; g.layoutVer++;
      if (next >= 3) g.bigDesk = true;
      if (next >= 4) g.luxLobby = true;
      clearDoorways(g, next);
      addStageStations(g, next);
      unstuckAll(g);
      banner(g, `店舗拡張！ 第${next}段階「${S_.name}」`, S_.desc, 'gold');
      for (const pl of g.players) pl.expr = { k: 'happy', t: 2.5 };
      return null;
    }
    case 'name': if (p && typeof cmd.name === 'string') p.name = cmd.name.slice(0, 8) || CHARS[p.slot].name; return null;
  }
  return null;
}

// ---------------------------------------------------------------- メインステップ
let curG = null;
function step(g, dt, inputs) {
  curG = g;
  dt = Math.min(dt, 0.1);
  g.time += dt;
  inputs = inputs || {};
  if (g.phase === 'result') {
    for (const p of g.players) p.moving = false;
    return;
  }
  for (const p of g.players) applyPlayer(g, p, inputs[p.slot], dt);
  if (g.phase === 'prep') { updateGoal(g); if (g.players.some(p => p.ready)) checkReady(g); }
  updateBusiness(g, dt);
  updateStations(g, dt);
  updateCustomers(g, dt);
  updateMishaps(g, dt);
  updateStaff(g, dt);
  updateCars(g, dt);
}

// ---------------------------------------------------------------- プレイヤー参加/退出
// 使われていないキャラ（希望があれば優先）
function freeChar(g, want, exceptSlot) {
  const used = new Set(g.players.filter(p => p.slot !== exceptSlot && p.conn !== false).map(p => p.char));
  if (want != null && want >= 0 && want < 4 && !used.has(want)) return want;
  for (let c = 0; c < 4; c++) if (!used.has(c)) return c;
  return want != null && want >= 0 && want < 4 ? want : 0;
}
function setChar(g, p, c) {
  if (p.name === CHARS[p.char].name) p.name = CHARS[c].name;
  p.char = c;
}
function addPlayer(g, name, want) {
  for (let s = 0; s < 4; s++) {
    if (!g.players.find(p => p.slot === s)) {
      const p = makePlayer(s, name); setChar(g, p, freeChar(g, want, s)); g.players.push(p); g.players.sort((a, b) => a.slot - b.slot);
      return p;
    }
  }
  return null;
}
function setConnected(g, slot, on) {
  const p = g.players.find(x => x.slot === slot);
  if (!p) return;
  p.conn = on;
  if (!on) { dropAll(g, p); p.place = null; p.mv = false; log(g, `🔌 ${p.name}が退出（営業は継続）`, 'warn'); }
  else log(g, `🔌 ${p.name}が参加`, 'good');
}

// ---------------------------------------------------------------- 保存・同期
function replacer(k, v) {
  if (k && k[0] === '_') return undefined;
  if (k === 'path' || k === 'job') return undefined;
  if (typeof v === 'number' && !Number.isInteger(v)) return Math.round(v * 100) / 100;
  return v;
}
function serialize(g) { return JSON.stringify(g, replacer); }
function snapshot(g) { return JSON.parse(serialize(g)); }
function load(data) {
  const g = typeof data === 'string' ? JSON.parse(data) : data;
  if (!g || !g.stations || !g.players) throw new Error('セーブデータが壊れています');
  g._grid = null;
  for (const p of g.players) { if (p.name === 'ケイ') p.name = 'うる'; if (p.name === 'コウ') p.name = 'きょうや'; if (p.name === 'リク') p.name = 'りょうせい'; if (p.name === 'ジン') p.name = 'かいな'; p.act = null; p._an = undefined; p._dn = undefined; if (p.carry && p.carry.t === 'guest') p.carry = null; }
  for (const s of g.staff) { s.act = null; s.job = null; s.path = null; }
  for (const c of g.customers) c.path = null;
  // furnを持ったままのセーブ
  for (const p of g.players) if (p.carry && p.carry.t === 'furn') { g.stations.push(p.carry.s); p.carry = null; }
  g.staff = []; g.candidates = []; // スタッフ機能は廃止（4人協力前提）
  g.layoutVer = (g.layoutVer || 1) + 1;
  g.fx = []; g.banner = null;
  return g;
}

const MSC = {
  W, H, STREET_Z, ZONES, DOORS, ST, COURSES, CTYPES, CHARS, ROLES, STAGES, PRICE_LEVELS, BUY_LIST, CAR_DEF,
  PICKUP_POINTS, CAR_SPOTS, DAY_MIN, LAST_ENTRY, P_SPEED, RESERVED_TILES,
  createGame, step, command, addPlayer, setConnected, serialize, snapshot, load,
  buildGrid, grid, walkable, carWalkable, moveWithCollision, blockedCircle, fpOf, placementRect, canPlace,
  cands, bestCand, throwPlan, atPC, GIMMICKS, CH_LAYOUTS, SWAP_ROOMS, zonesOf, realLeft, rateOf, walkStep, DASH, isSlippery, TOWEL_ORDER, dayAwards, PARTY, partySize, freeChar, setChar, timeOfDay, NIGHT_MULT, supplyTotal, staffCap, bedCount, cleanliness, clockText, yen, actorByKey,
  stationsOf, deskQueue, zoneAt, idx,
};
if (typeof module !== 'undefined' && module.exports) module.exports = MSC;
else root.MSC = MSC;
})(typeof window !== 'undefined' ? window : globalThis);
