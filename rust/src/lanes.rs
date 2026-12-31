//! Four floats or eight short integers at a time, for rustc: WebAssembly's vectors in the browser, SSE outside of it.
//! `rattle/lanes.rs` is the same for Rattle.
#[cfg(target_arch = "wasm32")]
use core::arch::wasm32::*;
#[cfg(target_arch = "x86_64")]
use core::arch::x86_64::*;
use core::ops::{Add, Mul, Sub};

#[cfg(target_arch = "wasm32")]
mod raw {
    pub use super::*;
    pub type F = v128;
    pub type I = v128;
}
#[cfg(target_arch = "x86_64")]
mod raw {
    pub use super::*;
    pub type F = __m128;
    pub type I = __m128i;
}

/// Picks the instruction for the machine. All of them are part of what every build here assumes.
macro_rules! op {
    ($wasm:expr, $x86:expr) => {{
        #[cfg(target_arch = "wasm32")]
        #[allow(unused_unsafe)]
        let v = unsafe { $wasm };
        #[cfg(target_arch = "x86_64")]
        #[allow(unused_unsafe)]
        let v = unsafe { $x86 };
        v
    }};
}

#[derive(Clone, Copy)]
pub struct F4(raw::F);

impl F4 {
    #[inline(always)]
    pub fn all(x: f32) -> F4 { F4(op!(f32x4_splat(x), _mm_set1_ps(x))) }
    #[inline(always)]
    pub fn of(a: [f32; 4]) -> F4 { F4(op!(f32x4(a[0], a[1], a[2], a[3]), _mm_setr_ps(a[0], a[1], a[2], a[3]))) }
    #[inline(always)]
    pub fn get(s: &[f32], at: usize) -> F4 {
        let s = &s[at..at + 4];
        F4(op!(v128_load(s.as_ptr() as *const v128), _mm_loadu_ps(s.as_ptr())))
    }
    #[inline(always)]
    pub fn put(self, s: &mut [f32], at: usize) {
        let s = &mut s[at..at + 4];
        op!(v128_store(s.as_mut_ptr() as *mut v128, self.0), _mm_storeu_ps(s.as_mut_ptr(), self.0))
    }
    #[inline(always)]
    pub fn array(self) -> [f32; 4] {
        let mut a = [0.0; 4];
        self.put(&mut a, 0);
        a
    }
    #[inline(always)]
    pub fn low(self, b: F4) -> F4 { F4(op!(f32x4_pmin(self.0, b.0), _mm_min_ps(self.0, b.0))) }
    #[inline(always)]
    pub fn high(self, b: F4) -> F4 { F4(op!(f32x4_pmax(self.0, b.0), _mm_max_ps(self.0, b.0))) }
}
impl Add for F4 {
    type Output = F4;
    #[inline(always)]
    fn add(self, b: F4) -> F4 { F4(op!(f32x4_add(self.0, b.0), _mm_add_ps(self.0, b.0))) }
}
impl Sub for F4 {
    type Output = F4;
    #[inline(always)]
    fn sub(self, b: F4) -> F4 { F4(op!(f32x4_sub(self.0, b.0), _mm_sub_ps(self.0, b.0))) }
}
impl Mul for F4 {
    type Output = F4;
    #[inline(always)]
    fn mul(self, b: F4) -> F4 { F4(op!(f32x4_mul(self.0, b.0), _mm_mul_ps(self.0, b.0))) }
}

#[derive(Clone, Copy)]
pub struct I8(raw::I);

impl I8 {
    #[inline(always)]
    pub fn all(x: i16) -> I8 { I8(op!(i16x8_splat(x), _mm_set1_epi16(x))) }
    #[inline(always)]
    pub fn get(s: &[i16], at: usize) -> I8 {
        let s = &s[at..at + 8];
        I8(op!(v128_load(s.as_ptr() as *const v128), _mm_loadu_si128(s.as_ptr() as *const __m128i)))
    }
    #[inline(always)]
    pub fn put(self, s: &mut [i16], at: usize) {
        let s = &mut s[at..at + 8];
        op!(v128_store(s.as_mut_ptr() as *mut v128, self.0), _mm_storeu_si128(s.as_mut_ptr() as *mut __m128i, self.0))
    }
    #[inline(always)]
    pub fn low(self, b: I8) -> I8 { I8(op!(i16x8_min(self.0, b.0), _mm_min_epi16(self.0, b.0))) }
    #[inline(always)]
    pub fn quarter(self) -> I8 { I8(op!(i16x8_shr(self.0, 2), _mm_srai_epi16::<2>(self.0))) }
}
impl Add for I8 {
    type Output = I8;
    #[inline(always)]
    fn add(self, b: I8) -> I8 { I8(op!(i16x8_add(self.0, b.0), _mm_add_epi16(self.0, b.0))) }
}
