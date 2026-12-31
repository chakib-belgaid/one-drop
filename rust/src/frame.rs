//! Everything `src/liquid.blood`, `src/skin.blood` and `src/tank.blood` do for a frame, once more in Rust: the same memory
//! layout, the same arithmetic, the same vectors. rustc compiles this file for the browser and for Linux, and Rattle
//! compiles the very same file for Linux.
use crate::lanes::{F4, I8};

pub const N: usize = 64;
pub const NN: usize = N * N;
pub const NNN: usize = N * N * N;
/// Numbers for one grain: place and density, speed, and the three columns of how its speed changes around it.
pub const GRAIN: usize = 20;
pub const M: usize = 128;
pub const MM: usize = M * M;
pub const MMM: usize = M * M * M;
/// How many numbers say what the world does during one step.
pub const AIR: usize = 21;
/// Bytes for one picture: the skin, the light, and where there is something at all.
pub const SHEET: usize = MMM + NNN + 4096;
const MID: f32 = 32.0;

pub struct Tank {
    pub n: usize,
    pub p: Vec<f32>,
    spare: Vec<f32>,
    cells: Vec<u32>,
    g: Vec<f32>,
    pub push: Vec<f32>,
    pub rest: f32,
    a: Vec<i16>,
    ah: Vec<u8>,
    b: Vec<i16>,
    bh: Vec<u8>,
    lit: Vec<f32>,
    age: usize,
}

impl Tank {
    pub fn new(n: usize) -> Tank {
        Tank {
            n,
            p: vec![0.0f32; n * GRAIN],
            spare: vec![0.0f32; n * GRAIN],
            cells: vec![0u32; NNN + 1],
            g: vec![0.0f32; NNN * 4],
            push: vec![0.0f32; NNN * 4],
            rest: 4.0,
            a: vec![0i16; MMM],
            ah: vec![0u8; MM],
            b: vec![0i16; MMM],
            bh: vec![0u8; MM],
            lit: vec![1.0f32; NNN],
            age: 0,
        }
    }

    /// Puts grains that are close to each other next to each other in memory.
    fn sort(&mut self) {
        let n = self.n;
        self.cells.fill(0);
        for i in 0..n {
            let c = cell(&self.p, i) + 1;
            self.cells[c] = self.cells[c].wrapping_add(1);
        }
        for i in 0..NNN {
            self.cells[i + 1] = self.cells[i + 1].wrapping_add(self.cells[i]);
        }
        for i in 0..n {
            let c = cell(&self.p, i);
            let to = self.cells[c] as usize * GRAIN;
            self.cells[c] = self.cells[c].wrapping_add(1);
            carry(&self.p[i * GRAIN..i * GRAIN + GRAIN], &mut self.spare[to..to + GRAIN]);
        }
        std::mem::swap(&mut self.p, &mut self.spare);
    }

    /// One step of the liquid. `air` holds dt, stiff, thick, hold, calm, drag, spin, jerk, poke, kick, wide, whirl, beat.
    pub fn step(&mut self, air: &[f32; AIR]) {
        if self.age % 12 == 0 {
            self.sort();
        }
        self.age += 1;
        self.g.fill(0.0);
        give(&self.p, self.n, &mut self.g, air[0], self.rest, air[1] * self.rest, air[2] * self.rest);
        settle(&mut self.g, &self.push, air);
        take(&mut self.p, self.n, &self.g, air[0]);
    }

    /// Everything the picture needs, into `out`.
    pub fn skin(&mut self, out: &mut [u8], x: f32, y: f32, z: f32) {
        pour(&self.p, self.n, &mut self.a, &mut self.ah, self.rest);
        // twice in every direction, the second time wider: as smooth as five narrow ones
        soften(&self.a, &self.ah, &mut self.b, &mut self.bh, 1);
        soften(&self.b, &self.bh, &mut self.a, &mut self.ah, 2);
        soften(&self.a, &self.ah, &mut self.b, &mut self.bh, M);
        soften(&self.b, &self.bh, &mut self.a, &mut self.ah, 2 * M);
        soften(&self.a, &self.ah, &mut self.b, &mut self.bh, MM);
        soften(&self.b, &self.bh, &mut self.a, &mut self.ah, 2 * MM);
        pack(&self.a, &self.ah, &mut out[0..MMM]);
        shine(&self.g, &mut self.lit, &mut out[MMM..MMM + NNN], self.rest, [x, y, z]);
        let mut found = [0u8; 4096];
        blocks(&out[0..MMM], &self.ah, &mut found);
        out[MMM + NNN..SHEET].copy_from_slice(&found);
    }
}

