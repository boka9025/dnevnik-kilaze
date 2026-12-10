// Uređivanje zahvaćenih mišića, za ugrađene i za vlastite vježbe.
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
const st = () => page.evaluate(() => JSON.parse(localStorage.getItem('dnevnik-kilaze-v1')));

const list = async name => {
  await page.locator('[data-a="tab"][data-k="exercises"]').click();
  const search = page.locator('.search input').first();
  await search.waitFor();
  await search.fill(name);
  await page.waitForTimeout(150);
};
/** Olovka iz popisa vježbi, onako kako korisnik ulazi u uređivanje. */
const editFromList = async name => {
  await list(name);
  await page.locator('.rowx .rowpen').first().click();
  await page.waitForSelector('#edHr');
};
const openDetail = async name => {
  await list(name);
  await page.locator('[data-a="quickMax"]').first().click();
  await page.locator('[data-a="openExFromSheet"]').click();
  await page.waitForSelector('[data-a="edEx"]');
};
const save = async () => {
  await page.locator('form[data-form="edEx"] button[type="submit"]').click();
  await page.waitForSelector('#edHr', { state: 'detached' });
};

test('svaki red u popisu vježbi ima olovku', async () => {
  await list('Pec deck');
  assert.equal(await page.locator('.rowx').count(), 1);
  assert.equal(await page.locator('.rowx .rowpen').count(), 1);
});

test('olovka otvara naziv i birač mišića i za ugrađenu vježbu', async () => {
  await editFromList('Pec deck');
  assert.equal(await page.locator('#edEn').count(), 1);
  assert.ok(await page.locator('.mchip').count() >= 33);
});

test('birač pokaže mišiće koji za tu vježbu trenutno vrijede', async () => {
  assert.equal(await chip('pect').getAttribute('data-st'), 'p');
  assert.equal(await chip('delt_ant').getAttribute('data-st'), 's');
  assert.equal(await chip('quads_vast').getAttribute('data-st'), '');
});

test('skupina i oprema se ne nude za ugrađenu vježbu', async () => {
  assert.equal(await page.locator('#edMuscle').count(), 0);
  assert.equal(await page.locator('#edEquip').count(), 0);
});

test('promjena mišića na ugrađenoj vježbi se sprema u S.musc', async () => {
  await chip('serratus').click();            // novi pomoćni: prvi dodir glavni...
  await chip('serratus').click();            // ...drugi pomoćni
  await save();
  const d = await st();
  assert.deepEqual(d.musc.pec_deck.p3, ['pect']);
  assert.ok(d.musc.pec_deck.s3.includes('serratus'));
  assert.ok(d.musc.pec_deck.s3.includes('delt_ant'));
});

test('detalj vježbe pokaže nove mišiće i crta 2D lik', async () => {
  await openDetail('Pec deck');
  const txt = await page.locator('.legend').first().textContent();
  assert.match(txt, /Prsa/);
  // Nazubljeni nema oblik na 2D liku, pa se u legendi ne pojavljuje.
  assert.ok(!/Nazubljeni/.test(txt), `legenda: ${txt}`);
  assert.equal(await page.locator('.content svg.bd').count(), 1, 'nema 2D lika');
  assert.equal(await page.locator('.content img.bdfig').count(), 0, 'još koristi staru sliku');
});

test('bez promjene se ne upisuje ništa, pa slika iz 3D modela ostaje', async () => {
  await editFromList('Bench Press');
  await save();
  const d = await st();
  assert.equal(d.musc.bench, undefined);
  await openDetail('Bench Press');
  assert.equal(await page.locator('.content img.bdfig').count(), 1);
});

test('„Vrati izvorno” vrati i naziv i mišiće', async () => {
  await editFromList('Pec deck');
  await page.locator('[data-a="edReset"]').click();
  await page.waitForSelector('#edHr', { state: 'detached' });
  const d = await st();
  assert.deepEqual(d.musc, {});
  await openDetail('Pec deck');
  assert.equal(await page.locator('.content img.bdfig').count(), 1, 'slika se nije vratila');
});

test('vlastita vježba uz to nudi skupinu i opremu', async () => {
  await editFromList('Sjedeći potisak Guliver');
  assert.equal(await page.locator('#edMuscle').inputValue(), 'Gluteus');
  await page.locator('#edMuscle').selectOption('Noge');
  await chip('quads_vast').click();
  await save();
  const c = (await st()).custom[0];
  assert.equal(c.id, 'ctest1');
  assert.equal(c.muscle, 'Noge');
  assert.ok(c.p3.includes('quads_vast'));
  assert.deepEqual(c.p.includes('quads'), true);
});

test('odabir preživi ponovno otvaranje aplikacije', async () => {
  await page.reload();
  await editFromList('Pec deck');
  await chip('rectus_abd').click();
  await save();
  await page.reload();
  await editFromList('Pec deck');
  assert.equal(await chip('rectus_abd').getAttribute('data-st'), 'p');
});

test('backup nosi vlastite mišiće', async () => {
  const d = await st();
  assert.ok(d.musc.pec_deck, 'nema zapisa u stanju');
  const json = await page.evaluate(() => {
    const S = JSON.parse(localStorage.getItem('dnevnik-kilaze-v1'));
    return Object.keys(S.musc);
  });
  assert.ok(json.includes('pec_deck'));
});

test('nema neuhvaćenih iznimaka', () => {
  assert.deepEqual(errors, []);
});

const fail = await run();
await br.close();
await srv.close();
process.exit(fail ? 1 : 0);
