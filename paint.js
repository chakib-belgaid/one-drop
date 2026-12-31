// The picture. Blood hands over three blocks of bytes for every frame (the skin of the liquid, the light that reaches
// each part of it, and where it is worth looking); the graphics card follows light rays through them.
// Everything between the back-quotes is GLSL, the graphics card's own language.

const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler3D; precision highp sampler2D;
uniform mat3 uTurn;    // sculpture -> lamp's view (x right, y up, z towards the lamp)
uniform mat3 uLamp;    // lamp's view -> world
uniform vec3 uAt;      // the middle of the sculpture
uniform vec4 uCast;    // the middle of its shadow on the wall, how much larger it is, how sharp
uniform vec4 uMood;    // lamp, glow, time, warmth of the room
uniform vec3 uDye;     // how fast each colour is lost inside the liquid
uniform sampler3D tSkin, tLit, tFar; uniform sampler2D tCast, tFire, tWall;
const float WALL = -1.75, ISO = .5, VOX = 1. / 128.;
float skin(vec3 p) { return textureLod(tSkin, p * .5 + .5, 0.).r; }
vec3 lean(vec3 p, float e) { // which way the liquid thins out
  const vec2 k = vec2(1, -1); e *= VOX * 2.;
  return -(k.xyy * textureLod(tSkin, (p + k.xyy * e) * .5 + .5, .6).r + k.yyx * textureLod(tSkin, (p + k.yyx * e) * .5 + .5, .6).r
         + k.yxy * textureLod(tSkin, (p + k.yxy * e) * .5 + .5, .6).r + k.xxx * textureLod(tSkin, (p + k.xxx * e) * .5 + .5, .6).r);
}
vec2 box(vec3 o, vec3 d) { vec3 k = 1. / d, a = (-.98 - o) * k, b = (.98 - o) * k, l = min(a, b), h = max(a, b); return vec2(max(max(l.x, l.y), l.z), min(min(h.x, h.y), h.z)); }
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
// first place along a ray where there is liquid; x is how far, y how close it came if it missed
vec2 meet(vec3 o, vec3 d, float a, float b, int most) {
  float t = a, was = 0., best = 0., at = a;
  for (int i = 0; i < most; i++) {
    if (t > b) break; vec3 p = o + d * t;
    if (textureLod(tFar, p * .5 + .5, 0.).r < .2) { t += .11; was = 0.; continue; }
    float s = skin(p); if (s > best) { best = s; at = t; }
    if (s > ISO) { float lo = t - .02, hi = t; for (int k = 0; k < 5; k++) { float m = (lo + hi) * .5; if (skin(o + d * m) > ISO) hi = m; else lo = m; } return vec2(hi, 1.); }
    t += s > .12 ? .011 : .02; was = s;
  }
  return vec2(at, best);
}
`;

const FULL = `#version 300 es
out vec2 vAt; void main() { vec2 p = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1.; vAt = p; gl_Position = vec4(p, 0, 1); }`;

// The plaster of the wall, made once: its tone, which way its small bumps lean, and its grain.
const PLASTER = `#version 300 es
precision highp float; in vec2 vAt; out vec4 o;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { float a = .5, s = 0.; for (int i = 0; i < 5; i++) { s += a * noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= .5; } return s; }
void main() {
  vec2 p = vAt * 4., g = mat2(.82, .57, -.57, .82) * p; float a = fbm(g * .55 + 3.), e = .02, h = fbm(g * 2.6 + a * 1.1);
  o = vec4(a, .5 - 1.6 * (fbm((g + vec2(e, 0)) * 2.6 + a * 1.1) - h), .5 - 1.6 * (fbm((g + vec2(0, e)) * 2.6 + a * 1.1) - h), noise(p * 190.) * .6 + noise(p * 83.) * .4);
}`;

// The shadow: how much liquid each ray of the lamp has to cross.
const CAST = HEAD + `in vec2 vAt; out vec4 o;
void main() {
  mat3 back = transpose(uTurn); vec3 a = back * vec3(vAt * 1.25, 1.75), d = back * vec3(0, 0, -1); vec2 r = box(a, d); float s = 0., most = 0.;
  if (r.x < r.y) for (int i = 0; i < 72; i++) { float v = skin(a + d * mix(r.x, r.y, (float(i) + .5) / 72.)); s += smoothstep(.3, .7, v); most = max(most, v); }
  o = vec4(clamp(s * (r.y - r.x) / 72., 0., 1.), smoothstep(.34, .62, most), 0, 1);
}`;

// The fire inside the shadow: rays that go through the liquid, bend twice, and land on the wall.
const FIRE_V = HEAD + `out vec3 vC; uniform float uSide;
void main() {
  vec2 g = (vec2(gl_VertexID % int(uSide), gl_VertexID / int(uSide)) + .5) / uSide * 2. - 1.; mat3 back = transpose(uTurn);
  vec3 o = back * vec3(g * 1.05, 1.75), d = back * vec3(0, 0, -1); vec2 r = box(o, d); vC = vec3(0); gl_Position = vec4(9, 9, 9, 1); gl_PointSize = 1.; if (r.x > r.y) return;
  vec2 h = meet(o, d, max(r.x, 0.), r.y, 70); if (h.y < 1.) return;
  vec3 p = o + d * h.x, n = normalize(lean(p, 1.6) + lean(p, 3.2)), e = refract(d, n, 1. / 1.25); float t = .03, was = 0.;
  for (int i = 0; i < 44; i++) { if (skin(p + e * t) < ISO) break; was = t; t += .034; }
  for (int i = 0; i < 5; i++) { float b = (was + t) * .5; if (skin(p + e * b) < ISO) t = b; else was = b; }
  p += e * t; vec3 m = normalize(lean(p, 1.6) + lean(p, 3.2)), f = refract(e, -m, 1.25); if (dot(f, f) < .1) return;
  vec3 w = uTurn * f, q = uTurn * p; if (w.z > -.15) return;
  vec2 land = q.xy + w.xy / -w.z * (q.z + 1.35); vC = exp(-uDye * t * .55); gl_Position = vec4(land / 1.25, 0, 1); gl_PointSize = 2.;
}`;
const FIRE_F = `#version 300 es
precision highp float; in vec3 vC; out vec4 o; uniform float uEach; void main() { o = vec4(vC * uEach, 1); }`;

const MAIN = HEAD + `in vec2 vAt; out vec4 o; uniform vec4 uEye; uniform vec2 uView;
const vec3 LAMP = vec3(1., .83, .62);
vec3 wall(vec3 p) {
  vec2 q = (p.xy - uCast.xy) / uCast.z, uv = q / 2.5 + .5; float soft = mix(2.2, .4, uCast.w);
  // plaster, lit from the lamp's side
  vec4 g = texture(tWall, p.xy / 8. + .5); vec2 to = normalize(mat2(.82, .57, -.57, .82) * (uCast.xy - uAt.xy) + 1e-4);
  float relief = clamp(1. + dot(g.yz - .5, to) * 1.1, .88, 1.12) * (.98 + .04 * g.a); vec3 stone = mix(vec3(.62, .55, .48), vec3(.74, .68, .60), g.r);
  float r = length((p.xy - uCast.xy) * vec2(.92, 1.)); float pool = 1. / (1. + pow(r / 2.05, 5.)) + .06 / (1. + r * r * .2); vec3 light = LAMP * pool * 1.55 * uMood.x;
  vec3 through = vec3(1), fire = vec3(0), halo = vec3(0);
  if (all(lessThan(abs(q), vec2(1.24)))) {
    float s = 0.; for (int i = 0; i < 12; i++) { float an = float(i) * 2.4, rr = sqrt((float(i) + .5) / 12.) * .012 * soft; s += textureLod(tCast, uv + vec2(cos(an), sin(an)) * rr, soft * .7 - .3).g; } s /= 12.;
    through = mix(vec3(1), vec3(.045, .02, .018), s); fire = textureLod(tFire, uv, 1.).rgb * .65 + textureLod(tFire, uv, 2.4).rgb * .4;
  }
  float edge = smoothstep(1.7, .6, length(q)); halo = textureLod(tCast, clamp(uv, 0., 1.), 5.).r * vec3(.9, .10, .05) * edge * .55;
  vec3 c = stone * (light * (through + fire * uMood.y + halo) * relief + vec3(.012, .013, .022) + vec3(.05, .032, .02) * uMood.x * uMood.w);
  return c * (1. - .35 * smoothstep(1.5, 4.2, length(p.xy)));
}
vec3 room(vec3 o, vec3 d) { // what a ray sees that has left the liquid
  vec3 w = uLamp[2]; float t = (WALL - o.z) / d.z; vec3 c = vec3(.010, .010, .014) + vec3(.05, .035, .028) * smoothstep(-.2, 1., d.y);
  if (d.z < -.02) c = mix(c, wall(o + d * t), smoothstep(-.02, -.16, d.z));
  else {
    // the lamp's large soft window, with its cross bar; a cool strip on the other side; a faint light from below
    vec3 u = uLamp[0], v = uLamp[1]; float k = dot(d, w); vec2 q = vec2(dot(d, u), dot(d, v)) / max(k, .05);
    vec2 e = smoothstep(vec2(.46, .56), vec2(.38, .48), abs(q)); float bars = .35 + .65 * smoothstep(.01, .035, abs(q.x)) * smoothstep(.01, .035, abs(q.y + .04)); if (k > .05) c += vec3(1., .88, .72) * 55. * e.x * e.y * bars * uMood.x;
    vec3 s = normalize(vec3(-w.x, .25, .55)); float z = dot(d, s); vec2 g = vec2(dot(d, normalize(cross(s, vec3(0, 1, 0)))), d.y - .2) / max(z, .05); if (z > .05) c += vec3(.55, .72, 1.) * 9. * smoothstep(.16, .08, abs(g.x)) * smoothstep(1., .5, abs(g.y));
    c += vec3(.30, .12, .07) * .5 * smoothstep(-.1, -.95, d.y);
  }
  return c;
}
vec3 liquid(vec3 p, vec3 d, mat3 out_, vec3 at) { // p and d as the sculpture sees them
  vec3 n = normalize(lean(p, 1.6) * .5 + lean(p, 3.) + lean(p, 4.6)); if (dot(n, d) > -.02) n = normalize(n - d * (dot(n, d) + .02));
  float c = clamp(-dot(n, d), 0., 1.), f = .032 + .968 * pow(1. - c, 5.); vec3 mirror = room(at + out_ * p, out_ * reflect(d, n));
  vec3 e = refract(d, n, 1. / 1.34), q = p, glow = vec3(0), left = vec3(1); float t = .012, step_ = .026; bool open_ = false;
  vec3 seen = vec3(0), ways = vec3(1);
  for (int leg = 0; leg < 2; leg++) {
    float s = .03, was = 0.;
    for (int i = 0; i < 48; i++) {
      vec3 x = q + e * s; if (skin(x) < ISO) break; float l = textureLod(tLit, x * .5 + .5, 0.).r;
      glow += left * (vec3(1., .10, .04) * l * l * 3.3 + vec3(.10, .008, .004)) * step_; left *= exp(-uDye * step_); was = s; s += step_; if (left.r < .02) break;
    }
    for (int k = 0; k < 6; k++) { float b = (was + s) * .5; if (skin(q + e * b) < ISO) s = b; else was = b; } // where exactly it leaves
    q += e * s; vec3 m = normalize(lean(q, 1.5) + lean(q, 3.)), g = refract(e, -m, 1.34);
    if (dot(g, g) > .1) { float back = .03 + .97 * pow(1. - clamp(dot(g, m), 0., 1.), 5.); seen += left * (1. - back) * room(at + out_ * q, out_ * normalize(g)); left *= back; if (leg == 0 && back < .2) break; }
    e = reflect(e, -m); q -= m * .02;
  }
  vec3 a = textureLod(tLit, p * .5 + .5, 1.).rrr; vec3 body = seen + glow * LAMP * uMood.x;
  return mix(body, mirror, f);
}
void main() {
  vec3 o_ = vec3(uEye.xy, uEye.z), d = normalize(vec3(vAt * uView + (uEye.xy * -.0), -uEye.w)); // straight at the wall
  mat3 out_ = uLamp * uTurn, in_ = transpose(out_); vec3 lo = in_ * (o_ - uAt), ld = in_ * d; vec2 r = box(lo, ld);
  vec3 c = wall(o_ + d * ((WALL - o_.z) / d.z));
  if (r.x < r.y) { vec2 h = meet(lo, ld, max(r.x, 0.) + hash(gl_FragCoord.xy) * .008, r.y, 110); float cover = smoothstep(ISO - .07, ISO, h.y); if (cover > 0.) c = mix(c, liquid(lo + ld * h.x, ld, out_, uAt), cover); }
  o = vec4(min(c, vec3(30)), 1);
}`;

const LAST = `#version 300 es
precision highp float; in vec2 vAt; out vec4 o; uniform sampler2D tMain; uniform vec4 uMood; uniform vec2 uSize; uniform float uDark;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec3 film(vec3 x) { // a fit of the ACES film curve (Stephen Hill)
  x = mat3(.59719, .076, .0284, .35458, .90834, .13383, .04823, .01566, .83777) * x; vec3 a = x * (x + .0245786) - .000090537, b = x * (.983729 * x + .432951) + .238081;
  return clamp(mat3(1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602) * (a / b), 0., 1.); }
