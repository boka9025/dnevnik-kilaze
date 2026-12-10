// Zadatak 4: kvantizacija i pakiranje modela.
// Pokretanje: node tools/m3d/test_pack.mjs
import assert from 'node:assert/strict';
import { packModel, dequantize } from './pack.mjs';

// Kocka: 8 točaka, 12 trokuta.
const cubePos = new Float32Array([
  -1, -1, -1, 1, -1, -1, 1, 1, -1, -1, 1, -1,
  -1, -1, 1, 1, -1, 1, 1, 1, 1, -1, 1, 1,
]);
const cubeIdx = new Uint32Array([
  0, 1, 2, 0, 2, 3, 4, 6, 5, 4, 7, 6,
  0, 4, 5, 0, 5, 1, 1, 5, 6, 1, 6, 2,
  2, 6, 7, 2, 7, 3, 3, 7, 4, 3, 4, 0,
]);
const part = (n, g, s) => ({ n, g, s, pos: cubePos, idx: cubeIdx });

const tests = {
  'zaglavlje nosi granice modela'() {
    const { header } = packModel([part('Kocka', 'pect', 'l')]);
    assert.deepEqual(header.bounds.min, [-1, -1, -1]);
    assert.deepEqual(header.bounds.max, [1, 1, 1]);
    assert.equal(header.v, 1);
  },
  'svaka točka se vrati unutar jednog kvanta'() {
    const { header, bin } = packModel([part('Kocka', 'pect', 'l')]);
    const p = header.parts[0];
    const q = new Int16Array(bin.buffer, bin.byteOffset + p.po, p.pc * 3);
    const out = dequantize(q, header.bounds);
    const { min, max } = header.bounds;
    for (let i = 0; i < cubePos.length; i++) {
      const kvant = (max[i % 3] - min[i % 3]) / 65534;
      assert.ok(Math.abs(out[i] - cubePos[i]) <= kvant,
        `točka ${i}: ${out[i]} vs ${cubePos[i]}`);
    }
  },
  'indeksi se vrate nepromijenjeni'() {
    const { header, bin } = packModel([part('Kocka', 'pect', 'l')]);
    const p = header.parts[0];
    assert.equal(p.i32, false, 'kocka ima 8 točaka, dovoljan je Uint16');
    const idx = new Uint16Array(bin.buffer, bin.byteOffset + p.io, p.ic);
    assert.deepEqual([...idx], [...cubeIdx]);
  },
  'ravni model nema nultu dimenziju'() {
    const flat = new Float32Array([0, 0, 0, 1, 0, 0, 1, 1, 0]);
    const { header } = packModel([{ n: 'Ravno', g: 'pect', s: 'l', pos: flat, idx: new Uint32Array([0, 1, 2]) }]);
    assert.ok(header.bounds.max[2] > header.bounds.min[2], 'z raspon mora biti veći od nule');
  },
  'svaki blok je poravnat na 4 bajta'() {
    const { header } = packModel([part('A', 'pect', 'l'), part('B', 'lats', 'r'), part('C', 'hams', 'l')]);
    for (const p of header.parts) {
      assert.equal(p.po % 4, 0, `pozicije dijela ${p.n} nisu poravnate`);
      assert.equal(p.io % 4, 0, `indeksi dijela ${p.n} nisu poravnati`);
    }
  },
  'grupe su popis, a dio nosi indeks u njega'() {
    const { header } = packModel([part('A', 'pect', 'l'), part('B', 'lats', 'r'), part('C', 'pect', 'r')]);
    assert.deepEqual(header.groups, ['pect', 'lats']);
    assert.deepEqual(header.parts.map(p => p.g), [0, 1, 0]);
  },
  'strana dijela je sačuvana'() {
    const { header } = packModel([part('A', 'pect', 'l'), part('B', 'pect', 'r')]);
    assert.deepEqual(header.parts.map(p => p.s), ['l', 'r']);
  },
  'veliki dio prelazi na Uint32 indekse'() {
    const n = 70000;
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { pos[i * 3] = i / n; pos[i * 3 + 1] = 1; pos[i * 3 + 2] = -1; }
    const { header } = packModel([{ n: 'Veliki', g: 'pect', s: 'l', pos, idx: new Uint32Array([0, 1, 69999]) }]);
    assert.equal(header.parts[0].i32, true);
  },
};

let fail = 0;
for (const [name, fn] of Object.entries(tests)) {
  try { fn(); console.log(`  ok   ${name}`); }
  catch (err) { fail++; console.log(`  FAIL ${name}\n       ${err.message.split('\n')[0]}`); }
}
console.log(fail ? `\n${fail} od ${Object.keys(tests).length} testova pada` : `\nsvih ${Object.keys(tests).length} testova prolazi`);
process.exit(fail ? 1 : 0);
