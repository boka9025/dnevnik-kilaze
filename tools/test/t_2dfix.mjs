// Zadatak 8: ispravci postojećeg 2D prikaza.
// Pokretanje: node tools/test/t_2dfix.mjs
import { readFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import assert from 'node:assert/strict';

const BASELINE = '20d41d2'; // zadnji objavljeni commit prije ovog rada

const html = readFileSync('index.html', 'utf8');
const baseHtml = execSync(`git show ${BASELINE}:index.html`, { encoding: 'utf8', maxBuffer: 64e6 });

const exRaw = s => {
  const m = s.match(/const EX_RAW=`([\s\S]*?)`;/);
  assert.ok(m, 'EX_RAW nije pronađen');
  return m[1].split('\n').map(l => {
    const [id, name, en, muscle, equip, type, p, s2] = l.split('|');
    return { id, name, en, muscle, equip, type, p: (p || '').split(',').filter(Boolean), s: (s2 || '').split(',').filter(Boolean) };
  });
};

const ex = exRaw(html);
const base = exRaw(baseHtml);
const by = id => {
  const e = ex.find(e => e.id === id);
  assert.ok(e, `vježba ${id} ne postoji`);
  return e;
};

const tests = {
  'nijedan stari id vježbe nije nestao'() {
    const ids = new Set(ex.map(e => e.id));
    const missing = base.map(e => e.id).filter(id => !ids.has(id));
    assert.deepEqual(missing, [], 'id se nikad ne mijenja: treninzi i maksimumi ga referenciraju');
  },
  'id-evi vježbi su jedinstveni'() {
    const ids = ex.map(e => e.id);
    assert.equal(new Set(ids).size, ids.length);
    assert.ok(ex.length >= base.length);
  },
  'MK ima ključ delt_lat'() {
    const m = html.match(/const MK=\{([\s\S]*?)\};/);
    assert.ok(m, 'MK nije pronađen');
    assert.match(m[1], /delt_lat:\s*\[/);
  },
  'BODY ima oblik za delt_lat na obje strane'() {
    const m = html.match(/const BODY=\[([\s\S]*?)\n\];/);
    assert.ok(m, 'BODY nije pronađen');
    const n = (m[1].match(/'delt_lat'/g) || []).length;
    assert.equal(n, 2, 'očekivana dva oblika za bočno rame, lijevi i desni');
  },
  'odručenje bučicama radi bočno rame, ne prednje'() {
    const e = by('lat_raise');
    assert.deepEqual(e.p, ['delt_lat']);
    assert.ok(!e.p.includes('delts'), 'prednje rame ne smije biti primarno');
  },
  'odručenje na sajli radi bočno rame, ne prednje'() {
    const e = by('cable_lat');
    assert.deepEqual(e.p, ['delt_lat']);
  },
  'arnold potisak ističe i bočno rame'() {
    assert.ok(by('arnold').p.includes('delt_lat'));
  },
  'slijeganje ramenima ne tvrdi da radi cijela leđa'() {
    const e = by('shrug');
    assert.deepEqual(e.p, ['traps']);
    assert.ok(e.s.includes('forearms'));
  },
  'hammer pregib ističe podlakticu uz biceps'() {
    const e = by('hammer');
    assert.deepEqual(e.p, ['biceps', 'forearms']);
  },
  'sjedeće podizanje na prste ostaje na listovima'() {
    assert.deepEqual(by('calf_seat').p, ['calves']);
  },
  'abdukcija ostaje na gluteusu u 2D prikazu'() {
    assert.deepEqual(by('abductor').p, ['glutes']);
  },
  'svaki mišićni ključ u EX_RAW postoji u MK'() {
    const m = html.match(/const MK=\{([\s\S]*?)\};/)[1];
    const keys = new Set([...m.matchAll(/(\w+):\s*\[/g)].map(x => x[1]));
    for (const e of ex) for (const k of [...e.p, ...e.s]) {
      assert.ok(keys.has(k), `${e.id}: nepoznat ključ "${k}"`);
    }
  },
};

let fail = 0;
for (const [name, fn] of Object.entries(tests)) {
  try { fn(); console.log(`  ok   ${name}`); }
  catch (err) { fail++; console.log(`  FAIL ${name}\n       ${err.message.split('\n')[0]}`); }
}
console.log(fail ? `\n${fail} od ${Object.keys(tests).length} testova pada` : `\nsvih ${Object.keys(tests).length} testova prolazi`);
process.exit(fail ? 1 : 0);
