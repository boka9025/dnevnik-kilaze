// Zadatak 6 / Review Focus 5: višekratno otvaranje i zatvaranje ne curi memoriju.
// Pokretanje: node tools/test/t_dispose.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { serve, browser, runner, ROOT } from './server.mjs';

// Na grafičku karticu odlaze samo vidljive mreže; kosti su na početku skrivene.
const header = JSON.parse(readFileSync(join(ROOT, 'm3d/body.json'), 'utf8'));
const boneIdx = header.groups.indexOf('bone');
const visibleParts = header.parts.filter(p => p.g !== boneIdx).length;

const { test, run } = runner();
const srv = await serve(ROOT);
const br = await browser();
const page = await br.newPage({ viewport: { width: 390, height: 844 } });
const errors = [];
page.on('pageerror', e => errors.push(String(e)));
await page.goto(srv.url + '/index.html');

const cycle = () => page.evaluate(async () => {
  if (!window.B3) window.B3 = await import('/m3d/body3d.js');
  await window.B3.open({ title: 'T', primary: ['pect'], secondary: ['triceps'], lang: 'hr' });
  await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  const open_ = window.B3.__test.rendererInfo();
  window.B3.close();
  return { open: open_, closed: window.B3.__test.lastInfo() };
});

let first, last;

test('zatvaranje otpusti svaku geometriju koju je prikaz stvorio', async () => {
  first = await cycle();
  assert.equal(first.open.geometries, visibleParts,
    `na grafičkoj: ${first.open.geometries}, vidljivih dijelova: ${visibleParts}`);
  assert.equal(first.closed.geometries, 0, `nakon zatvaranja ostalo: ${first.closed.geometries}`);
});

test('ni peto otvaranje ne ostavlja ništa za sobom', async () => {
  for (let i = 0; i < 3; i++) await cycle();
  last = await cycle();
  assert.equal(last.open.geometries, first.open.geometries,
    `otvoreno: ${first.open.geometries} -> ${last.open.geometries}`);
  assert.equal(last.closed.geometries, 0);
  assert.equal(last.closed.textures, 0);
});

test('nakon zatvaranja u dokumentu ne ostaje platno', async () => {
  assert.equal(await page.locator('#b3d').count(), 0);
  assert.equal(await page.locator('canvas').count(), 0);
});

test('nakon zatvaranja nema zaostale petlje crtanja', async () => {
  const a = await page.evaluate(() => window.B3.__test.frames());
  await page.waitForTimeout(250);
  const b = await page.evaluate(() => window.B3.__test.frames());
  assert.equal(a, 0);
  assert.equal(b, 0);
});

test('model se dohvaća samo jednom za svih pet otvaranja', () => {
  const n = srv.hits.filter(u => u.includes('body.bin')).length;
  assert.equal(n, 1, `body.bin dohvaćen ${n} puta`);
});

test('nema neuhvaćenih iznimaka', () => {
  assert.deepEqual(errors, []);
});

const fail = await run();
await br.close();
await srv.close();
process.exit(fail ? 1 : 0);
