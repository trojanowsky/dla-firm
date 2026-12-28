// Odbite światło w mieszkaniu (radiosity), liczone w osobnym wątku.
// Raz: promienie z każdego punktu ścian, podłóg, sufitów i sond w powietrzu → lista „co ten punkt widzi”.
// Przy każdej zmianie godziny: sumowanie po tej liście, trzy odbicia. Dlatego suwak słońca działa na żywo.
const PI = Math.PI, TAU = PI * 2; let H0 = 2.7;
let G = null;
const rnd = s => () => ((s = Math.imul(s ^ (s >>> 15), 0x2c1b3c6d), s = Math.imul(s ^ (s >>> 12), 0x297a2d39), s ^= s >>> 15) >>> 0) / 4294967296;

// kierunki nieba: 6 pierścieni × 16 sektorów, potem: ziemia, drzewa na horyzoncie, balkon pod nogami, spód balkonu wyżej
const SK = 96, B_GROUND = 96, B_TREES = 97, B_BALC = 98, B_UNDER = 99, BINS = 100;
const skyBin = (x, y, z) => (y < -0.02 ? B_GROUND : y < 0.09 ? B_TREES : Math.min(5, Math.floor(((y - 0.09) / 0.91) * 6)) * 16 + (Math.floor(((Math.atan2(x, z) + PI) / TAU) * 16) & 15));

