//! The test bench for Rattle. `bench/run.sh` puts `rust/src/frame.rs` and `rust/src/bench.rs` next to this file, exactly as
//! rustc gets them; only the vectors in `lanes.rs` are its own.
mod bench;
mod frame;
mod lanes;

fn main() {
    bench::run()
}
