// Angielska wersja interfejsu demo z ../domki-3d (ten sam model 3D i te same dane, inne teksty, stopy, dolary). Poprawki w logice przenosić z ../domki-3d/demo.js.
import { HOUSES, BLD, START, ROOFS as ROOFS0, FACS as FACS0, FINS as FINS0, PLATE, STREET, WALK, byId, wallsOf, terraceSun, gardenShare, dropVolumes } from '../domki-3d/dane.js?v=3';

/* ---------- słownik i jednostki ---------- */
const name = (l, n) => l.map((o, i) => ({ ...o, n: n[i] }));
const ROOFS = name(ROOFS0, ['Farmhouse', 'Modern', 'Classic']), FINS = name(FINS0, ['Light oak', 'Sage', 'Walnut', 'Graphite']);
const FACS = name(FACS0, ['Stucco and wood', 'Brick', 'Charcoal and wood', 'Sand and stone']).map((o, i) => ({ ...o, add: [0, 8500, 6000, 4500][i] }));
const STATUS_NAME = { w: 'available', r: 'reserved', s: 'sold' }, TYPE = { Szeregowy: 'Townhome', Bliźniak: 'Twin home', Wolnostojący: 'Single-family' };
const ROOM = { 'Salon z jadalnią': 'Living and dining room', 'Salon z aneksem': 'Living room and kitchen', 'Salon z kuchnią': 'Kitchen, dining and living', Kuchnia: 'Kitchen', WC: 'Powder room', Schowek: 'Closet', Hol: 'Hall', Sypialnia: 'Primary bedroom', Garderoba: 'Walk-in closet', Pokój: 'Bedroom', Łazienka: 'Bathroom', Gabinet: 'Office', Garaż: 'Garage', Pralnia: 'Laundry', Taras: 'Patio', 'Taras na garażu': 'Roof deck', 'Na zewnątrz': 'Outside' };
const SHORT = { 'Salon z jadalnią': 'Living', 'Salon z aneksem': 'Living', 'Salon z kuchnią': 'Living', WC: 'Powder', Sypialnia: 'Primary', Garderoba: 'Closet', Łazienka: 'Bath' };
const STEP = { 'Pobieram meble': 'Loading furniture', 'Ustawiam meble': 'Placing furniture', 'Liczę światło w pokojach': 'Lighting the rooms', 'Zapalam światło': 'Turning on the lights' };
const room = n => ROOM[n] || n, type = h => TYPE[h.type];
// ceny wymyślone, tak jak w polskim demie: dom za stopę, garaż, działka, dopłata za ogród od południa
const RATE = { Szeregowy: 268, Bliźniak: 259, Wolnostojący: 274 }, FT2 = 10.7639, base = h => Math.round((h.m2 * FT2 * RATE[h.type] + h.gar * FT2 * 60 + h.plotM2 * FT2 * 11 + (h.south ? 6000 : 0)) / 1000) * 1000 - 100;
const priceOf = h => base(h) + FACS[BLD[h.bld].fac].add;

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const nf = (v, d = 0) => v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: true }), usd = v => '$' + nf(v), sqft = v => nf(Math.round(v * FT2)) + '\u00a0sq\u00a0ft';
const feet = v => Math.round(v * 3.28084) + '\u2032', dims = r => (r.r.length === 1 ? feet(r.r[0][2] - r.r[0][0]) + '\u00a0×\u00a0' + feet(r.r[0][3] - r.r[0][1]) : sqft(r.m2));
const hhmm = t => { const m = Math.round(t * 4) * 15, h = Math.floor(m / 60) % 24; return (h % 12 || 12) + ':' + String(m % 60).padStart(2, '0') + '\u00a0' + (h < 12 ? 'AM' : 'PM'); };
const roomsOf = h => h.fls.flatMap(F => F.rooms), beds = h => roomsOf(h).filter(o => /Sypialnia|Pokój/.test(o.n)).length, baths = h => h.baths + (roomsOf(h).some(o => o.n === 'WC') ? 0.5 : 0);
let canvas = $('#scene'); const stage = $('#stage'), panel = $('#panel'), listView = $('#list-view'), detail = $('#detail'), rows = $('#rows'), chips = $('#chips'), tip = $('#tip'), range = $('#hour'), clock = $('#clock'), playBtn = $('#play'), share = $('#share');
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches, wide = matchMedia('(min-width: 1041px)');
let D = null, sel = null, lvl = 2, planFl = 0, want = { type: '', free: false };

