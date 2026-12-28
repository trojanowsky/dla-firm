// Wspólne narzędzia: szum i tekstury liczone w kodzie, bryły, łączenie brył w jedną siatkę na materiał.
import * as THREE from '../assets/vendor/three.module.min.js';

export const PI = Math.PI, TAU = PI * 2, Q = PI / 2;
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t;
export const sstep = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const rng = s => () => ((s = Math.imul(s ^ (s >>> 15), 0x2c1b3c6d), s = Math.imul(s ^ (s >>> 12), 0x297a2d39), s ^= s >>> 15) >>> 0) / 4294967296;

/* ---------- szum proceduralny i tekstury (kolor + normal mapa + chropowatość) ---------- */
const hash = (x, y, s) => { let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1274126177); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
function noise(x, y, p, s) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = k => ((k % p) + p) % p;
  const a = hash(w(xi), w(yi), s), b = hash(w(xi + 1), w(yi), s), c = hash(w(xi), w(yi + 1), s), d = hash(w(xi + 1), w(yi + 1), s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export const fbm = (u, v, f, o, s) => { let a = 0.5, r = 0, t = 0; for (let i = 0; i < o; i++) { r += a * noise(u * f, v * f, f, s + i); t += a; a *= 0.5; f *= 2; } return r / t; };
export function makeTex(n, bump, fn) {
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
export const TEX = {
  plaster: () => makeTex(256, 2.2, (u, v) => { const a = fbm(u, v, 32, 3, 1), b = fbm(u, v, 4, 3, 7); return [0.93 + a * 0.05 + b * 0.04, a, 0.82 + a * 0.15]; }),
  // cegła z własnym kolorem: każda inna, fuga szara
  brickRed: () => makeTex(512, 3.2, (u, v) => {
    const rows = 14, y = v * rows, r = Math.floor(y), x = u * 4 + (r % 2) * 0.5, c = ((Math.floor(x) % 4) + 4) % 4, fx = x - Math.floor(x), fy = y - r, e = Math.min(fx * 4.2, (1 - fx) * 4.2, fy, 1 - fy) + (fbm(u, v, 40, 2, 12) - 0.5) * 0.05, k = sstep(0.07, 0.15, e), t = hash(c, r, 5), t2 = hash(c, r, 9), n = fbm(u, v, 48, 3, 3), b = (0.78 + t * 0.36) * (0.8 + n * 0.4), dark = t2 > 0.86 ? 0.66 : 1;
    const B = [0.66 * b * dark, (0.36 + t2 * 0.07) * b * dark, (0.27 + t2 * 0.05) * b * dark], M = 0.66 + n * 0.14; return [k > 0.5 ? B : [M, M * 0.97, M * 0.92], k * 0.75 + n * 0.3, 0.78 + n * 0.18];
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
  // dachówka: fala w poprzek, zakładka co rząd, każda sztuka w trochę innym odcieniu
  tileRoof: () => makeTex(512, 7, (u, v) => { const x = u * 6, y = v * 5, c = Math.floor(x), r = Math.floor(y), fx = x - c, fy = y - r, w = 0.5 + 0.5 * Math.cos((fx - 0.42) * TAU), lap = sstep(0, 0.09, fy), t = hash(((c % 6) + 6) % 6, r, 5), n = fbm(u, v, 24, 3, 3), b = (0.7 + t * 0.2 + (n - 0.5) * 0.24) * (0.5 + 0.5 * lap) * (0.8 + 0.2 * sstep(0.02, 0.3, w)); return [[b, b * (0.95 + t * 0.05), b * 0.94], w * 0.62 + (1 - fy) * 0.32 * lap + n * 0.08, 0.62 + n * 0.25]; }),
  // łupany kamień w wąskich pasach
  stone: () => makeTex(512, 6, (u, v) => { const y = v * 16, r = Math.floor(y), k0 = 3 + Math.floor(hash(r, 1, 9) * 3), x = u * k0 + hash(r, 2, 4), c = ((Math.floor(x) % k0) + k0) % k0, fx = x - Math.floor(x), fy = y - r, k = sstep(0, 0.09, Math.min((fx * 16) / k0, ((1 - fx) * 16) / k0, fy, 1 - fy)), t = hash(c, r, 7), t2 = hash(c, r, 8), n = fbm(u, v, 30, 4, 6), b = (0.62 + t * 0.34 + (n - 0.5) * 0.34) * (0.35 + 0.65 * k); return [[b, b * (0.95 + t2 * 0.05), b * (0.86 + t2 * 0.1)], k * (0.35 + t * 0.5) + n * 0.3, 0.8 + n * 0.15]; }),
  oak: () => makeTex(512, 1.2, (u, v) => { const g = noise(u * 5 + fbm(u, v, 3, 2, 4) * 0.8, v * 90, 720, 6), w = noise(u * 3, v * 22, 66, 9), b = 0.74 + g * 0.16 + w * 0.14; return [[b, b * 0.95, b * 0.87], g * 0.6, 0.55 + g * 0.2]; }),
};

const RAW = new WeakMap();
// duże siatki dzielimy na sektory, żeby karta pomijała to, czego nie widać: wspólne wierzchołki, osobne indeksy
export function splitMesh(m, nx, nz, X, Z, min = 4000) {
  const g = m.geometry, ix = g.index?.array, p = g.attributes.position.array; if (!ix || ix.length / 3 < min) return [m]; const T = Array.from({ length: nx * nz }, () => ({ i: [], b: new THREE.Box3() })), v = new THREE.Vector3();
  for (let t = 0; t < ix.length; t += 3) { const cx = (p[ix[t] * 3] + p[ix[t + 1] * 3] + p[ix[t + 2] * 3]) / 3, cz = (p[ix[t] * 3 + 2] + p[ix[t + 1] * 3 + 2] + p[ix[t + 2] * 3 + 2]) / 3, i = Math.min(nx - 1, Math.max(0, Math.floor(((cx + X) / (2 * X)) * nx))), j = Math.min(nz - 1, Math.max(0, Math.floor(((cz + Z) / (2 * Z)) * nz))), o = T[j * nx + i]; for (let k = 0; k < 3; k++) { const q = ix[t + k]; o.i.push(q); o.b.expandByPoint(v.set(p[q * 3], p[q * 3 + 1], p[q * 3 + 2])); } }
  return T.filter(o => o.i.length).map(o => { const h = new THREE.BufferGeometry(); for (const k in g.attributes) h.setAttribute(k, g.attributes[k]); h.setIndex(o.i); h.boundingBox = o.b; h.boundingSphere = o.b.getBoundingSphere(new THREE.Sphere()); const n = new THREE.Mesh(h, m.material); n.castShadow = m.castShadow; n.receiveShadow = m.receiveShadow; n.renderOrder = m.renderOrder; return n; });
}
/* ---------- łączenie brył: jedna siatka na materiał, kolory w wierzchołkach, UV w metrach ---------- */
export const BOX = new THREE.BoxGeometry(1, 1, 1), M4 = new THREE.Matrix4(), M5 = new THREE.Matrix4(), EUL = new THREE.Euler(), QUA = new THREE.Quaternion(), V1 = new THREE.Vector3(), V2 = new THREE.Vector3(), V3 = new THREE.Vector3(), COL = new THREE.Color();
export class Batch {
  constructor() { this.m = new Map(); this.base = null; this.top = Infinity; this.fx = 1; }   // fx = −1: układ mebla odbity lustrzanie
  geo(mat, g, color = 0xffffff, M = null) {
    let b = this.m.get(mat); if (!b) this.m.set(mat, b = { p: [], n: [], c: [], i: [], v: 0, uo: [] }); if (g.own) b.uo.push([b.v, g.attributes.uv.array]);   // własne UV zamiast metrów w świecie
    const p = g.attributes.position, n = g.attributes.normal, N3 = M ? new THREE.Matrix3().getNormalMatrix(M) : null; COL.set(color);
    for (let i = 0; i < p.count; i++) {
      V1.fromBufferAttribute(p, i); V2.fromBufferAttribute(n, i); if (M) { V1.applyMatrix4(M); V2.applyMatrix3(N3).normalize(); }
      b.p.push(V1.x, V1.y, V1.z); b.n.push(V2.x, V2.y, V2.z); b.c.push(COL.r, COL.g, COL.b);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) b.i.push(g.index.getX(i) + b.v); else for (let i = 0; i < p.count; i++) b.i.push(i + b.v);
    b.v += p.count; return this;
  }
  at(x, y, z, ry = 0, rx = 0, rz = 0, sx = 1, sy = 1, sz = 1) { x *= this.fx; ry *= this.fx; rz *= this.fx; M4.compose(V3.set(x, y, z), QUA.setFromEuler(EUL.set(rx, ry, rz, 'YXZ')), V2.set(sx, sy, sz)); return this.base ? M5.multiplyMatrices(this.base, M4) : M4; }
  // środek w poziomie, y = dół; ucinane na wysokości top (przekrój piętra)
  box(mat, x, y, z, w, h, d, color, ry = 0, rx = 0, rz = 0) { if (y >= this.top - 0.01) return this; if (h > this.top - y) h = this.top - y - (this.cut = ((this.cut || 0) + 0.618034) % 1) * 0.013 - (this.base && mat.map ? 0.02 : 0);   // ucięte bryły nie kończą się równo, bo by migotały
    return this.geo(mat, BOX, color, this.at(x, y + h / 2, z, ry, rx, rz, w, h, d)); }
  cyl(mat, x, y, z, r0, r1, h, color, seg = 14, rx = 0, rz = 0) { if (y >= this.top - 0.01) return this; if (h > this.top - y) h = this.top - y - (this.cut = ((this.cut || 0) + 0.618034) % 1) * 0.013 - (this.base && mat.map ? 0.02 : 0);   // ucięte bryły nie kończą się równo, bo by migotały
    return this.geo(mat, new THREE.CylinderGeometry(r1, r0, h, seg), color, this.at(x, y + h / 2, z, 0, rx, rz)); }
  ball(mat, x, y, z, r, color, sy = 1, d = 1) { if (y > this.top) return this; return this.geo(mat, new THREE.IcosahedronGeometry(r, d + 1), color, this.at(x, y, z, 0, 0, 0, 1, sy, 1)); }
  item(x, y, z, ry, fn, fx = 1) { const o = this.base, f = this.fx; this.base = new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z); this.fx = fx; fn(this); this.base = o; this.fx = f; return this; }
  // bryła z zestawu niżej ({ p, n, u, i })
  raw(mat, o, color, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, sx = 1, sy = 1, sz = 1) { let g = RAW.get(o); if (!g) { g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(o.p), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(o.n), 3)); g.setIndex(o.i.length ? Array.from(o.i) : []); RAW.set(o, g); } return this.geo(mat, g, color, this.at(x, y, z, ry, rx, rz, sx, sy, sz)); }
  // płaski wielokąt z podanymi UV w metrach (połać dachu); pts w kolejności przeciwnej do zegara patrząc z zewnątrz
  poly(mat, pts, uv, color) { const p = [], u = [], ix = [], t = 1 / (mat.userData.tile || 1); pts.forEach((q, i) => { p.push(...q); u.push(uv[i][0] * t, uv[i][1] * t); if (i > 1) ix.push(0, i - 1, i); }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(ix); g.computeVertexNormals(); g.own = true; return this.geo(mat, g, color, null); }
  build(group, opt = {}) {
    for (const [mat, b] of this.m) {
      const g = new THREE.BufferGeometry(), t = 1 / (mat.userData.tile || 1), uv = new Float32Array(b.v * 2);
      for (let i = 0; i < b.v; i++) { const x = b.p[i * 3], y = b.p[i * 3 + 1], z = b.p[i * 3 + 2], ax = Math.abs(b.n[i * 3]), ay = Math.abs(b.n[i * 3 + 1]), az = Math.abs(b.n[i * 3 + 2]); const [u, v] = ay >= ax && ay >= az ? [x, z] : ax >= az ? [z, y] : [x, y]; uv[i * 2] = u * t; uv[i * 2 + 1] = v * t; } for (const [k, a] of b.uo) uv.set(a, k * 2);
      g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(b.c, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(b.i);
      const m = new THREE.Mesh(g, mat); m.castShadow = !mat.transparent && opt.cast !== false; m.receiveShadow = !mat.transparent; if (mat.userData.order) m.renderOrder = mat.userData.order; group.add(m);
    }
    this.m.clear(); return group;
  }
}

const wob = (x, y) => Math.sin(x * 3.1 + Math.sin(y * 2.3) * 1.7) * 0.5 + Math.sin(y * 4.7 + Math.sin(x * 3.7) * 1.3) * 0.3 + Math.sin((x + y) * 9.1) * 0.2;

/* ---------- bryły: { p, n, u, i } ---------- */
const cache = new Map(), memo = (k, f) => { let g = cache.get(k); if (!g) cache.set(k, (g = f())); return g; };
function normals(p, i) { const n = new Float32Array(p.length); for (let t = 0; t < i.length; t += 3) { const a = i[t] * 3, b = i[t + 1] * 3, c = i[t + 2] * 3, x1 = p[b] - p[a], y1 = p[b + 1] - p[a + 1], z1 = p[b + 2] - p[a + 2], x2 = p[c] - p[a], y2 = p[c + 1] - p[a + 1], z2 = p[c + 2] - p[a + 2], x = y1 * z2 - z1 * y2, y = z1 * x2 - x1 * z2, z = x1 * y2 - y1 * x2; for (const k of [a, b, c]) { n[k] += x; n[k + 1] += y; n[k + 2] += z; } } for (let k = 0; k < n.length; k += 3) { const l = Math.hypot(n[k], n[k + 1], n[k + 2]) || 1; n[k] /= l; n[k + 1] /= l; n[k + 2] /= l; } return n; }
// prostopadłościan z zaokrąglonymi krawędziami; u biegnie wzdłuż słojów (najdłuższy bok)
const rbox = (w, h, d, r = 0.006, s = 1) => memo(`b${w.toFixed(4)},${h.toFixed(4)},${d.toFixed(4)},${r},${s}`, () => {
  const D = [w, h, d], p = [], n = [], u = [], ix = []; r = Math.min(r, w / 2.02, h / 2.02, d / 2.02); const gr = D.indexOf(Math.max(...D)), L = a => { const e = [], k = D[a] / 2 - r; for (let i = 0; i <= s; i++) e.push([-k, Math.tan(((i / s - 1) * PI) / 4)]); for (let i = 0; i <= s; i++) e.push([k, Math.tan(((i / s) * PI) / 4)]); return e; };
  for (let a = 0; a < 3; a++) for (const sg of [-1, 1]) { const b = (a + 1) % 3, c = (a + 2) % 3, B = L(b), C = L(c), o = p.length / 3, m = B.length; for (const e of C) for (const f of B) { const l = Math.hypot(1, f[1], e[1]), v = [0, 0, 0], q = [0, 0, 0]; v[a] = sg / l; v[b] = f[1] / l; v[c] = e[1] / l; q[a] = sg * (D[a] / 2 - r) + r * v[a]; q[b] = f[0] + r * v[b]; q[c] = e[0] + r * v[c]; p.push(...q); n.push(...v); u.push(...(gr === c ? [q[c], q[b]] : [q[b], q[c]])); }
    for (let j = 0; j < m - 1; j++) for (let i = 0; i < m - 1; i++) { const k = o + j * m + i; sg > 0 ? ix.push(k, k + 1, k + m + 1, k, k + m + 1, k + m) : ix.push(k, k + m + 1, k + 1, k, k + m, k + m + 1); } }
  return { p, n, u, i: ix };
});
const cyl = (r0, r1, h, seg = 16) => memo(`c${r0},${r1},${h},${seg}`, () => { const g = new THREE.CylinderGeometry(r1, r0, h, seg).translate(0, h / 2, 0), u = g.attributes.uv.array.slice(); for (let i = 0; i < u.length; i += 2) { u[i] *= TAU * Math.max(r0, r1); u[i + 1] *= h; } return { p: g.attributes.position.array, n: g.attributes.normal.array, u, i: g.index.array }; });
const grid = (nu, nv, f, two = false) => { const p = [], u = [], ix = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const q = f(i / nu, j / nv); p.push(q[0], q[1], q[2]); u.push(q[3] ?? q[0], q[4] ?? q[2]); } for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const k = j * (nu + 1) + i, m = k + nu + 1; ix.push(k, k + 1, m + 1, k, m + 1, m); } return { p, n: normals(p, ix), u, i: ix }; };
// pierścienie superelipsy [a, b, y, wykładnik, x, z] połączone powierzchnią (wanny, miski, siedziska)
const loft = (R, seg = 40) => { const p = [], u = [], ix = []; R.forEach(([a, b, y, e = 2, cx = 0, cz = 0]) => { for (let i = 0; i <= seg; i++) { const t = (i / seg) * TAU, c = Math.cos(t), s = Math.sin(t); p.push(cx + a * Math.sign(c) * Math.abs(c) ** (2 / e), y, cz + b * Math.sign(s) * Math.abs(s) ** (2 / e)); u.push((i / seg) * TAU * Math.max(a, 0.05), y); } }); const m = seg + 1; for (let j = 0; j < R.length - 1; j++) for (let i = 0; i < seg; i++) { const k = j * m + i; ix.push(k, k + m, k + m + 1, k, k + m + 1, k + 1); } const n = normals(p, ix); for (let j = 0; j < R.length; j++) for (let a = 0; a < 3; a++) { const k = (j * m) * 3 + a, l = (j * m + seg) * 3 + a, v = (n[k] + n[l]) / 2; n[k] = n[l] = v; } return { p, n, u, i: ix }; };
const lathe = (P, seg = 24) => loft(P.map(([r, y]) => [Math.max(r, 0.0005), Math.max(r, 0.0005), y, 2]), seg);
const tube = (pts, r = 0.01, seg = 8, n = 24) => { const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)), false, 'catmullrom', 0.35), n, r, seg); return { p: g.attributes.position.array, n: g.attributes.normal.array, u: g.attributes.uv.array, i: g.index.array }; };
const pillow = (w, h, t, k = 0) => { const N = 12, side = s => grid(N, N, (a, b) => { const x = a * 2 - 1, y = b * 2 - 1, e = Math.pow(Math.max(0, (1 - x ** 4) * (1 - y ** 4)), 0.55), X = (w / 2) * x * (1 - 0.07 * (1 - y * y) * x * x), Y = (h / 2) * y * (1 - 0.07 * (1 - x * x) * y * y); return [X * s, Y, s * ((t / 2) * e + wob(x * 1.4 + k, y * 1.4 + s) * 0.012 * e), X, Y]; }), A = side(1), B = side(-1), o = A.p.length / 3; return { p: [...A.p, ...B.p], n: [...A.n, ...B.n], u: [...A.u, ...B.u], i: [...A.i, ...B.i.map(v => v + o)] }; };
// lżejsze wersje do makiety: listewki bez zaokrągleń, rurki i poduszki z mniejszej liczby ścianek
const pbox = (w, h, d) => memo(`p${w.toFixed(4)},${h.toFixed(4)},${d.toFixed(4)}`, () => { const g = new THREE.BoxGeometry(w, h, d); return { p: g.attributes.position.array, n: g.attributes.normal.array, u: g.attributes.uv.array, i: g.index.array }; });
const rboxL = (w, h, d, r = 0.006, s = 1) => (r <= 0.012 ? pbox(w, h, d) : rbox(w, h, d, r, Math.min(s, 2))), tubeL = (pts, r, seg = 8, n = 24) => tube(pts, r, Math.min(seg, 6), Math.max(3, Math.ceil(n * 0.45)));
export { rbox, cyl, grid, loft, lathe, tube, pillow, wob, hash, noise, rboxL, tubeL };
