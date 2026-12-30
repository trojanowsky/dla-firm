// Osiedle przykładowe: domy, działki, style, ceny (wszystko fikcyjne).
// Świat: x = wschód, z = południe, metry. Plan domu ma front (ulicę) w −z i ogród w +z, potem jest ustawiany na działce.
export const H = 3, SLAB = 0.3, BASE = 0.3, WALL = 0.3, HP = 0.15;   // HP = połowa ściany między domami
const PLACE = globalThis.OSIEDLE_MIEJSCE || { lat: 52, lon: 19.5, utc: 2 };   // środek Polski; wersja angielska podaje własne miejsce
export const LAT = PLACE.lat, LON = PLACE.lon, DAY = 135;             // 15 maja
const PI = Math.PI, Q = PI / 2;
const R = (n, ...r) => ({ n, r });
const D = (ax, c, m, w = 0.85, o) => ({ ax, c, m, w, ...o });         // drzwi: ściana x=c (ax 'x') albo z=c (ax 'z'), środek m
const O = (ax, c, m, w, y0, y1, o) => ({ ax, c, m, w, y0, y1, ...o }); // okno
const f = (k, x, z, ry = 0, ...a) => ({ k, x, z, ry, a });            // mebel
const LOW = 0.03, TOP = 2.42;

