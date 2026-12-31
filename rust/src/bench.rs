//! The test bench outside the browser. `bench/run.sh` says how it is used; Blood and Rattle do the same.
//! speed START SHEET: reads grains, moves them for 60 steps, times 60 frames, and writes the last sheet.
use crate::frame::{AIR, GRAIN, NNN, SHEET, Tank};
use std::time::Instant;

pub fn run() {
    let mut args = std::env::args().skip(1);
    let start = std::fs::read(args.next().unwrap()).unwrap();
    let f: Vec<f32> = start.chunks_exact(4).map(|b| f32::from_le_bytes([b[0], b[1], b[2], b[3]])).collect();
    let n = f[0] as usize;
    let mut air = [0.0f32; AIR];
    air.copy_from_slice(&f[2..2 + AIR]);
    let mut t = Tank::new(n);
    t.rest = f[1];
    let at = 2 + AIR;
    t.push.copy_from_slice(&f[at..at + NNN * 4]);
    t.p.copy_from_slice(&f[at + NNN * 4..at + NNN * 4 + n * GRAIN]);
    let mut sheet = vec![0u8; SHEET];
    for _ in 0..60 {
        t.step(&air);
    }
    let mut steps: Vec<u64> = Vec::new();
    let mut skins: Vec<u64> = Vec::new();
    for _ in 0..60 {
        let a = Instant::now();
        t.step(&air);
        let b = Instant::now();
        t.skin(&mut sheet, -0.4, -0.3, -0.87);
        skins.push(b.elapsed().as_nanos() as u64);
        steps.push(b.duration_since(a).as_nanos() as u64);
    }
    let line: Vec<String> = (0..60).map(|i| format!("{}:{}", steps[i], skins[i])).collect();
    println!("{}", line.join(" "));
    std::fs::write(args.next().unwrap(), &sheet).unwrap();
}
