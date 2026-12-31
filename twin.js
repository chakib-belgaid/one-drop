// Everything `src/liquid.blood`, `src/skin.blood` and `src/tank.blood` do for a frame, once more in JavaScript: the same
// memory layout and the same arithmetic, typed arrays only, nothing allocated while it runs, the inner loops unrolled by
// hand. JavaScript has no vector instructions, so it takes the numbers one at a time. This is here for the comparison only.
const N = 64, NN = N * N, NNN = N * N * N, L = NNN * 4, G = 20, M = 128, MM = M * M, MMM = M * M * M, MID = 32;

export class Twin {
  constructor(n) {
    this.n = n; this.p = new Float32Array(n * G); this.spare = new Float32Array(n * G); this.cells = new Uint32Array(NNN + 1); this.g = new Float32Array(L); this.push = new Float32Array(L); this.rest = 4;
    this.a = new Int16Array(MMM); this.b = new Int16Array(MMM); this.ah = new Uint8Array(MM); this.bh = new Uint8Array(MM); this.lit = new Float32Array(NNN).fill(1); this.most = new Uint8Array(4096); this.age = 0;
  }
  sort() {
    const { n, p, spare, cells } = this; cells.fill(0);
    for (let c = 0, at = 0; c < n; c++, at += G) cells[((p[at + 2] | 0) * N + (p[at + 1] | 0)) * N + (p[at] | 0) + 1]++;
    for (let i = 0; i < NNN; i++) cells[i + 1] += cells[i];
    for (let c = 0, at = 0; c < n; c++, at += G) { let to = cells[((p[at + 2] | 0) * N + (p[at + 1] | 0)) * N + (p[at] | 0)]++ * G; for (let k = 0; k < G; k++) spare[to + k] = p[at + k]; }
    this.p = spare; this.spare = p;
  }
  step(a) {
    if (this.age++ % 12 === 0) this.sort();
    this.g.fill(0); give(this.p, this.n, this.g, a[0], this.rest, a[1] * this.rest, a[2] * this.rest); settle(this.g, this.push, a); take(this.p, this.n, this.g, a[0]);
  }
  skin(out, x, y, z) {
    const { a, ah, b, bh } = this; pour(this.p, this.n, a, ah, this.rest);
    for (const s of [1, M, MM]) { soften(a, ah, b, bh, s); soften(b, bh, a, ah, 2 * s); }
    pack(a, ah, out); shine(this.g, this.lit, out, this.rest, x, y, z); blocks(out, ah, this.most);
  }
}

