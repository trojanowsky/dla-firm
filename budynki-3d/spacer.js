// Spacer po wybranym mieszkaniu: wejście kamerą z makiety do środka, chodzenie, niebo za oknem, odbicia i cienie kontaktowe.
import * as THREE from '../assets/vendor/three.module.min.js';
import { APTS } from './dane.js';
import { layout, CEIL, EYE } from './uklad.js';
import { loadAssets, buildInterior } from './wnetrze.js';

const PI = Math.PI, TAU = PI * 2, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t, sstep = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); }, wrap = a => ((((a + PI) % TAU) + TAU) % TAU) - PI;
export { loadAssets };

const NOISE = 'float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);} float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);} float fb(vec2 p){return n2(p)*.5+n2(p*2.1)*.27+n2(p*4.3)*.15+n2(p*9.1)*.08;}\n';

/* ---------- niebo i okolica poza makietą ---------- */
export function createWorld(ctx) {
  const g = new THREE.Group(), u = { hor: { value: new THREE.Color() }, zen: { value: new THREE.Color() }, sunC: { value: new THREE.Color() }, sun: ctx.U.sun, I: { value: 1 }, n: ctx.U.night, op: { value: 1 }, sE: { value: 0 } };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(200, 48, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, transparent: true, depthWrite: false, uniforms: u, vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: NOISE + `varying vec3 d; uniform vec3 hor,zen,sunC,sun; uniform float I,n,op,sE;
    void main(){ vec3 v=normalize(d); float y=max(v.y,0.), a=atan(v.x,v.z); float dd=1.-n; vec3 zb=mix(zen,zen*vec3(.42,.62,.92),dd), hb=mix(hor,mix(hor,zen,.55)*vec3(.92,1.,1.06),dd*.8); vec3 c=mix(hb,zb,smoothstep(-.04,.5,y))*I; float m=max(dot(v,sun),0.); vec3 haze=mix(hb,zb,.18)*I;
      c+=sunC*sE*(pow(m,5.)*.03+pow(m,48.)*.14+smoothstep(.99975,.9999,m)*5.);
      vec2 p=v.xz/(y+.12); float f=fb(p*.9+3.)*.72+fb(p*3.1)*.28, k=smoothstep(.5,.74,f)*smoothstep(.015,.2,y); vec3 cl=mix(hor*I*1.02+sunC*sE*.07,hor*I*.66,smoothstep(.62,.9,f)); c=mix(c,cl,k*.78*(1.-n*.55));
      c+=vec3(.9,.95,1.)*step(.9975,h2(floor(v.xz/(y+.35)*190.)))*n*smoothstep(.1,.4,y)*.22*(1.-k);
      // bloki i drzewa na horyzoncie
      float q=a*9., id=floor(q), hh=h2(vec2(id,3.)), bh=step(.52,hh)*(.022+.05*h2(vec2(id,7.))), bx=fract(q); bh*=step(.08,bx)*step(bx,.9); vec3 lit=(sunC*sE*max(sun.y,.1)*.2+hor*I*.55); if(v.y<bh+.004&&v.y>-.03){ vec3 b=mix(vec3(.62,.58,.53),vec3(.8,.78,.74),h2(vec2(id,1.)))*lit; vec2 w=vec2(bx*9.,v.y*210.); float wi=step(.28,fract(w.x))*step(.35,fract(w.y)); b=mix(b,b*.55,wi*(1.-n)); b+=vec3(1.,.7,.36)*wi*n*step(.62,h2(floor(w)+id))*.55; c=mix(b,haze,.38*(1.-n*.6)); }
      for(int i=0;i<3;i++){ float fi=float(i), s=a*(26.-fi*6.)+fi*9.; float th=.052-.013*fi+fb(vec2(s,fi*4.))*(.05-.008*fi)-.026; if(v.y<th-.004*fi){ vec3 tr=mix(vec3(.16,.21,.09),vec3(.24,.30,.13),fb(vec2(s*3.,v.y*160.)))*lit*(.8+.5*smoothstep(th-.03,th,v.y)); c=mix(tr,haze,(.42-.18*fi)*(1.-n*.65)); } }
      gl_FragColor=vec4(max(c,vec3(0.)),op); }` })); sky.renderOrder = -12; sky.frustumCulled = false; g.add(sky);
  const s = new THREE.Shape(); s.absarc(0, 0, 190, 0, TAU); const h = new THREE.Path(); h.moveTo(-35.02, 21); h.lineTo(-35.02, -27); h.lineTo(35.02, -27); h.lineTo(35.02, 21); h.closePath(); s.holes.push(h);
  const land = new THREE.Mesh(new THREE.ShapeGeometry(s, 64).rotateX(-PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: u, vertexShader: 'varying vec3 w; void main(){ vec4 p=modelMatrix*vec4(position,1.); w=p.xyz; gl_Position=projectionMatrix*viewMatrix*p; }',
    fragmentShader: NOISE + `varying vec3 w; uniform vec3 hor,zen,sunC,sun; uniform float I,n,op,sE; void main(){ float r=length(w.xz); vec3 L=sunC*sE*max(sun.y,0.)*.31+mix(hor,zen,.5)*I*.95; float f=fb(w.xz*.05), g=fb(w.xz*1.7);
      vec3 c=mix(vec3(.125,.165,.058),vec3(.18,.215,.085),f)*(.72+.5*g); c=mix(c,vec3(.36,.32,.17)*(.9+.2*g),smoothstep(.55,.62,n2(w.xz*.021+4.))*smoothstep(60.,80.,r)); float road=smoothstep(2.85,2.75,abs(w.z+17.6)); c=mix(c,vec3(.13)*(.9+.2*g),road); float kerb=smoothstep(.75,.7,abs(w.z+13.9)); c=mix(c,vec3(.42,.4,.37),kerb); float dash=step(abs(w.z+17.6),.06)*step(.5,fract(w.x/4.)); c=mix(c,vec3(.75),dash);
      c*=L; c=mix(c,mix(hor,zen,.35)*I*.8,smoothstep(50.,210.,r)*.62); gl_FragColor=vec4(c,op); }` })); land.position.y = -0.03; land.renderOrder = -11; g.add(land);
  const trees = ctx.farTrees(); g.add(trees); g.visible = false; ctx.scene.add(g);
  return { g, u, sky, trees, set(op) { u.op.value = op; g.visible = op > 0.002; trees.visible = op > 0.6; }, sync(E) { u.hor.value.copy(E.hor); u.zen.value.copy(E.sky); u.sunC.value.copy(E.sun); u.I.value = (E.S.sky / PI) * 1.25; u.sE.value = E.S.I; } };
}

