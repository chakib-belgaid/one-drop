//! The same four floats and eight short integers as `lanes.rs`, one number at a time: what the frame costs without vector
//! instructions. Only for the benchmark, with `--features plain` and without `+simd128`.
use core::ops::{Add, Mul, Sub};

#[derive(Clone, Copy)]
pub struct F4([f32; 4]);

macro_rules! each {
    ($n:literal, $a:expr, $b:expr, $f:expr) => {{
        let (a, b, mut out) = ($a, $b, $a);
        let mut i = 0;
        while i < $n {
            out[i] = $f(a[i], b[i]);
            i += 1;
        }
        out
    }};
}

impl F4 {
    #[inline(always)]
    pub fn all(x: f32) -> F4 { F4([x; 4]) }
    #[inline(always)]
    pub fn of(a: [f32; 4]) -> F4 { F4(a) }
    #[inline(always)]
    pub fn get(s: &[f32], at: usize) -> F4 { F4(s[at..at + 4].try_into().unwrap()) }
    #[inline(always)]
    pub fn put(self, s: &mut [f32], at: usize) { s[at..at + 4].copy_from_slice(&self.0) }
    #[inline(always)]
    pub fn array(self) -> [f32; 4] { self.0 }
    #[inline(always)]
    pub fn low(self, b: F4) -> F4 { F4(each!(4, self.0, b.0, |x, y| if x < y { x } else { y })) }
    #[inline(always)]
    pub fn high(self, b: F4) -> F4 { F4(each!(4, self.0, b.0, |x, y| if x > y { x } else { y })) }
}
impl Add for F4 {
    type Output = F4;
    #[inline(always)]
    fn add(self, b: F4) -> F4 { F4(each!(4, self.0, b.0, |x, y| x + y)) }
}
impl Sub for F4 {
    type Output = F4;
    #[inline(always)]
    fn sub(self, b: F4) -> F4 { F4(each!(4, self.0, b.0, |x, y| x - y)) }
}
impl Mul for F4 {
    type Output = F4;
    #[inline(always)]
    fn mul(self, b: F4) -> F4 { F4(each!(4, self.0, b.0, |x, y| x * y)) }
}

#[derive(Clone, Copy)]
pub struct I8([i16; 8]);

impl I8 {
    #[inline(always)]
    pub fn all(x: i16) -> I8 { I8([x; 8]) }
    #[inline(always)]
    pub fn get(s: &[i16], at: usize) -> I8 { I8(s[at..at + 8].try_into().unwrap()) }
    #[inline(always)]
    pub fn put(self, s: &mut [i16], at: usize) { s[at..at + 8].copy_from_slice(&self.0) }
    #[inline(always)]
    pub fn low(self, b: I8) -> I8 { I8(each!(8, self.0, b.0, |x: i16, y| x.min(y))) }
    #[inline(always)]
    pub fn quarter(self) -> I8 { I8(each!(8, self.0, self.0, |x: i16, _| x >> 2)) }
}
impl Add for I8 {
    type Output = I8;
    #[inline(always)]
    fn add(self, b: I8) -> I8 { I8(each!(8, self.0, b.0, |x: i16, y| x.wrapping_add(y))) }
}
