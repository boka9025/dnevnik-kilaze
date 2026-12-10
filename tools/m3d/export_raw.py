# -*- coding: utf-8 -*-
"""Izvoz mišića i kostiju iz Z-Anatomyja u sirovi binarni format.

Pokretanje:
  blender.exe -b Startup.blend --disable-autoexec -P export_raw.py -- \
      groups_dir raw.json raw.bin

raw.bin: po dijelu Float32 pozicije (x,y,z) pa Uint32 indeksi, bez poravnanja.
Koordinate: iz Blenderovih (x, y, z) u (x, z, -y) — Y gore, prednja strana na +z.
"""
import json
import os
import struct
import sys

import bpy

argv = sys.argv[sys.argv.index("--") + 1:]
GROUPS_DIR, OUT_JSON, OUT_BIN = argv[0], argv[1], argv[2]
sys.path.insert(0, GROUPS_DIR)
from groups import group_of, SKIP  # noqa: E402

MUSCLE_COLL = "4: Muscular system"
BONE_COLL = "1: Skeletal system"


def collections_of(ob):
    return ";".join(c.name for c in ob.users_collection)


def main():
    dg = bpy.context.evaluated_depsgraph_get()
    parts = []
    pos_off = 0
    skipped = 0

    with open(OUT_BIN, "wb") as fb:
        for ob in bpy.data.objects:
            if ob.type != "MESH":
                continue
            name = ob.name
            # .i, .j i .g su oznake i spremnici bez geometrije; .l/.r su strane,
            # a srednji dijelovi tijela (kralješci, križna kost, prsna kost,
            # lubanja) nemaju sufiks. Bez njih bi kostur ostao bez kralježnice.
            if name.lower().endswith((".i", ".j", ".g")):
                continue
            colls = collections_of(ob)
            is_muscle = MUSCLE_COLL in colls
            is_bone = BONE_COLL in colls
            if not (is_muscle or is_bone):
                continue
            if SKIP(name):
                skipped += 1
                continue

            try:
                me = ob.evaluated_get(dg).to_mesh()
            except Exception:
                continue
            if me is None or len(me.vertices) == 0:
                continue

            me.transform(ob.matrix_world)
            me.calc_loop_triangles()
            tris = me.loop_triangles
            if len(tris) == 0:
                ob.evaluated_get(dg).to_mesh_clear()
                continue

            # pozicije: Blender (x, y, z) -> (x, z, -y)
            buf = bytearray()
            for v in me.vertices:
                co = v.co
                buf += struct.pack("<3f", co.x, co.z, -co.y)
            idx = bytearray()
            for t in tris:
                a, b, c = t.vertices
                idx += struct.pack("<3I", a, b, c)

            g = "bone" if is_bone and not is_muscle else group_of(name, colls)
            parts.append({
                "n": name[:-2] if name.lower().endswith((".l", ".r")) else name,
                "s": name[-1].lower() if name.lower().endswith((".l", ".r")) else "m",
                "g": g,
                "vc": len(me.vertices),
                "ic": len(tris) * 3,
                "po": pos_off,
                "io": pos_off + len(buf),
            })
            fb.write(buf)
            fb.write(idx)
            pos_off += len(buf) + len(idx)

            ob.evaluated_get(dg).to_mesh_clear()

    with open(OUT_JSON, "w", encoding="utf-8") as f:
        json.dump({"parts": parts}, f, ensure_ascii=False)

    by = {}
    for p in parts:
        by[p["g"]] = by.get(p["g"], 0) + p["ic"] // 3
    print("ZAPISANO %d dijelova, %.1f MB" % (len(parts), pos_off / 1e6))
    print("preskoceno potporno tkivo: %d" % skipped)
    for g in sorted(by, key=lambda k: -by[k]):
        print("  %-14s %8d trokuta" % (g, by[g]))
    print("UKUPNO %d trokuta" % sum(by.values()))


main()
