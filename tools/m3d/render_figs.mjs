// Izrenderaj slike likova iz 3D modela, jednu po kombinaciji mišića.
// Pokretanje: node tools/m3d/render_figs.mjs [širina] [visina] [kvaliteta]
import { writeFileSync, mkdirSync, rmSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { serve, browser } from '../test/server.mjs';
import { figKeys, ROOT } from './figkeys.mjs';

const W = Number(process.argv[2]) || 360;
const H = Number(process.argv[3]) || 480;
const Q = Number(process.argv[4]) || 0.8;

const { figs, map } = figKeys();
const OUT = join(ROOT, 'm3d/fig');
mkdirSync(OUT, { recursive: true });
for (const f of readdirSync(OUT)) if (f.endsWith('.webp')) rmSync(join(OUT, f));

const srv = await serve(ROOT);
const br = await browser();
const page = await br.newPage({ viewport: { width: W + 60, height: H + 60 } });
await page.goto(srv.url + '/index.html');
await page.evaluate(async () => { window.B3 = await import('/m3d/body3d.js'); });

let total = 0;
for (const f of figs) {
  const url = await page.evaluate(a => window.B3.snapshot(a),
    { primary: f.primary, secondary: f.secondary, view: f.view, w: W, h: H, quality: Q });
  if (!url) throw new Error(`nije izrenderano: ${f.file}`);
  const buf = Buffer.from(url.split(',')[1], 'base64');
  writeFileSync(join(OUT, f.file + '.webp'), buf);
  total += buf.length;
  process.stdout.write(`\r${figs.indexOf(f) + 1}/${figs.length}  ${f.file}            `);
}
await br.close();
await srv.close();

writeFileSync(join(OUT, 'index.json'), JSON.stringify({ w: W, h: H, files: figs.map(f => f.file) }));
writeFileSync(join(ROOT, 'tools/work/figmap.json'), JSON.stringify(map, null, 0));
console.log(`\n${figs.length} slika, ukupno ${(total / 1024 / 1024).toFixed(2)} MB, prosjek ${Math.round(total / figs.length / 1024)} kB`);
