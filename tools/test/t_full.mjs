// Zadatak 10: puni klik-test na širini 390 px, sa snimkama zaslona.
// Pokretanje: node tools/test/t_full.mjs
import assert from 'node:assert/strict';
import { readFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { serve, browser, runner, ROOT } from './server.mjs';

const { test, run } = runner();
const WORK = join(ROOT, 'tools/work');
mkdirSync(WORK, { recursive: true });
const BACKUP = join(ROOT, 'dnevnik-kilaze-backup-2026-11-28.json');
const backup = JSON.parse(readFileSync(BACKUP, 'utf8'));

const srv = await serve(ROOT);
const br = await browser();
const ctx = await br.newContext({ viewport: { width: 390, height: 844 } });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', e => errors.push(String(e)));
await page.goto(srv.url + '/index.html');

const state = () => page.evaluate(() => JSON.parse(localStorage.getItem('dnevnik-kilaze-v1') || '{}'));

/** Zatvori što je ostalo otvoreno od prethodnog koraka. */
async function clearUi() {
  if (await page.locator('#b3d').count()) await page.locator('#b3d .b3-close').click();
  const close = page.locator('.sh-body [data-a="closeSheet"]');
  while (await close.count()) {
    await close.first().click();
    await page.waitForTimeout(150);
  }
}

async function openEx(name) {
  await clearUi();
  await page.locator('[data-a="tab"][data-k="exercises"]').click();
  const search = page.locator('.search input').first();
  await search.waitFor();
  await search.fill(name);
  await page.locator('[data-a="quickMax"]').first().click();
}

test('uvoz backupa prenese sve podatke', async () => {
  await page.locator('[data-a="import"]').first().click();
  await page.locator('#impFile').setInputFiles(BACKUP);
  await page.locator('[data-a="doImport"]').click();
  await page.waitForTimeout(600);
  const s = await state();
  assert.equal(s.maxes.length, backup.maxes.length, 'maksimumi');
  assert.equal(s.workouts.length, backup.workouts.length, 'treninzi');
  assert.equal(s.routines.length, backup.routines.length, 'rutine');
  assert.equal(s.custom.length, backup.custom.length, 'vlastite vježbe');
});

test('maksimumi su prenijeti s istim kilažama', async () => {
  const s = await state();
  for (const m of backup.maxes) {
    const got = s.maxes.find(x => x.id === m.id);
    assert.ok(got, `nema maksimuma ${m.id}`);
    assert.equal(got.kg, m.kg);
    assert.equal(got.reps, m.reps);
  }
});

test('trening se pokrene, set se upiše i trening se spremi', async () => {
  const before = (await state()).workouts.length;
  await page.locator('[data-a="tab"][data-k="train"]').click();
  await page.locator('[data-a="startEmpty"]').click();
  await page.locator('[data-a="addEx"]').click();
  const search = page.locator('.search input').first();
  await search.waitFor();
  await search.fill('Bench Press (Barbell)');
  await page.locator('[data-a="pickToggle"]').first().click();
  await page.locator('[data-a="pickDone"]').click();
  await page.locator('input[data-f="kg"]').first().fill('60');
  await page.locator('input[data-f="reps"]').first().fill('8');
  await page.locator('[data-a="check"]').first().click();
  await page.locator('[data-a="finish"]').click();
  await page.locator('.sh-body button', { hasText: /Spremi trening|Save workout/ }).first().click();
  await page.waitForTimeout(500);
  // Sažetak treninga ostaje otvoren dok ga korisnik ne zatvori.
  await page.locator('.sh-body button', { hasText: /^(Gotovo|Done)$/ }).first().click();
  await page.waitForTimeout(300);
  const s = await state();
  assert.equal(s.workouts.length, before + 1, 'trening nije spremljen');
  const w = s.workouts.find(x => x.exercises.some(e => e.exId === 'bench'));
  assert.ok(w, 'spremljeni trening nema bench');
  assert.equal(w.exercises[0].sets[0].kg, 60);
  assert.equal(w.exercises[0].sets[0].reps, 8);
});

test('stari maksimumi su i dalje tu nakon treninga', async () => {
  const s = await state();
  assert.equal(s.maxes.length, backup.maxes.length);
});

test('brzi unos maksimuma iz popisa vježbi radi', async () => {
  const before = (await state()).maxes.length;
  await openEx('Leg Extension (Machine)');
  await page.locator('#mxKg').fill('55');
  await page.locator('#mxR').fill('10');
  await page.locator('[data-form="max"] button[type="submit"]').click();
  await page.waitForTimeout(400);
  const s = await state();
  assert.equal(s.maxes.length, before + 1, 'maksimum nije upisan');
});

test('3D prikaz: pogled sprijeda', async () => {
  await openEx('Bench Press (Barbell)');
  await page.locator('[data-a="openExFromSheet"]').click();
  await page.waitForSelector('[data-a="open3d"]');
  await page.locator('[data-a="open3d"]').click();
  await page.waitForSelector('#b3d canvas', { timeout: 30000 });
  await page.waitForTimeout(1200);
  await page.screenshot({ path: join(WORK, 'shot-front.png') });
  assert.ok((await page.locator('#b3d .b3-lbl').count()) >= 2, 'nema oznaka mišića');
});

test('3D prikaz: fokus na prsni mišić', async () => {
  await page.locator('#b3d .b3-mus button', { hasText: /Veliki prsni|Pectoralis major/ }).click();
  await page.waitForTimeout(1200);
  await page.screenshot({ path: join(WORK, 'shot-focus.png') });
  const c = await page.evaluate(() => window.Body3D.__test.camera());
  const a = await page.evaluate(() => window.Body3D.__test.anchor('pect'));
  const d = Math.hypot(c.target[0] - a[0], c.target[1] - a[1], c.target[2] - a[2]);
  assert.ok(d < 0.02, `kamera nije na mišiću: ${d.toFixed(3)}`);
});

test('otvaranje 3D-a nije promijenilo ni jedan spremljeni podatak', async () => {
  const before = await page.evaluate(() => localStorage.getItem('dnevnik-kilaze-v1'));
  await page.locator('#b3d [data-view="back"]').click();
  await page.waitForTimeout(800);
  await page.locator('#b3d [data-act="bones"]').click();
  await page.waitForTimeout(400);
  await page.locator('#b3d .b3-close').click();
  const after = await page.evaluate(() => localStorage.getItem('dnevnik-kilaze-v1'));
  assert.equal(after, before);
});

test('bez mreže aplikacija i 3D i dalje rade', async () => {
  await page.evaluate(() => navigator.serviceWorker.ready);
  await ctx.setOffline(true);
  await page.reload();
  await page.waitForSelector('[data-a="tab"][data-k="exercises"]');
  const s = await state();
  assert.equal(s.maxes.length, backup.maxes.length + 1, 'podaci su preživjeli ponovno učitavanje');
  await openEx('Bench Press (Barbell)');
  await page.locator('[data-a="openExFromSheet"]').click();
  await page.locator('[data-a="open3d"]').click();
  await page.waitForSelector('#b3d canvas', { timeout: 30000 });
  await page.locator('#b3d .b3-close').click();
  await ctx.setOffline(false);
});

test('nema neuhvaćenih iznimaka', () => {
  assert.deepEqual(errors, []);
});

const fail = await run();
await br.close();
await srv.close();
process.exit(fail ? 1 : 0);