/* ---------- trzy typy domów ---------- */
const A = {   // szeregówka 6,2 × 9,6 m
  name: 'Szeregowy', w: 6.2, per: 8900, party: [-3.1, 3.1], mass: [[[-3.1, -4.8, 3.1, 4.8]], [[-3.1, -4.8, 3.1, 4.8]]],
  stairs: { r: [-2.94, -3.75, -2, 0.15], open: 1 }, entry: -1.48, park: [0.15, 3], terrace: [[-2.85, 5.1, 2.85, 8]], patio: [f('stol', 1.25, 6.85, 0, 1.5), f('donica', -2.5, 7.5, Q, 0.8), f('grill', -2.5, 5.75, Q)],
  acc: [{ s: -1, a: -9, b: -0.55 }, { s: 1, a: -2.05, b: 2.95, fl: 0 }],
  fl: [{
    rooms: [R('Salon z jadalnią', [-3.1, 0.3, 3.1, 4.8], [-0.9, -1.2, 3.1, 0.3]), R('Kuchnia', [0.7, -4.8, 3.1, -1.2]), R('WC', [-0.9, -4.8, 0.7, -2.5]), R('Schowek', [-0.9, -2.5, 0.7, -1.2]), R('Hol', [-3.1, -4.8, -0.9, 0.3])],
    doors: [D('z', -4.8, -1.48, 1, { entry: 1 }), D('z', 0.3, -1.45, 0.96), D('x', -0.9, -3.75, 0.8), D('x', -0.9, -1.85, 0.75), D('z', -1.2, 1.9, 1.9)],
    wins: [O('z', -4.8, 1.75, 1.5, 0.98, TOP), O('z', -4.8, -0.1, 0.6, 1.5, TOP), O('z', -4.8, -2.45, 0.5, 0.1, 2.3), O('z', 4.8, 0.45, 4.2, LOW, TOP, { slide: 1, exit: 'Taras' })],
    furn: [f('kitchen', 2.65, -3, -Q, 3.4), f('table', 1.62, 0.5, 0, 1.6, 0.9, 6), f('rug', -0.75, 3.05, 0, 2.7, 2.2), f('sofa', 0.92, 3.05, -Q, 2.1), f('coffee', -0.25, 3.05), f('tv', -2.77, 3.05, Q, 1.45), f('plant', -2.58, 4.4, 0, 0.36), f('shelf', 2.77, 2.7, -Q, 1.6), f('armchair', 2.2, 4.12, -2.5), f('plant', -2.55, 0.78, 0, 0.3),
      f('wc', 0.38, -3.95, -Q), f('basin', -0.32, -2.79, PI), f('shelf', 0.47, -1.85, -Q, 1.1), f('washer', -0.15, -2.16, 0)],
  }, {
    rooms: [R('Sypialnia', [-0.2, 1.4, 3.1, 4.8]), R('Garderoba', [0.8, 0.3, 3.1, 1.4]), R('Pokój', [-3.1, 1.4, -0.2, 4.8]), R('Pokój', [-0.9, -4.8, 3.1, -1.8]), R('Łazienka', [-0.9, -1.8, 3.1, 0.3]), R('Hol', [-3.1, -4.8, -0.9, 1.4], [-0.9, 0.3, 0.8, 1.4])],
    doors: [D('z', 1.4, 0.32, 0.8), D('z', 1.4, 1.75, 0.96), D('z', 1.4, -1.6, 0.8), D('x', -0.9, -2.45, 0.8), D('x', -0.9, -0.7, 0.8)],
    wins: [O('z', 4.8, 1.4, 1.9, 0.1, TOP, { fr: 1 }), O('z', 4.8, -1.65, 1.5, 0.85, TOP), O('z', -4.8, 1.35, 1.9, 0.85, TOP), O('z', -4.8, -1.75, 1.2, 0.85, TOP)],
    furn: [f('rug', 1.25, 3.1, 0, 2.1, 2.5), f('bed', 1.88, 3.1, -Q, 1.6), f('tv', 0.03, 3.35, Q, 1.1), f('shelf', 1.72, 0.52, 0, 1.6), f('shelf', 2.78, 0.88, -Q, 0.9),
      f('bed', -2.42, 2.52, 0, 0.9), f('desk', -0.56, 4.05, -Q), f('wardrobe', -0.54, 2.35, -Q, 1.4), f('rug', -1.45, 3.4, 0, 1.1, 1.6),
      f('bed', 1.88, -2.36, -Q, 0.9), f('desk', 1.5, -4.44, 0), f('wardrobe', -0.56, -4, Q, 1.4), f('rug', 0.7, -3.25, 0, 1.5, 1),
      f('bath', 2.09, -1.36, 0, 1.68), f('wc', 0.62, -1.48), f('basin', 1, 0.02, PI), f('basin', 0.1, 0.02, PI), f('washer', 2.6, -0.03, PI), f('plant', -2.55, -4.32, 0, 0.32)],
  }],
};
const B = {   // bliźniak 8,2 × 10 m z garażem w bryle
  name: 'Bliźniak', w: 8.2, per: 9300, party: [-4.1], mass: [[[-4.1, -5, 4.1, 5]], [[-4.1, -5, 4.1, 5]]],
  stairs: { r: [-0.1, -3.75, 0.84, 0.15], open: -1 }, entry: -0.75, park: [1.05, 4.05], terrace: [[-3.8, 5.3, 4.1, 8.6]], patio: [f('lounge', -2.1, 7.2, 0), f('stol', 2.35, 7.15, 0, 1.6), f('donica', 0.35, 8.25, 0, 1), f('grill', 3.72, 6.02, -Q)],
  acc: [{ s: -1, a: -1.35, b: 0.95 }, { s: 1, a: -3, b: 2.2, fl: 0 }],
  fl: [{
    rooms: [R('Salon z aneksem', [-4.1, 0.6, 4.1, 5]), R('Gabinet', [-4.1, -5, -1.5, -1.7]), R('Łazienka', [-4.1, -1.7, -1.5, 0.6]), R('Hol', [-1.5, -5, 0.9, 0.6]), R('Garaż', [0.9, -5, 4.1, 0.6])],
    doors: [D('z', -5, -0.75, 1, { entry: 1 }), D('x', -1.5, -3.4, 0.8), D('x', -1.5, -0.6, 0.8), D('z', 0.6, -0.75, 1.1), D('x', 0.9, -4.36, 0.8)],
    wins: [O('z', -5, -2.75, 1.5, 0.85, TOP), O('z', -5, 0.3, 0.5, 0.1, 2.3), O('z', 5, -0.4, 4.8, LOW, TOP, { slide: 1, exit: 'Taras' }), O('x', 4.1, 3.2, 1.6, 0.85, TOP), O('x', 4.1, -2.4, 1.1, 1.6, 2.3)],
    gate: O('z', -5, 2.55, 2.6, 0, 2.25),
    furn: [f('kitchen', 2.5, 1.03, 0, 2.9), f('table', 2.55, 2.85, 0, 1.6, 0.9, 6), f('rug', -2.1, 3.1, 0, 2.7, 2.4), f('sofa', -0.62, 3.1, -Q, 2.2), f('coffee', -1.8, 3.1), f('tv', -3.77, 3.1, Q, 1.6), f('plant', -3.56, 4.42, 0, 0.32), f('shelf', -2.7, 0.82, 0, 1.9), f('plant', 3.42, 4.45, 0, 0.3),
      f('desk', -3.64, -3.55, Q), f('sofa', -2.75, -2.21, PI, 1.7), f('shelf', -1.73, -4.4, -Q, 0.9), f('rug', -2.6, -3.5, 0, 1.4, 1.6),
      f('shower', -3.49, -1.19), f('wc', -3.68, -0.12, Q), f('basin', -2.83, 0.31, PI), f('washer', -1.98, 0.25, PI),
      f('regal', 2.5, 0.24, PI, 2.6), f('rower', 3.72, -2.6, Q), f('opony', 3.6, -4.45)],
  }, {
    rooms: [R('Sypialnia', [-4.1, 1.3, 0, 5]), R('Garderoba', [-4.1, -0.9, -1.5, 1.3]), R('Pokój', [0, 1.3, 4.1, 5]), R('Pokój', [0.9, -5, 4.1, -1.6]), R('Pokój', [-4.1, -5, -1.5, -0.9]), R('Łazienka', [0.9, -1.6, 4.1, 1.3]), R('Hol', [-1.5, -5, 0.9, 1.3])],
    doors: [D('z', 1.3, -0.78, 0.8), D('z', 1.3, -2.6, 0.8), D('z', 1.3, 0.46, 0.8), D('x', 0.9, -4.36, 0.8), D('x', -1.5, -2.4, 0.8), D('x', 0.9, 0.72, 0.8)],
    wins: [O('z', 5, -2.1, 2.3, 0.1, TOP, { fr: 1 }), O('z', 5, 1.98, 1.9, 0.85, TOP), O('z', -5, 2.55, 1.8, 0.85, TOP), O('z', -5, -2.75, 1.5, 0.85, TOP), O('x', 4.1, -0.65, 1.1, 1.4, TOP), O('z', -5, -0.2, 1.2, 0.85, TOP), O('x', 4.1, -4.3, 0.8, 0.85, TOP), O('x', 4.1, 2.9, 1.1, 1, TOP)],
    furn: [f('rug', -2.3, 3.35, 0, 2.4, 2.5), f('bed', -2.88, 3.35, Q, 1.6), f('tv', -0.23, 3.5, -Q, 1.3), f('shelf', -3.77, 0.2, Q, 1.9), f('shelf', -2.3, -0.67, 0, 1.4),
      f('bed', 3.52, 2.43, 0, 0.9), f('desk', 3.78, 4.32, -Q), f('wardrobe', 0.35, 3.5, Q, 1.8), f('shelf', 2.1, 1.53, 0, 1.3), f('rug', 2, 3.4, 0, 1.4, 1.8),
      f('bed', 3.52, -2.72, PI, 0.9), f('desk', 2.42, -4.64), f('wardrobe', 2.02, -1.95, PI, 1.6), f('rug', 2.3, -3.3, 0, 1.3, 1),
      f('bed', -3.45, -2.02, PI, 0.9), f('desk', -3.64, -4.25, Q), f('wardrobe', -1.85, -1.45, -Q, 0.95), f('shelf', -1.73, -4.2, -Q, 1.1), f('rug', -2.5, -3.4, 0, 1, 1.5),
      f('bath', 3.67, -0.66, -Q, 1.68), f('shower', 3.59, 0.78, PI), f('basin', 1.55, -1.32), f('wc', 2.5, -1.28), f('plant', -1.12, -4.55, 0, 0.3)],
  }],
};
const C = {   // wolnostojący 9 × 9,2 m, garaż z tarasem na dachu
  name: 'Wolnostojący', w: 9, per: 10200, party: [], mass: [[[-4.5, -4.6, 4.5, 4.6], [4.5, -4, 8.1, 2.2]], [[-4.5, -4.6, 4.5, 4.6]]],
  stairs: { r: [0.31, -3.75, 1.25, 0.15], open: -1 }, entry: -0.45, park: [4.75, 7.85], terrace: [[-4.8, 4.9, 3.6, 8.4], [-6.3, 1.1, -4.8, 8.4]], patio: [f('lounge', -2.7, 7.1, 0), f('stol', 1.85, 7, 0, 1.8), f('donica', -0.5, 8.1, 0, 1), f('grill', 3.2, 5.64, -Q), f('lezak', -5.55, 3.2, 0), f('lezak', 6.1, 1.1, PI, 1), f('lezak', 7.1, 1.1, PI, 1), f('donica', 7.7, -2.9, Q, 1.4, 1), f('donica', 5.6, -3.5, 0, 1.2, 1)],
  acc: [{ s: -1, a: -1.15, b: 1.1 }, { s: 1, a: -3.9, b: 3.2, fl: 0 }, { s: 1, a: -3.6, b: -0.8, fl: 1 }],
  fl: [{
    rooms: [R('Salon z kuchnią', [-4.5, 0.4, 4.5, 4.6], [1.3, -2.2, 4.5, 0.4]), R('Gabinet', [-4.5, -4.6, -1.2, -1.5]), R('Łazienka', [-4.5, -1.5, -1.2, 0.4]), R('Pralnia', [1.3, -4.6, 4.5, -2.2]), R('Hol', [-1.2, -4.6, 1.3, 0.4]), R('Garaż', [4.5, -4, 8.1, 2.2])],
    doors: [D('z', -4.6, -0.45, 1.05, { entry: 1 }), D('x', -1.2, -3, 0.8), D('x', -1.2, -0.6, 0.8), D('z', 0.4, -0.45, 1.2), D('z', -2.2, 2.35, 0.8), D('x', 4.5, -3.2, 0.8)],
    wins: [O('z', -4.6, -2.85, 1.8, 0.85, TOP), O('x', -4.5, -0.55, 0.7, 1.5, TOP), O('z', -4.6, 2.95, 1, 1.45, TOP), O('z', -4.6, 0.62, 0.5, 0.1, 2.3), O('z', 4.6, -0.3, 6.2, LOW, TOP, { slide: 1, exit: 'Taras' }), O('x', -4.5, 2.6, 2.4, LOW, TOP, { slide: 1, exit: 'Taras' }), O('x', 8.1, -0.9, 1.2, 1.5, 2.2)],
    gate: O('z', -4, 6.3, 2.8, 0, 2.25),
    furn: [f('kitchen', 4.07, -0.42, -Q, 3.3), f('island', 2.72, -0.35, -Q, 1.8), f('table', 2.55, 2.85, 0, 2, 0.95, 6), f('rug', -2.3, 2.25, 0, 3.2, 2.1), f('sofa', -2.3, 3.42, PI, 2.5), f('coffee', -2.3, 2.15, Q), f('tv', -2.6, 0.63, 0, 1.6), f('armchair', -0.4, 2.35, -Q * 0.85), f('plant', 0.55, 4.05, 0, 0.4), f('plant', -4.16, 0.74, 0, 0.23),
      f('desk', -4.18, -3.3, Q), f('sofa', -2.5, -2.01, PI, 1.8), f('shelf', -1.43, -4.1, -Q, 0.85), f('rug', -2.8, -3.3, 0, 1.5, 1.7),
      f('shower', -4.03, -0.99), f('wc', -4.23, 0.02, Q), f('basin', -3.05, 0.12, PI), f('washer', -2.1, 0.06, PI),
      f('washer', 1.68, -4.3), f('washer', 2.3, -4.3), f('shelf', 1.53, -3.05, Q, 1.1), f('basin', 4.12, -4.02, -Q),
      f('regal', 6.3, 1.92, PI, 2.8), f('rower', 7.72, -2.3, Q), f('rower', 7.72, 0.2, Q), f('opony', 5.02, 1.12)],
  }, {
    rooms: [R('Sypialnia', [1.3, -3.2, 4.5, 1]), R('Garderoba', [1.3, -4.6, 4.5, -3.2]), R('Pokój', [-4.5, 1, 0.1, 4.6]), R('Pokój', [0.1, 1, 4.5, 4.6]), R('Pokój', [-4.5, -4.6, -1.2, -1.2]), R('Łazienka', [-4.5, -1.2, -1.2, 1]), R('Hol', [-1.2, -4.6, 1.3, 1])],
    doors: [D('x', 1.3, 0.56, 0.8), D('z', -3.2, 3.7, 0.8), D('z', 1, -0.62, 0.8), D('z', 1, 0.78, 0.8), D('x', -1.2, -3.2, 0.8), D('x', -1.2, 0, 0.8)],
    wins: [O('x', 4.5, -1.1, 2.4, LOW, TOP, { slide: 1, exit: 'Taras na garażu', r: [[4.9, -3.8, 7.95, 2.05]] }), O('z', -4.6, 2.95, 1, 1.45, TOP), O('z', 4.6, -2.2, 2.3, 0.1, TOP, { fr: 1 }), O('z', 4.6, 2.3, 1.9, 0.85, TOP), O('z', -4.6, -2.85, 1.8, 0.85, TOP), O('x', -4.5, -0.1, 1, 1.4, TOP), O('z', -4.6, 0, 1.3, 0.85, TOP)],
    furn: [f('rug', 2.9, -1.5, 0, 2.2, 2.5), f('bed', 2.42, -1.5, Q, 1.6), f('tv', 3.35, 0.77, PI, 1.1), f('shelf', 1.53, -3.92, Q, 1.2), f('shelf', 2.47, -3.42, PI, 1.4),
      f('rug', -2.4, 3, 0, 1.9, 2.3), f('bed', -3.37, 3, Q, 1.4), f('wardrobe', -0.24, 3.3, -Q, 2), f('desk', -1.75, 1.36),
      f('bed', 3.92, 2.13, 0, 0.9), f('desk', 4.18, 3.95, -Q), f('wardrobe', 2.35, 1.35, 0, 1.6), f('shelf', 0.33, 3.4, Q, 1.4), f('rug', 2.1, 3.2, 0, 1.6, 1.7),
      f('bed', -3.92, -2.33, PI, 0.9), f('desk', -2.5, -4.28), f('wardrobe', -2.35, -1.55, PI, 1.6), f('rug', -2.6, -3, 0, 1.4, 1),
      f('bath', -4.07, -0.1, Q, 1.7), f('basin', -2.95, 0.72, PI), f('basin', -2.05, 0.72, PI), f('wc', -2.9, -0.88), f('shelf', -2.0, -0.98, 0, 0.7), f('plant', -0.85, -4.18, 0, 0.3)],
  }],
};

