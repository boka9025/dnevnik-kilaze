// Zadatak 6: dodir na mišić, fokus kamere, strelice, prozirnost, kostur.
// Pokretanje: node tools/test/t_interact.mjs
import assert from 'node:assert/strict';
import { serve, browser, runner, ROOT } from './server.mjs';

const { test, run } = runner();
const srv = await serve(ROOT);
const br = await browser();
const page = await br.newPage({ viewport: { width: 390, height: 844 } });
const errors = [];
page.on('pageerror', e => errors.push(String(e)));

const open = (o) => page.evaluate(async (opts) => {
  if (!window.B3) window.B3 = await import('/m3d/body3d.js');
  await window.B3.open(opts);
  await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
}, o);

const names = {
  pect: ['Veliki prsni', 'Pectoralis major'],
  triceps: ['Triceps', 'Triceps brachii'],
  glutmed: ['Srednji i mali gluteus', 'Gluteus medius & minimus'],
  lats: ['Latissimus', 'Latissimus dorsi'],
  hams: ['Stražnja loža', 'Hamstrings'],
  erector: ['Ispravljači kralježnice', 'Erector spinae'],
  piri: ['Duboki rotatori kuka', 'Deep hip rotators'],
  glutmax: ['Veliki gluteus', 'Gluteus maximus'],
  rotator: ['Rotatorna manžeta', 'Rotator cuff'],
};

await page.goto(srv.url + '/index.html');

test('dodir na mišić ispiše njegov anatomski naziv i stranu', async () => {
  await open({ title: 'Bench Press', primary: ['pect'], secondary: ['triceps'], lang: 'hr', names });
  const pt = await page.evaluate(() => window.B3.__test.screenOf('pect'));
  assert.ok(pt, 'sidro prsnog mišića nije nađeno');
  await page.mouse.click(pt.x, pt.y);
  const txt = await page.locator('#b3d .b3-pick').textContent();
  assert.match(txt, /pectoralis major/i);
  assert.match(txt, /lijevo|desno/i);
});

test('povlačenje po modelu ne broji se kao dodir', async () => {
  await page.evaluate(() => window.B3.__test.clearPick());
  const pt = await page.evaluate(() => window.B3.__test.screenOf('pect'));
  await page.mouse.move(pt.x, pt.y);
  await page.mouse.down();
  await page.mouse.move(pt.x + 70, pt.y + 50, { steps: 8 });
  await page.mouse.up();
  assert.equal(await page.locator('#b3d .b3-pick').count(), 0);
});

test('ispod modela su gumbi za glavne i pomoćne mišiće', async () => {
  const labels = await page.locator('#b3d .b3-mus button').allTextContents();
  assert.deepEqual(labels, ['Veliki prsni', 'Triceps']);
  assert.equal(await page.locator('#b3d .b3-mus button.main').count(), 1);
});

test('klik na gumb mišića pomakne fokus kamere na njega', async () => {
  const before = await page.evaluate(() => window.B3.__test.camera());
  await page.locator('#b3d .b3-mus button', { hasText: 'Veliki prsni' }).click();
  await page.waitForTimeout(900);
  const after = await page.evaluate(() => window.B3.__test.camera());
  const moved = Math.hypot(after.pos[0] - before.pos[0], after.pos[1] - before.pos[1], after.pos[2] - before.pos[2]);
  assert.ok(moved > 0.05, `kamera se pomaknula samo ${moved.toFixed(3)}`);
  const anchor = await page.evaluate(() => window.B3.__test.anchor('pect'));
  const d = Math.hypot(after.target[0] - anchor[0], after.target[1] - anchor[1], after.target[2] - anchor[2]);
  assert.ok(d < 0.02, `cilj kamere je ${d.toFixed(3)} od sidra mišića`);
});

test('gumb pogleda vraća cijelo tijelo', async () => {
  await page.locator('#b3d [data-view="front"]').click();
  await page.waitForTimeout(900);
  const c = await page.evaluate(() => window.B3.__test.camera());
  assert.ok(Math.hypot(c.target[0], c.target[1], c.target[2]) < 0.02, 'cilj se nije vratio u središte');
});

