// Kad se slike likova promijene, FIGREV ih osvježi, a veliki model ostaje u cacheu.
// Pokretanje: node tools/test/t_figrev.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { serve, browser, runner, ROOT } from './server.mjs';

const { test, run } = runner();
const sw = readFileSync(join(ROOT, 'sw.js'), 'utf8');
const REV = sw.match(/const FIGREV = '([^']+)'/)[1];

const srv = await serve(ROOT);
const br = await browser();
const ctx = await br.newContext({ viewport: { width: 390, height: 844 } });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', e => errors.push(String(e)));
await page.goto(srv.url + '/index.html');
await page.evaluate(() => navigator.serviceWorker.ready);

/** Prvi lik iz popisa slika. */
const FIRST = JSON.parse(readFileSync(join(ROOT, 'm3d/fig/index.json'), 'utf8')).files[0];
const figSize = () => page.evaluate(async name => {
  const c = await caches.open('dk-m3d-v1');
  const r = await c.match('m3d/fig/' + name + '.webp');
  if (!r) return 0;
  return (await r.arrayBuffer()).byteLength;
}, FIRST);
const cachedRev = () => page.evaluate(async () => {
  const c = await caches.open('dk-m3d-v1');
  const r = await c.match('m3d/fig/rev');
  return r ? await r.text() : null;
});

test('slike i njihova verzija su u cacheu modela', async () => {
  await page.waitForFunction(async () => {
    const c = await caches.open('dk-m3d-v1');
    return !!(await c.match('m3d/fig/rev'));
  }, null, { timeout: 30000 });
  assert.equal(await cachedRev(), REV);
  assert.ok(await figSize() > 0, 'prva slika nije spremljena');
});

test('ista verzija ne dohvaća slike ponovno', async () => {
  const before = srv.hits.filter(u => u.endsWith('.webp')).length;
  await page.reload();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForTimeout(500);
  assert.equal(srv.hits.filter(u => u.endsWith('.webp')).length, before,
    'slike se dohvaćaju iako je verzija ista');
});

/** Nova verzija slika: zamijeni FIGREV i instaliraj service worker iznova.
    Cache ostaje, jer unregister ne briše cacheve. */
async function reinstall(rev) {
  srv.unpatch();
  srv.patch('sw.js', `const FIGREV = '${REV}'`, `const FIGREV = '${rev}'`);
  await page.evaluate(async () => {
    const r = await navigator.serviceWorker.getRegistration();
    if (r) await r.unregister();
  });
  await page.reload();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(async v => {
    const c = await caches.open('dk-m3d-v1');
    const r = await c.match('m3d/fig/rev');
    return !!r && (await r.text()) === v;
  }, rev, { timeout: 30000 });
}

test('nova verzija slika dohvati slike ponovno', async () => {
  const before = await figSize();
  const hits = srv.hits.filter(u => u.endsWith('.webp')).length;
  await reinstall('2099.01.01');
  const size1 = await figSize();
  assert.equal(await cachedRev(), '2099.01.01');
  assert.equal(size1, before, 'veličina slike ' + size1 + ' vs ' + before);
  assert.ok(srv.hits.filter(u => u.endsWith('.webp')).length > hits,
    'slike nisu dohvaćene ponovno');
});

test('model nije izbačen iz cachea', async () => {
  const has = await page.evaluate(async () => {
    const c = await caches.open('dk-m3d-v1');
    return (await c.keys()).some(r => r.url.includes('/m3d/fig/'));
  });
  assert.ok(has, 'cache modela je prazan');
});

test('slika koje više nema u popisu se izbaci iz cachea', async () => {
  await page.evaluate(async () => {
    const c = await caches.open('dk-m3d-v1');
    await c.put('m3d/fig/stara_slika.webp', new Response('x'));
  });
  await reinstall('2099.02.02');
  const left = await page.evaluate(async () => {
    const c = await caches.open('dk-m3d-v1');
    return (await c.keys()).some(r => r.url.includes('stara_slika'));
  });
  assert.equal(left, false, 'stara slika je ostala u cacheu');
});

test('nema neuhvaćenih iznimaka', () => {
  assert.deepEqual(errors, []);
});

const fail = await run();
await br.close();
await srv.close();
process.exit(fail ? 1 : 0);
