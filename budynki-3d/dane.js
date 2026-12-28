// Budynek przykładowy: plany, mieszkania, ceny (wszystko fikcyjne).
// Układ: x = wschód, z = południe, metry. Pokój = nazwa + prostokąty [x0, z0, x1, z1].
export const H = 3, SLAB = 0.3, BASE = 0.45, FLOORS = 5;
export const LAT = 52, LON = 19.5, DAY = 135;           // 15 maja, środek Polski

const R = (n, ...r) => ({ n, r });
const D = (ax, c, m, w = 0.85) => ({ ax, c, m, w });    // drzwi: ściana x=c (ax 'x') albo z=c (ax 'z'), środek m
const f = (k, x, z, ry = 0, ...a) => ({ k, x, z, ry, a }); // mebel
const P = Math.PI, Q = P / 2;

const A = {   // narożne południe, 3 pokoje
  rooms: [R('Salon z aneksem', [-10, 1.5, -5.5, 6]), R('Sypialnia', [-14, 2.5, -10, 6]), R('Pokój', [-14, -0.3, -10, 2.5]), R('Łazienka', [-10, -0.3, -7.7, 1.5]), R('Hol', [-7.7, -0.3, -5.5, 1.5])],
  doors: [D('x', -5.5, 0.2, 0.9), D('z', 1.5, -6.6, 1), D('x', -7.7, 0.6, 0.8), D('x', -10, 3.2), D('x', -10, 2, 0.8)],
  furn: [f('kitchen', -5.91, 3.22, -Q, 2.44), f('table', -7.5, 2.75, 0, 1.2, 0.8, 4), f('rug', -8.45, 4.95, 0, 2.2, 2), f('sofa', -9.49, 5, Q, 1.84), f('coffee', -8.3, 4.95), f('tv', -5.79, 5.2, -Q, 1.17), f('plant', -9.74, 3.89, 0, 0.18),
    f('rug', -12, 4.6, 0, 2.6, 1.8), f('bed', -12, 3.65, 0, 1.6), f('wardrobe', -10.36, 4.95, -Q, 1.8),
    f('bed', -12.89, 0.36, Q, 0.9), f('desk', -11.6, 2.15, P), f('wardrobe', -10.36, 0.4, -Q, 1.1), f('rug', -12.3, 1.35, 0, 1.6, 1.1),
    f('bath', -9.575, 0.63, Q, 1.6), f('wc', -8.55, 0.08), f('basin', -8.6, 1.22, P), f('shoes', -7.1, -0.05)],
};
const B = {   // kawalerka południe
  rooms: [R('Pokój z aneksem', [-5.5, 2.7, 0, 6], [-3.5, 2, 0, 2.7]), R('Łazienka', [-5.5, 0.7, -3.5, 2.7]), R('Hol', [-3.5, 0.7, 0, 2])],
  doors: [D('z', 0.7, -1.2, 0.9), D('z', 2, -1.2, 1), D('x', -3.5, 1.35, 0.8)],
  furn: [f('kitchen', -4.43, 3.05, 0, 1.9), f('table', -3, 3.75, 0, 0.8, 0.8, 2), f('rug', -1.9, 4.9, 0, 2, 1.9), f('sofa', -0.57, 4.9, -Q, 1.9), f('coffee', -1.75, 4.9), f('tv', -5.21, 5, Q, 1.2), f('plant', -0.56, 3.36, 0, 0.42),
    f('shower', -4.935, 1.265), f('wc', -4.05, 1.08), f('basin', -4.25, 2.42, P), f('washer', -5.08, 2.36, P), f('wardrobe', -2.4, 1.1, 0, 1.1)],
};
const M = {   // środek południe, 3 pokoje
  rooms: [R('Salon z aneksem', [-2.6, 2.3, 2.2, 6], [-5.5, 0.7, -1.6, 2.3]), R('Sypialnia', [2.2, 2.3, 5.5, 6]), R('Pokój', [-5.5, 2.3, -2.6, 6]), R('Hol', [-1.6, 0.7, 1.6, 2.3]), R('Łazienka', [1.6, 0.7, 3.8, 2.3]), R('Garderoba', [3.8, 0.7, 5.5, 2.3])],
  doors: [D('z', 0.7, 0, 0.9), D('z', 2.3, 0, 1.1), D('x', 1.6, 1.5, 0.8), D('x', 2.2, 3), D('x', -2.6, 3), D('z', 2.3, 4.62, 1)],
  furn: [f('kitchen', -3.7, 1.11, 0, 3.3), f('table', -1.15, 3.7, 0, 1, 0.8, 4), f('rug', 0.5, 4.9, 0, 2, 2), f('sofa', 1.69, 4.8, -Q, 2.1), f('coffee', 0.45, 4.8), f('tv', -2.33, 5, Q, 1.3),
    f('bed', 4.32, 4.12, -Q, 1.6), f('tv', 2.43, 5.05, Q, 1.1), f('wardrobe', 5.1, 1.53, -Q, 1.4), f('shelf', 4.02, 1.45, Q, 1.2),
    f('bed', -4.87, 3.42, 0, 0.9), f('desk', -5.09, 5.26, Q), f('wardrobe', -2.94, 4.6, -Q, 1.6), f('rug', -3.85, 4.3, 0, 1, 1.6),
    f('bath', 3.375, 1.53, Q, 1.42), f('wc', 2.4, 1.08), f('basin', 2.5, 2.03, P)],
};
const E = {   // narożne północ-wschód, 3 pokoje
  rooms: [R('Salon z aneksem', [3, -6, 5.5, -1.3], [5.5, -6, 8.2, -3.6], [5.5, -3.6, 6.6, -1.5]), R('Sypialnia', [10.8, -4, 14, -0.3]), R('Pokój', [8.2, -6, 10.8, -1.5]), R('Hol', [5.5, -1.5, 10.8, -0.3]), R('Łazienka', [6.6, -3.6, 8.2, -1.5]), R('Garderoba', [10.8, -6, 14, -4])],
  doors: [D('x', 5.5, -0.8, 0.9), D('z', -1.5, 6.05, 0.85), D('z', -1.5, 7.4, 0.75), D('z', -1.5, 9.5), D('x', 10.8, -0.9, 0.8), D('z', -4, 12.4, 0.8)],
  furn: [f('kitchen', 3.41, -2.95, Q, 2.7), f('table', 5, -2.7, 0, 0.9, 1.2, 4), f('rug', 6.2, -4.75, 0, 2.2, 1.9), f('sofa', 7.68, -4.8, -Q, 2), f('coffee', 6.45, -4.8), f('tv', 3.29, -5.2, Q, 1.1),
    f('bed', 8.78, -4.88, 0, 0.9), f('desk', 10.45, -3.8, -Q), f('wardrobe', 8.54, -2.6, Q, 1.4), f('rug', 9.8, -4.5, 0, 1, 1.6),
    f('bed', 12.72, -1.48, P, 1.4), f('wardrobe', 11.14, -2.75, Q, 1.6), f('wardrobe', 11.14, -4.98, Q, 1.8), f('shelf', 13.32, -5.79, 0, 1.1),
    f('shower', 7.105, -3.095), f('wc', 7.88, -3.1, -Q), f('basin', 7.92, -2.2, -Q), f('shoes', 8.6, -0.55, P)],
};
const PH = {  // penthouse zachód, 4 pokoje z tarasem
  rooms: [R('Salon', [-7, 0.2, 0, 3.6]), R('Kuchnia z jadalnią', [-11.5, 0.2, -7, 3.6]), R('Sypialnia', [-11.5, -2.4, -7.6, 0.2]), R('Pokój', [-11.5, -6, -7.6, -2.4]), R('Gabinet', [-7.6, -6, -3, -3.6]), R('Hol', [-7.6, -1.3, -1.5, 0.2], [-7.6, -3.6, -5.4, -1.3]), R('Łazienka', [-5.4, -3.6, -3, -1.3])],
  doors: [D('x', -1.5, -0.55, 0.9), D('z', 0.2, -4, 1.6), D('x', -7, 1.9, 2.4), D('x', -5.4, -2.2, 0.8), D('x', -7.6, -0.9), D('x', -7.6, -3), D('z', -3.6, -6.5)],
  furn: [f('rug', -1.95, 1.85, 0, 2.7, 2.1), f('sofa', -1.96, 0.77, 0, 2.36), f('coffee', -1.95, 2), f('tv', -0.29, 2.55, -Q, 1.4), f('armchair', -3.6, 2.6, P * 0.8), f('plant', -6.5, 2.86, 0, 0.42), f('shelf', -5.9, 0.42, 0, 1.6), f('plant', -0.43, 0.63, 0, 0.3),
    f('kitchen', -9.4, 0.55, 0, 3.8), f('table', -9.2, 2.35, 0, 2, 0.95, 6),
    f('bed', -10.39, -1.1, Q, 1.4), f('wardrobe', -8.46, -2.06, 0, 1.55),
    f('bed', -10.9, -4.89, 0, 0.9), f('desk', -7.95, -5, -Q), f('wardrobe', -10.2, -2.74, P, 1.9), f('rug', -9.3, -4.4, 0, 1.6, 2),
    f('desk', -5.2, -5.68, 0), f('sofa', -7.09, -4.95, Q, 1.7), f('shelf', -3.28, -4.6, -Q, 1.5), f('rug', -5.3, -4.7, 0, 1.8, 1.4),
    f('bath', -4.2, -3.17, 0, 1.68), f('wc', -3.38, -2.25, -Q), f('basin', -4.2, -1.58, P)],
};
const mirror = L => ({
  rooms: L.rooms.map(r => ({ n: r.n, r: r.r.map(([a, b, c, d]) => [-c, b, -a, d]) })),
  doors: L.doors.map(d => (d.ax === 'x' ? { ...d, c: -d.c } : { ...d, m: -d.m })),
  furn: L.furn.map(o => ({ ...o, x: -o.x, ry: -o.ry })),
});
const [A2, B2, E2, PH2] = [A, B, E, PH].map(mirror);
const T1 = [E2, A, B, B2, A2, E], T2 = [E2, A, M, A2, E], T3 = [PH, PH2];
export const CORE = [R('Klatka', [-3, -6, 3, -1.3])];
export const CORRIDOR = fl => R('Korytarz', fl === 4 ? [-1.5, -1.3, 1.5, 0.2] : [-5.5, -1.3, 5.5, 0.7]);

