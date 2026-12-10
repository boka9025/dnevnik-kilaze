"""Ispis svih mesh objekata iz .blend datoteke.

Pokretanje:
  blender.exe -b Startup.blend --disable-autoexec -P list_names.py -- izlaz.txt

Format retka: naziv<TAB>kolekcije (odvojene ';')<TAB>broj poligona
"""
import sys
import bpy


def main():
    argv = sys.argv
    out = argv[argv.index("--") + 1] if "--" in argv else "names.txt"

    rows = []
    for ob in bpy.data.objects:
        if ob.type != "MESH":
            continue
        colls = ";".join(c.name for c in ob.users_collection)
        polys = len(ob.data.polygons) if ob.data else 0
        rows.append("%s\t%s\t%d" % (ob.name, colls, polys))

    with open(out, "w", encoding="utf-8") as f:
        f.write("\n".join(rows))
        f.write("\n")
    print("ZAPISANO %d mesh objekata u %s" % (len(rows), out))


main()
