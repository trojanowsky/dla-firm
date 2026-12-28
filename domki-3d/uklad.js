// Geometria domu do spaceru: lica ścian, otwory, przeszkody, siatka przejść, schody i szukanie drogi na dwóch piętrach.
// Czysty JS bez three.js, żeby dało się to sprawdzić testem dla wszystkich domów.
import { H, SLAB, BASE, PLATE, wallsOf, allVolumes } from './dane.js?v=3';
export const CEIL = H - SLAB - 0.018, EYE = 1.62, DOOR_H = 2.08;
const TAU2 = Math.PI * 2, PI3 = Math.PI * 3, inR = (r, x, z, e = 0) => x > r[0] - e && x < r[2] + e && z > r[1] - e && z < r[3] + e;

// obrysy mebli w układzie mebla (tył −z): [x0, z0, x1, z1, wysokość, dół]
const foot = o => (o.flip && FLIP.has(o.k) ? footOf(o).map(([a, b, c, d, ...y]) => [-c, b, -a, d, ...y]) : footOf(o));
export const FLIP = new Set(['kitchen', 'shower']);   // w odbitym planie te meble też są lustrzane
function footOf(o) {
  const [p0, p1, p2] = o.a, half = p0 / 2;
  switch (o.k) {
    case 'kitchen': return [[-half, -0.3, half - 0.62, 0.32, 0.92], [half - 0.62, -0.3, half, 0.32, 2.3], [-half, -0.3, half - 0.62, 0.05, 2.25, 1.45]];
    case 'table': { const l = [[-half, -p1 / 2, half, p1 / 2, 0.76, 0.7]], n = p2 / 2, side = p1 >= p0; for (let i = 0; i < n; i++) { const t = n === 1 ? 0 : (i / (n - 1) - 0.5) * ((side ? p1 : p0) - 0.5); for (const s of [-1, 1]) { const x = side ? s * (half + 0.18) : t, z = side ? t : s * (p1 / 2 + 0.18); l.push([x - 0.22, z - 0.22, x + 0.22, z + 0.22, 0.82]); } } return l; }
    case 'sofa': return [[-half, -0.46, half, 0.46, 0.44], [-half, -0.46, half, -0.2, 0.8]];
    case 'armchair': return [[-0.4, -0.42, 0.4, 0.42, 0.45]];
    case 'coffee': return [[-0.32, -0.46, 0.32, 0.46, 0.38, 0.3]];
    case 'tv': return [[-half * 1.25, -0.18, half * 1.25, 0.18, 0.45]];
    case 'plant': { const r = Math.min(0.2, (p0 || 0.42) * 0.9); return [[-r, -r, r, r, 0.45], [-(p0 || 0.42) * 0.8, -(p0 || 0.42) * 0.8, (p0 || 0.42) * 0.8, (p0 || 0.42) * 0.8, p0 > 0.25 ? 1.75 : 1, 0.6]]; }
    case 'bed': { const w = p0 || 1.6, l = [[-w / 2 - 0.04, -1.06, w / 2 + 0.04, 1.05, 0.58]]; if (w > 1.2) for (const s of [-1, 1]) l.push([s * (w / 2 + 0.3) - 0.22, -1.04, s * (w / 2 + 0.3) + 0.22, -0.62, 0.5]); return l; }
    case 'wardrobe': return [[-half, -0.29, half, 0.31, 2.4]];
    case 'shelf': return [[-half, -0.17, half, 0.17, 1.95]];
    case 'desk': return [[-0.6, -0.3, 0.6, 0.3, 0.74, 0.68], [-0.26, 0.28, 0.26, 0.8, 0.9]];
    case 'bath': return [[-half, -0.37, half, 0.37, 0.56]];
    case 'shower': return [[-0.44, -0.44, 0.46, 0.44, 0.05]];
    case 'wc': return [[-0.19, -0.13, 0.19, 0.42, 0.44], [-0.32, -0.27, 0.43, -0.12, 1.14]];
    case 'basin': return [[-0.42, -0.23, 0.42, 0.24, 0.86]];
    case 'washer': return [[-0.3, -0.28, 0.3, 0.3, 0.86]];
    case 'island': return [[-half, -0.4, half, 0.4, 0.92], [-half + 0.1, 0.42, half - 0.1, 0.78, 0.98]];
    case 'regal': return [[-half, -0.24, half, 0.24, 2.05]];
    case 'rower': return [[-0.88, -0.24, 0.88, 0.24, 1.05]];
    case 'opony': return [[-0.34, -0.34, 0.34, 0.34, 0.95]];
    case 'stol': return [[-half, -0.45, half, 0.45, 0.76, 0.6], [-half + 0.05, -0.95, half - 0.05, 0.95, 0.88]];
    case 'lounge': return [[-1.25, 0.3, 1.25, 1.2, 0.75], [-1.25, -0.9, -0.4, 0.3, 0.75], [-0.05, -0.75, 0.95, -0.1, 0.4]];
    case 'donica': return [[-half, -0.22, half, 0.22, 1.05]];
    case 'grill': return [[-0.62, -0.3, 0.62, 0.3, 1.1]];
    case 'lezak': return [[-0.36, -1, 0.36, 1, 0.5]];
    case 'shoes': return [[-0.45, -0.14, 0.45, 0.2, 0.5]];
  }
  return [];
}
// tył mebla od środka; meble przy ścianie dosuwamy do lica
const BACK = { kitchen: 0.3, wardrobe: 0.29, tv: 0.18, shelf: 0.17, basin: 0.23, wc: 0.27, bed: 1.07, desk: 0.3, shoes: 0.14, regal: 0.24, washer: 0.28, sofa: 0.46 };

