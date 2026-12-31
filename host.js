// The page around the liquid. What happens in the game is decided in Blood (`src/game.blood`), the liquid lives in a
// worker (`tank.js`), the picture is drawn by the graphics card (`paint.js`). This file only carries things between them.
import { painter } from './paint.js';

const $ = id => document.getElementById(id), view = $('view'), SHEET = 128 ** 3 + 64 ** 3 + 4096, KEY = 'one-drop/1', probing = location.hash === '#probe';
let e, game, pPic, pAir, pNote, pText, P, worker, idle = null, spare = [], n = 0, testing = false, who = 0, scale = 1, started = false, last = 0, due = 0, said = -1, found = -1, pic = new Float32Array(48);
const f32 = (p, c) => new Float32Array(e.memory.buffer, p, c), count = v => Math.round(v).toLocaleString('en-US');
const sorry = t => { $('sorry').textContent = t; $('sorry').hidden = false; $('title').hidden = true; };

// ------------------------------------------------------------------ sound
let x = null, out, dry, wet, hiss, hum = null, muted = false;
function wake() {
  if (x) { if (x.state === 'suspended') x.resume(); return; }
  try {
    x = new (window.AudioContext || window.webkitAudioContext)(); out = x.createGain(); out.gain.value = muted ? 0 : .8; const c = x.createDynamicsCompressor(); c.threshold.value = -18; c.ratio.value = 4; out.connect(c).connect(x.destination);
    const len = x.sampleRate * 3.4 | 0, room = x.createBuffer(2, len, x.sampleRate); for (let ch = 0; ch < 2; ch++) { const d = room.getChannelData(ch); let low = 0; for (let i = 0; i < len; i++) { low += ((Math.random() * 2 - 1) - low) * (.5 - .4 * i / len); d[i] = low * Math.pow(1 - i / len, 2.8); } }
    wet = x.createGain(); wet.gain.value = .7; const v = x.createConvolver(); v.buffer = room; wet.connect(v).connect(out); dry = x.createGain(); dry.connect(out);
    hiss = x.createBuffer(1, x.sampleRate, x.sampleRate); const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // two low voices that come into tune with each other as the shadow comes into shape
    const g = x.createGain(), l = x.createBiquadFilter(), a = x.createOscillator(), b = x.createOscillator(); g.gain.value = 0; l.type = 'lowpass'; l.frequency.value = 420; a.type = b.type = 'triangle'; a.frequency.value = 110; b.frequency.value = 116; a.connect(l); b.connect(l); l.connect(g); g.connect(dry); g.connect(wet); a.start(); b.start(); hum = { g, a, b, l };
  } catch { x = null; }
}
function note(voice, pitch, long, loud, side, late) {
  if (!x || x.state !== 'running') return; const t = x.currentTime + .01 + late, g = x.createGain(), p = x.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, side)); p.connect(dry); p.connect(wet); g.connect(p);
  const up = voice === 0 ? .02 : .006; g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(loud, t + up); g.gain.exponentialRampToValueAtTime(.0001, t + long); const ends = t + long + .05;
  if (voice === 0) for (const [k, v, d] of [[1, 1, 0], [2.001, .32, 4], [3.01, .1, -5]]) { const o = x.createOscillator(), h = x.createGain(); o.frequency.value = pitch * k; o.detune.value = d; h.gain.value = v; o.connect(h).connect(g); o.start(t); o.stop(ends); }
  else if (voice === 2) { const s = x.createBufferSource(), l = x.createBiquadFilter(); s.buffer = hiss; s.loop = true; l.type = 'bandpass'; l.Q.value = 1.4; l.frequency.setValueAtTime(pitch, t); l.frequency.exponentialRampToValueAtTime(pitch * 4, t + long * .55); l.frequency.exponentialRampToValueAtTime(pitch * .8, t + long); s.connect(l).connect(g); s.start(t); s.stop(ends); }
  else { const o = x.createOscillator(); o.frequency.setValueAtTime(pitch, t); o.frequency.exponentialRampToValueAtTime(voice === 1 ? pitch * 2.6 : pitch * .62, t + long * .6); o.connect(g); o.start(t); o.stop(ends); }
}
function hear() {
  const k = e.od_notes(game, pNote, 192); if (k) { const a = f32(pNote, k * 6); for (let i = 0; i < k; i++) note(...a.subarray(i * 6, i * 6 + 6)); }
  if (hum && x.state === 'running') { const near = pic[41], on = pic[38] > 0 && !testing ? 1 : 0, t = x.currentTime; hum.g.gain.setTargetAtTime(on * (.02 + .05 * near + Math.min(pic[42] * .006, .02)), t, .15); hum.b.frequency.setTargetAtTime(110 * (1 + (1 - near) * .055), t, .08); hum.l.frequency.setTargetAtTime(300 + 900 * near * near, t, .12); }
}

