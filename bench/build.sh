#!/bin/bash
# bench/build.sh OUT: builds the page's two modules, and the benchmark in every language into OUT.
# RATTLE is a folder with bin/rattle and, in lib/, its standard library, compiled from https://github.com/anthropics/rattle at
# 3237c1496 (see bench/library.sh). BOX, if given, is put before each call of Rattle and of what it made.
set -euo pipefail
cd "$(dirname "$0")/.."; mkdir -p "$1"; out=$(cd "$1" && pwd); away="--remap-path-prefix=$HOME= --remap-path-prefix=$PWD="
wasm=wasm32-unknown-unknown linux=x86_64-unknown-linux-gnu
rust() { RUSTFLAGS="$1 $away" cargo build -q --manifest-path rust/Cargo.toml --release --target-dir "$out/cargo" "${@:2}"; }
blood build onedrop -o onedrop.wasm --emit cdylib --opt 3 --target $wasm
rust "-C target-feature=+simd128" --lib --target $wasm && cp "$out/cargo/$wasm/release/onedrop.wasm" rust.wasm
# the same without vector instructions, to see what they are worth
rust "" --lib --target $wasm --features plain && cp "$out/cargo/$wasm/release/onedrop.wasm" "$out/plain.wasm"
# outside of the browser: AVX2 for all, which Blood and Rattle assume by themselves
blood build onedrop.speed.main -o "$out/blood" --release
rust "-C target-cpu=x86-64-v3 -C overflow-checks=yes" --bin speed --target $linux && cp "$out/cargo/$linux/release/speed" "$out/rust-checked"
rust "-C target-cpu=x86-64-v3" --bin speed --target $linux && cp "$out/cargo/$linux/release/speed" "$out/rust"
if [ -n "${RATTLE:-}" ]; then
  mkdir -p "$out/crate"; cp rattle/*.rs rust/src/frame.rs rust/src/bench.rs "$out/crate/"
  given=(); for it in core os access heap global alloc std; do given+=("$it=$RATTLE/lib/$it.rti"); done
  ${BOX:-} "$RATTLE/bin/rattle" build --unproved -O3 --crate-name onedrop --output "$out/rattle" \
    --library-crates core,os,access,heap,global,alloc,std "${given[@]}" "onedrop=$out/crate/main.rs,core,std"
fi
