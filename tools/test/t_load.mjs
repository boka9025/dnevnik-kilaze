// Zadatak 5: učitavanje modela, boje, pogledi.
// Pokretanje: node tools/test/t_load.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { serve, browser, runner, ROOT } from './server.mjs';

const { test, run } = runner();
const srv = await serve(ROOT);
const br = await browser();
const page = await br.newPage({ viewport: { width: 390, height: 844 } });
const errors = [];
page.on('pageerror', e => errors.push(String(e)));

const header = JSON.parse(readFileSync(join(ROOT, 'm3d/body.json'), 'utf8'));

const open = (opts) => page.evaluate(async (o) => {
  if (!window.B3) window.B3 = await import('/m3d/body3d.js');
  await window.B3.open(o);
  await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
}, opts);

await page.goto(srv.url + '/index.html');

test('prikaz se otvori s platnom i naslovom', async () => {
  await open({ title: 'Bench Press', primary: ['pect'], secondary: ['triceps'], lang: 'hr' });
  assert.equal(await page.locator('#b3d canvas').count(), 1);
  assert.equal(await page.locator('#b3d .b3-title').textContent(), 'Bench Press');
});

test('u sceni je svaki dio modela', async () => {
  const n = await page.evaluate(() => window.B3.__test.meshCount());
  assert.equal(n, header.parts.length);
});

test('nacrtan je barem jedan kadar', async () => {
  const f = await page.evaluate(() => window.B3.__test.frames());
  assert.ok(f >= 1, `nacrtano kadrova: ${f}`);
});

test('glavni mišić je tamnocrven, pomoćni svjetlocrven, ostali blijedi', async () => {
  const c = await page.evaluate(() => window.B3.__test.colorsByGroup());
  assert.equal(c.pect, '#c4161c');
  assert.equal(c.triceps, '#f28c82');
  assert.equal(c.lats, '#b98580');
  assert.equal(c.bone, '#e9e1cf');
});

test('kosti su na početku skrivene', async () => {
  assert.equal(await page.evaluate(() => window.B3.__test.bonesVisible()), false);
});

test('vježba za prsa počinje pogledom sprijeda', async () => {
  assert.equal(await page.evaluate(() => window.B3.__test.view()), 'front');
});

test('vježba za leđa počinje pogledom straga', async () => {
  await open({ title: 'Pull-Up', primary: ['lats'], secondary: ['biceps'], lang: 'hr' });
  assert.equal(await page.evaluate(() => window.B3.__test.view()), 'back');
});

test('gumb Bok okrene kameru u stranu', async () => {
  await page.locator('#b3d [data-view="side"]').click();
  await page.waitForTimeout(900);
  assert.equal(await page.evaluate(() => window.B3.__test.view()), 'side');
});

test('Escape zatvara prikaz', async () => {
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#b3d').count(), 0);
});

test('gumb Zatvori zatvara prikaz', async () => {
  await open({ title: 'Squat', primary: ['quads_vast'], secondary: [], lang: 'hr' });
  await page.locator('#b3d .b3-close').click();
  assert.equal(await page.locator('#b3d').count(), 0);
});

test('nema neuhvaćenih iznimaka', () => {
  assert.deepEqual(errors, []);
});

const fail = await run();
await br.close();
await srv.close();
process.exit(fail ? 1 : 0);
