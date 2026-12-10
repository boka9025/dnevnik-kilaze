// Zadatak 5 / Review Focus 1: uređaj bez WebGL-a.
// Pokretanje: node tools/test/t_nowebgl.mjs
import assert from 'node:assert/strict';
import { serve, browser, runner, ROOT } from './server.mjs';

const { test, run } = runner();
const srv = await serve(ROOT);
const br = await browser();
const page = await br.newPage({ viewport: { width: 390, height: 844 } });
const errors = [];
page.on('pageerror', e => errors.push(String(e)));

// Uređaj na kojem WebGL ne postoji.
await page.addInitScript(() => {
  const orig = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
    if (String(type).startsWith('webgl') || String(type).startsWith('experimental-webgl')) return null;
    return orig.call(this, type, ...rest);
  };
});

await page.goto(srv.url + '/index.html');

test('prikaz se otvori i kaže da 3D nije dostupan', async () => {
  await page.evaluate(async () => {
    window.B3 = await import('/m3d/body3d.js');
    await window.B3.open({ title: 'Bench Press', primary: ['pect'], secondary: ['triceps'], lang: 'hr' });
  });
  assert.equal(await page.locator('#b3d').count(), 1);
  const txt = await page.locator('#b3d .b3-msg').textContent();
  assert.match(txt, /3D nije dostupan/);
});

test('nema platna, pa ni crnog ekrana', async () => {
  assert.equal(await page.locator('#b3d canvas').count(), 0);
});

test('naslov vježbe je i dalje vidljiv', async () => {
  assert.equal(await page.locator('#b3d .b3-title').textContent(), 'Bench Press');
});

test('gumb Zatvori i dalje radi', async () => {
  await page.locator('#b3d .b3-close').click();
  assert.equal(await page.locator('#b3d').count(), 0);
});

test('na engleskom je poruka na engleskom', async () => {
  await page.evaluate(() => window.B3.open({ title: 'Bench Press', primary: ['pect'], secondary: [], lang: 'en' }));
  assert.match(await page.locator('#b3d .b3-msg').textContent(), /3D not available/);
  await page.evaluate(() => window.B3.close());
});

test('nema neuhvaćenih iznimaka', () => {
  assert.deepEqual(errors, []);
});

const fail = await run();
await br.close();
await srv.close();
process.exit(fail ? 1 : 0);
