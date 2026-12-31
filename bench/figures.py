#!/usr/bin/env python3
"""Draws the two figures of the article from results/: python3 bench/figures.py FOLDER"""
import json, pathlib, statistics, sys

here, out = pathlib.Path(__file__).parent.parent / "results", pathlib.Path(sys.argv[1])
median = statistics.median
INK, SOFT, LINE = "var(--ink)", "var(--soft)", "var(--line)"
COLOR = {"blood": "var(--coral)", "rust": "var(--c0)", "rust, no vectors": "var(--c1)", "rattle": "var(--c4)", "javascript": "var(--c3)"}
NAME = {"blood": "Blood", "rust": "Rust", "rust, no vectors": "Rust, no vectors", "rattle": "Rattle", "javascript": "JavaScript"}


def text(x, y, s, size=13, fill=INK, anchor="start", weight=400):
    return f'<text x="{x:g}" y="{y:g}" font-size="{size}" font-weight="{weight}" text-anchor="{anchor}" fill="{fill}">{s}</text>'


def line(x, y, u, v, stroke=LINE, width=1, extra=""):
    return f'<line x1="{x:.1f}" y1="{y:.1f}" x2="{u:.1f}" y2="{v:.1f}" stroke="{stroke}" stroke-width="{width}"{extra}/>'


def save(name, height, label, parts):
    (out / name).write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 {height}" style="min-width:0;max-width:600px" role="img" aria-label="{label}">\n' + "\n".join(parts) + "\n</svg>\n")


def rounds(*files):
    return [r for f in files for r in json.load(open(here / f))["rounds"]]


# 1: one frame in every version, in the browser and on Linux
parts, said, y = [text(0, 16, "More than half of the gap is vector instructions.", 15, weight=650), text(0, 36, "Time for one frame (ms), median and range · lower is better", fill=SOFT)], [], 66
for title, files, names in (("In the browser", ("browser-1.json", "browser-2.json"), ("blood", "rust", "rust, no vectors", "javascript")), ("On Linux", ("linux-1.json", "linux-2.json"), ("blood", "rust", "rattle", "javascript"))):
    parts.append(text(0, y, title, 14, weight=650)); y += 12
    for n in names:
        ms = [r[n][0] for r in rounds(*files)]; at = lambda v: 112 + v * 4.5
        parts += [text(0, y + 14, NAME[n], weight=650 if n == "blood" else 400), f'<rect x="112" y="{y + 2}" width="{median(ms) * 4.5:.1f}" height="16" rx="3" fill="{COLOR[n]}"/>',
                  line(at(min(ms)), y + 10, at(max(ms)), y + 10, INK, 1.5), line(at(min(ms)), y + 6, at(min(ms)), y + 14, INK, 1.5), line(at(max(ms)), y + 6, at(max(ms)), y + 14, INK, 1.5),
                  text(400, y + 14, f"{median(ms):.1f}", anchor="end", weight=650)]
        said.append(f"{title}, {NAME[n]}: {median(ms):.1f} ms."); y += 27
    y += 24
save("frame.svg", y - 24, "More than half of the gap is vector instructions. " + " ".join(said), parts)

# 2: the same frame with more and more grains
steps, X, Y = [10, 30, 60, 100, 150], lambda n: 30 + n / 150 * 275, lambda ms: 296 - ms / 60 * 226
parts, said = [text(0, 16, "JavaScript misses 60 frames a second at every size.", 15, weight=650), text(0, 36, "Time for one frame (ms) by thousands of grains · lower is better", fill=SOFT)], []
for v in (0, 20, 40, 60):
    parts += [line(30, Y(v), 305, Y(v)), text(24, Y(v) + 4, v, fill=SOFT, anchor="end")]
parts += [text(X(n), 314, n, fill=SOFT, anchor="middle") for n in steps]
parts += [line(30, Y(1000 / 60), 305, Y(1000 / 60), INK, 1.3, ' stroke-dasharray="5 4"'), text(305, Y(1000 / 60) + 17, "16.7 ms: 60 a second", anchor="end")]
for n, down in (("javascript", 0), ("rust, no vectors", 4), ("rust", 13), ("blood", -4)):
    ms = [median(r[n][0] for r in rounds(f"sweep-{k}k.json")) for k in steps]
    parts.append(f'<polyline points="{" ".join(f"{X(k):.1f},{Y(v):.1f}" for k, v in zip(steps, ms))}" fill="none" stroke="{COLOR[n]}" stroke-width="2.6" stroke-linejoin="round"/>')
    parts += [f'<circle cx="{X(k):.1f}" cy="{Y(v):.1f}" r="3.6" fill="{COLOR[n]}"/>' for k, v in zip(steps, ms)]
    label = NAME[n].split(",")
    parts += [text(314, Y(ms[-1]) + 4 + down - (0 if len(label) == 1 else 6), label[0], weight=650)] + ([text(314, Y(ms[-1]) + 14 + down, "no vectors", weight=650)] if len(label) > 1 else [])
    said.append(f"{NAME[n]}: " + ", ".join(f"{v:.1f} ms at {k},000" for k, v in zip(steps, ms)) + ".")
save("grains.svg", 322, "JavaScript misses 60 frames a second at every size. " + " ".join(said), parts)
