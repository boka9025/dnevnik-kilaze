// Pojednostavljenje i pakiranje anatomskog modela za preglednik.
//
// Kao modul: packModel(parts) -> {header, bin}, dequantize(q, bounds)
// Kao alat:  node tools/m3d/pack.mjs raw.json raw.bin m3d/body.json m3d/body.bin
import { readFileSync, writeFileSync } from 'node:fs';

const Q = 65534;      // raspon Int16 bez krajnje vrijednosti
const HALF = 32767;

/** Granice svih točaka; nijedna dimenzija ne smije biti nula. */
function boundsOf(parts) {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const p of parts) {
    for (let i = 0; i < p.pos.length; i += 3) {
      for (let k = 0; k < 3; k++) {
        const v = p.pos[i + k];
        if (v < min[k]) min[k] = v;
        if (v > max[k]) max[k] = v;
      }
    }
  }
  for (let k = 0; k < 3; k++) {
    if (!(max[k] > min[k])) { min[k] -= 0.5; max[k] += 0.5; }
  }
  return { min, max };
}

export function dequantize(q, bounds) {
  const { min, max } = bounds;
  const out = new Float32Array(q.length);
  for (let i = 0; i < q.length; i++) {
    const k = i % 3;
    out[i] = (q[i] + HALF) / Q * (max[k] - min[k]) + min[k];
  }
  return out;
}

const pad4 = n => (n + 3) & ~3;

export function packModel(parts) {
  const bounds = boundsOf(parts);
  const { min, max } = bounds;
  const span = [0, 1, 2].map(k => max[k] - min[k]);

  const groups = [];
  const chunks = [];
  const meta = [];
  let off = 0;

  for (const p of parts) {
    const vc = p.pos.length / 3;
    const i32 = vc > 65535;

    const qp = new Int16Array(p.pos.length);
    for (let i = 0; i < p.pos.length; i++) {
      const k = i % 3;
      qp[i] = Math.round((p.pos[i] - min[k]) / span[k] * Q) - HALF;
    }
    const idx = i32 ? new Uint32Array(p.idx) : new Uint16Array(p.idx);

    const po = off;
    chunks.push(Buffer.from(qp.buffer, qp.byteOffset, qp.byteLength));
    off += qp.byteLength;
    const padA = pad4(off) - off;
    if (padA) { chunks.push(Buffer.alloc(padA)); off += padA; }

    const io = off;
    chunks.push(Buffer.from(idx.buffer, idx.byteOffset, idx.byteLength));
    off += idx.byteLength;
    const padB = pad4(off) - off;
    if (padB) { chunks.push(Buffer.alloc(padB)); off += padB; }

    let gi = groups.indexOf(p.g);
    if (gi < 0) { gi = groups.length; groups.push(p.g); }

    meta.push({ n: p.n, s: p.s, g: gi, po, pc: vc, io, ic: p.idx.length, i32 });
  }

  return {
    header: { v: 1, bounds, groups, parts: meta },
    bin: Buffer.concat(chunks),
  };
}

/* ---------------- alat ---------------- */

/** Uklanja točke na koje nijedan trokut ne pokazuje. */
function compact(pos, idx) {
  const map = new Int32Array(pos.length / 3).fill(-1);
  let n = 0;
  for (let i = 0; i < idx.length; i++) if (map[idx[i]] < 0) map[idx[i]] = n++;
  const np = new Float32Array(n * 3);
  for (let v = 0; v < map.length; v++) {
    if (map[v] >= 0) np.set(pos.subarray(v * 3, v * 3 + 3), map[v] * 3);
  }
  const ni = new Uint32Array(idx.length);
  for (let i = 0; i < idx.length; i++) ni[i] = map[idx[i]];
  return { pos: np, idx: ni };
}

async function main() {
  const [rawJson, rawBin, outJson, outBin] = process.argv.slice(2);
  const { MeshoptSimplifier } = await import('meshoptimizer');
  await MeshoptSimplifier.ready;

  const raw = JSON.parse(readFileSync(rawJson, 'utf8'));
  const buf = readFileSync(rawBin);

  // Udjeli koji ostaju nakon pojednostavljenja.
  const RATIO = { grouped: 0.20, other: 0.06, bone: 0.06 };
  const ratioFor = g => g === 'bone' ? RATIO.bone : g === 'other' ? RATIO.other : RATIO.grouped;

  const parts = [];
  let before = 0, after = 0;
  for (const p of raw.parts) {
    const pos = new Float32Array(buf.buffer.slice(buf.byteOffset + p.po, buf.byteOffset + p.po + p.vc * 12));
    const idx = new Uint32Array(buf.buffer.slice(buf.byteOffset + p.io, buf.byteOffset + p.io + p.ic * 4));
    before += idx.length / 3;

    const target = Math.max(12, Math.floor(idx.length * ratioFor(p.g) / 3) * 3);
    let out = idx;
    if (target < idx.length) {
      const [simplified] = MeshoptSimplifier.simplify(idx, pos, 3, target, 1e-2, ['LockBorder']);
      if (simplified.length >= 3) out = simplified;
    }
    const c = compact(pos, out);
    after += c.idx.length / 3;
    parts.push({ n: p.n, g: p.g, s: p.s, pos: c.pos, idx: c.idx });
  }

  const { header, bin } = packModel(parts);
  writeFileSync(outJson, JSON.stringify(header));
  writeFileSync(outBin, bin);

  const mb = n => (n / 1e6).toFixed(2) + ' MB';
  console.log(`dijelova: ${parts.length}`);
  console.log(`trokuta: ${before.toLocaleString('hr')} -> ${after.toLocaleString('hr')}`);
  console.log(`${outJson}: ${mb(JSON.stringify(header).length)}`);
  console.log(`${outBin}: ${mb(bin.length)}`);
  console.log(`ukupno: ${mb(JSON.stringify(header).length + bin.length)}`);
}

if (process.argv[1] && process.argv[1].endsWith('pack.mjs') && process.argv.length > 2) {
  main();
}