test('svaki istaknuti mišić ima svoju oznaku', async () => {
  await open({ title: 'Deadlift', primary: ['erector', 'glutmax', 'hams'], secondary: ['lats', 'triceps'], lang: 'hr', names });
  await page.waitForTimeout(300);
  assert.equal(await page.locator('#b3d .b3-lbl').count(), 5);
});

test('oznake glavnih mišića su istaknutije od pomoćnih', async () => {
  assert.equal(await page.locator('#b3d .b3-lbl.main').count(), 3);
});

test('oznake se međusobno ne preklapaju', async () => {
  const boxes = await page.locator('#b3d .b3-lbl').evaluateAll(els =>
    els.map(e => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; }));
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const [a, b] = [boxes[i], boxes[j]];
      const over = a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
      assert.ok(!over, `oznake ${i} i ${j} se preklapaju`);
    }
  }
});

test('oznake stoje uz oba ruba', async () => {
  const sides = await page.locator('#b3d .b3-lbl').evaluateAll(els =>
    els.map(e => e.dataset.side));
  assert.ok(sides.includes('l') && sides.includes('r'), `strane: ${sides.join(',')}`);
});

test('klik na oznaku fokusira taj mišić', async () => {
  await page.locator('#b3d .b3-lbl').first().click();
  await page.waitForTimeout(900);
  const c = await page.evaluate(() => window.B3.__test.camera());
  assert.ok(Math.hypot(c.target[0], c.target[1], c.target[2]) > 0.02, 'cilj je ostao u središtu');
});

test('prozirnost ostalih i kostur su uključeni čim se prikaz otvori', async () => {
  await open({ title: 'Bench Press', primary: ['pect'], secondary: ['triceps'], lang: 'hr', names });
  assert.equal(await page.evaluate(() => window.B3.__test.ghost()), true, 'prozirnost');
  assert.equal(await page.evaluate(() => window.B3.__test.bonesVisible()), true, 'kostur');
  assert.equal(await page.locator('#b3d [data-act="ghost"]').getAttribute('aria-pressed'), 'true');
  assert.equal(await page.locator('#b3d [data-act="bones"]').getAttribute('aria-pressed'), 'true');
});

test('isto vrijedi i za vježbu s dubokim mišićem', async () => {
  await open({ title: 'Hip Abduction', primary: ['glutmed', 'glutmax'], secondary: ['piri'], lang: 'hr', names });
  assert.equal(await page.evaluate(() => window.B3.__test.ghost()), true);
  assert.equal(await page.evaluate(() => window.B3.__test.bonesVisible()), true);
});

test('gumb Prozirni ostali isključuje i vraća prozirnost', async () => {
  await page.locator('#b3d [data-act="ghost"]').click();
  assert.equal(await page.evaluate(() => window.B3.__test.ghost()), false);
  await page.locator('#b3d [data-act="ghost"]').click();
  assert.equal(await page.evaluate(() => window.B3.__test.ghost()), true);
});

test('gumb Kostur skriva i vraća kosti', async () => {
  await page.locator('#b3d [data-act="bones"]').click();
  assert.equal(await page.evaluate(() => window.B3.__test.bonesVisible()), false);
  await page.locator('#b3d [data-act="bones"]').click();
  assert.equal(await page.evaluate(() => window.B3.__test.bonesVisible()), true);
});

test('crte od oznaka do mišića nisu odrezane', async () => {
  const r = await page.evaluate(() => {
    const svg = document.querySelector('#b3d .b3-svg').getBoundingClientRect();
    const st = document.querySelector('#b3d .b3-stage').getBoundingClientRect();
    return { sw: svg.width, sh: svg.height, tw: st.width, th: st.height };
  });
  assert.equal(Math.round(r.sw), Math.round(r.tw), `širina crteža ${r.sw}, prikaza ${r.tw}`);
  assert.equal(Math.round(r.sh), Math.round(r.th), `visina crteža ${r.sh}, prikaza ${r.th}`);
});

test('nema neuhvaćenih iznimaka', () => {
  assert.deepEqual(errors, []);
});

const fail = await run();
await br.close();
await srv.close();
process.exit(fail ? 1 : 0);