function build(d) {
  H0 = d.h0; const { charts, boxes, ext, grids, lamps, rays, wrays, atlas } = d, CELL = 0.5, r = rnd(12345);
  // siatka przyspieszająca w rzucie
  let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (const c of charts) for (const k of [0, 1]) { const p = [c.o[0] + (k ? c.du[0] + c.dv[0] : 0), c.o[2] + (k ? c.du[2] + c.dv[2] : 0)]; x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); } x0 -= 0.3; z0 -= 0.3; x1 += 0.3; z1 += 0.3;
  const gx = Math.ceil((x1 - x0) / CELL), gz = Math.ceil((z1 - z0) / CELL), cells = Array.from({ length: gx * gz }, () => []), put = (a, b, c, e, id) => { for (let j = Math.max(0, Math.floor((b - z0) / CELL - 0.02)); j <= Math.min(gz - 1, Math.floor((e - z0) / CELL + 0.02)); j++) for (let i = Math.max(0, Math.floor((a - x0) / CELL - 0.02)); i <= Math.min(gx - 1, Math.floor((c - x0) / CELL + 0.02)); i++) cells[j * gx + i].push(id); };
  const walls = []; charts.forEach((c, i) => { c.id = i; if (c.kind === 'wall') { c.pid = walls.length; walls.push(c); c.ax = Math.abs(c.n[0]) > 0.5 ? 0 : 2; const a = [c.o[0], c.o[2]], b = [c.o[0] + c.du[0], c.o[2] + c.du[2]]; c.pc = c.o[c.ax]; c.t0 = c.ax ? Math.min(a[0], b[0]) : Math.min(a[1], b[1]); c.t1 = c.ax ? Math.max(a[0], b[0]) : Math.max(a[1], b[1]); put(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1]), c.pid); } });
  const NW = walls.length; boxes.forEach((b, i) => put(b.b[0], b.b[2], b.b[3], b.b[5], NW + i));
  const RC = 0.1, rx = Math.ceil((x1 - x0) / RC), rz = Math.ceil((z1 - z0) / RC), rmap = new Int16Array(rx * rz).fill(-1); d.rooms.forEach((o, i) => { for (const q of o) for (let j = 0; j < rz; j++) for (let k = 0; k < rx; k++) { const x = x0 + (k + 0.5) * RC, z = z0 + (j + 0.5) * RC; if (x > q[0] - 0.12 && x < q[2] + 0.12 && z > q[1] - 0.12 && z < q[3] + 0.12) rmap[j * rx + k] = i; } });
  const roomAt = (x, z) => { const i = Math.floor((x - x0) / RC), j = Math.floor((z - z0) / RC); return i < 0 || j < 0 || i >= rx || j >= rz ? -1 : rmap[j * rx + i]; };
  // teksele
  let N = 0; for (const c of charts) { c.base = N; N += c.nu * c.nv; } const P = new Float32Array(N * 3), valid = new Uint8Array(N), chartOf = new Uint16Array(N);
  const inBox = (x, y, z, e = 0) => { for (const b of boxes) { const q = b.b; if (x > q[0] - e && x < q[3] + e && y > q[1] - e && y < q[4] + e && z > q[2] - e && z < q[5] + e) return true; } return false; };
  for (const c of charts) for (let j = 0; j < c.nv; j++) for (let i = 0; i < c.nu; i++) {
    const k = c.base + j * c.nu + i, u = (i + 0.5) / c.nu, v = (j + 0.5) / c.nv; chartOf[k] = c.id; for (let a = 0; a < 3; a++) P[k * 3 + a] = c.o[a] + c.du[a] * u + c.dv[a] * v + c.n[a] * 0.006;
    let ok = 1; const x = P[k * 3], y = P[k * 3 + 1], z = P[k * 3 + 2]; if (c.kind === 'wall') { const t = c.ax ? x : z; for (const h of c.holes) if (t > h[0] && t < h[1] && y > h[2] && y < h[3]) ok = 0; } if (c.kind === 'floor' || c.kind === 'ceil') { if (roomAt(x, z) !== c.room || !d.rooms[c.room].some(q => x > q[0] - 0.01 && x < q[2] + 0.01 && z > q[1] - 0.01 && z < q[3] + 0.01)) ok = 0; } if (ok && c.kind !== 'box' && inBox(x, y, z)) ok = 0; valid[k] = ok;
  }
  // promień: numer teksela, albo -(1 + kierunek nieba), albo 0x7fffffff (nic)
  const seen = new Int32Array(NW + boxes.length); let stamp = 0; const NONE = 0x7fffffff;
  function outside(px, py, pz, dx, dy, dz) { for (const e of ext) { const b = e.b; let t0 = 0, t1 = 1e9; for (let a = 0; a < 3; a++) { const p = a === 0 ? px : a === 1 ? py : pz, q = a === 0 ? dx : a === 1 ? dy : dz, i = 1 / (q || 1e-9), m = (b[a] - p) * i, n = (b[a + 3] - p) * i; t0 = Math.max(t0, Math.min(m, n)); t1 = Math.min(t1, Math.max(m, n)); } if (t1 > t0 + 1e-4) return -(1 + (e.top ? B_UNDER : B_BALC)); } return -(1 + skyBin(dx, dy, dz)); }
  function cast(px, py, pz, dx, dy, dz) {
    stamp++; let best = 1e9, hit = NONE; const sx = dx > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1, ix = 1 / (dx || 1e-9), iz = 1 / (dz || 1e-9), iy = 1 / (dy || 1e-9), ty = dy > 0 ? (H0 - py) * iy : -py * iy;
    let i = Math.floor((px - x0) / CELL), j = Math.floor((pz - z0) / CELL), tx = (x0 + (i + (sx > 0 ? 1 : 0)) * CELL - px) * ix, tz = (z0 + (j + (sz > 0 ? 1 : 0)) * CELL - pz) * iz, near = 0;
    while (i >= 0 && j >= 0 && i < gx && j < gz && near <= best && near <= ty) {
      const l = cells[j * gx + i]; for (let q = 0; q < l.length; q++) {
        const id = l[q]; if (seen[id] === stamp) continue; seen[id] = stamp;
        if (id < NW) { const c = walls[id], dn = c.ax ? dz : dx, side = c.ax ? c.n[2] : c.n[0], t = (c.pc - (c.ax ? pz : px)) * (c.ax ? iz : ix); if (t < 1e-4 || t >= best) continue; const u = c.ax ? px + dx * t : pz + dz * t, y = py + dy * t; if (u < c.t0 || u > c.t1 || y < 0 || y > H0) continue; let hole = 0; for (const h of c.holes) if (u > h[0] && u < h[1] && y > h[2] && y < h[3]) hole = h[4] + 1; if (hole === 1) continue; if (hole === 2) { best = t; hit = -1000 - 0; continue; } best = t; if (dn * side > 0) hit = NONE; else { const a = (u - (c.ax ? c.o[0] : c.o[2])) / (c.ax ? c.du[0] : c.du[2]); hit = c.base + Math.min(c.nv - 1, Math.floor((y / H0) * c.nv)) * c.nu + Math.max(0, Math.min(c.nu - 1, Math.floor(a * c.nu))); } }
        else { const b = boxes[id - NW], q0 = b.b; let t0 = -1e9, t1 = 1e9, ax = 0; const m0 = (q0[0] - px) * ix, n0 = (q0[3] - px) * ix, m1 = (q0[1] - py) * iy, n1 = (q0[4] - py) * iy, m2 = (q0[2] - pz) * iz, n2 = (q0[5] - pz) * iz; const a0 = Math.min(m0, n0), a1 = Math.min(m1, n1), a2 = Math.min(m2, n2); t0 = a0; if (a1 > t0) { t0 = a1; ax = 1; } if (a2 > t0) { t0 = a2; ax = 2; } t1 = Math.min(Math.max(m0, n0), Math.max(m1, n1), Math.max(m2, n2)); if (t1 < t0 || t0 < 1e-4 || t0 >= best) continue; best = t0; const f = ax * 2 + ((ax === 0 ? dx : ax === 1 ? dy : dz) > 0 ? 0 : 1), c = charts[b.chart + f]; if (!c || b.chart < 0) { hit = NONE; continue; } const hx = px + dx * t0 - c.o[0], hy = py + dy * t0 - c.o[1], hz = pz + dz * t0 - c.o[2], lu = c.du[0] ** 2 + c.du[1] ** 2 + c.du[2] ** 2, lv = c.dv[0] ** 2 + c.dv[1] ** 2 + c.dv[2] ** 2, u = (hx * c.du[0] + hy * c.du[1] + hz * c.du[2]) / lu, v = (hx * c.dv[0] + hy * c.dv[1] + hz * c.dv[2]) / lv; hit = c.base + Math.max(0, Math.min(c.nv - 1, Math.floor(v * c.nv))) * c.nu + Math.max(0, Math.min(c.nu - 1, Math.floor(u * c.nu))); }
      }
      if (tx < tz) { near = tx; tx += CELL * Math.abs(ix); i += sx; } else { near = tz; tz += CELL * Math.abs(iz); j += sz; }
    }
    if (ty < best) { best = ty; const x = px + dx * ty, z = pz + dz * ty, rm = roomAt(x, z), c = rm < 0 ? null : charts[(dy > 0 ? d.ceil : d.floor)[rm]]; if (!c) hit = NONE; else hit = c.base + Math.max(0, Math.min(c.nv - 1, Math.floor(((z - c.o[2]) / c.dv[2]) * c.nv))) * c.nu + Math.max(0, Math.min(c.nu - 1, Math.floor(((x - c.o[0]) / c.du[0]) * c.nu))); }
    lastT = best; if (hit === -1000) return outside(px + dx * best, py + dy * best, pz + dz * best, dx, dy, dz); return hit;
  }
  let lastT = 0;
  // sondy
  let NP = 0; for (const g of grids) { g.base = NP; NP += g.nx * g.ny * g.nz; } const PP = new Float32Array(NP * 3), pv = new Uint8Array(NP); for (const g of grids) for (let k = 0; k < g.nz; k++) for (let j = 0; j < g.ny; j++) for (let i = 0; i < g.nx; i++) { const n = g.base + (k * g.ny + j) * g.nx + i, x = g.o[0] + g.d[0] * i, y = g.o[1] + g.d[1] * j, z = g.o[2] + g.d[2] * k; PP.set([x, y, z], n * 3); pv[n] = inBox(x, y, z, 0.01) ? 0 : 1; }
  const wins = d.wins;   // okna: środek, półosie, normalna do środka, pokój
  // widoczność tekseli
  const M = rays + wrays * 3, idx = new Int32Array(N * M).fill(NONE), wgt = new Float32Array(N * M), T1 = [0, 0, 0], T2 = [0, 0, 0], sq = Math.round(Math.sqrt(rays)), RN = sq * sq;
  const roomOf = c => c.room;
  for (let k = 0; k < N; k++) {
    if (!valid[k]) continue; const c = charts[chartOf[k]], n = c.n, px = P[k * 3], py = P[k * 3 + 1], pz = P[k * 3 + 2]; if (Math.abs(n[1]) > 0.5) { T1[0] = 1; T1[1] = 0; T1[2] = 0; } else { T1[0] = 0; T1[1] = 1; T1[2] = 0; } T2[0] = n[1] * T1[2] - n[2] * T1[1]; T2[1] = n[2] * T1[0] - n[0] * T1[2]; T2[2] = n[0] * T1[1] - n[1] * T1[0];
    const nr = c.kind === 'box' ? RN >> 1 : RN, j0 = r(), j1 = r(), own = wins.filter(w => w.room === c.room); let m = k * M; const w0 = PI / nr;
    for (let q = 0; q < nr; q++) { const u = nr === RN ? ((q % sq) + r()) / sq : r(), v = nr === RN ? (Math.floor(q / sq) + r()) / sq : r(), a = TAU * ((u + j0) % 1), s = Math.sqrt(v), y = Math.sqrt(1 - v), ca = Math.cos(a) * s, sa = Math.sin(a) * s, dx = T1[0] * ca + T2[0] * sa + n[0] * y, dy = T1[1] * ca + T2[1] * sa + n[1] * y, dz = T1[2] * ca + T2[2] * sa + n[2] * y, h = cast(px, py, pz, dx, dy, dz); if (h === NONE) continue; if (h < 0 && own.length) { const hx = px + dx * lastT, hy = py + dy * lastT, hz = pz + dz * lastT; if (own.some(w => Math.abs(hx - w.c[0]) < w.h[0] + 0.12 && Math.abs(hz - w.c[2]) < w.h[2] + 0.12 && Math.abs(hy - w.c[1]) < w.h[1] + 0.05)) continue; } idx[m] = h; wgt[m++] = w0; }   // okna własnego pokoju liczymy dokładniej niżej
    for (const w of own.slice(0, 3)) { const side = (px - w.c[0]) * w.n[0] + (pz - w.c[2]) * w.n[2]; if (side < 0.02) continue; const s1 = Math.max(1, Math.round(Math.sqrt(wrays * 1.6))), s2 = Math.max(1, Math.floor(wrays / s1)), area = 4 * (w.h[0] + w.h[2]) * w.h[1], wa = area / (s1 * s2); for (let q = 0; q < s1 * s2; q++) { const u = (((q % s1) + r()) / s1) * 2 - 1, v = ((Math.floor(q / s1) + r()) / s2) * 2 - 1, dx = w.c[0] + w.h[0] * u - px, dy = w.c[1] + w.h[1] * v - py, dz = w.c[2] + w.h[2] * u - pz, l2 = dx * dx + dy * dy + dz * dz, l = Math.sqrt(l2), cs = (dx * n[0] + dy * n[1] + dz * n[2]) / l, cw = -(dx * w.n[0] + dz * w.n[2]) / l; if (cs <= 0.001 || cw <= 0.001) continue; const h = cast(px, py, pz, dx / l, dy / l, dz / l); if (h === NONE) continue; idx[m] = h; wgt[m++] = h < 0 ? (cs * cw * wa) / Math.max(l2, 0.12) : 0; } }
  }
  // sondy: kula promieni + okna
  const PR = Math.round(rays * 1.1), PM = PR + wrays * 3, pidx = new Int32Array(NP * PM).fill(NONE), pw = new Float32Array(NP * PM), pd = new Float32Array(NP * PM * 3);
  for (const g of grids) for (let e = 0; e < g.nx * g.ny * g.nz; e++) { const k = g.base + e; if (!pv[k]) continue; const px = PP[k * 3], py = PP[k * 3 + 1], pz = PP[k * 3 + 2], own = wins.filter(w => w.room === g.room), j0 = r(); let m = k * PM;
    const add = (h, w, dx, dy, dz) => { pidx[m] = h; pw[m] = w; pd[m * 3] = dx; pd[m * 3 + 1] = dy; pd[m * 3 + 2] = dz; m++; };
    for (let q = 0; q < PR; q++) { const y = 1 - (2 * (q + 0.5)) / PR, s = Math.sqrt(1 - y * y), a = q * 2.399963 + j0 * TAU, dx = Math.cos(a) * s, dz = Math.sin(a) * s, h = cast(px, py, pz, dx, y, dz); if (h === NONE) continue; if (h < 0 && own.length) { const hx = px + dx * lastT, hz = pz + dz * lastT; if (own.some(w => Math.abs(hx - w.c[0]) < w.h[0] + 0.12 && Math.abs(hz - w.c[2]) < w.h[2] + 0.12)) continue; } add(h, 1 / PR, dx, y, dz); }
    for (const w of own.slice(0, 3)) { const s1 = Math.max(1, Math.round(Math.sqrt(wrays * 1.6))), s2 = Math.max(1, Math.floor(wrays / s1)), wa = (4 * (w.h[0] + w.h[2]) * w.h[1]) / (s1 * s2); for (let q = 0; q < s1 * s2; q++) { const u = (((q % s1) + r()) / s1) * 2 - 1, v = ((Math.floor(q / s1) + r()) / s2) * 2 - 1, dx = w.c[0] + w.h[0] * u - px, dy = w.c[1] + w.h[1] * v - py, dz = w.c[2] + w.h[2] * u - pz, l2 = dx * dx + dy * dy + dz * dz, l = Math.sqrt(l2), cw = -(dx * w.n[0] + dz * w.n[2]) / l; if (cw <= 0.001) continue; const h = cast(px, py, pz, dx / l, dy / l, dz / l); if (h < 0) add(h, (cw * wa) / Math.max(l2, 0.12) / (4 * PI), dx / l, dy / l, dz / l); } }
  }
  // lampy: bezpośrednie oświetlenie z miękkim cieniem
  const lampE = [0, 1].map(() => new Float32Array(N * 3)), lampP = [0, 1].map(() => new Float32Array(NP * 12)), JL = 5;   // 0: wieczorne, 1: palą się zawsze (pokoje bez okna)
  const lampAt = (px, py, pz, f) => { for (const l of lamps) { const dx0 = l.p[0] - px, dy0 = l.p[1] - py, dz0 = l.p[2] - pz; if (dx0 * dx0 + dy0 * dy0 + dz0 * dz0 > 90) continue; for (let q = 0; q < JL; q++) { const dx = dx0 + (r() - 0.5) * 2 * l.r, dy = dy0 + (r() - 0.5) * l.r, dz = dz0 + (r() - 0.5) * 2 * l.r, l2 = dx * dx + dy * dy + dz * dz, len = Math.sqrt(l2); cast(px, py, pz, dx / len, dy / len, dz / len); if (lastT < len - l.r - 0.03) continue; f(dx / len, dy / len, dz / len, 1 / Math.max(l2, 0.09) / JL, l); } } };
  for (let k = 0; k < N; k++) if (valid[k]) { const n = charts[chartOf[k]].n; lampAt(P[k * 3], P[k * 3 + 1], P[k * 3 + 2], (x, y, z, w, l) => { const c = x * n[0] + y * n[1] + z * n[2]; if (c > 0) for (let a = 0; a < 3; a++) lampE[l.on][k * 3 + a] += l.i[a] * w * c; }); }
  for (let k = 0; k < NP; k++) if (pv[k]) lampAt(PP[k * 3], PP[k * 3 + 1], PP[k * 3 + 2], (x, y, z, w, l) => { for (let a = 0; a < 3; a++) { const v = (l.i[a] * w) / (4 * PI), o = k * 12 + a * 4, t = lampP[l.on]; t[o] += v; t[o + 1] += v * x; t[o + 2] += v * y; t[o + 3] += v * z; } });
  G = { charts, N, P, valid, chartOf, idx, wgt, M, NP, pv, pidx, pw, pd, PM, grids, cast, lampE, lampP, atlas, NONE, dims: d.dims, NR: d.rooms.length, r };
}

