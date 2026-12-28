// Interfejs demo: lista, filtry, karta mieszkania z rzutem, winda pięter, suwak godziny. Lista i rzuty działają też bez 3D.
import { APTS, STATUS_NAME, wallsOf, openingOf, sunHours, facing } from './dane.js?v=10';

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const nf = (v, d = 0) => v.toLocaleString('pl-PL', { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: true }), zl = v => nf(v).replace(/\s/g, '\u00a0') + '\u00a0zł';
const rooms = n => (n === 1 ? '1\u00a0pokój' : n + '\u00a0pokoje'), floorName = f => (f ? f + '.\u00a0piętro' : 'parter'), hhmm = t => { const m = Math.round(t * 4) * 15; return Math.floor(m / 60) + ':' + String(m % 60).padStart(2, '0'); };
let canvas = $('#scene'); const stage = $('#stage'), panel = $('#panel'), listView = $('#list-view'), detail = $('#detail'), rows = $('#rows'), chips = $('#chips'), tip = $('#tip'), range = $('#hour'), clock = $('#clock'), playBtn = $('#play');
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches, wide = matchMedia('(min-width: 1041px)');
let D = null, sel = null, open = null, want = { count: 0, free: false };

/* ---------- lista ---------- */
const match = a => (!want.count || a.count === want.count) && (!want.free || a.st === 'w');
const price = a => (a.st === 's' ? 'sprzedane' : zl(a.price));
function renderList() {
  const l = APTS.filter(a => match(a) && (open === null || a.fl === open)); rows.replaceChildren();
  $('#count').textContent = l.length ? `${l.length} z ${APTS.length} mieszkań` : 'Nic tu nie pasuje';
  if (!l.length) { const p = document.createElement('p'); p.className = 'none'; p.textContent = 'Zmień liczbę pokoi albo pokaż cały budynek.'; rows.append(p); }
  for (const a of l) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'apt'; b.dataset.id = a.id;
    b.innerHTML = `<b>${a.id}</b><span>${rooms(a.count)}, ${nf(a.m2, 1)}\u00a0m²<small>${floorName(a.fl)}</small></span><em class="st-${a.st}">${a.st === 'w' ? zl(a.price) : STATUS_NAME[a.st]}</em>`;
    b.setAttribute('aria-label', `Mieszkanie ${a.id}, ${rooms(a.count)}, ${nf(a.m2, 1)} m², ${floorName(a.fl)}, ${STATUS_NAME[a.st]}${a.st === 's' ? '' : ', ' + zl(a.price)}`);
    b.addEventListener('click', () => pick(a.id)); b.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') D?.hover(a.id); }); b.addEventListener('pointerleave', () => D?.hover(null)); rows.append(b);
  }
}
function applyFilter() { renderList(); D?.setFilter(want.count || want.free ? match : null); }
$$('[data-count]').forEach(b => b.addEventListener('click', () => { want.count = +b.dataset.count; $$('[data-count]').forEach(x => x.setAttribute('aria-pressed', x === b)); if (sel) back(); applyFilter(); }));
$('#free').addEventListener('change', e => { want.free = e.target.checked; applyFilter(); });