function give(p, n, g, dt, rest, stiff, thick) {
  const k = dt * 4; let at = 0;
  for (let c = 0; c < n; c++, at += G) {
    const px = p[at], py = p[at + 1], pz = p[at + 2], dens = p[at + 3], bx = (px - .5) | 0, by = (py - .5) | 0, bz = (pz - .5) | 0, fx = px - bx, fy = py - by, fz = pz - bz;
    const r = Math.min(dens / rest, 2.5), press = Math.max(stiff * (r * r - 1), 0), vol = k / Math.max(dens, .2), a = vol * press, b = vol * thick, b2 = 2 * b;
    const c00 = p[at + 8], c01 = p[at + 9], c02 = p[at + 10], c10 = p[at + 12], c11 = p[at + 13], c12 = p[at + 14], c20 = p[at + 16], c21 = p[at + 17], c22 = p[at + 18];
    const s01 = (c01 + c10) * b, s02 = (c02 + c20) * b, s12 = (c12 + c21) * b;
    const q00 = c00 + a - b2 * c00, q01 = c01 - s01, q02 = c02 - s02, q10 = c10 - s01, q11 = c11 + a - b2 * c11, q12 = c12 - s12, q20 = c20 - s02, q21 = c21 - s12, q22 = c22 + a - b2 * c22;
    const wx0 = .5 * (1.5 - fx) * (1.5 - fx), wx1 = .75 - (fx - 1) * (fx - 1), wx2 = .5 * (fx - .5) * (fx - .5);
    const wy0 = .5 * (1.5 - fy) * (1.5 - fy), wy1 = .75 - (fy - 1) * (fy - 1), wy2 = .5 * (fy - .5) * (fy - .5);
    const wz0 = .5 * (1.5 - fz) * (1.5 - fz), wz1 = .75 - (fz - 1) * (fz - 1), wz2 = .5 * (fz - .5) * (fz - .5);
    let lx = p[at + 4] - q00 * fx - q10 * fy - q20 * fz, ly = p[at + 5] - q01 * fx - q11 * fy - q21 * fz, lz = p[at + 6] - q02 * fx - q12 * fy - q22 * fz;
    let layer = ((bz * N + by) * N + bx) * 4;
    for (let kz = 0; kz < 3; kz++) {
      const wz = kz === 0 ? wz0 : kz === 1 ? wz1 : wz2; let mx = lx, my = ly, mz = lz, i = layer;
      for (let jy = 0; jy < 3; jy++) {
        const w = (jy === 0 ? wy0 : jy === 1 ? wy1 : wy2) * wz, w0 = w * wx0, w1 = w * wx1, w2 = w * wx2;
        g[i] += mx * w0; g[i + 1] += my * w0; g[i + 2] += mz * w0; g[i + 3] += w0;
        g[i + 4] += (mx + q00) * w1; g[i + 5] += (my + q01) * w1; g[i + 6] += (mz + q02) * w1; g[i + 7] += w1;
        g[i + 8] += (mx + q00 + q00) * w2; g[i + 9] += (my + q01 + q01) * w2; g[i + 10] += (mz + q02 + q02) * w2; g[i + 11] += w2;
        mx += q10; my += q11; mz += q12; i += N * 4;
      }
      lx += q20; ly += q21; lz += q22; layer += NN * 4;
    }
  }
}

function settle(g, push, a) {
  const dt = a[0], hold = a[3], calm = a[4], drag = a[5], ox = a[6], oy = a[7], oz = a[8], jx = a[9], jy = a[10], jz = a[11], px = a[12], py = a[13], pz = a[14], kx = a[15], ky = a[16], kz = a[17], wide = a[18], whirl = a[19], beat = a[20];
  let i = 0;
  for (let z = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++, i += 4) {
    const m = g[i + 3]; if (!(m > 0)) continue; const k = 1 / m, vx = g[i] * k, vy = g[i + 1] * k, vz = g[i + 2] * k, rx = x - MID, ry = y - MID, rz = z - MID;
    const sx = oy * rz - oz * ry + 2 * vx, sy = oz * rx - ox * rz + 2 * vy, sz = ox * ry - oy * rx + 2 * vz;
    const fx = -(jy * rz - jz * ry) - (oy * sz - oz * sy), fy = -(jz * rx - jx * rz) - (oz * sx - ox * sz), fz = -(jx * ry - jy * rx) - (ox * sy - oy * sx);
    const ex = x - px, ey = y - py, ez = z - pz, n1 = 1 / (1 + (ex * ex + ey * ey + ez * ez) * wide), near = n1 * n1, slow = 1 / (1 + dt * (drag + (calm - drag) * push[i + 3]));
    const wx = (vx + dt * (hold * push[i] + fx + kx * near - whirl * rz + beat * rx)) * slow, wy = (vy + dt * (hold * push[i + 1] + fy + ky * near + beat * ry)) * slow, wz = (vz + dt * (hold * push[i + 2] + fz + kz * near + whirl * rx + beat * rz)) * slow;
    const fast = wx * wx + wy * wy + wz * wz, cap = fast > .5 ? Math.sqrt(.5 / fast) : 1; g[i] = wx * cap; g[i + 1] = wy * cap; g[i + 2] = wz * cap;
  }
}

