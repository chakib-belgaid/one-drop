#!/usr/bin/env python3
"""Times the same frame outside of the browser: python3 bench/native.py SAVE.json GRAINS ROUNDS LANGUAGE=COMMAND...

Each command is called with a start file and a place for the last picture data, one after the other on one processor core, in
an order that turns every round. A time is the middle one of 60 frames, after 60 to warm up. The first command also makes the
start file (`COMMAND make GRAINS FILE`), so it has to be Blood's; its `run` is added. `bench/table.py` reads what this saves.
"""
import json, os, shlex, statistics, subprocess, sys, tempfile

save, grains, rounds, given = sys.argv[1], sys.argv[2], int(sys.argv[3]), [a.split("=", 1) for a in sys.argv[4:]]
core = ["taskset", "-c", str(max(os.sched_getaffinity(0)))]
all_, first = [], given[0][0]
with tempfile.TemporaryDirectory(dir=os.environ.get("BENCH_TMP")) as at:
    start = f"{at}/start"
    subprocess.run([*shlex.split(given[0][1]), "make", grains, start], check=True)
    os.chmod(start, 0o644)
    for i in range(rounds):
        now = {}
        for name, command in given[i % len(given):] + given[:i % len(given)]:
            line = subprocess.run([*core, *shlex.split(command), *(["run"] if name == first else []), start, f"{at}/{name}"], check=True, capture_output=True, text=True).stdout
            frames = [tuple(int(t) / 1e6 for t in f.split(":")) for f in line.split()]
            now[name] = [round(statistics.median(x), 3) for x in ([a + b for a, b in frames], [a for a, _ in frames], [b for _, b in frames])]
        all_.append({name: now[name] for name, _ in given})
    sheets = {name: open(f"{at}/{name}", "rb").read() for name, _ in given}
differ = {name: sum(a != b for a, b in zip(sheets[first], s)) for name, s in sheets.items()}
with open(save, "w") as f:
    f.write(json.dumps({"where": "Linux", "grains": int(grains), "bytes": len(sheets[first]), "differ": differ})[:-1] + ', "rounds": [\n' + ",\n".join(map(json.dumps, all_)) + "\n]}\n")