/* ---------- rzut mieszkania z tych samych danych co budynek ---------- */
const planBox = a => { const xs = a.rects.flatMap(r => [r[0], r[2]]), zs = a.rects.flatMap(r => [r[1], r[3]]); return { x0: Math.min(...xs) - 0.45, z0: Math.min(...zs) - 0.45, S: 40 }; };
function plan(a, extra = '') {
  const xs = a.rects.flatMap(r => [r[0], r[2]]), zs = a.rects.flatMap(r => [r[1], r[3]]), x0 = Math.min(...xs) - 0.45, z0 = Math.min(...zs) - 0.45, w = Math.max(...xs) + 0.45 - x0, h = Math.max(...zs) + 0.45 - z0, S = 40, X = v => ((v - x0) * S).toFixed(1), Z = v => ((v - z0) * S).toFixed(1);
  const inA = (x, z) => a.rects.some(r => x > r[0] && x < r[2] && z > r[1] && z < r[3]); let g = '';
  a.rooms.forEach((r, i) => { for (const q of r.r) g += `<rect data-r="${i}" class="${/Łaz|Hol|Garder/.test(r.n) ? 'wet' : 'dry'}" x="${X(q[0])}" y="${Z(q[1])}" width="${((q[2] - q[0]) * S).toFixed(1)}" height="${((q[3] - q[1]) * S).toFixed(1)}"/>`; });
  const seg = (w1, s, e, t, c) => { const p = w1.ax === 'x' ? [X(w1.c - t / 2), Z(s), t * S, (e - s) * S] : [X(s), Z(w1.c - t / 2), (e - s) * S, t * S]; return `<rect class="${c}" x="${p[0]}" y="${p[1]}" width="${p[2].toFixed(1)}" height="${p[3].toFixed(1)}"/>`; };
  for (const w1 of wallsOf(a.fl)) {
    const runs = []; let s = null; for (let t = w1.s; t < w1.e - 0.01; t += 0.05) { const m = t + 0.025, ok = w1.ax === 'x' ? inA(w1.c - 0.03, m) || inA(w1.c + 0.03, m) : inA(m, w1.c - 0.03) || inA(m, w1.c + 0.03); if (ok && s === null) s = t; if (!ok && s !== null) { runs.push([s, t]); s = null; } } if (s !== null) runs.push([s, w1.e]);
    const T = w1.type === 'ext' ? 0.26 : w1.type === 'party' ? 0.2 : 0.1, o = w1.type === 'ext' ? openingOf(w1, a.fl) : null;
    for (const [s0, e0] of runs) {
      let c = s0 - T / 2; const holes = [...w1.doors.map(d => ({ a: d.m - d.w / 2, b: d.m + d.w / 2, d })), ...(o ? [{ a: o.m - o.w / 2, b: o.m + o.w / 2, o }] : [])].filter(q => q.a >= s0 - 0.01 && q.b <= e0 + 0.01).sort((p, q) => p.a - q.a);
      for (const q of holes) { g += seg(w1, c, q.a, T, 'wall'); if (q.o) g += seg(w1, q.a, q.b, T, 'win0') + seg(w1, q.a, q.b, 0.05, 'win'); else if (q.d.w < 1 && w1.type === 'part') { const r = q.d.w * S, v = w1.ax === 'x'; g += v ? `<path class="arc" d="M${X(w1.c)} ${Z(q.a)}h${r}a${r} ${r} 0 0 1 ${-r} ${r}"/>` : `<path class="arc" d="M${X(q.a)} ${Z(w1.c)}v${r}a${r} ${r} 0 0 0 ${r} ${-r}"/>`; } c = q.b; }
      g += seg(w1, c, e0 + T / 2, T, 'wall');
    }
  }
  for (const r of a.rooms) { const q = [...r.r].sort((m, n) => (n[2] - n[0]) * (n[3] - n[1]) - (m[2] - m[0]) * (m[3] - m[1]))[0], cx = X((q[0] + q[2]) / 2), cz = +Z((q[1] + q[3]) / 2), small = (q[2] - q[0]) < 2.4, name = r.n.replace('Salon z aneksem', 'Salon').replace('Pokój z aneksem', 'Pokój').replace('Kuchnia z jadalnią', 'Kuchnia'); g += `<text x="${cx}" y="${cz - 3}" class="${small ? 's' : ''}">${name}</text><text x="${cx}" y="${cz + (small ? 11 : 15)}" class="m ${small ? 's' : ''}">${nf(r.m2, 1)}</text>`; }
  return `<svg viewBox="0 0 ${(w * S).toFixed(0)} ${(h * S).toFixed(0)}" role="img" aria-label="Rzut mieszkania ${a.id}">${g}${extra}</svg>`;
}
function sunText(a) { const t = sunHours(a); return t.length ? t.map(([p, q]) => `${hhmm(p)}–${hhmm(q)}`).join(' i ') : 'bez bezpośredniego słońca'; }

/* ---------- karta mieszkania ---------- */
function pick(id) {
  sel = id; tip.hidden = true; stage.classList.add('is-picked'); const a = APTS.find(x => x.id === id); setOpen(a.fl, false); D?.select(id);
  detail.innerHTML = `<button type="button" class="back">← Lista mieszkań</button>
    <div class="d-top"><h3>Mieszkanie ${a.id}</h3><em class="st-${a.st}">${STATUS_NAME[a.st]}</em></div>
    <div class="plan">${plan(a)}<i class="north" aria-hidden="true">N</i></div>
    <button type="button" class="btn enter">Wejdź do środka</button>
    <dl><div><dt>Powierzchnia</dt><dd>${nf(a.m2, 1)}\u00a0m²</dd></div><div><dt>Układ</dt><dd>${rooms(a.count)}, ${floorName(a.fl)}</dd></div><div><dt>Okna</dt><dd>${facing(a).join(', ')}</dd></div><div><dt>Słońce w salonie</dt><dd>${sunText(a)}</dd></div>
    ${a.st === 's' ? '' : `<div><dt>Cena</dt><dd><strong>${zl(a.price)}</strong></dd></div><div><dt>Cena za m²</dt><dd>${zl(Math.round(a.price / a.m2))}</dd></div>`}</dl>
    ${a.st === 's' ? '' : `<details><summary>Historia ceny</summary><ul><li><span>1 grudnia 2026</span>${zl(a.price)}</li><li><span>15 września 2026</span>${zl(a.old)}</li></ul></details>`}
    ${a.st === 'w' ? `<button type="button" class="btn btn-primary ask">Zapytaj o to mieszkanie</button><p class="ask-note" role="status" hidden>To demo, więc nic nie wysyłam. Na Twojej stronie otworzy się tu formularz, a numer mieszkania trafi do biura sprzedaży razem z pytaniem.</p>` : ''}`;
  listView.hidden = true; detail.hidden = false; panel.scrollTop = 0; $('.back', detail).addEventListener('click', back); $('.enter', detail).addEventListener('click', enterWalk); $('.enter', detail).addEventListener('pointerenter', () => D?.walk.preload().catch(() => {}), { once: true }); $('.ask', detail)?.addEventListener('click', e => { const n = $('.ask-note', detail); n.hidden = false; e.target.setAttribute('disabled', ''); n.scrollIntoView({ block: 'nearest' }); });
  if (!wide.matches) stage.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' }); else $('.back', detail).focus({ preventScroll: true });
}
function back() { const id = sel; sel = null; stage.classList.remove('is-picked'); detail.hidden = true; listView.hidden = false; D?.select(null); renderList(); if (id) $(`[data-id="${id}"]`, rows)?.focus({ preventScroll: true }); }

