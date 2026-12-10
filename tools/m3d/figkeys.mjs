// Popis slika koje treba izrenderati: jedna po različitoj kombinaciji mišića.
import { readFileSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

const BACK = new Set(['glutmax', 'glutmed', 'piri', 'hams', 'erector', 'multifidus',
  'ql', 'lats', 'teres', 'traps_up', 'traps_mid', 'rhomboids', 'delt_post', 'triceps']);

const sp = v => (v || '').split(',').map(x => x.trim()).filter(Boolean);

export function figKeys() {
  const src = readFileSync(join(ROOT, 'index.html'), 'utf8');
  const raw = src.match(/const EX3D_RAW=`([^`]*)`/)[1].trim().split('\n');
  // Svi ključevi iz M3K, i kad ih je više u istom retku.
  const m3k = new Set([...src.match(/const M3K=\{[^]*?\n\};/)[0].matchAll(/(\w+):\s*\[/g)].map(m => m[1]));
  const grpSrc = src.match(/const GRP3D=\{[^]*?\n\};/)[0];

  // EX3D_RAW pokriva i vježbe kojih u aplikaciji nema; slike treba samo
  // za one koje stvarno postoje u EX_RAW.
  const real = new Set(src.match(/const EX_RAW=`([^`]*)`/)[1].trim()
    .split(String.fromCharCode(10)).map(l => l.split('|')[0].trim()).filter(Boolean));

  const items = [];
  for (const line of raw) {
    const [id, p, s] = line.split('|');
    if (!real.has(id)) continue;
    items.push({ id, p: sp(p).filter(k => m3k.has(k)), s: sp(s).filter(k => m3k.has(k)) });
  }
  for (const m of grpSrc.matchAll(/'([^']+)':\s*\{\s*p:\s*\[([^\]]*)\],\s*s:\s*\[([^\]]*)\]/g)) {
    const strip = v => v.split(',').map(x => x.replace(/['\s]/g, '')).filter(Boolean);
    items.push({ id: 'g_' + m[1].replace(/[^A-Za-z]/g, ''), mapKey: 'g:' + m[1],
      p: strip(m[2]).filter(k => m3k.has(k)), s: strip(m[3]).filter(k => m3k.has(k)) });
  }

  const byKey = new Map();   // kombinacija -> naziv datoteke
  const map = {};            // id vježbe/skupine -> naziv datoteke
  for (const it of items) {
    const key = it.p.join(',') + '|' + it.s.join(',');
    if (!byKey.has(key)) {
      // Stranu odlučuje prvi, glavni mišić, kao i u 3D prikazu.
      const first = (it.p.length ? it.p : it.s)[0];
      const view = first && BACK.has(first) ? 'back' : 'front';
      byKey.set(key, { file: it.id, primary: it.p, secondary: it.s, view });
    }
    map[it.mapKey || it.id] = byKey.get(key).file;
  }
  return { figs: [...byKey.values()], map, count: items.length };
}

if (process.argv[1] && process.argv[1].endsWith('figkeys.mjs')) {
  const { figs, map, count } = figKeys();
  console.log(`stavki: ${count}, slika: ${figs.length}`);
}