export const boxesOf = o => { const s = Math.sin(o.ry), c = Math.cos(o.ry); return foot(o).map(([x0, z0, x1, z1, h, y = 0]) => { const P = [[x0, z0], [x1, z0], [x0, z1], [x1, z1]].map(([x, z]) => [o.x + x * c + z * s, o.z - x * s + z * c]); return [Math.min(...P.map(p => p[0])), y, Math.min(...P.map(p => p[1])), Math.max(...P.map(p => p[0])), h, Math.max(...P.map(p => p[1]))]; }); };
export function layout(a) {   // jedna kondygnacja
  const fl = a.fl, house = a.h, ST = house.stairs, SR = ST.r, inA = (x, z) => a.rects.some(r => inR(r, x, z)), roomAt = (x, z, e = 0) => a.rooms.findIndex(o => o.r.some(r => inR(r, x, z, e)));
  const solids = wallsOf(house, fl).map(w => {
    const h = w.type === 'ext' ? 0 : w.h2, lo = h ? w.c - h : w.out > 0 ? w.c - 0.04 : w.c - 0.3, hi = h ? w.c + h : w.out > 0 ? w.c + 0.3 : w.c + 0.04, x = h || 0.3, o = w.o;
    const holes = w.doors.map(d => ({ a: d.m - d.w / 2, b: d.m + d.w / 2, y0: 0, y1: DOOR_H, kind: d.entry ? 'entry' : d.w < 0.95 ? 'door' : 'pass', d })); if (o) holes.push({ a: o.m - o.w / 2, b: o.m + o.w / 2, y0: o.y0, y1: o.y1, kind: 'win', o });
    const tip = (t, d) => (h || ![1, -1].some(k => { const u = w.c + k * 0.15, v = t + d * 0.15; return w.ax === 'x' ? inA(u, v) : inA(v, u); }) ? x : 0);   // we wklęsłym narożniku ściana kończy się równo
    return { w, ax: w.ax, lo, hi, s: w.s - tip(w.s, -1), e: w.e + tip(w.e, 1), holes, o };
  });
  const inside = (q, x, z) => (q.ax === 'x' ? x > q.lo && x < q.hi && z > q.s && z < q.e : z > q.lo && z < q.hi && x > q.s && x < q.e);
  // lica ścian widziane z mieszkania
  const faces = [];
  for (const q of solids) for (const side of [-1, 1]) {
    if (q.w.type === 'ext' && side === q.w.out) continue;
    const c = side < 0 ? q.lo : q.hi, pts = [q.s, q.e, q.w.s, q.w.e]; for (const o of solids) if (o !== q) pts.push(...(o.ax === q.ax ? [o.s, o.e] : [o.lo, o.hi])); for (const r of a.rects) pts.push(...(q.ax === 'x' ? [r[1], r[3]] : [r[0], r[2]]));
    const l = [...new Set(pts.map(v => +v.toFixed(4)))].filter(v => (q.w.type !== 'part' ? v >= q.w.s - 1e-6 && v <= q.w.e + 1e-6 : v >= q.s - 1e-6 && v <= q.e + 1e-6)).sort((m, n) => m - n); let cur = null; const flush = () => { if (cur && cur.e - cur.s > 0.03) faces.push(cur); cur = null; };
    for (let i = 0; i < l.length - 1; i++) {
      const m = (l[i] + l[i + 1]) / 2, x = q.ax === 'x' ? c + side * 0.012 : m, z = q.ax === 'x' ? m : c + side * 0.012;
      if (inA(x, z) && !solids.some(o => o !== q && inside(o, x, z))) { if (cur) cur.e = l[i + 1]; else cur = { ax: q.ax, c, side, s: l[i], e: l[i + 1], type: q.w.type, q, room: roomAt(x, z) }; } else flush();
    }
    flush();
  }
  for (const f of faces) f.holes = f.q.holes.filter(h => (h.a + h.b) / 2 > f.s && (h.a + h.b) / 2 < f.e);
  // okna i wyjścia
  const windows = solids.filter(q => q.o && faces.some(f => f.q === q)).map(q => { const n = q.o.slide ? Math.max(2, Math.round(q.o.w / 1.55)) : q.o.w > 1.4 ? 2 : 1; return { q, w: q.w, o: q.o, n, ax: q.ax, exit: q.o.exit ? { kind: q.o.exit, rects: q.o.r } : null, open: -1, room: faces.find(f => f.q === q).room }; });
  // meble: dosunięcie do ściany i obrysy w świecie
  const furn = a.L.furn.map(o => {
    const f = { ...o, room: roomAt(o.x, o.z) }, s = Math.sin(o.ry), c = Math.cos(o.ry), b = BACK[o.k], bx = -s, bz = -c;   // kierunek tyłu
    if (b && Math.abs(Math.abs(s) - Math.abs(c)) > 0.9) { const ax = Math.abs(bx) > 0.5 ? 'x' : 'z', dir = Math.sign(ax === 'x' ? bx : bz), p = ax === 'x' ? o.x : o.z, t = ax === 'x' ? o.z : o.x, hw = (o.a[0] || 0.6) / 2 - 0.04; let best = null; for (const q of faces) if (q.ax === ax && q.side === -dir && t + hw > q.s + 0.03 && t - hw < q.e - 0.03) { const g = (q.c - p) * dir - b; if (g > -0.3 && g < 0.3 && (best === null || g < best)) best = g; } if (best !== null) { if (ax === 'x') f.x += dir * (best - 0.004); else f.z += dir * (best - 0.004); f.wall = true; } }
    f.boxes = boxesOf(f); return f;
  });
  const NS = 8, hol = roomAt((SR[0] + SR[2]) / 2, (SR[1] + SR[3]) / 2);   // schody: słupki po dwa stopnie
  if (!fl) furn.push({ k: 'schody', x: (SR[0] + SR[2]) / 2, z: (SR[1] + SR[3]) / 2, ry: 0, a: [], room: hol, boxes: Array.from({ length: NS }, (_, i) => { const L0 = (SR[3] - SR[1]) / NS, z0 = ST.d > 0 ? SR[1] + L0 * i : SR[3] - L0 * (i + 1); return [SR[0], 0, z0, SR[2], Math.min(CEIL - 0.02, (H * (i + 0.7)) / NS), z0 + L0]; }) });
  const out = house.patio.filter(o => !!o.up === !!fl).flatMap(boxesOf).map(b => [b[0], b[2], b[3], b[5]]);   // meble na tarasie

  // skrzydła drzwi: otwarte tam, gdzie nie wchodzą w meble ani na drogę
  const boxesAll = [...furn.flatMap(o => o.boxes.filter(q => q[4] > 0.1)), ...(fl ? [[SR[0], 0, SR[1], SR[2], 1, SR[3]]] : [])], hitArea = q => boxesAll.reduce((s, e) => s + Math.max(0, Math.min(q[2], e[3]) - Math.max(q[0], e[0])) * Math.max(0, Math.min(q[3], e[5]) - Math.max(q[1], e[2])), 0), leaves = new Map();
  for (const f of faces) for (const h of f.holes) { if (h.kind !== 'door' || leaves.has(h)) continue; const x = f.ax === 'x', q = f.q, m = (h.a + h.b) / 2, w = h.b - h.a, th = q.hi - q.lo, wc = (q.lo + q.hi) / 2; let best = null, bc = 1e9;
    for (const s of [-1, 1]) for (const e of [0, 1]) { const T0 = e ? h.b - 0.02 : h.a + 0.02, face = wc + (s * th) / 2, t0 = T0 - 0.04, t1 = T0 + 0.04, u0 = Math.min(face, face + s * w), u1 = Math.max(face, face + s * w), rect = x ? [u0, t0, u1, t1] : [t0, u0, t1, u1]; let blocked = 0; for (let i = 0; i < 10; i++) { const u = face + s * w * ((i + 0.5) / 10), p = x ? [u, T0] : [T0, u]; if (!inA(...p)) blocked += 1; if (solids.some(g => g !== q && inside(g, ...p))) blocked += 2; } const near = solids.some(g => g !== q && g.ax !== q.ax && Math.abs((g.lo + g.hi) / 2 - T0) < 0.45) ? 0 : 0.6, r = roomAt(...(x ? [face + s * 0.3, m] : [m, face + s * 0.3])), cost = blocked + hitArea([rect[0] - 0.05, rect[1] - 0.05, rect[2] + 0.05, rect[3] + 0.05]) * 24 + near + (/Hol|Salon/.test(a.rooms[Math.max(0, r)].n) ? 0.35 : /WC|Schowek/.test(a.rooms[Math.max(0, r)].n) ? 0.2 : 0); if (cost < bc) { bc = cost; best = { s, e, T0, face, rect, x, w }; } } leaves.set(h, best); }
  const slabs = [...leaves.values()].map(v => v.rect);
  // zasłony po bokach okien; przy meblach pod samym oknem ich nie ma
  const curtains = []; for (const v of windows) { const { w, o } = v, f = faces.find(q => q.q === v.q), x = v.ax === 'x', inn = w.c - w.out * 0.04, off = inn - w.out * 0.1; if (o.w < 1.15 || /Łazienka|WC|Pralnia|Garaż|Garderoba/.test(a.rooms[v.room].n)) continue; const cw = 0.4, side = [Math.max(f.s + 0.06, o.m - o.w / 2 - 0.34), Math.min(f.e - 0.06, o.m + o.w / 2 + 0.34)]; for (const e of [0, 1]) { const t0 = e ? side[1] - cw : side[0], r = x ? [off - 0.06, t0, off + 0.06, t0 + cw] : [t0, off - 0.06, t0 + cw, off + 0.06]; if (hitArea(r) < 0.002 && !slabs.some(s => s[0] < r[2] && s[2] > r[0] && s[1] < r[3] && s[3] > r[1])) curtains.push({ v, e, t0, cw, off, side, rect: r }); } }

  const glassWalls = furn.filter(o => o.k === 'shower').map(o => { const c = Math.cos(o.ry), n = Math.sin(o.ry), k = o.flip ? -1 : 1, P = [[0.42 * k, -0.45], [0.46 * k, 0.45]].map(([x, z]) => [o.x + x * c + z * n, o.z - x * n + z * c]); return [Math.min(P[0][0], P[1][0]), Math.min(P[0][1], P[1][1]), Math.max(P[0][0], P[1][0]), Math.max(P[0][1], P[1][1])]; });
  const rail = fl ? [ST.open > 0 ? [SR[2] - 0.03, SR[1], SR[2] + 0.05, SR[3]] : [SR[0] - 0.05, SR[1], SR[0] + 0.03, SR[3]], ST.d > 0 ? [SR[0], SR[1] - 0.05, SR[2], SR[1] + 0.03] : [SR[0], SR[3] - 0.03, SR[2], SR[3] + 0.05]] : [];   // balustrada przy otworze schodów
  const thin = [...slabs, ...curtains.map(c => c.rect), ...glassWalls];   // drzwi, zasłony i szyba prysznica: kamera w nie nie wchodzi

  /* ---------- siatki przejść: chodzenie między meblami i lot nad niskimi meblami ---------- */
  const CS = 0.07, all = [...a.rects, ...windows.flatMap(v => (v.exit ? v.exit.rects : []))], gx = Math.min(...all.map(r => r[0])) - 0.2, gz = Math.min(...all.map(r => r[1])) - 0.2, nx = Math.ceil((Math.max(...all.map(r => r[2])) + 0.2 - gx) / CS), nz = Math.ceil((Math.max(...all.map(r => r[3])) + 0.2 - gz) / CS);
  const pane = (v, i) => { const l = v.o.m - v.o.w / 2 + (v.o.w / v.n) * i; return [l, l + v.o.w / v.n]; };
  const cell = (x, z) => { const i = Math.floor((x - gx) / CS), j = Math.floor((z - gz) / CS); return i < 0 || j < 0 || i >= nx || j >= nz ? -1 : j * nx + i; }, pos = k => [gx + ((k % nx) + 0.5) * CS, gz + (Math.floor(k / nx) + 0.5) * CS];
  function grid(fly) {
    const free = new Uint8Array(nx * nz), dist = new Float32Array(nx * nz), RW = fly ? 0.17 : 0.19, RF = fly ? 0.13 : 0.15;
    function fill() {
      const blocks = [];
      for (const q of solids) { const gaps = q.holes.filter(h => h.kind === 'door' || h.kind === 'pass').map(h => [h.a, h.b]); const v = windows.find(k => k.q === q); if (v && v.open >= 0) { const p = pane(v, v.open); gaps.push([p[0] + 0.03, p[1] - 0.03]); } gaps.sort((m, n) => m[0] - n[0]); let c = q.s; for (const g of [...gaps, null]) { const e = g ? g[0] : q.e; if (e > c) blocks.push(q.ax === 'x' ? [q.lo - RW, c - RW * 0.75, q.hi + RW, e + RW * 0.75] : [c - RW * 0.75, q.lo - RW, e + RW * 0.75, q.hi + RW]); if (g) c = g[1]; } }
      for (const f of furn) for (const b of f.boxes) if (fly ? b[1] < 1.95 && b[4] > 1.3 : b[1] < 1.3 && b[4] > 0.12) blocks.push([b[0] - RF, b[2] - RF, b[3] + RF, b[5] + RF]); blocks.push([SR[0] - RF, SR[1] - (ST.d > 0 ? 0.1 : -0.02), SR[2] + RF, SR[3] + (ST.d > 0 ? -0.02 : 0.1)]); for (const b of rail) blocks.push([b[0] - RF, b[1] - RF, b[2] + RF, b[3] + RF]); for (const b of thin) blocks.push([b[0] - 0.1, b[1] - 0.1, b[2] + 0.1, b[3] + 0.1]); if (!fly) for (const b of out) blocks.push([b[0] - RF, b[1] - RF, b[2] + RF, b[3] + RF]);
      const areas = [...a.rects.map(r => [r[0] - 0.02, r[1] - 0.02, r[2] + 0.02, r[3] + 0.02])]; for (const v of windows) if (v.open >= 0) { for (const r of v.exit.rects) areas.push([r[0] + 0.12, r[1] + 0.12, r[2] - 0.12, r[3] - 0.12]); const p = pane(v, v.open), z0 = v.w.c - v.w.out * 0.3, z1 = v.w.c + v.w.out * 0.75; areas.push(v.ax === 'z' ? [p[0], Math.min(z0, z1), p[1], Math.max(z0, z1)] : [Math.min(z0, z1), p[0], Math.max(z0, z1), p[1]]); }
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = gx + (i + 0.5) * CS, z = gz + (j + 0.5) * CS; free[j * nx + i] = areas.some(r => inR(r, x, z)) && !blocks.some(r => inR(r, x, z)) ? 1 : 0; }
    }
    const flood = k0 => { const seen = new Uint8Array(nx * nz), st = [k0]; seen[k0] = 1; while (st.length) { const k = st.pop(), i = k % nx; for (const d of [i ? -1 : 0, i < nx - 1 ? 1 : 0, -nx, nx]) { const n = k + d; if (d && n >= 0 && n < nx * nz && free[n] && !seen[n]) { seen[n] = 1; st.push(n); } } } return seen; };
    fill(); const biggest = () => { let best = null, bc = 0; const done = new Uint8Array(nx * nz); for (let k = 0; k < nx * nz; k++) if (free[k] && !done[k]) { const s = flood(k); let c = 0; for (let m = 0; m < s.length; m++) if (s[m]) { done[m] = 1; c++; } if (c > bc) { bc = c; best = s; } } return best; };
    // skrzydło balkonowe, które da się otworzyć i przejść
    if (!fly) for (const v of windows) if (v.exit) { let best = -1, bc = 0; for (let i = v.n - 1; i >= 0; i--) { v.open = i; fill(); const s = biggest(); let c = 0; for (let k = 0; k < s.length; k++) if (s[k]) { const [x, z] = pos(k); if (v.exit.rects.some(r => inR(r, x, z))) c++; } if (c > bc * 1.15) { bc = c; best = i; } } v.open = bc > 40 ? best : -1; fill(); }
    const main = biggest(); for (let k = 0; k < free.length; k++) if (!main[k]) free[k] = 0;
    // odległość od przeszkód, żeby droga szła środkiem przejścia
    for (let k = 0; k < free.length; k++) dist[k] = free[k] ? 9 : 0; for (let p = 0; p < 2; p++) for (let q = 0; q < nx * nz; q++) { const k = p ? nx * nz - 1 - q : q, s = p ? -1 : 1, i = k % nx; if (!free[k]) continue; for (const [d, w] of [[-1, 1], [-nx, 1], [-nx - 1, 1.41], [-nx + 1, 1.41]]) { const n = k - s * -d, ni = ((n % nx) + nx) % nx; if (n >= 0 && n < nx * nz && Math.abs(ni - i) <= 1) dist[k] = Math.min(dist[k], dist[n] + w); else dist[k] = Math.min(dist[k], w); } }
    const ok = (x, z) => { const k = cell(x, z); return k >= 0 && free[k] === 1; };
    const nearest = (x, z, max = 3) => { if (ok(x, z)) return [x, z]; let b = null, bd = max * max; const R = Math.ceil(max / CS), i0 = Math.floor((x - gx) / CS), j0 = Math.floor((z - gz) / CS); for (let j = Math.max(0, j0 - R); j <= Math.min(nz - 1, j0 + R); j++) for (let i = Math.max(0, i0 - R); i <= Math.min(nx - 1, i0 + R); i++) if (free[j * nx + i]) { const p = pos(j * nx + i), d = (p[0] - x) ** 2 + (p[1] - z) ** 2; if (d < bd) { bd = d; b = p; } } return b; };
    const clear = (x0, z0, x1, z1, m = 0) => { const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / (CS * 0.5)); for (let i = 0; i <= n; i++) { const k = cell(x0 + ((x1 - x0) * i) / n, z0 + ((z1 - z0) * i) / n); if (k < 0 || !free[k] || dist[k] < m) return false; } return true; };
    function path(x0, z0, x1, z1) {   // A* z karą za bliskość ścian, potem wyprostowanie
      const s = nearest(x0, z0), t = nearest(x1, z1); if (!s || !t) return null; const S = cell(...s), T = cell(...t), g = new Float32Array(nx * nz).fill(1e9), from = new Int32Array(nx * nz).fill(-1), tx = T % nx, tz = Math.floor(T / nx), h = k => Math.hypot((k % nx) - tx, Math.floor(k / nx) - tz), heap = [[h(S), S]]; g[S] = 0;
      const push = e => { heap.push(e); let i = heap.length - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } }, popMin = () => { const r = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[i][0] <= heap[c][0]) break; [heap[c], heap[i]] = [heap[i], heap[c]]; i = c; } } return r; };
      const closed = new Uint8Array(nx * nz); while (heap.length) { const [, k] = popMin(); if (closed[k]) continue; closed[k] = 1; if (k === T) break; const i = k % nx; for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { if ((!dx && !dz) || i + dx < 0 || i + dx >= nx) continue; const n = k + dz * nx + dx; if (n < 0 || n >= nx * nz || !free[n] || closed[n] || (dx && dz && (!free[k + dx] || !free[k + dz * nx]))) continue; const c = g[k] + Math.hypot(dx, dz) * (1 + 1.6 / (1 + dist[n])); if (c < g[n]) { g[n] = c; from[n] = k; push([c + h(n), n]); } } }
      if (from[T] < 0 && T !== S) return null; const pts = []; for (let k = T; k >= 0; k = from[k]) pts.push(pos(k)); pts.reverse(); pts[0] = s; pts[pts.length - 1] = t;
      const res = [pts[0]]; let i = 0; while (i < pts.length - 1) { let j = pts.length - 1; while (j > i + 1 && !clear(...pts[i], ...pts[j], j === pts.length - 1 || i === 0 ? 0 : 2)) j--; res.push(pts[j]); i = j; } return res;
    }
    return { free, dist, ok, nearest, clear, path };
  }
  const walkG = grid(false), fly = grid(true), { free, dist, ok, nearest, clear, path } = walkG;

  // wynik: 0 wolne, 1 ściana, strop, drzwi, 2 mebel (top = jego wierzch), 3 = przejście przez otwór; y od podłogi tego piętra
  const hit = { k: 0, top: 0, gate: false };
  function hitIn(x, y, z, r, well) {
    hit.k = 0; hit.top = 0; hit.gate = false; if (y > CEIL + 0.1) return hit; const no = k => { hit.k = k; return hit; }, ins = inA(x, z);
    if (y > -0.1 && y < CEIL + 0.1) for (const q of solids) { const u = q.ax === 'x' ? x : z, t = q.ax === 'x' ? z : x; if (u < q.lo - r || u > q.hi + r || t < q.s - r || t > q.e + r) continue; const v = q.o ? windows.find(k => k.q === q) : null, h = q.holes.find(e => { if (e.kind === 'entry' || y > e.y1 - r * 0.7) return false; if (e.kind === 'win') { if (!v || v.open < 0) return false; const p = pane(v, v.open); return t > p[0] + r * 0.7 && t < p[1] - r * 0.7; } return t > e.a + r * 0.7 && t < e.b - r * 0.7; }); if (h) { hit.gate = true; continue; } if (ins || Math.abs(u - (q.lo + q.hi) / 2) < (q.hi - q.lo) / 2 + r) return no(1); }
    if (!ins) return hit; if (y < 2) for (const b of rail) if (x > b[0] - r && x < b[2] + r && z > b[1] - r && z < b[3] + r) return no(1);
    if (well) return hit; if (y < 0.1 + r || y > CEIL - r * 0.8) return no(1); for (const b of thin) if (y < 2.55 && x > b[0] - r * 0.6 && x < b[2] + r * 0.6 && z > b[1] - r * 0.6 && z < b[3] + r * 0.6) return no(1);
    for (const f of furn) for (const b of f.boxes) if (x > b[0] - r && x < b[3] + r && z > b[2] - r && z < b[5] + r && y > b[1] - r && y < b[4] + r) { hit.k = f.k === 'schody' ? 1 : 2; hit.top = Math.max(hit.top, b[4] + r); if (hit.k === 1) return hit; } return hit;
  }
  // tor wlotu z makiety: poniżej sufitu kamera ma być już w tym samym pokoju; wynik = przesunięcie punktu nad pokojem [x, z]
  function descend(o, p, yaw) {
    const room = roomAt(p[0], p[2]); if (room < 0) return [0, 0]; const fx = -Math.sin(yaw), fz = -Math.cos(yaw), good = (cx, cz) => { let bad = 0; for (let i = 0; i <= 90; i++) { const e = 0.7 + (i / 90) * 0.3, m = 1 - e, x = m * m * o[0] + 2 * m * e * cx + e * e * p[0], y = m * m * o[1] + 2 * m * e * 9 + e * e * p[1], z = m * m * o[2] + 2 * m * e * cz + e * e * p[2]; if (y > CEIL + 0.25) continue; if (!a.rooms[room].r.some(q => inR(q, x, z, -0.13))) bad++; else if (furn.some(f => f.boxes.some(b => x > b[0] - 0.04 && x < b[3] + 0.04 && z > b[2] - 0.04 && z < b[5] + 0.04 && y > b[1] - 0.04 && y < b[4] + 0.04)) || thin.some(b => y < 2.6 && x > b[0] - 0.05 && x < b[2] + 0.05 && z > b[1] - 0.05 && z < b[3] + 0.05)) bad++; } return bad; };
    let best = [0, 0], bb = 1e9; for (const b of [5, 3.6, 2.5, 1.6, 0.8, 0, -0.8, -1.6, -2.6, -4]) for (const s of [0, 1.2, -1.2, 2.6, -2.6, 4, -4]) { const c = [-fx * b + fz * s, -fz * b - fx * s], n = good(p[0] + c[0], p[2] + c[1]); if (!n) return c; if (n < bb) { bb = n; best = c; } } best.bad = bb; return best;
  }
  const inZone = (x, y, z) => y > -0.2 && y < CEIL + 0.1 && (inA(x, z) || windows.some(v => v.open >= 0 && v.exit.rects.some(r => inR(r, x, z, 0.05))));
  const gates = windows.filter(v => v.open >= 0).map(v => { const p = pane(v, v.open), t = (p[0] + p[1]) / 2, x = v.ax === 'x', c = v.w.c + v.w.out * 0.95, f = v.w.c + v.w.out * (x ? 2.3 : 4.2); return { v, fl, at: x ? [c, t] : [t, c], far: x ? [f, t] : [t, f] }; });

  // skąd najlepiej widać pokój: miejsce i kierunek, w którym jest najwięcej przestrzeni, z oknem w kadrze
  const tall = furn.flatMap(o => o.boxes.filter(q => q[4] > 1.3)), views = new Map();
  let shut = false;   // małe pomieszczenia oglądamy bez zaglądania przez drzwi
  const seeDist = (x, z, dx, dz, max) => { for (let s = 0.12; s < max; s += 0.12) { const X = x + dx * s, Z = z + dz * s; for (const r of slabs) if (inR(r, X, Z, 0.03)) return s; for (const b of tall) if (X > b[0] && X < b[3] && Z > b[2] && Z < b[5]) return s; for (const q of solids) if (inside(q, X, Z)) { const t = q.ax === 'x' ? Z : X, h = q.holes.find(e => t > e.a && t < e.b); if (!h || h.kind === 'entry' || shut) return s; if (h.kind === 'win') return max; } } return max; };
  function viewOf(i) {
    if (views.has(i)) return views.get(i); const o = a.rooms[i], r = [...o.r].sort((m, n) => (n[2] - n[0]) * (n[3] - n[1]) - (m[2] - m[0]) * (m[3] - m[1]))[0], cx = (r[0] + r[2]) / 2, cz = (r[1] + r[3]) / 2, win = (/Garderoba|Schowek|WC|Pralnia/.test(o.n) ? [] : windows.filter(k => k.room === i)).map(v => (v.ax === 'x' ? [v.w.c, v.o.m] : [v.o.m, v.w.c])), key = furn.filter(f => f.room === i && ['basin', 'sofa', 'bed', 'desk', 'table', 'kitchen', 'shoes', 'shelf', 'washer', 'regal', 'wc', ...(/Garderoba/.test(o.n) ? ['wardrobe'] : [])].includes(f.k)), small = (r[2] - r[0]) * (r[3] - r[1]) < 6; shut = /Garderoba|Schowek|WC|Pralnia/.test(o.n); let best = null, bs = -1e9;
    for (let k = 0; k < free.length; k++) if (free[k] && (k % nx) % 4 === 0 && Math.floor(k / nx) % 4 === 0) { const [x, z] = pos(k); if (!o.r.some(q => inR(q, x, z, -0.05))) continue; const base = Math.atan2(-(cx - x), -(cz - z));
      for (const d of small ? [-2.1, -1.4, -0.7, 0, 0.7, 1.4, 2.1] : [-0.7, -0.35, 0, 0.35, 0.7]) { const yaw = base + d; let s = 0, mn = 9; for (let j = -5; j <= 5; j++) { const t = yaw + j * 0.13, l = seeDist(x, z, -Math.sin(t), -Math.cos(t), 6.5); s += Math.min(l, 6.5) * (1 - Math.abs(j) * 0.06); mn = Math.min(mn, l); } s = s / 8.6 + Math.min(mn, 1) * 1.4; s += (Math.min(...o.r.map(q => Math.min(Math.abs(x - q[0]), Math.abs(x - q[2])))) + Math.min(...o.r.map(q => Math.min(Math.abs(z - q[1]), Math.abs(z - q[3]))))) * -0.25; const inView = (X, Z, w) => Math.abs((((Math.atan2(-(X - x), -(Z - z)) - yaw + PI3) % TAU2) + TAU2) % TAU2 - Math.PI) < w; if (win.some(p => inView(...p, 0.55))) s += 1.1; for (const f of key) if (Math.hypot(f.x - x, f.z - z) > 1 && inView(f.x, f.z, 0.55)) s += { basin: 1.1, sofa: 1.15, kitchen: 0.7, bed: 0.8 }[f.k] || 0.5; for (const f of furn) if (f.k === 'table' && Math.hypot(f.x - x, f.z - z) < 1.9 && inView(f.x, f.z, 0.75)) s -= 1.6 * (1.9 - Math.hypot(f.x - x, f.z - z)); s += Math.min(dist[k], 4) * 0.08; if (s > bs) { bs = s; best = { x, z, yaw }; } } }
    if (!best) { for (let k = 0; k < free.length; k++) if (free[k]) { const [x, z] = pos(k); if (o.r.some(q => inR(q, x, z, 0.02))) { const s = -Math.hypot(x - cx, z - cz); if (s > bs) { bs = s; best = { x, z, yaw: Math.atan2(-(cx - x), -(cz - z)) }; } } } } shut = false; views.set(i, best); return best;
  }
  // po dolocie blisko ściany patrz w najbliższą stronę, gdzie jest przestrzeń
  function faceYaw(x, z, yaw) {
    if (!inA(x, z)) return yaw; const open = t => { let s = 0; for (const j of [-0.45, -0.2, 0, 0.2, 0.45]) s += Math.min(5, seeDist(x, z, -Math.sin(t + j), -Math.cos(t + j), 5)); return s / 5; }; const now = open(yaw); if (now > 1.7) return yaw;
    const l = Array.from({ length: 24 }, (_, i) => { const d = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * (Math.PI / 12); return [yaw + d, open(yaw + d), Math.abs(d)]; }), top = Math.max(...l.map(q => q[1])); return l.filter(q => q[1] > top * 0.72).sort((m, n) => m[2] - n[2])[0][0];
  }
  const outside = (x, z) => { const v = windows.find(k => k.open >= 0 && k.exit.rects.some(r => inR(r, x, z, 0.02))); return v ? v.exit.kind : null; };
  return { a, fl, leaves, curtains, hitArea, boxesAll, solids, faces, windows, furn, rail, hol, pane, roomAt, inA, ok, nearest, path, viewOf, clear, outside, faceYaw, descend, fly, hitIn, inZone, gates };
}