/* ---------- winda ---------- */
const lift = $$('[data-fl]');
function setOpen(fl, move = true) { open = fl; stage.classList.toggle('is-open', fl !== null); lift.forEach(b => b.setAttribute('aria-pressed', b.dataset.fl === (fl === null ? 'all' : String(fl)))); if (move) { if (sel) back(); D?.openFloor(fl); renderList(); } }
lift.forEach(b => b.addEventListener('click', () => setOpen(b.dataset.fl === 'all' ? null : +b.dataset.fl)));

/* ---------- godzina ---------- */
const showHour = h => { range.value = h; clock.textContent = hhmm(h); range.setAttribute('aria-valuetext', '15 maja, godzina ' + hhmm(h)); };
let hourRaf = 0; range.addEventListener('input', () => { stopPlay(); showHour(+range.value); if (!hourRaf) hourRaf = requestAnimationFrame(() => { hourRaf = 0; D?.setHour(+range.value); }); });
let playing = false; const stopPlay = () => { if (!playing) return; playing = false; D?.play(false); playBtn.textContent = '▶ Cały dzień'; };
playBtn.addEventListener('click', () => { if (playing) return stopPlay(); if (!D) return; playing = true; playBtn.textContent = '❚❚ Stop'; if (+range.value > 21) D.setHour(5.2); D.play(true, showHour, v => { if (!v) { playing = false; playBtn.textContent = '▶ Cały dzień'; } }); });

/* ---------- etykiety na otwartym piętrze i dymek nad budynkiem ---------- */
const tags = new Map();
function onLabels(l) {
  const seen = new Set(), top = canvas.offsetTop; for (const o of l) { seen.add(o.id); let b = tags.get(o.id); if (!b) { b = document.createElement('button'); b.type = 'button'; b.tabIndex = -1; b.className = 'tag st-' + o.a.st; b.innerHTML = `<b>${o.id}</b><span>${nf(o.a.m2, 0)}\u00a0m²</span>`; b.addEventListener('click', () => pick(o.id)); chips.append(b); tags.set(o.id, b); } b.hidden = o.y < 14 || o.y > canvas.clientHeight - 14 || o.x < 10 || o.x > canvas.clientWidth - 10; b.classList.toggle('on', o.sel); b.style.transform = `translate(${o.x.toFixed(1)}px,${(o.y + top).toFixed(1)}px) translate(-50%,-50%)`; }
  for (const [id, b] of tags) if (!seen.has(id)) { b.remove(); tags.delete(id); }
}
function onHover(id, x, y) { if (!id || open !== null) { tip.hidden = true; return; } const a = APTS.find(o => o.id === id); tip.hidden = false; tip.innerHTML = `<b>${a.id}</b> ${rooms(a.count)}, ${nf(a.m2, 1)}\u00a0m²<br>${price(a)}`; tip.style.transform = `translate(${x + 16}px,${y + 14}px)`; }

