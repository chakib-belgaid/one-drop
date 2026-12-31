//! Four floats or eight short integers at a time, for Rattle: its own `std::simd`. `rust/src/lanes.rs` is the same for rustc.
use std::ops::{Add, Mul, Sub};
use std::simd::prelude::*;

#[derive(Clone, Copy)]
pub struct F4(f32x4);

impl F4 {
    #[inline(always)]
    pub fn all(x: f32) -> F4 { F4(f32x4::splat(x)) }
    #[inline(always)]
    pub fn of(a: [f32; 4]) -> F4 { F4(f32x4::from_array(a)) }
    #[inline(always)]
    pub fn get(s: &[f32], at: usize) -> F4 { F4(f32x4::from_slice(&s[at..at + 4])) }
    #[inline(always)]
    pub fn put(self, s: &mut [f32], at: usize) { self.0.copy_to_slice(&mut s[at..at + 4]) }
    #[inline(always)]
    pub fn array(self) -> [f32; 4] { self.0.to_array() }
    #[inline(always)]
    pub fn low(self, b: F4) -> F4 { F4(self.0.simd_min(b.0)) }
    #[inline(always)]
    pub fn high(self, b: F4) -> F4 { F4(self.0.simd_max(b.0)) }
}
impl Add for F4 {
    type Output = F4;
    #[inline(always)]
    fn add(self, b: F4) -> F4 { F4(self.0 + b.0) }
}
impl Sub for F4 {
    type Output = F4;
    #[inline(always)]
    fn sub(self, b: F4) -> F4 { F4(self.0 - b.0) }
}
impl Mul for F4 {
    type Output = F4;
    #[inline(always)]
    fn mul(self, b: F4) -> F4 { F4(self.0 * b.0) }
}

#[derive(Clone, Copy)]
pub struct I8(i16x8);

impl I8 {
    #[inline(always)]
    pub fn all(x: i16) -> I8 { I8(i16x8::splat(x)) }
    #[inline(always)]
    pub fn get(s: &[i16], at: usize) -> I8 { I8(i16x8::from_slice(&s[at..at + 8])) }
    #[inline(always)]
    pub fn put(self, s: &mut [i16], at: usize) { self.0.copy_to_slice(&mut s[at..at + 8]) }
    #[inline(always)]
    pub fn low(self, b: I8) -> I8 { I8(self.0.simd_min(b.0)) }
    #[inline(always)]
    pub fn quarter(self) -> I8 { I8(self.0 >> i16x8::splat(2)) }
}
impl Add for I8 {
    type Output = I8;
    #[inline(always)]
    fn add(self, b: I8) -> I8 { I8(self.0 + b.0) }
}