/* ---------- wygląd do wyboru ---------- */
export const ROOFS = [{ k: 'stodola', n: 'Stodoła', d: 'dach dwuspadowy, blacha na rąbek' }, { k: 'kostka', n: 'Kostka', d: 'płaski dach, drewniany podcień' }, { k: 'klasyk', n: 'Klasyczny', d: 'dachówka, okap, komin' }];
export const FACS = [
  { n: 'Tynk i drewno', c: ['#f4f1ea', '#b98352'], add: 0 },
  { n: 'Cegła', c: ['#a5664e', '#44484b'], add: 26000 },
  { n: 'Grafit i drewno', c: ['#404447', '#c08a56'], add: 19000 },
  { n: 'Piasek i kamień', c: ['#dccbad', '#b9aa92'], add: 14000 },
];
// Wykończenie: te same kolory mebli i podłóg w makiecie i podczas spaceru
export const FINS = [
  { n: 'Jasny dąb', wd: 0xbd9366, c: ['#d8cfc0', '#d9b88c'], sofa: 0xd8cfc0, acc: [0xb5654a, 0xd2a04a, 0x6f7f62], front: 0xe9e6df, up: 0xe9e6df, wood: 1.28, bed: 0x9a8f80, duvet: 0xeae4d8, cur: 0xefe8da, rug: 0xd9cfbe, wall: 0xf3f0e9, feat: 0xc9b8a2, arm: 'lounge', leg: 'wood', floor: 0xd9b88c, fk: [1.3, 1.24, 1.14] },
  { n: 'Szałwia', wd: 0xa47d54, c: ['#7d8a78', '#c79a66'], sofa: 0x7d8a86, acc: [0xd2a04a, 0xe6ddcc, 0x35566b], front: 0x59655d, up: 0xeae7e0, wood: 1.12, bed: 0x5f6b66, duvet: 0xe4e2dc, cur: 0xdcd8cc, rug: 0xc8c4b8, wall: 0xf2f0ea, feat: 0xaab3a4, arm: 'fotel', leg: 'black', floor: 0xc79a66, fk: [1.12, 1.12, 1.12] },
  { n: 'Orzech', wd: 0x805c3e, c: ['#9b6f55', '#7d5538'], sofa: 0x9b6f55, acc: [0xe6dccb, 0x35566b, 0xb98d5f], front: 0xd9d1c3, up: 0xd9d1c3, wood: 0.92, bed: 0x7a6656, duvet: 0xefeae1, cur: 0xe6ddcd, rug: 0xcbbda8, wall: 0xf4f1ea, feat: 0xd8c0aa, arm: 'fotel', leg: 'black', floor: 0x8a6142, fk: [0.72, 0.66, 0.6] },
  { n: 'Grafit', wd: 0xb28a60, c: ['#5f7484', '#b9ab98'], sofa: 0x5f7484, acc: [0xc98c5a, 0xe9e2d2, 0x8a9aa3], front: 0x3f4a54, up: 0xeceae5, wood: 1.2, bed: 0x4f6070, duvet: 0xe6e8ea, cur: 0xe3e3df, rug: 0xbfc4c6, wall: 0xf1f0ec, feat: 0xa9b6bf, arm: 'lounge', leg: 'wood', floor: 0xb9ab98, fk: [1.08, 1.14, 1.24] },
];
export const STATUS_NAME = { w: 'wolny', r: 'rezerwacja', s: 'sprzedany' };

