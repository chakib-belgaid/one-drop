// The worker that keeps the liquid. It can run the same frame in three languages: Blood (`src/*.blood`) and Rust
// (`rust/src/frame.rs`), both compiled to WebAssembly, and JavaScript (`twin.js`). The grains are handed over as they are,
// so nothing jumps when you switch. Rattle is not here: its compiler only makes programs for Linux (`bench/`).
import { Twin } from './twin.js';

const SHEET = 128 ** 3 + 64 ** 3 + 4096, GRAIN = 20, FIELD = 64 ** 3 * 4, AIR = 21, FRAME = 1000 / 60;
let n = 0, who = 0, shape = 0, light = [0, 0, -1], testing = false;
const pause = () => new Promise(r => setTimeout(r)), floats = (x, p, c) => new Float32Array(x.memory.buffer, p >>> 0, c);
const open = async code => { const x = (await WebAssembly.instantiate(code, {})).instance.exports; x.__wasm_call_ctors?.(); return x; };

// Each language offers the same: `get` and `put` for the grains, `field` for what pulls them, `step`, and `skin` for the sheet.
const blood = {
  start(x) { this.x = x; this.air = x.blood_alloc(AIR * 4, 16) >>> 0; this.sheet = x.blood_alloc(SHEET, 16) >>> 0; this.push = x.blood_alloc(FIELD * 4, 16) >>> 0; this.room = 0; this.tank = 0n; },
  fresh() { const x = this.x; if (this.tank) x.od_drain(this.tank); this.tank = x.od_tank(n); },
  desk() { if (this.room < n) { if (this.room) this.x.blood_free(this.grains, this.room * GRAIN * 4); this.room = n; this.grains = this.x.blood_alloc(n * GRAIN * 4, 16) >>> 0; } return this.grains; },
  get() { const p = this.desk(); this.x.od_grains(this.tank, p, n * GRAIN, 0); return floats(this.x, p, n * GRAIN); },
  put(a) { const p = this.desk(); floats(this.x, p, n * GRAIN).set(a); this.x.od_grains(this.tank, p, n * GRAIN, 1); },
  field() {},
  step(air) { floats(this.x, this.air, AIR).set(air); this.x.od_step(this.tank, this.air, AIR); },
  skin(out) { this.x.od_skin(this.tank, this.sheet, SHEET, ...light); out.set(new Uint8Array(this.x.memory.buffer, this.sheet, SHEET)); },
};
const rust = {
  start(x) { this.x = x; this.tank = 0; this.n = 0; },
  get() { return floats(this.x, this.x.rs_grains(this.tank), n * GRAIN); },
  put(a) { if (this.n !== n) { if (this.tank) this.x.rs_drain(this.tank); this.tank = this.x.rs_tank(n); this.n = n; } floats(this.x, this.x.rs_grains(this.tank), n * GRAIN).set(a); },
  field(push, rest) { floats(this.x, this.x.rs_push(this.tank, rest), FIELD).set(push); },
  step(air) { floats(this.x, this.x.rs_air(this.tank), AIR).set(air); this.x.rs_step(this.tank); },
  skin(out) { const p = this.x.rs_skin(this.tank, ...light) >>> 0; out.set(new Uint8Array(this.x.memory.buffer, p, SHEET)); },
};
const script = {
  get() { return this.twin.p; },
  put(a) { if (this.twin?.n !== n) this.twin = new Twin(n); this.twin.p.set(a); },
  field(push, rest) { this.twin.push.set(push); this.twin.rest = rest; },
  step(air) { this.twin.step(air); },
  skin(out) { this.twin.skin(out, ...light); },
};
const all = [blood, rust, script];

// The shapes are Blood's: the others get a copy of what pulls the liquid.
const field = () => { const rest = blood.x.od_push(blood.tank, blood.push, FIELD); all[who].field(floats(blood.x, blood.push, FIELD), rest); };
function hand(to) { if (to === who) return; const a = all[who].get(); all[to].put(a); who = to; field(); }
function pour(count, i) { who = 0; n = count; blood.fresh(); shape = i; if (i) blood.x.od_shape(blood.tank, i); }

// One frame: the steps of the liquid, then the three blocks of bytes for the picture. The time covers all of it.
function frame(air, steps, sheet) {
  const out = new Uint8Array(sheet), it = all[who], t = performance.now();
  for (let i = 0; i < steps; i++) it.step(air);
  it.skin(out); return (performance.now() - t) / steps;
}
const calm = new Float32Array([1, .07, .012, .042, .02, .012, 0, .012, 0, 0, 0, 0, 32, 32, 32, 0, 0, 0, .02, 0, 0]), middle = a => a.sort((x, y) => x - y)[a.length >> 1];
const rest = (count, i, steps) => { pour(count, i); for (let k = 0; k < steps; k++) blood.step(calm); };