/* ---------- plan osiedla ---------- */
const mapBox = $('#site-map'); {
  const S = 10, X = v => ((v + PLATE.x) * S).toFixed(1), Z = v => ((v + PLATE.z) * S).toFixed(1), rc = (c, a, b, d, e, x = '') => `<rect class="${c}" x="${X(a)}" y="${Z(b)}" width="${((d - a) * S).toFixed(1)}" height="${((e - b) * S).toFixed(1)}" ${x}/>`;
  let g = rc('m-green', -PLATE.x, -PLATE.z, PLATE.x, PLATE.z, 'rx="16"') + rc('m-road', -PLATE.x, -STREET, PLATE.x, STREET) + `<ellipse class="m-water" cx="${X(30.4)}" cy="${Z(19.6)}" rx="62" ry="45"/>`;
  for (const h of HOUSES) { const [a, b, d, e] = h.plot, o = h.outer[0]; g += `<g class="m-plot st-${h.st}" data-id="${h.id}" tabindex="0" role="button" aria-label="Home ${h.id}, ${type(h).toLowerCase()}, ${STATUS_NAME[h.st]}">${rc('m-lot', a + 0.15, b + 0.15, d - 0.15, e - 0.15)}${o.map(q => rc('m-house', ...q)).join('')}<text x="${X((o[0][0] + o[0][2]) / 2)}" y="${(+Z((o[0][1] + o[0][3]) / 2) + 9).toFixed(1)}">${h.id}</text></g>`; }
  mapBox.innerHTML = `<svg viewBox="0 0 ${PLATE.x * 2 * S} ${PLATE.z * 2 * S}" role="group" aria-label="Site plan, north is up">${g}</svg>`;
  $$('[data-id]', mapBox).forEach(p => { p.addEventListener('click', () => pick(p.dataset.id)); p.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(p.dataset.id); } }); p.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') D?.hover(p.dataset.id); }); p.addEventListener('pointerleave', () => D?.hover(null)); });
}