// float → half przez bity
const fv = new Float32Array(1), iv = new Uint32Array(fv.buffer);
function half(v) { fv[0] = v; const x = iv[0], g = (x >>> 16) & 0x8000, e = ((x >>> 23) & 255) - 112; return e <= 0 ? g : e >= 31 ? g | 0x7bff : g | (e << 10) | ((x >>> 13) & 0x3ff); }
const ss = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

// Jedno pełne rozwiązanie (3 odbicia) dla zadanych źródeł; wynik jest liniowy względem ich jasności.
function solve({ bin, sun = null, lampN = 0, lampA = 0 }) {
  const { N, P, valid, chartOf, charts, idx, wgt, M, NP, pv, pidx, pw, pd, PM, cast, lampE, lampP, NONE, r } = G, L = new Float32Array(N * 3), E = new Float32Array(N * 3), S = sun ? new Float32Array(N) : null, V = new Float32Array(NP * 12);
  // plamy słońca (4 próbki na teksel)
  if (sun && sun[1] > 0.01) for (let k = 0; k < N; k++) { if (!valid[k]) continue; const c = charts[chartOf[k]], cs = c.n[0] * sun[0] + c.n[1] * sun[1] + c.n[2] * sun[2]; if (cs <= 0.01) continue; let v = 0; for (let q = 0; q < 4; q++) { const u = (r() - 0.5) / c.nu, w = (r() - 0.5) / c.nv; const h = cast(P[k * 3] + c.du[0] * u + c.dv[0] * w, P[k * 3 + 1] + c.du[1] * u + c.dv[1] * w, P[k * 3 + 2] + c.du[2] * u + c.dv[2] * w, sun[0], sun[1], sun[2]); if (h < 0 && h !== -(1 + B_UNDER)) v += 0.25; } S[k] = v * cs * 1.5; }
  const gather = first => { for (let k = 0; k < N; k++) { if (!valid[k]) continue; let x = 0, y = 0, z = 0; for (let m = k * M, e = m + M; m < e; m++) { const h = idx[m]; if (h === NONE) break; const w = wgt[m]; if (h < 0) { const b = (-h - 1) * 3; x += bin[b] * w; y += bin[b + 1] * w; z += bin[b + 2] * w; } else if (!first) { const b = h * 3; x += L[b] * w; y += L[b + 1] * w; z += L[b + 2] * w; } } E[k * 3] = x; E[k * 3 + 1] = y; E[k * 3 + 2] = z; } };
  const blur = () => { for (const c of charts) { if (c.kind === 'box') continue; const { nu, nv, base } = c, t = new Float32Array(nu * nv * 3); for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const k = base + j * nu + i; let s = 0, x = 0, y = 0, z = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const ii = i + a, jj = j + b; if (ii < 0 || jj < 0 || ii >= nu || jj >= nv) continue; const q = base + jj * nu + ii; if (!valid[q]) continue; const w = (a ? 1 : 2) * (b ? 1 : 2); s += w; x += E[q * 3] * w; y += E[q * 3 + 1] * w; z += E[q * 3 + 2] * w; } if (s) { const o = (j * nu + i) * 3; t[o] = x / s; t[o + 1] = y / s; t[o + 2] = z / s; } } for (let q = 0; q < nu * nv; q++) if (valid[base + q]) { E[(base + q) * 3] = t[q * 3]; E[(base + q) * 3 + 1] = t[q * 3 + 1]; E[(base + q) * 3 + 2] = t[q * 3 + 2]; } } };
  for (let b = 0; b < 4; b++) { gather(b === 0); if (b === 3) break; blur(); for (let k = 0; k < N; k++) if (valid[k]) { const al = charts[chartOf[k]].al, sk = S ? S[k] : 0; for (let a = 0; a < 3; a++) L[k * 3 + a] = (al[a] / PI) * (E[k * 3 + a] + sk + lampE[0][k * 3 + a] * lampN + lampE[1][k * 3 + a] * lampA); } }
  blur(); blur(); blur(); for (let k = 0; k < N * 3; k++) E[k] += lampE[0][k] * lampN + lampE[1][k] * lampA; blur();
  // średnie w pokojach, potem puste teksele dostają kolor sąsiadów
  const mean = new Float32Array(G.NR * 3), mc = new Float32Array(G.NR);
  for (const c of charts) { if (c.kind === 'box') continue; const { nu, nv, base } = c, ok = valid.slice(base, base + nu * nv); let left = 0; for (let q = 0; q < ok.length; q++) if (!ok[q]) left++; else { for (let a = 0; a < 3; a++) mean[c.room * 3 + a] += E[(base + q) * 3 + a]; mc[c.room]++; }
    for (let p = 0; p < 40 && left; p++) { const now = ok.slice(); left = 0; for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const q = j * nu + i; if (ok[q]) continue; let s = 0, x = 0, y = 0, z = 0; for (const [a, b] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) { const ii = i + a, jj = j + b; if (ii < 0 || jj < 0 || ii >= nu || jj >= nv || !ok[jj * nu + ii]) continue; const t = (base + jj * nu + ii) * 3; s++; x += E[t]; y += E[t + 1]; z += E[t + 2]; } if (s) { const t = (base + q) * 3, f = p < 3 && c.kind !== 'wall' ? 0.72 : 1; E[t] = (x / s) * f; E[t + 1] = (y / s) * f; E[t + 2] = (z / s) * f; now[q] = 1; } else left++; } ok.set(now); } }
  for (let i = 0; i < G.NR; i++) for (let a = 0; a < 3; a++) mean[i * 3 + a] /= (mc[i] || 1) * 3;
  // sondy: średnia i kierunek
  for (let k = 0; k < NP; k++) { if (!pv[k]) continue; const o = k * 12; for (let m = k * PM, e = m + PM; m < e; m++) { const q = pidx[m]; if (q === NONE) break; const wt = pw[m], s = q < 0 ? bin : L, b = (q < 0 ? -q - 1 : q) * 3; for (let a = 0; a < 3; a++) { const v = s[b + a] * wt; V[o + a * 4] += v; V[o + a * 4 + 1] += v * pd[m * 3]; V[o + a * 4 + 2] += v * pd[m * 3 + 1]; V[o + a * 4 + 3] += v * pd[m * 3 + 2]; } } for (let a = 0; a < 12; a++) V[o + a] += lampP[0][o + a] * lampN + lampP[1][o + a] * lampA; }
  for (const g of G.grids) { const id = (i, j, k) => g.base + (k * g.ny + j) * g.nx + i, ok = new Uint8Array(g.nx * g.ny * g.nz); for (let q = 0; q < ok.length; q++) ok[q] = pv[g.base + q]; for (let p = 0; p < 6; p++) { const now = ok.slice(); let left = 0; for (let k = 0; k < g.nz; k++) for (let j = 0; j < g.ny; j++) for (let i = 0; i < g.nx; i++) { const q = id(i, j, k); if (ok[q - g.base]) continue; left++; let s = 0; const t = new Float32Array(12); for (const [a, b, c] of [[-1, 0, 0], [1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, -1], [0, 0, 1]]) { const ii = i + a, jj = j + b, kk = k + c; if (ii < 0 || jj < 0 || kk < 0 || ii >= g.nx || jj >= g.ny || kk >= g.nz) continue; const n = id(ii, jj, kk); if (!ok[n - g.base]) continue; s++; for (let y = 0; y < 12; y++) t[y] += V[n * 12 + y]; } if (s) { for (let y = 0; y < 12; y++) V[q * 12 + y] = (t[y] / s) * 0.8; now[q - g.base] = 1; } } if (!left) break; ok.set(now); } }
  return { E, V, mean };
}

