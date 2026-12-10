// Zadatak 8: ispravci postojećeg 2D prikaza.
// Pokretanje: node tools/test/t_2dfix.mjs
import { readFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { figKeys } from '../m3d/figkeys.mjs';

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
  'sprava za primicanje nogu radi samo primicače'() {
    // ExRx, Lever Seated Hip Adduction: target primicači, sinergisti pectineus i gracilis.
    assert.deepEqual(by('adductor').p, ['adductors']);
    assert.deepEqual(by('adductor').s, []);
  },
  'potisci iznad glave rade i prednje i bočno rame'() {
    for (const id of ['ohp', 'db_press', 'machine_sp', 'iso_sp', 'seated_bb_press', 'push_press', 'smith_sp']) {
      assert.deepEqual(by(id).p, ['delts', 'delt_lat'], id);
    }
  },
  'povlačenja i veslanja uključuju romboide'() {
    for (const id of ['lat_pd', 'pullup', 'chinup', 'bb_row', 'db_row', 'cable_row', 'tbar_row',
      'pendlay', 'meadows', 'rev_pulldown', 'sa_pulldown', 'assisted_pullup', 'iso_row',
      'high_row', 'iso_front_pd', 'chest_sup_row', 'tbar_row_m', 'rear_delt_row']) {
      const e = by(id);
      assert.ok([...e.p, ...e.s].includes('rhomboids'), `${id} bez romboida`);
    }
  },
  'čučnjevi i pressovi za noge uključuju primicače'() {
    for (const id of ['squat', 'front_squat', 'leg_press', 'hack', 'goblet', 'bulgarian', 'lunge',
      'bb_lunge', 'bb_bulgarian', 'smith_bulgarian', 'smith_squat', 'sumo', 'rev_hack',
      'pendulum', 'belt_squat', 'sl_leg_press', 'deadlift']) {
      const e = by(id);
      assert.ok([...e.p, ...e.s].includes('adductors'), `${id} bez primicača`);
    }
  },
  'stražnje rame ide s romboidima, ne s bicepsom kao glavnim'() {
    for (const id of ['rear_delt', 'rev_fly_db', 'cable_rear_fly', 'face_pull', 'rear_delt_row']) {
      const e = by(id);
      assert.ok(e.p.includes('rdelt'), `${id}: stražnje rame je primarno`);
      assert.ok([...e.p, ...e.s].includes('rhomboids'), `${id} bez romboida`);
    }
  },
  'nijedan mišić nije i primaran i sekundaran'() {
    for (const e of ex) {
      const dup = e.s.filter(k => e.p.includes(k));
      assert.deepEqual(dup, [], `${e.id}: ${dup.join(',')}`);
    }
  },
  'nema ponovljenog ključa u istom popisu'() {
    for (const e of ex) {
      assert.equal(new Set(e.p).size, e.p.length, `${e.id}: ponovljen primarni`);
      assert.equal(new Set(e.s).size, e.s.length, `${e.id}: ponovljen sekundarni`);
    }
  },
  'svaka vježba ima redak i u 3D tablici'() {
    const m = html.match(/const EX3D_RAW=`([\s\S]*?)`;/);
    assert.ok(m, 'EX3D_RAW nije pronađen');
    const rows = new Map(m[1].split('\n').map(l => {
      const [id, p, s] = l.split('|');
      return [id, { p: (p || '').split(',').filter(Boolean), s: (s || '').split(',').filter(Boolean) }];
    }));
    const keys = new Set([...html.match(/const M3K=\{([\s\S]*?)\n\};/)[1].matchAll(/(\w+):\s*\[/g)].map(x => x[1]));
    for (const e of ex) {
      const r = rows.get(e.id);
      assert.ok(r, `${e.id} nema redak u EX3D_RAW`);
      assert.ok(r.p.length, `${e.id}: 3D bez glavnog mišića`);
      for (const k of [...r.p, ...r.s]) assert.ok(keys.has(k), `${e.id}: nepoznat 3D ključ "${k}"`);
      assert.deepEqual(r.s.filter(k => r.p.includes(k)), [], `${e.id}: 3D mišić je i glavni i pomoćni`);
    }
  },
  'slike likova ne ispuštaju nijedan mišić modela'() {
    // Regex koji je hvatao samo prvi ključ u retku ispuštao je 14 mišića,
    // pa su npr. pregib nogu i odručenje ostajali bez istaknutog mišića.
    const { figs, map } = figKeys();
    const m3k = [...html.match(/const M3K=\{[^]*?\n\};/)[0].matchAll(/(\w+):\s*\[/g)].map(m => m[1]);
    const used = new Set();
    for (const f of figs) {
      assert.ok(f.primary.length, `slika ${f.file} nema nijedan glavni mišić`);
      for (const k of [...f.primary, ...f.secondary]) used.add(k);
    }
    for (const id of ex.map(e => e.id)) assert.ok(map[id], `${id} nema sliku`);
    const lost = m3k.filter(k => !used.has(k));
    assert.deepEqual(lost, [], 'mišići koji nigdje ne dolaze do slike');
  },
  'strana lika prati prvi glavni mišić'() {
    const { figs, map } = figKeys();
    const back = f => figs.find(x => x.file === f);
    assert.equal(back(map['leg_curl']).view, 'back', 'pregib nogu se vidi straga');
    assert.equal(back(map['lat_raise']).primary[0], 'delt_lat', 'odručenje ističe bočno rame');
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