vec3 soft(vec2 u, float l) { vec2 e = exp2(l) / uSize * .7; return (textureLod(tMain, u + e, l).rgb + textureLod(tMain, u - e, l).rgb + textureLod(tMain, u + vec2(e.x, -e.y), l).rgb + textureLod(tMain, u + vec2(-e.x, e.y), l).rgb) * .25; }
void main() {
  vec2 u = vAt * .5 + .5; vec3 c = textureLod(tMain, u, 0.).rgb; vec3 b = soft(u, 2.) * .4 + soft(u, 3.) * .3 + soft(u, 4.5) * .2 + soft(u, 6.) * .1;
  c += max(b - .35, 0.) * .32; c = film(c * 1.25); c = pow(c, vec3(1. / 2.2)); c *= 1. - .22 * dot(vAt, vAt) * .5; c += (hash(gl_FragCoord.xy + fract(uMood.z) * 91.) - .5) * .022; o = vec4(c * (1. - uDark), 1);
}`;

export function painter(canvas) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, powerPreference: 'high-performance' }); if (!gl) throw Error('no WebGL2');
  const hdr = !!gl.getExtension('EXT_color_buffer_float') || !!gl.getExtension('EXT_color_buffer_half_float'); gl.getExtension('OES_texture_float_linear');
  const build = (vs, fs) => { const p = gl.createProgram(); for (const [k, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const h = gl.createShader(k); gl.shaderSource(h, s); gl.compileShader(h); gl.attachShader(p, h); } gl.linkProgram(p); return { p, u: {} }; };
  const cast = build(FULL, CAST), fire = build(FIRE_V, FIRE_F), main = build(FULL, MAIN), last = build(FULL, LAST), clay = build(FULL, PLASTER), units = { tSkin: 0, tLit: 1, tFar: 2, tCast: 3, tFire: 4, tMain: 5, tWall: 6 };
  const use = q => { if (!q.ok) { if (!gl.getProgramParameter(q.p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(q.p) + gl.getAttachedShaders(q.p).map(s => gl.getShaderInfoLog(s)).join('\n')); q.ok = 1; gl.useProgram(q.p); for (const k in units) { const u = gl.getUniformLocation(q.p, k); if (u) gl.uniform1i(u, units[k]); } } gl.useProgram(q.p); return k => q.u[k] ??= gl.getUniformLocation(q.p, k); };
  gl.bindVertexArray(gl.createVertexArray()); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  const cube = (unit, n, near, mips) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_3D, t); gl.texStorage3D(gl.TEXTURE_3D, mips, gl.R8, n, n, n); gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, near ? gl.NEAREST : mips > 1 ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, near ? gl.NEAREST : gl.LINEAR); for (const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, w, gl.CLAMP_TO_EDGE); };
  cube(0, 128, false, 3); cube(1, 64, false, 1); cube(2, 16, true, 1);
  const sheet = (unit, kind, w, h, mips) => { const t = gl.createTexture(), f = gl.createFramebuffer(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, mips, kind, w, h); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips > 1 ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return { t, f, w, h, unit }; };
  const deep = hdr ? gl.RGBA16F : gl.RGBA8, shade = sheet(3, gl.RGBA8, 384, 384, 8), flame = sheet(4, deep, 384, 384, 6), plaster = sheet(6, gl.RGBA8, 2048, 2048, 12); let stage = null, dry = false;
  const into = (s, mips) => { gl.bindFramebuffer(gl.FRAMEBUFFER, s ? s.f : null); gl.viewport(0, 0, s ? s.w : canvas.width, s ? s.h : canvas.height); }, melt = s => { gl.activeTexture(gl.TEXTURE0 + s.unit); gl.generateMipmap(gl.TEXTURE_2D); };
  const common = (u, s) => { gl.uniformMatrix3fv(u('uTurn'), false, s.turn); gl.uniformMatrix3fv(u('uLamp'), false, s.lamp); gl.uniform3fv(u('uAt'), s.at); gl.uniform4fv(u('uCast'), s.cast); gl.uniform4fv(u('uMood'), s.mood); gl.uniform3fv(u('uDye'), s.dye); };
  const quick = gl.getExtension('KHR_parallel_shader_compile');
  return {
    gl, hdr,
    ready: () => !quick || [cast, fire, main, last, clay].every(q => gl.getProgramParameter(q.p, quick.COMPLETION_STATUS_KHR)),
    liquid(all) { // one block of bytes: skin 128^3, light 64^3, blocks 16^3
      let at = 0; for (const [unit, n] of [[0, 128], [1, 64], [2, 16]]) { gl.activeTexture(gl.TEXTURE0 + unit); gl.texSubImage3D(gl.TEXTURE_3D, 0, 0, 0, 0, n, n, n, gl.RED, gl.UNSIGNED_BYTE, all, at); at += n ** 3; if (!unit) gl.generateMipmap(gl.TEXTURE_3D); }
    },
    draw(s) {
      const w = Math.max(2, Math.round(canvas.width * s.scale)), h = Math.max(2, Math.round(canvas.height * s.scale)); if (!stage || stage.w !== w || stage.h !== h) { if (stage) { gl.deleteTexture(stage.t); gl.deleteFramebuffer(stage.f); } stage = sheet(5, deep, w, h, Math.floor(Math.log2(Math.max(w, h))) + 1); }
      if (!dry) { use(clay); into(plaster); gl.drawArrays(gl.TRIANGLES, 0, 3); melt(plaster); dry = true; }
      const rays = s.scale > .7 ? 420 : 300; let u = use(cast); common(u, s); into(shade); gl.drawArrays(gl.TRIANGLES, 0, 3); melt(shade);
      u = use(fire); common(u, s); gl.uniform1f(u('uSide'), rays); gl.uniform1f(u('uEach'), (384 / rays) ** 2 / 4 * (1.05 / 1.25) ** 2); into(flame); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.drawArrays(gl.POINTS, 0, rays * rays); gl.disable(gl.BLEND); melt(flame);
      u = use(main); common(u, s); gl.uniform4fv(u('uEye'), s.eye); gl.uniform2f(u('uView'), s.view * canvas.width / canvas.height, s.view); into(stage); gl.drawArrays(gl.TRIANGLES, 0, 3); melt(stage);
      u = use(last); gl.uniform4fv(u('uMood'), s.mood); gl.uniform2f(u('uSize'), w, h); gl.uniform1f(u('uDark'), s.dark || 0); into(null); gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}
