// Gumb "Ažuriraj aplikaciju" u Profilu.
// Pokretanje: node tools/test/t_update.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { serve, browser, runner, ROOT } from './server.mjs';

const { test, run } = runner();
const VER = readFileSync(join(ROOT, 'index.html'), 'utf8').match(/APP_VERSION="([^"]+)"/)[1];
const NEW = '2099.01.01';

const srv = await serve(ROOT);
const br = await browser();
const ctx = await br.newContext({ viewport: { width: 390, height: 844 } });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', e => errors.push(String(e)));
await page.goto(srv.url + '/index.html');

const profile = () => page.locator('[data-a="tab"][data-k="me"]').click();
const state = () => page.evaluate(() => JSON.parse(localStorage.getItem('dnevnik-kilaze-v1') || '{}'));

test('Profil ima gumb za ažuriranje', async () => {
  await profile();
  assert.equal(await page.locator('[data-a="updateApp"]').count(), 1);
});

test('uz gumb piše koja je verzija instalirana', async () => {
  const txt = await page.locator('#updCard').textContent();
  assert.ok(txt.includes(VER), `u kartici piše: ${txt}`);
});

test('piše i kad je zadnji put ažurirano', async () => {
  const txt = await page.locator('#updCard').textContent();
  assert.match(txt, /\d{1,2}\.\s*\S+\s*\d{4}/, `u kartici piše: ${txt}`);
  assert.match(txt, /\d{1,2}:\d{2}/, `nema sata u: ${txt}`);
  const s = await state();
  assert.equal(s.settings.ver, VER);
  assert.ok(s.settings.updAt > 0, 'vrijeme ažuriranja nije zapisano');
});

test('kad nema nove verzije, gumb to kaže i ništa se ne mijenja', async () => {
  await page.evaluate(() => navigator.serviceWorker.ready);
  const before = await page.evaluate(() => localStorage.getItem('dnevnik-kilaze-v1'));
  await page.locator('[data-a="updateApp"]').click();
  await page.waitForSelector('#toast:not([hidden])', { timeout: 15000 });
  const t = await page.locator('#toast').textContent();
  assert.match(t, /najnoviju|latest/i, `poruka: ${t}`);
  assert.ok(t.includes(VER), `poruka ne spominje verziju: ${t}`);
  assert.equal(await page.evaluate(() => localStorage.getItem('dnevnik-kilaze-v1')), before);
});

test('kad nova verzija postoji, gumb je dohvati', async () => {
  srv.patch('index.html', `APP_VERSION="${VER}"`, `APP_VERSION="${NEW}"`);
  srv.patch('sw.js', `dk-${VER}`, `dk-${NEW}`);
  await page.locator('[data-a="updateApp"]').click();
  await page.waitForFunction(v => !document.body.textContent.includes(v), VER, { timeout: 30000 });
  await profile();
  const txt = await page.locator('#updCard').textContent();
  assert.ok(txt.includes(NEW), `u kartici piše: ${txt}`);
});

test('ažuriranje ne dira spremljene podatke', async () => {
  const s = await state();
  assert.equal(s.settings.ver, NEW);
  assert.ok(Array.isArray(s.maxes), 'maksimumi su nestali');
  assert.ok(Array.isArray(s.workouts), 'treninzi su nestali');
});

test('3D model se ne preuzima ponovno nakon ažuriranja', async () => {
  const n = srv.hits.filter(u => u === '/m3d/body.bin').length;
  assert.equal(n, 0, 'model se dohvaćao iako ga korisnik nije ni otvorio');
});

test('nema neuhvaćenih iznimaka', () => {
  assert.deepEqual(errors, []);
});

const fail = await run();
await br.close();
await srv.close();
process.exit(fail ? 1 : 0);