/* ---------- osiedle ---------- */
export const PLATE = { x: 41, z: 31 }, STREET = 2.6, WALK = 4.1, FRONT = 9.6, BACK = 30.4;
const PLACES = [];   // [id, typ, mx, mz, dx, budynek, status, działka x0, x1]
[...'swrww'].forEach((st, i) => { const x = -35.2 + i * 6.2; PLACES.push(['A' + (i + 1), A, 1, 1, x, 0, st, i ? x - 3.1 : -40.4, i < 4 ? x + 3.1 : -5.3]); });
PLACES.push(['B1', B, -1, 1, 0.9, 1, 'w', -5.3, 5], ['B2', B, 1, 1, 9.1, 1, 's', 5, 15.4], ['C1', C, -1, -1, -30.2, 2, 'w', -40.4, -23.4], ['C2', C, -1, -1, -13.2, 3, 'r', -23.4, -6.4], ['C3', C, -1, -1, 3.8, 4, 'w', -6.4, 10.6], ['B3', B, -1, -1, 16.9, 5, 'r', 10.6, 21], ['B4', B, 1, -1, 25.1, 5, 'w', 21, 31.4]);
// wygląd na start: każdy budynek w innym stylu
export const BLD = [{ roof: 0, fac: 0 }, { roof: 1, fac: 2 }, { roof: 0, fac: 2 }, { roof: 2, fac: 3 }, { roof: 1, fac: 1 }, { roof: 2, fac: 1 }];
export const START = BLD.map(b => ({ ...b }));