//             parter    1 piętro  2 piętro  3 piętro  4 piętro     w = wolne, r = rezerwacja, s = sprzedane
const STATUS = ['wswrsw', 'swwsr', 'wwrssw', 'rswws', 'wr'];
export const STATUS_NAME = { w: 'wolne', r: 'rezerwacja', s: 'sprzedane' };
const area = r => r.r.reduce((s, [a, b, c, d]) => s + (c - a) * (d - b), 0);
const inset = r => area(r) * 0.965;                      // powierzchnia po odjęciu ścian działowych
export const APTS = [];
for (let fl = 0; fl < FLOORS; fl++) (fl === 4 ? T3 : fl % 2 ? T2 : T1).forEach((L, i) => {
  const rooms = L.rooms.map(r => ({ ...r, m2: Math.round(inset(r) * 10) / 10 }));
  const m2 = Math.round(rooms.reduce((s, r) => s + r.m2, 0) * 10) / 10;
  const count = rooms.filter(r => /Salon|Sypialnia|Pokój|Gabinet/.test(r.n)).length;
  const per = fl === 4 ? 15400 : 12100 + fl * 260 + (count === 1 ? 900 : 0);
  const id = `${fl}.${i + 1}`;
  APTS.push({
    id, fl, st: STATUS[fl][i], rooms, m2, count, L, per, price: Math.round((m2 * per) / 100) * 100, old: Math.round((m2 * (per - 300)) / 100) * 100,
    lit: (fl * 7 + i * 5) % 4 !== 1, rects: rooms.flatMap(r => r.r),
  });
});

