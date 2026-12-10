/* 3D prikaz mišića po vježbi.
 *
 * open({title, primary, secondary, lang, names, approx}) otvori prikaz,
 * close() ga zatvori. Model se dohvaća pri prvom otvaranju i ostaje u memoriji.
 *
 * Model: Z-Anatomy (CC BY-SA 4.0), v. m3d/LICENSE.txt
 */
import * as THREE from './three.module.min.js';
import { OrbitControls } from './OrbitControls.js';

const BASE = new URL('.', import.meta.url).href;

const COL = { main: 0xc4161c, sec: 0xf28c82, other: 0xb98580, bone: 0xe9e1cf };
const HEX = { main: '#c4161c', sec: '#f28c82', other: '#b98580', bone: '#e9e1cf' };

/* Mišići na stražnjoj strani tijela: odlučuju o početnom pogledu. */
const BACK = new Set(['glutmax', 'glutmed', 'piri', 'hams', 'erector', 'multifidus',
  'ql', 'lats', 'teres', 'traps_up', 'traps_mid', 'rhomboids', 'delt_post', 'triceps']);

/* Duboki mišići: kad ih vježba ističe, ostali se sami prikažu prozirno. */
const DEEP = new Set(['transversus', 'obliques', 'psoas', 'ql', 'multifidus', 'piri', 'glutmed']);

const SRC = '3D model: Z-Anatomy (CC BY-SA 4.0), temeljen na BodyParts3D ' +
  '© The Database Center for Life Science (CC BY 4.0); pojednostavljen i prilagođen.';

let model = null;        // {header, parts:[{pos,idx,group,side,name}]}
let modelPromise = null;
let S = null;            // stanje otvorenog prikaza
let lastInfo = null;     // stanje memorije nakon zadnjeg zatvaranja

/* Modul sam donosi svoje stilove, da ga index.html ne mora znati. */
function ensureCss() {
  if (document.getElementById('b3d-css')) return Promise.resolve();
  return new Promise(resolve => {
    const link = document.createElement('link');
    link.id = 'b3d-css';
    link.rel = 'stylesheet';
    link.href = BASE + 'body3d.css';
    link.addEventListener('load', resolve, { once: true });
    link.addEventListener('error', resolve, { once: true });
    document.head.appendChild(link);
  });
}

const el = (tag, cls, txt) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (txt != null) e.textContent = txt;
  return e;
};

/* ---------- model ---------- */

function dequantize(q, bounds) {
  const { min, max } = bounds;
  const out = new Float32Array(q.length);
  const sx = (max[0] - min[0]) / 65534, sy = (max[1] - min[1]) / 65534, sz = (max[2] - min[2]) / 65534;
  for (let i = 0; i < q.length; i += 3) {
    out[i] = (q[i] + 32767) * sx + min[0];
    out[i + 1] = (q[i + 1] + 32767) * sy + min[1];
    out[i + 2] = (q[i + 2] + 32767) * sz + min[2];
  }
  return out;
}

async function loadModel() {
  if (model) return model;
  if (modelPromise) return modelPromise;
  modelPromise = (async () => {
    // Bez cache:'force-cache': preglednik bi inače ponovio i spremljeni
    // neuspjeli odgovor, pa ponovni pokušaj nikad ne bi stigao do mreže.
    // Za offline se brine service worker.
    const [hRes, bRes] = await Promise.all([
      fetch(BASE + 'body.json'),
      fetch(BASE + 'body.bin'),
    ]);
    if (!hRes.ok || !bRes.ok) throw new Error('model nije dohvaćen');
    const header = await hRes.json();
    const buf = await bRes.arrayBuffer();
    const parts = header.parts.map(p => ({
      name: p.n,
      side: p.s,
      group: header.groups[p.g],
      pos: dequantize(new Int16Array(buf, p.po, p.pc * 3), header.bounds),
      idx: p.i32 ? new Uint32Array(buf, p.io, p.ic) : new Uint16Array(buf, p.io, p.ic),
    }));
    model = { header, parts };
    modelPromise = null;
    return model;
  })();
  try { return await modelPromise; } catch (e) { modelPromise = null; throw e; }
}

/* ---------- prikaz ---------- */

function materials() {
  const mk = (color, opts = {}) => new THREE.MeshStandardMaterial({
    color, roughness: 0.72, metalness: 0.02, flatShading: false, ...opts,
  });
  return {
    main: mk(COL.main, { roughness: 0.6 }),
    sec: mk(COL.sec),
    other: mk(COL.other),
    bone: mk(COL.bone, { roughness: 0.85 }),
    otherGhost: mk(COL.other, { transparent: true, opacity: 0.14, depthWrite: false }),
  };
}