const area = r => r.r.reduce((s, [a, b, c, d]) => s + (c - a) * (d - b), 0), r1 = v => Math.round(v * 10) / 10, wrap = a => ((((a + PI) % (2 * PI)) + 2 * PI) % (2 * PI)) - PI;
export const isLiving = n => /Salon|Sypialnia|Pokój|Gabinet/.test(n), isMain = n => /Salon/.test(n), isWet = n => /Łazienka|WC|Pralnia/.test(n);
export const HOUSES = PLACES.map(([id, P, mx, mz, dx, bld, st, px0, px1], n) => {
  const dz = mz * (FRONT + WALL - P.mass[0][0][1]), X = x => mx * x + dx, Z = z => mz * z + dz, rect = ([a, b, c, d]) => [Math.min(X(a), X(c)), Math.min(Z(b), Z(d)), Math.max(X(a), X(c)), Math.max(Z(b), Z(d))], flip = mx * mz < 0;
  const line = o => (o.ax === 'x' ? { ...o, c: X(o.c), m: Z(o.m) } : { ...o, c: Z(o.c), m: X(o.m) });
  const turn = ry => { let a = ry; if (mx < 0) a = -a; if (mz < 0) a = PI - a; return wrap(a); };
  const stairs = { r: rect(P.stairs.r), d: mz, open: P.stairs.open * mx }, terrace = P.terrace.map(rect), z0 = mz > 0 ? WALK : -BACK, z1 = mz > 0 ? BACK : -WALK;
  const h = { id, n, type: P.name, bld, st, mx, mz, flip, X, Z, rect, stairs, terrace, party: P.party.map(X), mass: P.mass.map(l => l.map(rect)), plot: [px0, z0, px1, z1], entry: X(P.entry), park: [Math.min(X(P.park[0]), X(P.park[1])), Math.max(X(P.park[0]), X(P.park[1]))], acc: P.acc.map(o => ({ s: o.s * mz, fl: o.fl, a: Math.min(X(o.a), X(o.b)), b: Math.max(X(o.a), X(o.b)) })), lit: n % 4 !== 1, side: mz, patio: P.patio.map(o => ({ ...o, x: X(o.x), z: Z(o.z), ry: turn(o.ry), up: o.k === 'lezak' ? o.a[0] : o.k === 'donica' ? o.a[1] : 0 })) };
  // skrajny dom w szeregu ma ścianę zewnętrzną
  if (P === A) h.party = [...(n > 0 ? [X(-3.1)] : []), ...(n < 4 ? [X(3.1)] : [])];
  h.fls = P.fl.map((F, fl) => {
    const rooms = F.rooms.map(o => { const r = o.r.map(rect), v = fl && o.n === 'Hol' ? (stairs.r[2] - stairs.r[0]) * (stairs.r[3] - stairs.r[1]) : 0; return { n: o.n, r, m2: r1((area(o) - v) * 0.965) }; });
    const wins = F.wins.map(o => ({ ...line(o), r: o.r ? o.r.map(rect) : o.exit ? terrace : null }));
    return { id: id + '/' + fl, fl, h, rooms, rects: rooms.flatMap(o => o.r), doors: F.doors.map(line), wins, gate: F.gate ? line(F.gate) : null, L: { furn: F.furn.map(o => ({ ...o, x: X(o.x), z: Z(o.z), ry: turn(o.ry), flip })), doors: F.doors.map(line) } };
  });
  const all = h.fls.flatMap(F => F.rooms), gar = all.find(o => o.n === 'Garaż');
  h.m2 = r1(all.reduce((s, o) => s + (o === gar ? 0 : o.m2), 0)); h.gar = gar ? gar.m2 : 0; h.count = all.filter(o => isLiving(o.n)).length; h.baths = all.filter(o => /Łazienka/.test(o.n)).length;
  h.plotM2 = Math.round((px1 - px0) * (BACK - WALK)); h.per = P.per; h.south = mz > 0; h.fin = [0, 1, 3, 2, 0, 1, 2, 3, 0, 2, 1, 3][n];
  h.base = Math.round((h.m2 * P.per + h.gar * 3200 + h.plotM2 * 260 + (h.south ? 24000 : 0)) / 1000) * 1000;
  // ogród za domem (bez tarasu z boku) i zewnętrzny obrys brył
  const back = Math.max(...h.mass[0].map(q => (mz > 0 ? q[3] : -q[1]))) + WALL; h.garden = mz > 0 ? [px0, back, px1, BACK] : [px0, -BACK, px1, -back];
  h.outer = h.mass.map(l => l.map(q => [q[0] - (h.party.some(x => Math.abs(x - q[0]) < 0.01) ? 0 : WALL), q[1] - WALL, q[2] + (h.party.some(x => Math.abs(x - q[2]) < 0.01) ? 0 : WALL), q[3] + WALL]));
  return h;
});
export const byId = id => HOUSES.find(h => h.id === id);
export const priceOf = h => h.base + FACS[BLD[h.bld].fac].add;

