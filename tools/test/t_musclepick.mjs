// Odabir mišića s 3D lika pri dodavanju vlastite vježbe.
// Pokretanje: node tools/test/t_musclepick.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { serve, browser, runner, ROOT } from './server.mjs';

const { test, run } = runner();
const html = readFileSync(join(ROOT, 'index.html'), 'utf8');

const srv = await serve(ROOT);
const br = await browser();
const page = await br.newPage({ viewport: { width: 390, height: 844 } });
const errors = [];
page.on('pageerror', e => errors.push(String(e)));
await page.addInitScript(() => {
  if (localStorage.getItem('dnevnik-kilaze-v1')) return;
  localStorage.setItem('dnevnik-kilaze-v1', JSON.stringify({
    routines: [], workouts: [], maxes: [], meas: [], bw: [], deleted: [], custom: [],
    settings: { rest: 90, sound: true, lang: 'hr' },
    seeded: true, active: null, metaAt: 1, activeAt: 0,
  }));
});
await page.goto(srv.url + '/index.html');

const openNew = async () => {
  await page.locator('[data-a="tab"][data-k="exercises"]').click();
  await page.locator('[data-a="newEx"]').click();
  await page.waitForSelector('#nxName');
};
const chip = k => page.locator(`.mchip[data-k="${k}"]`);
const custom = () => page.evaluate(() =>
  JSON.parse(localStorage.getItem('dnevnik-kilaze-v1')).custom);

test('svaki mišić 3D modela se nudi pri dodavanju vježbe', async () => {
  await openNew();
  const keys = [...html.match(/const M3K=\{[^]*?\n\};/)[0].matchAll(/(\w+):\s*\[/g)].map(m => m[1]);
  assert.ok(keys.length >= 33, `M3K ima ${keys.length} mišića`);
  for (const k of keys) {
    assert.equal(await chip(k).count(), 1, `mišić ${k} se ne nudi`);
  }
});

test('mišići su posloženi po dijelovima tijela', async () => {
  const heads = await page.locator('.mpick-h').allTextContents();
  assert.deepEqual(heads, ['Prsa', 'Ramena', 'Ruke', 'Leđa', 'Trbuh', 'Kukovi i noge']);
});

test('prvi dodir označi glavni, drugi pomoćni, treći makne', async () => {
  await chip('pect').click();
  assert.equal(await chip('pect').getAttribute('data-st'), 'p');
  await chip('pect').click();
  assert.equal(await chip('pect').getAttribute('data-st'), 's');
  await chip('pect').click();
  assert.equal(await chip('pect').getAttribute('data-st'), '');
});

test('odabir ne briše upisani naziv vježbe', async () => {
  await page.locator('#nxName').fill('Kosi potisak Guliver');
  await chip('pect').click();
  await chip('delt_ant').click();
  assert.equal(await page.locator('#nxName').inputValue(), 'Kosi potisak Guliver');
});

test('uz birač piše koliko je mišića odabrano', async () => {
  const txt = await page.locator('#nxMusSum').textContent();
  assert.match(txt, /Glavni: 2/, `piše: ${txt}`);
});

test('spremljena vježba nosi odabrane mišiće, i za 3D i za 2D lik', async () => {
  await chip('triceps').click();
  await chip('triceps').click();           // triceps kao pomoćni
  await page.locator('form[data-form="newEx"] button[type="submit"]').click();
  await page.waitForSelector('#nxName', { state: 'detached' });
  const c = await custom();
  assert.equal(c.length, 1);
  assert.equal(c[0].name, 'Kosi potisak Guliver');
  assert.deepEqual(c[0].p3.sort(), ['delt_ant', 'pect']);
  assert.deepEqual(c[0].s3, ['triceps']);
  assert.deepEqual(c[0].p.sort(), ['chest', 'delts']);
  assert.deepEqual(c[0].s, ['triceps']);
});

test('detalj vježbe pokaže te mišiće, bez napomene o skupini', async () => {
  const search = page.locator('.search input').first();
  await search.fill('Kosi potisak Guliver');
  await page.locator('[data-a="quickMax"]').first().click();
  await page.locator('[data-a="openExFromSheet"]').click();
  await page.waitForSelector('[data-a="renEx"]');
  const txt = await page.locator('.legend').first().textContent();
  assert.match(txt, /Prsa/);
  assert.match(txt, /Prednje rame/);
  assert.match(txt, /Triceps/);
});

test('crta se 2D lik, jer slike za tu kombinaciju nema unaprijed', async () => {
  assert.equal(await page.locator('.content svg.bd').count(), 1);
  assert.equal(await page.locator('.content img.bdfig').count(), 0);
});

test('3D prikaz uzme odabrane mišiće, bez „približno”', async () => {
  await page.locator('[data-a="open3d"]').click();
  await page.waitForSelector('#b3d canvas', { timeout: 60000 });
  const txt = await page.locator('#b3d').textContent();
  assert.match(txt, /Veliki prsni/);
  assert.ok(!/približno/i.test(txt), `piše: ${txt.slice(0, 200)}`);
  await page.locator('#b3d .b3-close').click();
});

test('vježba bez odabranih mišića i dalje uzme mišiće skupine', async () => {
  await page.locator('[data-a="tab"][data-k="exercises"]').click();
  await page.locator('[data-a="newEx"]').click();
  await page.waitForSelector('#nxName');
  await page.locator('#nxName').fill('Sprava bez mišića');
  await page.locator('#nxMuscle').selectOption('Gluteus');
  await page.locator('form[data-form="newEx"] button[type="submit"]').click();
  await page.waitForSelector('#nxName', { state: 'detached' });
  const c = (await custom()).find(x => x.name === 'Sprava bez mišića');
  assert.ok(c, 'vježba nije spremljena');
  assert.equal(c.p3, undefined);
  assert.equal(c.p, undefined);
});

test('nema neuhvaćenih iznimaka', () => {
  assert.deepEqual(errors, []);
});

const fail = await run();
await br.close();
await srv.close();
process.exit(fail ? 1 : 0);
