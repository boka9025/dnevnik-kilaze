// Minimalan statički poslužitelj za testove.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { join, extname, normalize, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Korijen projekta, neovisno o tome odakle je test pokrenut. */
export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.bin': 'application/octet-stream',
  '.png': 'image/png', '.webmanifest': 'application/manifest+json',
};

export async function serve(root) {
  const hits = [];
  const blocked = new Set();
  const patches = [];   // {match, from, to} — simulira noviju verziju na poslužitelju
  const server = createServer(async (req, res) => {
    const url = decodeURIComponent(req.url.split('?')[0]);
    hits.push(url);
    if ([...blocked].some(b => url.includes(b))) { res.writeHead(503); res.end('blokirano'); return; }
    const SEP = String.fromCharCode(92);
    const safe = normalize(url === '/' ? '/index.html' : url).split(SEP).join('/').split('/').filter(x => x && x !== '..').join('/');
    const path = join(root, safe);
    try {
      if ((await stat(path)).isDirectory()) throw new Error('dir');
      let body = await readFile(path);
      const ps = patches.filter(p => url.includes(p.match));
      if (ps.length) {
        let txt = body.toString('utf8');
        for (const p of ps) txt = txt.split(p.from).join(p.to);
        body = Buffer.from(txt, 'utf8');
      }
      res.writeHead(200, { 'Content-Type': TYPES[extname(path)] || 'application/octet-stream' });
      res.end(body);
    } catch {
      res.writeHead(404); res.end('nema');
    }
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const { port } = server.address();
  return {
    url: `http://127.0.0.1:${port}`,
    hits,
    block: s => blocked.add(s),
    unblock: s => blocked.delete(s),
    patch: (match, from, to) => patches.push({ match, from, to }),
    unpatch: () => { patches.length = 0; },
    close: () => new Promise(r => server.close(r)),
  };
}

export async function browser() {
  const { chromium } = await import('playwright');
  return chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
}

/** Jednostavan skup testova s ispisom. */
export function runner() {
  const tests = [];
  return {
    test: (name, fn) => tests.push([name, fn]),
    async run() {
      let fail = 0;
      for (const [name, fn] of tests) {
        try { await fn(); console.log(`  ok   ${name}`); }
        catch (err) { fail++; console.log(`  FAIL ${name}\n       ${String(err.message).split('\n')[0]}`); }
      }
      console.log(fail ? `\n${fail} od ${tests.length} testova pada` : `\nsvih ${tests.length} testova prolazi`);
      return fail;
    },
  };
}