function buildScene(stage, primary, secondary) {
  const scene = new THREE.Scene();
  const w = stage.clientWidth || 390, h = stage.clientHeight || 600;

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch (e) { return null; }
  if (!renderer || !renderer.getContext()) return null;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.setSize(w, h, false);
  stage.appendChild(renderer.domElement);

  scene.add(new THREE.HemisphereLight(0xffffff, 0x9a8f80, 1.45));
  const k1 = new THREE.DirectionalLight(0xffffff, 1.25); k1.position.set(0.6, 1.1, 1.4);
  const k2 = new THREE.DirectionalLight(0xffffff, 0.75); k2.position.set(-0.8, 0.5, -1.2);
  scene.add(k1, k2);

  const mats = materials();
  const P = new Set(primary), Sx = new Set(secondary);
  const root = new THREE.Group();
  const meshes = [];
  const bones = [];

  for (const p of model.parts) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p.pos, 3));
    g.setIndex(new THREE.BufferAttribute(p.idx, 1));
    g.computeVertexNormals();
    const isBone = p.group === 'bone';
    const kind = isBone ? 'bone' : P.has(p.group) ? 'main' : Sx.has(p.group) ? 'sec' : 'other';
    const m = new THREE.Mesh(g, mats[kind]);
    m.userData = { group: p.group, name: p.name, side: p.side, kind };
    m.visible = !isBone;
    m.renderOrder = kind === 'other' ? 0 : 1;
    root.add(m);
    meshes.push(m);
    if (isBone) bones.push(m);
  }

  const box = new THREE.Box3().setFromObject(root);
  const center = box.getCenter(new THREE.Vector3());
  root.position.sub(center);
  scene.add(root);

  const size = box.getSize(new THREE.Vector3());
  const radius = Math.max(size.x, size.y, size.z) * 0.5;

  const camera = new THREE.PerspectiveCamera(38, w / h, radius / 100, radius * 40);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.minDistance = radius * 0.12;
  controls.maxDistance = radius * 8;

  return { scene, renderer, camera, controls, root, meshes, bones, mats, radius, w, h };
}

/* Stranu odlučuje prvi, glavni mišić vježbe: kod čučnja su kvadricepsi
   važniji od gluteusa, pa prikaz počinje sprijeda. */
function startView(primary, secondary) {
  const k = (primary.length ? primary : secondary)[0];
  return k && BACK.has(k) ? 'back' : 'front';
}

function viewDir(view) {
  if (view === 'back') return new THREE.Vector3(0, 0, -1);
  if (view === 'side') return new THREE.Vector3(1, 0, 0);
  return new THREE.Vector3(0, 0, 1);
}

function setView(view, animate = true) {
  S.view = view;
  const d = viewDir(view).multiplyScalar(S.radius * 3.1);
  moveCamera(d, new THREE.Vector3(0, 0, 0), animate ? 650 : 0);
  for (const b of S.ui.viewBtns) b.setAttribute('aria-pressed', String(b.dataset.view === view));
}

function moveCamera(toPos, toTarget, ms) {
  const from = S.camera.position.clone();
  const fromT = S.controls.target.clone();
  if (!ms) {
    S.camera.position.copy(toPos); S.controls.target.copy(toTarget);
    S.controls.update(); return;
  }
  const t0 = performance.now();
  S.tween = (now) => {
    const k = Math.min(1, (now - t0) / ms);
    const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
    S.camera.position.lerpVectors(from, toPos, e);
    S.controls.target.lerpVectors(fromT, toTarget, e);
    S.controls.update();
    if (k >= 1) S.tween = null;
  };
}

/* Sidro mišića: točka mreže najbliža težištu, jedna strana tijela. */
function anchorsFor(groups) {
  const out = new Map();
  for (const g of groups) {
    const ms = S.meshes.filter(m => m.userData.group === g);
    if (!ms.length) continue;
    const left = ms.filter(m => m.userData.side === 'l');
    const pick = (left.length ? left : ms);
    let best = null, bestD = Infinity, size = 0;
    const c = new THREE.Vector3();
    let n = 0;
    for (const m of pick) {
      const a = m.geometry.attributes.position.array;
      for (let i = 0; i < a.length; i += 3) { c.x += a[i]; c.y += a[i + 1]; c.z += a[i + 2]; n++; }
    }
    if (!n) continue;
    c.divideScalar(n);
    for (const m of pick) {
      const a = m.geometry.attributes.position.array;
      for (let i = 0; i < a.length; i += 3) {
        const dx = a[i] - c.x, dy = a[i + 1] - c.y, dz = a[i + 2] - c.z;
        const d = dx * dx + dy * dy + dz * dz;
        if (d > size) size = d;
        if (d < bestD) { bestD = d; best = [a[i], a[i + 1], a[i + 2]]; }
      }
    }
    if (!best) continue;
    const v = new THREE.Vector3(best[0], best[1], best[2]).add(S.root.position);
    out.set(g, { point: v, size: Math.sqrt(size), side: pick[0].userData.side, name: pick[0].userData.name });
  }
  return out;
}

