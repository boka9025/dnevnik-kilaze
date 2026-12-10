// Zadatak 7b: gumb 3D u detalju vježbe i odgođeno učitavanje modela.
// Pokretanje: node tools/test/t_button.mjs
import assert from 'node:assert/strict';
import { serve, browser, runner, ROOT } from './server.mjs';

const { test, run } = runner();
const srv = await serve(ROOT);
const br = await browser();
const page = await br.newPage({ viewport: { width: 390, height: 844 } });
const errors = [];
page.on('pageerror', e => errors.push(String(e)));
// Vlastita vježba bez upisanih mišića, kakve korisnik ima u svom backupu.
await page.addInitScript(() => {
  localStorage.setItem('dnevnik-kilaze-v1', JSON.stringify({
    routines: [], workouts: [], maxes: [], meas: [], bw: [], deleted: [],
    custom: [{ id: 'ctest1', name: 'Upper back guliver', muscle: 'Leđa', equip: 'Sprava', type: 'w' }],
    settings: { rest: 90, sound: true, lang: 'hr' },
    seeded: true, active: null, metaAt: 1, activeAt: 0,
  }));
});
await page.goto(srv.url + '/index.html');

/** Dođi do detalja vježbe onako kako korisnik dolazi: popis -> vježba -> napredak. */
async function openEx(name) {
  if (await page.locator('#b3d').count()) await page.locator('#b3d .b3-close').click();
  await page.locator('[data-a="tab"][data-k="exercises"]').click();
  const search = page.locator('.search input').first();
  await search.waitFor();
  await search.fill('');
  await search.fill(name);
  await page.locator('[data-a="quickMax"]').first().click();
  await page.locator('[data-a="openExFromSheet"]').click();
  await page.waitForSelector('[data-a="quickMax"][data-id]');
}

test('detalj vježbe ima gumb 3D', async () => {
  await openEx('Bench Press (Barbell)');
  assert.equal(await page.locator('[data-a="open3d"]').count(), 1);
});

test('gumb izgleda kao gumb, preko cijele širine', async () => {
  const b = page.locator('[data-a="open3d"]');
  const r = await b.boundingBox();
  assert.ok(r.width > 280, `širina gumba: ${r.width}px`);
  assert.ok(r.height >= 40, `visina gumba: ${r.height}px`);
  const bg = await b.evaluate(e => getComputedStyle(e).backgroundColor);
  assert.notEqual(bg, 'rgba(0, 0, 0, 0)', 'gumb nema podlogu, izgleda kao tekst');
});

test('prije pritiska gumba model nije dohvaćen', () => {
  const n = srv.hits.filter(u => u.startsWith('/m3d/')).length;
  assert.equal(n, 0, `dohvaćeno iz m3d/: ${srv.hits.filter(u => u.startsWith('/m3d/')).join(', ')}`);
});

test('pritisak na 3D otvori prikaz s nazivom vježbe', async () => {
  await page.locator('[data-a="open3d"]').click();
  await page.waitForSelector('#b3d canvas', { timeout: 20000 });
  const t = await page.locator('#b3d .b3-title').textContent();
  assert.match(t, /bench press/i);
});

test('model je dohvaćen točno jednom', () => {
  const n = srv.hits.filter(u => u === '/m3d/body.bin').length;
  assert.equal(n, 1);
});

test('istaknuti su mišići iz tablice, s hrvatskim nazivima', async () => {
  const btns = await page.locator('#b3d .b3-mus button').allTextContents();
  assert.ok(btns.includes('Veliki prsni'), btns.join(', '));
  assert.ok(btns.includes('Prednje rame'), btns.join(', '));
});

test('zatvaranje vraća na detalj vježbe', async () => {
  await page.locator('#b3d .b3-close').click();
  assert.equal(await page.locator('#b3d').count(), 0);
  assert.equal(await page.locator('[data-a="open3d"]').count(), 1);
});

test('drugo otvaranje ne dohvaća model ponovno', async () => {
  await page.locator('[data-a="open3d"]').click();
  await page.waitForSelector('#b3d canvas');
  assert.equal(srv.hits.filter(u => u === '/m3d/body.bin').length, 1);
  await page.locator('#b3d .b3-close').click();
});

test('vježba za leđa počinje pogledom straga', async () => {
  await openEx('Pull-Up');
  await page.locator('[data-a="open3d"]').click();
  await page.waitForSelector('#b3d canvas');
  const v = await page.evaluate(() => window.Body3D.__test.view());
  assert.equal(v, 'back');
  await page.locator('#b3d .b3-close').click();
});

test('vlastita vježba bez mišića dobije mišiće svoje skupine, uz napomenu', async () => {
  await openEx('Upper back guliver');
  await page.locator('[data-a="open3d"]').click();
  await page.waitForSelector('#b3d canvas');
  const btns = await page.locator('#b3d .b3-mus button').allTextContents();
  assert.ok(btns.includes('Latissimus'), btns.join(', '));
  const note = await page.locator('#b3d .b3-note').textContent();
  assert.match(note, /približno/i);
  await page.locator('#b3d .b3-close').click();
});

test('na engleskom su nazivi mišića engleski', async () => {
  await page.locator('[data-a="tab"][data-k="me"]').click();
  await page.locator('[data-a="lang"][data-k="en"]').first().click();
  await openEx('Bench Press (Barbell)');
  await page.locator('[data-a="open3d"]').click();
  await page.waitForSelector('#b3d canvas');
  const btns = await page.locator('#b3d .b3-mus button').allTextContents();
  assert.ok(btns.includes('Pectoralis major'), btns.join(', '));
  await page.locator('#b3d .b3-close').click();
  await page.locator('[data-a="tab"][data-k="me"]').click();
  await page.locator('[data-a="lang"][data-k="hr"]').first().click();
});

test('otvaranje 3D-a ne dira spremljene podatke', async () => {
  const before = await page.evaluate(() => localStorage.getItem('dnevnik-kilaze-v1'));
  await openEx('Squat (Barbell)');
  await page.locator('[data-a="open3d"]').click();
  await page.waitForSelector('#b3d canvas');
  await page.locator('#b3d .b3-close').click();
  const after = await page.evaluate(() => localStorage.getItem('dnevnik-kilaze-v1'));
  assert.equal(after, before);
});

test('gumb 3D je i u brzom unosu maksimuma, jedan dodir od popisa', async () => {
  await page.locator('[data-a="tab"][data-k="exercises"]').click();
  const search = page.locator('.search input').first();
  await search.waitFor();
  await search.fill('Bench Press (Barbell)');
  await page.locator('[data-a="quickMax"]').first().click();
  assert.equal(await page.locator('.sh-body [data-a="open3d"]').count(), 1);
  await page.locator('.sh-body [data-a="open3d"]').click();
  await page.waitForSelector('#b3d canvas', { timeout: 30000 });
  assert.match(await page.locator('#b3d .b3-title').textContent(), /bench press/i);
  await page.locator('#b3d .b3-close').click();
  assert.equal(await page.locator('.sh-body [data-a="open3d"]').count(), 1,
    'nakon zatvaranja 3D-a korisnik se vraća u isti brzi unos');
});

test('nema neuhvaćenih iznimaka', () => {
  assert.deepEqual(errors, []);
});

const fail = await run();
await br.close();
await srv.close();
process.exit(fail ? 1 : 0);