/* ---------- cały dom: dwa piętra, schody i okolica (y od podłogi parteru) ---------- */
export function houseLayout(h) {
  const lv = h.fls.map(layout), n0 = lv[0].a.rooms.length, S = h.stairs, SR = S.r, Y0 = BASE + 0.012, mid = (SR[0] + SR[2]) / 2, z0 = S.d > 0 ? SR[1] : SR[3], z1 = S.d > 0 ? SR[3] : SR[1];
  const rooms = lv.flatMap((L, fl) => L.a.rooms.map((o, i) => ({ ...o, fl, i }))), level = y => (y > 2.84 ? 1 : 0), onStairs = (x, z, e = 0) => inR(SR, x, z, e), stairY = z => Math.min(1, Math.max(0, (z - z0) / (z1 - z0))) * H;
  const inA = (x, z, y = 0) => lv[level(y)].inA(x, z), inZone = (x, y, z) => { const l = level(y); return lv[l].inZone(x, y - l * H, z) || (inR(SR, x, z) && y > -0.2 && y < H + CEIL + 0.1); };
  const roomAt = (x, y, z, e = 0) => { const l = level(y); let i = lv[l].roomAt(x, z); if (i < 0 && e) i = lv[l].roomAt(x, z, e); return i < 0 ? -1 : l * n0 + i; };
  const res = { k: 0, top: 0 }, top0 = Math.max(...allVolumes()[h.n].map(b => b[4]));
  function hit3(x, y, z, r = 0.16) {
    res.k = 0; res.top = 0; const no = k => { res.k = k; return res; }, Y = y + Y0; if (Y < 0.12 + r || Y > 40 || Math.abs(x) > PLATE.x - 1 || Math.abs(z) > PLATE.z - 1) return no(1);
    const l = level(y), ly = y - l * H, L = lv[l], well = onStairs(x, z, -0.03) && y < H + CEIL; if (well && y < stairY(z) + 0.1 + r) return no(1);
    const ins = L.inA(x, z) && ly < CEIL + 0.1; if (!well && !l && L.inA(x, z) && ly > CEIL) return no(1); const q = L.hitIn(x, ly, z, r, well && (l || y > 1.2)); if (q.k) { res.k = q.k; res.top = q.top + l * H; return res; } if (q.gate || ins || well) return res;
    if (!l && Y < BASE + 0.1 + r && h.terrace.some(t => inR(t, x, z, r))) return no(1);
    for (const v of allVolumes()) for (const b of v) if (x > b[0] - r && x < b[3] + r && Y > b[1] - r && Y < b[4] + r && z > b[2] - r && z < b[5] + r) return no(1); return res;
  }
  const line3 = (p, q, r) => { const d = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]), n = Math.max(1, Math.ceil(d / 0.12)); for (let i = 1; i <= n; i++) { const t = i / n; if (hit3(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t, r).k) return false; } return true; };
  const gates = lv.flatMap(L => L.gates), FOOT = [mid, EYE, z0 - S.d * 0.5], HEAD = [mid, H + EYE, z1 + S.d * 0.55], RAMP = [[mid, EYE, z0], [mid, H + EYE, z1]];
  // trasa lotu [x, y, z]: przez drzwi, schodami, a na zewnątrz prosto albo górą nad dachami
  function route3(p, q) {
    const zone = u => { const l = level(u[1]); return inZone(...u) ? l : -1; }, inside = (u, w, l) => {
      const o = l * H, cruise = Math.min(1.8, Math.max(1.45, Math.min(u[1], w[1]) - o)) + o, line = lv[l].fly.path(u[0], u[2], w[0], w[2]); if (!line) return null; const pts = line.map(([x, z]) => [x, cruise, z]);
      if (pts.length > 1) { pts[0][1] = u[1]; pts[pts.length - 1][1] = w[1]; if (pts.length === 2) { const [m, n] = pts, d = Math.hypot(n[0] - m[0], n[2] - m[2]); if (d > 1.6 && !line3(m, n, 0.1)) pts.splice(1, 0, [m[0] + ((n[0] - m[0]) * 0.6) / d, cruise, m[2] + ((n[2] - m[2]) * 0.6) / d], [n[0] - ((n[0] - m[0]) * 0.6) / d, cruise, n[2] - ((n[2] - m[2]) * 0.6) / d]); } } return pts; };
    const outer = (u, w) => { if (line3(u, w)) return [u, w]; let top = top0; for (const v of allVolumes()) for (const b of v) top = Math.max(top, b[4]); top += 1.6 - Y0; const near = Math.min(...[u, w].map(e => e[1])); for (const y of [near + 3, 7.5, top]) { const a = [u[0], Math.max(y, u[1]), u[2]], b = [w[0], Math.max(y, w[1]), w[2]]; if (y === top || (line3(u, a) && line3(a, b) && line3(b, w))) return [u, a, b, w]; } };
    const climb = (u, l0, l1) => { const e0 = l0 ? HEAD : FOOT, e1 = l1 ? HEAD : FOOT, a = inside(u, e0, l0); return a && [...a, ...(l1 ? RAMP : [...RAMP].reverse()), e1]; };
    // na schodach: najpierw do tego końca, który jest po drodze
    if (onStairs(p[0], p[2], 0.02) && zone(p) >= 0 && stairY(p[2]) > 0.02 && stairY(p[2]) < H - 0.02) { const b = zone(q), up = b === 1, e = up ? HEAD : FOOT, r = route3(e, q); return r && [p, up ? RAMP[1] : RAMP[0], e, ...r.slice(1)]; }
    const A = zone(p), B = zone(q); if (A >= 0 && B >= 0) { if (A === B) return inside(p, q, A); const a = climb(p, A, B), b = a && inside(B ? HEAD : FOOT, q, B); return b && [...a, ...b.slice(1)]; }
    if (A < 0 && B < 0) return outer(p, q); if (!gates.length) return null;
    const ext = A >= 0 ? q : p, l = A >= 0 ? A : B, cost = g => Math.hypot(g.at[0] - ext[0], g.at[1] - ext[2]) + (g.fl !== l ? 9 : 0), g = gates.reduce((m, n) => (cost(n) < cost(m) ? n : m)), cr = EYE + g.fl * H, G0 = [g.at[0], cr, g.at[1]], G1 = [g.far[0], cr, g.far[1]];
    const leg = A >= 0 ? route3(p, G0) : route3(G0, q); if (!leg) return null; const direct = A >= 0 ? line3(G0, q) : line3(p, G0), o = A >= 0 ? (direct ? [G0, q] : [G0, ...outer(G1, q)]) : direct ? [p, G0] : [...outer(p, G1), G0]; return A >= 0 ? [...leg, ...o.slice(1)] : [...o, ...leg.slice(1)];
  }
  const nearest = (x, y, z, max) => { const l = level(y), q = lv[l].fly.nearest(x, z, max); return q && [q[0], y, q[1]]; };
  const viewOf = i => { const o = rooms[i], v = lv[o.fl].viewOf(o.i); return v && { ...v, y: EYE + o.fl * H }; };
  const faceYaw = (x, y, z, yaw) => lv[level(y)].faceYaw(x, z, yaw), outside = (x, y, z) => { const l = level(y); return lv[l].outside(x, z); };
  const descend = (o, p, yaw) => { const l = level(p[1]); return lv[l].descend([o[0], o[1] - l * H, o[2]], [p[0], p[1] - l * H, p[2]], yaw); };
  return { h, lv, n0, rooms, level, onStairs, stairY, inA, inZone, roomAt, hit3, line3, gates, route3, nearest, viewOf, faceYaw, outside, descend, Y0, FOOT, HEAD };
}