function focusMuscle(group) {
  const a = S.anchors.get(group);
  if (!a) return;
  const dist = Math.max(S.radius * 0.5, a.size * 4.2);
  const dir = new THREE.Vector3(a.point.z >= 0 ? 0.25 : -0.25, 0.1, a.point.z >= 0 ? 1 : -1).normalize();
  moveCamera(a.point.clone().add(dir.multiplyScalar(dist)), a.point.clone(), 650);
  S.view = 'muscle';
  for (const b of S.ui.viewBtns) b.setAttribute('aria-pressed', 'false');
}

/* ---------- strelice s nazivima ---------- */

function buildLabels() {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'b3-svg');
  S.stage.appendChild(svg);
  S.svg = svg;
  S.labels = [];
  const all = [...S.primary.map(k => [k, true]), ...S.secondary.map(k => [k, false])];
  for (const [g, main] of all) {
    if (!S.anchors.has(g)) continue;
    const d = el('div', 'b3-lbl' + (main ? ' main' : ''), S.label(g));
    d.dataset.group = g;
    d.addEventListener('click', () => focusMuscle(g));
    S.stage.appendChild(d);
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    line.setAttribute('stroke', main ? '#8f1014' : '#f28c82');
    line.setAttribute('stroke-width', main ? '1.6' : '1.2');
    if (!main) line.setAttribute('stroke-dasharray', '4 3');
    const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    dot.setAttribute('r', '3');
    dot.setAttribute('fill', main ? '#8f1014' : '#f28c82');
    svg.append(line, dot);
    S.labels.push({ group: g, main, div: d, line, dot });
  }
}

function layoutLabels() {
  if (!S.labels || !S.labels.length) return;
  const w = S.stage.clientWidth, h = S.stage.clientHeight;
  if (!w || !h) return;
  const items = S.labels.map(l => {
    const a = S.anchors.get(l.group).point.clone().project(S.camera);
    return { l, ax: (a.x * 0.5 + 0.5) * w, ay: (-a.y * 0.5 + 0.5) * h, behind: a.z > 1 };
  }).sort((p, q) => p.ay - q.ay);

  const sides = { l: [], r: [] };
  items.forEach((it, i) => sides[i % 2 === 0 ? 'l' : 'r'].push(it));

  const GAP = 4, EDGE = 6;
  for (const side of ['l', 'r']) {
    let prevBottom = EDGE;
    for (const it of sides[side]) {
      const d = it.l.div;
      d.dataset.side = side;
      const bw = d.offsetWidth, bh = d.offsetHeight;
      let y = Math.min(Math.max(it.ay - bh / 2, prevBottom), h - bh - EDGE);
      if (y < prevBottom) y = prevBottom;
      prevBottom = y + bh + GAP;
      const x = side === 'l' ? EDGE : Math.max(EDGE, w - bw - EDGE);
      d.style.left = x + 'px';
      d.style.top = y + 'px';
      d.style.display = it.behind ? 'none' : '';
      const lx = side === 'l' ? x + bw : x;
      const ly = y + bh / 2;
      it.l.line.setAttribute('x1', lx); it.l.line.setAttribute('y1', ly);
      it.l.line.setAttribute('x2', it.ax); it.l.line.setAttribute('y2', it.ay);
      it.l.dot.setAttribute('cx', it.ax); it.l.dot.setAttribute('cy', it.ay);
      const vis = it.behind ? 'hidden' : 'visible';
      it.l.line.setAttribute('visibility', vis);
      it.l.dot.setAttribute('visibility', vis);
    }
  }
}

/* ---------- dodir na mišić ---------- */

function setupPick() {
  const dom = S.renderer.domElement;
  const ray = new THREE.Raycaster();
  let start = null;
  dom.addEventListener('pointerdown', e => { start = [e.clientX, e.clientY]; });
  dom.addEventListener('pointerup', e => {
    if (!start) return;
    const moved = Math.hypot(e.clientX - start[0], e.clientY - start[1]);
    start = null;
    if (moved > 6) return;
    const r = dom.getBoundingClientRect();
    const nd = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(nd, S.camera);
    const hit = ray.intersectObjects(S.meshes.filter(m => m.visible), false)[0];
    if (!hit) { clearPick(); return; }
    const u = hit.object.userData;
    const side = u.side === 'l' ? S.L('lijevo', 'left') : u.side === 'r' ? S.L('desno', 'right') : S.L('sredina', 'midline');
    showPick(u.name + ' \u2014 ' + side);
  });
}