function take(p, n, g, dt) {
  const lo = 2, hi = N - 3; let at = 0;
  for (let c = 0; c < n; c++, at += G) {
    const px = p[at], py = p[at + 1], pz = p[at + 2], bx = (px - .5) | 0, by = (py - .5) | 0, bz = (pz - .5) | 0, fx = px - bx, fy = py - by, fz = pz - bz;
    const wx0 = .5 * (1.5 - fx) * (1.5 - fx), wx1 = .75 - (fx - 1) * (fx - 1), wx2 = .5 * (fx - .5) * (fx - .5);
    const wy0 = .5 * (1.5 - fy) * (1.5 - fy), wy1 = .75 - (fy - 1) * (fy - 1), wy2 = .5 * (fy - .5) * (fy - .5);
    const wz0 = .5 * (1.5 - fz) * (1.5 - fz), wz1 = .75 - (fz - 1) * (fz - 1), wz2 = .5 * (fz - .5) * (fz - .5);
    let vx = 0, vy = 0, vz = 0, m = 0, a0 = 0, a1 = 0, a2 = 0, b0 = 0, b1 = 0, b2 = 0, d0 = 0, d1 = 0, d2 = 0, layer = ((bz * N + by) * N + bx) * 4;
    for (let kz = 0; kz < 3; kz++) {
      const wz = kz === 0 ? wz0 : kz === 1 ? wz1 : wz2; let i = layer;
      for (let jy = 0; jy < 3; jy++) {
        const w = (jy === 0 ? wy0 : jy === 1 ? wy1 : wy2) * wz, w0 = w * wx0, w1 = w * wx1, w2 = w * wx2;
        const x1 = g[i + 4] * w1, y1 = g[i + 5] * w1, z1 = g[i + 6] * w1, x2 = g[i + 8] * w2, y2 = g[i + 9] * w2, z2 = g[i + 10] * w2;
        const rx = g[i] * w0 + x1 + x2, ry = g[i + 1] * w0 + y1 + y2, rz = g[i + 2] * w0 + z1 + z2;
        m += g[i + 3] * w0 + g[i + 7] * w1 + g[i + 11] * w2; vx += rx; vy += ry; vz += rz;
        a0 += x1 + x2 + x2; a1 += y1 + y2 + y2; a2 += z1 + z2 + z2; b0 += rx * jy; b1 += ry * jy; b2 += rz * jy; d0 += rx * kz; d1 += ry * kz; d2 += rz * kz; i += N * 4;
      }
      layer += NN * 4;
    }
    p[at] = Math.min(Math.max(px + vx * dt, lo), hi); p[at + 1] = Math.min(Math.max(py + vy * dt, lo), hi); p[at + 2] = Math.min(Math.max(pz + vz * dt, lo), hi); p[at + 3] = m;
    p[at + 4] = vx; p[at + 5] = vy; p[at + 6] = vz; p[at + 7] = 1;
    p[at + 8] = (a0 - vx * fx) * 4; p[at + 9] = (a1 - vy * fx) * 4; p[at + 10] = (a2 - vz * fx) * 4;
    p[at + 12] = (b0 - vx * fy) * 4; p[at + 13] = (b1 - vy * fy) * 4; p[at + 14] = (b2 - vz * fy) * 4;
    p[at + 16] = (d0 - vx * fz) * 4; p[at + 17] = (d1 - vy * fz) * 4; p[at + 18] = (d2 - vz * fz) * 4;
  }
}

function pour(p, n, v, has, rest) {
  for (let r = 0; r < MM; r++) if (has[r]) { v.fill(0, r * M, r * M + M); has[r] = 0; }
  const unit = 8192 / rest; let at = 0;
  for (let c = 0; c < n; c++, at += G) {
    const px = p[at] * 2 - .5, py = p[at + 1] * 2 - .5, pz = p[at + 2] * 2 - .5, bx = px | 0, by = py | 0, bz = pz | 0, fx = px - bx, fy = py - by, fz = pz - bz, r = bz * M + by, i = r * M + bx;
    const gx = 1 - fx, gy = 1 - fy, u1 = unit * fz, u0 = unit - u1, a0 = gx * gy, a1 = fx * gy, a2 = gx * fy, a3 = fx * fy;
    v[i] += (a0 * u0 + .5) | 0; v[i + 1] += (a1 * u0 + .5) | 0; v[i + M] += (a2 * u0 + .5) | 0; v[i + M + 1] += (a3 * u0 + .5) | 0;
    v[i + MM] += (a0 * u1 + .5) | 0; v[i + MM + 1] += (a1 * u1 + .5) | 0; v[i + MM + M] += (a2 * u1 + .5) | 0; v[i + MM + M + 1] += (a3 * u1 + .5) | 0;
    has[r] = 1; has[r + 1] = 1; has[r + M] = 1; has[r + M + 1] = 1;
  }
}