/* ---------- ściany z krawędzi pokoi ---------- */
const wcache = new Map();
export function wallsOf(h, fl) {
  const key = h.id + fl; if (wcache.has(key)) return wcache.get(key).map(w => ({ ...w }));
  const F = h.fls[fl], at = (x, z) => F.rooms.find(r => r.r.some(([a, b, c, d]) => x > a && x < c && z > b && z < d)), out = [];
  for (const ax of ['x', 'z']) {
    const lines = new Map();
    for (const r of F.rooms) for (const [a, b, c, d] of r.r) for (const [k, s, e] of ax === 'x' ? [[a, b, d], [c, b, d]] : [[b, a, c], [d, a, c]]) { const id = k.toFixed(2); if (!lines.has(id)) lines.set(id, new Set()); lines.get(id).add(+s.toFixed(4)).add(+e.toFixed(4)); }
    for (const [id, set] of lines) {
      const c = +id, pts = [...set].sort((p, q) => p - q); let cur = null; const flush = () => { if (cur) out.push(cur); cur = null; };
      for (let i = 0; i < pts.length - 1; i++) {
        const s = pts[i], e = pts[i + 1], m = (s + e) / 2, E = 0.02; if (e - s < 0.001) continue;
        const p = ax === 'x' ? at(c - E, m) : at(m, c - E), q = ax === 'x' ? at(c + E, m) : at(m, c + E); if (p === q || (!p && !q)) { flush(); continue; }
        const out1 = !p || !q, party = out1 && ax === 'x' && h.party.some(x => Math.abs(x - c) < 0.02), type = party ? 'party' : out1 ? 'ext' : 'part', room = p || q, k = out1 ? room : type + (p?.n === 'Garaż' || q?.n === 'Garaż');
        if (cur && cur.key === k && Math.abs(cur.e - s) < 0.001) cur.e = e; else { flush(); cur = { ax, c, s, e, type, key: k, room, out: p ? 1 : -1, doors: [], h2: party ? HP : p?.n === 'Garaż' || q?.n === 'Garaż' ? 0.12 : 0.05 }; }
      } flush();
    }
  }
  for (const w of out) { w.doors = F.doors.filter(d => d.ax === w.ax && Math.abs(d.c - w.c) < 0.03 && d.m > w.s && d.m < w.e).sort((a, b) => a.m - b.m); w.o = w.type === 'ext' ? F.wins.find(o => o.ax === w.ax && Math.abs(o.c - w.c) < 0.03 && o.m > w.s && o.m < w.e) || null : null; w.gate = F.gate && w.type === 'ext' && F.gate.ax === w.ax && Math.abs(F.gate.c - w.c) < 0.03 ? F.gate : null; }
  wcache.set(key, out); return out.map(w => ({ ...w }));
}

