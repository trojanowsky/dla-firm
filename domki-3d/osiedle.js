// Scena: makieta osiedla domów. Three.js bez bundlera, bryły i tekstury makiety liczone w kodzie.
// Światło: gdy obraz stoi, zbieramy kilkadziesiąt próbek słońca i nieba (miękkie cienie + ambient occlusion),
// potem poświata (bloom) i ACES. Gdy nic się nie zmienia, karta graficzna odpoczywa.
import * as THREE from '../assets/vendor/three.module.min.js';
import { H, SLAB, BASE, WALL, EAVE, PLATE, HOUSES, BLD, byId, sunAt, roofOf, dropVolumes } from './dane.js?v=2';
import { PI, TAU, Q, clamp, mix, sstep, rng, TEX, BOX, V1, V2, V3, Batch } from './bryly.js?v=2';
import { createHouses } from './dom.js?v=2';
import { createSite, POND, POOL } from './ogrod.js?v=2';

const breath = () => new Promise(r => setTimeout(r, 0)), SR = 52;   // SR = połowa boku mapy cieni

export async function createDemo({ canvas, mobile = false, low = false, onHover, onPick, onLabels, onEnv, onFirst, onLost }) {
  const q = new URLSearchParams(location.search).get('quality');
  const lite = low || q === 'low' || (q !== 'high' && mobile), safari = /^((?!chrome|android|crios|fxios).)*safari/i.test(navigator.userAgent);
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false, powerPreference: 'high-performance' });
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); active = false; cancelAnimationFrame(raf); awake = false; onLost && onLost(); }, { once: true });
  renderer.setClearColor(0, 0); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false;
  let dpr = Math.min(devicePixelRatio || 1, lite ? 1.5 : 1.75), SAMPLES = lite ? 28 : 72;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(24, 1, 5, 420);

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
    plaster: vary(std('plaster', 1.1, {}, 0.16), 0.1, 0.35), brick: vary(std('brickRed', 1.05, {}, 0.8), 0.22, 0.5), slats: std('slats', 1.2, {}, 0.9), seam: std('seam', 1.6, { metalness: 0.55 }, 0.8),
    tileRoof: std('tileRoof', 1.75, {}, 1.1), stone: vary(std('stone', 1.5, {}, 0.9), 0.25, 0.4), concrete: vary(std('concrete', 3, {}, 0.6), 0.2, 0.3), pavers: vary(std('pavers', 2, {}, 0.8), 0.25, 0.25), asphalt: vary(std('asphalt', 1.6, {}, 0.5), 0.35, 0.18), grass: vary(std('grass', 2.2, {}, 1), 0.75, 0.16), gravel: std('gravel', 1.6, {}, 1), oak: std('oak', 3.2, {}, 0.6),
    soft: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 }), gloss: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.25 }), frame: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.5 }),
    cap: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }),
    lampHead: new THREE.MeshStandardMaterial({ color: 0xfff4e0, emissive: 0xffc982, emissiveIntensity: 0 }), carLight: new THREE.MeshStandardMaterial({ color: 0xb9c1c6, roughness: 0.16, metalness: 0.4 }),
  };
  const PLANKS = made.planks, TILES = made.tile, PL = X.plaster;
  // wnętrza: wieczorem świecą ciepłem własnego koloru (osobno mieszkania zapalone i ciemne)
  const inner = [];
  const interior = lit => { const mk = (t, tile, o) => { const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, ...t, ...o, emissive: 0xffb469, emissiveIntensity: 0 }); m.userData.tile = tile; m.userData.lit = lit; m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= diffuseColor.rgb;'); }; m.customProgramCacheKey = () => 'inner'; inner.push(m); return m; };
    return { paint: mk({ normalMap: PL.normalMap }, 2.4, { normalScale: new THREE.Vector2(0.15, 0.15) }), wood: mk(PLANKS, 2, { normalScale: new THREE.Vector2(0.5, 0.5) }), tile: mk(TILES, 2.4, { normalScale: new THREE.Vector2(0.5, 0.5) }), soft: mk({}, 1, { roughness: 0.75 }), furn: mk({ roughnessMap: X.oak.roughnessMap, map: X.oak.map }, 1.1, {}), lamp: mk({}, 1, { roughness: 0.6 }) }; };
  const IN = [interior(0), interior(1)];   // domy ciemne i zapalone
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
  const mkSun = size => { const l = new THREE.DirectionalLight(0xffffff, 0); l.castShadow = true; l.shadow.mapSize.set(size, size); Object.assign(l.shadow.camera, { left: -SR, right: SR, top: SR, bottom: -SR, near: 10, far: 280 }); l.shadow.bias = -0.0006; l.shadow.normalBias = 0.05; l.shadow.radius = 1.5; l.target.position.set(0, 2, 0); scene.add(l, l.target); return l; };
  const sun = mkSun(lite ? 1536 : 3072), sky = mkSun(lite ? 1024 : 2048), hemi = new THREE.HemisphereLight(0xffffff, 0x000000, 1); scene.add(hemi);
  const LAMPS = [[0, 2.7, 22], [0, 2.7, 8.5], [27.4, 3.5, 11.2], [4.8, 3.5, 3.8], [-22.6, 3.5, 3.8], [22.2, 3.5, 20.6], [-7.4, 3.5, -3.8], [31.6, 3.5, -3.8]].slice(0, lite ? 5 : 8);   // dwie pierwsze idą za wybranym domem
  const lamps = LAMPS.map(p => { const l = new THREE.PointLight(0xffcf98, 0, 24, 1.5); l.position.set(...p); scene.add(l); return l; });


  /* ---------- domy: każdy w jednej grupie, wybrany rozkłada się na parter, piętro i dach ---------- */
  const place0 = createSite({ X, glass, lite, U, NOISE: NOISE_GLSL, scene }), { site, flora, base, pool, lampPos, folkFar, pondPt, flat, up, cloud, leafMesh, leafMat, GREEN, SHRUB } = place0, HB = createHouses({ X, IN, glass, lite });
  const group = fn => { const g = new THREE.Group(), b = new Batch(), l = [], q = [], r = rng(60); fn(b, o => l.push(o)); b.build(g); l.forEach(o => cloud(q, o[0], o[1], o[2], o[3], o[4], o[5], Math.round(o[6] * (lite ? 0.55 : 1)), o[7], SHRUB[o[8]], r, 0.6)); leafMesh(q, g); g.traverse(o => { if (o.isMesh) greyable(o.material); }); return g; };
  const drop = g => { if (!g) return; scene.remove(g); g.traverse(o => { if (o.isMesh) o.geometry.dispose(); }); };
  const units = new Map(HOUSES.map(h => [h.id, { h, g: null, p: {} }]));
  const whole = h => group((b, leaf) => { HB.level(b, h, 0, { leaf }); HB.level(b, h, 1, { leaf }); HB.roof(b, h); });
  const PART = { f0: h => group((b, leaf) => HB.level(b, h, 0, { leaf })), f1: h => group((b, leaf) => HB.level(b, h, 1, { leaf })), roof: h => group(b => HB.roof(b, h)), c0: h => group((b, leaf) => HB.level(b, h, 0, { top: 1.35, leaf })), c1: h => group((b, leaf) => HB.level(b, h, 1, { top: 1.35, leaf })) };
  const part = (u, k) => { if (!u.p[k]) { u.p[k] = PART[k](u.h); u.p[k].visible = false; scene.add(u.p[k]); } return u.p[k]; };

  /* ---------- wybrany dom w kolorze, reszta jak szara makieta ---------- */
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
  function renderReflection() { const p = camera.position; rCam.position.set(p.x, 2 * POND.y - p.y, p.z); rCam.up.set(0, 1, 0); rCam.lookAt(POND.x, POND.y, POND.z); rCam.fov = Math.min(44, 2 * Math.atan(8.6 / rCam.position.distanceTo(V1.set(POND.x, POND.y, POND.z))) * 57.3); rCam.updateProjectionMatrix(); rCam.updateMatrixWorld(); rVP.multiplyMatrices(rCam.projectionMatrix, rCam.matrixWorldInverse); const o = [water, pool, base, shade, mist, marksG].map(m => { const v = m.visible; m.visible = false; return [m, v]; }); renderer.setRenderTarget(refl); renderer.clear(); renderer.render(scene, rCam); o.forEach(([m, v]) => { m.visible = v; }); }
  /* ---------- cień pod makietą, mgła i stożki latarni ---------- */
  const shade = new THREE.Mesh(new THREE.PlaneGeometry(210, 180).rotateX(-PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { o: { value: new THREE.Vector2() }, a: { value: 0.3 }, n: U.night }, vertexShader: 'varying vec2 p; void main(){ p=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec2 p; uniform vec2 o; uniform float a,n; float bx(vec2 q,vec2 h,float s){ vec2 e=smoothstep(h+s,h-s*.4,abs(q)); return e.x*e.y; } void main(){ vec2 c=vec2(0.,0.),h=vec2(41.5,31.5); float d=bx(p-c-o,h,5.5)*.75+bx(p-c-o*.3,h,1.8)*.55; gl_FragColor=vec4(vec3(.10,.085,.07)*(1.-n),clamp(d*a,0.,1.)); }` })); shade.position.set(0, -1.72, 0); shade.renderOrder = -1; scene.add(shade);
  const mist = new THREE.Group(); scene.add(mist);
  const mistMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { n: U.night, time: U.time, k: { value: 0 } }, vertexShader: 'varying vec3 w; void main(){ vec4 p=modelMatrix*vec4(position,1.); w=p.xyz; gl_Position=projectionMatrix*viewMatrix*p; }',
    fragmentShader: NOISE_GLSL + `varying vec3 w; uniform float n,time; void main(){ float f=fb(w.xz*.13+vec2(w.y*.6,time*.02)); float e=smoothstep(41.,34.,abs(w.x))*smoothstep(31.,25.,abs(w.z))*smoothstep(9.,17.,abs(w.z)); float a=smoothstep(.38,.78,f)*e*n*.13*(1.15-w.y*.5); gl_FragColor=vec4(vec3(.16,.19,.25),a); }` });
  for (let i = 0; i < 5; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(82, 62).rotateX(-PI / 2), mistMat); m.position.set(0, 0.35 + i * 0.32, 0); m.renderOrder = 4; mist.add(m); }
  const coneMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { n: U.night, selG: U.selG }, vertexShader: 'varying float h; varying vec3 vN,vV; void main(){ h=uv.y; vec4 mv=modelViewMatrix*vec4(position,1.); vN=normalMatrix*normal; vV=-mv.xyz; gl_Position=projectionMatrix*mv; }', fragmentShader: 'varying float h; varying vec3 vN,vV; uniform float n,selG; void main(){ float r=abs(dot(normalize(vN),normalize(vV))); gl_FragColor=vec4(mix(vec3(1.,.72,.42),vec3(.3),selG)*n*pow(h,2.2)*pow(r,1.6)*.16,0.); }' });

  /* ---------- zaznaczenia domów: poświata na ścianach i ramka działki ---------- */
  const marksG = new THREE.Group(), marks = new Map(); scene.add(marksG); const MC = { w: 0x3fae5a, r: 0xe09a2b, s: 0x8d8a84, sel: 0xb9502b };
  for (const a of HOUSES) {
    const pos = [], nor = [], ix = [], quad = (p, n) => { const k = pos.length / 3; p.forEach(v => { pos.push(...v); nor.push(...n); }); ix.push(k, k + 1, k + 2, k, k + 2, k + 3); }, e = 0.07, P = x => a.party.some(p => Math.abs(p - x) < 0.02);
    a.outer[0].forEach((q, i) => { const y0 = 0.1, y1 = i ? BASE + H - 0.05 : EAVE - 0.03, [x0, z0, x1, z1] = [q[0] - (P(q[0]) ? 0 : e), q[1] - e, q[2] + (P(q[2]) ? 0 : e), q[3] + e]; quad([[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]], [0, 0, -1]); quad([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1]); if (!P(q[0])) quad([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [-1, 0, 0]); if (!P(q[2])) quad([[x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0]], [1, 0, 0]); });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(ix);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { c: { value: new THREE.Color(MC[a.st]) }, o: { value: 0 }, y: { value: 0.1 }, b: { value: 1 } }, vertexShader: 'varying vec3 vN,vV,w; void main(){ vec4 p=modelMatrix*vec4(position,1.); w=p.xyz; vec4 mv=viewMatrix*p; vN=normalMatrix*normal; vV=-mv.xyz; gl_Position=projectionMatrix*mv; }', fragmentShader: 'varying vec3 vN,vV,w; uniform vec3 c; uniform float o,y,b; void main(){ float f=pow(clamp(1.-abs(dot(normalize(vN),normalize(vV))),0.,1.),2.5); float e=smoothstep(.2,.0,min(w.y-y,6.2-w.y)); gl_FragColor=vec4(c*b*(1.+f*1.4+e*.7),o*(.5+f*.6+e*.7)); }' })); m.renderOrder = 6; marksG.add(m);
    const [x0, z0, x1, z1] = a.plot, i1 = 0.12, i2 = 0.5, fg = new Batch(), pl = (a0, b0, a1, b1) => fg.geo(MAT0, new THREE.PlaneGeometry(a1 - a0, b1 - b0).rotateX(-PI / 2), 0xffffff, new THREE.Matrix4().makeTranslation((a0 + a1) / 2, 0.16, (b0 + b1) / 2)); pl(x0 + i1, z0 + i1, x1 - i1, z0 + i2); pl(x0 + i1, z1 - i2, x1 - i1, z1 - i1); pl(x0 + i1, z0 + i2, x0 + i2, z1 - i2); pl(x1 - i2, z0 + i2, x1 - i1, z1 - i2);
    const f = fg.build(new THREE.Group(), { cast: false }).children[0]; f.material = new THREE.MeshBasicMaterial({ color: MC[a.st], transparent: true, opacity: 0, depthWrite: false }); f.receiveShadow = false; f.renderOrder = 5; marksG.add(f);
    // niewidoczne bryły do wskazywania
    const pk = new THREE.Group(); a.outer[0].forEach((q, i) => { const t = i ? BASE + H : EAVE + 1.8, k = new THREE.Mesh(BOX, MAT0); k.scale.set(q[2] - q[0], t, q[3] - q[1]); k.position.set((q[0] + q[2]) / 2, t / 2, (q[1] + q[3]) / 2); pk.add(k); }); const ground = new THREE.Mesh(BOX, MAT0); ground.scale.set(x1 - x0, 0.2, z1 - z0); ground.position.set((x0 + x1) / 2, 0, (z0 + z1) / 2); pk.add(ground); pk.traverse(o => { o.userData.id = a.id; }); pk.updateMatrixWorld(true);
    const q = a.outer[1][0]; marks.set(a.id, { a, m, f, pk, o: 0, to: 0, cx: (q[0] + q[2]) / 2, cz: (q[1] + q[3]) / 2 });
  }


  function setRegion(a) { U.selR.value.forEach((v, i) => (i ? v.set(1e3, 1e3, 1e3, 1e3) : v.set(...a.plot))); U.selY.value.set(-0.4, 60); }

  /* ---------- składanie ---------- */
  for (const u of units.values()) { u.g = whole(u.h); scene.add(u.g); await breath(); }
  place0.build(); await breath(); place0.buildFlora(); await breath(); for (const p of lampPos) { const c = new THREE.Mesh(new THREE.ConeGeometry(1.9, 3.6, 28, 1, true), coneMat); c.position.set(p[0], 1.8, p[2]); c.renderOrder = 5; mist.add(c); }
  [...Object.values(X), ...inner, glass, leafMat].forEach(greyable); scene.traverse(o => { if (o.isMesh) greyable(o.material); });


  /* ---------- pora dnia ---------- */
  let hour = 16.6, S = null; const sunCol = new THREE.Color(), skyCol = new THREE.Color(), horCol = new THREE.Color(), PAPER = new THREE.Color(0xf5f3ee), NIGHT = new THREE.Color(0x12151d);
  let hourT = -1e9;
  function setHour(h) {
    hour = h; hourT = performance.now(); S = sunAt(h); const e = S.el * 57.3, day = sstep(-1, 14, e), night = sstep(4, -7, e), gold = sstep(26, 3, e) * sstep(-3, 2, e);
    U.sun.value.set(S.x, S.y, S.z).normalize(); U.night.value = night;
    sunCol.setRGB(1, mix(0.93, 0.56, gold), mix(0.82, 0.24, gold)); S.I = 4.6 * sstep(-1.5, 12, e) * mix(1, 0.92, gold); U.sunC.value.copy(sunCol).multiplyScalar(S.I);
    skyCol.setRGB(mix(0.10, 0.62, day), mix(0.17, 0.78, day), mix(0.40, 1.0, day)); horCol.setRGB(mix(0.20, 1.05, day) + gold * 0.35, mix(0.19, 0.98, day) + gold * 0.05, mix(0.34, 0.92, day) - gold * 0.2); S.sky = mix(0.95, 1.6, day);
    water.material.uniforms.sky.value.copy(skyCol).lerp(horCol, 0.4).multiplyScalar(mix(0.5, 0.95, day)); pool.material.uniforms.sky.value.copy(water.material.uniforms.sky.value);
    const ev = envs[night > 0.5 ? 1 : 0]; shiny.forEach(m => { m.envMap = ev; m.envMapIntensity = night > 0.5 ? mix(0.3, 1, night) : mix(1, 0.35, night * 2); });
    inner.forEach(m => { m.emissiveIntensity = night * [0.012, 1.15][m.userData.lit]; }); X.lampHead.emissiveIntensity = night * 9; lamps.forEach((l, i) => { l.intensity = night * (i < 2 ? (sel ? 13 : 0) : 24); });
    renderer.toneMappingExposure = mix(0.94, 1.3, night); shade.material.uniforms.a.value = mix(0.34, 0.6, night); const k = S.y > 0.12 ? Math.min(9, 1.6 / Math.max(S.y, 0.12)) : 4; shade.material.uniforms.o.value.set(-S.x * k * day, -S.z * k * day); mist.visible = night > 0.01;
    const bg = PAPER.clone().lerp(NIGHT, sstep(0.05, 0.85, night)); onEnv && onEnv({ night, bg: '#' + bg.getHexString(), hour }); if (walk) { walk.world.sync(walkCtx.env()); walk.relight(); moving = true; } wake(); shadowsDirty = true;
  }
  /* ---------- kamera ---------- */
  const VIEW = { az: 0.26, pol: 1.02, r: 147, tx: -2.2, ty: 2.6, tz: 1.5 }, cam = { ...VIEW }, to = { ...VIEW }; let W = 1, Hh = 1, offX = 0, offY = 0, fit = 1, spin = true, spinT = 0;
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

  let reflN = 0, bloomK = 1, shadowsDirty = true, k = 0, moving = true, awake = false, active = true, raf = 0, last = 0, slow = 0, first = true, ai = 0, lift = 0, liftTo = 0, lvl = 2, sel = null, hov = null, filter = null, fall = 0;
  const gl = renderer.getContext(); let busy = false;
  const gpuDone = () => new Promise(res => { const f = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0), t0 = performance.now(); gl.flush(); const ask = () => { if (!f || gl.getSyncParameter(f, gl.SYNC_STATUS) === gl.SIGNALED || performance.now() - t0 > 60000) { if (f) gl.deleteSync(f); res(); } else setTimeout(ask, 10); }; setTimeout(ask, 0); });
  const wake = () => { k = 0; if (!awake && active) { awake = true; last = performance.now(); raf = requestAnimationFrame(tick); } };
  const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
  const SC = [0, 2, 0], setSunLight = (l, x, y, z) => { l.position.set(x * 120 + SC[0], y * 120 + SC[1], z * 120 + SC[2]); };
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
    while (fences.length && (gl.getSyncParameter(fences[0][0], gl.SYNC_STATUS) === gl.SIGNALED || now - fences[0][1] > 1500)) gl.deleteSync(fences.shift()[0]);
    if (fences.length > (lite ? 0 : 1)) { awake = true; raf = requestAnimationFrame(tick); return; }   // najwyżej dwie klatki w kolejce karty (telefon: jedna)
    if (walk) return walkFrame(now); applySize(); const ms = Math.max(0, now - last), dt = Math.min(0.05, ms / 1000); last = now; let mv = false;
    if (spin) { spinT += Math.min(0.4, ms / 1000); to.az += dt * 0.06 * sstep(8, 4, spinT); if (spinT > 8) spin = false; }
    const e = 1 - Math.exp(-dt * 4.2); for (const p in cam) { const d = to[p] - cam[p]; if (Math.abs(d) > (p === 'r' || p[0] === 't' ? 0.01 : 0.0004)) { cam[p] += d * e; mv = true; } else cam[p] = to[p]; }
    if (jobs.length) { jobs.shift()(); mv = shadowsDirty = true; } if (fall > 0) { fall = Math.max(0, fall - dt * 1.9); mv = shadowsDirty = true; }
    if (Math.abs(liftTo - lift) > 0.002) { lift += (liftTo - lift) * (1 - Math.exp(-dt * 3.4)); mv = shadowsDirty = true; } else if (lift !== liftTo) { lift = liftTo; mv = shadowsDirty = true; } applyLift();
    for (const o of marks.values()) if (Math.abs(o.to - o.o) > 0.004) { o.o += (o.to - o.o) * (1 - Math.exp(-dt * 9)); mv = true; paint(o); } else if (o.o !== o.to) { o.o = o.to; paint(o); mv = true; }
    { const g = sel ? 1 : 0, c = U.selG.value; if (Math.abs(g - c) > 0.004) { U.selG.value = c + (g - c) * (1 - Math.exp(-dt * 6)); mv = true; } else if (g !== c) { U.selG.value = g; mv = true; } }
    if (playing) { let h = hour + dt * 1.55; if (h > 22.4) { h = 22.4; playing = false; onPlay && onPlay(false); } setHour(h); onTime && onTime(h); mv = true; }
    if (mv || moving) { k = 0; U.time.value += dt; place(); lightMoving(); if (shadowsDirty) { renderer.shadowMap.needsUpdate = true; shadowsDirty = false; } if (!(reflN++ % 4)) renderReflection(); renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, camera); mCopy.uniforms.a.value = rt.texture; quad(mCopy, hold); present(0); pace(); moving = false; wake(); awake = true; if (ms > 45 && !first) { if (++slow > 24 && dpr > 1) { dpr = Math.max(1, dpr - 0.25); slow = 0; resize(); } } else slow = 0; /* rozdzielczość spada tylko przy długiej, ciągłej zadyszce */ k = mv ? 0 : 1; if (first) { first = false; busy = true; gpuDone().then(() => { busy = false; last = performance.now(); awake = false; onFirst && onFirst(); wake(); }); } labels(); return; }
    if (k < 1) k = 1;   // pierwsza próbka ma wagę 1/1; przy k = 0 wychodziło dzielenie przez zero i pusta klatka
    if (k <= SAMPLES) { const per = ms < 20 && !lite ? 2 : 1; for (let n = 0; n < per && k <= SAMPLES; n++, k++) { place(halton(k, 2) - 0.5, halton(k, 3) - 0.5); lightSample(k); renderer.shadowMap.needsUpdate = true; renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, camera); mAvg.uniforms.a.value = acc[ai].texture; mAvg.uniforms.b.value = rt.texture; mAvg.uniforms.k.value = 1 / k; quad(mAvg, acc[1 - ai]); ai = 1 - ai; } present(sstep(6, 26, k)); pace(); if (k <= SAMPLES) { awake = true; raf = requestAnimationFrame(tick); } else { shadowsDirty = true; place(); } }
  }
  /* ---------- spacer po domu ---------- */
  let walk = null, walkCache = null, walkWorld = null, rep = false, onInfo = null; const EX = () => mix(0.94, 1.3, U.night.value), mCopyA = pass({ a: { value: null }, o: { value: null } }, 'uniform sampler2D a,o; void main(){ vec4 c=texture2D(a,v); if(!(c.r>=0.&&c.g>=0.&&c.b>=0.&&c.r<1e4&&c.g<1e4&&c.b<1e4)) c=vec4(0.,0.,0.,1.); float k=texture2D(o,v).r; gl_FragColor=vec4(c.rgb*pow(vec3(k),vec3(.92,1.,1.08)),c.a); }'), mAvgA = pass({ a: { value: null }, b: { value: null }, o: { value: null }, k: { value: 1 } }, 'uniform sampler2D a,b,o; uniform float k; bool ok(vec4 c){ return c.r>=0.&&c.g>=0.&&c.b>=0.&&c.r<1e4&&c.g<1e4&&c.b<1e4&&c.a>=0.&&c.a<=2.; } void main(){ vec4 n=texture2D(b,v),p=texture2D(a,v); n.rgb*=pow(vec3(texture2D(o,v).r),vec3(.92,1.,1.08)); if(!ok(n)) n=ok(p)?p:vec4(0.); if(k>.999||!ok(p)) p=n; n.rgb=min(n.rgb,vec3(24.)); gl_FragColor=mix(p,n,clamp(k,0.,1.)); }');
  const rtWs = [null, null], walkTarget = fast => { const i = fast ? 1 : 0; if (!rtWs[i]) { rtWs[i] = mkRT(THREE.HalfFloatType, { samples: safari || lite || i ? 2 : 4, depthBuffer: true }); rtWs[i].depthTexture = new THREE.DepthTexture(2, 2, THREE.UnsignedIntType); } const t = rtWs[i], q = i && dpr > 1.2 ? 0.8 : 1, w = Math.round(W * dpr * q), h = Math.round(Hh * dpr * q); if (t.width !== w || t.height !== h) t.setSize(w, h); return t; };   // w ruchu 80% rozdzielczości, po zatrzymaniu pełna
  function lightWalk(i) { lightMoving(); if (i >= 0) { const u = halton(i + 1, 2), v = halton(i + 1, 3), j = Math.sqrt(u) * 0.009, a = v * TAU; V1.set(S.x, Math.max(S.y, 0.02), S.z).normalize(); V2.set(-V1.z, 0, V1.x).normalize(); V3.crossVectors(V1, V2); V1.addScaledVector(V2, Math.cos(a) * j).addScaledVector(V3, Math.sin(a) * j); setSunLight(sun, V1.x, V1.y, V1.z); } }
  const fences = [], pace = () => { fences.push([gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0), performance.now()]); gl.flush(); };
  const walkPresent = f => { renderer.toneMappingExposure = walk.exposure(); bloomK = walk.flying ? 1 : clamp(walk.exposure() / EX(), 0.7, 2.4); present(f); bloomK = 1; };
  function walkFrame(now) {
    applySize();
    const ms = Math.max(0, now - last), dt = Math.min(0.05, ms / 1000); last = now; let mv = walk.update(dt); if (!walk) return wake();
    { const g = walk.grey(), c = U.selG.value; if (Math.abs(g - c) > 0.004) { U.selG.value = c + (g - c) * (1 - Math.exp(-dt * 5)); mv = true; } else U.selG.value = g; }
    if (playing) { let h = hour + dt * 1.1; if (h > 22.4) { h = 22.4; playing = false; onPlay && onPlay(false); } setHour(h); onTime && onTime(h); mv = true; }
    const t = walkTarget(mv || moving), draw = (fr, blur) => { walk.renderMirrors(fr); if (fr === 1 || (walk.out && !fr && !(reflN++ % 4))) renderReflection(); renderer.setRenderTarget(t); renderer.clear(); renderer.render(scene, camera); return walk.ao(t, fr, blur); };
    if (mv || moving) { k = 0; rep = false; U.time.value += dt; walk.place(); folkFar(camera.position); lightWalk(-1); if (shadowsDirty) { renderer.shadowMap.needsUpdate = true; shadowsDirty = false; } const o = draw(0, true); mCopyA.uniforms.a.value = t.texture; mCopyA.uniforms.o.value = o; quad(mCopyA, hold); walkPresent(0); pace(); moving = false; k = mv ? 0 : 1; if (ms > 45) { if (++slow > 24 && dpr > 1) { dpr = Math.max(1, dpr - 0.25); slow = 0; resize(); } } else slow = 0; /* rozdzielczość spada tylko przy długiej, ciągłej zadyszce */ awake = true; raf = requestAnimationFrame(tick); return; }
    const N = lite ? 24 : 56; if (k < 1) k = 1; if (k <= N) { { walk.place(halton(k, 2) - 0.5, halton(k, 3) - 0.5); if (k % 3 === 1 && S.I > 0.02) { lightWalk((k / 3) | 0); renderer.shadowMap.needsUpdate = true; } const o = draw(k, false); mAvgA.uniforms.a.value = acc[ai].texture; mAvgA.uniforms.b.value = t.texture; mAvgA.uniforms.o.value = o; mAvgA.uniforms.k.value = 1 / k; quad(mAvgA, acc[1 - ai]); ai = 1 - ai; k++; } walkPresent(sstep(3, 14, k)); pace(); if (k > N) { shadowsDirty = true; walk.place(); } awake = true; raf = requestAnimationFrame(tick); return; }
    if (rep || walk.moreEnv()) { if (rep) { rep = false; walkPresent(1); } awake = true; raf = requestAnimationFrame(tick); }
  }
  const shellOf = (h, kind) => group((b, leaf) => { if (kind === 'cut0') HB.level(b, h, 0, { top: 1.35, inner: false, leaf }); else { HB.level(b, h, 0, { inner: false, leaf }); HB.level(b, h, 1, { inner: false, top: kind === 'cut1' ? 1.35 : Infinity, leaf }); if (kind === 'full') HB.roof(b, h); } });
  function farHouse(b, r, x, z, ry, k) {   // sąsiednie domy za makietą
    const w = 9 + r() * 2.5, d = 8 + r() * 1.5, h = 5.6, wall = [0xf1ede4, 0xe4d9c4, 0xf2ece4, 0x5a5f62, 0xe9e2d2][k % 5], mat = k % 5 === 2 ? X.brick : k % 5 === 3 ? X.slats : X.plaster, roofC = [0x9c5a44, 0x4b4f52, 0x3f4346, 0x7d4c3c][k % 4], hr = k % 3 ? 3.6 : 4.6, hw = d / 2 + 0.45, L = Math.hypot(hw, hr);
    b.item(x, 0, z, ry, () => {
      b.box(mat, 0, 0, 0, w, h, d, wall); for (const s of [-1, 1]) for (let f = 0; f < 2; f++) for (let i = 0; i < 3; i++) { const big = !f && s > 0 && i === 1, ww = big ? 2.4 : 1.3, y = f * 2.8 + (big ? 0.2 : 0.95), hh = big ? 2.1 : 1.4, lit = r() > 0.6, px = ((i - 1) * w) / 3.2; b.box(X.frame, px, y - 0.05, s * d / 2, ww + 0.12, hh + 0.1, 0.1, 0x2e3032).box(lit ? IN[1].soft : X.gloss, px, y, s * (d / 2 + 0.04), ww, hh, 0.05, lit ? 0x9a9c98 : 0x33404a); }
      const g = new THREE.Shape(); g.moveTo(-d / 2, 0); g.lineTo(d / 2, 0); g.lineTo(0, hr * (d / 2 / hw)); g.closePath(); for (const s of [-1, 1]) b.geo(mat, new THREE.ExtrudeGeometry(g, { depth: 0.2, bevelEnabled: false }).rotateY(PI / 2), wall, b.at(s > 0 ? w / 2 - 0.2 : -w / 2, h, 0));
      for (const s of [-1, 1]) b.geo(k % 3 === 2 ? X.seam : X.tileRoof, BOX, roofC, b.at(0, h + hr / 2 - 0.2, (s * hw) / 2, 0, s * Math.atan2(hr, hw), 0, w + 0.9, 0.16, L)); b.box(X.brick, w * 0.2, h + hr * 0.5, 0.6, 0.6, hr * 0.5 + 0.9, 0.8, 0xe8ddd4); b.box(X.pavers, 0, 0, d / 2 + 1.6, 5, 0.2, 3, 0xd6d0c4);
    });
  }
  function farTrees() {   // okolica widoczna tylko podczas spaceru: łąka, droga, domy i drzewa
    const g = new THREE.Group(), r = rng(314), l = [], b = new Batch(), NT = lite ? 60 : 130, PX = PLATE.x, PZ = PLATE.z, H0 = [[-58, 13, 0], [-59, 30, 0.1], [-57, -14, PI], [-60, -31, PI], [58, 14, 0], [60, 31, -0.1], [58, -14, PI], [59, -32, PI], [-30, 48, PI / 2], [-12, 50, PI], [6, 48, PI], [24, 50, PI], [41, 48, PI], [-27, -49, 0], [-8, -48, 0], [12, -50, 0], [31, -48, 0], [-76, 14, 0], [77, 15, 0], [-77, -15, PI], [76, -16, PI]];
    { const s = new THREE.Shape(), h = new THREE.Path(), T = new THREE.Matrix4().makeTranslation(0, -0.03, 0); s.absarc(0, 0, 185, 0, TAU); h.moveTo(-PX + 5, -PZ + 5); h.lineTo(-PX + 5, PZ - 5); h.lineTo(PX - 5, PZ - 5); h.lineTo(PX - 5, -PZ + 5); h.closePath(); s.holes.push(h); b.geo(X.grass, up(flat(s, 40)), 0x8c9a62, T);   // ta sama trawa co w ogrodach, wchodzi 5 m pod makietę
      for (const e of [-1, 1]) { b.box(X.asphalt, e * (PX + 70), -0.02, 0, 140, 0.03, 5.2, 0x6f7173); for (const k of [-1, 1]) b.box(X.concrete, e * (PX + 70), -0.02, k * 2.68, 140, 0.1, 0.16, 0xcfcac0).box(X.pavers, e * (PX + 70), -0.02, k * 3.43, 140, 0.08, 1.34, 0xd3cdc1); } }
    H0.forEach(([x, z, ry], i) => farHouse(b, r, x, z, ry, i)); for (let i = 0; i < 26; i++) { const e = i % 2 ? 1 : -1, x = e * (PX + 8 + (i >> 1) * 6.5), z = (i % 4 < 2 ? 1 : -1) * 6.4; cloud(l, x, 0.5, z, 2.6, 0.5, 0.4, lite ? 50 : 110, 0.42, SHRUB[0], r, 0.6); }
    for (let i = 0; i < NT; i++) { const a = r() * TAU, R0 = 47 + Math.sqrt(r()) * 62, x = Math.sin(a) * R0 * 1.12, z = Math.cos(a) * R0 * 0.92, sc = 0.7 + r() * 0.75, t = r() > 0.76 ? 1 : 0, h = 8.6 * sc; if (Math.abs(z) < 6.5 || (Math.abs(x) < PX + 4 && Math.abs(z) < PZ + 4) || H0.some(q => Math.hypot(q[0] - x, q[1] - z) < 8.5)) continue; b.cyl(X.soft, x, 0, z, 0.26 * sc, 0.14 * sc, h * 0.6, 0x5d4c3c, 7); const n = R0 < 66 ? 150 : 70; cloud(l, x, h * 0.64, z, 2.7 * sc, h * 0.38, 2.7 * sc, lite ? n >> 1 : n, (R0 < 66 ? 1.4 : 2.1) * sc, GREEN[t], r, 0.35); } b.build(g, { cast: false }); const m = leafMesh(l, g); if (m) m.castShadow = false; g.traverse(o => { if (o.isMesh) o.castShadow = false; }); return g; }
  function around(h, inside) { for (const u of units.values()) { u.g.visible = u.h !== h; for (const g of Object.values(u.p)) g.visible = false; } marksG.visible = false; base.visible = shade.visible = !inside; if (tufts) tufts.visible = !inside; }
  const pose = () => { camera.fov = 24; camera.near = 5; camera.far = 420; camera.aspect = W / Hh; place(); return { pos: camera.position.clone(), q: camera.quaternion.clone(), fov: 24, off: offX }; };
  const walkCtx = { THREE, renderer, scene, camera, lite, U, glass, pass, quad, gpuDone, farTrees, around, buildShell: shellOf, disposeShell: g => g.traverse(o => { if (o.isMesh) o.geometry.dispose(); }), reduce: matchMedia('(prefers-reduced-motion: reduce)').matches, target: () => walkTarget(false), volTop: () => roofOf(byId(sel || HOUSES[0].id)).top, size: () => ({ W, Hh, dpr, padR }), hourAge: () => performance.now() - hourT, env: () => ({ h: hour, S, sun: sunCol, sky: skyCol, hor: horCol, lamp: sstep(8, 1, S.el * 57.3) }), baseExp: EX, wake: () => { if (walk) { moving = true; } wake(); }, moved: () => { moving = true; wake(); }, represent: () => { rep = true; wake2(); }, dirty: () => { shadowsDirty = true; }, wide: (v, c) => { sunBox(v ? [0, 2, 0] : c, v ? SR : 21); if (tufts) tufts.visible = v; }, freeze: () => { busy = true; }, lights: () => lightWalk(-1), onInfo: i => onInfo && onInfo(i), world: () => (walkWorld ||= spacer.createWorld(walkCtx)) };
  const wake2 = () => { if (!awake && active) { awake = true; last = performance.now(); raf = requestAnimationFrame(tick); } };
  let spacer = null, walkJob = null; const loadWalk = () => (spacer ? Promise.resolve(spacer) : import('./spacer.js?v=2').then(m => (spacer = m)));
  async function startWalk(id, { onStep, info } = {}) {
    if (walk || walkJob) return false; walkJob = id; try { await loadWalk(); const key = walkKey(id); if (walkCache && walkCache.key !== key) { walkCache.dispose(); walkCache = null; } onInfo = info; const old = [active, SC.slice()]; let w = walkCache;
      if (!w) { w = await spacer.createWalk({ ...walkCtx, gpuDone: async () => { await gpuDone(); }, lights: () => { sunBox([...ctxCenter(id)], 21); lightWalk(-1); } }, id, { onStep }).finally(() => { sunBox([0, 2, 0], SR); marksG.visible = base.visible = shade.visible = true; if (tufts) tufts.visible = true; renderer.setRenderTarget(null); applyLift(); busy = false; moving = shadowsDirty = true; wake(); }); w.key = key; walkCache = w; } else w.relight();
      if (sel !== id) return false; const quick = walkCtx.reduce, o = pose(); w.world.sync(walkCtx.env()); walk = w; sky.shadow.autoUpdate = false; sunBox(w.sunCenter, 21); w.enter(o, quick, lvl === 1 ? 1 : 0); moving = true; wake(); return true;
    } finally { walkJob = null; }
  }
  const ctxCenter = id => { const q = byId(id).outer[0][0]; return [(q[0] + q[2]) / 2, BASE + 2, (q[1] + q[3]) / 2]; }, walkKey = id => { const h = byId(id), b = BLD[h.bld]; return [id, b.roof, b.fac, h.fin].join('|'); };
  function stopWalk(done) { if (!walk) return; const w = walk, end = () => { walk = null; w.world.set(0); w.hide(); marksG.visible = base.visible = shade.visible = true; if (tufts) tufts.visible = true; folkFar(null); sky.shadow.autoUpdate = true; sunBox([0, 2, 0], SR); pose(); renderer.toneMappingExposure = EX(); applyLift(); refresh(); moving = shadowsDirty = true; awake = false; wake(); done && done(); }; lvl = w.level; opened = lvl; lift = liftTo = 1; focus(); Object.assign(cam, to); w.exit(pose(), walkCtx.reduce, end); w.place(); moving = true; wake(); }

  /* ---------- wybór domu, piętra i wyglądu ---------- */
  const tufts = place0.tufts, jobs = [], paint = o => { const c = MC[o.a.id === sel ? 'sel' : o.a.st], nb = mix(1, 0.4, U.night.value); o.m.material.uniforms.o.value = o.o; o.m.visible = o.o > 0.003; o.m.material.uniforms.c.value.set(c); o.m.material.uniforms.b.value = nb; o.f.material.color.set(c).multiplyScalar(nb); o.f.material.opacity = sel ? o.o * 0.9 : 0.16 + o.o * 1.3; o.f.visible = o.f.material.opacity > 0.01; };
  function applyLift() {
    const y = lift * lift * 30; if (lift === 0 && liftTo === 0) opened = null;
    for (const u of units.values()) { const on = u === cur && (opened !== null || fall > 0); u.g.visible = !on; const p = u.p; if (!on) { for (const k in p) p[k].visible = false; continue; }
      const L = opened, hi = !(lift > 0.93); for (const [k, i] of [['f0', 0], ['f1', 1], ['roof', 2]]) { const lifts = L !== null && i >= L, g = part(u, k); g.position.y = lifts ? y : k === 'roof' ? fall * fall * 7 : 0; g.visible = lifts ? hi : true; } for (const i of [0, 1]) if (i === L || p['c' + i]) part(u, 'c' + i).visible = i === L && lift > 0.004; }
  }
  let opened = null, cur = null, playing = false, onTime = null, onPlay = null;
  function refresh() { for (const o of marks.values()) { const m = !filter || filter(o.a); o.to = sel ? (o.a.id === hov && hov !== sel ? 0.4 : 0) : o.a.id === hov ? 0.55 : filter && m ? 0.34 : 0; paint(o); } wake(); moving = true; }
  const nearAz = a => { let d = (a - to.az) % TAU; if (d > PI) d -= TAU; if (d < -PI) d += TAU; return to.az + d; };
  function focus(turn) {
    if (!sel) { Object.assign(to, { pol: VIEW.pol, r: VIEW.r, tx: VIEW.tx, ty: VIEW.ty, tz: VIEW.tz }); if (turn) to.az = nearAz(VIEW.az + 0.24); return; }
    const o = marks.get(sel), h = o.a, s = h.mz; if (lvl === 2) { Object.assign(to, { pol: 1.08, r: h.type === 'Wolnostojący' ? 62 : 54, tx: o.cx, ty: 2.6, tz: o.cz + s * 3.2 }); if (turn) to.az = nearAz(s > 0 ? 0.52 : PI - 0.62); } else Object.assign(to, { pol: 0.52, r: h.type === 'Wolnostojący' ? 41 : 36, tx: o.cx, ty: BASE + lvl * H + 0.4, tz: o.cz + s * 0.8 });
  }
  function setLevel(l) { if (!sel || l === lvl) return; const u = units.get(sel); if (l === 2) liftTo = 0; else { part(u, 'c' + l); if (opened === null) lift = Math.max(lift, 0.001); else if (opened !== l) lift = l > opened ? 0.45 : Math.max(0.3, lift * 0.6); opened = l; liftTo = 1; } lvl = l; spin = false; shadowsDirty = true; focus(); refresh(); }
  function select(id, l = 2) {
    if (id === sel) { if (id) setLevel(l); return; } spin = false; hov = null; if (cur && opened !== null) { lift = 0; opened = null; } sel = id; lvl = 2; liftTo = 0; cur = id ? units.get(id) : null; applyLift();
    if (id) { const h = byId(id), t = h.terrace[0], s = h.mz; setRegion(h); lamps[0].position.set((t[0] + t[2]) / 2, 2.7, s > 0 ? t[1] + 0.9 : t[3] - 0.9); lamps[1].position.set(h.entry, 2.55, s * 8.7); for (const k of ['f0', 'f1', 'roof', 'c1', 'c0']) jobs.push(() => sel === id && part(units.get(id), k)); setHour(hour); }
    if (l !== 2 && id) setLevel(l); else focus(true); shadowsDirty = true; refresh();
  }
  // zmiana dachu, elewacji albo wnętrza: domy budynku wymieniamy po kolei, żeby ekran nie stanął
  function restyle(ids) {
    dropVolumes(); if (walkCache && !walk) { walkCache.dispose(); walkCache = null; }
    for (const id of ids) jobs.push(() => { const u = units.get(id), had = Object.keys(u.p); drop(u.g); for (const k of had) drop(u.p[k]); u.p = {}; u.g = whole(u.h); scene.add(u.g); if (id === sel) { for (const k of ['f0', 'f1', 'roof', ...(opened !== null ? ['c' + opened] : [])]) part(u, k); if (opened === null) fall = 1; for (const k of ['c1', 'c0']) jobs.push(() => sel === id && units.get(id) === u && part(u, k)); } applyLift(); shadowsDirty = true; });
    moving = true; wake();
  }

  function labels() { if (!onLabels) return; onLabels([...marks.values()].filter(o => o.a.id !== sel && (!filter || filter(o.a))).map(o => { V1.set(o.cx, roofOf(o.a).top + 1.1, o.cz).project(camera); return { id: o.a.id, x: (V1.x * 0.5 + 0.5) * W, y: (-V1.y * 0.5 + 0.5) * Hh, a: o.a }; })); }

  let sizeDirty = false; function applySize() { if (!sizeDirty) return; sizeDirty = false; renderer.setPixelRatio(dpr); renderer.setSize(W, Hh, false); const w = Math.round(W * dpr), h = Math.round(Hh * dpr); for (const t of [rt, hold, ...acc]) t.setSize(w, h); bl.forEach((t, i) => { const d = 2 << (i >> 1); t.setSize(Math.max(2, Math.round(w / d)), Math.max(2, Math.round(h / d))); }); }
  function resize() { W = canvas.clientWidth || W; Hh = canvas.clientHeight || Hh; sizeDirty = true; camera.aspect = W / Hh; const free = W - padR; fit = Math.max(1, 1.62 / (free / Hh)) * (free < 620 ? 0.82 : 1); offX = padR / 2; camera.updateProjectionMatrix(); moving = true; wake(); }
  let padR = 0;
  /* ---------- mysz i dotyk ---------- */
  const ray = new THREE.Raycaster(), ptr = new THREE.Vector2(); let down = null;
  const hit = e => { const b = canvas.getBoundingClientRect(); ptr.set(((e.clientX - b.left) / b.width) * 2 - 1, -((e.clientY - b.top) / b.height) * 2 + 1); ray.setFromCamera(ptr, camera); const h = ray.intersectObjects([...marks.values()].map(o => o.pk), true)[0]; return h ? h.object.userData.id : null; };
  const hover = id => { if (id === hov) return; hov = id; canvas.style.cursor = id ? 'pointer' : 'grab'; refresh(); };
  canvas.addEventListener('pointerdown', e => { if (walk) { walk.down(e); try { canvas.setPointerCapture(e.pointerId); } catch { /* wskaźnik już zniknął */ } onPuck && onPuck(null); return; } down = { x: e.clientX, y: e.clientY, az: to.az, pol: to.pol, d: 0, id: e.pointerId }; spin = false; if (e.pointerType === 'mouse') canvas.setPointerCapture(e.pointerId); });
  let onPuck = null; canvas.addEventListener('pointermove', e => { if (walk) { const b = canvas.getBoundingClientRect(); if (walk.moveTo(e)) { canvas.style.cursor = 'grabbing'; return; } if (e.pointerType === 'mouse' && !walk.busy) { const q = walk.spot(e.clientX - b.left, e.clientY - b.top); canvas.style.cursor = q ? 'pointer' : 'grab'; onPuck && onPuck(q ? walk.ring(q.at) : null); } return; } if (down && e.pointerId === down.id) { const dx = e.clientX - down.x, dy = e.clientY - down.y; down.d = Math.max(down.d, Math.hypot(dx, dy)); if (down.d > 5) { to.az = down.az - dx * 0.006; if (e.pointerType === 'mouse') to.pol = clamp(down.pol - dy * 0.004, lvl === 2 ? 0.4 : 0.2, lvl === 2 ? 1.45 : 1.05); canvas.style.cursor = 'grabbing'; wake(); } } else if (e.pointerType === 'mouse') { const id = hit(e); hover(id === sel ? null : id); const b = canvas.getBoundingClientRect(); onHover && onHover(id, e.clientX - b.left, e.clientY - b.top); } });
  const end = e => { if (walk) { if (e.type === 'pointerup' && walk.up(e) === 'click') { const b = canvas.getBoundingClientRect(), q = walk.spot(e.clientX - b.left, e.clientY - b.top); if (q) { const t = q.to, dx = t[0] - walk.P.x, dz = t[2] - walk.P.z; walk.go(...t, Math.hypot(dx, dz) > 0.9 ? { yaw: walk.L.faceYaw(t[0], t[1], t[2], Math.atan2(-dx, -dz)), pitch: clamp(walk.P.pitch * 0.6, -0.35, 0.2) } : { steer: false }); } } else walk.cancel(); onPuck && onPuck(null); canvas.style.cursor = 'grab'; return; } if (!down) return; const d = down; down = null; canvas.style.cursor = 'grab'; if (e.type === 'pointerup' && d.d <= 6) { const id = hit(e); if (id && id !== sel) onPick && onPick(id); } };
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
  // makieta dostaje nowe wykończenie dopiero po wyjściu ze środka
  const restyle0 = id => { const u = units.get(id); drop(u.g); for (const k in u.p) drop(u.p[k]); u.p = {}; u.g = whole(u.h); u.g.visible = false; scene.add(u.g); };
  return {
    walk: { start: startWalk, stop: stopWalk, preload: () => loadWalk().then(m => m.loadAssets()), puck: f => { onPuck = f; }, get on() { return !!walk; }, get loading() { return !!walkJob; }, get w() { return walk; }, key(n, v) { if (!walk || walk.busy) return; v ? walk.keys.add(n) : walk.keys.delete(n); moving = true; wake(); }, room: i => walk && !walk.busy && (i < 0 ? walk.toOut() : walk.toRoom(i)), async refinish(fin) { if (!walk || walk.busy || walkJob) return false; const old = walk, id = old.id, P = { ...old.P }; walkJob = id; try { byId(id).fin = fin; const w = await spacer.createWalk({ ...walkCtx, lights: () => { sunBox([...ctxCenter(id)], 21); lightWalk(-1); }, keep: old }, id, {}).finally(() => { busy = false; }); if (walk !== old) { w.dispose(); return false; } w.key = walkKey(id); w.world.sync(walkCtx.env()); w.resume(P); walk = walkCache = w; old.dispose(); restyle0(id); sunBox(w.sunCenter, 21); moving = shadowsDirty = true; awake = false; wake(); return true; } finally { walkJob = null; } } },
    near: () => to.r * fit < 95, renderer, scene, setHour, setLevel, select, resize, restyle(ids) { restyle(ids); }, units,
    async init(pr, h) { padR = pr; active = false; resize(); applySize(); setHour(h); refresh(); place(); lightMoving(); renderer.setRenderTarget(rt); try { await Promise.race([renderer.compileAsync(scene, camera), new Promise(r => setTimeout(r, 30000))]); } catch (e) { /* kompilacja i tak nastąpi przy rysowaniu */ } await warm(); renderer.setRenderTarget(null); active = true; moving = true; wake(); }, setPad(p) { padR = p; resize(); },
    setFilter(f) { filter = f; refresh(); }, hover, rotate(d) { spin = false; to.az += d; wake(); }, zoom(f) { to.r = clamp(to.r * f, 22, 190); spin = false; wake(); },
    play(v, a, b) { playing = v; if (a) onTime = a; if (b) onPlay = b; wake(); }, setActive(v) { if (v === active) return; active = v; if (v) { moving = true; wake(); } else { cancelAnimationFrame(raf); awake = false; } },   // bez awake=false po powrocie nic by się już nie narysowało
    state: () => ({ lvl, sel, jobs: jobs.length, k, SAMPLES, dpr, hour, done: k > (walk ? (lite ? 24 : 56) : SAMPLES) && !(walk && (walk.busy || walk.moreEnv())), tris: renderer.info.render.triangles }), view: o => { Object.assign(to, o); Object.assign(cam, o); spin = false; moving = true; wake(); },
  };
}
const MAT0 = new THREE.MeshBasicMaterial();
