// Upiši popis slika u index.html, između oznaka FIG:start i FIG:end.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { figKeys, ROOT } from './figkeys.mjs';

const { map, figs } = figKeys();
const ex = {}, grp = {};
for (const [k, v] of Object.entries(map)) {
  if (k.startsWith('g:')) grp[k.slice(2)] = v; else ex[k] = v;
}
const back = figs.filter(f => f.view === 'back').map(f => f.file);
const body = `/* FIG:start — generira tools/m3d/write_figmap.mjs, ne diraj rukom */
const FIG=${JSON.stringify(ex)};
const FIGG=${JSON.stringify(grp)};
const FIGB=new Set(${JSON.stringify(back)});
/* FIG:end */`;

const p = join(ROOT, 'index.html');
const src = readFileSync(p, 'utf8');
const re = /\/\* FIG:start[^]*?\/\* FIG:end \*\//;
if (!re.test(src)) throw new Error('u index.html nema oznaka FIG:start / FIG:end');
writeFileSync(p, src.replace(re, body));
console.log(`upisano: ${Object.keys(ex).length} vježbi, ${Object.keys(grp).length} skupina, ${figs.length} slika`);
