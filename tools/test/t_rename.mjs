// Preimenovanje vježbe unutar aplikacije: naziv se mijenja, id i podaci ostaju.
// Pokretanje: node tools/test/t_rename.mjs
import assert from 'node:assert/strict';
import { serve, browser, runner, ROOT } from './server.mjs';

const { test, run } = runner();
const srv = await serve(ROOT);
const br = await browser();
const page = await br.newPage({ viewport: { width: 390, height: 844 } });
const errors = [];
page.on('pageerror', e => errors.push(String(e)));

// Jedan upisani maksimum na ugrađenoj vježbi i jedna vlastita vježba.
// Postavi se samo prvi put, da se nakon reloada vidi što je aplikacija spremila.
await page.addInitScript(() => {
  if (localStorage.getItem('dnevnik-kilaze-v1')) return;
  localStorage.setItem('dnevnik-kilaze-v1', JSON.stringify({
    routines: [], workouts: [], meas: [], bw: [], deleted: [],
    maxes: [{ id: 'x1', exId: 'pec_deck', d: Date.now(), kg: 50, reps: 8 }],
    custom: [{ id: 'ctest1', name: 'Upper back guliver', muscle: 'Leđa', equip: 'Sprava', type: 'w' }],
    settings: { rest: 90, sound: true, lang: 'hr' },
    seeded: true, active: null, metaAt: 1, activeAt: 0,
  }));
});
await page.goto(srv.url + '/index.html');

/** Dođi do detalja vježbe onako kako korisnik dolazi: popis -> vježba -> napredak. */
async function openEx(name) {
  await page.locator('[data-a="tab"][data-k="exercises"]').click();
  const search = page.locator('.search input').first();
  await search.waitFor();
  await search.fill('');
  await search.fill(name);
  await page.locator('[data-a="quickMax"]').first().click();
  await page.locator('[data-a="openExFromSheet"]').click();
  await page.waitForSelector('[data-a="renEx"]');
}

async function rename(hr, en) {
  await page.locator('[data-a="renEx"]').click();
  await page.waitForSelector('#rnHr');
  await page.locator('#rnHr').fill(hr);
  await page.locator('#rnEn').fill(en);
  await page.locator('form[data-form="ren"] button[type="submit"]').click();
  await page.waitForSelector('#rnHr', { state: 'detached' });
}

const stateNames = () => page.evaluate(() =>
  JSON.parse(localStorage.getItem('dnevnik-kilaze-v1')).names || {});

test('detalj vježbe ima gumb za preimenovanje', async () => {
  await openEx('Pec deck');
  assert.equal(await page.locator('[data-a="renEx"]').count(), 1);
});

test('novi naziv se vidi u naslovu vježbe', async () => {
  await rename('Razvlačenje prsa (Technogym)', 'Chest Fly (Technogym)');
  assert.match(await page.locator('.content, header h1').first().textContent(), /Technogym/);
  assert.match(await page.locator('header h1').textContent(), /Razvlačenje prsa \(Technogym\)/);
});

test('id ostaje isti, pa upisani maksimum ostaje na vježbi', async () => {
  const st = await page.evaluate(() => JSON.parse(localStorage.getItem('dnevnik-kilaze-v1')));
  assert.equal(st.maxes.length, 1);
  assert.equal(st.maxes[0].exId, 'pec_deck');
  assert.deepEqual(await stateNames(), {
    pec_deck: { hr: 'Razvlačenje prsa (Technogym)', en: 'Chest Fly (Technogym)' },
  });
});

test('vježba se nađe u popisu po novom nazivu', async () => {
  await page.locator('[data-a="tab"][data-k="exercises"]').click();
  const search = page.locator('.search input').first();
  await search.fill('Technogym');
  await page.waitForTimeout(150);
  assert.match(await page.locator('.list').first().textContent(), /Razvlačenje prsa \(Technogym\)/);
});

test('naziv preživi ponovno otvaranje aplikacije', async () => {
  await page.reload();
  await page.locator('[data-a="tab"][data-k="exercises"]').click();
  const search = page.locator('.search input').first();
  await search.waitFor();
  await search.fill('Technogym');
  await page.waitForTimeout(150);
  assert.match(await page.locator('.list').first().textContent(), /Technogym/);
});

test('engleski naziv se vidi kad je sučelje na engleskom', async () => {
  await page.evaluate(() => {
    const k = 'dnevnik-kilaze-v1';
    const d = JSON.parse(localStorage.getItem(k));
    d.settings.lang = 'en';
    localStorage.setItem(k, JSON.stringify(d));
  });
  await page.reload();
  await page.locator('[data-a="tab"][data-k="exercises"]').click();
  const search = page.locator('.search input').first();
  await search.waitFor();
  await search.fill('Technogym');
  await page.waitForTimeout(150);
  assert.match(await page.locator('.list').first().textContent(), /Chest Fly \(Technogym\)/);
  await page.evaluate(() => {
    const k = 'dnevnik-kilaze-v1';
    const d = JSON.parse(localStorage.getItem(k));
    d.settings.lang = 'hr';
    localStorage.setItem(k, JSON.stringify(d));
  });
  await page.reload();
});

test('gumb vraća izvorni naziv', async () => {
  await openEx('Technogym');
  await page.locator('[data-a="renEx"]').click();
  await page.waitForSelector('[data-a="renReset"]');
  await page.locator('[data-a="renReset"]').click();
  await page.waitForSelector('#rnHr', { state: 'detached' });
  assert.deepEqual(await stateNames(), {});
  await page.locator('[data-a="tab"][data-k="exercises"]').click();
  const search = page.locator('.search input').first();
  await search.fill('Pec deck');
  await page.waitForTimeout(150);
  assert.match(await page.locator('.list').first().textContent(), /Pec deck/);
});

test('vlastita vježba se preimenuje u samom zapisu', async () => {
  await openEx('Upper back guliver');
  await rename('Veslanje za gornja leđa', 'Upper back row (Gulliver)');
  const st = await page.evaluate(() => JSON.parse(localStorage.getItem('dnevnik-kilaze-v1')));
  assert.equal(st.custom[0].id, 'ctest1');
  assert.equal(st.custom[0].name, 'Veslanje za gornja leđa');
  assert.equal(st.custom[0].en, 'Upper back row (Gulliver)');
  assert.deepEqual(st.names || {}, {});
});

test('prazan naziv se ne sprema', async () => {
  await openEx('Veslanje za gornja leđa');
  await page.locator('[data-a="renEx"]').click();
  await page.waitForSelector('#rnHr');
  await page.locator('#rnHr').fill('');
  await page.locator('#rnEn').fill('');
  await page.locator('form[data-form="ren"] button[type="submit"]').click();
  await page.waitForTimeout(150);
  assert.equal(await page.locator('#rnHr').count(), 1, 'obrazac ostaje otvoren');
  await page.locator('form[data-form="ren"] [data-a="closeSheet"]').click();
});

test('nema neuhvaćenih iznimaka', () => {
  assert.deepEqual(errors, []);
});

const fail = await run();
await br.close();
await srv.close();
process.exit(fail ? 1 : 0);