#[inline(always)]
fn carry(from: &[f32], to: &mut [f32]) {
    F4::get(from, 0).put(to, 0);
    F4::get(from, 4).put(to, 4);
    F4::get(from, 8).put(to, 8);
    F4::get(from, 12).put(to, 12);
    F4::get(from, 16).put(to, 16);
}

#[inline(always)]
fn whole(x: f32) -> usize {
    x as i32 as usize
}

#[inline(always)]
fn cell(p: &[f32], i: usize) -> usize {
    let s = &p[i * GRAIN..i * GRAIN + 3];
    (whole(s[2]) * N + whole(s[1])) * N + whole(s[0])
}

/// Adds to three nodes side by side: one check for the whole row.
#[inline(always)]
fn add_row(row: &mut [f32], a: F4, b: F4, c: F4) {
    (F4::get(row, 0) + a).put(row, 0);
    (F4::get(row, 4) + b).put(row, 4);
    (F4::get(row, 8) + c).put(row, 8);
}

#[inline(always)]
fn weights(f: f32) -> [f32; 3] {
    [0.5 * (1.5 - f) * (1.5 - f), 0.75 - (f - 1.0) * (f - 1.0), 0.5 * (f - 0.5) * (f - 0.5)]
}

/// Puts what the grains carry on the grid. Row by row along x, so that three nodes lie side by side.
#[inline(never)]
fn give(p: &[f32], n: usize, g: &mut [f32], dt: f32, rest: f32, stiff: f32, thick: f32) {
    let k = dt * 4.0;
    for c in 0..n {
        let s = &p[c * GRAIN..c * GRAIN + GRAIN];
        let v = F4::get(s, 4);
        let c0 = F4::get(s, 8);
        let c1 = F4::get(s, 12);
        let c2 = F4::get(s, 16);
        let dens = s[3];
        let bx = whole(s[0] - 0.5);
        let by = whole(s[1] - 0.5);
        let bz = whole(s[2] - 0.5);
        let fx = s[0] - bx as i32 as f32;
        let fy = s[1] - by as i32 as f32;
        let fz = s[2] - bz as i32 as f32;

        // pressure pushes back when there are too many grains, and never pulls
        let r = (dens / rest).min(2.5);
        let press = (stiff * (r * r - 1.0)).max(0.0);
        let vol = k / dens.max(0.2);
        let a = vol * press;
        let b = vol * thick;
        // the affine part: m*C - vol*4*dt*(-p + thick*(C + C^T))
        let c01 = (s[9] + s[12]) * b;
        let c02 = (s[10] + s[16]) * b;
        let c12 = (s[14] + s[17]) * b;
        let q0 = c0 + F4::of([a - 2.0 * b * s[8], -c01, -c02, 0.0]);
        let q1 = c1 + F4::of([-c01, a - 2.0 * b * s[13], -c12, 0.0]);
        let q2 = c2 + F4::of([-c02, -c12, a - 2.0 * b * s[18], 0.0]);

        let wx = weights(fx);
        let wy = weights(fy);
        let wz = weights(fz);
        let corner = v - q0 * F4::all(fx) - q1 * F4::all(fy) - q2 * F4::all(fz);
        let base = ((bz * N + by) * N + bx) * 4;
        for kz in 0..3 {
            let layer = corner + q2 * F4::all(kz as f32);
            for jy in 0..3 {
                let w = wy[jy] * wz[kz];
                let m0 = layer + q1 * F4::all(jy as f32);
                let m1 = m0 + q0;
                let m2 = m1 + q0;
                let i = base + (kz * NN + jy * N) * 4;
                add_row(&mut g[i..i + 12], m0 * F4::all(w * wx[0]), m1 * F4::all(w * wx[1]), m2 * F4::all(w * wx[2]));
            }
        }
    }
}