// Ściany z krawędzi pokoi: zewnętrzne, między mieszkaniami i działowe; otwory drzwiowe wycięte.
export function wallsOf(fl) {
  const rooms = [...APTS.filter(a => a.fl === fl).flatMap(a => a.rooms.map(r => ({ ...r, apt: a.id }))), ...CORE.map(r => ({ ...r, apt: 'core' })), { ...CORRIDOR(fl), apt: 'core' }];
  const doors = [...APTS.filter(a => a.fl === fl).flatMap(a => a.L.doors), { ax: 'z', c: -1.3, m: 0, w: 1.7 }];
  const at = (x, z) => rooms.find(r => r.r.some(([a, b, c, d]) => x > a && x < c && z > b && z < d));
  const out = [];
  for (const ax of ['x', 'z']) {
    const lines = new Map();
    for (const r of rooms) for (const [a, b, c, d] of r.r) for (const [k, s, e] of ax === 'x' ? [[a, b, d], [c, b, d]] : [[b, a, c], [d, a, c]]) {
      const key = k.toFixed(2); if (!lines.has(key)) lines.set(key, new Set()); lines.get(key).add(s).add(e);
    }
    for (const [key, set] of lines) {
      const c = +key, pts = [...set].sort((p, q) => p - q); let cur = null;
      const flush = () => { if (cur) out.push(cur); cur = null; };
      for (let i = 0; i < pts.length - 1; i++) {
        const s = pts[i], e = pts[i + 1], m = (s + e) / 2, E1 = 0.02;
        const p = ax === 'x' ? at(c - E1, m) : at(m, c - E1), q = ax === 'x' ? at(c + E1, m) : at(m, c + E1);
        if (p === q || (!p && !q)) { flush(); continue; }
        const type = !p || !q ? 'ext' : p.apt === q.apt ? 'part' : 'party', room = p || q;
        const id = type === 'ext' ? room : type;
        if (cur && cur.key === id && Math.abs(cur.e - s) < 0.001) cur.e = e;
        else { flush(); cur = { ax, c, s, e, type, key: id, room, out: p ? 1 : -1, doors: [] }; }
      }
      flush();
    }
  }
  for (const w of out) w.doors = doors.filter(d => d.ax === w.ax && Math.abs(d.c - w.c) < 0.03 && d.m > w.s && d.m < w.e).sort((a, b) => a.m - b.m);
  return out;
}
// Okno albo drzwi balkonowe dla ściany zewnętrznej
export function openingOf(w, fl) {
  const len = w.e - w.s, n = w.room.n, m = (w.s + w.e) / 2;
  if (/Salon|aneks|Kuchnia/.test(n)) return len >= 2.6 ? { m, w: Math.min(len - 0.9, fl === 4 ? 5.2 : 3.4), y0: 0.03, y1: 2.5, slide: true } : { m, w: len - 0.8, y0: 0.7, y1: 2.5 };
  if (/Sypialnia|Pokój|Gabinet/.test(n)) return { m, w: Math.min(1.9, len - 1), y0: 0.55, y1: 2.5 };
  if (/Garderoba|Łazienka/.test(n)) return { m, w: 0.6, y0: 1.5, y1: 2.5 };
  if (n === 'Klatka' && w.ax === 'z') return { m, w: 2.4, y0: fl ? 0.3 : 0.03, y1: 2.7, stair: true };
  return null;
}

