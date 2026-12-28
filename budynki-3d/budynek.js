// Scena: makieta budynku z wyborem mieszkania. Three.js bez bundlera, wszystkie modele i tekstury liczone w kodzie.
// Światło: gdy obraz stoi, zbieramy kilkadziesiąt próbek słońca i nieba (miękkie cienie + ambient occlusion),
// potem poświata (bloom) i ACES. Gdy nic się nie zmienia, karta graficzna odpoczywa.
import * as THREE from '../assets/vendor/three.module.min.js';
import { H, SLAB, BASE, FLOORS, APTS, CORE, CORRIDOR, wallsOf, openingOf, sunAt, styleOf } from './dane.js?v=10';
import { boxesOf } from './uklad.js?v=10';

const PI = Math.PI, TAU = PI * 2;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const rng = s => () => ((s = Math.imul(s ^ (s >>> 15), 0x2c1b3c6d), s = Math.imul(s ^ (s >>> 12), 0x297a2d39), s ^= s >>> 15) >>> 0) / 4294967296;

/* ---------- szum proceduralny i tekstury (kolor + normal mapa + chropowatość) ---------- */
const hash = (x, y, s) => { let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1274126177); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
function noise(x, y, p, s) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = k => ((k % p) + p) % p;
  const a = hash(w(xi), w(yi), s), b = hash(w(xi + 1), w(yi), s), c = hash(w(xi), w(yi + 1), s), d = hash(w(xi + 1), w(yi + 1), s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const fbm = (u, v, f, o, s) => { let a = 0.5, r = 0, t = 0; for (let i = 0; i < o; i++) { r += a * noise(u * f, v * f, f, s + i); t += a; a *= 0.5; f *= 2; } return r / t; };
function makeTex(n, bump, fn) {
  const col = new Uint8ClampedArray(n * n * 4), hh = new Float32Array(n * n), ro = new Uint8ClampedArray(n * n * 4), nr = new Uint8ClampedArray(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = y * n + x, [c, h, r] = fn(x / n, y / n), t = Array.isArray(c) ? c : [c, c, c];
    col.set([t[0] * 255, t[1] * 255, t[2] * 255, 255], i * 4); hh[i] = h; ro.set([255, r * 255, 0, 255], i * 4);
  }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const g = (a, b) => hh[((b + n) % n) * n + ((a + n) % n)], dx = (g(x - 1, y) - g(x + 1, y)) * bump, dy = (g(x, y - 1) - g(x, y + 1)) * bump, l = 1 / Math.hypot(dx, dy, 1);
    nr.set([(dx * l * 0.5 + 0.5) * 255, (dy * l * 0.5 + 0.5) * 255, (l * 0.5 + 0.5) * 255, 255], (y * n + x) * 4);
  }
  const T = (d, srgb) => { const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
  return { map: T(col, true), normalMap: T(nr), roughnessMap: T(ro) };
}
const TEX = {
  plaster: () => makeTex(256, 2.2, (u, v) => { const a = fbm(u, v, 32, 3, 1), b = fbm(u, v, 4, 3, 7); return [0.93 + a * 0.05 + b * 0.04, a, 0.82 + a * 0.15]; }),
  brick: () => makeTex(512, 5, (u, v) => {
    const rows = 14, y = v * rows, r = Math.floor(y), x = u * 4 + (r % 2) * 0.5, c = ((Math.floor(x) % 4) + 4) % 4, fx = x - Math.floor(x), fy = y - r;
    const e = Math.min(fx * 4.2, (1 - fx) * 4.2, fy, 1 - fy), k = sstep(0.07, 0.17, e), t = hash(c, r, 5), n = fbm(u, v, 48, 2, 3);
    const b = 0.72 + t * 0.34 + (n - 0.5) * 0.24; return [k > 0.5 ? [b, b * (0.93 + hash(c, r, 9) * 0.05), b * 0.9] : [0.8, 0.79, 0.77], k * 0.8 + n * 0.25, 0.75 + n * 0.2];
  }),
  slats: () => makeTex(512, 4, (u, v) => {
    const x = u * 12, i = Math.floor(x), fx = x - i, k = sstep(0, 0.07, fx) * sstep(1, 0.93, fx), g = noise(u * 160, v * 6 + hash(i, 1, 3) * 6, 960, 4), g2 = noise(u * 48, v * 3, 48, 8), t = hash(i, 2, 6);
    const b = (0.7 + t * 0.26 + (g - 0.5) * 0.22 + (g2 - 0.5) * 0.16) * (0.25 + 0.75 * k); return [[b, b * 0.98, b * 0.95], k + g * 0.12, 0.55 + g * 0.3];
  }),
  planks: () => makeTex(512, 1.6, (u, v) => {
    const y = v * 12, r = Math.floor(y), x = u * 2 + hash(r, 0, 2), c = Math.floor(x) % 2, fy = y - r, fx = x - Math.floor(x), e = Math.min(fx * 12, (1 - fx) * 12, fy, 1 - fy), k = sstep(0, 0.035, e);
    const t = hash(c, r, 4), g = noise(u * 8 + t * 9, v * 190, 1520, 6), b = (0.78 + t * 0.2 + (g - 0.5) * 0.16) * (0.55 + 0.45 * k); return [[b, b * 0.97, b * 0.92], k * 0.6 + g * 0.1, 0.42 + g * 0.25];
  }),
  tile: () => makeTex(256, 2, (u, v) => { const fx = (u * 4) % 1, fy = (v * 4) % 1, k = sstep(0, 0.025, Math.min(fx, 1 - fx, fy, 1 - fy)), t = hash(Math.floor(u * 4), Math.floor(v * 4), 3), n = fbm(u, v, 8, 4, 2); return [(0.86 + t * 0.07 + n * 0.08) * (0.8 + 0.2 * k), k, 0.3 + n * 0.2 + (1 - k) * 0.4]; }),
  concrete: () => makeTex(256, 1.4, (u, v) => { const a = fbm(u, v, 5, 5, 11), b = noise(u * 90, v * 90, 90, 3); return [0.8 + a * 0.22 + b * 0.04, a * 0.7 + b * 0.3, 0.72 + a * 0.25]; }),
  pavers: () => makeTex(512, 4, (u, v) => { const y = v * 10, r = Math.floor(y), x = u * 5 + (r % 2) * 0.5, c = Math.floor(x) % 5, fx = x - Math.floor(x), fy = y - r, k = sstep(0.02, 0.1, Math.min(fx * 2, (1 - fx) * 2, fy, 1 - fy)), t = hash(c, r, 7), n = fbm(u, v, 40, 2, 3); return [(0.78 + t * 0.2 + (n - 0.5) * 0.12) * (0.62 + 0.38 * k), k + n * 0.2, 0.75 + n * 0.2]; }),
  asphalt: () => makeTex(256, 3, (u, v) => { const n = noise(u * 128, v * 128, 128, 2), a = fbm(u, v, 4, 4, 5); return [0.62 + n * 0.28 + a * 0.18, n, 0.82 + n * 0.12]; }),
  grass: () => makeTex(512, 6, (u, v) => { const a = noise(u * 210, v * 70, 210, 2), b = noise(u * 80, v * 240, 240, 5), c = fbm(u, v, 6, 4, 8), k = Math.max(a, b); return [[0.56 + k * 0.38 + c * 0.16, 0.6 + k * 0.36 + c * 0.1, 0.5 + k * 0.26], k, 0.9]; }),
  gravel: () => makeTex(256, 5, (u, v) => { const x = u * 34, y = v * 34; let d = 9, t = 0; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { const cx = Math.floor(x) + i, cy = Math.floor(y) + j, w = k => ((k % 34) + 34) % 34, px = cx + hash(w(cx), w(cy), 1), py = cy + hash(w(cx), w(cy), 2), q = Math.hypot(px - x, py - y); if (q < d) { d = q; t = hash(w(cx), w(cy), 3); } } const k = sstep(0.75, 0.2, d); return [(0.66 + t * 0.3) * (0.45 + 0.55 * k), k, 0.85]; }),
  seam: () => makeTex(256, 5, (u, v) => { const fx = (u * 4) % 1, k = sstep(0.06, 0, Math.min(fx, 1 - fx)), n = fbm(u, v, 6, 3, 3); return [0.86 + n * 0.12 + k * 0.1, k, 0.42 + n * 0.16]; }),
  oak: () => makeTex(512, 1.2, (u, v) => { const g = noise(u * 5 + fbm(u, v, 3, 2, 4) * 0.8, v * 90, 720, 6), w = noise(u * 3, v * 22, 66, 9), b = 0.74 + g * 0.16 + w * 0.14; return [[b, b * 0.95, b * 0.87], g * 0.6, 0.55 + g * 0.2]; }),
};

/* ---------- łączenie brył: jedna siatka na materiał, kolory w wierzchołkach, UV w metrach ---------- */
const BOX = new THREE.BoxGeometry(1, 1, 1), M4 = new THREE.Matrix4(), M5 = new THREE.Matrix4(), EUL = new THREE.Euler(), QUA = new THREE.Quaternion(), V1 = new THREE.Vector3(), V2 = new THREE.Vector3(), V3 = new THREE.Vector3(), COL = new THREE.Color();
class Batch {
  constructor() { this.m = new Map(); this.base = null; this.top = Infinity; }
  geo(mat, g, color = 0xffffff, M = null) {
    let b = this.m.get(mat); if (!b) this.m.set(mat, b = { p: [], n: [], c: [], i: [], v: 0 });
    const p = g.attributes.position, n = g.attributes.normal, N3 = M ? new THREE.Matrix3().getNormalMatrix(M) : null; COL.set(color);
    for (let i = 0; i < p.count; i++) {
      V1.fromBufferAttribute(p, i); V2.fromBufferAttribute(n, i); if (M) { V1.applyMatrix4(M); V2.applyMatrix3(N3).normalize(); }
      b.p.push(V1.x, V1.y, V1.z); b.n.push(V2.x, V2.y, V2.z); b.c.push(COL.r, COL.g, COL.b);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) b.i.push(g.index.getX(i) + b.v); else for (let i = 0; i < p.count; i++) b.i.push(i + b.v);
    b.v += p.count; return this;
  }
  at(x, y, z, ry = 0, rx = 0, rz = 0, sx = 1, sy = 1, sz = 1) { M4.compose(V3.set(x, y, z), QUA.setFromEuler(EUL.set(rx, ry, rz, 'YXZ')), V2.set(sx, sy, sz)); return this.base ? M5.multiplyMatrices(this.base, M4) : M4; }
  // środek w poziomie, y = dół; ucinane na wysokości top (przekrój piętra)
  box(mat, x, y, z, w, h, d, color, ry = 0, rx = 0, rz = 0) { if (y >= this.top - 0.01) return this; if (h > this.top - y) h = this.top - y - (this.cut = ((this.cut || 0) + 0.618034) % 1) * 0.013 - (this.base && mat.map ? 0.02 : 0);   // ucięte bryły nie kończą się równo, bo by migotały
    return this.geo(mat, BOX, color, this.at(x, y + h / 2, z, ry, rx, rz, w, h, d)); }
  cyl(mat, x, y, z, r0, r1, h, color, seg = 14, rx = 0, rz = 0) { if (y >= this.top - 0.01) return this; if (h > this.top - y) h = this.top - y - (this.cut = ((this.cut || 0) + 0.618034) % 1) * 0.013 - (this.base && mat.map ? 0.02 : 0);   // ucięte bryły nie kończą się równo, bo by migotały
    return this.geo(mat, new THREE.CylinderGeometry(r1, r0, h, seg), color, this.at(x, y + h / 2, z, 0, rx, rz)); }
  ball(mat, x, y, z, r, color, sy = 1, d = 1) { if (y > this.top) return this; return this.geo(mat, new THREE.IcosahedronGeometry(r, d + 1), color, this.at(x, y, z, 0, 0, 0, 1, sy, 1)); }
  item(x, y, z, ry, fn) { const o = this.base; this.base = new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z); fn(this); this.base = o; return this; }
  build(group, opt = {}) {
    for (const [mat, b] of this.m) {
      const g = new THREE.BufferGeometry(), t = 1 / (mat.userData.tile || 1), uv = new Float32Array(b.v * 2);
      for (let i = 0; i < b.v; i++) { const x = b.p[i * 3], y = b.p[i * 3 + 1], z = b.p[i * 3 + 2], ax = Math.abs(b.n[i * 3]), ay = Math.abs(b.n[i * 3 + 1]), az = Math.abs(b.n[i * 3 + 2]); const [u, v] = ay >= ax && ay >= az ? [x, z] : ax >= az ? [z, y] : [x, y]; uv[i * 2] = u * t; uv[i * 2 + 1] = v * t; }
      g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(b.c, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(b.i);
      const m = new THREE.Mesh(g, mat); m.castShadow = !mat.transparent && opt.cast !== false; m.receiveShadow = !mat.transparent; if (mat.userData.order) m.renderOrder = mat.userData.order; group.add(m);
    }
    this.m.clear(); return group;
  }
}

/* ---------- meble (lokalnie: tył w −z, przód w +z) ---------- */
const FAB = [0x5f7a8a, 0x8a6a55, 0x6f7f62, 0xb08a4f, 0x7a6a7e, 0x8d8f92, 0xa35d47], BED = [0x7e93a3, 0xb9a48a, 0x8fa089, 0xc4a3a0, 0x9aa0b4, 0xd0c3ae];
function furniture(b, S, W, o, y, r) {   // S = miękkie/lakier, W = drewno
  const sty = b.sty, as = (_, c) => c, pick = a => a[Math.floor(r() * a.length)], wood = pick([0xc79a66, 0xa87748, 0xdcbf95, 0x7d5a3c]), white = 0xf3f1ec, dark = 0x33322f, [p0, p1, p2] = o.a;
  b.item(o.x, y, o.z, o.ry, () => {
    switch (o.k) {
      case 'rug': b.box(S, 0, 0.012, 0, p0, 0.02, p1, pick([0xd8cbb6, 0x9fb0b5, 0xc9b7a3, 0xb0a58f, 0xa7b09c])); b.box(S, 0, 0.013, 0, p0 - 0.24, 0.024, p1 - 0.24, pick([0xe6dccb, 0xb9c6c9, 0xdccdb9])); break;
      case 'bed': { const w = p0 || 1.6, l = 2.05, c = as(pick(BED), sty.duvet); b.box(W, 0, 0.08, 0, w + 0.1, 0.24, l, wood).box(W, 0, 0.08, -l / 2 - 0.02, w + 0.14, 0.95, 0.07, wood).box(S, 0, 0.32, 0, w, 0.2, l - 0.06, white).box(S, 0, 0.5, 0.3, w + 0.06, 0.09, l * 0.66, c).box(S, 0, 0.56, -0.32, w + 0.04, 0.05, 0.3, white);
        for (const s of w > 1.2 ? [-1, 1] : [0]) { b.box(S, s * w * 0.24, 0.52, -0.76, w > 1.2 ? 0.62 : 0.6, 0.13, 0.38, white, 0, -0.25); if (w > 1.2) { b.box(W, s * (w / 2 + 0.3), 0.05, -0.82, 0.42, 0.42, 0.38, wood); b.cyl(S, s * (w / 2 + 0.3), 0.47, -0.82, 0.03, 0.03, 0.18, dark, 8).cyl(b.lamp, s * (w / 2 + 0.3), 0.62, -0.82, 0.12, 0.08, 0.17, 0xfff0d2, 14); } }
        b.box(S, w * 0.1, 0.59, 0.86, w * 0.9, 0.03, 0.34, as(pick(FAB), sty.acc[0])); break; }
      case 'sofa': { const w = p0, c = as(pick(FAB), sty.sofa); b.box(S, 0, 0.1, 0, w, 0.3, 0.88, c).box(S, 0, 0.36, -0.33, w, 0.46, 0.22, c).box(S, -w / 2 + 0.1, 0.36, 0, 0.2, 0.22, 0.88, c).box(S, w / 2 - 0.1, 0.36, 0, 0.2, 0.22, 0.88, c); const n = w > 1.95 ? 3 : 2, q = (w - 0.44) / n; for (let i = 0; i < n; i++) b.box(S, -w / 2 + 0.22 + q * (i + 0.5), 0.39, 0.08, q - 0.03, 0.12, 0.66, c); b.box(S, -w / 2 + 0.42, 0.5, -0.1, 0.4, 0.38, 0.12, as(pick([0xe3d6bd, 0xc98c5a, 0xf0ece2]), sty.acc[1]), 0.25, -0.35).box(S, w / 2 - 0.45, 0.5, -0.1, 0.38, 0.36, 0.12, as(pick([0xd8b25f, 0x94a7ad, 0xf0ece2]), sty.acc[0]), -0.2, -0.35); break; }
      case 'armchair': { const c = pick(FAB); b.box(S, 0, 0.14, 0, 0.74, 0.28, 0.72, c).box(S, 0, 0.36, -0.28, 0.74, 0.46, 0.17, c).box(S, -0.31, 0.36, 0, 0.12, 0.2, 0.72, c).box(S, 0.31, 0.36, 0, 0.12, 0.2, 0.72, c); break; }
      case 'coffee': b.box(W, 0, 0.36, 0, 0.62, 0.04, 0.9, wood).box(W, 0, 0.14, 0, 0.54, 0.03, 0.8, wood); for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.box(S, x * 0.27, 0, z * 0.41, 0.03, 0.36, 0.03, dark); b.box(S, 0.08, 0.4, 0.15, 0.2, 0.03, 0.28, pick([0xc65b3f, 0x3f6f86, 0xe5c15c]), 0.3).cyl(S, -0.12, 0.4, -0.2, 0.05, 0.06, 0.08, white, 10); break;
      case 'tv': b.box(W, 0, 0.12, 0, p0, 0.34, 0.36, wood).box(S, 0, 0.6, -0.1, p0 * 0.86, p0 * 0.5, 0.04, 0x16181b).box(S, 0, 0.46, -0.1, 0.24, 0.16, 0.12, dark); break;
      case 'table': { b.box(W, 0, 0.71, 0, p0, 0.045, p1, wood); for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.box(W, x * (p0 / 2 - 0.07), 0, z * (p1 / 2 - 0.07), 0.05, 0.71, 0.05, wood); b.cyl(S, 0, 0.755, 0, 0.1, 0.17, 0.08, pick([0xd9e0dc, 0xc9744f, 0x7c97a3]), 14).ball(S, 0.03, 0.84, 0.01, 0.055, 0xd9912f).ball(S, -0.05, 0.83, 0.03, 0.05, 0xb5402c);
        const seat = (x, z, ry) => b.item(...toWorld(b, x, z), ry, () => { b.box(W, 0, 0.42, 0, 0.42, 0.04, 0.42, p2 > 4 ? 0x4a4642 : wood).box(W, 0, 0.46, -0.19, 0.4, 0.4, 0.03, p2 > 4 ? 0x4a4642 : wood); for (const [a, c] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.box(S, a * 0.17, 0, c * 0.17, 0.03, 0.42, 0.03, dark); });
        const n = p2 / 2, side = p1 >= p0; for (let i = 0; i < n; i++) { const t = n === 1 ? 0 : (i / (n - 1) - 0.5) * ((side ? p1 : p0) - 0.5); if (side) { seat(-p0 / 2 - 0.18, t, PI / 2 + b.ry); seat(p0 / 2 + 0.18, t, -PI / 2 + b.ry); } else { seat(t, -p1 / 2 - 0.18, b.ry); seat(t, p1 / 2 + 0.18, PI + b.ry); } } break; }
      case 'kitchen': { const l = p0, front = as(pick([0xe9e6df, 0x5d6b63, 0x46525c, 0xd8cfc0]), sty.front); b.box(S, -0.31, 0.08, 0, l - 0.62, 0.8, 0.6, front).box(W, -0.31, 0.88, 0.01, l - 0.62, 0.04, 0.63, wood).box(S, l / 2 - 0.31, 0.02, 0, 0.6, 2.05, 0.62, front).box(S, -0.31, 1.45, -0.13, l - 0.62, 0.62, 0.34, 0xf2efe9); const n = Math.max(2, Math.round((l - 0.62) / 0.6)), q = (l - 0.62) / n; for (let i = 1; i < n; i++) b.box(S, -l / 2 + q * i, 0.1, 0.302, 0.012, 0.76, 0.006, dark); b.box(S, -l / 2 + 0.45, 0.905, 0.04, 0.48, 0.02, 0.4, 0xaab0b3).cyl(S, -l / 2 + 0.45, 0.92, -0.2, 0.015, 0.015, 0.26, 0x8b9194, 8).box(S, l / 2 - 1.05, 0.915, 0.02, 0.54, 0.012, 0.48, 0x17181a); b.box(S, l / 2 - 0.62, 0.95, 0.33, 0.02, 0.7, 0.02, 0xaab0b3); b.cyl(S, -0.1, 0.92, -0.12, 0.07, 0.06, 0.16, pick([0xc9744f, 0x7c97a3, 0xe5c15c]), 10); break; }
      case 'wardrobe': { const c = pick([0xeceae4, 0xdcd4c5, 0xb98d5f]); b.box(S, 0, 0.02, 0, p0, 2.2, 0.58, c); for (let i = 1; i < Math.round(p0 / 0.5); i++) b.box(S, -p0 / 2 + (p0 / Math.round(p0 / 0.5)) * i, 0.06, 0.292, 0.012, 2.1, 0.008, dark); break; }
      case 'shelf': { b.box(W, 0, 0, -0.02, p0, 1.9, 0.28, wood); for (let j = 0; j < 5; j++) { b.box(S, 0, 0.12 + j * 0.36, 0.125, p0 - 0.08, j === 4 && b.top < 1e3 ? 0.06 : 0.3, 0.02, 0x3b332b); let x = -p0 / 2 + 0.08; while (x < p0 / 2 - 0.14) { const w = 0.03 + r() * 0.04; b.box(S, x + w / 2, 0.12 + j * 0.36, 0.1, w, 0.2 + r() * 0.08, 0.12, pick([0xb5533c, 0x35566b, 0xe0c063, 0x5f7a5a, 0xe9e2d2, 0x8a6a86])); x += w + 0.004 + (r() > 0.85 ? 0.12 : 0); } } break; }
      case 'desk': b.box(W, 0, 0.7, 0, 1.2, 0.04, 0.6, wood); for (const s of [-1, 1]) b.box(S, s * 0.56, 0, 0, 0.04, 0.7, 0.54, white); b.box(S, 0, 0.86, -0.16, 0.6, 0.34, 0.03, 0x1b1d20).box(S, 0, 0.74, -0.16, 0.06, 0.14, 0.05, dark).box(S, 0, 0.74, 0.1, 0.4, 0.015, 0.13, 0xd9d9d6).box(S, 0.42, 0.74, 0.02, 0.18, 0.05, 0.24, pick([0xb5533c, 0x35566b])); b.cyl(S, 0, 0.08, 0.55, 0.24, 0.24, 0.04, dark, 10).cyl(S, 0, 0.1, 0.55, 0.03, 0.03, 0.34, dark, 8).box(S, 0, 0.44, 0.55, 0.46, 0.08, 0.44, pick(FAB)).box(S, 0, 0.55, 0.76, 0.42, 0.5, 0.06, pick(FAB)); break;
      case 'bath': b.box(S, 0, 0, 0, p0, 0.5, 0.74, white).box(S, 0, 0.505, 0, p0 - 0.14, 0.01, 0.6, 0xbfd6db).cyl(S, p0 / 2 - 0.14, 0.5, 0, 0.02, 0.02, 0.2, 0xa8aeb0, 8); break;
      case 'shower': b.box(S, 0, 0, 0, 0.88, 0.05, 0.88, 0xe4e6e5).box(b.glass || S, 0.44, 0.05, 0, 0.012, 1.95, 0.88, 0xcfe0e2).cyl(S, -0.34, 0.05, -0.34, 0.015, 0.015, 2, 0xa8aeb0, 8).cyl(S, 0, 0.055, 0, 0.05, 0.05, 0.005, dark, 10); break;
      case 'wc': b.box(S, 0, 0.16, -0.05, 0.36, 0.26, 0.36, white).cyl(S, 0, 0.16, 0.14, 0.13, 0.18, 0.26, white, 16).cyl(S, 0, 0.42, 0.13, 0.19, 0.19, 0.03, white, 16).box(S, 0, 0.42, -0.2, 0.38, 0.62, 0.14, white); break;
      case 'basin': b.box(W, 0, 0.3, 0, 0.8, 0.5, 0.44, wood).box(S, 0, 0.8, 0, 0.84, 0.06, 0.46, white).box(S, 0, 0.862, 0.02, 0.5, 0.005, 0.28, 0xcfd9da).cyl(S, 0, 0.86, -0.17, 0.015, 0.015, 0.16, 0xa8aeb0, 8).box(S, 0, 1.15, -0.22, 0.7, 0.8, 0.02, 0xbccbd0); break;
      case 'washer': b.box(S, 0, 0.01, 0, 0.6, 0.85, 0.56, white).geo(S, new THREE.CylinderGeometry(0.18, 0.18, 0.02, 20), 0x55606a, b.at(0, 0.45, 0.285, 0, PI / 2)); break;
      case 'shoes': b.box(W, 0, 0.04, 0, 0.9, 0.8, 0.28, wood).box(S, 0.1, 0.84, 0, 0.3, 0.05, 0.2, 0xc9744f); break;
      case 'plant': { const R0 = (p0 || 0.42) / 0.5; b.cyl(S, 0, 0, 0, 0.15 * R0, 0.2 * R0, 0.34, pick([0xe7e2d8, 0xb8694a, 0x4a4f52]), 16); for (let i = 0; i < 9; i++) { const a = r() * TAU, k = (0.12 + r() * 0.2) * R0; b.ball(S, Math.cos(a) * k, 0.55 + r() * 0.65, Math.sin(a) * k, (0.12 + r() * 0.08) * R0, pick([0x4f7a45, 0x3d6a3c, 0x6b9150]), 0.7, 0); } break; }
    }
  });
}
const toWorld = (b, x, z) => { V1.set(x, 0, z).applyMatrix4(b.base); return [V1.x, V1.y, V1.z]; };

/* ======================================================================= */
const breath = () => new Promise(r => setTimeout(r, 0));
export async function createDemo({ canvas, mobile = false, low = false, onHover, onPick, onLabels, onEnv, onFirst, onLost }) {
  const q = new URLSearchParams(location.search).get('quality');
  const lite = low || q === 'low' || (q !== 'high' && mobile), safari = /^((?!chrome|android|crios|fxios).)*safari/i.test(navigator.userAgent);
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false, powerPreference: 'high-performance' });
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); active = false; cancelAnimationFrame(raf); awake = false; onLost && onLost(); }, { once: true });
  renderer.setClearColor(0, 0); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false;
  let dpr = Math.min(devicePixelRatio || 1, lite ? 1.5 : 1.75), SAMPLES = lite ? 28 : 72;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(24, 1, 5, 420);
  const R = rng(20261227);

  /* ---------- materiały ---------- */
  const made = {}; for (const k0 in TEX) { made[k0] = TEX[k0](); await breath(); }
  const U = { sun: { value: new THREE.Vector3(0, 1, 0) }, sunC: { value: new THREE.Color() }, night: { value: 0 }, time: { value: 0 }, selR: { value: Array.from({ length: 8 }, () => new THREE.Vector4(1e3, 1e3, 1e3, 1e3)) }, selY: { value: new THREE.Vector2(1e3, 1e3) }, selG: { value: 0 } };
  const std = (tex, tile, o = {}, ns = 1) => { const t = tex ? made[tex] : {}, m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, ...t, ...o }); if (tex) m.normalScale.set(ns, ns); m.userData.tile = tile; return m; };
  const NOISE_GLSL = 'float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);} float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);} float fb(vec2 p){return n2(p)*.5+n2(p*2.1)*.27+n2(p*4.3)*.15+n2(p*9.1)*.08;}\n';
  // duże plamy koloru i zabrudzenia z szumu, żeby tekstura się nie powtarzała
  const vary = (m, amt, sc) => { m.onBeforeCompile = s => {
    s.vertexShader = 'varying vec3 vWp;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvWp=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = 'varying vec3 vWp;\n' + NOISE_GLSL + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>\n{ float v=fb((abs(vWp.xz)+vWp.y*.7+vWp.xz*.3)*${sc.toFixed(3)}); diffuseColor.rgb*=1.+(v-.5)*${amt.toFixed(3)}; }`);
  }; m.customProgramCacheKey = () => 'vary' + amt + '_' + sc; return m; };
  const X = {
    plaster: vary(std('plaster', 1.1, {}, 0.16), 0.1, 0.35), brick: vary(std('brick', 1.05, {}, 0.9), 0.35, 0.5), slats: std('slats', 1.2, {}, 0.9), seam: std('seam', 1.6, { metalness: 0.55 }, 0.8),
    concrete: vary(std('concrete', 3, {}, 0.6), 0.2, 0.3), pavers: vary(std('pavers', 2, {}, 0.8), 0.25, 0.25), asphalt: vary(std('asphalt', 1.6, {}, 0.5), 0.35, 0.18), grass: vary(std('grass', 2.2, {}, 1), 0.75, 0.16), gravel: std('gravel', 1.6, {}, 1), oak: std('oak', 3.2, {}, 0.6),
    soft: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 }), gloss: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.25 }), frame: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.5 }),
    cap: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }),
    lampHead: new THREE.MeshStandardMaterial({ color: 0xfff4e0, emissive: 0xffc982, emissiveIntensity: 0 }), carLight: new THREE.MeshStandardMaterial({ color: 0xf6f3ea, roughness: 0.2 }),
  };
  const PLANKS = made.planks, TILES = made.tile, PL = X.plaster;
  // wnętrza: wieczorem świecą ciepłem własnego koloru (osobno mieszkania zapalone i ciemne)
  const inner = [];
  const interior = lit => { const mk = (t, tile, o) => { const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, ...t, ...o, emissive: 0xffb469, emissiveIntensity: 0 }); m.userData.tile = tile; m.userData.lit = lit; m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= diffuseColor.rgb;'); }; m.customProgramCacheKey = () => 'inner'; inner.push(m); return m; };
    return { paint: mk({ normalMap: PL.normalMap }, 2.4, { normalScale: new THREE.Vector2(0.15, 0.15) }), wood: mk(PLANKS, 2, { normalScale: new THREE.Vector2(0.5, 0.5) }), tile: mk(TILES, 2.4, { normalScale: new THREE.Vector2(0.5, 0.5) }), soft: mk({}, 1, { roughness: 0.75 }), furn: mk({ roughnessMap: X.oak.roughnessMap, map: X.oak.map }, 1.1, {}), lamp: X.lampHead }; };
  const IN = [interior(0), interior(1), interior(2)];   // ciemne, zapalone, klatka schodowa
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x8fa5ad, roughness: 0.03, metalness: 0, ior: 1.9, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide }); glass.userData.order = 3;
  glass.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `
    vec3 gs = reflectedLight.directSpecular + reflectedLight.indirectSpecular; float fr = pow(1. - saturate(abs(dot(normal, normalize(vViewPosition)))), 5.); float ga = clamp(diffuseColor.a + fr * .5 + max(gs.r, max(gs.g, gs.b)) * .8, 0., 1.);
    outgoingLight = (gs + diffuseColor.rgb * .10 * diffuseColor.a) / max(ga, .02); diffuseColor.a = ga;\n#include <opaque_fragment>`); };
  X.glass = glass;

  /* ---------- otoczenie do odbić w szybach i metalu ---------- */
  const pm = new THREE.PMREMGenerator(renderer), envs = [0, 1].map(n => {
    const s = new THREE.Scene(), m = new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { n: { value: n } }, vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: NOISE_GLSL + `varying vec3 d; uniform float n; void main(){ vec3 v=normalize(d); float y=v.y; float c=fb(vec2(atan(v.x,v.z)*2.4,y*5.)+3.); vec3 day=mix(vec3(1.05,1.06,1.08),vec3(.30,.52,.92),smoothstep(0.,.75,y)); day=mix(day,vec3(1.35),smoothstep(.45,.72,c)*smoothstep(.02,.25,y)*.85);
      vec3 ev=mix(vec3(.62,.34,.24),vec3(.035,.06,.13),smoothstep(-.02,.42,y)); vec3 col=mix(day,ev*.55,n); float t=smoothstep(.0,-.03,y-.05*fb(vec2(atan(v.x,v.z)*9.,1.))); col=mix(col,mix(vec3(.23,.28,.17),vec3(.02,.025,.03),n),t); gl_FragColor=vec4(col,1.); }` });
    s.add(new THREE.Mesh(new THREE.SphereGeometry(50, 48, 32), m)); return pm.fromScene(s, 0.01).texture; });
  const shiny = [glass, X.frame, X.gloss, X.seam, X.carLight]; shiny.forEach(m => { m.envMap = envs[0]; });

  /* ---------- światła ---------- */
  const mkSun = size => { const l = new THREE.DirectionalLight(0xffffff, 0); l.castShadow = true; l.shadow.mapSize.set(size, size); Object.assign(l.shadow.camera, { left: -47, right: 47, top: 47, bottom: -47, near: 10, far: 260 }); l.shadow.bias = -0.0006; l.shadow.normalBias = 0.05; l.shadow.radius = 1.5; l.target.position.set(0, 3, 2); scene.add(l, l.target); return l; };
  const sun = mkSun(lite ? 1536 : 3072), sky = mkSun(lite ? 1024 : 2048), hemi = new THREE.HemisphereLight(0xffffff, 0x000000, 1); scene.add(hemi);
  const lamps = [[-24, 3.5, 12.6], [-3.4, 3.5, 21.4], [13.6, 3.5, 16.6], [0, 2.9, -8.4], [0, 3.4, 11], [27.5, 3.5, 16.8], [-17, 3.5, -7.6], [17, 3.5, -7.6]].slice(0, lite ? 5 : 8).map(p => { const l = new THREE.PointLight(0xffcf98, 0, 24, 1.5); l.position.set(...p); scene.add(l); return l; });

  /* ---------- budynek ---------- */
  const inX = fl => (fl === 4 ? 11.5 : 14), WALL = 0.3;
  function buildFloor(fl, top = Infinity, skip = null) {   // top = wysokość przekroju nad podłogą, skip = mieszkanie, którego wnętrze rysuje wnetrze.js
    const g = new THREE.Group(), b = new Batch(), r = rng(100 + fl), y0 = BASE + fl * H, h = H - SLAB, cut = top < h, T = cut ? y0 + top : Infinity; b.top = T; b.glass = glass;
    const rooms = [...APTS.filter(a => a.fl === fl).flatMap(a => a.rooms.map(o => ({ ...o, I: IN[a.lit ? 1 : 0], tone: a.id }))), { ...CORE[0], I: IN[2] }, { ...CORRIDOR(fl), I: IN[2] }];
    const FB = APTS.filter(a => a.fl === fl).flatMap(a => a.L.furn.filter(o => o.k !== 'rug').flatMap(boxesOf)).filter(q => q[4] > 0.2), hitF = (x, z, w, d) => FB.some(q => x + w > q[0] && x - w < q[3] && z + d > q[2] && z - d < q[5]);   // zasłony omijają meble pod oknem
    const Iof = new Map(); APTS.filter(a => a.fl === fl).forEach(a => a.rooms.forEach(o => Iof.set(o.r, IN[a.lit ? 1 : 0])));
    // strop i cokół
    if (fl) b.box(X.plaster, 0, y0 - SLAB, 0, 28.7, SLAB, 12.7, 0xf4f1ea); else b.box(X.concrete, 0, 0, 0, 28.5, BASE, 12.5, 0x8d8983);
    // podłogi
    for (const o of rooms) if (!skip || o.tone !== skip) for (const [a, c, d, e] of o.r) { const wet = /Łaz|Hol|Klatka|Korytarz/.test(o.n), m = wet ? o.I.tile : o.I.wood; b.geo(m, new THREE.PlaneGeometry(d - a, e - c).rotateX(-PI / 2), /Klatka|Korytarz/.test(o.n) ? 0xb9b4ab : wet ? 0xe4e0d8 : 0xd9b88c, b.at((a + d) / 2, y0 + 0.012, (c + e) / 2)); }
    // ściany
    const run = (mat, w, off, th, color, s, e, ya, yb) => { if (w.clip) { const [m, n] = w.clip, k = { ...w, clip: null }; run(mat, k, off, th, color, s, Math.min(e, m), ya, yb); run(mat, k, off, th, color, Math.max(s, n), e, ya, yb); return; } if (e - s < 0.005 || yb - ya < 0.005) return; const m = (s + e) / 2, c = w.c + off; w.ax === 'x' ? b.box(mat, c, y0 + ya, m, th, yb - ya, e - s, color) : b.box(mat, m, y0 + ya, c, e - s, yb - ya, th, color); };
    const hole = (mat, w, off, th, color, s, e, o) => { if (!o) return run(mat, w, off, th, color, s, e, 0, h); const l = o.m - o.w / 2, q = o.m + o.w / 2; run(mat, w, off, th, color, s, l, 0, h); run(mat, w, off, th, color, q, e, 0, h); run(mat, w, off, th, color, l, q, 0, o.y0); run(mat, w, off, th, color, l, q, o.y1, h); };
    const mine = skip ? APTS.find(a => a.id === skip) : null, ownDoor = new Set(mine ? mine.L.doors : []), WL = wallsOf(fl);
    if (mine) for (const w of WL) if (w.type === 'part') {   // ściany działowe wybranego mieszkania pomijamy
      const cuts = [w.s, w.e, ...mine.rects.flatMap(q => (w.ax === 'x' ? [q[1], q[3]] : [q[0], q[2]]))].filter(v => v >= w.s && v <= w.e).sort((a, c) => a - c); let lo = 1e9, hi = -1e9;
      for (let i = 0; i < cuts.length - 1; i++) { const m = (cuts[i] + cuts[i + 1]) / 2; if (cuts[i + 1] - cuts[i] > 0.01 && mine.rects.some(q => (w.ax === 'x' ? w.c > q[0] - 0.01 && w.c < q[2] + 0.01 && m > q[1] && m < q[3] : w.c > q[1] - 0.01 && w.c < q[3] + 0.01 && m > q[0] && m < q[2]))) { lo = Math.min(lo, cuts[i]); hi = Math.max(hi, cuts[i + 1]); } }
      if (hi > lo) w.clip = [lo <= w.s + 0.01 ? -1e9 : lo, hi >= w.e - 0.01 ? 1e9 : hi];
    }
    for (const w of WL) { const own = mine && w.type === 'ext' && w.room.apt === skip;
      if (w.type === 'ext') {
        const o = openingOf(w, fl), X0 = inX(fl), s = w.s + (w.ax === 'z' && Math.abs(w.s) === X0 ? -WALL : 0), e = w.e + (w.ax === 'z' && Math.abs(w.e) === X0 ? WALL : 0), sg = w.out;
        const [mat, col] = fl === 4 ? [X.seam, 0x4b4f52] : o && (o.slide || o.stair) ? [X.slats, 0xc08a56] : fl === 0 ? [X.brick, 0x8f7a6a] : [X.plaster, 0xfbf9f4];
        hole(mat, w, sg * WALL / 2, WALL, col, s, e, o); if (!own) hole((Iof.get(w.room.r) || IN[2]).paint, w, -sg * 0.02, 0.04, 0xf1eee7, w.s, w.e, o);
        if (o && !own) windowAt(w, o);
        if (o && o.slide && fl && fl < 4) balcony(w, o);
      } else {
        const th = w.type === 'party' ? 0.22 : 0.1, side = Iof.get(w.room.r) || IN[2]; let c = w.s - th / 2;
        for (const d of w.doors) { run(side.paint, w, 0, th, 0xf4f1ea, c, d.m - d.w / 2, 0, h); run(side.paint, w, 0, th, 0xf4f1ea, d.m - d.w / 2, d.m + d.w / 2, 2.08, h); c = d.m + d.w / 2; if (d.w < 0.95 && !ownDoor.has(d)) door(w, d, side); }
        run(side.paint, w, 0, th, 0xf4f1ea, c, w.e + th / 2, 0, h);
        if (cut) { let k = w.s - th / 2; b.top = Infinity; for (const d of [...w.doors, null]) { const e = d ? d.m - d.w / 2 : w.e + th / 2; run(X.cap, w, 0, th + 0.027, 0x2b2825, k - 0.004, e + 0.004, top - 0.02, top + 0.012); if (d) k = d.m + d.w / 2; } b.top = T; }
      }
    }
    if (cut) { b.top = Infinity; for (const w of WL) if (w.type === 'ext') { const o = openingOf(w, fl), X0 = inX(fl), s = w.s + (w.ax === 'z' && Math.abs(w.s) === X0 ? -WALL : 0), e = w.e + (w.ax === 'z' && Math.abs(w.e) === X0 ? WALL : 0); const c = (a, z) => run(X.cap, w, w.out * (WALL / 2 - 0.02), WALL + 0.06, 0x2b2825, a - 0.004, z + 0.004, top - 0.02, top + 0.012); if (o && o.y0 < top) { c(s, o.m - o.w / 2); c(o.m + o.w / 2, e); } else c(s, e); } b.top = T; }
    function door(w, d, I) { const entry = d.w >= 0.9 && w.type === 'party', a = entry ? 0 : 1.25; const c = d.m - d.w / 2, ang = (w.ax === 'x' ? PI / 2 : 0) + a; const ox = w.ax === 'x' ? w.c : c, oz = w.ax === 'x' ? c : w.c; b.item(ox, y0, oz, -ang + (w.ax === 'x' ? 0 : 0), () => { b.box(I.soft, d.w / 2, 0.01, 0, d.w - 0.04, 2.05, 0.045, entry ? 0x5a4635 : 0xf7f5f0); b.box(X.frame, d.w - 0.12, 1, 0, 0.1, 0.02, 0.11, 0x8b8f92); }); }
    function windowAt(w, o) {
      const c = w.c + w.out * 0.17, n = o.slide ? Math.max(2, Math.round(o.w / 1.6)) : o.w > 1.4 ? 2 : 1, F = 0x2e3032, put = (m, a, ya, yb, wd, th) => (w.ax === 'x' ? b.box(m, c, y0 + ya, a, th, yb - ya, wd, F) : b.box(m, a, y0 + ya, c, wd, yb - ya, th, F));
      put(X.frame, o.m, o.y0, o.y0 + 0.07, o.w, 0.09); put(X.frame, o.m, o.y1 - 0.07, o.y1, o.w, 0.09); for (const s of [-1, 1]) put(X.frame, o.m + s * (o.w / 2 - 0.035), o.y0, o.y1, 0.07, 0.09); for (let i = 1; i < n; i++) put(X.frame, o.m - o.w / 2 + (o.w / n) * i, o.y0, o.y1, 0.08, 0.08); if (o.stair) put(X.frame, o.m, 1.5, 1.58, o.w, 0.08);
      const G = 0xffffff; w.ax === 'x' ? b.box(glass, c, y0 + o.y0 + 0.06, o.m, 0.016, o.y1 - o.y0 - 0.12, o.w - 0.1, G) : b.box(glass, o.m, y0 + o.y0 + 0.06, c, o.w - 0.1, o.y1 - o.y0 - 0.12, 0.016, G);
      const ci = w.c + w.out * 0.31; if (!o.slide && !o.stair) w.ax === 'x' ? b.box(X.concrete, ci, y0 + o.y0 - 0.045, o.m, 0.12, 0.059, o.w + 0.14, 0xd9d5cd) : b.box(X.concrete, o.m, y0 + o.y0 - 0.045, ci, o.w + 0.14, 0.059, 0.12, 0xd9d5cd);
      // zasłony po bokach, czasem roleta
      const I = Iof.get(w.room.r); if (!I || o.w < 1) return; const cc = w.c - w.out * 0.12, tone = [0xf0ebe0, 0xd9cbb4, 0xb9c3c4, 0xe6d3c3][Math.floor(r() * 4)];
      for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const a = o.m + s * (o.w / 2 - 0.08 - i * 0.13), k = cc + (i % 2) * 0.05; if (w.ax === 'x' ? hitF(k, a, 0.035, 0.08) : hitF(a, k, 0.08, 0.035)) continue; w.ax === 'x' ? b.box(I.soft, cc + (i % 2) * 0.05, y0 + 0.05, a, 0.05, 2.5, 0.14, tone) : b.box(I.soft, a, y0 + 0.05, cc + (i % 2) * 0.05, 0.14, 2.5, 0.05, tone); }
      if (r() > 0.62) { const k = 0.35 + r() * 0.7; w.ax === 'x' ? b.box(I.soft, w.c + w.out * 0.06, y0 + o.y1 - k, o.m, 0.02, k, o.w - 0.1, 0xefe9dc) : b.box(I.soft, o.m, y0 + o.y1 - k, w.c + w.out * 0.06, o.w - 0.1, k, 0.02, 0xefe9dc); }
    }
    function balcony(w, o) {
      const D = 1.75, wd = Math.min(w.e - w.s - 0.25, o.w + 0.9), zc = w.c + w.out * (WALL + D / 2), zo = w.c + w.out * (WALL + D - 0.05), s = w.out;
      b.box(X.plaster, o.m, y0 - 0.22, zc, wd, 0.2, D, 0xf4f1ea).box(X.slats, o.m, y0 - 0.02, zc, wd - 0.1, 0.03, D - 0.08, 0x9c7a5a);
      const G = 0xffffff; b.box(glass, o.m, y0 + 0.06, zo, wd - 0.06, 0.98, 0.016, G); for (const k of [-1, 1]) b.box(glass, o.m + k * (wd / 2 - 0.04), y0 + 0.06, zc, 0.016, 0.98, D - 0.1, G);
      b.box(X.frame, o.m, y0 + 1.05, zo, wd, 0.05, 0.05, 0x2e3032).box(X.frame, o.m, y0 + 0.01, zo, wd, 0.05, 0.04, 0x2e3032); for (const k of [-1, 1]) b.box(X.frame, o.m + k * (wd / 2 - 0.03), y0 + 1.05, zc, 0.05, 0.05, D, 0x2e3032); const np = Math.round(wd / 1.3); for (let i = 0; i <= np; i++) b.box(X.frame, o.m - wd / 2 + 0.03 + ((wd - 0.06) / np) * i, y0, zo, 0.035, 1.06, 0.035, 0x2e3032);
      if (r() > 0.35) for (let i = 0; i < 9; i++) b.box(X.slats, o.m + wd / 2 - 0.09, y0, w.c + s * (WALL + 0.08 + i * 0.13), 0.05, 2.45, 0.07, 0xc08a56);
      const k = r(); if (k > 0.2) { b.box(X.soft, o.m - wd * 0.22, y0 + 0.66, zc, 0.55, 0.03, 0.55, 0xe9e5dc).cyl(X.soft, o.m - wd * 0.22, y0, zc, 0.03, 0.03, 0.66, 0x3a3a38, 8); for (const j of [-1, 1]) chair(o.m - wd * 0.22 + j * 0.52, zc, -j * PI / 2, [0xd8b25f, 0x7c97a3, 0xc9744f, 0xf0ece2][Math.floor(r() * 4)]); }
      const planter = (x, len) => { b.box(X.soft, x, y0 + 0.02, zo - s * 0.2, len, 0.3, 0.26, [0x4a4f52, 0xb8694a, 0xe7e2d8][Math.floor(r() * 3)]); shrubs.push([x, y0 + 0.5, zo - s * 0.2, len * 0.55, 0.26, 0.2, Math.round(26 * len), 0.24, r() > 0.6 ? 1 : 0, fl, cut]); }; if (k > 0.3) planter(o.m + wd * 0.3, 0.9); if (k > 0.62) planter(o.m - wd * 0.42, 0.45);
      if (k > 0.72 && !cut) b.item(o.m + wd * 0.12, y0, zc, 0, () => { b.cyl(X.frame, 0, 0, 0, 0.03, 0.03, 2.1, 0xdad6cc, 8); b.geo(X.soft, new THREE.ConeGeometry(0.8, 0.28, 8), [0xe9dcc2, 0xc65b3f, 0x5e7b85][Math.floor(r() * 3)], b.at(0, 2.15, 0)); });
      function chair(x, z, ry, c) { b.item(x, y0, z, ry, () => { b.box(X.soft, 0, 0.38, 0, 0.46, 0.06, 0.46, c).box(X.soft, 0, 0.44, -0.21, 0.46, 0.42, 0.05, c); for (const [p, t] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.box(X.frame, p * 0.2, 0, t * 0.2, 0.025, 0.38, 0.025, 0x3a3a38); }); }
    }
    // meble
    for (const a of APTS.filter(o => o.fl === fl && o.id !== skip)) { const I = IN[a.lit ? 1 : 0]; b.lamp = I.lamp; b.sty = styleOf(a); for (const o of a.L.furn) { b.ry = o.ry; furniture(b, I.soft, I.furn, o, y0 + 0.012, r); } }
    // klatka: schody i winda
    for (let i = 0; i < 9; i++) { b.box(IN[2].tile, -2.6 + 0.6, y0 + 0.012, -2.2 - i * 0.29, 1.15, 0.165 * (i + 1), 0.29, 0xbdb8ae); if (!cut) b.box(IN[2].tile, 0.4 - 0.6 + 0.6, y0 + 1.5 + i * 0.165 - 0.15, -4.8 + i * 0.29, 1.15, 0.18, 0.29, 0xbdb8ae); }
    b.box(IN[2].paint, 2, y0, -3.4, 1.7, 2.7, 1.9, 0xd8d3c8).box(X.frame, 2, y0, -2.43, 1, 2.1, 0.04, 0x8b8f92);
    if (fl === 4) terrace(b, r, y0, cut);
    if (fl === 0) ground(b, r, y0);
    // rury spustowe i kratki
    if (fl < 4) for (const [x, z] of [[-14.36, 5.9], [14.36, 5.9], [-14.36, -5.9], [14.36, -5.9]]) b.cyl(X.frame, x, y0 - (fl ? SLAB : 0), z, 0.05, 0.05, H, 0x6b6f72, 8);
    b.build(g); return g;
  }
  function ground(b, r, y0) {   // wejście od północy, tarasy od południa
    b.box(X.concrete, 0, 0, -7.6, 4.6, BASE, 2.6, 0xb7b2a9).box(X.concrete, 0, 0, -9.05, 4.6, BASE * 0.5, 0.4, 0xb7b2a9).box(X.plaster, 0, y0 + 2.62, -7.7, 5, 0.2, 2.8, 0xf4f1ea).box(X.slats, 0, y0 + 2.58, -7.7, 4.8, 0.04, 2.6, 0xc08a56);
    for (const s of [-1, 1]) { b.cyl(X.frame, s * 2.2, BASE, -8.8, 0.06, 0.06, 2.65, 0x2e3032, 12); b.cyl(X.soft, s * 1.75, BASE, -6.8, 0.22, 0.3, 0.55, 0x4a4f52, 16); shrubs.push([s * 1.75, BASE + 0.95, -6.8, 0.38, 0.5, 0.38, 60, 0.3, 0, 0, false]); }
    b.box(X.lampHead, 0, y0 + 2.55, -7.7, 1.6, 0.03, 0.14, 0xffffff).box(X.frame, 1.55, y0 + 0.9, -6.38, 0.5, 0.6, 0.06, 0x8b8f92);
    for (const [x, w] of [[-7.75, 4.2], [-2.75, 4.4], [2.75, 4.4], [7.75, 4.2]]) { b.box(X.pavers, x, 0, 7.55, w, BASE - 0.05, 2.5, 0xd8d3c8).box(X.pavers, x, 0, 9, w * 0.5, 0.2, 0.4, 0xd8d3c8); b.item(x - 0.9, BASE - 0.05, 7.6, 0, () => { b.cyl(X.soft, 0, 0.68, 0, 0.45, 0.45, 0.03, 0xf0ece2, 20).cyl(X.frame, 0, 0, 0, 0.03, 0.03, 0.68, 0x3a3a38, 8); for (let i = 0; i < 3; i++) { const a = i * 2.1 + r(); b.box(X.soft, Math.cos(a) * 0.72, 0.1, Math.sin(a) * 0.72, 0.42, 0.34, 0.42, [0xd8b25f, 0x7c97a3, 0xc9744f][i], a); } }); }
  }
  function terrace(b, r, y0, cut) {
    const P0 = 0xcfc9bd; for (const [x, z, w, d] of [[0, 4.95, 28.4, 2.7], [-12.9, -1.4, 2.8, 9.9], [12.9, -1.4, 2.8, 9.9]]) b.box(X.pavers, x, y0, z, w, 0.024, d, P0);
    const G = 0xffffff, rail = (x, z, w, d) => { b.box(glass, x, y0 + 0.08, z, w, 0.98, d, G); b.box(X.frame, x, y0 + 1.06, z, Math.max(w, 0.05), 0.05, Math.max(d, 0.05), 0x2e3032); }; rail(0, 6.2, 28.4, 0.016); rail(-14.2, 0, 0.016, 12.4); rail(14.2, 0, 0.016, 12.4); rail(-12.9, -6.2, 2.6, 0.016); rail(12.9, -6.2, 2.6, 0.016);
    for (let i = 0; i <= 20; i++) b.box(X.frame, -14.2 + i * 1.42, y0, 6.2, 0.035, 1.06, 0.035, 0x2e3032);
    for (const s of [-1, 1]) {   // pergola, sofa, donice
      for (const x of [3.4, 7]) b.box(X.slats, s * x, y0, 5.9, 0.12, 2.5, 0.12, 0x9c6f45); b.box(X.slats, s * 5.2, y0 + 2.5, 5.9, 3.9, 0.14, 0.12, 0x9c6f45); if (!cut) for (let i = 0; i < 12; i++) b.box(X.slats, s * (3.35 + i * 0.335), y0 + 2.62, 4.9, 0.05, 0.12, 2.5, 0x9c6f45);
      b.ry = 0; const S = X.soft; b.item(s * 5.2, y0 + 0.03, 5.45, PI, () => { b.box(S, 0, 0.1, 0, 2.2, 0.28, 0.8, 0xe4ded0).box(S, 0, 0.36, -0.3, 2.2, 0.36, 0.2, 0xe4ded0); }); b.box(X.slats, s * 5.2, y0 + 0.03, 4.4, 1, 0.34, 0.55, 0xb98d5f);
      for (const [x, z, w, d] of [[10.4, 5.8, 1.8, 0.4], [13.8, 2.4, 0.4, 2.2], [13.8, -3.2, 0.4, 2.6], [1.3, 5.8, 1.6, 0.4]]) { b.box(X.frame, s * x, y0 + 0.03, z, w, 0.5, d, 0x4a4f52); shrubs.push([s * x, y0 + 0.85, z, w / 2, 0.4, d / 2 + 0.06, Math.round(44 * (w + d)), 0.3, 0, 4, cut]); }
      b.item(s * 12.9, y0 + 0.03, 4.6, s * 0.5, () => { b.box(S, 0, 0.2, 0, 0.66, 0.1, 1.5, 0xf0ece2).box(S, 0, 0.36, -0.75, 0.66, 0.08, 0.62, 0xf0ece2, 0, 0.7); });
    }
  }
  function buildRoof() {
    const g = new THREE.Group(), b = new Batch(), y = BASE + 5 * H - SLAB, r = rng(9);
    b.box(X.plaster, 0, y, -0.75, 24.8, 0.34, 11.9, 0xf4f1ea).box(X.slats, 0, y - 0.03, 4.4, 24.4, 0.04, 1.5, 0xc08a56).box(X.gravel, 0, y + 0.34, -0.75, 24.1, 0.03, 11.2, 0xcdc8bd);
    for (const [x, z, w, d] of [[0, 5.1, 24.8, 0.2], [0, -6.6, 24.8, 0.2], [-12.3, -0.75, 0.2, 11.9], [12.3, -0.75, 0.2, 11.9]]) b.box(X.seam, x, y + 0.34, z, w, 0.22, d, 0x4b4f52);
    for (const s of [-1, 1]) for (let k = 0; k < 2; k++) for (let i = 0; i < 6; i++) { const x = s * (3.1 + i * 1.38), z = 1.4 - k * 2.6 + 1.2; b.item(x, y + 0.5, z, 0, () => { b.geo(X.gloss, BOX, 0x17243a, b.at(0, 0.28, 0, 0, 0.5, 0, 1.3, 0.04, 1.75)); b.geo(X.frame, BOX, 0xc7ccd0, b.at(0, 0.262, 0, 0, 0.5, 0, 1.34, 0.03, 1.79)); b.box(X.frame, 0, -0.12, -0.6, 1, 0.7, 0.05, 0x8b8f92); }); }
    b.box(X.plaster, 0, y + 0.34, -4.3, 3.4, 1.1, 2.6, 0xeae6dd).box(X.frame, 0, y + 1.44, -4.3, 3.6, 0.06, 2.8, 0x4b4f52);
    for (let i = 0; i < 9; i++) { const x = (r() - 0.5) * 20, z = -4 - r() * 2; if (Math.abs(x) > 2.4) b.cyl(X.frame, x, y + 0.34, z, 0.14, 0.14, 0.55 + r() * 0.4, 0x9aa0a3, 12).cyl(X.frame, x, y + 0.95 + r() * 0.2, z, 0.2, 0.2, 0.06, 0x7f8588, 12); }
    for (const x of [-9.5, 9.5]) { b.box(X.soft, x, y + 0.36, -4.6, 1.5, 0.95, 0.75, 0xd6d8d7); b.geo(X.frame, new THREE.CylinderGeometry(0.33, 0.33, 0.03, 24), 0x3a3d40, b.at(x, y + 0.86, -4.21, 0, PI / 2)); }
    b.build(g); return g;
  }
  const shrubs = [];   // [x, y, z, rx, ry, rz, n, size, kwiaty, piętro, przekrój]

  /* ---------- teren ---------- */
  const PW = 35, PZ0 = -21, PZ1 = 27, POND = { x: -14.5, z: 17.2, rx: 7.2, rz: 4.3, y: -0.24 };
  const pondR = a => 1 + 0.1 * Math.sin(a * 2 + 0.6) + 0.07 * Math.sin(a * 3 + 2) + 0.03 * Math.sin(a * 5);
  const pondPt = (a, k = 1) => [POND.x + Math.cos(a) * POND.rx * pondR(a) * k, POND.z + Math.sin(a) * POND.rz * pondR(a) * k];
  function plate(x0, z0, x1, z1, rad) { const s = new THREE.Shape(); s.moveTo(x0 + rad, z0); s.lineTo(x1 - rad, z0); s.absarc(x1 - rad, z0 + rad, rad, -PI / 2, 0); s.lineTo(x1, z1 - rad); s.absarc(x1 - rad, z1 - rad, rad, 0, PI / 2); s.lineTo(x0 + rad, z1); s.absarc(x0 + rad, z1 - rad, rad, PI / 2, PI); s.lineTo(x0, z0 + rad); s.absarc(x0 + rad, z0 + rad, rad, PI, PI * 1.5); return s; }
  const flat = (shape, seg = 24) => new THREE.ShapeGeometry(shape, seg).rotateX(PI / 2);   // kształt w (x, z)
  const up = g => { const n = g.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0); const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = t; } return g; };
  const ribbon = (pts, w, n = 60) => { const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], 0, p[1]))), pos = [], nor = [], ix = []; for (let i = 0; i <= n; i++) { const p = c.getPoint(i / n), t = c.getTangent(i / n); for (const s of [-1, 1]) { pos.push(p.x - t.z * s * w / 2, 0, p.z + t.x * s * w / 2); nor.push(0, 1, 0); } if (i) { const k = i * 2; ix.push(k - 2, k, k - 1, k - 1, k, k + 1); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(ix); const a = g.index.array, A0 = new THREE.Vector3(pos[0], 0, pos[2]), A1 = new THREE.Vector3(pos[6], 0, pos[8]), A2 = new THREE.Vector3(pos[3], 0, pos[5]); if (A1.sub(A0).cross(A2.sub(A0)).y < 0) for (let i = 0; i < a.length; i += 3) { const t = a[i]; a[i] = a[i + 1]; a[i + 1] = t; } return g; };
  const site = new THREE.Group(), flora = new THREE.Group(), base = new THREE.Group(); scene.add(site, flora, base);
  const TREES = [[-27, 6.5, 1.15, 0], [-29.5, 20.5, 1.25, 0], [-20.8, 25.5, 0.8, 1], [-6.6, 22.6, 1.05, 0], [5.5, 23.8, 0.95, 1], [13.8, 23.2, 1.2, 0], [30.5, 21.5, 1.2, 0], [31, 8, 1.05, 1], [29.5, -4, 1.1, 0], [-31, -5, 1.2, 0], [-20.5, -3, 0.85, 1], [20.4, -3.2, 0.9, 1], [-18.8, 3.8, 0.75, 1], [18.9, 4.2, 0.8, 1], [-32, 13, 0.95, 1], [24.5, 24.2, 0.85, 1], [-24.6, -6.2, 0.75, 1], [24.6, -6.2, 0.75, 1], [2, 14.6, 0.72, 2], [8.8, 13.6, 0.66, 2]];
  function buildSite() {
    const b = new Batch(), r = rng(5), hole = new THREE.Path(), N = 64; for (let i = 0; i < N; i++) { const [x, z] = pondPt((i / N) * TAU); i ? hole.lineTo(x, z) : hole.moveTo(x, z); } hole.closePath();
    const top = plate(-PW, PZ0, PW, PZ1, 1.6); top.holes.push(hole); const gb = new Batch(); b.geo(X.grass, up(flat(top)), 0x8c9a62);
    const side = new THREE.ExtrudeGeometry(top, { depth: 0.7, bevelEnabled: false, curveSegments: 24 }).rotateX(PI / 2); gb.geo(X.concrete, side, 0x6f6252, new THREE.Matrix4().makeTranslation(0, -0.012, 0));
    const oak = new THREE.ExtrudeGeometry(plate(-PW - 0.5, PZ0 - 0.5, PW + 0.5, PZ1 + 0.5, 1.9), { depth: 0.9, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 3, curveSegments: 24 }).rotateX(PI / 2); gb.geo(X.oak, oak, 0xd2a56f, new THREE.Matrix4().makeTranslation(0, -0.72, 0)); gb.build(base);
    // droga, parking, ścieżki
    b.box(X.asphalt, 0, 0, -17.6, 69.6, 0.03, 5.6, 0x6f7173).box(X.concrete, 0, 0, -14.72, 69.6, 0.09, 0.16, 0xcfcac0); for (let i = -8; i <= 8; i++) b.box(X.soft, i * 4, 0.03, -17.6, 1.8, 0.008, 0.12, 0xf4f1ea);
    for (const s of [-1, 1]) { b.box(X.asphalt, s * 18.5, 0, -12.1, 22.6, 0.035, 5.1, 0x808284); for (let i = 0; i <= 9; i++) b.box(X.soft, s * (7.2 + i * 2.51), 0.035, -12.1, 0.09, 0.008, 5, 0xf4f1ea); b.box(X.concrete, s * 18.5, 0, -9.48, 22.6, 0.12, 0.16, 0xcfcac0); }
    b.box(X.pavers, 0, 0, -11.9, 6, 0.05, 5.5, 0xd8d3c8).box(X.pavers, 0, 0, -8.6, 30, 0.045, 1.5, 0xd8d3c8);
    for (let i = 0; i < 6; i++) b.box(X.soft, -2.5 + i, 0.032, -17.6, 0.5, 0.008, 5.2, 0xf4f1ea);
    const path = (p, w, c = 0xdcd6ca) => b.geo(X.pavers, ribbon(p, w), c, new THREE.Matrix4().makeTranslation(0, 0.03, 0));
    path([[-15.8, -8.6], [-17, -4], [-17, 4], [-15.5, 10.4], [-6, 11.8], [4, 11.6], [15.5, 10.6], [17, 4], [17, -4], [15.8, -8.6]], 1.6, 0xdcd6ca); path([[-6, 11.8], [-4.8, 15.5], [-5.6, 20], [-13, 23.8], [-23, 22.4], [-25.2, 16], [-22, 11.4], [-15.5, 10.4]], 1.3); path([[4, 11.6], [7.5, 16], [16, 18.6], [26, 18], [34.8, 19.6]], 1.4);
    // brzeg stawu: kamienie i trzciny
    for (let i = 0; i < 74; i++) { const a = (i / 74) * TAU, [x, z] = pondPt(a, 1.02 + (r() - 0.5) * 0.05), s = 0.2 + r() * 0.24; b.geo(X.concrete, new THREE.IcosahedronGeometry(s, 1), [0xb3aea4, 0x9c978d, 0xc4bfb5][i % 3], b.at(x, 0.02, z, r() * 6, r(), 0, 1.3, 0.6, 1)); }
    for (let i = 0; i < 150; i++) { const a = 2.2 + r() * 1.5 + (r() > 0.6 ? 2.6 : 0), [x, z] = pondPt(a, 0.86 + r() * 0.13), h = 0.7 + r() * 0.8; b.geo(X.soft, new THREE.ConeGeometry(0.022, h, 4), [0x7f9150, 0x94a35e, 0x6c8145][i % 3], b.at(x, POND.y + h / 2, z, 0, (r() - 0.5) * 0.3, (r() - 0.5) * 0.3)); if (i % 5 === 0) b.cyl(X.soft, x, POND.y + h - 0.05, z, 0.03, 0.03, 0.18, 0x6b4a30, 6); }
    for (let i = 0; i < 13; i++) { const a = r() * TAU, [x, z] = pondPt(a, 0.35 + r() * 0.4); b.cyl(X.soft, x, POND.y + 0.012, z, 0.2, 0.2, 0.012, 0x6d8f4c, 12); if (i % 4 === 0) b.ball(X.soft, x, POND.y + 0.07, z, 0.07, 0xf3dfe4); }
    // pomost
    b.box(X.slats, -8.4, 0.02, 16.4, 4.2, 0.07, 1.5, 0xb98d5f); for (const x of [-10.3, -8.7]) for (const z of [15.75, 17.05]) b.cyl(X.slats, x, -0.6, z, 0.06, 0.06, 1, 0x8a6a48, 8);
    // ławki, lampy, rowery, plac zabaw
    const bench = (x, z, ry) => b.item(x, 0.03, z, ry, () => { for (let i = 0; i < 4; i++) b.box(X.slats, 0, 0.42, -0.18 + i * 0.12, 1.7, 0.035, 0.1, 0xb98d5f); for (let i = 0; i < 3; i++) b.box(X.slats, 0, 0.56 + i * 0.13, -0.27 - i * 0.03, 1.7, 0.1, 0.03, 0xb98d5f); for (const s of [-1, 1]) b.box(X.frame, s * 0.7, 0, -0.05, 0.05, 0.42, 0.44, 0x2e3032); });
    bench(-4.2, 18.4, -PI / 2); bench(-18.5, 23.9, PI); bench(9.6, 18.4, 0.5); bench(26.2, 15.6, PI); bench(-26.6, 17, PI / 2); bench(3.4, -9.7, 0); bench(20.5, 20.9, PI);
    const lamp = (x, z) => { b.cyl(X.frame, x, 0, z, 0.06, 0.04, 3.7, 0x2e3032, 10).cyl(X.frame, x, 3.7, z, 0.26, 0.26, 0.05, 0x2e3032, 18).cyl(X.lampHead, x, 3.62, z, 0.2, 0.2, 0.07, 0xffffff, 18); lampPos.push([x, 3.6, z]); };
    [[-24, 12.6], [-3.4, 21.4], [13.6, 16.6], [-16.4, 8.4], [16.4, 8.4], [27.5, 16.8], [-24.6, 21.4], [-5.2, -10], [8.8, -9.3], [-18, -7.6], [18, -7.6]].forEach(p => lamp(...p));
    b.box(X.frame, 6.3, 0.05, -8.75, 4.4, 0.04, 0.05, 0x6b6f72); for (let i = 0; i < 6; i++) { const x = 4.6 + i * 0.7; b.item(x, 0.05, -9.15, PI / 2 + 0.05, () => { const c = [0xc65b3f, 0x35566b, 0x4c6b4a, 0xe5c15c, 0x2e3032, 0x8a6a86][i]; for (const s of [-0.5, 0.5]) b.geo(X.frame, new THREE.TorusGeometry(0.32, 0.022, 6, 22), 0x24262a, b.at(s, 0.34, 0)); b.box(X.frame, -0.08, 0.55, 0, 0.7, 0.035, 0.03, c, 0, 0, 0.12).box(X.frame, 0.05, 0.3, 0, 0.6, 0.035, 0.03, c, 0, 0, 0.9).box(X.frame, -0.22, 0.35, 0, 0.035, 0.5, 0.03, c).box(X.soft, -0.22, 0.86, 0, 0.24, 0.05, 0.1, 0x24262a).box(X.frame, 0.42, 0.6, 0, 0.035, 0.4, 0.03, c).box(X.frame, 0.4, 0.98, 0, 0.05, 0.03, 0.46, 0x24262a); }); }
    b.cyl(X.soft, 21, 0, 12.4, 4.4, 4.4, 0.04, 0xc7835c, 48).cyl(X.soft, 22.8, 0.04, 13.8, 1.5, 1.5, 0.02, 0x6f9aa5, 32);
    b.item(19, 0.04, 11.4, 0.5, () => { for (const [x, z] of [[-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7]]) b.box(X.slats, x, 0, z, 0.1, 2.5, 0.1, 0xb98d5f); b.box(X.slats, 0, 1.3, 0, 1.5, 0.08, 1.5, 0xb98d5f); b.geo(X.soft, new THREE.ConeGeometry(1.25, 0.9, 4), 0xc65b3f, b.at(0, 2.9, 0, PI / 4)); b.box(X.gloss, 1.95, 0.62, 0, 2.7, 0.05, 0.6, 0xe5c15c, 0, 0, -0.52); for (const s of [-1, 1]) b.box(X.gloss, 1.95, 0.68, s * 0.31, 2.7, 0.16, 0.04, 0xe5c15c, 0, 0, -0.52); for (let i = 0; i < 5; i++) b.box(X.slats, -0.95 - 0.12 * (4 - i) * 0.6, 0.2 + i * 0.25, 0, 0.06, 0.05, 1.1, 0x8a6a48); });
    b.item(22.8, 0.04, 9.6, -0.3, () => { b.box(X.frame, 0, 2.3, 0, 3.2, 0.08, 0.08, 0x35566b); for (const s of [-1, 1]) for (const k of [-1, 1]) b.box(X.frame, s * 1.55, 0, k * 0.45, 0.07, 2.4, 0.07, 0x35566b, 0, -k * 0.19); for (const s of [-0.7, 0.7]) { for (const k of [-1, 1]) b.box(X.frame, s + k * 0.2, 0.5, 0, 0.012, 1.8, 0.012, 0x8b8f92); b.box(X.soft, s, 0.46, 0, 0.5, 0.05, 0.2, 0x24262a); } });
    b.item(21, 0.04, 15.2, 0, () => { for (const [x, z, w, d] of [[0, -0.9, 2, 0.16], [0, 0.9, 2, 0.16], [-0.95, 0, 0.16, 1.8], [0.95, 0, 0.16, 1.8]]) b.box(X.slats, x, 0, z, w, 0.28, d, 0xb98d5f); b.box(X.gravel, 0, 0, 0, 1.8, 0.16, 1.7, 0xe6d3a3).ball(X.soft, 0.3, 0.22, 0.2, 0.14, 0xc65b3f); });
    // śmietnik, skrzynki, znak
    b.box(X.slats, 30.4, 0, -11.6, 4, 2.1, 3, 0x8a6a48).box(X.seam, 30.4, 2.1, -11.6, 4.4, 0.1, 3.4, 0x4b4f52);
    // samochody
    const cars = [[-28.4, 0xd9dbda], [-23.4, 0x2f3b4a], [-20.9, 0xa63a2e], [-13.4, 0xf1f0ec], [-10.8, 0x6b7a80], [9.7, 0x31343a], [14.7, 0xe9e6df], [17.2, 0x2c5a70], [22.2, 0xb9bcbd], [27.2, 0x4a5a48]]; for (const [x, c] of cars) car(b, x + (x < 0 ? 1.1 : -1.2), -12.2, r() > 0.4 ? PI / 2 : -PI / 2, c, r); car(b, -14, -16.3, 0, 0xc9a13b, r); car(b, 17, -18.9, PI, 0xf4f3f0, r);
    // ludzie
    const pal = [[0x35566b, 0x2b2d33], [0xc65b3f, 0x4a4a52], [0xe5c15c, 0x35566b], [0xf0ece2, 0x5a4a3c], [0x6f8a5c, 0x2b2d33], [0x8a6a86, 0x3a3f4a], [0xd8d3c8, 0x6a5a4a]];
    [[-5.4, 13.6, 0.4, 0], [-4.7, 13.9, 0.5, 0], [-8.1, 16.3, -1.5, 1], [6.4, 15, 0.9, 0], [16.6, 6, 0, 0], [-16.8, 5.4, 3, 0], [0.8, -10.8, 0.2, 0], [-0.6, -12.3, 3.1, 0], [20.2, 14, 2, 2], [23.1, 14.4, 4, 2], [18.4, 13.9, 1, 0], [-20.4, 22.6, 1.7, 0], [27.4, 18.1, 1.4, 0], [28.2, 18.5, 1.5, 2], [-4.6, -13, 0.4, 0], [10.4, -8.4, 1.2, 0]].forEach(([x, z, ry, k], i) => { const pb = new Batch(), g = new THREE.Group(); person(pb, x, 0.04, z, ry, pal[i % 7], k === 2 ? 0.62 : 1, i); pb.build(g); site.add(g); folk.push([g, x, z]); });   // osobno, bo z bliska znikają
    // żywopłoty ogródków i grządki
    const hedge = (x0, z0, x1, z1) => { const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.7); for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; shrubs.push([mix(x0, x1, t), 0.5, mix(z0, z1, t), 0.5, 0.46, 0.36, 40, 0.3, 0, -1, false]); } };
    for (const x of [-10.2, -5.2, 0, 5.2, 10.2]) hedge(x, 6.7, x, 10.1); hedge(-10.2, 10.1, -8.4, 10.1); hedge(-7, 10.1, -3.4, 10.1); hedge(-2, 10.1, 2, 10.1); hedge(3.4, 10.1, 7, 10.1); hedge(8.4, 10.1, 10.2, 10.1); hedge(-29.8, -9, -19, -9); hedge(19.4, -9, 29.8, -9); hedge(-34, -8, -34, 9); hedge(34, -8, 34, 5);
    for (let i = 0; i < 46; i++) { const a = r(), k = i % 3; const [x, z] = k === 0 ? [mix(-13.6, -10.8, a), 7 + r() * 1] : k === 1 ? [mix(10.8, 13.6, a), 7 + r() * 1] : [mix(9, 14.5, a), 20.6 + Math.sin(a * 6) * 0.6 + r()]; shrubs.push([x, 0.22, z, 0.3, 0.24, 0.3, 20, 0.2, 1 + (i % 3), -1, false]); }
    for (let i = 0; i < 16; i++) { const a = r() * TAU, [x, z] = pondPt(a, 1.22 + r() * 0.12); if (x < -9.6 || z > 18.5) shrubs.push([x, 0.35, z, 0.5, 0.38, 0.5, 34, 0.28, 0, -1, false]); }
    b.build(site);
  }
  const lampPos = [], folk = [], folkFar = p => { for (const [g, x, z] of folk) g.visible = !p || Math.hypot(p.x - x, p.y - 1, p.z - z) > 5; };
  function car(b, x, z, ry, c, r) {
    b.item(x, 0.04, z, ry, () => {
      const prof = (pts, w, mat, col) => { const s = new THREE.Shape(); pts.forEach((p, i) => (i ? s.lineTo(...p) : s.moveTo(...p))); s.closePath(); const g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2 }).translate(0, 0, -w / 2); b.geo(mat, g, col, b.at(0, 0, 0)); };
      prof([[-2.05, 0.3], [2.05, 0.3], [2.1, 0.62], [1.95, 0.8], [1, 0.92], [-1.9, 0.95], [-2.1, 0.75]], 1.62, X.gloss, c); prof([[-1.75, 0.92], [0.98, 0.9], [0.25, 1.38], [-1.2, 1.42]], 1.36, X.gloss, 0x14181c); prof([[-1.2, 1.41], [0.25, 1.37], [0.1, 1.44], [-1.05, 1.48]], 1.28, X.gloss, c);
      for (const sx of [-1.28, 1.3]) for (const sz of [-1, 1]) { b.geo(X.soft, new THREE.CylinderGeometry(0.33, 0.33, 0.22, 20), 0x1b1c1e, b.at(sx, 0.33, sz * 0.78, 0, PI / 2)); b.geo(X.frame, new THREE.CylinderGeometry(0.2, 0.2, 0.235, 12), 0xb9bdc0, b.at(sx, 0.33, sz * 0.78, 0, PI / 2)); }
      for (const sz of [-1, 1]) b.box(X.carLight, 2.08, 0.62, sz * 0.62, 0.07, 0.12, 0.34, 0xffffff).box(X.gloss, -2.08, 0.66, sz * 0.62, 0.07, 0.14, 0.32, 0xa3221c).box(X.gloss, 0.62, 0.92, sz * 0.93, 0.2, 0.12, 0.14, c);
    });
  }
  function person(b, x, y, z, ry, [t, l], s, i) {
    const skin = [0xe0b492, 0xc98f68, 0xf0cdb0][i % 3], hair = [0x3a2a20, 0x7a5a38, 0x1f1c1a, 0xb08d57][i % 4], st = i % 3 ? 0.22 : 0.05;
    b.item(x, y, z, ry, () => { const S = X.soft, a = (px, py, pz, r0, r1, h, c, rx = 0) => b.geo(S, new THREE.CylinderGeometry(r1 * s, r0 * s, h * s, 10), c, b.at(px * s, py * s, pz * s, 0, rx));
      a(-0.09, 0.42, st * 0.45, 0.055, 0.085, 0.84, l, -st); a(0.09, 0.42, -st * 0.45, 0.055, 0.085, 0.84, l, st); a(0, 1.12, 0, 0.14, 0.2, 0.62, t); a(-0.25, 1.12, -st * 0.4, 0.04, 0.055, 0.6, t, st); a(0.25, 1.12, st * 0.4, 0.04, 0.055, 0.6, t, -st); a(0, 1.48, 0, 0.055, 0.055, 0.1, skin);
      b.geo(S, new THREE.SphereGeometry(0.115 * s, 14, 10), skin, b.at(0, 1.62 * s, 0, 0, 0, 0, 0.9, 1.12, 1)); b.geo(S, new THREE.SphereGeometry(0.125 * s, 14, 8, 0, TAU, 0, PI * 0.55), hair, b.at(0, 1.645 * s, -0.012, 0, -0.25)); for (const k of [-1, 1]) b.box(S, k * 0.09 * s, 0, 0.04 + k * -st * 0.8, 0.09 * s, 0.07 * s, 0.24 * s, 0x2a2825); });
  }

  /* ---------- liście: karty z prawdziwym prześwitem (subsurface scattering) ---------- */
  function leafTex() {
    const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'), r = rng(77);
    for (let i = 0; i < 64; i++) { const a = r() * TAU, d = Math.sqrt(r()) * 96, x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d, L = 24 + r() * 16, l = 150 + r() * 105; g.save(); g.translate(x, y); g.rotate(r() * TAU); g.fillStyle = `rgb(${l * 0.97},${l},${l * 0.86})`; g.beginPath(); g.moveTo(-L / 2, 0); g.quadraticCurveTo(0, -L * 0.42, L / 2, 0); g.quadraticCurveTo(0, L * 0.42, -L / 2, 0); g.fill(); g.strokeStyle = `rgba(255,255,225,.55)`; g.lineWidth = 1; g.beginPath(); g.moveTo(-L / 2, 0); g.lineTo(L / 2, 0); g.stroke(); g.restore(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
  }
  const leafMat = new THREE.MeshStandardMaterial({ map: leafTex(), alphaTest: 0.38, side: THREE.DoubleSide, roughness: 0.62 });
  leafMat.onBeforeCompile = s => {
    s.vertexShader = 'attribute vec3 aN;\n' + s.vertexShader.replace('#include <defaultnormal_vertex>', '#include <defaultnormal_vertex>\ntransformedNormal = normalMatrix * aN;');
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
      .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>
      void RE_Leaf(const in IncidentLight dl, const in vec3 gp, const in vec3 gn, const in vec3 gv, const in vec3 gc, const in PhysicalMaterial m, inout ReflectedLight r){
        RE_Direct_Physical(dl, gp, gn, gv, gc, m, r);
        float back = saturate(dot(-gn, dl.direction) * .65 + .35), thru = pow(saturate(dot(-gv, dl.direction)), 4.);
        r.directDiffuse += dl.color * m.diffuseColor * vec3(1.05, 1.15, .45) * (back * .5 + thru * 1.3) * RECIPROCAL_PI;
      }
      #undef RE_Direct
      #define RE_Direct RE_Leaf`);
  };
  const leaves = { all: [] };
  function cloud(list, x, y, z, rx, ry, rz, n, size, colors, r, shell = 0.55) {
    for (let i = 0; i < n; i++) { const u = r() * 2 - 1, a = r() * TAU, k = Math.sqrt(1 - u * u), d = shell + (1 - shell) * Math.pow(r(), 0.6), nx = k * Math.cos(a), nz = k * Math.sin(a); list.push([x + nx * rx * d, y + u * ry * d, z + nz * rz * d, nx, u + 0.25, nz, size * (0.75 + r() * 0.5), colors[Math.floor(r() * colors.length)], 0.72 + 0.28 * sstep(0.5, 1, d) + 0.12 * u, r() * TAU]); }
  }
  function leafMesh(list, group) {
    if (!list.length) return null; const g = new THREE.PlaneGeometry(1, 1), m = new THREE.InstancedMesh(g, leafMat, list.length), an = new Float32Array(list.length * 3), up0 = new THREE.Vector3(0, 0, 1), d = new THREE.Vector3(), q2 = new THREE.Quaternion(), r = rng(3);
    list.forEach((o, i) => { d.set(o[3] + (r() - 0.5) * 0.9, o[4] + (r() - 0.5) * 0.9, o[5] + (r() - 0.5) * 0.9).normalize(); QUA.setFromUnitVectors(up0, d).multiply(q2.setFromAxisAngle(up0, o[9])); m.setMatrixAt(i, M4.compose(V1.set(o[0], o[1], o[2]), QUA, V2.setScalar(o[6]))); COL.set(o[7]).multiplyScalar(o[8]); m.setColorAt(i, COL); d.set(o[3], o[4], o[5]).normalize(); an.set([d.x, d.y, d.z], i * 3); });
    g.setAttribute('aN', new THREE.InstancedBufferAttribute(an, 3)); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; group.add(m); return m;
  }
  const GREEN = [[0x96b862, 0x86aa58, 0xa8c672, 0x7a9c50], [0xb6cc7c, 0xa8c270, 0xc6d68c, 0x9ab862], [0xf0b9c4, 0xe59fb2, 0xf7d2d6, 0xd98aa2]], SHRUB = [[0x86a85a, 0x76984e, 0x98b868], [0xe07a9a, 0xf0a0b6, 0x94b468], [0xf4d464, 0xecc04c, 0x9cb868], [0xc4a2dc, 0xaa88cc, 0x9cb868]];
  let tufts = null; function buildFlora() {
    const r = rng(42), list = [], b = new Batch(), k = lite ? 0.45 : 1;
    for (const [x, z, s, t] of TREES) {
      const h = (t === 1 ? 7.6 : t === 2 ? 4.2 : 8.6) * s, tr = 0.17 * s, bark = t === 1 ? 0xd9d3c6 : 0x6d5a48; b.cyl(X.soft, x, 0, z, tr * 1.35, tr * 0.7, h * 0.62, bark, 10); if (t === 1) for (let i = 0; i < 9; i++) b.box(X.soft, x + (r() - 0.5) * 0.06, 0.4 + r() * h * 0.5, z + tr, tr * 1.2, 0.05, 0.05, 0x3a3632);
      for (let i = 0; i < 6; i++) { const a = r() * TAU, l = h * (0.2 + r() * 0.14); b.geo(X.soft, new THREE.CylinderGeometry(tr * 0.12, tr * 0.42, l, 6).translate(0, l / 2, 0), bark, b.at(x, h * (0.36 + i * 0.045), z, a, 0.75 + r() * 0.3)); }
      const parts = t === 1 ? 5 : 8, w = (t === 1 ? 1.5 : t === 2 ? 1.25 : 2.1) * s; cloud(list, x, h * 0.7, z, w * 1.05, h * 0.3, w * 1.05, Math.round(130 * k), 0.95 * s, GREEN[t], r, 0.35); for (let i = 0; i < parts; i++) { const a = (i / parts) * TAU + r(), q0 = w * (0.5 + r() * 0.35), y = h * (0.52 + r() * 0.34); cloud(list, x + Math.cos(a) * q0, y, z + Math.sin(a) * q0, w * 0.62, h * 0.13, w * 0.62, Math.round((t === 1 ? 44 : 58) * k), 0.8 * s, GREEN[t], r); }
      b.cyl(X.gravel, x, 0.005, z, 0.75 * s, 0.75 * s, 0.02, 0x7a6248, 24);
    }
    b.build(flora); for (const o of shrubs) if (o[9] === -1) cloud(list, o[0], o[1], o[2], o[3], o[4], o[5], Math.round(o[6] * (lite ? 0.6 : 1)), o[7], SHRUB[o[8]], r, 0.6);
    // kępki trawy przy ścieżkach i na trawniku
    const tuft = []; if (!lite) for (let i = 0; i < 9000; i++) { const x = (r() - 0.5) * 68, z = mix(PZ0 + 0.6, PZ1 - 0.6, r()); if (z < -8 || (Math.abs(x) < 15 && z < 9.4) || Math.abs(Math.hypot(x - 21, z - 12.4)) < 4.6) continue; const dx = (x - POND.x) / POND.rx, dz = (z - POND.z) / POND.rz; if (dx * dx + dz * dz < 1.35 || onPath(x, z)) continue; tuft.push([x, z]); }
    if (tuft.length) { const g = new THREE.BufferGeometry(), v = [], n = []; for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU, c = Math.cos(a), s = Math.sin(a); v.push(c * 0.03 - s * 0.018, 0, s * 0.03 + c * 0.018, c * 0.03 + s * 0.018, 0, s * 0.03 - c * 0.018, c * 0.12, 0.2, s * 0.12); for (let j = 0; j < 3; j++) n.push(0, 1, 0); } g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); const m = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.9 }), tuft.length); tuft.forEach(([x, z], i) => { m.setMatrixAt(i, M4.compose(V1.set(x, 0, z), QUA.setFromEuler(EUL.set(0, r() * 6, 0)), V2.setScalar(0.7 + r() * 0.9))); m.setColorAt(i, COL.set([0x84965a, 0x748a4c, 0x98a868, 0x959a5e][i % 4])); }); m.receiveShadow = true; m.frustumCulled = false; flora.add(m); tufts = m; }
    leafMesh(list, flora);
  }
  const PATHS = [[[-15.8, -8.6], [-17, -4], [-17, 4], [-15.5, 10.4], [-6, 11.8], [4, 11.6], [15.5, 10.6], [17, 4], [17, -4], [15.8, -8.6]], [[-6, 11.8], [-4.8, 15.5], [-5.6, 20], [-13, 23.8], [-23, 22.4], [-25.2, 16], [-22, 11.4], [-15.5, 10.4]], [[4, 11.6], [7.5, 16], [16, 18.6], [26, 18], [34.8, 19.6]]].flatMap(p => new THREE.CatmullRomCurve3(p.map(o => new THREE.Vector3(o[0], 0, o[1]))).getPoints(90));
  const onPath = (x, z) => PATHS.some(p => (p.x - x) ** 2 + (p.z - z) ** 2 < 0.95);

  /* ---------- staw: odbicie planarne, fresnel, kaustyka ---------- */
  const refl = new THREE.WebGLRenderTarget(lite ? 512 : 1024, lite ? 384 : 768, { type: THREE.HalfFloatType, samples: 2 }), rCam = new THREE.PerspectiveCamera(24, 4 / 3, 1, 300), rVP = new THREE.Matrix4();
  const water = new THREE.Mesh((() => { const s = new THREE.Shape(); for (let i = 0; i < 64; i++) { const [x, z] = pondPt((i / 64) * TAU, 1.01); i ? s.lineTo(x, z) : s.moveTo(x, z); } return up(flat(s)); })(), new THREE.ShaderMaterial({
    uniforms: { t: { value: refl.texture }, vp: { value: rVP }, sun: U.sun, sunC: U.sunC, sky: { value: new THREE.Color() }, time: U.time, selG: U.selG, c: { value: new THREE.Vector4(POND.x, POND.z, POND.rx, POND.rz) } },
    vertexShader: 'varying vec3 w; void main(){ vec4 p=modelMatrix*vec4(position,1.); w=p.xyz; gl_Position=projectionMatrix*viewMatrix*p; }',
    fragmentShader: NOISE_GLSL + `varying vec3 w; uniform sampler2D t; uniform mat4 vp; uniform vec3 sun,sunC,sky; uniform float time,selG; uniform vec4 c;
    float ca(vec2 p){ float s=0.; for(int i=0;i<3;i++){ float f=float(i); vec2 q=p*(1.+f*.35)+vec2(time*.12*(1.-f),time*.09)+f*7.3; vec2 g=floor(q),r=fract(q); float d=9.; for(int a=-1;a<2;a++)for(int b=-1;b<2;b++){ vec2 o=vec2(a,b); vec2 h=vec2(h2(g+o),h2(g+o+31.7)); d=min(d,length(o+.5+.42*sin(6.28*h+time*.5)-r)); } s+=pow(smoothstep(.25,.95,d),3.2); } return s; }
    void main(){ vec2 e=(w.xz-c.xy)/c.zw; float edge=smoothstep(1.05,.35,length(e));
      float n0=fb(w.xz*1.7+time*.05), nx=fb(w.xz*1.7+vec2(.08,0.)+time*.05)-n0, nz=fb(w.xz*1.7+vec2(0.,.08)+time*.05)-n0; vec3 N=normalize(vec3(-nx*.75,1.,-nz*.75)); vec3 V=normalize(cameraPosition-w);
      float F=.03+.97*pow(clamp(1.-dot(N,V),0.,1.),5.); F=clamp(F*1.9+.05,0.,1.); vec4 q=vp*vec4(w,1.); vec2 uv=q.xy/q.w*.5+.5; vec4 R=texture2D(t,uv+N.xz*.05); vec3 re=R.rgb+sky*(1.-R.a);
      vec3 bed=mix(vec3(.42,.38,.27),vec3(.07,.15,.13),edge)*(.75+.5*fb(w.xz*3.)); vec3 lit=sunC*max(sun.y,0.)*.32+sky*.35; vec3 under=bed*lit+sunC*ca(w.xz*.95)*(1.-edge*.75)*max(sun.y,0.)*vec3(.09,.105,.085);
      vec3 col=mix(under,re,F)+sunC*pow(max(dot(reflect(-sun,N),V),0.),260.)*6.; col=mix(col,vec3(dot(col,vec3(.2126,.7152,.0722))),selG); gl_FragColor=vec4(col,1.); }` }));
  water.position.y = POND.y; scene.add(water);
  function renderReflection() { const p = camera.position; rCam.position.set(p.x, 2 * POND.y - p.y, p.z); rCam.up.set(0, 1, 0); rCam.lookAt(POND.x, POND.y, POND.z); rCam.fov = Math.min(40, 2 * Math.atan(9.5 / rCam.position.distanceTo(V1.set(POND.x, POND.y, POND.z))) * 57.3); rCam.updateProjectionMatrix(); rCam.updateMatrixWorld(); rVP.multiplyMatrices(rCam.projectionMatrix, rCam.matrixWorldInverse); const o = [water, base, shade, mist, marksG].map(m => { const v = m.visible; m.visible = false; return [m, v]; }); renderer.setRenderTarget(refl); renderer.clear(); renderer.render(scene, rCam); o.forEach(([m, v]) => { m.visible = v; }); }

  /* ---------- cień pod makietą, mgła i stożki latarni ---------- */
  const shade = new THREE.Mesh(new THREE.PlaneGeometry(190, 150).rotateX(-PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { o: { value: new THREE.Vector2() }, a: { value: 0.3 }, n: U.night }, vertexShader: 'varying vec2 p; void main(){ p=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec2 p; uniform vec2 o; uniform float a,n; float bx(vec2 q,vec2 h,float s){ vec2 e=smoothstep(h+s,h-s*.4,abs(q)); return e.x*e.y; } void main(){ vec2 c=vec2(0.,3.),h=vec2(35.5,24.5); float d=bx(p-c-o,h,5.5)*.75+bx(p-c-o*.3,h,1.8)*.55; gl_FragColor=vec4(vec3(.10,.085,.07)*(1.-n),clamp(d*a,0.,1.)); }` })); shade.position.set(0, -1.72, 0); shade.renderOrder = -1; scene.add(shade);
  const mist = new THREE.Group(); scene.add(mist);
  const mistMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { n: U.night, time: U.time, k: { value: 0 } }, vertexShader: 'varying vec3 w; void main(){ vec4 p=modelMatrix*vec4(position,1.); w=p.xyz; gl_Position=projectionMatrix*viewMatrix*p; }',
    fragmentShader: NOISE_GLSL + `varying vec3 w; uniform float n,time; void main(){ float f=fb(w.xz*.13+vec2(w.y*.6,time*.02)); float e=smoothstep(35.,26.,abs(w.x))*smoothstep(27.,19.,w.z)*smoothstep(9.,13.,w.z); float a=smoothstep(.38,.78,f)*e*n*.13*(1.15-w.y*.5); gl_FragColor=vec4(vec3(.16,.19,.25),a); }` });
  for (let i = 0; i < 5; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(70, 48).rotateX(-PI / 2), mistMat); m.position.set(0, 0.35 + i * 0.32, 3); m.renderOrder = 4; mist.add(m); }
  const coneMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { n: U.night, selG: U.selG }, vertexShader: 'varying float h; varying vec3 vN,vV; void main(){ h=uv.y; vec4 mv=modelViewMatrix*vec4(position,1.); vN=normalMatrix*normal; vV=-mv.xyz; gl_Position=projectionMatrix*mv; }', fragmentShader: 'varying float h; varying vec3 vN,vV; uniform float n,selG; void main(){ float r=abs(dot(normalize(vN),normalize(vV))); gl_FragColor=vec4(mix(vec3(1.,.72,.42),vec3(.3),selG)*n*pow(h,2.2)*pow(r,1.6)*.16,0.); }' });

  /* ---------- zaznaczenia mieszkań: fresnel na krawędziach ---------- */
  const marksG = new THREE.Group(), marks = new Map(); scene.add(marksG); const MC = { w: 0x3fae5a, r: 0xe09a2b, s: 0x8d8a84, sel: 0xb9502b };
  for (const a of APTS) {
    const y0 = BASE + a.fl * H, pos = [], nor = [], ix = [], quad = (p, n) => { const k = pos.length / 3; p.forEach(v => { pos.push(...v); nor.push(...n); }); ix.push(k, k + 1, k + 2, k, k + 2, k + 3); }, O = 0.36, inA = (x, z) => a.rects.some(([p, q0, s, t]) => x > p && x < s && z > q0 && z < t);
    for (const [x0, z0, x1, z1] of a.rects) for (const [ax, c, s, e, o] of [['x', x0, z0, z1, -1], ['x', x1, z0, z1, 1], ['z', z0, x0, x1, -1], ['z', z1, x0, x1, 1]]) {
      const cutsA = [s, e, ...a.rects.flatMap(q1 => (ax === 'x' ? [q1[1], q1[3]] : [q1[0], q1[2]])).filter(v => v > s && v < e)].sort((p, t) => p - t);
      for (let i = 0; i < cutsA.length - 1; i++) { const p = cutsA[i], t = cutsA[i + 1], m = (p + t) / 2; if (t - p < 0.01 || (ax === 'x' ? inA(c + o * 0.02, m) : inA(m, c + o * 0.02))) continue; const outer = ax === 'x' ? Math.abs(c) >= inX(a.fl) : c <= -6 || c >= (a.fl === 4 ? 3.6 : 6), d = outer ? o * O : -o * 0.02, P0 = v => (ax === 'x' ? [c + d, y0 - 0.02, v] : [v, y0 - 0.02, c + d]), Pp = outer ? [p <= -inX(a.fl) || (ax === 'x' && p <= -6) ? p - O : p, t >= inX(a.fl) || (ax === 'x' && t >= (a.fl === 4 ? 3.6 : 6)) ? t + O : t] : [p, t]; const A0 = P0(Pp[0]), B0 = P0(Pp[1]), T = v => [v[0], y0 + H - SLAB, v[2]]; quad([A0, B0, T(B0), T(A0)], ax === 'x' ? [o, 0, 0] : [0, 0, o]); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(ix);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { c: { value: new THREE.Color(MC[a.st]) }, o: { value: 0 }, y: { value: y0 }, b: { value: 1 } }, vertexShader: 'varying vec3 vN,vV,w; void main(){ vec4 p=modelMatrix*vec4(position,1.); w=p.xyz; vec4 mv=viewMatrix*p; vN=normalMatrix*normal; vV=-mv.xyz; gl_Position=projectionMatrix*mv; }', fragmentShader: 'varying vec3 vN,vV,w; uniform vec3 c; uniform float o,y,b; void main(){ float f=pow(clamp(1.-abs(dot(normalize(vN),normalize(vV))),0.,1.),2.5); float e=smoothstep(.16,.0,min(w.y-y+.02,y+2.7-w.y)); gl_FragColor=vec4(c*b*(1.+f*1.4+e*.7),o*(.62+f*.6+e*.7)); }' }));
    m.renderOrder = 6; m.userData.id = a.id; marksG.add(m);
    const fg = new Batch(); for (const [x0, z0, x1, z1] of a.rects) fg.geo(MAT0, new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-PI / 2), 0xffffff, new THREE.Matrix4().makeTranslation((x0 + x1) / 2, y0 + 0.045, (z0 + z1) / 2)); const fgr = fg.build(new THREE.Group(), { cast: false }).children[0]; fgr.material = new THREE.MeshBasicMaterial({ color: MC[a.st], transparent: true, opacity: 0, depthWrite: false }); fgr.receiveShadow = false; fgr.renderOrder = 2; fgr.visible = false; marksG.add(fgr);
    const cx = a.rects.reduce((s, q1) => s + ((q1[0] + q1[2]) / 2) * (q1[2] - q1[0]) * (q1[3] - q1[1]), 0) / a.rects.reduce((s, q1) => s + (q1[2] - q1[0]) * (q1[3] - q1[1]), 0), cz = a.rects.reduce((s, q1) => s + ((q1[1] + q1[3]) / 2) * (q1[2] - q1[0]) * (q1[3] - q1[1]), 0) / a.rects.reduce((s, q1) => s + (q1[2] - q1[0]) * (q1[3] - q1[1]), 0);
    marks.set(a.id, { a, m, floor: fgr, o: 0, to: 0, cx, cz, y: y0 });
  }

  /* ---------- wybrane mieszkanie w kolorze, reszta jak szara makieta ---------- */
  const greyed = new Set();
  function greyable(m) {
    if (greyed.has(m) || !m.isMeshStandardMaterial) return; greyed.add(m);
    const prev = m.onBeforeCompile, key = (Object.hasOwn(m, 'customProgramCacheKey') ? m.customProgramCacheKey() : prev.toString()) + '|szary';
    m.customProgramCacheKey = () => key;
    m.onBeforeCompile = (sh, r) => {
      prev.call(m, sh, r); sh.uniforms.selR = U.selR; sh.uniforms.selY = U.selY; sh.uniforms.selG = U.selG;
      sh.vertexShader = 'varying vec3 vSel;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
        { vec4 q = vec4(transformed, 1.); \n#ifdef USE_INSTANCING\n q = instanceMatrix * q;\n#endif\n vSel = (modelMatrix * q).xyz; }`);
      sh.fragmentShader = `varying vec3 vSel; uniform vec4 selR[8]; uniform vec2 selY; uniform float selG; float greyK = 0.;
        float greyAt(){ if (selG < .002) return 0.; float i = 0.; if (vSel.y > selY.x && vSel.y < selY.y) for (int k = 0; k < 8; k++) { vec4 r = selR[k]; if (vSel.x > r.x && vSel.x < r.z && vSel.z > r.y && vSel.z < r.w) i = 1.; } return selG * (1. - i); }
        ` + sh.fragmentShader
        .replace('#include <alphatest_fragment>', '#include <alphatest_fragment>\n greyK = greyAt(); { float l = dot(diffuseColor.rgb, vec3(.2126, .7152, .0722)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(mix(l, .56, .62)), greyK); }')
        .replace('#include <lights_physical_fragment>', 'totalEmissiveRadiance *= 1. - greyK * .82;\n#include <lights_physical_fragment>')
        .replace('#include <opaque_fragment>', 'outgoingLight = mix(outgoingLight, vec3(dot(outgoingLight, vec3(.2126, .7152, .0722))), greyK);\n#include <opaque_fragment>');
    };
  }
  function setRegion(a) {   // obrys mieszkania: połowa ścian wewnętrznych, całe zewnętrzne i balkon
    const X1 = inX(a.fl), top = a.fl === 4, W0 = 0.112, y = BASE + a.fl * H;
    U.selR.value.forEach((v, i) => { const r = a.rects[i]; if (!r) return v.set(1e3, 1e3, 1e3, 1e3); v.set(r[0] <= -X1 ? (top ? -14.5 : r[0] - 0.42) : r[0] - W0, r[1] <= -6 ? r[1] - (top ? 0.42 : 2.25) : r[1] - W0, r[2] >= X1 ? (top ? 14.5 : r[2] + 0.42) : r[2] + W0, r[3] >= (top ? 3.6 : 6) ? (top ? 6.5 : r[3] + (a.fl ? 2.25 : 3)) : r[3] + W0); });
    U.selY.value.set(y - (a.fl ? 0.24 : 0.16), y + H - SLAB + 0.05);
  }

  /* ---------- składanie ---------- */
  const floors = [], cuts = [], lid = []; const roof = buildRoof(); for (let i = 0; i < FLOORS; i++) { floors[i] = buildFloor(i); scene.add(floors[i]); await breath(); } scene.add(roof);
  const floorLeaves = (fl, g, cut) => { const l = [], r = rng(60 + fl); shrubs.filter(o => o[9] === fl && !!o[10] === cut).forEach(o => cloud(l, o[0], o[1], o[2], o[3], o[4], o[5], o[6], o[7], SHRUB[o[8]], r, 0.6)); leafMesh(l, g); }; floors.forEach((g, i) => floorLeaves(i, g, false));
  buildSite(); await breath(); buildFlora(); await breath(); for (const p of lampPos) { const c = new THREE.Mesh(new THREE.ConeGeometry(1.9, 3.6, 28, 1, true), coneMat); c.position.set(p[0], 1.8, p[2]); c.renderOrder = 5; mist.add(c); }
  [...Object.values(X), ...inner, glass, leafMat].forEach(greyable); scene.traverse(o => { if (o.isMesh) greyable(o.material); });
  const cutOf = i => { if (!cuts[i]) { cuts[i] = buildFloor(i, 1.35); floorLeaves(i, cuts[i], true); cuts[i].visible = false; scene.add(cuts[i]); } return cuts[i]; };

  /* ---------- pora dnia ---------- */
  let hour = 16.6, S = null; const sunCol = new THREE.Color(), skyCol = new THREE.Color(), horCol = new THREE.Color(), PAPER = new THREE.Color(0xf5f3ee), NIGHT = new THREE.Color(0x12151d);
  let hourT = -1e9;
  function setHour(h) {
    hour = h; hourT = performance.now(); S = sunAt(h); const e = S.el * 57.3, day = sstep(-1, 14, e), night = sstep(4, -7, e), gold = sstep(26, 3, e) * sstep(-3, 2, e);
    U.sun.value.set(S.x, S.y, S.z).normalize(); U.night.value = night;
    sunCol.setRGB(1, mix(0.93, 0.56, gold), mix(0.82, 0.24, gold)); S.I = 4.6 * sstep(-1.5, 12, e) * mix(1, 0.92, gold); U.sunC.value.copy(sunCol).multiplyScalar(S.I);
    skyCol.setRGB(mix(0.10, 0.62, day), mix(0.17, 0.78, day), mix(0.40, 1.0, day)); horCol.setRGB(mix(0.20, 1.05, day) + gold * 0.35, mix(0.19, 0.98, day) + gold * 0.05, mix(0.34, 0.92, day) - gold * 0.2); S.sky = mix(0.95, 1.6, day);
    water.material.uniforms.sky.value.copy(skyCol).lerp(horCol, 0.4).multiplyScalar(mix(0.5, 0.95, day));
    const ev = envs[night > 0.5 ? 1 : 0]; shiny.forEach(m => { m.envMap = ev; m.envMapIntensity = night > 0.5 ? mix(0.3, 1, night) : mix(1, 0.35, night * 2); });
    inner.forEach(m => { m.emissiveIntensity = night * [0.012, 1.15, 0.8][m.userData.lit]; }); X.lampHead.emissiveIntensity = night * 9; lamps.forEach(l => { l.intensity = night * 24; });
    renderer.toneMappingExposure = mix(0.94, 1.3, night); shade.material.uniforms.a.value = mix(0.34, 0.6, night); const k = S.y > 0.12 ? Math.min(9, 1.6 / Math.max(S.y, 0.12)) : 4; shade.material.uniforms.o.value.set(-S.x * k * day, -S.z * k * day); mist.visible = night > 0.01;
    const bg = PAPER.clone().lerp(NIGHT, sstep(0.05, 0.85, night)); onEnv && onEnv({ night, bg: '#' + bg.getHexString(), hour }); if (walk) { walk.world.sync(walkCtx.env()); walk.relight(); moving = true; } wake(); shadowsDirty = true;
  }

  /* ---------- kamera ---------- */
  const VIEW = { az: 0.62, pol: 1.18, r: 119, tx: 0, ty: 4.6, tz: 2.6 }, cam = { ...VIEW }, to = { ...VIEW }; let W = 1, Hh = 1, offX = 0, offY = 0, fit = 1, spin = true, spinT = 0;
  const place = (jx = 0, jy = 0) => { const r = cam.r * fit; camera.position.set(cam.tx + r * Math.sin(cam.pol) * Math.sin(cam.az), cam.ty + r * Math.cos(cam.pol), cam.tz + r * Math.sin(cam.pol) * Math.cos(cam.az)); camera.lookAt(cam.tx, cam.ty, cam.tz); camera.setViewOffset(W, Hh, offX + jx / dpr, offY + jy / dpr, W, Hh); camera.updateMatrixWorld(); };

  /* ---------- obraz: próbki → średnia → bloom → ACES ---------- */
  const ftype = renderer.extensions.has('EXT_color_buffer_float') ? THREE.FloatType : THREE.HalfFloatType, mkRT = (t, o = {}) => new THREE.WebGLRenderTarget(1, 1, { type: t, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, ...o });
  const rt = mkRT(THREE.HalfFloatType, { samples: safari || lite ? 2 : 4, depthBuffer: true }), acc = [mkRT(ftype, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), mkRT(ftype, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter })], bl = [0, 1, 2].flatMap(() => [mkRT(THREE.HalfFloatType), mkRT(THREE.HalfFloatType)]);
  const qCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), qMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), qs = new THREE.Scene(); qs.add(qMesh); qMesh.frustumCulled = false;
  const pass = (u, f) => new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, blending: THREE.NoBlending, uniforms: u, vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: 'varying vec2 v;\n' + f });
  const mAvg = pass({ a: { value: null }, b: { value: null }, k: { value: 1 } }, 'uniform sampler2D a,b; uniform float k; bool ok(vec4 c){ return c.r>=0.&&c.g>=0.&&c.b>=0.&&c.r<1e4&&c.g<1e4&&c.b<1e4&&c.a>=0.&&c.a<=2.; } void main(){ vec4 n=texture2D(b,v),o=texture2D(a,v); if(!ok(n)) n=ok(o)?o:vec4(0.); if(k>.999||!ok(o)) o=n; n.rgb=min(n.rgb,vec3(24.)); gl_FragColor=mix(o,n,clamp(k,0.,1.)); }');
  const mBright = pass({ a: { value: null }, p: { value: new THREE.Vector2() }, th: { value: 1 } }, 'uniform sampler2D a; uniform vec2 p; uniform float th; void main(){ vec3 s=vec3(0.); for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){ vec3 c=texture2D(a,v+vec2(i,j)*p).rgb; if(!(c.r>=0.&&c.g>=0.&&c.b>=0.&&c.r<1e4&&c.g<1e4&&c.b<1e4)) c=vec3(0.); c=min(c,vec3(8.)); float l=max(c.r,max(c.g,c.b)); s+=c*smoothstep(th,th*2.2,l); } gl_FragColor=vec4(s/9.,1.); }');
  const mBlur = pass({ a: { value: null }, d: { value: new THREE.Vector2() } }, 'uniform sampler2D a; uniform vec2 d; void main(){ vec3 s=texture2D(a,v).rgb*.227; s+=(texture2D(a,v+d*1.385).rgb+texture2D(a,v-d*1.385).rgb)*.316; s+=(texture2D(a,v+d*3.231).rgb+texture2D(a,v-d*3.231).rgb)*.0703; gl_FragColor=vec4(s,1.); }');
  const mOut = pass({ a: { value: null }, m: { value: null }, f: { value: 0 }, b0: { value: bl[0].texture }, b1: { value: bl[2].texture }, b2: { value: bl[4].texture }, bi: { value: 0 } }, `uniform sampler2D a,m,b0,b1,b2; uniform float f,bi; float hh(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
    vec3 enc(vec3 c){ return mix(1.055*pow(max(c,vec3(0.)),vec3(1./2.4))-.055, c*12.92, step(c,vec3(.0031308))); }
    void main(){ vec4 c=f<=0.?texture2D(m,v):f>=1.?texture2D(a,v):mix(texture2D(m,v),texture2D(a,v),f); float al=clamp(c.a,0.,1.); vec3 g=(texture2D(b0,v).rgb+texture2D(b1,v).rgb*1.2+texture2D(b2,v).rgb*1.5)*bi; vec3 k=ACESFilmicToneMapping(c.rgb/max(al,.001)+g); vec3 o=enc(k)*al+enc(ACESFilmicToneMapping(g))*(1.-al)*.8; float ga=max(al,max(g.r,g.g)*.0); o+=(hh(gl_FragCoord.xy)-.5)/255.; gl_FragColor=vec4(clamp(o,0.,1.),ga); }`); mOut.toneMapped = true;
  const quad = (m, target) => { qMesh.material = m; renderer.setRenderTarget(target); renderer.render(qs, qCam); };

  let reflN = 0, bloomK = 1, shadowsDirty = true, k = 0, moving = true, awake = false, active = true, raf = 0, last = 0, slow = 0, first = true, ai = 0, lift = 0, liftTo = 0, open = null, sel = null, hov = null, filter = null;
  const gl = renderer.getContext(); let busy = false;
  const gpuDone = () => new Promise(res => { const f = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0), t0 = performance.now(); gl.flush(); const ask = () => { if (!f || gl.getSyncParameter(f, gl.SYNC_STATUS) === gl.SIGNALED || performance.now() - t0 > 60000) { if (f) gl.deleteSync(f); res(); } else setTimeout(ask, 10); }; setTimeout(ask, 0); });
  const wake = () => { k = 0; if (!awake && active) { awake = true; last = performance.now(); raf = requestAnimationFrame(tick); } };
  const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
  const SC = [0, 3, 2], setSunLight = (l, x, y, z) => { l.position.set(x * 120 + SC[0], y * 120 + SC[1], z * 120 + SC[2]); };
  const sunBox = (c, r) => { SC.splice(0, 3, ...c); for (const l of [sun, sky]) { l.target.position.set(...c); l.target.updateMatrixWorld(); } Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r }); sun.shadow.camera.updateProjectionMatrix(); shadowsDirty = true; };
  function lightMoving() { setSunLight(sun, S.x, Math.max(S.y, 0.02), S.z); sun.color.copy(sunCol); sun.intensity = S.I; sky.intensity = 0; sky.shadow.autoUpdate = false; hemi.color.copy(skyCol).lerp(horCol, 0.45).multiplyScalar(S.sky * 0.86); hemi.groundColor.copy(horCol).multiplyScalar(S.sky * 0.1); hemi.intensity = 1; }
  function lightSample(i) {
    sky.shadow.autoUpdate = true;
    const u = halton(i + 1, 2), v = halton(i + 1, 3), j = Math.sqrt(u) * 0.021, a = v * TAU; V1.set(S.x, Math.max(S.y, 0.02), S.z).normalize(); V2.set(-V1.z, 0, V1.x).normalize(); V3.crossVectors(V1, V2); V1.addScaledVector(V2, Math.cos(a) * j).addScaledVector(V3, Math.sin(a) * j); setSunLight(sun, V1.x, V1.y, V1.z); sun.color.copy(sunCol); sun.intensity = S.I;
    const y = 0.06 + 0.94 * halton(i + 1, 5), az = TAU * halton(i + 1, 7), h2 = Math.sqrt(1 - y * y); setSunLight(sky, Math.cos(az) * h2, y, Math.sin(az) * h2); sky.color.copy(horCol).lerp(skyCol, sstep(0, 0.65, y)); sky.intensity = S.sky * 2 * 0.94;
    hemi.color.copy(horCol).multiplyScalar(S.sky * 0.085); hemi.groundColor.copy(horCol).multiplyScalar(S.sky * 0.16);
  }
  function present(f) { const w = [W * dpr, Hh * dpr], src = f >= 1 ? acc[ai].texture : rt.texture; const nb = U.night.value; mOut.uniforms.bi.value = mix(0.05, 0.3, nb); mBright.uniforms.a.value = src; mBright.uniforms.th.value = mix(1.7, 0.6, nb) / bloomK * (walk ? 1.5 : 1); mBright.uniforms.p.value.set(1.4 / w[0], 1.4 / w[1]); quad(mBright, bl[0]);
    for (let i = 0; i < 3; i++) { const A = bl[i * 2], B = bl[i * 2 + 1]; if (i) { mBlur.uniforms.a.value = bl[i * 2 - 2].texture; mBlur.uniforms.d.value.set(1 / A.width, 0); quad(mBlur, A); } for (let n = 0; n < 2; n++) { mBlur.uniforms.a.value = A.texture; mBlur.uniforms.d.value.set((1 + n) / A.width, 0); quad(mBlur, B); mBlur.uniforms.a.value = B.texture; mBlur.uniforms.d.value.set(0, (1 + n) / A.height); quad(mBlur, A); } }
    mOut.uniforms.a.value = acc[ai].texture; mOut.uniforms.m.value = f >= 1 ? acc[ai].texture : hold.texture; mOut.uniforms.f.value = f; quad(mOut, null); }
  const hold = mkRT(THREE.HalfFloatType), mCopy = pass({ a: { value: null } }, 'uniform sampler2D a; void main(){ gl_FragColor=texture2D(a,v); }');

  function tick() {
    const now = performance.now();   // własny zegar: znacznik z requestAnimationFrame bywa starszy niż `last`
    awake = false; if (!active || busy) return;
    if (fence) { const st = gl.getSyncParameter(fence, gl.SYNC_STATUS); if (st !== gl.SIGNALED && now - fenceT < 1500) { awake = true; raf = requestAnimationFrame(tick); return; } gl.deleteSync(fence); fence = null; }   // karta jeszcze liczy poprzednią klatkę
    if (walk) return walkFrame(now); applySize(); const ms = Math.max(0, now - last), dt = Math.min(0.05, ms / 1000); last = now; let mv = false;
    if (spin) { spinT += Math.min(0.4, ms / 1000); to.az += dt * 0.085 * sstep(12, 8, spinT); if (spinT > 12) spin = false; }
    const e = 1 - Math.exp(-dt * 4.2); for (const p in cam) { const d = to[p] - cam[p]; if (Math.abs(d) > (p === 'r' || p[0] === 't' ? 0.01 : 0.0004)) { cam[p] += d * e; mv = true; } else cam[p] = to[p]; }
    if (Math.abs(liftTo - lift) > 0.002) { lift += (liftTo - lift) * (1 - Math.exp(-dt * 3.4)); mv = shadowsDirty = true; } else if (lift !== liftTo) { lift = liftTo; mv = shadowsDirty = true; } applyLift();
    for (const o of marks.values()) if (Math.abs(o.to - o.o) > 0.004) { o.o += (o.to - o.o) * (1 - Math.exp(-dt * 9)); mv = true; paint(o); } else if (o.o !== o.to) { o.o = o.to; paint(o); mv = true; }
    { const g = sel ? 1 : 0, c = U.selG.value; if (Math.abs(g - c) > 0.004) { U.selG.value = c + (g - c) * (1 - Math.exp(-dt * 6)); mv = true; } else if (g !== c) { U.selG.value = g; mv = true; } }
    if (playing) { let h = hour + dt * 1.55; if (h > 22.4) { h = 22.4; playing = false; onPlay && onPlay(false); } setHour(h); onTime && onTime(h); mv = true; }
    if (mv || moving) { k = 0; U.time.value += dt; place(); lightMoving(); if (shadowsDirty) { renderer.shadowMap.needsUpdate = true; shadowsDirty = false; } if (!(reflN++ % 3)) renderReflection(); renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, camera); mCopy.uniforms.a.value = rt.texture; quad(mCopy, hold); present(0); pace(); moving = false; wake(); awake = true; if (ms > 45 && !first) { if (++slow > 24 && dpr > 1) { dpr = Math.max(1, dpr - 0.25); slow = 0; resize(); } } else slow = 0; /* rozdzielczość spada tylko przy długiej, ciągłej zadyszce */ k = mv ? 0 : 1; if (first) { first = false; busy = true; gpuDone().then(() => { busy = false; last = performance.now(); awake = false; onFirst && onFirst(); wake(); }); } labels(); return; }
    if (k < 1) k = 1;   // pierwsza próbka ma wagę 1/1; przy k = 0 wychodziło dzielenie przez zero i pusta klatka
    if (k <= SAMPLES) { const per = ms < 20 && !lite ? 2 : 1; for (let n = 0; n < per && k <= SAMPLES; n++, k++) { place(halton(k, 2) - 0.5, halton(k, 3) - 0.5); lightSample(k); renderer.shadowMap.needsUpdate = true; renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, camera); mAvg.uniforms.a.value = acc[ai].texture; mAvg.uniforms.b.value = rt.texture; mAvg.uniforms.k.value = 1 / k; quad(mAvg, acc[1 - ai]); ai = 1 - ai; } present(sstep(6, 26, k)); pace(); if (k <= SAMPLES) { awake = true; raf = requestAnimationFrame(tick); } else { shadowsDirty = true; place(); } }
  }
  /* ---------- spacer po mieszkaniu ---------- */
  let walk = null, walkCache = null, walkWorld = null, rtW = null, rep = false, onInfo = null; const EX = () => mix(0.94, 1.3, U.night.value), mCopyA = pass({ a: { value: null }, o: { value: null } }, 'uniform sampler2D a,o; void main(){ vec4 c=texture2D(a,v); if(!(c.r>=0.&&c.g>=0.&&c.b>=0.&&c.r<1e4&&c.g<1e4&&c.b<1e4)) c=vec4(0.,0.,0.,1.); float k=texture2D(o,v).r; gl_FragColor=vec4(c.rgb*pow(vec3(k),vec3(.92,1.,1.08)),c.a); }'), mAvgA = pass({ a: { value: null }, b: { value: null }, o: { value: null }, k: { value: 1 } }, 'uniform sampler2D a,b,o; uniform float k; bool ok(vec4 c){ return c.r>=0.&&c.g>=0.&&c.b>=0.&&c.r<1e4&&c.g<1e4&&c.b<1e4&&c.a>=0.&&c.a<=2.; } void main(){ vec4 n=texture2D(b,v),p=texture2D(a,v); n.rgb*=pow(vec3(texture2D(o,v).r),vec3(.92,1.,1.08)); if(!ok(n)) n=ok(p)?p:vec4(0.); if(k>.999||!ok(p)) p=n; n.rgb=min(n.rgb,vec3(24.)); gl_FragColor=mix(p,n,clamp(k,0.,1.)); }');
  const walkTarget = () => { if (!rtW) { rtW = mkRT(THREE.HalfFloatType, { samples: safari || lite ? 2 : 4, depthBuffer: true }); rtW.depthTexture = new THREE.DepthTexture(2, 2, THREE.UnsignedIntType); } const w = Math.round(W * dpr), h = Math.round(Hh * dpr); if (rtW.width !== w || rtW.height !== h) rtW.setSize(w, h); return rtW; };
  function lightWalk(i) { lightMoving(); if (i >= 0) { const u = halton(i + 1, 2), v = halton(i + 1, 3), j = Math.sqrt(u) * 0.009, a = v * TAU; V1.set(S.x, Math.max(S.y, 0.02), S.z).normalize(); V2.set(-V1.z, 0, V1.x).normalize(); V3.crossVectors(V1, V2); V1.addScaledVector(V2, Math.cos(a) * j).addScaledVector(V3, Math.sin(a) * j); setSunLight(sun, V1.x, V1.y, V1.z); } }
  let fence = null, fenceT = 0; const pace = () => { if (fence) gl.deleteSync(fence); fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); fenceT = performance.now(); gl.flush(); };
  const walkPresent = f => { renderer.toneMappingExposure = walk.exposure(); bloomK = walk.flying ? 1 : clamp(walk.exposure() / EX(), 0.7, 2.4); present(f); bloomK = 1; };
  function walkFrame(now) {
    applySize();
    const ms = Math.max(0, now - last), dt = Math.min(0.05, ms / 1000); last = now; let mv = walk.update(dt); if (!walk) return wake();
    { const g = walk.grey(), c = U.selG.value; if (Math.abs(g - c) > 0.004) { U.selG.value = c + (g - c) * (1 - Math.exp(-dt * 5)); mv = true; } else U.selG.value = g; }
    if (playing) { let h = hour + dt * 1.1; if (h > 22.4) { h = 22.4; playing = false; onPlay && onPlay(false); } setHour(h); onTime && onTime(h); mv = true; }
    const t = walkTarget(), draw = (fr, blur) => { walk.renderMirrors(); if (walk.out || fr === 1) renderReflection(); renderer.setRenderTarget(t); renderer.clear(); renderer.render(scene, camera); return walk.ao(t, fr, blur); };
    if (mv || moving) { k = 0; rep = false; U.time.value += dt; walk.place(); folkFar(camera.position); lightWalk(-1); if (shadowsDirty) { renderer.shadowMap.needsUpdate = true; shadowsDirty = false; } const o = draw(0, true); mCopyA.uniforms.a.value = t.texture; mCopyA.uniforms.o.value = o; quad(mCopyA, hold); walkPresent(0); pace(); moving = false; k = mv ? 0 : 1; if (ms > 45) { if (++slow > 24 && dpr > 1) { dpr = Math.max(1, dpr - 0.25); slow = 0; resize(); } } else slow = 0; /* rozdzielczość spada tylko przy długiej, ciągłej zadyszce */ awake = true; raf = requestAnimationFrame(tick); return; }
    const N = lite ? 24 : 56; if (k < 1) k = 1; if (k <= N) { { walk.place(halton(k, 2) - 0.5, halton(k, 3) - 0.5); if (k % 3 === 1 && S.I > 0.02) { lightWalk((k / 3) | 0); renderer.shadowMap.needsUpdate = true; } const o = draw(k, false); mAvgA.uniforms.a.value = acc[ai].texture; mAvgA.uniforms.b.value = t.texture; mAvgA.uniforms.o.value = o; mAvgA.uniforms.k.value = 1 / k; quad(mAvgA, acc[1 - ai]); ai = 1 - ai; k++; } walkPresent(sstep(3, 14, k)); pace(); if (k > N) { shadowsDirty = true; walk.place(); } awake = true; raf = requestAnimationFrame(tick); return; }
    if (rep || walk.moreEnv()) { if (rep) { rep = false; walkPresent(1); } awake = true; raf = requestAnimationFrame(tick); }
  }
  const shellOf = (a, top) => { const n = shrubs.length, g = buildFloor(a.fl, top, a.id), l = [], r = rng(60 + a.fl); shrubs.splice(n).forEach(o => cloud(l, o[0], o[1], o[2], o[3], o[4], o[5], o[6], o[7], SHRUB[o[8]], r, 0.6)); leafMesh(l, g); return g; };
  function farTrees() {   // drzewa i sąsiednie budynki widoczne tylko z okien i balkonu
    const g = new THREE.Group(), r = rng(314), l = [], b = new Batch(), NT = lite ? 34 : 84, H0 = [[-34, 64, 34, 11, 4, 0], [16, 72, 30, 12, 5, 0], [58, 60, 26, 11, 4, 0], [-78, 22, 11, 30, 4, 1], [80, 12, 12, 34, 5, 1], [-36, -47, 32, 11, 4, 0], [10, -50, 28, 12, 5, 0], [50, -46, 26, 11, 3, 0], [-74, -30, 12, 22, 3, 1]];
    { const s = new THREE.Shape(), h = new THREE.Path(), T = new THREE.Matrix4().makeTranslation(0, -0.03, 0); s.absarc(0, 3, 185, 0, TAU); h.moveTo(-30, -17); h.lineTo(-30, 23); h.lineTo(30, 23); h.lineTo(30, -17); h.closePath(); s.holes.push(h); b.geo(X.grass, up(flat(s, 40)), 0x8c9a62, T);   // ta sama trawa co w ogrodzie, wchodzi 5 m pod makietę
      for (const e of [-1, 1]) { b.box(X.asphalt, e * 104.6, -0.02, -17.6, 140, 0.03, 5.6, 0x6f7173).box(X.concrete, e * 104.6, -0.02, -14.72, 140, 0.1, 0.16, 0xcfcac0).box(X.pavers, e * 104.6, -0.02, -13.7, 140, 0.05, 1.6, 0xd8d3c8); for (let i = 0; i < 24; i++) b.box(X.soft, e * (36 + i * 4), 0.01, -17.6, 1.8, 0.008, 0.12, 0xf4f1ea); } }
    for (const [x, z, w, d, n, side] of H0) {   // blok: jasny tynk, cofnięty parter, piony balkonów z lamelami
      const h = n * 3 + 0.6, tone = [0xf1ede4, 0xe4ddd0, 0xf3f0ea][Math.floor(r() * 3)], dark = [0x7a6a5c, 0x5d625f, 0x8f7a6a][Math.floor(r() * 3)], L0 = side ? d : w, q = Math.round(L0 / 3.2), P = (m, t, y, off, wt, hh, dd, c, s) => (side ? b.box(m, x + s * (w / 2 + off), y, z + t, dd, hh, wt, c) : b.box(m, x + t, y, z + s * (d / 2 + off), wt, hh, dd, c));
      b.box(X.plaster, x, 3, z, w, h - 3, d, tone).box(X.brick, x, 0, z, w - 0.3, 3, d - 0.3, dark).box(X.seam, x, h, z, w + 0.4, 0.3, d + 0.4, 0x4b4f52).box(X.plaster, x - w * 0.2, h + 0.3, z, 3, 1.3, 3, 0xdad4c8);
      for (const s of [-1, 1]) for (let i = 0; i < q; i++) { const t = -L0 / 2 + (L0 / q) * (i + 0.5), big = i % 3 === 1; if (big) P(X.slats, t, 3, 0.02, 3, h - 3.2, 0.06, 0xb98a5c, s);
        for (let f = 0; f < n; f++) { const ww = big ? 2.3 : 1.35, y = f * 3 + (big ? 0.25 : 0.85), hh = big ? 2.2 : 1.55, lit = r() > 0.6, off = f ? 0.05 : -0.1; P(X.frame, t, y - 0.06, off, ww + 0.14, hh + 0.12, 0.06, 0x2e3032, s); for (const e of [-1, 1]) P(lit ? IN[1].soft : X.gloss, t + (e * ww) / 4, y, off + 0.03, ww / 2 - 0.05, hh, 0.05, lit ? 0x9a9c98 : 0x33404a, s); if (big && f) { P(X.plaster, t, y - 0.3, 0.8, 3.1, 0.18, 1.5, 0xf4f1ea, s); P(X.gloss, t, y - 0.1, 1.5, 3, 0.95, 0.03, 0x8fa5ad, s); P(X.frame, t, y + 0.85, 1.5, 3.1, 0.05, 0.06, 0x2e3032, s); } } }
    }
    for (let i = 0; i < NT; i++) { const south = i % 3 === 0, a = south ? (r() - 0.5) * 1.7 : r() * TAU, R0 = south ? 33 + r() * 20 : 42 + Math.sqrt(r()) * 62, x = Math.sin(a) * R0 * 1.1, z = 3 + Math.cos(a) * R0, sc = 0.85 + r() * 0.7, t = r() > 0.78 ? 1 : 0, h = 8.6 * sc; if (Math.abs(z + 17.6) < 5 || (Math.abs(x) < 39 && z > -25 && z < 31) || H0.some(q => Math.abs(q[0] - x) < q[2] / 2 + 3.5 && Math.abs(q[1] - z) < q[3] / 2 + 3.5)) continue; b.cyl(X.soft, x, 0, z, 0.26 * sc, 0.14 * sc, h * 0.6, 0x5d4c3c, 7); const n = R0 < 62 ? 150 : 70; cloud(l, x, h * 0.64, z, 2.7 * sc, h * 0.38, 2.7 * sc, lite ? n >> 1 : n, (R0 < 62 ? 1.45 : 2.1) * sc, GREEN[t], r, 0.35); } b.build(g, { cast: false }); const m = leafMesh(l, g); if (m) m.castShadow = false; g.traverse(o => { if (o.isMesh) o.castShadow = false; }); return g; }
  function around(fl, inside) { for (let i = 0; i < FLOORS; i++) { floors[i].position.y = 0; floors[i].visible = inside ? i !== fl : i < fl; } roof.position.y = 0; roof.visible = inside; cuts.forEach(c => { if (c) c.visible = false; }); marksG.visible = false; base.visible = shade.visible = !inside; if (tufts) tufts.visible = !inside; }
  const pose = () => { camera.fov = 24; camera.near = 5; camera.far = 420; camera.aspect = W / Hh; place(); return { pos: camera.position.clone(), q: camera.quaternion.clone(), fov: 24, off: offX }; };
  const walkCtx = { THREE, renderer, scene, camera, lite, U, glass, pass, quad, gpuDone, farTrees, around, buildShell: shellOf, disposeShell: g => g.traverse(o => { if (o.isMesh) o.geometry.dispose(); }), reduce: matchMedia('(prefers-reduced-motion: reduce)').matches, target: walkTarget, size: () => ({ W, Hh, dpr, padR }), hourAge: () => performance.now() - hourT, env: () => ({ h: hour, S, sun: sunCol, sky: skyCol, hor: horCol, lamp: sstep(8, 1, S.el * 57.3) }), baseExp: EX, wake: () => { if (walk) { moving = true; } wake(); }, moved: () => { moving = true; wake(); }, represent: () => { rep = true; wake2(); }, dirty: () => { shadowsDirty = true; }, wide: (v, c) => { sunBox(v ? [0, 3, 2] : c, v ? 47 : 21); if (tufts) tufts.visible = v; }, freeze: () => { busy = true; }, lights: () => lightWalk(-1), onInfo: i => onInfo && onInfo(i), world: () => (walkWorld ||= spacer.createWorld(walkCtx)) };
  const wake2 = () => { if (!awake && active) { awake = true; last = performance.now(); raf = requestAnimationFrame(tick); } };
  let spacer = null, walkJob = null; const loadWalk = () => (spacer ? Promise.resolve(spacer) : import('./spacer.js?v=10').then(m => (spacer = m)));
  async function startWalk(id, { onStep, info } = {}) {
    if (walk || walkJob) return false; walkJob = id; try { await loadWalk(); if (walkCache && walkCache.id !== id) { walkCache.dispose(); walkCache = null; } onInfo = info; const old = [active, SC.slice()]; let w = walkCache;
      if (!w) { w = await spacer.createWalk({ ...walkCtx, gpuDone: async () => { await gpuDone(); }, lights: () => { sunBox([...ctxCenter(id)], 21); lightWalk(-1); } }, id, { onStep }).finally(() => { sunBox([0, 3, 2], 47); marksG.visible = base.visible = shade.visible = true; if (tufts) tufts.visible = true; renderer.setRenderTarget(null); applyLift(); busy = false; moving = shadowsDirty = true; wake(); }); walkCache = w; } else w.relight();
      if (sel !== id) return false; const quick = walkCtx.reduce, o = pose(); w.world.sync(walkCtx.env()); walk = w; sky.shadow.autoUpdate = false; lamps.forEach(l => { l.userData.v = 1; }); sunBox(w.sunCenter, 21); w.enter(o, quick); moving = true; wake(); return true;
    } finally { walkJob = null; }
  }
  const ctxCenter = id => { const a = APTS.find(q => q.id === id), xs = a.rects.flatMap(r => [r[0], r[2]]), zs = a.rects.flatMap(r => [r[1], r[3]]); return [(Math.min(...xs) + Math.max(...xs)) / 2, BASE + a.fl * H + 1, (Math.min(...zs) + Math.max(...zs)) / 2]; };
  function stopWalk(done) { if (!walk) return; const w = walk, end = () => { walk = null; w.world.set(0); w.I.group.visible = false; around(-1, true); marksG.visible = base.visible = shade.visible = true; if (tufts) tufts.visible = true; folkFar(null); w.hide(); sky.shadow.autoUpdate = true; sunBox([0, 3, 2], 47); pose(); renderer.toneMappingExposure = EX(); applyLift(); refresh(); moving = shadowsDirty = true; awake = false; wake(); done && done(); }; w.exit(pose(), walkCtx.reduce, end); w.place(); moving = true; wake(); }

  const paint = o => { o.m.material.uniforms.o.value = o.o; o.m.visible = o.o > 0.003 && open === null; o.floor.visible = open === o.a.fl; o.floor.material.opacity = sel ? (o.a.id === sel ? 0 : Math.max(0, o.o - 0.02) * 0.9) : 0.1 + o.o * 0.55; o.m.material.uniforms.b.value = o.floor.material.color.r = 1; o.m.material.uniforms.c.value.set(o.a.id === sel ? MC.sel : MC[o.a.st]); o.floor.material.color.set(o.a.id === sel ? MC.sel : MC[o.a.st]); const nb = mix(1, 0.4, U.night.value); o.m.material.uniforms.b.value = nb; o.floor.material.color.multiplyScalar(nb); };
  function applyLift() { const y = lift * lift * 46; for (let i = 0; i < FLOORS; i++) { const up1 = opened !== null && i >= opened; floors[i].position.y = up1 ? y : 0; floors[i].visible = !(up1 && lift > 0.93); } roof.position.y = opened !== null ? y : 0; roof.visible = !(opened !== null && lift > 0.93); cuts.forEach((c, i) => { if (c) c.visible = i === opened && lift > 0.004; }); if (lift === 0 && liftTo === 0) opened = null; }
  let opened = null, playing = false, onTime = null, onPlay = null;
  function refresh() { for (const o of marks.values()) { const m = !filter || filter(o.a); o.to = open === null ? (o.a.id === sel ? 0.62 : o.a.id === hov ? 0.5 : filter && m ? 0.36 : 0) : o.a.id === sel ? 0.26 : o.a.id === hov ? 0.22 : 0.02; paint(o); } wake(); moving = true; }
  function focus() {
    if (open === null) Object.assign(to, { pol: VIEW.pol, r: VIEW.r, tx: 0, ty: VIEW.ty, tz: 2.6 }); else { const y = BASE + open * H + 0.6; to.pol = 0.62; to.r = 74; to.tx = 0; to.ty = y; to.tz = 0; if (sel) { const o = marks.get(sel); if (o.a.fl === open) { to.tx = o.cx * 0.82; to.tz = o.cz * 0.82; to.r = 41; to.pol = 0.55; } } }
  }
  function openFloor(fl) { if (fl === open) { focus(); wake(); moving = true; return; } spin = false; if (fl !== null) { cutOf(fl); if (opened !== null && opened !== fl) { if (fl > opened) lift = 0.35; } opened = fl; liftTo = 1; lift = Math.max(lift, open === null ? 0.001 : 0.45); } else liftTo = 0; open = fl; if (sel && marks.get(sel).a.fl !== fl) sel = null; else if (sel) setRegion(marks.get(sel).a); shadowsDirty = true; focus(); refresh(); }
  function select(id) { sel = id; spin = false; if (id) { setRegion(marks.get(id).a); const fl = marks.get(id).a.fl; if (fl !== open) { openFloor(fl); sel = id; } } focus(); refresh(); }

  function labels() { if (!onLabels) return; if (open === null || lift < 0.6) return onLabels([]); onLabels([...marks.values()].filter(o => o.a.fl === open).map(o => { V1.set(o.cx, o.y + 1.2, o.cz).project(camera); return { id: o.a.id, x: (V1.x * 0.5 + 0.5) * W, y: (-V1.y * 0.5 + 0.5) * Hh, a: o.a, sel: o.a.id === sel }; })); }
  let sizeDirty = false; function applySize() { if (!sizeDirty) return; sizeDirty = false; renderer.setPixelRatio(dpr); renderer.setSize(W, Hh, false); const w = Math.round(W * dpr), h = Math.round(Hh * dpr); for (const t of [rt, hold, ...acc]) t.setSize(w, h); bl.forEach((t, i) => { const d = 2 << (i >> 1); t.setSize(Math.max(2, Math.round(w / d)), Math.max(2, Math.round(h / d))); }); }
  function resize() { W = canvas.clientWidth || W; Hh = canvas.clientHeight || Hh; sizeDirty = true; camera.aspect = W / Hh; const free = W - padR; fit = Math.max(1, 1.62 / (free / Hh)) * (free < 620 ? 0.7 : 1); offX = padR / 2; camera.updateProjectionMatrix(); moving = true; wake(); }
  let padR = 0;

  /* ---------- mysz i dotyk ---------- */
  const ray = new THREE.Raycaster(), ptr = new THREE.Vector2(); let down = null;
  const hit = e => { const b = canvas.getBoundingClientRect(); ptr.set(((e.clientX - b.left) / b.width) * 2 - 1, -((e.clientY - b.top) / b.height) * 2 + 1); ray.setFromCamera(ptr, camera); const l = [...marks.values()].filter(o => open === null || o.a.fl === open).map(o => (open === null ? o.m : o.floor)), v = l.map(m => m.visible); l.forEach(m => { m.visible = true; }); const h = ray.intersectObjects(l, false)[0]; l.forEach((m, i) => { m.visible = v[i]; }); if (!h) return null; return [...marks.values()].find(o => o.m === h.object || o.floor === h.object).a.id; };
  const hover = id => { if (id === hov) return; hov = id; canvas.style.cursor = id ? 'pointer' : 'grab'; refresh(); };
  canvas.addEventListener('pointerdown', e => { if (walk) { walk.down(e); try { canvas.setPointerCapture(e.pointerId); } catch { /* wskaźnik już zniknął */ } onPuck && onPuck(null); return; } down = { x: e.clientX, y: e.clientY, az: to.az, pol: to.pol, d: 0, id: e.pointerId }; spin = false; if (e.pointerType === 'mouse') canvas.setPointerCapture(e.pointerId); });
  let onPuck = null; canvas.addEventListener('pointermove', e => { if (walk) { const b = canvas.getBoundingClientRect(); if (walk.moveTo(e)) { canvas.style.cursor = 'grabbing'; return; } if (e.pointerType === 'mouse' && !walk.busy) { const q = walk.spot(e.clientX - b.left, e.clientY - b.top); canvas.style.cursor = q ? 'pointer' : 'grab'; onPuck && onPuck(q ? walk.ring(q.at) : null); } return; } if (down && e.pointerId === down.id) { const dx = e.clientX - down.x, dy = e.clientY - down.y; down.d = Math.max(down.d, Math.hypot(dx, dy)); if (down.d > 5) { to.az = down.az - dx * 0.006; if (e.pointerType === 'mouse') to.pol = clamp(down.pol - dy * 0.004, open === null ? 0.5 : 0.2, open === null ? 1.42 : 1.05); canvas.style.cursor = 'grabbing'; wake(); } } else if (e.pointerType === 'mouse') { const id = hit(e); hover(id); const b = canvas.getBoundingClientRect(); onHover && onHover(id, e.clientX - b.left, e.clientY - b.top); } });
  const end = e => { if (walk) { if (e.type === 'pointerup' && walk.up(e) === 'click') { const b = canvas.getBoundingClientRect(), q = walk.spot(e.clientX - b.left, e.clientY - b.top); if (q) { const t = q.to, dx = t[0] - walk.P.x, dz = t[2] - walk.P.z; walk.go(...t, Math.hypot(dx, dz) > 0.9 ? { yaw: walk.L.faceYaw(t[0], t[2], Math.atan2(-dx, -dz)), pitch: clamp(walk.P.pitch * 0.6, -0.35, 0.2) } : { steer: false }); } } else walk.cancel(); onPuck && onPuck(null); canvas.style.cursor = 'grab'; return; } if (!down) return; const d = down; down = null; canvas.style.cursor = 'grab'; if (e.type === 'pointerup' && d.d <= 6) { const id = hit(e); if (id) onPick && onPick(id); } };
  canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end); canvas.addEventListener('pointerleave', () => { if (walk) return onPuck && onPuck(null); if (!down) { hover(null); onHover && onHover(null); } });

  // pierwsze rysowanie po jednym materiale naraz: karta tłumaczy shadery w małych porcjach, a strona reaguje
  async function warm() {
    const by = new Map(), all = []; scene.traverse(o => { if (o.isMesh) { all.push([o, o.visible, o.frustumCulled]); if (!by.has(o.material)) by.set(o.material, o); } }); const kinds = new Map();
    for (const [m, o] of by) kinds.set(m.isShaderMaterial ? m.fragmentShader : m.isMeshBasicMaterial ? 'basic' : m, o);   // te same shadery raz
    const gv = [mist, marksG].map(g => [g, g.visible]); gv.forEach(([g]) => { g.visible = true; }); all.forEach(([o]) => { o.visible = false; o.frustumCulled = false; });
    for (const o of kinds.values()) { o.visible = true; for (const t of [refl, rt]) { renderer.shadowMap.needsUpdate = t === refl; renderer.setRenderTarget(t); renderer.render(scene, camera); await gpuDone(); } o.visible = false; }
    all.forEach(([o, v, f]) => { o.visible = v; o.frustumCulled = f; }); gv.forEach(([g, v]) => { g.visible = v; });
    mAvg.uniforms.a.value = acc[0].texture; mAvg.uniforms.b.value = rt.texture; quad(mAvg, acc[1]); mCopy.uniforms.a.value = rt.texture; quad(mCopy, hold); await gpuDone();
  }
  return {
    walk: { start: startWalk, stop: stopWalk, preload: () => loadWalk().then(m => m.loadAssets()), puck: f => { onPuck = f; }, get on() { return !!walk; }, get loading() { return !!walkJob; }, get w() { return walk; }, key(n, v) { if (!walk || walk.busy) return; v ? walk.keys.add(n) : walk.keys.delete(n); moving = true; wake(); }, room: i => walk && !walk.busy && (i < 0 ? walk.toOut() : walk.toRoom(i)) },
    renderer, scene, setHour, openFloor, select, resize,
    async init(pr, h) { padR = pr; active = false; resize(); applySize(); setHour(h); refresh(); place(); lightMoving(); renderer.setRenderTarget(rt); try { await Promise.race([renderer.compileAsync(scene, camera), new Promise(r => setTimeout(r, 30000))]); } catch (e) { /* kompilacja i tak nastąpi przy rysowaniu */ } await warm(); renderer.setRenderTarget(null); active = true; moving = true; wake(); }, setPad(p) { padR = p; resize(); },
    setFilter(f) { filter = f; refresh(); }, hover, rotate(d) { spin = false; to.az += d; wake(); }, zoom(f) { to.r = clamp(to.r * f, 26, 165); spin = false; wake(); },
    play(v, a, b) { playing = v; if (a) onTime = a; if (b) onPlay = b; wake(); }, setActive(v) { if (v === active) return; active = v; if (v) { moving = true; wake(); } else { cancelAnimationFrame(raf); awake = false; } },   // bez awake=false po powrocie nic by się już nie narysowało
    state: () => ({ open, sel, k, SAMPLES, dpr, hour, done: k > (walk ? (lite ? 24 : 56) : SAMPLES) && !(walk && (walk.busy || walk.moreEnv())), tris: renderer.info.render.triangles }), view: o => { Object.assign(to, o); Object.assign(cam, o); spin = false; moving = true; wake(); },
  };
}
const MAT0 = new THREE.MeshBasicMaterial();