/// Turns what lies on the grid into speeds, and lets the outside world push. Everything is seen from the sculpture, which
/// itself may be turning: that is why the liquid swings outwards and lags behind.
#[inline(never)]
fn settle(g: &mut [f32], push: &[f32], air: &[f32; AIR]) {
    let [dt, _, _, hold, calm, drag, ox, oy, oz, jx, jy, jz, px, py, pz, kx, ky, kz, wide, whirl, beat] = *air;
    for z in 0..N {
        let rz = z as f32 - MID;
        for y in 0..N {
            let ry = y as f32 - MID;
            let row = (z * N + y) * N * 4;
            let nodes = &mut g[row..row + N * 4];
            let pull = &push[row..row + N * 4];
            for x in 0..N {
                let q = &mut nodes[x * 4..x * 4 + 4];
                let m = q[3];
                if m > 0.0 {
                    let h = &pull[x * 4..x * 4 + 4];
                    let k = 1.0 / m;
                    let vx = q[0] * k;
                    let vy = q[1] * k;
                    let vz = q[2] * k;
                    let rx = x as f32 - MID;
                    // turning: the grid's own frame speeds up, swings the liquid out, and bends its way
                    let sx = oy * rz - oz * ry + 2.0 * vx;
                    let sy = oz * rx - ox * rz + 2.0 * vy;
                    let sz = ox * ry - oy * rx + 2.0 * vz;
                    let fx = -(jy * rz - jz * ry) - (oy * sz - oz * sy);
                    let fy = -(jz * rx - jx * rz) - (oz * sx - ox * sz);
                    let fz = -(jx * ry - jy * rx) - (ox * sy - oy * sx);
                    let ex = rx + MID - px;
                    let ey = ry + MID - py;
                    let ez = rz + MID - pz;
                    let near = 1.0 / (1.0 + (ex * ex + ey * ey + ez * ez) * wide);
                    let near = near * near;
                    let slow = 1.0 / (1.0 + dt * (drag + (calm - drag) * h[3]));
                    let wx = (vx + dt * (hold * h[0] + fx + kx * near - whirl * rz + beat * rx)) * slow;
                    let wy = (vy + dt * (hold * h[1] + fy + ky * near + beat * ry)) * slow;
                    let wz = (vz + dt * (hold * h[2] + fz + kz * near + whirl * rx + beat * rz)) * slow;
                    // nothing may cross more than most of a cell in one step
                    let fast = wx * wx + wy * wy + wz * wz;
                    let cap = if fast > 0.5 { (0.5 / fast).sqrt() } else { 1.0 };
                    F4::of([wx * cap, wy * cap, wz * cap, m]).put(q, 0);
                }
            }
        }
    }
}

/// Gives the grains their speed back, and moves them.
#[inline(never)]
fn take(p: &mut [f32], n: usize, g: &[f32], dt: f32) {
    let lo = F4::all(2.0);
    let hi = F4::all(N as f32 - 3.0);
    for c in 0..n {
        let s = &mut p[c * GRAIN..c * GRAIN + GRAIN];
        let x = F4::get(s, 0);
        let bx = whole(s[0] - 0.5);
        let by = whole(s[1] - 0.5);
        let bz = whole(s[2] - 0.5);
        let fx = s[0] - bx as i32 as f32;
        let fy = s[1] - by as i32 as f32;
        let fz = s[2] - bz as i32 as f32;
        let wx = weights(fx);
        let wx0 = F4::all(wx[0]);
        let wx1 = F4::all(wx[1]);
        let wx2 = F4::all(wx[2]);
        let wy = weights(fy);
        let wz = weights(fz);
        let base = ((bz * N + by) * N + bx) * 4;
        let mut v = F4::all(0.0);
        let mut c0 = F4::all(0.0);
        let mut c1 = F4::all(0.0);
        let mut c2 = F4::all(0.0);
        for kz in 0..3 {
            for jy in 0..3 {
                let i = base + (kz * NN + jy * N) * 4;
                let nodes = &g[i..i + 12];
                let n0 = F4::get(nodes, 0) * wx0;
                let n1 = F4::get(nodes, 4) * wx1;
                let n2 = F4::get(nodes, 8) * wx2;
                let w = F4::all(wy[jy] * wz[kz]);
                let row = (n0 + n1 + n2) * w;
                v = v + row;
                c0 = c0 + (n1 + n2 + n2) * w;
                c1 = c1 + row * F4::all(jy as f32);
                c2 = c2 + row * F4::all(kz as f32);
            }
        }
        // the columns were summed from the corner: move them to the grain
        let four = F4::all(4.0);
        let e0 = ((c0 - v * F4::all(fx)) * four).array();
        let e1 = ((c1 - v * F4::all(fy)) * four).array();
        let e2 = ((c2 - v * F4::all(fz)) * four).array();
        let to = (x + v * F4::all(dt)).high(lo).low(hi).array();
        let u = v.array();
        F4::of([to[0], to[1], to[2], u[3]]).put(s, 0);
        F4::of([u[0], u[1], u[2], 1.0]).put(s, 4);
        F4::of([e0[0], e0[1], e0[2], 0.0]).put(s, 8);
        F4::of([e1[0], e1[1], e1[2], 0.0]).put(s, 12);
        F4::of([e2[0], e2[1], e2[2], 0.0]).put(s, 16);
    }
}