/* ---------- składniki: niebo przy horyzoncie, niebo w zenicie, ziemia i drzewa, lampy, słońce o danej godzinie ---------- */
const GROUND = c => [[B_GROUND, [0.19, 0.19, 0.15][c]], [B_TREES, [0.13, 0.145, 0.105][c]], [B_BALC, [0.3, 0.25, 0.2][c] * 0.7], [B_UNDER, 0.17]];
const skyY = e => 0.09 + ((e + 0.5) / 6) * 0.91;
function binsOf({ hor = 0, zen = 0, gnd = 0, sun = null }) {   // promieniowanie z każdego kierunku dla jednostkowych źródeł
  const bin = new Float32Array(BINS * 3); for (let e = 0; e < 6; e++) for (let q = 0; q < 16; q++) { const y = skyY(e), t = ss(0, 0.65, y), a = ((q + 0.5) / 16) * TAU - PI, glow = sun ? Math.max(0, Math.sin(a) * sun[0] + Math.cos(a) * sun[2]) ** 3 * (1 - y) * 0.7 * 0.12 * G.boost : 0; for (let c = 0; c < 3; c++) bin[(e * 16 + q) * 3 + c] = hor * (1 - t) + zen * t + glow; }
  if (gnd) for (let c = 0; c < 3; c++) for (const [b, v] of GROUND(c)) bin[b * 3 + c] = (v * gnd) / PI; return bin;
}
let keys = [], jobs = [], pre = null, running = false;
function prepare(d) {   // liczone w tle, po kawałku; w przerwach odpowiadamy na zmiany godziny
  pre = { ready: false }; keys = d.keys.map(k => ({ ...k, r: null })); const near = [...keys].sort((a, b) => Math.abs(a.h - d.h) - Math.abs(b.h - d.h)), none = new Float32Array(BINS * 3);
  jobs = [() => { pre.hor = solve({ bin: binsOf({ hor: 1 }) }); }, () => { pre.zen = solve({ bin: binsOf({ zen: 1 }) }); }, () => { pre.gnd = solve({ bin: binsOf({ gnd: 1 }) }); }, () => { pre.lampN = solve({ bin: none, lampN: 1 }); }, () => { pre.lampA = solve({ bin: none, lampA: 1 }); pre.ready = true; }, ...near.map(k => () => { k.r = solve({ bin: binsOf({ sun: k.v }), sun: k.v }); })];
  if (!running) { running = true; setTimeout(step, 0); }
}
function step() { const j = jobs.shift(); if (!j) { running = false; postMessage({ t: 'prepared' }); return; } j(); setTimeout(step, 0); }

