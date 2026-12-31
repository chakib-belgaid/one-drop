#!/usr/bin/env python3
"""Reads what native.py and browser.mjs saved: python3 bench/table.py [--to LANGUAGE] RUN.json [RUN.json]...

The ratios are to the first language, or to the one after --to, taken within each round, with a 95% interval of the middle ratio from 4,000 resamples.
A difference counts only if that interval leaves out 1 in every run given here.
"""
import json, random, statistics, sys

given = sys.argv[1:]
to = given[1] if given[0] == "--to" else None
runs = [json.load(open(p)) for p in (given[2:] if to else given)]
names, median = list(runs[0]["rounds"][0]), statistics.median


def interval(r):
    rng = random.Random(1)
    m = sorted(median(rng.choices(r, k=len(r))) for _ in range(4000))
    return m[100], m[3899]


first = to or names[0]
print(f"{runs[0]['where']}, {runs[0]['grains']:,} grains, rounds: {', '.join(str(len(r['rounds'])) for r in runs)}")
for name in names:
    every = [r[name] for run in runs for r in run["rounds"]]
    ms = [e[0] for e in every]
    line = f"{name:<22}{median(ms):7.2f} ms ({min(ms):.2f} to {max(ms):.2f})  step {median(e[1] for e in every):5.2f}  skin {median(e[2] for e in every):5.2f}  {max(r['differ'][name] for r in runs):>5} bytes differ"
    if name != first:
        ratios = [[r[name][0] / r[first][0] for r in run["rounds"]] for run in runs]
        spans = [interval(r) for r in ratios]
        clear = all(a > 1 for a, _ in spans) or all(b < 1 for _, b in spans)
        line += f"  {median(sum(ratios, [])):.3f}x " + " ".join(f"[{a:.3f}, {b:.3f}]" for a, b in spans) + ("" if clear else "  inconclusive")
    print(line)