/// Adds to two boxes side by side, and to the two a row further: one check for all four.
#[inline(always)]
fn pour4(v: &mut [i16], a: [f32; 4]) {
    v[0] = v[0].wrapping_add(a[0].to_bits() as i16);
    v[1] = v[1].wrapping_add(a[1].to_bits() as i16);
    v[M] = v[M].wrapping_add(a[2].to_bits() as i16);
    v[M + 1] = v[M + 1].wrapping_add(a[3].to_bits() as i16);
}

/// Marks two rows next to each other.
#[inline(always)]
fn mark(has: &mut [u8]) {
    has[0] = 1;
    has[1] = 1;
}

/// Pours every grain into the eight boxes around it.
#[inline(never)]
fn pour(p: &[f32], n: usize, v: &mut [i16], has: &mut [u8], rest: f32) {
    for r in 0..MM {
        if has[r] != 0 {
            v[r * M..r * M + M].fill(0);
            has[r] = 0;
        }
    }
    let unit = 1024.0 * 8.0 / rest;
    for c in 0..n {
        let x = (F4::get(p, c * GRAIN) * F4::all(2.0) - F4::all(0.5)).array();
        let bx = whole(x[0]);
        let by = whole(x[1]);
        let bz = whole(x[2]);
        let fx = x[0] - bx as i32 as f32;
        let fy = x[1] - by as i32 as f32;
        let fz = x[2] - bz as i32 as f32;
        let r = bz * M + by;
        let i = r * M + bx;
        // the eight shares, four at a time; adding this number leaves the whole part in the lowest bits
        let whole = F4::all(8388608.0);
        let gx = 1.0 - fx;
        let gy = 1.0 - fy;
        let flat = F4::of([gx * gy, fx * gy, gx * fy, fx * fy]) * F4::all(unit);
        let near = (flat * F4::all(1.0 - fz) + whole).array();
        let far = (flat * F4::all(fz) + whole).array();
        pour4(&mut v[i..i + M + 2], near);
        pour4(&mut v[i + MM..i + MM + M + 2], far);
        mark(&mut has[r..r + 2]);
        mark(&mut has[r + M..r + M + 2]);
    }
}

#[inline(always)]
fn smooth_row(before: &[i16], here: &[i16], after: &[i16], out: &mut [i16]) {
    let top = I8::all(8000);
    let mut i = 0;
    while i < M {
        let h = I8::get(here, i).low(top);
        (I8::get(before, i).low(top) + h + h + I8::get(after, i).low(top)).quarter().put(out, i);
        i += 8;
    }
}

/// One smoothing, (before + 2 * here + after) / 4, along x (step 1), y (step M) or z (step MM), or twice as wide.
#[inline(never)]
fn soften(a: &[i16], ah: &[u8], b: &mut [i16], bh: &mut [u8], step: usize) {
    let rows = step / M;
    for r in 0..MM {
        let z = r / M;
        let y = r % M;
        let edge = z < 3 || y < 3 || z > M - 4 || y > M - 4;
        if !edge && (ah[r] | ah[r - rows] | ah[r + rows]) != 0 {
            let at = r * M;
            smooth_row(&a[at - step..at - step + M], &a[at..at + M], &a[at + step..at + step + M], &mut b[at..at + M]);
            bh[r] = 1;
        } else if bh[r] != 0 {
            b[r * M..r * M + M].fill(0);
            bh[r] = 0;
        }
    }
}

