//! The doorway for the page's worker. The grains and what pulls them are handed over as plain memory.
// the loops count like Blood's do, so that the two can be read side by side
#![allow(clippy::needless_range_loop, clippy::manual_is_multiple_of, clippy::chunks_exact_to_as_chunks)]

#[cfg(not(target_arch = "wasm32"))]
pub mod bench;
pub mod frame;
#[cfg(not(feature = "plain"))]
pub mod lanes;
#[cfg(feature = "plain")]
#[path = "lanes_plain.rs"]
pub mod lanes;

#[cfg(target_arch = "wasm32")]
mod doors {
    use crate::frame::{AIR, SHEET, Tank};

    /// What the page writes to and reads from, next to the tank.
    pub struct Desk {
        tank: Tank,
        air: [f32; AIR],
        sheet: Vec<u8>,
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn rs_tank(n: usize) -> *mut Desk { Box::into_raw(Box::new(Desk { tank: Tank::new(n), air: [0.0; AIR], sheet: vec![0; SHEET] })) }

    /// # Safety
    /// Here and below, `d` comes from `rs_tank` and has not been drained.
    #[unsafe(no_mangle)]
    pub unsafe extern "C" fn rs_drain(d: *mut Desk) { drop(unsafe { Box::from_raw(d) }) }

    /// Where the grains lie. It changes with every step.
    #[unsafe(no_mangle)]
    pub unsafe extern "C" fn rs_grains(d: &mut Desk) -> *mut f32 { d.tank.p.as_mut_ptr() }

    #[unsafe(no_mangle)]
    pub unsafe extern "C" fn rs_push(d: &mut Desk, rest: f32) -> *mut f32 {
        d.tank.rest = rest;
        d.tank.push.as_mut_ptr()
    }

    #[unsafe(no_mangle)]
    pub unsafe extern "C" fn rs_air(d: &mut Desk) -> *mut f32 { d.air.as_mut_ptr() }

    #[unsafe(no_mangle)]
    pub unsafe extern "C" fn rs_step(d: &mut Desk) { d.tank.step(&d.air) }

    #[unsafe(no_mangle)]
    pub unsafe extern "C" fn rs_skin(d: &mut Desk, x: f32, y: f32, z: f32) -> *const u8 {
        d.tank.skin(&mut d.sheet, x, y, z);
        d.sheet.as_ptr()
    }
}