function soften(a, ah, b, bh, step) {
  const rows = (step / M) | 0;
  for (let r = 0; r < MM; r++) {
    const z = (r / M) | 0, y = r % M;
    if (z > 2 && y > 2 && z < M - 3 && y < M - 3 && (ah[r] | ah[r - rows] | ah[r + rows])) {
      for (let i = r * M, e = i + M; i < e; i++) { const h = a[i], l = a[i - step], n = a[i + step]; b[i] = ((l < 8000 ? l : 8000) + 2 * (h < 8000 ? h : 8000) + (n < 8000 ? n : 8000)) >> 2; }
      bh[r] = 1;
    } else if (bh[r]) { b.fill(0, r * M, r * M + M); bh[r] = 0; }
  }
}

function pack(a, ah, out) { for (let r = 0; r < MM; r++) if (!ah[r]) out.fill(0, r * M, r * M + M); else for (let i = r * M, e = i + M; i < e; i++) { const v = a[i] >> 2; out[i] = v > 255 ? 255 : v; } }

function shine(g, lit, out, rest, lx, ly, lz) {
  const l = [lx, ly, lz], b = l.map(Math.abs), main = b[0] >= b[1] && b[0] >= b[2] ? 0 : b[1] >= b[2] ? 1 : 2, st = [1, N, NN], ua = main === 0 ? 1 : 0, va = main === 2 ? 1 : 2, sm = st[main], su = st[ua], sv = st[va], ahead = l[main] > 0;
  const du = -l[ua] / b[main], dv = -l[va] / b[main], far = Math.sqrt(1 + du * du + dv * dv) * .16 / rest, fu = du + 1, fv = dv + 1, iu = fu | 0, iv = fv | 0, tu = fu - iu, tv = fv - iv, w00 = (1 - tu) * (1 - tv), w10 = tu * (1 - tv), w01 = (1 - tu) * tv, w11 = tu * tv;
  for (let k = 0; k < N; k++) {
    const slice = (ahead ? k : N - 1 - k) * sm, back = ahead ? slice - sm : slice + sm;
    for (let v = 0; v < N; v++) { const v0 = v + iv; for (let u = 0; u < N; u++) {
      const i = slice + v * sv + u * su, u0 = u + iu; if (k === 0 || v0 < 1 || u0 < 1 || v0 >= N || u0 >= N) { lit[i] = 1; continue; }
      const j = back + (v0 - 1) * sv + (u0 - 1) * su, t = lit[j] * w00 + lit[j + su] * w10 + lit[j + sv] * w01 + lit[j + su + sv] * w11, d = g[i * 4 + 3]; lit[i] = d > 0 ? t / (1 + d * far) : t;
    } }
  }
  for (let i = 0; i < NNN; i++) out[MMM + i] = (lit[i] * 255) | 0;
}

function blocks(out, ah, most) {
  most.fill(0);
  for (let r = 0; r < MM; r++) if (ah[r]) { const k = (((r / M | 0) >> 3) * 16 + ((r % M) >> 3)) * 16; for (let x = 0; x < 16; x++) { let m = most[k + x]; for (let j = r * M + x * 8, e = j + 8; j < e; j++) if (out[j] > m) m = out[j]; most[k + x] = m; } }
  for (let z = 0; z < 16; z++) for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { let m = 0; for (let c = Math.max(z - 1, 0); c < Math.min(z + 2, 16); c++) for (let b = Math.max(y - 1, 0); b < Math.min(y + 2, 16); b++) for (let a = Math.max(x - 1, 0); a < Math.min(x + 2, 16); a++) { const v = most[(c * 16 + b) * 16 + a]; if (v > m) m = v; } out[MMM + NNN + (z * 16 + y) * 16 + x] = m; }
}