/// Writes the boxes as bytes: 128 is the skin.
#[inline(never)]
fn pack(a: &[i16], ah: &[u8], out: &mut [u8]) {
    for r in 0..MM {
        let to = &mut out[r * M..r * M + M];
        if ah[r] == 0 {
            to.fill(0);
        } else {
            let row = &a[r * M..r * M + M];
            for i in 0..M {
                to[i] = (row[i] >> 2).min(255) as u8;
            }
        }
    }
}

/// The most there is in each block of 8 x 8 x 8 boxes or right next to it, for skipping empty space.
#[inline(never)]
fn blocks(skin: &[u8], ah: &[u8], out: &mut [u8; 4096]) {
    let mut most = [0u8; 4096];
    for r in 0..MM {
        if ah[r] != 0 {
            let row = &skin[r * M..r * M + M];
            let k = (r / M / 8 * 16 + r % M / 8) * 16;
            for x in 0..16 {
                let mut m = most[k + x];
                for j in 0..8 {
                    m = m.max(row[x * 8 + j]);
                }
                most[k + x] = m;
            }
        }
    }
    for z in 0..16usize {
        for y in 0..16usize {
            for x in 0..16usize {
                let mut m = 0u8;
                for c in z.saturating_sub(1)..(z + 2).min(16) {
                    for b in y.saturating_sub(1)..(y + 2).min(16) {
                        for a in x.saturating_sub(1)..(x + 2).min(16) {
                            m = m.max(most[(c * 16 + b) * 16 + a]);
                        }
                    }
                }
                out[(z * 16 + y) * 16 + x] = m;
            }
        }
    }
}

/// How much of the lamp's light is left in every cell. `g` holds the weight on the grid, `l` is the way the light goes.
/// It walks from the lamp's side slice by slice, each cell looking back to where its light came from.
#[inline(never)]
fn shine(g: &[f32], lit: &mut [f32], out: &mut [u8], rest: f32, l: [f32; 3]) {
    let b = [l[0].abs(), l[1].abs(), l[2].abs()];
    let main: usize = if b[0] >= b[1] && b[0] >= b[2] { 0 } else if b[1] >= b[2] { 1 } else { 2 };
    let steps = [1, N, NN];
    let ua: usize = if main == 0 { 1 } else { 0 };
    let va: usize = if main == 2 { 1 } else { 2 };
    let sm = steps[main];
    let su = steps[ua];
    let sv = steps[va];
    let ahead = l[main] > 0.0;
    let du = -l[ua] / b[main];
    let dv = -l[va] / b[main];
    let far = (1.0 + du * du + dv * dv).sqrt() * 0.16 / rest;
    // the shift is the same for every slice
    let fu = du + 1.0;
    let fv = dv + 1.0;
    let iu = whole(fu);
    let iv = whole(fv);
    let tu = fu - iu as f32;
    let tv = fv - iv as f32;
    let w00 = (1.0 - tu) * (1.0 - tv);
    let w10 = tu * (1.0 - tv);
    let w01 = (1.0 - tu) * tv;
    let w11 = tu * tv;
    for k in 0..N {
        let slice = (if ahead { k } else { N - 1 - k }) * sm;
        for v in 0..N {
            let v0 = v + iv;
            for u in 0..N {
                let i = slice + v * sv + u * su;
                let u0 = u + iu;
                if k == 0 || v0 < 1 || u0 < 1 || v0 >= N || u0 >= N {
                    lit[i] = 1.0;
                } else {
                    let back = if ahead { slice - sm } else { slice + sm };
                    let j = back + (v0 - 1) * sv + (u0 - 1) * su;
                    let t = lit[j] * w00 + lit[j + su] * w10 + lit[j + sv] * w01 + lit[j + su + sv] * w11;
                    let d = g[i * 4 + 3];
                    lit[i] = if d > 0.0 { t / (1.0 + d * far) } else { t };
                }
            }
        }
    }
    for i in 0..NNN {
        out[i] = (lit[i] * 255.0) as i32 as u8;
    }
}
