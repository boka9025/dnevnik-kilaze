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
    const [hRes, bRes] = await Promise.all([
      fetch(BASE + 'body.json', { cache: 'force-cache' }),
      fetch(BASE + 'body.bin', { cache: 'force-cache' }),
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

/* ---------- javno ---------- */

export async function open(opts = {}) {
  close();
  const lang = opts.lang === 'en' ? 'en' : 'hr';
  const L = (hr, en) => (lang === 'en' ? en : hr);
  const names = opts.names || {};
  const primary = (opts.primary || []).slice();
  const secondary = (opts.secondary || []).slice();
  const label = k => (names[k] ? (lang === 'en' ? names[k][1] : names[k][0]) : k);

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

  const startBack = primary.some(k => BACK.has(k)) || (!primary.length && secondary.some(k => BACK.has(k)));
  setView(startBack ? 'back' : 'front', false);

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
    S.frames++;
  });

  return S;
}

export function close() {
  if (!S) return;
  if (S.onKey) document.removeEventListener('keydown', S.onKey);
  if (S.onResize) removeEventListener('resize', S.onResize);
  if (S.renderer) {
    S.renderer.setAnimationLoop(null);
    for (const m of S.meshes || []) m.geometry.dispose();
    for (const k of Object.keys(S.mats || {})) S.mats[k].dispose();
    S.renderer.dispose();
    S.renderer.forceContextLoss?.();
  }
  S.wrap.remove();
  S = null;
}

export const __test = {
  meshCount: () => (S && S.meshes ? S.meshes.length : 0),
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
