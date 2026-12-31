#!/bin/bash
# bench/library.sh RATTLE SOURCE: compiles Rattle's standard library, without proofs, by the steps of its bazel/rules.bzl.
# RATTLE is a folder with bin/rattle, SOURCE a checkout of https://github.com/anthropics/rattle at the commit it was built from.
set -euo pipefail
mkdir -p "$1/lib"; home=$(cd "$1" && pwd); lib=$home/lib; cd "$2/rattle"
uses() { case $1 in core) ;; os | global) echo core ;; access) echo core os ;; heap) echo core access os ;; alloc) echo core global ;; std) echo core access alloc global heap os ;; esac; }
below() { case $1 in core) ;; heap) echo core os access ;; std) echo core os access global alloc heap ;; *) uses "$1" ;; esac; }
for it in core os access heap global alloc std; do
  to=$lib/$it one=(--library-crates "$it" --crate-name "$it") root=library/$it/src/lib.rt given=() bodies=()
  for o in $(uses "$it"); do given+=(--interface "$lib/$o.rti" --codegen-interface "$lib/$o.rtc"); done
  for o in $(below "$it"); do bodies+=("$lib/$o.rtb"); done
  "$home/bin/rattle" interface "${one[@]}" --output "$to.rti" --codegen-output "$to.rtc" "${given[@]}" "$root"
  "$home/bin/rattle" bodies "${one[@]}" --output "$to.rtb" --export-output "$to.rtg" "${given[@]}" "$root"
  "$home/bin/rattle" object "${one[@]}" --output "$to.rto" "$to.rtb" "${bodies[@]}" -O3
  ln -sf "$it.rto" "$to.rts"
done
