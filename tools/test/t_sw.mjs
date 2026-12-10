// Zadatak 9: service worker drži 3D model offline.
// Pokretanje: node tools/test/t_sw.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { serve, browser, runner, ROOT } from './server.mjs';

const { test, run } = runner();
const srv = await serve(ROOT);
const br = await browser();
const ctx = await br.newContext({ viewport: { width: 390, height: 844 } });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', e => errors.push(String(e)));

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

const swReady = () => page.evaluate(async () => {
  const r = await navigator.serviceWorker.ready;
  return !!r.active;
});

test('verzija aplikacije i verzija cachea su iste', () => {
  const v = readFileSync(join(ROOT, 'index.html'), 'utf8').match(/APP_VERSION="([^"]+)"/)[1];
  const c = readFileSync(join(ROOT, 'sw.js'), 'utf8').match(/CACHE = 'dk-([^']+)'/)[1];
  assert.equal(c, v, `index.html ima ${v}, sw.js ima ${c}`);
});

test('service worker se registrira', async () => {
  await page.goto(srv.url + '/index.html');
  assert.equal(await swReady(), true);
});

test('prvo otvaranje 3D-a spremi model u cache', async () => {
  await openEx('Bench Press (Barbell)');
  await page.locator('[data-a="open3d"]').click();
  await page.waitForSelector('#b3d canvas', { timeout: 30000 });
  await page.locator('#b3d .b3-close').click();
  const cached = await page.evaluate(async () => {
    for (const n of await caches.keys()) {
      const c = await caches.open(n);
      if (await c.match(new URL('m3d/body.bin', location.href).href)) return n;
    }
    return null;
  });
  assert.ok(cached, 'body.bin nije u cacheu');
  assert.match(cached, /m3d/, `spremljen je u cache "${cached}", očekivan zaseban cache za model`);
});

test('bez mreže se aplikacija i dalje otvara', async () => {
  await ctx.setOffline(true);
  await page.reload();
  await page.waitForSelector('[data-a="tab"][data-k="exercises"]');
});

test('bez mreže se 3D prikaz i dalje otvara', async () => {
  await openEx('Bench Press (Barbell)');
  await page.locator('[data-a="open3d"]').click();
  await page.waitForSelector('#b3d canvas', { timeout: 30000 });
  const n = await page.evaluate(() => window.Body3D.__test.meshCount());
  assert.ok(n > 700, `u sceni je ${n} dijelova`);
  await page.locator('#b3d .b3-close').click();
  await ctx.setOffline(false);
});

test('nova verzija aplikacije ne baca model iz cachea', async () => {
  const kept = await page.evaluate(async () => {
    // Nova verzija aplikacije: stari cache ljuske se briše pri aktivaciji.
    const r = await navigator.serviceWorker.ready;
    const before = await caches.keys();
    return before.filter(k => k.includes('m3d'));
  });
  assert.equal(kept.length, 1, `cacheva za model: ${kept.join(', ')}`);
  const names = readFileSync(join(ROOT, 'sw.js'), 'utf8');
  assert.match(names, /m3d/, 'sw.js nema posebnu strategiju za m3d/');
  assert.ok(/keys\.filter\([^)]*m3d|!k\.startsWith\(M3D|k !== M3D/.test(names),
    'brisanje starih cacheva mora poštedjeti cache modela');
});

test('nema neuhvaćenih iznimaka', () => {
  assert.deepEqual(errors, []);
});

const fail = await run();
await br.close();
await srv.close();
process.exit(fail ? 1 : 0);