export async function createWalk(ctx, id, { onStep } = {}) {
  const { renderer, scene, camera, lite, U, THREE: _ } = ctx, step = onStep || (() => {}), nextFrame = () => new Promise(r => setTimeout(r, 0));
  step('Pobieram meble'); const A = await loadAssets(), a = APTS.find(o => o.id === id), L = layout(a); step('Ustawiam meble'); await nextFrame();
  const pm = new THREE.PMREMGenerator(renderer), ES = lite ? 128 : 256, blank = new THREE.Scene(); const env0 = pm.fromScene(blank, 0, 0.1, 10, { size: ES });
  const I = buildInterior({ L, A, glass: ctx.glass, U, lite, envs: env0.texture }), { FY } = I; await nextFrame();
  const shell = ctx.buildShell(a, Infinity), cut = ctx.buildShell(a, 1.35); await nextFrame(); I.group.visible = shell.visible = cut.visible = false; scene.add(I.group, shell, cut);

  /* ---------- światło odbite: osobny wątek ---------- */
  step('Liczę światło w pokojach'); const wk = new Worker(new URL('./swiatlo.js', import.meta.url)); let mean = null, busyW = true, again = false, first = null, lightN = 0; const ready = new Promise((r, x) => { first = r; wk.onerror = e => x(new Error('swiatlo.js: ' + e.message)); });
  const BOOST = 4.6, lampA = l => mix(0.85, 1, l), eyeExp = m => clamp(1.55 / Math.pow(m + 0.08, 0.78), 0.55, 3) * mix(1, 0.8, U.night.value); function ask() { if (busyW) { again = true; return; } busyW = true; const E = ctx.env(), S = E.S, v = new THREE.Vector3(S.x, S.y, S.z).normalize(); wk.postMessage({ t: 'light', id: ++lightN, sun: [v.x, v.y, v.z], sunI: S.I, sunC: E.sun.toArray(), hor: E.hor.toArray(), zen: E.sky.toArray(), sky: S.sky, boost: BOOST, lamp: E.lamp, lampA: lampA(E.lamp), ground: [0.19, 0.19, 0.15] }); }
  wk.onmessage = ({ data }) => { if (data.t === 'built') { stats.build = data; busyW = false; ask(); return; } stats.light = data.ms; I.lmTex.image.data.set(data.lm); I.lmTex.needsUpdate = true; data.tex.forEach((t, i) => { I.vol[i].image.data.set(t); I.vol[i].needsUpdate = true; }); mean = data.mean; busyW = false; I.uni.inR.value = mix(0.8, 1.5, U.night.value); const lampE = ctx.env().lamp; I.rooms.forEach(o => o.mats.forEach(m => { if (m.userData.glow) m.emissiveIntensity = (m.userData.glow === 2 ? 2.6 : 5.5) * (o.dark ? lampA(lampE) : lampE); })); if (first) { const f = first; first = null; f(); } else { queue = order(); quiet = 0; } ctx.moved(); if (again) { again = false; ask(); } };
  const stats = {}; wk.postMessage(I.job); for (let i = 0; i < a.rooms.length; i++) { L.viewOf(i); await nextFrame(); } await ready;

  /* ---------- odbicia: mapa otoczenia każdego pokoju z jego środka ---------- */
  let queue = [], quiet = 0; const envRT = new Map(), order = () => { const c = roomNow < 0 ? 0 : roomNow; return I.rooms.map(o => o.i).sort((m, n) => (m === c ? -1 : n === c ? 1 : 0)); };
  function capture(i) { const o = I.rooms[i], op = world.u.op.value, vis = I.glasses.map(m => m.visible); world.set(1); I.glasses.forEach(m => { m.visible = false; }); center(o.pos.x, o.pos.z); const rt = pm.fromScene(scene, 0, 0.05, 300, { size: ES, position: o.pos }); I.glasses.forEach((m, k) => { m.visible = vis[k]; }); o.mats.forEach(m => { m.envMap = rt.texture; }); envRT.get(i)?.dispose(); envRT.set(i, rt); world.set(op); }

  /* ---------- lustro ---------- */
  const mir = I.mirrors.map(q => { const rt = new THREE.WebGLRenderTarget(lite ? 384 : 768, lite ? 480 : 960, { type: THREE.HalfFloatType, samples: 2 }), vp = new THREE.Matrix4(), m = new THREE.Mesh(new THREE.PlaneGeometry(q.w, q.h), new THREE.ShaderMaterial({ uniforms: { t: { value: rt.texture }, vp: { value: vp } }, vertexShader: 'varying vec4 q; uniform mat4 vp; void main(){ vec4 p=modelMatrix*vec4(position,1.); q=vp*p; gl_Position=projectionMatrix*viewMatrix*p; }', fragmentShader: 'varying vec4 q; uniform sampler2D t; void main(){ vec3 c=texture2D(t,clamp(q.xy/q.w*.5+.5,.001,.999)).rgb; gl_FragColor=vec4(c*vec3(.93,.955,.95),1.); }' })); m.matrixAutoUpdate = false; m.matrix.copy(q.m).multiply(new THREE.Matrix4().makeTranslation(q.x, q.y, q.z)); m.matrix.elements[13] += FY; I.group.add(m); const n = new THREE.Vector3(0, 0, 1).transformDirection(q.m), c = new THREE.Vector3().setFromMatrixPosition(m.matrix); return { rt, vp, m, n, c, cam: new THREE.PerspectiveCamera() }; });
  const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), pl = new THREE.Plane(), cp = new THREE.Vector4(), qv = new THREE.Vector4();
  function renderMirrors() { for (const o of mir) { v1.copy(camera.position).sub(o.c); const d = v1.dot(o.n); v3.copy(v1).negate().normalize(); o.on = inside && d > 0.02 && v1.length() < 8 && (v1.length() < 1.2 || v3.dot(v2.set(0, 0, -1).applyQuaternion(camera.quaternion)) > 0.35); if (!o.on) { o.m.visible = true; continue; }
    const c = o.cam; c.position.copy(camera.position).addScaledVector(o.n, -2 * d); v2.set(0, 0, -1).applyQuaternion(camera.quaternion); v2.addScaledVector(o.n, -2 * v2.dot(o.n)); v3.set(0, 1, 0).applyQuaternion(camera.quaternion); v3.addScaledVector(o.n, -2 * v3.dot(o.n)); c.up.copy(v3); c.lookAt(v1.copy(c.position).add(v2)); c.updateMatrixWorld(); c.projectionMatrix.copy(camera.projectionMatrix); o.vp.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
    pl.setFromNormalAndCoplanarPoint(o.n, o.c).applyMatrix4(c.matrixWorldInverse); cp.set(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant); const e = c.projectionMatrix.elements; qv.set((Math.sign(cp.x) + e[8]) / e[0], (Math.sign(cp.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); cp.multiplyScalar(2 / cp.dot(qv)); e[2] = cp.x; e[6] = cp.y; e[10] = cp.z + 1; e[14] = cp.w; c.projectionMatrixInverse.copy(c.projectionMatrix).invert(); o.m.visible = false; renderer.setRenderTarget(o.rt); renderer.clear(); renderer.render(scene, c); o.m.visible = true; } }

  /* ---------- stan spaceru ---------- */
  const world = ctx.world(), salon = Math.max(0, a.rooms.findIndex(o => /Salon|aneks/.test(o.n))), start = L.viewOf(salon) || { x: a.rects[0][0] + 1, z: a.rects[0][1] + 1, yaw: 0 };
  const P = { x: start.x, z: start.z, yaw: start.yaw, pitch: -0.06, y: EYE }, keys = new Set(); let fly = null, inside = false, route = null, vel = [0, 0], look = null, drag = null, roomNow = salon, out = null, expo = 1, ended = null, hold = 0, info = null, sinceHint = 0;
  const Qa = new THREE.Quaternion(), Qb = new THREE.Quaternion(), EU = new THREE.Euler(0, 0, 0, 'YXZ'), P0 = new THREE.Vector3(), Pc = new THREE.Vector3(), P1 = new THREE.Vector3(), O = { pos: new THREE.Vector3(), q: new THREE.Quaternion(), fov: 24, off: 0 };
  const CX = [(Math.min(...a.rects.map(r => r[0])) + Math.max(...a.rects.map(r => r[2]))) / 2, (Math.min(...a.rects.map(r => r[1])) + Math.max(...a.rects.map(r => r[3]))) / 2], LK = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0);
  const vfov = () => { const { W, Hh, padR } = ctx.size(), as = W / Hh; return as > 1.25 ? 56 : as > 0.9 ? 64 : 74; };
  const eyeQ = q => q.setFromEuler(EU.set(P.pitch, P.yaw, 0, 'YXZ'));
  function center(x, z) { world.g.position.set(x, 0, z); world.g.children[1].position.set(-x, -0.03, -z); world.trees.position.set(-x, 0, -z); }
  function place(jx = 0, jy = 0) {
    const { W, Hh, dpr } = ctx.size(); let f = vfov(), off = 0; camera.near = 0.05; camera.far = 420;
    if (fly) { const t = fly.dir > 0 ? fly.t : 1 - fly.t, e = sstep(0, 1, t), m = 1 - e; const fx = -Math.sin(P.yaw), fz = -Math.cos(P.yaw); P1.set(P.x, FY + P.y, P.z); Pc.set(P.x - fx * 5, FY + 9, P.z - fz * 5); camera.position.set(m * m * O.pos.x + 2 * m * e * Pc.x + e * e * P1.x, m * m * O.pos.y + 2 * m * e * Pc.y + e * e * P1.y, m * m * O.pos.z + 2 * m * e * Pc.z + e * e * P1.z); { const h = sstep(0, 0.92, t); v1.set(mix(CX[0], P.x + fx * 3, h), mix(FY + 0.8, FY + P.y - 0.18, h), mix(CX[1], P.z + fz * 3, h)); LK.lookAt(camera.position, v1, UP); Qa.setFromRotationMatrix(LK); camera.quaternion.slerpQuaternions(O.q, Qa, sstep(0, 0.35, t)); eyeQ(Qb); camera.quaternion.slerp(Qb, sstep(0.8, 1, t)); } const k = Math.pow(e, 1.6); f = Math.atan(mix(Math.tan((O.fov * PI) / 360), Math.tan((f * PI) / 360), k)) * 360 / PI; off = O.off * (1 - sstep(0.1, 0.8, t)); camera.near = t < 0.6 ? 0.6 : 0.05; }
    else { camera.position.set(P.x, FY + P.y, P.z); eyeQ(camera.quaternion); }
    camera.fov = f; camera.aspect = W / Hh; camera.setViewOffset(W, Hh, off + jx / dpr, jy / dpr, W, Hh); camera.updateProjectionMatrix(); camera.updateMatrixWorld(); center(camera.position.x, camera.position.z);
  }
  function visible(t) { const deep = !fly || (t > 0.985 && camera.position.y < FY + CEIL - 0.08); if (deep !== inside) { inside = deep; ctx.dirty(); } I.group.visible = true; shell.visible = inside; cut.visible = !inside; ctx.around(a.fl, inside); world.set(sstep(0.3, 0.75, t)); }

  function go(x, z, o = {}) { const p = L.path(P.x, P.z, x, z); if (!p || p.length < 2) { if (o.yaw !== undefined) look = { yaw: o.yaw, pitch: -0.05 }; ctx.wake(); return false; } let len = 0; const acc = [0]; for (let i = 1; i < p.length; i++) { len += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); acc.push(len); } if (ctx.reduce) { P.x = p[p.length - 1][0]; P.z = p[p.length - 1][1]; if (o.yaw !== undefined) P.yaw = o.yaw; ctx.moved(); ctx.wake(); return true; } route = { p, acc, len, s: 0, v: 0, yaw: o.yaw, pitch: o.pitch ?? -0.05, steer: o.steer !== false }; look = null; ctx.wake(); return true; }
  const along = s => { const { p, acc, len } = route; s = clamp(s, 0, len); let i = 1; while (i < acc.length - 1 && acc[i] < s) i++; const t = (s - acc[i - 1]) / Math.max(1e-6, acc[i] - acc[i - 1]); return [mix(p[i - 1][0], p[i][0], t), mix(p[i - 1][1], p[i][1], t)]; };
  const turn = (target, dt, k = 4.2, max = 2.6) => { const d = wrap(target - P.yaw), s = clamp(d * k, -max, max) * dt; P.yaw += Math.abs(s) > Math.abs(d) ? d : s; return Math.abs(d) > 0.002; };

  function update(dt) {   // true, jeśli obraz się zmienił
    let mv = false; if (fly) { fly.t = Math.min(1, fly.t + dt / fly.T); mv = true; if (fly.t >= 1) { const d = fly.dir; fly = null; if (d < 0) { ended && ended(); return true; } hold = 1; } visible(fly ? (fly.dir > 0 ? fly.t : 1 - fly.t) : 1); if (fly) return true; }
    if (route) {
      mv = true; const left = route.len - route.s, vmax = keys.size ? 0 : 2.0; route.v = Math.min(vmax, route.v + dt * 3.4, Math.sqrt(Math.max(0.02, 2 * 2.6 * left))); route.s += route.v * dt; const q = along(route.s), k = 1 - Math.exp(-dt * 11); P.x += (q[0] - P.x) * k; P.z += (q[1] - P.z) * k;
      if (!drag && route.steer) { const c = along(route.s + 1.15), d = Math.hypot(c[0] - P.x, c[1] - P.z), ty = left < 1.1 && route.yaw !== undefined ? route.yaw : d > 0.35 ? Math.atan2(-(c[0] - P.x), -(c[1] - P.z)) : P.yaw; if (Math.abs(wrap(ty - P.yaw)) > (route.yaw !== undefined ? 0.01 : 0.45) || route.t0) { route.t0 = Math.abs(wrap(ty - P.yaw)) > 0.05; turn(ty, dt, 3.2, 2.4); } P.pitch += (-0.05 - P.pitch) * (1 - Math.exp(-dt * 1.6)); }
      if (route.s >= route.len - 0.004 && Math.hypot(P.x - q[0], P.z - q[1]) < 0.012) { if (route.yaw !== undefined && !drag) look = { yaw: route.yaw, pitch: route.pitch }; route = null; } if (keys.size) route = null;
    }
    if (look) { const m = turn(look.yaw, dt, 5, 3), d = look.pitch - P.pitch; P.pitch += d * (1 - Math.exp(-dt * 5)); mv = true; if (!m && Math.abs(d) < 0.002) look = null; }
    if (drag && (Math.abs(drag.vx) > 0 || Math.abs(drag.vy) > 0)) { P.yaw += drag.vx; P.pitch = clamp(P.pitch + drag.vy, -1.15, 1.0); drag.vx = drag.vy = 0; mv = true; } else if (!drag && spinV && Math.abs(spinV) > 0.02) { P.yaw += spinV * dt; spinV *= Math.exp(-dt * 5); mv = true; }
    const f = (keys.has('f') ? 1 : 0) - (keys.has('b') ? 1 : 0), s = (keys.has('r') ? 1 : 0) - (keys.has('l') ? 1 : 0), t = (keys.has('tl') ? 1 : 0) - (keys.has('tr') ? 1 : 0); if (t) { P.yaw += t * dt * 1.7; mv = true; }
    const sp = keys.has('run') ? 2.9 : 1.65, n = Math.hypot(f, s) || 1, wx = ((-Math.sin(P.yaw) * f + Math.cos(P.yaw) * s) / n) * sp, wz = ((-Math.cos(P.yaw) * f - Math.sin(P.yaw) * s) / n) * sp, k = 1 - Math.exp(-dt * 9); vel[0] += ((f || s ? wx : 0) - vel[0]) * k; vel[1] += ((f || s ? wz : 0) - vel[1]) * k;
    if (!route && Math.hypot(...vel) > 0.015) { let x = P.x + vel[0] * dt, z = P.z + vel[1] * dt; if (!L.ok(x, z)) { if (L.ok(x, P.z)) { z = P.z; vel[1] *= 0.5; } else if (L.ok(P.x, z)) { x = P.x; vel[0] *= 0.5; } else { x = P.x; z = P.z; vel = [0, 0]; for (const e of [0.6, -0.6, 1.1, -1.1]) { const c = Math.cos(e), q = Math.sin(e), X = P.x + (wx * c - wz * q) * dt, Z = P.z + (wx * q + wz * c) * dt; if ((f || s) && L.ok(X, Z)) { x = X; z = Z; break; } } } } if (x !== P.x || z !== P.z) mv = true; P.x = x; P.z = z; } else if (!f && !s) vel = [0, 0];
    const r = L.roomAt(P.x, P.z, 0.06); out = r < 0 ? L.outside(P.x, P.z) : null; if (r >= 0) roomNow = r;
    if (queue.length && !busyW && (quiet += dt) > 0.12 && !route && !keys.size && !drag) { capture(queue.shift()); quiet = 0.06; mv = true; }
    const E = ctx.env(), m0 = mean ? mean[roomNow] : 0.6, target = out ? ctx.baseExp() : eyeExp(m0); const d = target - expo; if (hold || !Number.isFinite(expo)) { expo = target; hold = 0; mv = true; } else if (Math.abs(d) > 0.004) { expo += d * (1 - Math.exp(-dt * 3.2)); ctx.represent(); }
    if (mv || !info || info.x !== P.x || info.z !== P.z || info.yaw !== P.yaw) { info = { x: P.x, z: P.z, yaw: P.yaw, room: out ? -1 : roomNow, out, moving: !!route || keys.size > 0 }; ctx.onInfo && ctx.onInfo(info); }
    return mv;
  }
  let spinV = 0;
  const exposure = () => { if (!fly) return expo; const t = fly.dir > 0 ? fly.t : 1 - fly.t; return mix(ctx.baseExp(), expoIn(), sstep(0.45, 1, t)); }, expoIn = () => eyeExp(mean ? mean[salon] : 0.6);

  /* ---------- wskazywanie: promień przez układ mieszkania ---------- */
  function pick(px, py) {
    const { W, Hh } = ctx.size(); v1.set((px / W) * 2 - 1, 1 - (py / Hh) * 2, 0.5).unproject(camera).sub(camera.position).normalize(); const ox = camera.position.x, oy = camera.position.y - FY, oz = camera.position.z; let last = null;
    for (let s = 0.1; s < 16; s += 0.035) {
      const x = ox + v1.x * s, y = oy + v1.y * s, z = oz + v1.z * s; if (y <= 0.012) return { x, z, floor: true }; if (y > CEIL) return last && null;
      for (const q of L.solids) { const u = q.ax === 'x' ? x : z, t = q.ax === 'x' ? z : x; if (u < q.lo || u > q.hi || t < q.s || t > q.e) continue; const h = q.holes.find(e => t > e.a && t < e.b && y > e.y0 && y < e.y1); if (h && h.kind !== 'entry') { if (h.kind === 'win') { const v = L.windows.find(e => e.q === q); if (!v || v.open < 0) return { x: x - v1.x * 0.4, z: z - v1.z * 0.4 }; } continue; } return { x: x - v1.x * 0.35, z: z - v1.z * 0.35 }; }
      for (const o of L.furn) for (const b of o.boxes) if (x > b[0] && x < b[3] && y > b[1] && y < b[4] && z > b[2] && z < b[5]) return { x: x - v1.x * 0.2, z: z - v1.z * 0.2 };
      last = [x, z];
    } return null;
  }
  const spot = (px, py) => { if (fly) return null; const h = pick(px, py); if (!h) return null; const q = L.nearest(h.x, h.z, L.inA(h.x, h.z) ? 1.5 : 3); if (!q || Math.hypot(q[0] - P.x, q[1] - P.z) < 0.25) return null; return q; };
  // krążek na podłodze: wielokąt w pikselach
  const ring = q => { const { W, Hh } = ctx.size(), pts = []; for (let i = 0; i < 28; i++) { const t = (i / 28) * TAU; v1.set(q[0] + Math.cos(t) * 0.2, FY + 0.02, q[1] + Math.sin(t) * 0.2).project(camera); if (v1.z > 1) return null; pts.push([(v1.x * 0.5 + 0.5) * W, (-v1.y * 0.5 + 0.5) * Hh]); } return pts; };

  /* ---------- cienie kontaktowe z głębi obrazu ---------- */
  const NS = lite ? 9 : 14, mAO = ctx.pass({ d: { value: null }, ip: { value: new THREE.Matrix4() }, px: { value: new THREE.Vector2() }, fr: { value: 0 }, K: { value: 1 }, as: { value: 1 } }, `uniform sampler2D d; uniform mat4 ip; uniform vec2 px; uniform float fr,K,as; vec3 vp(vec2 u){ vec4 q=ip*vec4(vec3(u,texture2D(d,u).r)*2.-1.,1.); return q.xyz/q.w; }
    void main(){ float z=texture2D(d,v).r; if(z>.99999){ gl_FragColor=vec4(1.); return; } vec3 P=vp(v), a=vp(v+vec2(px.x,0.))-P, b=P-vp(v-vec2(px.x,0.)), c=vp(v+vec2(0.,px.y))-P, e=P-vp(v-vec2(0.,px.y)); vec3 N=normalize(cross(abs(a.z)<abs(b.z)?a:b,abs(c.z)<abs(e.z)?c:e)); float r=fract(52.9829189*fract(dot(gl_FragCoord.xy+fr*5.588238,vec2(.06711056,.00583715)))), RR=.42, R=min(RR*K/max(-P.z,.05),.3), o=0.;
      for(int i=0;i<${NS};i++){ float t=(float(i)+r)/${NS}., g=t*18.85+r*6.283+fr; vec2 u=v+vec2(cos(g)/as,sin(g))*R*t; if(u.x<0.||u.y<0.||u.x>1.||u.y>1.) continue; vec3 D=vp(u)-P; float l=dot(D,D); o+=max(0.,dot(D,N)/sqrt(l+1e-6)-.09)*smoothstep(RR*RR,0.,l); }
      float A=clamp(1.-o/${NS}.*2.5,0.,1.); gl_FragColor=vec4(mix(A,1.,smoothstep(7.,14.,-P.z))); }`), mAOb = ctx.pass({ a: { value: null }, d: { value: null }, px: { value: new THREE.Vector2() } }, 'uniform sampler2D a,d; uniform vec2 px; float L(float z){ return 1./max(1.-z,1e-5); } void main(){ float z=L(texture2D(d,v).r), s=0., w=0.; for(int i=0;i<4;i++)for(int j=0;j<4;j++){ vec2 u=v+(vec2(i,j)-1.5)*px; float k=max(.02,1.-abs(L(texture2D(d,u).r)-z)/z*24.); s+=texture2D(a,u).r*k; w+=k; } gl_FragColor=vec4(s/w); }');
  const aoT = [0, 1].map(() => new THREE.WebGLRenderTarget(2, 2, { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }));
  function ao(rt, fr, blur) { const s = blur && lite ? 2 : 1, w = Math.max(2, Math.round(rt.width / s)), h = Math.max(2, Math.round(rt.height / s)); if (aoT[0].width !== w || aoT[0].height !== h) aoT.forEach(t => t.setSize(w, h)); mAO.uniforms.d.value = mAOb.uniforms.d.value = rt.depthTexture; mAO.uniforms.ip.value.copy(camera.projectionMatrixInverse); mAO.uniforms.px.value.set(1 / rt.width, 1 / rt.height); mAO.uniforms.fr.value = fr % 97; mAO.uniforms.K.value = camera.projectionMatrix.elements[5] / 2; mAO.uniforms.as.value = camera.aspect; ctx.quad(mAO, aoT[0]); if (!blur) return aoT[0].texture; mAOb.uniforms.a.value = aoT[0].texture; mAOb.uniforms.px.value.set(1 / w, 1 / h); ctx.quad(mAOb, aoT[1]); return aoT[1].texture; }

  const W = {
    id, L, I, P, stats, start, update, place, ao, exposure, renderMirrors, ring, spot, go, keys, world, get busy() { return !!fly; }, get inside() { return inside; }, get out() { return out; }, get flying() { return !!fly; },
    grey: () => { if (!fly) return 0; const t = fly.dir > 0 ? fly.t : 1 - fly.t; return t > 0.5 ? 0 : 1; },
    relight: ask, moreEnv: () => queue.length > 0 && !busyW, sunCenter: [(Math.min(...a.rects.map(r => r[0])) + Math.max(...a.rects.map(r => r[2]))) / 2, FY + 1, (Math.min(...a.rects.map(r => r[1])) + Math.max(...a.rects.map(r => r[3]))) / 2],
    async warm() { world.sync(ctx.env()); I.group.visible = shell.visible = true; cut.visible = false; ctx.around(a.fl, true); world.set(1); ctx.lights(); renderer.shadowMap.needsUpdate = true; for (const i of order()) { capture(i); await ctx.gpuDone(); } I.group.visible = shell.visible = cut.visible = false; world.set(0); },
    enter(o, quick) { Object.assign(P, { x: start.x, z: start.z, yaw: start.yaw, pitch: -0.06 }); O.pos.copy(o.pos); O.q.copy(o.q); O.fov = o.fov; O.off = o.off; route = look = null; vel = [0, 0]; inside = false; hold = 1; info = null; fly = { t: quick ? 0.999 : 0, dir: 1, T: 2.6 }; visible(fly.t); },
    exit(o, quick, done) { O.pos.copy(o.pos); O.q.copy(o.q); O.fov = o.fov; O.off = o.off; route = look = null; keys.clear(); ended = done; fly = { t: quick ? 0.999 : 0, dir: -1, T: 1.7 }; },
    toRoom(i) { const v = L.viewOf(i); if (v) go(v.x, v.z, { yaw: v.yaw }); }, toOut() { const l = L.windows.filter(q => q.open >= 0 && q.ax === 'z'), v = l.find(q => q.room === salon) || l[0]; if (!v) return; const r = v.exit.rects[0], [t0, t1] = L.pane(v, v.open), p = L.nearest(clamp((t0 + t1) / 2, r[0] + 0.4, r[2] - 0.4), mix(r[1], r[3], v.w.out > 0 ? 0.3 : 0.7), 3); if (p) go(p[0], p[1], { pitch: -0.13, yaw: (v.w.out > 0 ? PI : 0) + (L.fl === 4 ? 0.35 : 0) }); },
    down(e) { if (fly) return; drag = { id: e.pointerId, x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, d: 0, vx: 0, vy: 0, t: performance.now(), sp: 0 }; spinV = 0; }, moveTo(e) { if (!drag || e.pointerId !== drag.id) return false; drag.d = Math.max(drag.d, Math.hypot(e.clientX - drag.x, e.clientY - drag.y)); if (drag.d > 6) { const { Hh } = ctx.size(), k = (camera.fov * PI) / 180 / Hh * 1.15, dx = (e.clientX - drag.lx) * k, now = performance.now(); drag.vx += dx; drag.vy += (e.clientY - drag.ly) * k; drag.sp = dx / Math.max(0.008, (now - drag.t) / 1000); drag.t = now; look = null; ctx.wake(); } drag.lx = e.clientX; drag.ly = e.clientY; return drag.d > 6; }, up(e) { if (!drag || e.pointerId !== drag.id) return null; const d = drag; drag = null; if (d.d > 6) { spinV = performance.now() - d.t < 60 ? clamp(d.sp, -2.5, 2.5) : 0; ctx.wake(); return null; } return 'click'; }, cancel() { drag = null; },
    hide() { I.group.visible = shell.visible = cut.visible = false; },
    dispose() { wk.terminate(); scene.remove(I.group, shell, cut); I.dispose(); ctx.disposeShell(shell); ctx.disposeShell(cut); envRT.forEach(t => t.dispose()); env0.dispose(); pm.dispose(); mir.forEach(o => o.rt.dispose()); aoT.forEach(t => t.dispose()); },
  };
  step('Zapalam światło'); ctx.freeze(); renderer.setRenderTarget(ctx.target()); I.group.visible = shell.visible = true; world.set(1); try { await Promise.race([renderer.compileAsync(scene, camera), new Promise(r => setTimeout(r, 30000))]); } catch (e) { /* skompiluje się przy rysowaniu */ } I.group.visible = shell.visible = false; world.set(0); await W.warm(); return W;
}