// ------------------------------------------------------------------ the page
const flip = (button, name, on) => { (button.lastElementChild || button).textContent = `${name} ${on ? 'on' : 'off'}`; button.classList.toggle('off', !on); };
const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ found, muted, level: !tilts })); } catch {} };
const act = what => { e.od_act(game, what); wake(); };
function words() {
  if (pic[44] !== said) { said = pic[44]; const k = e.od_say(game, pText, 240), t = new TextDecoder().decode(new Uint8Array(e.memory.buffer, pText, k)), p = $('say'); p.classList.remove('in'); setTimeout(() => { p.textContent = t; if (t) p.classList.add('in'); }, p.textContent ? 320 : 30); }
  $('next').hidden = !pic[43] || testing; $('next').textContent = pic[39] === 5 ? 'Let it go' : 'Next drop';
  $('sides').textContent = pic[38] && pic[38] < 3 && !testing ? (b => pic[46] > 1 ? `${b} of ${pic[46]} shadows found` : b ? 'Shadow found' : 'One shadow to find')([...pic[45].toString(2)].filter(c => c === '1').length) : '';
  if (pic[40] !== found) { found = pic[40]; shelf(); save(); }
}
const PLACES = [1, 2, 2, 3, 3, 4, 4, 5, 5], PX = 44; let icons = null;
function shelf() { // the shadows found so far; tap one to see its drop again
  if (!icons) icons = PLACES.map((_, k) => { const p = e.blood_alloc(PX * PX, 16) >>> 0; e.od_icon(k, PX, p, PX * PX); const c = document.createElement('canvas'); c.width = c.height = PX; const g = c.getContext('2d'), d = g.createImageData(PX, PX), a = new Uint8Array(e.memory.buffer, p, PX * PX); for (let i = 0; i < PX * PX; i++) d.data.set([250, 214, 190, a[i]], i * 4); g.putImageData(d, 0, 0); return c.toDataURL(); });
  $('shelf').innerHTML = PLACES.map((b, k) => found >> k & 1 ? `<button type="button" data-b="${b}" aria-label="See shadow ${k + 1} again"><img src="${icons[k]}" alt=""></button>` : '<i></i>').join('');
}
$('shelf').onclick = ev => { const b = ev.target.closest('button'); if (b && !testing) act(10 + +b.dataset.b); };