// Prawdziwa pozycja słońca: hour w czasie letnim (UTC+2)
export function sunAt(hour) {
  const rad = P / 180, B0 = (360 / 365) * (DAY - 81) * rad;
  const eot = 9.87 * Math.sin(2 * B0) - 7.53 * Math.cos(B0) - 1.5 * Math.sin(B0);
  const dec = 23.45 * Math.sin(B0) * rad, lat = LAT * rad;
  const h = (hour - 2 + LON / 15 + eot / 60 - 12) * 15 * rad;
  const el = Math.asin(Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(h));
  const az = Math.atan2(Math.sin(h), Math.cos(h) * Math.sin(lat) - Math.tan(dec) * Math.cos(lat)) + P;   // od północy, zgodnie z zegarem
  return { el, az, x: Math.sin(az) * Math.cos(el), y: Math.sin(el), z: -Math.cos(az) * Math.cos(el) };
}
// Godziny słońca w oknach salonu (bez zacienienia przez otoczenie)
export function sunHours(apt) {
  const ws = wallsOf(apt.fl).filter(w => w.type === 'ext' && w.room.apt === apt.id && /Salon|aneks|Kuchnia/.test(w.room.n) && openingOf(w, apt.fl));
  const out = []; let a = null;   // lista przedziałów [od, do]
  for (let t = 5; t <= 21; t += 0.25) { const s = sunAt(t), on = s.y > 0.05 && ws.some(w => (w.ax === 'x' ? s.x : s.z) * w.out > 0.12); if (on && a === null) a = t; if (!on && a !== null) { out.push([a, t - 0.25]); a = null; } }
  if (a !== null) out.push([a, 21]); return out.filter(([p, q]) => q - p >= 0.5);
}
export function facing(apt) {
  const s = new Set(wallsOf(apt.fl).filter(w => w.type === 'ext' && w.room.apt === apt.id && openingOf(w, apt.fl)).map(w => (w.ax === 'x' ? (w.out > 0 ? 'wschód' : 'zachód') : w.out > 0 ? 'południe' : 'północ')));
  return ['południe', 'wschód', 'zachód', 'północ'].filter(x => s.has(x));
}

