// Times the page's worker in Chromium, with nothing drawn next to it:
//   node bench/browser.mjs SAVE.json GRAINS[,GRAINS] ROUNDS NAME=ENGINE[:FILE.wasm]...     ENGINE is blood, rust or js
// All start every turn from the same grains, one after the other, in an order that turns every round. A time is the middle one
// of 24 frames, after 8 to warm up. Needs Playwright. `bench/table.py` reads what this saves.
import { createServer } from 'node:http'; import { readFileSync, writeFileSync } from 'node:fs'; import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright'), root = new URL('..', import.meta.url).pathname;
const [,, save, grains, rounds, ...given] = process.argv, engines = given.map(g => { const [name, rest] = g.split('='), [engine, file] = rest.split(':'); return { name, engine, file }; });

// what the worker does here in place of its own work; it shares everything else in tank.js
const work = `
onmessage = async ({ data: m }) => {
  const own = { blood, rust, js: script }, it = []; for (const e of m.engines) { const o = Object.create(own[e.engine]); if (e.code) o.start(await open(e.code)); it.push(o); }
  const all = [], shapes = 3, sheets = [], mid = a => a.sort((x, y) => x - y)[a.length >> 1]; let differ = [];
  for (n of m.grains) {
    const first = it[0]; first.fresh(); first.x.od_shape(first.tank, shapes); for (let i = 0; i < 64; i++) first.step(calm);
    const start = first.get().slice(), rest = first.x.od_push(first.tank, first.push, FIELD), push = floats(first.x, first.push, FIELD).slice();
    for (let r = 0; r < m.rounds; r++) {
      const now = []; for (let j = 0; j < it.length; j++) {
        const k = (r + j) % it.length, o = it[k], out = sheets[k] ??= new Uint8Array(SHEET), step = [], skin = [], both = [];
        if (o.fresh) { o.fresh(); o.x.od_shape(o.tank, shapes); } else { o.n = 0; o.twin = null; } // a new tank for every turn
        o.put(start); o.field(push, rest);
        for (let i = 0; i < 32; i++) { const a = performance.now(); o.step(calm); const b = performance.now(); o.skin(out); const c = performance.now(); if (i > 7) { step.push(b - a); skin.push(c - b); both.push(c - a); } }
        now[k] = [mid(both), mid(step), mid(skin)]; await pause();
      }
      all.push({ n, now });
    }
    differ = sheets.map(s => s.reduce((d, v, i) => d + (v !== sheets[0][i]), 0));
  }
  postMessage({ all, differ, bytes: SHEET });
};`;
const files = Object.fromEntries(engines.flatMap((e, i) => e.file ? [[`/${i}.wasm`, readFileSync(e.file)]] : []));
const server = createServer((q, r) => {
  const wasm = files[q.url], js = q.url.endsWith('.js'); // isolated, so that the clock is fine enough
  r.writeHead(200, { 'content-type': wasm ? 'application/wasm' : js ? 'text/javascript' : 'text/html', 'cross-origin-opener-policy': 'same-origin', 'cross-origin-embedder-policy': 'require-corp' });
  r.end(wasm ?? (js ? readFileSync(root + q.url.slice(1), 'utf8') + (q.url === '/tank.js' ? work : '') : '<!DOCTYPE html><title>bench</title>'));
});
await new Promise(r => server.listen(0, r)); const browser = await chromium.launch(), page = await browser.newPage(); await page.goto(`http://localhost:${server.address().port}/`);
const found = await page.evaluate(async m => {
  for (const [i, e] of m.engines.entries()) if (e.file) e.code = await (await fetch(`/${i}.wasm`)).arrayBuffer();
  const w = new Worker('tank.js', { type: 'module' }); return new Promise((yes, no) => { w.onmessage = e => yes(e.data); w.onerror = e => no(Error(e.message)); w.postMessage(m); });
}, { engines, grains: grains.split(',').map(Number), rounds: +rounds });
const named = a => Object.fromEntries(engines.map((e, k) => [e.name, a[k]])), round = a => a.map(v => +v.toFixed(3));
for (const n of new Set(found.all.map(r => r.n))) {
  const lines = found.all.filter(r => r.n === n).map(r => JSON.stringify(named(r.now.map(round)))), many = grains.includes(',');
  writeFileSync(many ? save.replace('.json', `-${n / 1000}k.json`) : save, `${JSON.stringify({ where: `Chromium ${browser.version()}`, grains: n, bytes: found.bytes, differ: named(found.differ) }).slice(0, -1)}, "rounds": [\n${lines.join(',\n')}\n]}\n`);
}
await browser.close(); server.close();