function relight(d) {
  const { sun, sunI, sunC, hor, zen, sky, boost, lamp, lampA } = d, gE = [0, 1, 2].map(c => (sunI * sunC[c] * Math.max(0, sun[1]) + sky * 0.9 * (hor[c] * 0.5 + zen[c] * 0.5)) * boost), sk = [0, 1, 2].map(c => (sky / PI) * boost), sI = [0, 1, 2].map(c => sunI * sunC[c]); G.boost = boost;
  const T = [], on = sunI > 0.02 && sun[1] > 0.01; let fast = !!pre?.ready;
  if (fast) { T.push([pre.hor, hor.map((v, c) => v * sk[c])], [pre.zen, zen.map((v, c) => v * sk[c])], [pre.gnd, gE], [pre.lampN, [lamp, lamp, lamp]], [pre.lampA, [lampA, lampA, lampA]]); if (on) { let b = keys.findIndex(k => k.h > d.h); if (b < 0) b = keys.length - 1; const p = keys[Math.max(0, b - 1)], q = keys[b], w = q.h > p.h ? Math.min(1, Math.max(0, (d.h - p.h) / (q.h - p.h))) : 0; if (p.r && q.r) { T.push([p.r, sI.map(v => v * (1 - w))], [q.r, sI.map(v => v * w)]); } else fast = false; } }
  if (!fast) {   // zanim składniki będą gotowe: pełne liczenie dla tej jednej godziny
    const bin = new Float32Array(BINS * 3), h1 = binsOf({ hor: 1 }), z1 = binsOf({ zen: 1 }), g1 = binsOf({ gnd: 1 }), s1 = on ? binsOf({ sun }) : null; for (let b = 0; b < BINS; b++) for (let c = 0; c < 3; c++) { const o = b * 3 + c; bin[o] = h1[o] * hor[c] * sk[c] + z1[o] * zen[c] * sk[c] + g1[o] * gE[c]; }
    T.length = 0; T.push([solve({ bin, lampN: lamp, lampA }), [1, 1, 1]]); if (on) T.push([solve({ bin: s1, sun }), sI]);
  }
  return { ...mixAll(T), fast };
}
function mixAll(T) {   // suma składników od razu do tekstur
  const { atlas, src, vsrc, dims, NR } = G, { w, h } = atlas, lm = new Uint16Array(w * h * 4), tex = [0, 1, 2].map(() => new Uint16Array(dims[0] * dims[1] * dims[2] * 4)), mean = new Float32Array(NR), t = T.filter(q => q[1][0] + q[1][1] + q[1][2] > 1e-6), n = t.length;
  for (let p = 0; p < src.length; p++) { const k = src[p]; if (k < 0) continue; const o = p * 4, b = k * 3; for (let c = 0; c < 3; c++) { let v = 0; for (let i = 0; i < n; i++) v += t[i][0].E[b + c] * t[i][1][c]; lm[o + c] = half(v); } lm[o + 3] = 15360; }
  for (let p = 0; p < vsrc.length; p++) { const k = vsrc[p]; if (k < 0) continue; const o = p * 4, b = k * 12; for (let c = 0; c < 3; c++) for (let y = 0; y < 4; y++) { let v = 0; for (let i = 0; i < n; i++) v += t[i][0].V[b + c * 4 + y] * t[i][1][c]; tex[c][o + y] = half(v); } }
  for (let i = 0; i < NR; i++) for (let c = 0; c < 3; c++) for (const q of t) mean[i] += q[0].mean[i * 3 + c] * q[1][c]; return { lm, tex, mean };
}
onmessage = ({ data }) => {
  const t = performance.now();
  if (data.t === 'build') {
    build(data); G.boost = data.boost; const { w, h } = G.atlas, [dx, dy, dz] = G.dims; G.src = new Int32Array(w * h).fill(-1); G.vsrc = new Int32Array(dx * dy * dz).fill(-1);
    for (const c of G.charts) if (c.kind !== 'box') for (let j = -1; j <= c.nv; j++) for (let i = -1; i <= c.nu; i++) G.src[(c.ay + j) * w + c.ax0 + i] = c.base + Math.min(c.nv - 1, Math.max(0, j)) * c.nu + Math.min(c.nu - 1, Math.max(0, i));
    for (const g of G.grids) for (let k = 0; k < g.nz; k++) for (let j = 0; j < g.ny; j++) for (let i = 0; i < g.nx; i++) G.vsrc[((g.zo + k) * dy + j) * dx + i] = g.base + (k * g.ny + j) * g.nx + i;
    postMessage({ t: 'built', ms: performance.now() - t, texels: G.N, probes: G.NP });
  } else if (data.t === 'prep') prepare(data);
  else { const o = relight(data); postMessage({ t: 'light', id: data.id, ms: performance.now() - t, ...o }, [o.lm.buffer, ...o.tex.map(x => x.buffer)]); }
};
