// Uređivanje postojeće vlastite vježbe: skupina, oprema i mišići.
// Pokretanje: node tools/test/t_edex.mjs
import assert from 'node:assert/strict';
import { serve, browser, runner, ROOT } from './server.mjs';

const { test, run } = runner();

const srv = await serve(ROOT);
const br = await browser();
const page = await br.newPage({ viewport: { width: 390, height: 844 } });
const errors = [];
page.on('pageerror', e => errors.push(String(e)));
await page.addInitScript(() => {
  if (localStorage.getItem('dnevnik-kilaze-v1')) return;
  localStorage.setItem('dnevnik-kilaze-v1', JSON.stringify({
    routines: [], workouts: [], maxes: [], meas: [], bw: [], deleted: [],
    custom: [{ id: 'ctest1', name: 'Sjedeći potisak Guliver', muscle: 'Gluteus', equip: 'Sprava', type: 'w' }],
    settings: { rest: 90, sound: true, lang: 'hr' },
    seeded: true, active: null, metaAt: 1, activeAt: 0,
  }));
});
await page.goto(srv.url + '/index.html');

const chip = k => page.locator(`.mchip[data-k="${k}"]`);
const one = () => page.evaluate(() =>
  JSON.parse(localStorage.getItem('dnevnik-kilaze-v1')).custom[0]);

const openDetail = async () => {
  await page.locator('[data-a="tab"][data-k="exercises"]').click();
  const search = page.locator('.search input').first();
  await search.fill('Sjedeći potisak Guliver');
  await page.locator('[data-a="quickMax"]').first().click();
  await page.locator('[data-a="openExFromSheet"]').click();
  await page.waitForSelector('[data-a="renEx"]');
};
const openEdit = async () => {
  await openDetail();
  await page.locator('[data-a="edEx"]').click();
  await page.waitForSelector('#edMuscle');
};

test('detalj vlastite vježbe nudi uređivanje', async () => {
  await openDetail();
  assert.equal(await page.locator('[data-a="edEx"]').count(), 1);
});

test('ugrađena vježba se ne može uređivati, samo preimenovati', async () => {
  await page.locator('[data-a="tab"][data-k="exercises"]').click();
  const search = page.locator('.search input').first();
  await search.fill('Bench');
  await page.locator('[data-a="quickMax"]').first().click();
  await page.locator('[data-a="openExFromSheet"]').click();
  await page.waitForSelector('[data-a="renEx"]');
  assert.equal(await page.locator('[data-a="edEx"]').count(), 0);
});

test('obrazac pokaže trenutnu skupinu i opremu', async () => {
  await openEdit();
  assert.equal(await page.locator('#edMuscle').inputValue(), 'Gluteus');
  assert.equal(await page.locator('#edEquip').inputValue(), 'Sprava');
});

test('birač nudi sve mišiće 3D lika', async () => {
  assert.ok(await page.locator('.mchip').count() >= 33);
  assert.equal(await chip('quads_vast').count(), 1);
});

test('promjena skupine, opreme i mišića se sprema', async () => {
  await page.locator('#edMuscle').selectOption('Noge');
  await page.locator('#edEquip').selectOption('Sprava');
  await chip('quads_vast').click();
  await chip('glutmax').click();
  await chip('glutmax').click();            // gluteus kao pomoćni
  await page.locator('form[data-form="edEx"] button[type="submit"]').click();
  await page.waitForSelector('#edMuscle', { state: 'detached' });
  const c = await one();
  assert.equal(c.muscle, 'Noge');
  assert.deepEqual(c.p3, ['quads_vast']);
  assert.deepEqual(c.s3, ['glutmax']);
  assert.deepEqual(c.p, ['quads']);
  assert.deepEqual(c.s, ['glutes']);
});

test('naziv i id ostaju isti', async () => {
  const c = await one();
  assert.equal(c.id, 'ctest1');
  assert.equal(c.name, 'Sjedeći potisak Guliver');
});

test('detalj pokaže nove mišiće', async () => {
  await openDetail();
  const txt = await page.locator('.legend').first().textContent();
  assert.match(txt, /Kvadriceps/);
  assert.match(txt, /Gluteus/);
});

test('odabrani mišići se pamte kad se obrazac otvori ponovno', async () => {
  await openEdit();
  assert.equal(await chip('quads_vast').getAttribute('data-st'), 'p');
  assert.equal(await chip('glutmax').getAttribute('data-st'), 's');
  const txt = await page.locator('#nxMusSum').textContent();
  assert.match(txt, /Glavni: 1/);
});

test('„Vrati tipične mišiće skupine” ih makne', async () => {
  await page.locator('[data-a="edMusClear"]').click();
  await page.waitForSelector('[data-a="edMusClear"]', { state: 'detached' });
  assert.equal(await chip('quads_vast').getAttribute('data-st'), '');
  await page.locator('form[data-form="edEx"] button[type="submit"]').click();
  await page.waitForSelector('#edMuscle', { state: 'detached' });
  const c = await one();
  assert.equal(c.p3, undefined);
  assert.equal(c.s3, undefined);
  assert.equal(c.p, undefined);
  assert.equal(c.s, undefined);
});

test('nema neuhvaćenih iznimaka', () => {
  assert.deepEqual(errors, []);
});

const fail = await run();
await br.close();
await srv.close();
process.exit(fail ? 1 : 0);