// Style wnętrz: te same kolory mebli w makiecie i podczas spaceru
const STYLES = [
  { sofa: 0xd8cfc0, acc: [0xb5654a, 0xd2a04a, 0x6f7f62], front: 0xe9e6df, up: 0xe9e6df, wood: 1.28, bed: 0x9a8f80, duvet: 0xeae4d8, cur: 0xefe8da, rug: 0xd9cfbe, wall: 0xf3f0e9, feat: 0xc9b8a2, arm: 'lounge', leg: 'wood' },
  { sofa: 0x7d8a86, acc: [0xd2a04a, 0xe6ddcc, 0x35566b], front: 0x59655d, up: 0xeae7e0, wood: 1.12, bed: 0x5f6b66, duvet: 0xe4e2dc, cur: 0xdcd8cc, rug: 0xc8c4b8, wall: 0xf2f0ea, feat: 0xaab3a4, arm: 'fotel', leg: 'black' },
  { sofa: 0x9b6f55, acc: [0xe6dccb, 0x35566b, 0xb98d5f], front: 0xd9d1c3, up: 0xd9d1c3, wood: 0.92, bed: 0x7a6656, duvet: 0xefeae1, cur: 0xe6ddcd, rug: 0xcbbda8, wall: 0xf4f1ea, feat: 0xd8c0aa, arm: 'fotel', leg: 'black' },
  { sofa: 0x5f7484, acc: [0xc98c5a, 0xe9e2d2, 0x8a9aa3], front: 0x3f4a54, up: 0xeceae5, wood: 1.2, bed: 0x4f6070, duvet: 0xe6e8ea, cur: 0xe3e3df, rug: 0xbfc4c6, wall: 0xf1f0ec, feat: 0xa9b6bf, arm: 'lounge', leg: 'wood' },
];
export const styleOf = a => STYLES[(a.fl * 2 + +a.id.split('.')[1]) % 4];