/* ---------- spacer po mieszkaniu ---------- */
let walkOn = false, hintT = 0; const wk = $('#walk'), wMap = $('#walk-map'), wRoom = $('#walk-room'), wHint = $('#walk-hint'), puck = $('#puck'), puckP = $('polygon', puck);
function drawPuck(pts) { puck.classList.toggle('on', !!pts); if (pts) puckP.setAttribute('points', pts.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ')); }
function hint(t) { clearTimeout(hintT); wHint.textContent = t; wHint.classList.toggle('on', !!t); if (t) hintT = setTimeout(() => hint(''), 11000); }
async function enterWalk() {
  const btn = $('.enter', detail), id = sel; if (!D || !id || walkOn || D.walk.loading) return; stopPlay(); btn.setAttribute('aria-busy', 'true'); btn.classList.add('busy'); let ok = false;
  try { ok = await D.walk.start(id, { onStep: t => { btn.textContent = t + '…'; }, info: walkInfo }); } catch (e) { console.error('Spacer nie wystartował:', e); btn.textContent = D ? 'Nie udało się wczytać. Spróbuj jeszcze raz' : 'Wejdź do środka'; btn.removeAttribute('aria-busy'); btn.classList.remove('busy'); return; }
  btn.textContent = 'Wejdź do środka'; btn.removeAttribute('aria-busy'); btn.classList.remove('busy'); if (!ok) return;
  const a = APTS.find(x => x.id === id), out = D.walk.w.L.windows.find(v => v.open >= 0); walkOn = true; stage.classList.add('walking'); document.documentElement.classList.toggle('walk-lock', !wide.matches); wk.hidden = false; tip.hidden = true;
  wMap.innerHTML = plan(a, '<g class="me"><path d="M0 0L-26 -46A53 53 0 0 1 26 -46Z"/><circle r="9"/></g>'); $$('[data-r]', wMap).forEach(r => { r.addEventListener('click', () => { D.walk.room(+r.dataset.r); hint(''); }); });
  $('#walk-out').hidden = !out; if (out) $('#walk-out').textContent = { Balkon: 'Na balkon', Taras: 'Na taras', 'Ogródek': 'Do ogródka' }[out.exit.kind]; lastRoom = null; wRoom.replaceChildren();
  D.setPad(0); $('#walk-exit').focus({ preventScroll: true }); if (wide.matches) window.scrollTo({ top: $('#demo').offsetTop - 76, behavior: reduce ? 'auto' : 'smooth' }); else history.pushState({ walk: 1 }, '');
  setTimeout(() => walkOn && hint(matchMedia('(pointer: coarse)').matches ? 'Dotknij miejsca, żeby tam polecieć. Przesuń palcem, żeby się rozejrzeć.' : 'Kliknij miejsce, żeby tam polecieć. Przeciągnij, żeby się rozejrzeć. Strzałki to ruch, E i Q wysokość.'), reduce ? 200 : 2500);
}
let lastRoom = null;
function walkInfo(i) {
  if (!walkOn) return; const a = APTS.find(x => x.id === sel), g = $('.me', wMap); if (!a || !g) return; const b = planBox(a); g.setAttribute('transform', `translate(${((i.x - b.x0) * b.S).toFixed(1)} ${((i.z - b.z0) * b.S).toFixed(1)}) rotate(${((-i.yaw * 180) / Math.PI).toFixed(1)})`);
  const key = i.room < 0 ? i.out || '' : i.room; if (key !== lastRoom) { lastRoom = key; const r = a.rooms[i.room]; wRoom.innerHTML = r ? `<b>${r.n}</b> ${nf(r.m2, 1)}\u00a0m²` : `<b>${key || 'Mieszkanie ' + a.id}</b>`; $$('[data-r]', wMap).forEach(x => x.classList.toggle('here', +x.dataset.r === i.room)); }
  if (i.moving) hint('');
}
function closeWalkUi() { walkOn = false; hint(''); drawPuck(null); stage.classList.remove('walking'); document.documentElement.classList.remove('walk-lock'); wk.hidden = true; }
function leaveWalk(pop) {
  if (!walkOn || D?.walk.w?.busy) return; closeWalkUi(); D?.setPad(pad()); D?.walk.stop(); if (!wide.matches) { if (!pop && history.state?.walk) history.back(); stage.scrollIntoView({ behavior: 'auto', block: 'start' }); } $('.enter', detail)?.focus({ preventScroll: true });
}
$('#walk-exit').addEventListener('click', () => leaveWalk()); $('#walk-out').addEventListener('click', () => { D.walk.room(-1); hint(''); }); window.addEventListener('popstate', () => leaveWalk(true));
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
    const m = await import('./budynek.js?v=10'), d = await m.createDemo({ canvas, low, mobile: !wide.matches && matchMedia('(pointer: coarse)').matches, onHover, onLabels, onPick: pick, onLost: lost, onFirst: () => stage.classList.add('ready'), onEnv: e => { stage.style.setProperty('--stage', e.bg); stage.classList.toggle('night', e.night > 0.45); } });
    await d.init(pad(), +range.value); D = window.DEMO = d; D.walk.puck(drawPuck); if (reduce) D.rotate(0); applyFilter(); if (sel) D.select(sel); else if (open !== null) D.openFloor(open);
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