const NAMES = ['Blood', 'Rust', 'JavaScript'], keys = ['inBlood', 'inRust', 'inJs'].map($);
// The frame outside of the browser, measured with `bench/native.py` on one core of a 2.1 GHz Xeon under Linux, 100,000 grains.
const NATIVE = [['Blood', 13.8], ['Rust', 13.6], ['Rattle', 14.2], ['JavaScript', 49.1]];
const bars = list => { const top = Math.max(...list.map(b => b[1])); return list.map(([w, v]) => `<div class="${w}"><span>${w}</span><i style="--w:${(v / top * 100).toFixed(1)}%"></i><b>${v.toFixed(1)} ms</b></div>`).join(''); };
const mean = [0, 0, 0]; let shown = 0;
function heard({ data: m }) {
  if (m.is === 'ready') { n = m.n; $('grains').textContent = count(n); spare = [new ArrayBuffer(SHEET), new ArrayBuffer(SHEET)]; idle = true; return; }
  if (m.is === 'sheet') {
    P.liquid(new Uint8Array(m.sheet)); full = true; if (m.test) return; spare.push(m.sheet); idle = true; const k = m.who; mean[k] = mean[k] ? mean[k] * .92 + m.ms * .08 : m.ms;
    if (performance.now() - shown > 400) { shown = performance.now(); keys[k].querySelector('b').textContent = mean[k].toFixed(mean[k] < 9.95 ? 1 : 0); } return;
  }
  if (m.is === 'poured') { n = m.n; $('grains').textContent = count(n); mean.fill(0); return; }
  if (m.is === 'test') { $('verdict').textContent = `${NAMES[m.who]} with ${count(m.n)} grains` + (m.ms ? `: ${m.ms.toFixed(1)} ms a frame` : ', the same for all three'); return; }
  if (m.is === 'result') {
    testing = false; document.body.classList.remove('testing'); const [b, r, s] = m.same, [mb, mr, ms] = m.best, near = Math.max(b, r) / Math.min(b, r) - 1;
    $('limit').innerHTML = bars(m.same.map((v, k) => [NAMES[k], v]));
    // a winner is only named if it was ahead in every round
    const close = near < .03 || !m.clear, lead = close ? 'Blood and Rust are too close to call' : `${r < b ? 'Rust' : 'Blood'} is ${Math.round(near * 100)}% faster than ${r < b ? 'Blood' : 'Rust'}`, times = s / Math.min(b, r);
    const hold = close ? `${count(Math.round((mb + mr) / 2000) * 1000)} grains in Blood or Rust, and ` : `${count(mb)} grains in Blood, ${count(mr)} in Rust and `;
    $('verdict').textContent = `The same ${count(m.n)} grains: ${lead}, and JavaScript takes ${times.toFixed(1)} times as long. ` + (mb > 0 && mr > 0 ? `60 frames a second hold up to about ${hold}${ms ? count(ms) : 'none'} in JavaScript, where the grid alone fills most of a frame.` : 'This device is too slow for 60 frames a second.');
    $('limit').hidden = false; $('test').textContent = 'Test again'; $('test').disabled = false; idle = true; mean.fill(0); if (!spare.length) spare = [new ArrayBuffer(SHEET)];
    const good = Math.round(Math.min(mb * .8, 200000) / 5000) * 5000; if (good >= 30000 && Math.abs(good - n) > n * .1) { worker.postMessage({ is: 'pour', n: good }); }
  }
}
let full = false;
const swap = to => { if (testing || who === to) return; who = to; worker.postMessage({ is: 'swap', who }); keys.forEach((b, k) => b.setAttribute('aria-pressed', k === who)); };
keys.forEach((b, k) => { b.onclick = () => swap(k); });
const IDLE = 'Milliseconds a frame. Switch while it moves.', PARTS = { limit: 'test', native: 'inRattle', more: 'about' };
// one part of the panel is open at a time
const part = id => { for (const k in PARTS) { $(k).hidden = k !== id; if (k !== 'limit') $(PARTS[k]).setAttribute('aria-expanded', k === id); } document.body.classList.toggle('told', !!id); $('verdict').hidden = id === 'native' || id === 'more'; };
$('outside').innerHTML = bars(NATIVE);
$('test').onclick = () => { if (testing || !idle && !full) return; part('limit'); $('limit').hidden = true; testing = true; document.body.classList.add('testing'); $('test').disabled = true; $('test').textContent = 'Testing'; $('verdict').textContent = 'Pouring in more and more grains, in one language after the other'; worker.postMessage({ is: 'test' }); };
for (const id of ['native', 'more']) $(PARTS[id]).onclick = () => { if (testing) return; $('verdict').textContent = IDLE; part($(id).hidden ? id : ''); };
const shut = () => { if (testing) return; $('verdict').textContent = IDLE; part(''); };
$('shut').onclick = shut; $('hint').onclick = () => act(3); $('next').onclick = () => act(2);
$('mute').onclick = () => { muted = !muted; if (x) out.gain.setTargetAtTime(muted ? 0 : .8, x.currentTime, .03); flip($('mute'), 'Sound', !muted); save(); wake(); };
$('go').onclick = () => { started = true; document.body.classList.add('playing'); act(1); if (tilts) feel(); };

const at = ev => { const r = view.getBoundingClientRect(); return [(ev.clientX - r.left - r.width / 2) / (r.height / 2), -(ev.clientY - r.top - r.height / 2) / (r.height / 2)]; };
let finger = null, moved = 0;
view.onpointerdown = ev => { if (finger !== null || testing) return; finger = ev.pointerId; moved = ev.timeStamp; try { view.setPointerCapture(finger); } catch {} e.od_down(game, ...at(ev)); wake(); if (innerWidth < 600) shut(); view.classList.add('held'); };
view.onpointermove = ev => { if (ev.pointerId !== finger) return; e.od_drag(game, ...at(ev), Math.min((ev.timeStamp - moved) / 1000, .1)); moved = ev.timeStamp; };
view.onpointerup = view.onpointercancel = ev => { if (ev.pointerId !== finger) return; finger = null; e.od_up(game, ...at(ev)); view.classList.remove('held'); };
addEventListener('keydown', ev => { const d = { ArrowLeft: [-.06, 0], ArrowRight: [.06, 0], ArrowUp: [0, .06], ArrowDown: [0, -.06] }[ev.key]; if (!d || !started || testing || finger !== null) return; ev.preventDefault(); e.od_down(game, 0, 0); e.od_drag(game, ...d, .03); e.od_up(game, ...d); });