function showPick(text) {
  clearPick();
  const d = el('div', 'b3-pick', text);
  S.stage.appendChild(d);
  S.pick = d;
}

function clearPick() {
  if (S && S.pick) { S.pick.remove(); S.pick = null; }
}

function setGhost(on) {
  S.ghost = on;
  for (const m of S.meshes) {
    if (m.userData.kind === 'other') m.material = on ? S.mats.otherGhost : S.mats.other;
  }
  if (S.ui.ghostBtn) S.ui.ghostBtn.setAttribute('aria-pressed', String(on));
}

function setBones(on) {
  for (const b of S.bones) b.visible = on;
  if (S.ui.bonesBtn) S.ui.bonesBtn.setAttribute('aria-pressed', String(on));
}

/* ---------- javno ---------- */

export async function open(opts = {}) {
  close();
  const lang = opts.lang === 'en' ? 'en' : 'hr';
  const L = (hr, en) => (lang === 'en' ? en : hr);
  const names = opts.names || {};
  const primary = (opts.primary || []).slice();
  const secondary = (opts.secondary || []).slice();
  const label = k => (names[k] ? (lang === 'en' ? names[k][1] : names[k][0]) : k);

  await ensureCss();

  const wrap = el('div');
  wrap.id = 'b3d';
  wrap.setAttribute('role', 'dialog');
  wrap.setAttribute('aria-modal', 'true');

  const head = el('div', 'b3-head');
  const title = el('h2', 'b3-title', opts.title || '');
  const close3 = el('button', 'b3-close', L('Zatvori', 'Close'));
  close3.addEventListener('click', () => close());
  head.append(title, close3);

  const stage = el('div', 'b3-stage');
  const bar = el('div', 'b3-bar');
  const mus = el('div', 'b3-mus');
  const src = el('div', 'b3-src', SRC);

  wrap.append(head, stage, mus, bar, src);
  document.body.appendChild(wrap);

  S = { wrap, stage, lang, L, label, primary, secondary, ui: { viewBtns: [] }, frames: 0, tween: null };

  try {
    await loadModel();
  } catch (e) {
    const msg = el('div', 'b3-msg');
    msg.append(el('p', null, L('Model se nije učitao.', 'The model failed to load.')));
    const retry = el('button', null, L('Pokušaj ponovno', 'Try again'));
    retry.addEventListener('click', () => open(opts));
    msg.append(retry);
    stage.appendChild(msg);
    return S;
  }

  const built = buildScene(stage, primary, secondary);
  if (!built) {
    const msg = el('div', 'b3-msg');
    msg.append(el('p', null, L('3D nije dostupan na ovom uređaju.', '3D not available on this device.')));
    stage.appendChild(msg);
    return S;
  }
  Object.assign(S, built);

  /* gumbi pogleda */
  for (const [v, hr, en] of [['front', 'Sprijeda', 'Front'], ['back', 'Straga', 'Back'], ['side', 'Bok', 'Side']]) {
    const b = el('button', null, L(hr, en));
    b.dataset.view = v;
    b.addEventListener('click', () => setView(v));
    bar.appendChild(b);
    S.ui.viewBtns.push(b);
  }

  S.anchors = anchorsFor([...primary, ...secondary]);

  /* gumbi mišića ispod modela */
  for (const [g, main] of [...primary.map(k => [k, true]), ...secondary.map(k => [k, false])]) {
    if (!S.anchors.has(g)) continue;
    const b = el('button', main ? 'main' : null, label(g));
    b.dataset.group = g;
    b.addEventListener('click', () => focusMuscle(g));
    mus.appendChild(b);
  }
  if (opts.approx) {
    const n = el('div', 'b3-note', L('pribli\u017eno, po skupini', 'approximate, by group'));
    mus.after(n);
  }

  buildLabels();
  setupPick();

  setView(startView(primary, secondary), false);

  const gb = el('button', null, L('Prozirni ostali', 'Ghost others'));
  gb.dataset.act = 'ghost';
  gb.addEventListener('click', () => setGhost(!S.ghost));
  bar.appendChild(gb);
  S.ui.ghostBtn = gb;

  const bb = el('button', null, L('Kostur', 'Skeleton'));
  bb.dataset.act = 'bones';
  bb.addEventListener('click', () => setBones(!S.bones[0]?.visible));
  bar.appendChild(bb);
  S.ui.bonesBtn = bb;

  /* Zadano: ostali mišići prozirni i kostur vidljiv, kao na slikama
     koje zamjenjuju 2D lik. Korisnik oboje može isključiti. */
  setGhost(true);
  setBones(true);

  const onKey = e => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);
  S.onKey = onKey;

  const onResize = () => {
    const w = stage.clientWidth, h = stage.clientHeight;
    if (!w || !h) return;
    S.camera.aspect = w / h; S.camera.updateProjectionMatrix(); S.renderer.setSize(w, h, false);
  };
  addEventListener('resize', onResize);
  S.onResize = onResize;

  S.renderer.setAnimationLoop((now) => {
    if (S.tween) S.tween(now);
    S.controls.update();
    S.renderer.render(S.scene, S.camera);
    layoutLabels();
    S.frames++;
  });

  return S;
}

