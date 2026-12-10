# -*- coding: utf-8 -*-
"""Izvještaj: koliko mišića i trokuta upada u koju grupu.
Pokretanje: python tools/m3d/report_groups.py tools/work/names.txt
"""
import os
import sys
try:
    sys.stdout.reconfigure(encoding="utf-8")
except Exception:
    pass
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from groups import group_of, SKIP, GROUPS  # noqa: E402

path = sys.argv[1]
counts, tris, samples = {}, {}, {}
skipped = 0
for line in open(path, encoding="utf-8"):
    parts = line.rstrip("\n").split("\t")
    if len(parts) < 3:
        continue
    name, colls, n = parts[0], parts[1], int(parts[2])
    if "4: Muscular system" not in colls:
        continue
    if not name.lower().endswith((".l", ".r")):
        continue
    if SKIP(name):
        skipped += 1
        continue
    g = group_of(name, colls)
    counts[g] = counts.get(g, 0) + 1
    tris[g] = tris.get(g, 0) + n
    samples.setdefault(g, []).append(name)

print("%-14s %6s %10s" % ("grupa", "mreža", "trokuta"))
for g in GROUPS:
    if g in counts:
        print("%-14s %6d %10d" % (g, counts[g], tris[g]))
prazne = [g for g in GROUPS if g not in counts and g not in ("bone",)]
print("\npreskočeno (potporno tkivo): %d" % skipped)
print("prazne grupe: %s" % (", ".join(prazne) if prazne else "nema"))
print("\nuzorak iz 'other' (%d mreža):" % counts.get("other", 0))
for s in sorted(samples.get("other", []))[:40]:
    print("   ", s)