/* ---------- lista ---------- */
const match = h => (!want.type || h.type === want.type) && (!want.free || h.st === 'w'), price = h => (h.st === 's' ? 'sold' : usd(priceOf(h)));
function renderList() {
  const l = HOUSES.filter(match); rows.replaceChildren(); $('#count').textContent = l.length ? `${l.length} of ${HOUSES.length} homes` : 'No homes match'; $$('[data-id]', mapBox).forEach(p => p.classList.toggle('off', !match(byId(p.dataset.id))));
  if (!l.length) { const p = document.createElement('p'); p.className = 'none'; p.textContent = 'Change the home type, or show reserved and sold homes too.'; rows.append(p); }
  for (const h of l) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'apt'; b.dataset.id = h.id;
    b.innerHTML = `<b>${h.id}</b><span>${type(h)}, ${sqft(h.m2)}<small>${sqft(h.plotM2)} lot${h.gar ? ', garage' : ''}</small></span><em class="st-${h.st}">${h.st === 'w' ? usd(priceOf(h)) : STATUS_NAME[h.st]}</em>`;
    b.setAttribute('aria-label', `Home ${h.id}, ${type(h).toLowerCase()}, ${sqft(h.m2)}, ${sqft(h.plotM2)} lot, ${STATUS_NAME[h.st]}${h.st === 's' ? '' : ', ' + usd(priceOf(h))}`);
    b.addEventListener('click', () => pick(h.id)); b.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') D?.hover(h.id); }); b.addEventListener('pointerleave', () => D?.hover(null)); rows.append(b);
  }
}
function applyFilter() { renderList(); D?.setFilter(want.type || want.free ? match : null); }
$$('[data-type]').forEach(b => b.addEventListener('click', () => { want.type = b.dataset.type; $$('[data-type]').forEach(x => x.setAttribute('aria-pressed', x === b)); applyFilter(); }));
$('#free').addEventListener('change', e => { want.free = e.target.checked; applyFilter(); });
// styl całego osiedla
$$('[data-style]').forEach(b => b.addEventListener('click', () => { const k = b.dataset.style; BLD.forEach((o, i) => Object.assign(o, k === 'mix' ? START[i] : { ...o, roof: +k })); setStyleBtn(k); dropVolumes(); D?.restyle(HOUSES.map(h => h.id)); renderList(); showHour(+range.value); }));
$$('[data-show]').forEach(b => b.addEventListener('click', () => { if (walkOn) return; if (sel) back(); stage.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' }); setTimeout(() => $(`[data-style="${b.dataset.show}"]`).click(), reduce ? 0 : 700); }));
const setStyleBtn = k => $$('[data-style]').forEach(x => x.setAttribute('aria-pressed', x.dataset.style === String(k)));
const syncStyleBtn = () => setStyleBtn(BLD.every((o, i) => o.roof === START[i].roof && o.fac === START[i].fac) ? 'mix' : BLD.every(o => o.roof === BLD[0].roof) ? BLD[0].roof : '');

/* ---------- rzut piętra z tych samych danych co dom ---------- */
const planBox = (h, fl) => { const r = h.fls[fl].rects, xs = r.flatMap(q => [q[0], q[2]]), zs = r.flatMap(q => [q[1], q[3]]); return { x0: Math.min(...xs) - 0.45, z0: Math.min(...zs) - 0.45, x1: Math.max(...xs) + 0.45, z1: Math.max(...zs) + 0.45, S: 40 }; };
function plan(h, fl, extra = '') {
  const F = h.fls[fl], B = planBox(h, fl), { x0, z0, S } = B, X = v => ((v - x0) * S).toFixed(1), Z = v => ((v - z0) * S).toFixed(1); let g = '';
  F.rooms.forEach((r, i) => { for (const q of r.r) g += `<rect data-r="${i + (fl ? h.fls[0].rooms.length : 0)}" class="${/Łaz|WC|Hol|Garder|Pral|Schow|Garaż/.test(r.n) ? 'wet' : 'dry'}" x="${X(q[0])}" y="${Z(q[1])}" width="${((q[2] - q[0]) * S).toFixed(1)}" height="${((q[3] - q[1]) * S).toFixed(1)}"/>`; });
  { const [a, b, c, d] = h.stairs.r, n = 14; let p = ''; for (let i = 0; i <= n; i++) { const z = Z(b + ((d - b) * i) / n); p += `M${X(a)} ${z}H${X(c)}`; } const m = X((a + c) / 2), za = h.stairs.d > 0 ? b : d, ze = h.stairs.d > 0 ? d : b, e = h.stairs.d * 0.28; g += `<path class="step" d="${p}"/><path class="way" d="M${m} ${Z(za + e)}L${m} ${Z(ze - e)}M${+m - 6} ${Z(ze - e * 2)}L${m} ${Z(ze - e)}L${+m + 6} ${Z(ze - e * 2)}"/>`; }
  const seg = (w, s, e, t, c, o = 0) => { const k = w.c + o; const p = w.ax === 'x' ? [X(k - t / 2), Z(s), t * S, (e - s) * S] : [X(s), Z(k - t / 2), (e - s) * S, t * S]; return `<rect class="${c}" x="${p[0]}" y="${p[1]}" width="${p[2].toFixed(1)}" height="${p[3].toFixed(1)}"/>`; };
  for (const w of wallsOf(h, fl)) {
    const T = w.type === 'ext' ? 0.26 : w.type === 'party' ? 0.24 : w.h2 * 2; let c = w.s - T / 2; const holes = [...w.doors.map(d => ({ a: d.m - d.w / 2, b: d.m + d.w / 2, d })), ...(w.o ? [{ a: w.o.m - w.o.w / 2, b: w.o.m + w.o.w / 2, o: 1 }] : []), ...(w.gate ? [{ a: w.gate.m - w.gate.w / 2, b: w.gate.m + w.gate.w / 2, g: 1 }] : [])].sort((p, q) => p.a - q.a);
    for (const q of holes) { g += seg(w, c, q.a, T, 'wall'); if (q.o) g += seg(w, q.a, q.b, T, 'win0') + seg(w, q.a, q.b, 0.05, 'win'); else if (q.g) g += seg(w, q.a, q.b, 0.09, 'gate', w.out * 0.06); else if (q.d.entry) g += seg(w, q.a, q.b, 0.1, 'door'); else if (q.d.w < 0.95) { const r = q.d.w * S; g += w.ax === 'x' ? `<path class="arc" d="M${X(w.c)} ${Z(q.a)}h${r}a${r} ${r} 0 0 1 ${-r} ${r}"/>` : `<path class="arc" d="M${X(q.a)} ${Z(w.c)}v${r}a${r} ${r} 0 0 0 ${r} ${-r}"/>`; } c = q.b; }
    g += seg(w, c, w.e + T / 2, T, 'wall');
  }
  for (const r of F.rooms) { let q = [...r.r].sort((m, n) => (n[2] - n[0]) * (n[3] - n[1]) - (m[2] - m[0]) * (m[3] - m[1]))[0]; if (r.n === 'Hol') { const s = h.stairs.r; q = s[0] - q[0] > q[2] - s[2] ? [q[0], q[1], s[0], q[3]] : [s[2], q[1], q[2], q[3]]; } const cx = X((q[0] + q[2]) / 2), cz = +Z((q[1] + q[3]) / 2), sm = q[2] - q[0] < 2.6, label = SHORT[r.n] || room(r.n); g += `<text x="${cx}" y="${cz - 3}" class="${sm ? 's' : ''}">${label}</text><text x="${cx}" y="${cz + (sm ? 11 : 15)}" class="m ${sm ? 's' : ''}">${dims(r)}</text>`; }
  return `<svg viewBox="0 0 ${((B.x1 - x0) * S).toFixed(0)} ${((B.z1 - z0) * S).toFixed(0)}" role="img" aria-label="Floor plan: home ${h.id}, ${fl ? 'second floor' : 'first floor'}">${g}${extra}</svg>`;
}

/* ---------- karta domu ---------- */
const sunCache = new Map(), sunOf = h => { const k = h.id + BLD.map(b => b.roof).join(''); if (!sunCache.has(k)) { dropVolumes(); sunCache.set(k, terraceSun(h)); } return sunCache.get(k); };
const sunText = l => (l.length ? l.map(([p, q]) => `${hhmm(p)}–${hhmm(q)}`).join(' and ') : 'no direct sun');
const sunBar = l => `<div class="sunstrip" aria-hidden="true">${l.map(([p, q]) => `<i style="left:${(((p - 5) / 16) * 100).toFixed(1)}%;width:${(((q - p) / 16) * 100).toFixed(1)}%"></i>`).join('')}<span>5 AM</span><span>1 PM</span><span>9 PM</span></div>`;
const same = h => HOUSES.filter(o => o.bld === h.bld);
function facts(h) {
  const l = sunOf(h); return `<dl><div><dt>Living area</dt><dd>${sqft(h.m2)}</dd></div><div><dt>Lot</dt><dd>${sqft(h.plotM2)}, ${h.south ? 'south' : 'north'}-facing backyard</dd></div><div><dt>Layout</dt><dd>${beds(h)}\u00a0bed, ${baths(h)}\u00a0bath${roomsOf(h).some(o => o.n === 'Gabinet') ? ', office' : ''}</dd></div><div><dt>Parking</dt><dd>${h.gar ? 'one-car garage and driveway' : 'space in front of the home'}</dd></div>
    <div class="col"><dt>Sun on the patio, May 15</dt><dd>${sunText(l)}</dd>${sunBar(l)}</div>${h.st === 's' ? '' : `<div><dt>Price</dt><dd><strong>${usd(priceOf(h))}</strong></dd></div><div><dt>Price per sq ft</dt><dd>${usd(Math.round(priceOf(h) / (h.m2 * FT2)))}</dd></div>`}</dl>`;
}
function looks(h) {
  const b = BLD[h.bld], sw = (kind, o, i, on) => `<button type="button" data-${kind}="${i}" aria-pressed="${on}" title="${o.n}"><i style="background:linear-gradient(135deg,${o.c[0]} 50%,${o.c[1]} 50%)"></i><span>${o.n}</span></button>`;
  return `<div class="look"><p>Style</p><div class="seg">${ROOFS.map((o, i) => `<button type="button" data-roof="${i}" aria-pressed="${b.roof === i}">${o.n}</button>`).join('')}</div>
    <p>Exterior <span>${FACS[b.fac].n}${FACS[b.fac].add ? `, +${usd(FACS[b.fac].add)}` : ''}</span></p><div class="sw">${FACS.map((o, i) => sw('fac', o, i, b.fac === i)).join('')}</div>
    <p>Interior <span>${FINS[h.fin].n}</span></p><div class="sw">${FINS.map((o, i) => sw('fin', o, i, h.fin === i)).join('')}</div>${same(h).length > 1 ? `<small>Style and exterior change for ${h.type === 'Szeregowy' ? 'the whole row' : 'both halves of the twin home'}.</small>` : ''}</div>`;
}
function paintCard() {
  const h = byId(sel); if (!h) return; const L = $('#looks'), had = document.activeElement?.closest?.('#looks') ? Object.entries(document.activeElement.dataset)[0] : null; L.innerHTML = looks(h); $('#facts').innerHTML = facts(h); if (had) $(`[data-${had[0]}="${had[1]}"]`, L)?.focus({ preventScroll: true });
  $$('[data-roof],[data-fac]', L).forEach(b => b.addEventListener('click', () => { const o = BLD[h.bld], k = b.dataset.roof !== undefined ? 'roof' : 'fac', v = +b.dataset[k]; if (o[k] === v) return; o[k] = v; dropVolumes(); D?.restyle([h.id, ...same(h).filter(x => x !== h).map(x => x.id)]); syncStyleBtn(); renderList(); paintCard(); showHour(+range.value); }));
  $$('[data-fin]', L).forEach(b => b.addEventListener('click', () => { const v = +b.dataset.fin; if (h.fin === v) return; h.fin = v; D?.restyle([h.id]); if (lvl === 2) setLvl(planFl); paintCard(); }));
}
function paintPlan() { const h = byId(sel); if (!h) return; $('#plan').innerHTML = plan(h, planFl) + '<i class="north" aria-hidden="true">N</i>'; $$('[data-plan]', detail).forEach(b => b.setAttribute('aria-pressed', +b.dataset.plan === planFl)); }
function pick(id) {
  const h = byId(id); if (walkOn) return; sel = id; tip.hidden = true; stage.classList.add('is-picked'); lvl = 2; planFl = 0; syncLift(); D?.select(id);
  detail.innerHTML = `<button type="button" class="back">← All homes</button>
    <div class="d-top"><h3>Home ${h.id}</h3><em class="st-${h.st}">${STATUS_NAME[h.st]}</em></div><p class="d-sub">${type(h)}, ${sqft(h.m2)}</p>
    <button type="button" class="btn enter">Walk inside</button><div id="looks"></div>
    <div class="seg plan-tabs" role="group" aria-label="Floor"><button type="button" data-plan="0">First floor</button><button type="button" data-plan="1">Second floor</button></div><div class="plan" id="plan"></div><div id="facts"></div>
    ${h.st === 'w' ? `<button type="button" class="btn btn-primary ask">Ask about this home</button><p class="ask-note" role="status" hidden></p>` : ''}`;
  paintCard(); paintPlan(); listView.hidden = true; detail.hidden = false; panel.scrollTop = 0; $('.back', detail).addEventListener('click', back); $$('[data-plan]', detail).forEach(b => b.addEventListener('click', () => { planFl = +b.dataset.plan; paintPlan(); if (lvl !== planFl) setLvl(planFl); }));
  $('.enter', detail).addEventListener('click', enterWalk); $('.enter', detail).addEventListener('pointerenter', () => D?.walk.preload().catch(() => {}), { once: true });
  $('.ask', detail)?.addEventListener('click', e => { const n = $('.ask-note', detail), b = BLD[h.bld]; n.textContent = `This is a demo, so nothing is sent. On your site a form opens here and your sales team gets: home ${h.id}, ${ROOFS[b.roof].n.toLowerCase()} style, ${FACS[b.fac].n.toLowerCase()} exterior, ${FINS[h.fin].n.toLowerCase()} interior.`; n.hidden = false; n.scrollIntoView({ block: 'nearest' }); });
  $$('[data-id]', mapBox).forEach(p => p.classList.toggle('on', p.dataset.id === id)); showHour(+range.value); if (!wide.matches) stage.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' }); else $('.back', detail).focus({ preventScroll: true });
}
function back() { const id = sel; sel = null; stage.classList.remove('is-picked'); detail.hidden = true; listView.hidden = false; D?.select(null); renderList(); $$('[data-id]', mapBox).forEach(p => p.classList.remove('on')); showHour(+range.value); if (id) $(`[data-id="${id}"]`, rows)?.focus({ preventScroll: true }); }

/* ---------- piętra wybranego domu ---------- */
const lift = $$('[data-fl]'), syncLift = () => lift.forEach(b => b.setAttribute('aria-pressed', +b.dataset.fl === lvl));
function setLvl(l) { lvl = l; syncLift(); D?.setLevel(l); if (l < 2 && l !== planFl) { planFl = l; paintPlan(); } }
lift.forEach(b => b.addEventListener('click', () => setLvl(+b.dataset.fl)));

/* ---------- godzina ---------- */
const showHour = h => { range.value = h; clock.textContent = hhmm(h); range.setAttribute('aria-valuetext', 'May 15, ' + hhmm(h)); if (sel) share.textContent = `${Math.round(gardenShare(byId(sel), h) * 20) * 5}% of the backyard is in the sun`; share.hidden = !sel; };
let hourRaf = 0; range.addEventListener('input', () => { stopPlay(); if (!hourRaf) hourRaf = requestAnimationFrame(() => { hourRaf = 0; showHour(+range.value); D?.setHour(+range.value); }); });
let playing = false; const stopPlay = () => { if (!playing) return; playing = false; D?.play(false); playBtn.textContent = '▶ Full day'; };
playBtn.addEventListener('click', () => { if (playing) return stopPlay(); if (!D) return; playing = true; playBtn.textContent = '❚❚ Stop'; if (+range.value > 21) D.setHour(5.2); D.play(true, showHour, v => { if (!v) { playing = false; playBtn.textContent = '▶ Full day'; } }); });

/* ---------- etykiety nad domami i dymek ---------- */
const tags = new Map();
function onLabels(l) {
  const tight = o => l.some(p => p !== o && Math.abs(p.x - o.x) < 92 && Math.abs(p.y - o.y) < 32); stage.classList.toggle('is-near', !!D?.near());
  const seen = new Set(), top = canvas.offsetTop; for (const o of l) { seen.add(o.id); let b = tags.get(o.id); if (!b) { b = document.createElement('button'); b.type = 'button'; b.tabIndex = -1; b.className = 'tag st-' + o.a.st; b.innerHTML = `<b>${o.id}</b><span>${sqft(o.a.m2)}</span>`; b.addEventListener('click', () => pick(o.id)); b.addEventListener('pointerenter', () => D?.hover(o.id)); b.addEventListener('pointerleave', () => D?.hover(null)); chips.append(b); tags.set(o.id, b); } b.classList.toggle('sm', tight(o)); b.hidden = o.y < 14 || o.y > canvas.clientHeight - 14 || o.x < 24 || o.x > canvas.clientWidth - 24; b.style.transform = `translate(${o.x.toFixed(1)}px,${(o.y + top).toFixed(1)}px) translate(-50%,-100%)`; }
  for (const [id, b] of tags) if (!seen.has(id)) { b.remove(); tags.delete(id); }
}
function onHover(id, x, y) { if (!id || sel) { tip.hidden = true; return; } const h = byId(id); tip.hidden = false; tip.innerHTML = `<b>Home ${h.id}</b> ${type(h).toLowerCase()}, ${sqft(h.m2)}<br>${sqft(h.plotM2)} lot, ${price(h)}`; tip.style.transform = `translate(${x + 16}px,${y + 14}px)`; }

/* ---------- spacer po domu ---------- */
let walkOn = false, hintT = 0, mapFl = 0; const wk = $('#walk'), wMap = $('#walk-map'), wRoom = $('#walk-room'), wHint = $('#walk-hint'), wFin = $('#walk-fin'), wLvl = $('#walk-lvl'), puck = $('#puck'), puckP = $('polygon', puck);
function drawPuck(pts) { puck.classList.toggle('on', !!pts); if (pts) puckP.setAttribute('points', pts.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ')); }
function hint(t) { clearTimeout(hintT); wHint.textContent = t; wHint.classList.toggle('on', !!t); if (t) hintT = setTimeout(() => hint(''), 11000); }
function drawMap(fl) { const h = byId(sel); mapFl = fl; wMap.innerHTML = plan(h, fl, '<g class="me"><path d="M0 0L-26 -46A53 53 0 0 1 26 -46Z"/><circle r="9"/></g>'); $$('[data-r]', wMap).forEach(r => { r.addEventListener('click', () => { D.walk.room(+r.dataset.r); hint(''); }); }); wLvl.textContent = fl ? 'Go downstairs' : 'Go upstairs'; lastRoom = null; }
function drawFin() { const h = byId(sel); wFin.innerHTML = FINS.map((o, i) => `<button type="button" data-f="${i}" aria-pressed="${h.fin === i}" aria-label="Finish: ${o.n}" title="${o.n}"><i style="background:linear-gradient(135deg,${o.c[0]} 50%,${o.c[1]} 50%)"></i></button>`).join(''); $$('[data-f]', wFin).forEach(b => b.addEventListener('click', async () => { const v = +b.dataset.f; if (v === h.fin || wFin.dataset.busy || !D) return; wFin.dataset.busy = 1; $$('[data-f]', wFin).forEach(x => x.setAttribute('aria-pressed', x === b)); hint(`Changing finish: ${FINS[v].n}…`); await new Promise(r => setTimeout(r, 60)); try { await D.walk.refinish(v); } catch (e) { console.error('Nie udało się zmienić wykończenia:', e); } delete wFin.dataset.busy; hint(''); if (walkOn) drawFin(); })); }
async function enterWalk() {
  const btn = $('.enter', detail), id = sel; if (!D || !id || walkOn || D.walk.loading) return; stopPlay(); btn.setAttribute('aria-busy', 'true'); btn.classList.add('busy'); let ok = false; const say = t => { btn.textContent = t; };
  try { ok = await D.walk.start(id, { onStep: t => say((STEP[t] || t) + '…'), info: walkInfo }); } catch (e) { console.error('Spacer nie wystartował:', e); say(D ? 'Could not load. Try again' : 'Walk inside'); btn.removeAttribute('aria-busy'); btn.classList.remove('busy'); return; }
  say('Walk inside'); btn.removeAttribute('aria-busy'); btn.classList.remove('busy'); if (!ok) return;
  walkOn = true; stage.classList.add('walking'); document.documentElement.classList.toggle('walk-lock', !wide.matches); wk.hidden = false; tip.hidden = true; drawMap(D.walk.w.level); drawFin(); wRoom.replaceChildren();
  D.setPad(0); $('#walk-exit').focus({ preventScroll: true }); if (wide.matches) window.scrollTo({ top: $('#demo').offsetTop - 76, behavior: reduce ? 'auto' : 'smooth' }); else history.pushState({ walk: 1 }, '');
  setTimeout(() => walkOn && hint(matchMedia('(pointer: coarse)').matches ? 'Tap a spot to move there. Tap the stairs to change floors.' : 'Click a spot to move there, or the stairs to change floors. Drag to look around. Arrow keys move, E and Q change height.'), reduce ? 200 : 2500);
}
let lastRoom = null;
function walkInfo(i) {
  if (!walkOn) return; const h = byId(sel); if (!h) return; const fl = D.walk.w ? D.walk.w.level : 0, L = D.walk.w?.L; if (i.room >= 0 && L.rooms[i.room].fl !== mapFl) drawMap(L.rooms[i.room].fl); else if (i.room < 0 && mapFl !== fl && fl === 0) drawMap(0); const g = $('.me', wMap); if (!g) return; const b = planBox(h, mapFl); g.setAttribute('transform', `translate(${((i.x - b.x0) * b.S).toFixed(1)} ${((i.z - b.z0) * b.S).toFixed(1)}) rotate(${((-i.yaw * 180) / Math.PI).toFixed(1)})`);
  const key = i.room < 0 ? i.out || '' : i.room; if (key !== lastRoom) { lastRoom = key; const r = L.rooms[i.room]; wRoom.innerHTML = r ? `<b>${room(r.n)}</b> ${sqft(r.m2)}` : `<b>${key ? room(key) : 'Home ' + h.id}</b>`; $$('[data-r]', wMap).forEach(x => x.classList.toggle('here', +x.dataset.r === i.room)); }
  if (i.moving) hint('');
}
function closeWalkUi() { walkOn = false; hint(''); drawPuck(null); stage.classList.remove('walking'); document.documentElement.classList.remove('walk-lock'); wk.hidden = true; }
function leaveWalk(pop) {
  if (!walkOn || D?.walk.w?.busy || wFin.dataset.busy) return; const l = D?.walk.w?.level ?? 0; closeWalkUi(); lvl = l; planFl = l; syncLift(); paintPlan(); paintCard(); D?.setPad(pad()); D?.walk.stop(); if (!wide.matches) { if (!pop && history.state?.walk) history.back(); stage.scrollIntoView({ behavior: 'auto', block: 'start' }); } $('.enter', detail)?.focus({ preventScroll: true });
}
$('#walk-exit').addEventListener('click', () => leaveWalk()); $('#walk-out').addEventListener('click', () => { D.walk.room(-1); hint(''); }); wLvl.addEventListener('click', () => { const L = D.walk.w.L, up = !mapFl, i = L.rooms.findIndex(r => r.fl === (up ? 1 : 0) && (up ? r.n === 'Hol' : true)); D.walk.room(i); hint(''); }); window.addEventListener('popstate', () => leaveWalk(true));
const KEY = { KeyW: 'f', ArrowUp: 'f', KeyS: 'b', ArrowDown: 'b', KeyA: 'l', KeyD: 'r', ArrowLeft: 'tl', ArrowRight: 'tr', KeyE: 'up', KeyQ: 'down', Space: 'up', KeyC: 'down', ShiftLeft: 'run', ShiftRight: 'run' };
window.addEventListener('keydown', e => { if (!walkOn || e.metaKey || e.ctrlKey || e.altKey) return; if (e.code === 'Escape') { leaveWalk(); return; } const k = KEY[e.code]; if (!k || (e.code === 'Space' && e.target.matches?.('button')) || (e.target.matches?.('input') && e.code.startsWith('Arrow')) || e.target.matches?.('textarea, input[type=text], input[type=email]')) return; e.preventDefault(); D.walk.key(k, true); });
window.addEventListener('keyup', e => { if (walkOn && KEY[e.code]) D.walk.key(KEY[e.code], false); }); window.addEventListener('blur', () => { if (walkOn) for (const k of new Set(Object.values(KEY))) D.walk.key(k, false); });
for (const [id, k] of [['#walk-go', 'f'], ['#walk-up', 'up'], ['#walk-down', 'down']]) { const b = $(id), set = v => e => { e.preventDefault(); if (walkOn) { D?.walk.key(k, v); b.classList.toggle('on', v); if (v) hint(''); } }; b.addEventListener('pointerdown', set(true)); for (const t of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(t, set(false)); b.addEventListener('contextmenu', e => e.preventDefault()); b.addEventListener('keydown', e => { if (e.code === 'Enter' || e.code === 'Space') set(true)(e); }); b.addEventListener('keyup', e => { if (e.code === 'Enter' || e.code === 'Space') set(false)(e); }); }

/* ---------- start 3D dopiero blisko ekranu ---------- */
const webgl = () => { try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; } };
const pad = () => (walkOn ? 0 : wide.matches ? panel.offsetWidth + 24 : 0);
let starting = false, onScreen = true, tries = 0, sees = null; const awakeNow = () => D?.setActive(onScreen && !document.hidden);
document.addEventListener('visibilitychange', awakeNow);
{ let t; new ResizeObserver(() => { clearTimeout(t); t = setTimeout(() => D?.setPad(pad()), 80); }).observe(stage); }
$$('[data-rot]').forEach(b => b.addEventListener('click', () => D?.rotate(+b.dataset.rot * 0.7))); $$('[data-zoom]').forEach(b => b.addEventListener('click', () => D?.zoom(+b.dataset.zoom)));
async function start(low = false) {
  if (starting) return; starting = true; if (!webgl()) { stage.classList.add('no3d'); return; }
  try {
    const m = await import('../domki-3d/osiedle.js?v=3'), d = await m.createDemo({ canvas, low, mobile: !wide.matches && matchMedia('(pointer: coarse)').matches, onHover, onLabels, onPick: pick, onLost: lost, onFirst: () => stage.classList.add('ready'), onEnv: e => { stage.style.setProperty('--stage', e.bg); stage.classList.toggle('night', e.night > 0.45); } });
    await d.init(pad(), +range.value); D = window.DEMO = d; D.walk.puck(drawPuck); if (reduce) D.rotate(0); applyFilter(); if (sel) { D.select(sel); if (lvl < 2) D.setLevel(lvl); }
    sees?.disconnect(); sees = new IntersectionObserver(es => { onScreen = es[es.length - 1].isIntersecting; awakeNow(); }, { rootMargin: '80px' }); sees.observe(canvas); awakeNow();
  } catch (e) { console.error('Demo 3D nie wystartowało:', e); stage.classList.add('no3d'); D = null; }
}
// karta graficzna zabrała kontekst (mało pamięci, uśpienie): obrazek zamiast pustki i nowy start w lżejszej wersji
function lost() {
  D = null; if (walkOn) closeWalkUi(); stage.classList.remove('ready'); onLabels([]); starting = false; const c = canvas.cloneNode(false); canvas.replaceWith(c); canvas = c;
  if (++tries > 2) { stage.classList.add('no3d'); return; } setTimeout(() => start(true), 900);
}
renderList(); showHour(+range.value);
if ('IntersectionObserver' in window) { const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { io.disconnect(); start(); } }, { rootMargin: '500px' }); io.observe(stage); } else start();