// ------------------------------------------------------------------ the phone in your hand
// A phone tells how it is held, from its accelerometer and gyroscope. Only the change from one message to the next counts, so
// that any way to hold it will do. How the drop follows is decided in Blood, like everything a hand does.
const motion = matchMedia('(pointer: coarse)').matches && window.DeviceOrientationEvent, asks = motion && typeof motion.requestPermission === 'function';
const lever = $('tilt') || document.createElement('button'); // a page from before the tilt, still in some cache, has no button
let tilts = !matchMedia('(prefers-reduced-motion: reduce)').matches, felt = false, before = null;
/** How the phone is turned against the earth: https://www.w3.org/TR/orientation-event/ */
function held({ alpha, beta, gamma }) {
  const [a, b, c] = [alpha || 0, beta, gamma].map(v => v * Math.PI / 180), [ca, sa, cb, sb, cc, sc] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b), Math.cos(c), Math.sin(c)];
  return [ca * cc - sa * sb * sc, -cb * sa, cc * sa * sb + ca * sc, cc * sa + ca * sb * sc, ca * cb, sa * sc - ca * cc * sb, -cb * sc, sb, cb * cc];
}
function turned(ev) {
  if (ev.beta === null || ev.gamma === null) return; // a computer without the sensors says so once
  if (!felt) { felt = true; lever.hidden = false; }
  const now = held(ev), was = before; before = now; if (!was || !started || !tilts || testing || document.hidden) return;
  // the small turn between the two, about the phone's own axes
  const by = (i, j) => was[i] * now[j] + was[i + 3] * now[j + 3] + was[i + 6] * now[j + 6], x = (by(2, 1) - by(1, 2)) / 2, y = (by(0, 2) - by(2, 0)) / 2; if (Math.hypot(x, y) > .5) return; // it slept in between
  if (!rest || was.reduce((sum, _, i) => sum + rest[i] * now[i], 0) < 2.9964) { if (rest) stay(); rest = now; } // 3.4° from where it last stood, however slowly it came there
  const o = (screen.orientation?.angle ?? window.orientation ?? 0) * Math.PI / 180; e.od_tilt?.(game, x * Math.sin(o) + y * Math.cos(o), x * Math.cos(o) - y * Math.sin(o));
}
// Nobody touches the glass while tilting, so the phone would go dark: it stays awake until a minute after the last turn.
let awake = null, tired = 0, rest = null;
function stay() {
  clearTimeout(tired); tired = setTimeout(() => awake?.then(l => l?.release()), 6e4); if (awake || !navigator.wakeLock) return;
  awake = navigator.wakeLock.request('screen').then(l => { l.onrelease = () => { awake = null; }; return l; }, () => null); // refused, for a low battery: do not ask again
}
let listens = false;
function listen(on) { if (on === listens) return; listens = on; before = rest = null; (on ? addEventListener : removeEventListener)('deviceorientation', turned); }
/** Starts to follow the phone, and says whether it may. iPhones, and newer versions of Chrome, ask their owner first, and only after a tap. */
async function feel() {
  if (!motion) return false; if (asks) { try { if (await motion.requestPermission() === 'denied') return false; } catch { return false; } }
  if (!tilts) return false; // switched off again while it asked
  listen(true); const t = performance.now(); while (!felt && performance.now() - t < 1500) await new Promise(r => setTimeout(r, 50)); if (felt && tilts) act(5); return felt;
}
const level = () => flip(lever, 'Tilt', tilts);
lever.onclick = async () => { tilts = !tilts; level(); save(); if (!tilts) return listen(false); if (!await feel() && tilts) { tilts = false; listen(false); level(); save(); } };

