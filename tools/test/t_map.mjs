// Zadatak 7a: tablica mišića po vježbi (M3K, EX3D, GRP3D, mus3d).
// Pokretanje: node tools/test/t_map.mjs
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const html = readFileSync('index.html', 'utf8');

// Izvuci i izvrši samo dijelove skripte koji su čiste tablice.
const grab = (re, what) => {
  const m = html.match(re);
  assert.ok(m, `${what} nije pronađen u index.html`);
  return m[0];
};
const src = [
  grab(/const MK=\{[\s\S]*?\};/, 'MK'),
  grab(/const M3K=\{[\s\S]*?\n\};/, 'M3K'),
  'const sp=x=>x?x.split(",").filter(Boolean):[];',
  grab(/const EX3D_RAW=`[\s\S]*?`;/, 'EX3D_RAW'),
  grab(/const EX3D=Object\.fromEntries\(.*/, 'EX3D'),
  grab(/const GRP3D=\{[\s\S]*?\n\};/, 'GRP3D'),
  grab(/const EX_RAW=`[\s\S]*?`;/, 'EX_RAW'),
  grab(/function mus3d\([\s\S]*?\n\}/, 'mus3d'),
  'return {MK,M3K,EX3D,GRP3D,EX_RAW,mus3d};',
].join('\n');
const { MK, M3K, EX3D, GRP3D, EX_RAW, mus3d } = new Function(src)();

const ex = EX_RAW.split('\n').map(l => {
  const [id, name, en, muscle, equip, type, p, s] = l.split('|');
  return { id, name, en, muscle, equip, type, p: (p || '').split(',').filter(Boolean), s: (s || '').split(',').filter(Boolean) };
});

const tests = {
  'svaka vježba iz EX_RAW ima zapis u EX3D'() {
    const missing = ex.filter(e => !EX3D[e.id]).map(e => e.id);
    assert.deepEqual(missing, [], `fali: ${missing.join(', ')}`);
  },
  'EX3D nema zapis za nepostojeću vježbu'() {
    const ids = new Set(ex.map(e => e.id));
    const extra = Object.keys(EX3D).filter(k => !ids.has(k));
    assert.deepEqual(extra, []);
  },
  'svaki ključ u EX3D postoji u M3K'() {
    for (const [id, m] of Object.entries(EX3D)) {
      for (const k of [...m.p, ...(m.s || [])]) assert.ok(M3K[k], `${id}: nepoznata grupa "${k}"`);
    }
  },
  'svaki ključ u GRP3D postoji u M3K'() {
    for (const [g, m] of Object.entries(GRP3D)) {
      for (const k of [...m.p, ...(m.s || [])]) assert.ok(M3K[k], `${g}: nepoznata grupa "${k}"`);
    }
  },
  'svaka vježba ima barem jedan glavni mišić'() {
    for (const [id, m] of Object.entries(EX3D)) assert.ok(m.p.length > 0, `${id} nema glavnih mišića`);
  },
  'mišić nije istodobno glavni i pomoćni'() {
    for (const [id, m] of Object.entries(EX3D)) {
      const dup = (m.s || []).filter(k => m.p.includes(k));
      assert.deepEqual(dup, [], `${id}: ${dup.join(', ')} je i glavni i pomoćni`);
    }
  },
  'svaka skupina vježbi ima zapis u GRP3D'() {
    const groups = [...new Set(ex.map(e => e.muscle))];
    for (const g of groups) assert.ok(GRP3D[g], `skupina "${g}" nema zapis`);
  },
  'M3K ima hrvatski i engleski naziv za svaku grupu'() {
    for (const [k, v] of Object.entries(M3K)) {
      assert.equal(v.length, 2, `${k}: očekivana dva naziva`);
      assert.ok(v[0] && v[1], `${k}: prazan naziv`);
    }
  },
  'odručenje ističe bočno rame'() {
    assert.ok(EX3D.lat_raise.p.includes('delt_lat'));
    assert.ok(!EX3D.lat_raise.p.includes('delt_ant'));
  },
  'abdukcija ističe srednji gluteus'() {
    assert.ok(EX3D.abductor.p.includes('glutmed'));
  },
  'sjedeći pregib nogu ne ističe list'() {
    assert.ok(EX3D.seat_curl.p.includes('hams'));
    assert.ok(!EX3D.seat_curl.p.includes('soleus'));
  },
  'sjedeće podizanje na prste izolira soleus'() {
    assert.deepEqual(EX3D.calf_seat.p, ['soleus']);
    assert.ok(EX3D.calf_seat.s.includes('gastro'));
  },
  'plank ističe poprečni trbušni'() {
    assert.ok(EX3D.plank.p.includes('transversus'));
  },
  'mrtvo dizanje ističe ispravljače kralježnice'() {
    assert.ok(EX3D.deadlift.p.includes('erector'));
    assert.ok(EX3D.deadlift.s.includes('ql'));
  },
  'hammer pregib ističe brachialis'() {
    assert.ok(EX3D.hammer.p.includes('brachialis'));
  },
  'mus3d vraća upisane mišiće za ugrađenu vježbu'() {
    const r = mus3d({ id: 'bench', muscle: 'Prsa' });
    assert.deepEqual(r.p, EX3D.bench.p);
    assert.ok(!r.approx);
  },
  'mus3d pada na skupinu za vlastitu vježbu'() {
    const r = mus3d({ id: 'cmwhuwpjuz9ai3', muscle: 'Leđa' });
    assert.deepEqual(r.p, GRP3D['Leđa'].p);
    assert.equal(r.approx, true);
  },
  'tipfeler u tablici se tiho izostavi, prikaz se ne ruši'() {
    // Ista tablica, ali s izmišljenim ključem dopisanim uz prsa.
    const patched = src.replace('const EX3D_RAW=`bench|pect,delt_ant|triceps,serratus',
      'const EX3D_RAW=`bench|pect,delt_ant,pecc|triceps,serratus,tricepss');
    const m = new Function(patched)().mus3d({ id: 'bench', muscle: 'Prsa' });
    assert.deepEqual(m.p, ['pect', 'delt_ant']);
    assert.deepEqual(m.s, ['triceps', 'serratus']);
  },
  'mus3d preživi nepoznatu skupinu'() {
    const r = mus3d({ id: 'cxyz', muscle: 'Nepostojeća' });
    assert.ok(Array.isArray(r.p));
    assert.ok(Array.isArray(r.s));
  },
};

let fail = 0;
for (const [name, fn] of Object.entries(tests)) {
  try { fn(); console.log(`  ok   ${name}`); }
  catch (err) { fail++; console.log(`  FAIL ${name}\n       ${err.message.split('\n')[0]}`); }
}
console.log(fail ? `\n${fail} od ${Object.keys(tests).length} testova pada` : `\nsvih ${Object.keys(tests).length} testova prolazi`);
process.exit(fail ? 1 : 0);