// The times of 32 frames with `count` grains, in one of the languages, after some to warm up. `show` sends them to the page.
async function times(lang, count, show) {
  pour(count, 3); let sheet = new ArrayBuffer(SHEET); const ms = [];
  for (let i = 0; i < 4; i++) frame(calm, 1, sheet);
  hand(lang);
  for (let i = 0; i < 44; i++) { const t = frame(calm, 1, sheet); if (i > 11) ms.push(t); if (show) { postMessage({ is: 'sheet', sheet, test: 1 }, [sheet]); sheet = new ArrayBuffer(SHEET); } if (i % 6 === 5) await pause(); }
  return ms;
}
async function time(lang, count, show) { const m = middle(await times(lang, count, show)); if (show) postMessage({ is: 'test', who: lang, n: count, ms: m }); return m; }
// The most grains that still fit into a sixtieth of a second, or none. The guess is a straight line through the first try and
// the last one, and always lies between what was fast enough and what was too slow.
let first = 0; // the time with 30,000 grains
async function most(lang) {
  const start = [30000, first = await time(lang, 30000, true)]; let last = start, good = [0, 0], bad = 400000, slope = start[1] * .6 / 30000; if (start[1] <= FRAME) good = start; else bad = 30000;
  for (let i = 0; i < 4; i++) {
    if (Math.abs(last[0] - start[0]) > 9000 && last[1] !== start[1]) slope = Math.max((last[1] - start[1]) / (last[0] - start[0]), slope * .5);
    const guess = last[0] + (FRAME * .985 - last[1]) / slope, next = Math.round(Math.min(Math.max(guess, good[0] * 1.02, 2000), bad * .98) / 1000) * 1000;
    if (next <= good[0] || next >= bad) break; last = [next, await time(lang, next, true)];
    if (last[1] <= FRAME) good = last; else bad = next; if (bad < good[0] * 1.03) break;
  }
  return good;
}
// The very same grains for all three, handed around in short turns, in an order that changes every round: a computer that
// slows down for a moment then slows them all. Gives the middle time of each, and how many rounds Blood was ahead of Rust.
const ROUNDS = 6;
async function compare(count) {
  pour(count, 3); let sheet = new ArrayBuffer(SHEET), ahead = 0; const ms = [[], [], []];
  for (let r = 0; r < ROUNDS; r++) {
    const round = []; for (const k of r % 2 ? [1, 0, 2] : [0, 1, 2]) {
      hand(k); postMessage({ is: 'test', who: k, n: count }); const mine = [];
      for (let i = 0; i < 16; i++) { const t = frame(calm, 1, sheet); if (i > 4) mine.push(t); postMessage({ is: 'sheet', sheet, test: 1 }, [sheet]); sheet = new ArrayBuffer(SHEET); if (i % 6 === 5) await pause(); }
      ms[k].push(...mine); round[k] = middle(mine);
    }
    ahead += round[0] < round[1];
  }
  return { same: ms.map(middle), ahead };
}

onmessage = async ({ data: m }) => {
  if (m.is === 'start') {
    blood.start(await open(m.blood)); rust.start(await open(m.rust));
    // as many grains as this computer can move in time, with something to spare for a phone that gets warm
    let count = m.n; if (!count) { const t = await time(0, 50000, false), each = Math.max(t - 3.5, t * .5) / 50000; count = Math.round(Math.min(Math.max((12 - Math.min(3.5, t * .5)) / each, 30000), 100000) / 5000) * 5000; }
    pour(count, 0); return postMessage({ is: 'ready', n });
  }
  if (testing) return;
  if (m.is === 'frame') {
    light = m.light; if (m.shape !== shape) { shape = m.shape; blood.x.od_shape(blood.tank, shape); field(); }
    const ms = frame(m.air, m.steps, m.sheet); return postMessage({ is: 'sheet', sheet: m.sheet, ms, who, n }, [m.sheet]);
  }
  if (m.is === 'swap') hand(m.who);
  if (m.is === 'pour') { const was = who; rest(m.n, shape, 60); hand(was); postMessage({ is: 'poured', n }); }
  if (m.is === 'test') {
    testing = true; const keep = { n, shape, who }, few = [], best = []; for (let k = 0; k < 3; k++) { best.push((await most(k))[0]); few.push(first); }
    const many = Math.max(best[0], best[1], 30000), { same, ahead } = await compare(many); // as many as the faster can move in time
    // the limits are read off that comparison, on the line from 30,000 grains, so that they can't say the opposite
    if (many > 40000) for (const k of [0, 1, 2]) best[k] = Math.round(Math.max(0, many + (FRAME - same[k]) / Math.max((same[k] - few[k]) / (many - 30000), 2e-5)) / 1000) * 1000;
    rest(keep.n, keep.shape, 70); hand(keep.who); testing = false; postMessage({ is: 'result', best, same, n: many, clear: ahead === 0 || ahead === ROUNDS });
  }
};
