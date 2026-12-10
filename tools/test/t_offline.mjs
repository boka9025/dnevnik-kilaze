// Zadatak 7b / Review Focus 3: prekinuto prvo učitavanje modela.
// Pokretanje: node tools/test/t_offline.mjs
import assert from 'node:assert/strict';
import { serve, browser, runner, ROOT } from './server.mjs';

const { test, run } = runner();
const srv = await serve(ROOT);
const br = await browser();
let page = await br.newPage({ viewport: { width: 390, height: 844 } });
const errors = [];
page.on('pageerror', e => errors.push(String(e)));
await page.goto(srv.url + '/index.html');

async function openEx(name) {
  if (await page.locator('#b3d').count()) await page.locator('#b3d .b3-close').click();
  await page.locator('[data-a="tab"][data-k="exercises"]').click();
  const search = page.locator('.search input').first();
  await search.waitFor();
  await search.fill(name);
  await page.locator('[data-a="quickMax"]').first().click();
  await page.locator('[data-a="openExFromSheet"]').click();
  await page.waitForSelector('[data-a="open3d"]');
}

test('kad model ne stigne, prikaz to kaže i nudi ponovni pokušaj', async () => {
  srv.block('body.bin');
  await openEx('Bench Press (Barbell)');
  await page.locator('[data-a="open3d"]').click();
  await page.waitForSelector('#b3d .b3-msg', { timeout: 20000 });
  const txt = await page.locator('#b3d .b3-msg').textContent();
  assert.match(txt, /nije učitao/i);
  assert.equal(await page.locator('#b3d .b3-msg button').count(), 1);
});

test('nema platna, nego poruka', async () => {
  assert.equal(await page.locator('#b3d canvas').count(), 0);
});

test('ponovni pokušaj uspije kad veza proradi', async () => {
  srv.unblock('body.bin');
  await page.locator('#b3d .b3-msg button').click();
  await page.waitForSelector('#b3d canvas', { timeout: 20000 });
  assert.equal(await page.locator('#b3d .b3-msg').count(), 0);
  assert.ok((await page.locator('#b3d .b3-mus button').allTextContents()).includes('Veliki prsni'));
});

test('neuspjeli pokušaj nije zapamćen kao prazan model', async () => {
  const n = await page.evaluate(() => window.Body3D.__test.meshCount());
  assert.ok(n > 700, `u sceni je ${n} dijelova`);
  await page.locator('#b3d .b3-close').click();
});

test('kad padne zaglavlje modela, ishod je isti', async () => {
  // Nova sjednica: inače bi preglednik body.json poslužio iz vlastitog
  // predmemorije i zahtjev nikad ne bi stigao do poslužitelja.
  const ctx = await br.newContext({ viewport: { width: 390, height: 844 } });
  page = await ctx.newPage();
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto(srv.url + '/index.html');
  srv.block('body.json');
  await openEx('Squat (Barbell)');
  await page.locator('[data-a="open3d"]').click();
  await page.waitForSelector('#b3d .b3-msg', { timeout: 20000 });
  assert.match(await page.locator('#b3d .b3-msg').textContent(), /nije učitao/i);
  srv.unblock('body.json');
  await page.locator('#b3d .b3-msg button').click();
  await page.waitForSelector('#b3d canvas', { timeout: 20000 });
});

test('nema neuhvaćenih iznimaka', () => {
  assert.deepEqual(errors, []);
});

const fail = await run();
await br.close();
await srv.close();
process.exit(fail ? 1 : 0);