/* ---------- słońce ---------- */
export function sunAt(hour) {   // prawdziwa pozycja: hour w miejscowym czasie letnim
  const rad = PI / 180, B0 = (360 / 365) * (DAY - 81) * rad, eot = 9.87 * Math.sin(2 * B0) - 7.53 * Math.cos(B0) - 1.5 * Math.sin(B0), dec = 23.45 * Math.sin(B0) * rad, lat = LAT * rad, h = (hour - PLACE.utc + LON / 15 + eot / 60 - 12) * 15 * rad;
  const el = Math.asin(Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(h)), az = Math.atan2(Math.sin(h), Math.cos(h) * Math.sin(lat) - Math.tan(dec) * Math.cos(lat)) + PI;
  return { el, az, x: Math.sin(az) * Math.cos(el), y: Math.sin(el), z: -Math.cos(az) * Math.cos(el) };
}
export const EAVE = BASE + 2 * H;
// opis dachu domu: kształt zależy od stylu i miejsca w szeregu
export function roofOf(h, k = BLD[h.bld].roof) {
  const q = h.outer[1][0], kind = ROOFS[k].k, L = h.party.some(x => Math.abs(x - q[0]) < 0.01), P = h.party.some(x => Math.abs(x - q[2]) < 0.01);
  if (kind === 'kostka') return { kind, q, top: EAVE + 0.55, over: 0.9 };
  if (kind === 'stodola') { const t = h.type === 'Szeregowy' ? 1 : 0.84, hr = ((q[2] - q[0]) / 2) * t; return { kind, q, t, hr, top: EAVE + hr }; }
  const ov = 0.55, z0 = q[1] - ov, z1 = q[3] + ov, x0 = L ? q[0] : q[0] - ov, x1 = P ? q[2] : q[2] + ov, t = 0.64, run = (z1 - z0) / 2, single = !L && !P;
  if (single && x1 - x0 < z1 - z0) return { kind, q, t, ov, x0, x1, z0, z1, along: 'z', run: (x1 - x0) / 2, hr: ((x1 - x0) / 2) * t, hipA: 1, hipB: 1, top: EAVE + ((x1 - x0) / 2) * t };
  const hip = h.type !== 'Szeregowy'; return { kind, q, t, ov, x0, x1, z0, z1, along: 'x', run, hr: run * t, hipA: !L && hip ? 1 : 0, hipB: !P && hip ? 1 : 0, top: EAVE + run * t };
}
// bryły rzucające cień i zatrzymujące kamerę: ściany + dach pocięty na plastry
export function volumes(h) {
  const l = []; h.outer[0].forEach((q, i) => l.push([q[0], 0, q[1], q[2], i ? BASE + H + 1.02 : EAVE, q[3]])); const R0 = roofOf(h), q = R0.q, N = 5;
  if (R0.kind === 'kostka') { const s = h.mz, a = s > 0 ? q[3] : q[1]; l.push([q[0], EAVE, q[1], q[2], R0.top, q[3]], [q[0], BASE + H - SLAB, Math.min(a, a + s * R0.over), q[2], BASE + H, Math.max(a, a + s * R0.over)], [q[0], EAVE - 0.05, Math.min(a, a + s * R0.over), q[2], EAVE + 0.3, Math.max(a, a + s * R0.over)]); }
  else for (let i = 0; i < N; i++) { const a = i / N, y0 = EAVE + R0.hr * a, y1 = EAVE + R0.hr * (i + 1) / N; if (R0.kind === 'stodola') { const hw = ((q[2] - q[0]) / 2) * (1 - a - 0.5 / N), m = (q[0] + q[2]) / 2; l.push([m - hw, y0, q[1], m + hw, y1, q[3]]); } else { const d = R0.run * (a + 0.5 / N); l.push(R0.along === 'x' ? [R0.x0 + d * R0.hipA, y0, R0.z0 + d, R0.x1 - d * R0.hipB, y1, R0.z1 - d] : [R0.x0 + d, y0, R0.z0 + d, R0.x1 - d, y1, R0.z1 - d]); } }
  return l;
}
let VOL = null; export const allVolumes = () => (VOL ||= HOUSES.map(volumes)), dropVolumes = () => { VOL = null; };
const hits = (b, x, y, z, s) => { let t0 = 0, t1 = 200; for (let a = 0; a < 3; a++) { const p = a === 0 ? x : a === 1 ? y : z, d = a === 0 ? s.x : a === 1 ? s.y : s.z, i = 1 / (Math.abs(d) < 1e-6 ? 1e-6 : d), m = (b[a] - p) * i, n = (b[a + 3] - p) * i; t0 = Math.max(t0, Math.min(m, n)); t1 = Math.min(t1, Math.max(m, n)); if (t1 <= t0) return false; } return true; };
export const sunny = (x, y, z, s) => { if (s.y < 0.05) return false; for (const l of allVolumes()) for (const b of l) if (hits(b, x, y, z, s)) return false; return true; };
const grid = (q, nx, nz, m = 0.4) => { const l = []; for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) l.push([q[0] + m + ((q[2] - q[0] - 2 * m) * (i + 0.5)) / nx, q[1] + m + ((q[3] - q[1] - 2 * m) * (j + 0.5)) / nz]); return l; };
// kiedy słońce świeci na co najmniej połowie tarasu (zasłaniają domy, drzew nie liczymy)
export function terraceSun(h) {
  const P = grid(h.terrace[0], 5, 3), out = []; let a = null; for (let t = 5; t <= 21; t += 0.25) { const s = sunAt(t), on = s.y > 0.05 && P.filter(p => sunny(p[0], 0.9, p[1], s)).length >= P.length / 2; if (on && a === null) a = t; if (!on && a !== null) { out.push([a, t - 0.25]); a = null; } }
  if (a !== null) out.push([a, 21]); return out.filter(([p, q]) => q - p >= 0.5);
}
export function gardenShare(h, hour) { const s = sunAt(hour); if (s.y < 0.02) return 0; const P = grid(h.garden, 12, 8, 0.6); return P.filter(p => sunny(p[0], 0.1, p[1], s)).length / P.length; }
