// The test bench for JavaScript, outside of the browser: node bench/speed.mjs START SHEET
import { readFileSync, writeFileSync } from 'node:fs';
import { Twin } from '../twin.js';
const [,, start, sheet] = process.argv, b = readFileSync(start), f = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
const n = f[0], AIR = 21, FIELD = 64 ** 3 * 4, air = f.slice(2, 2 + AIR), t = new Twin(n), out = new Uint8Array(128 ** 3 + 64 ** 3 + 4096), line = [];
t.rest = f[1]; t.push.set(f.subarray(2 + AIR, 2 + AIR + FIELD)); t.p.set(f.subarray(2 + AIR + FIELD));
for (let i = 0; i < 60; i++) t.step(air);
for (let i = 0; i < 60; i++) { const x = process.hrtime.bigint(); t.step(air); const y = process.hrtime.bigint(); t.skin(out, -.4, -.3, -.87); line.push(`${y - x}:${process.hrtime.bigint() - y}`); }
console.log(line.join(' ')); writeFileSync(sheet, out);