/* Snimka lika za popis vježbi: ista scena, bez sučelja.
   Vraća data URL. Koristi je tools/m3d/render_figs.mjs pri pripremi slika. */
export async function snapshot({ primary = [], secondary = [], view, w = 420, h = 560, type = 'image/webp', quality = 0.82 } = {}) {
  await loadModel();
  const box = document.createElement('div');
  box.style.cssText = `position:fixed;left:-9999px;top:0;width:${w}px;height:${h}px`;
  document.body.appendChild(box);
  const prev = S;
  try {
    const built = buildScene(box, primary, secondary);
    if (!built) return null;
    S = Object.assign({ ui: { viewBtns: [] }, frames: 0, tween: null }, built);
    setGhost(true);
    setBones(true);
    const v = view || startView(primary, secondary);
    setView(v, false);
    S.renderer.render(S.scene, S.camera);
    const url = S.renderer.domElement.toDataURL(type, quality);
    S.controls.dispose();
    for (const m of S.meshes) m.geometry.dispose();
    for (const k of Object.keys(S.mats)) S.mats[k].dispose();
    S.renderer.dispose();
    S.renderer.forceContextLoss?.();
    return url;
  } finally {
    box.remove();
    S = prev;
  }
}

export function close() {
  if (!S) return;
  if (S.onKey) document.removeEventListener('keydown', S.onKey);
  if (S.onResize) removeEventListener('resize', S.onResize);
  if (S.renderer) {
    S.renderer.setAnimationLoop(null);
    if (S.controls) S.controls.dispose();
    for (const m of S.meshes || []) m.geometry.dispose();
    for (const k of Object.keys(S.mats || {})) S.mats[k].dispose();
    S.renderer.dispose();
    const mem = S.renderer.info.memory;
    lastInfo = { geometries: mem.geometries, textures: mem.textures };
    S.renderer.forceContextLoss?.();
  }
  S.wrap.remove();
  S = null;
}

export const __test = {
  meshCount: () => (S && S.meshes ? S.meshes.length : 0),
  anchor: g => { const a = S && S.anchors && S.anchors.get(g); return a ? [a.point.x, a.point.y, a.point.z] : null; },
  screenOf: g => {
    if (!S || !S.anchors || !S.anchors.has(g)) return null;
    const r = S.renderer.domElement.getBoundingClientRect();
    const v = S.anchors.get(g).point.clone().project(S.camera);
    return { x: r.left + (v.x * 0.5 + 0.5) * r.width, y: r.top + (-v.y * 0.5 + 0.5) * r.height };
  },
  camera: () => ({
    pos: [S.camera.position.x, S.camera.position.y, S.camera.position.z],
    target: [S.controls.target.x, S.controls.target.y, S.controls.target.z],
  }),
  ghost: () => !!(S && S.ghost),
  rendererInfo: () => {
    const i = S && S.renderer ? S.renderer.info.memory : { geometries: 0, textures: 0 };
    return { geometries: i.geometries, textures: i.textures };
  },
  /* stanje memorije prikaza NAKON zatvaranja: mora pasti na nulu */
  lastInfo: () => lastInfo,
  clearPick: () => clearPick(),
  frames: () => (S ? S.frames : 0),
  view: () => (S ? S.view : null),
  bonesVisible: () => !!(S && S.bones && S.bones.length && S.bones[0].visible),
  colorsByGroup: () => {
    const out = {};
    for (const m of (S && S.meshes) || []) {
      if (!out[m.userData.group]) out[m.userData.group] = '#' + m.material.color.getHexString();
    }
    return out;
  },
};

export default { open, close, __test };
