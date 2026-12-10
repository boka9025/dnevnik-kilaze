// Provjera sintakse svih ugrađenih skripti u index.html i datoteka u m3d/.
// Pokretanje: node tools/test/t_syntax.mjs
import { readFileSync, existsSync, readdirSync, writeFileSync, mkdtempSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const tmp = mkdtempSync(join(tmpdir(), 'dk-syntax-'));
let fail = 0, n = 0;

const check = (label, code, module = false) => {
  n++;
  const f = join(tmp, `s${n}.${module ? 'mjs' : 'js'}`);
  writeFileSync(f, code);
  try { execFileSync(process.execPath, ['--check', f], { stdio: 'pipe' }); console.log(`  ok   ${label}`); }
  catch (e) { fail++; console.log(`  FAIL ${label}\n       ${String(e.stderr).split('\n').filter(Boolean).slice(-3).join(' | ')}`); }
};

const html = readFileSync('index.html', 'utf8');
let i = 0;
for (const m of html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)) {
  check(`index.html <script> #${++i}`, m[1]);
}
if (i === 0) { console.log('  FAIL nijedna ugrađena skripta nije pronađena'); fail++; }

check('sw.js', readFileSync('sw.js', 'utf8'));

if (existsSync('m3d')) {
  // Datoteke u m3d/ su ES moduli. three.* se ne provjerava: tuđi kod.
  for (const f of readdirSync('m3d').filter(f => f.endsWith('.js') && !f.startsWith('three.'))) {
    check(`m3d/${f}`, readFileSync(join('m3d', f), 'utf8'), true);
  }
}

console.log(fail ? `\n${fail} od ${n} provjera pada` : `\nsvih ${n} provjera prolazi`);
process.exit(fail ? 1 : 0);