// ------------------------------------------------------------------ every frame
let slow = 0, quick = 0, mid = 17, stuck = false; const tried = [];
function size() { const w = view.clientWidth, h = view.clientHeight, r = Math.min(devicePixelRatio || 1, 2, Math.sqrt(2.6e6 / Math.max(w * h, 1))); const W = Math.max(2, Math.round(w * r)), H = Math.max(2, Math.round(h * r)); if (view.width !== W || view.height !== H) { view.width = W; view.height = H; } }
function pace(ms) { // a picture that comes too late is drawn a little smaller
  if (probing || stuck || ms > 200) return; mid = mid * .9 + ms * .1; slow = ms > 24 ? slow + 1 : Math.max(0, slow - .5); quick = ms < 17.6 ? quick + 1 : 0;
  if (slow > 14 && scale > .4) {
    const k = tried.length - 2; if (k >= 0 && mid > tried[k][1] * .92) { scale = tried[k][0]; stuck = true; return; } // smaller did not help: something else holds it back
    tried.push([scale, mid]); scale = Math.max(.4, scale * .84); slow = quick = 0;
  } else if (quick > 400 && scale < 1 && tried.length < 5) { scale = Math.min(1, scale * 1.12); quick = 0; }
}
function send(steps) {
  if (!idle || testing || !spare.length) return false; e.od_air(game, pAir, 24, steps); const a = f32(pAir, 24).slice(), sheet = spare.pop(); idle = false; worker.postMessage({ is: 'frame', air: a.subarray(0, 21), light: [a[21], a[22], a[23]], shape: pic[39], steps, sheet }, [sheet]); return true;
}
function tick(dt) { e.od_tick(game, dt, view.clientWidth / Math.max(view.clientHeight, 1)); e.od_picture(game, pPic, 48); pic.set(f32(pPic, 48)); }
function draw() {
  if (!full) return; P.draw({ turn: pic.subarray(0, 9), lamp: pic.subarray(9, 18), at: pic.subarray(18, 21), cast: pic.subarray(21, 25), mood: pic.subarray(25, 29), dye: pic.subarray(29, 32), eye: pic.subarray(32, 36), view: pic[36], dark: pic[37], scale });
}
function loop(now) {
  requestAnimationFrame(loop); if (window.probe?.hold) return; const ms = now - last, dt = Math.min(ms / 1000, .1); last = now; if (document.hidden) return; size(); if (P.ready()) pace(ms); tick(dt); hear(); words();
  due = Math.min(due + dt * 60, 3); if (due > .9) { const steps = Math.max(1, Math.min(2, Math.round(due))); if (send(mean[who] * steps > 15 ? 1 : steps)) due = Math.max(0, due - steps); }
  if (P.ready() && !window.probe?.blind) draw();
}

(async () => {
  try { P = painter(view); } catch { return sorry('One Drop needs WebGL 2, which this browser does not offer.'); }
  view.addEventListener('webglcontextlost', () => sorry('The graphics card let go of the picture. Reload the page to go on.'));
  try {
    const [code, rust] = await Promise.all(['onedrop.wasm', 'rust.wasm'].map(async f => (await fetch(f)).arrayBuffer())); ({ instance: { exports: e } } = await WebAssembly.instantiate(code, {})); e.__wasm_call_ctors?.();
    game = e.od_game(); pPic = e.blood_alloc(192, 16) >>> 0; pAir = e.blood_alloc(96, 16) >>> 0; pNote = e.blood_alloc(768, 16) >>> 0; pText = e.blood_alloc(240, 16) >>> 0;
    try { const s = JSON.parse(localStorage.getItem(KEY)); if (s) { e.od_recall(game, s.found | 0); if (s.muted) { muted = true; flip($('mute'), 'Sound', false); } if (s.level) tilts = false; } } catch {}
    level(); if (motion && !tilts) lever.hidden = false; else if (motion && !asks) listen(true);
    size(); tick(0); words(); worker = new Worker(new URL('tank.js', import.meta.url), { type: 'module' }); worker.onmessage = heard; worker.onerror = ev => sorry('The liquid could not start: ' + (ev.message || 'the worker did not load.'));
    worker.postMessage({ is: 'start', blood: code, rust, n: probing ? 60000 : 0 }, [code, rust]); $('go').disabled = false;
  } catch (err) { return sorry('The liquid could not start: ' + err.message); }
  if (probing) {  window.probe = { e, game, P, pic, tick, draw, send, words, hear, size, set scale(v) { scale = v; }, get idle() { return idle; }, get full() { return full; }, get testing() { return testing; }, act, blind: true }; }
  if (!probing && matchMedia('(pointer: coarse)').matches) scale = .75;
  last = performance.now(); requestAnimationFrame(loop);
})();
