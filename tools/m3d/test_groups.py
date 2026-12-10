# -*- coding: utf-8 -*-
"""Testovi grupiranja anatomskih naziva u mišićne grupe.
Pokretanje: python tools/m3d/test_groups.py
Nazivi su doslovni iz Z-Anatomyja (tools/work/mnames.txt).
"""
import os
import sys

try:
    sys.stdout.reconfigure(encoding="utf-8")
except Exception:
    pass

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from groups import group_of, SKIP, GROUPS  # noqa: E402

OK = [
    # --- trup, površinski ---
    ("Clavicular head of pectoralis major muscle", "pect"),
    ("Sternocostal head of pectoralis major muscle", "pect"),
    ("(Abdominal part of pectoralis major muscle)", "pect"),
    ("Serratus anterior muscle", "serratus"),
    ("Latissimus dorsi muscle", "lats"),
    ("Teres major muscle", "teres"),
    ("Descending part of trapezius muscle", "traps_up"),
    ("Transverse part of trapezius muscle", "traps_mid"),
    ("Ascending part of trapezius muscle", "traps_mid"),
    ("Rhomboid major muscle", "rhomboids"),
    ("Rhomboid minor muscle", "rhomboids"),
    # --- rame ---
    ("Clavicular part of deltoid muscle", "delt_ant"),
    ("Acromial part of deltoid muscle", "delt_lat"),
    ("Scapular spinal part of deltoid muscle", "delt_post"),
    ("Supraspinatus muscle", "rotator"),
    ("Infraspinatus muscle", "rotator"),
    ("Teres minor muscle", "rotator"),
    ("Subscapularis muscle", "rotator"),
    # --- ruka ---
    ("Long head of biceps brachii", "biceps"),
    ("Short head of biceps brachii", "biceps"),
    ("Brachialis muscle", "brachialis"),
    ("Brachioradialis muscle", "brachialis"),
    ("Long head of triceps brachii", "triceps"),
    ("Lateral head of triceps brachii", "triceps"),
    ("Medial head of triceps brachii", "triceps"),
    ("Anconeus muscle", "triceps"),
    # --- podlaktica ---
    ("Flexor carpi radialis", "forearm_flex"),
    ("Humeral head of flexor carpi ulnaris", "forearm_flex"),
    ("Flexor digitorum profundus", "forearm_flex"),
    ("Superficial head of pronator teres", "forearm_flex"),
    ("Pronator quadratus", "forearm_flex"),
    ("Extensor carpi radialis longus", "forearm_ext"),
    ("Ulnar head of extensor carpi ulnaris", "forearm_ext"),
    ("Extensor digitorum", "forearm_ext"),
    ("Extensor indicis", "forearm_ext"),
    ("Extensor pollicis longus", "forearm_ext"),
    # --- trbuh i duboka leđa ---
    ("Rectus abdominis muscle", "rectus_abd"),
    ("External abdominal oblique muscle", "obliques"),
    ("Internal abdominal oblique muscle", "obliques"),
    ("Transversus abdominis muscle", "transversus"),
    ("Quadratus lumborum muscle", "ql"),
    ("Multifidus lumborum muscle", "multifidus"),
    ("Multifidus thoracis muscle", "multifidus"),
    ("Iliocostalis lumborum muscle", "erector"),
    ("Iliocostalis thoracis muscle", "erector"),
    ("Longissimus thoracis muscle", "erector"),
    ("Spinalis thoracis muscle", "erector"),
    ("Semispinalis thoracis muscle", "erector"),
    ("Psoas major", "psoas"),
    ("Iliacus muscle", "psoas"),
    # --- kuk ---
    ("Gluteus maximus muscle", "glutmax"),
    ("Gluteus medius muscle", "glutmed"),
    ("Gluteus minimus muscle", "glutmed"),
    ("Tensor fasciae latae", "glutmed"),
    ("Piriformis muscle", "piri"),
    ("Superior gemellus muscle", "piri"),
    ("Inferior gemellus muscle", "piri"),
    ("Obturator internus", "piri"),
    ("Obturator externus", "piri"),
    ("Quadratus femoris muscle", "piri"),
    # --- noga ---
    ("Long head of biceps femoris", "hams"),
    ("Short head of biceps femoris", "hams"),
    ("Semitendinosus muscle", "hams"),
    ("Semimembranosus muscle", "hams"),
    ("Rectus femoris muscle", "quads_rf"),
    ("Vastus lateralis muscle", "quads_vast"),
    ("Vastus medialis muscle", "quads_vast"),
    ("Vastus intermedius muscle", "quads_vast"),
    ("Adductor magnus", "adductors"),
    ("Adductor longus", "adductors"),
    ("(Adductor minimus)", "adductors"),
    ("Gracilis muscle", "adductors"),
    ("Pectineus muscle", "adductors"),
    ("Medial head of gastrocnemius", "gastro"),
    ("Lateral head of gastrocnemius", "gastro"),
    ("Soleus muscle", "soleus"),
    ("Tibialis anterior muscle", "tibialis"),
]

# Nazivi koji NE smiju upasti u sličnu grupu.
NOT = [
    ("Superficial head of pronator teres", "teres"),      # podlaktica, ne teres major
    ("Deep head of pronator teres", "teres"),
    ("Superior oblique muscle", "obliques"),              # očni mišić
    ("Inferior oblique muscle", "obliques"),              # očni mišić
    ("Oblique head of adductor hallucis", "adductors"),   # stopalo
    ("Transverse head of adductor pollicis", "adductors"),# šaka
    ("Abductor digiti minimi of foot", "adductors"),
    ("Extensor digitorum longus", "forearm_ext"),         # potkoljenica
    ("Extensor digitorum brevis", "forearm_ext"),         # stopalo
    ("Extensor hallucis longus", "forearm_ext"),          # stopalo
    ("Flexor digitorum longus", "forearm_flex"),          # potkoljenica
    ("Flexor hallucis brevis", "forearm_flex"),           # stopalo
    ("Multifidus colli muscle", "multifidus"),            # vrat
    ("Iliocostalis colli muscle", "erector"),             # vrat
    ("Longissimus capitis muscle", "erector"),            # glava
    ("Spinalis capitis muscle", "erector"),               # glava
    ("Serratus posterior superior muscle", "serratus"),   # nije serratus anterior
    ("Pectoralis minor muscle", "pect"),                  # dublji, nije veliki prsni
    ("Tibialis posterior muscle", "tibialis"),            # duboki, nije prednji goljenični
]

# Nazivi koje izvoz uopće ne smije uzeti.
SKIPPED = [
    "Subdeltoid bursa",
    "Deltoid fascia",
    "Tendon sheath of tibialis anterior",
    "Tendon of extensor digitorum longus",
    "Extensor retinaculum of wrist",
    "Inferior extensor retinaculum of ankle",
    "Piriformis fascia",
    "Semimembranosus bursa",
]


def main():
    fails = []

    for name, want in OK:
        got = group_of(name)
        if got != want:
            fails.append("%-55s -> %-14s (očekivano %s)" % (name, got, want))

    for name, forbidden in NOT:
        got = group_of(name)
        if got == forbidden:
            fails.append("%-55s -> %-14s (NE SMIJE biti %s)" % (name, got, forbidden))

    for name in SKIPPED:
        if not SKIP(name):
            fails.append("%-55s nije preskočen, a trebao bi biti" % name)

    used = set(w for _, w in OK)
    missing = [g for g in GROUPS if g not in used and g not in ("other", "bone")]
    if missing:
        fails.append("grupe bez ijednog testa: %s" % ", ".join(missing))

    total = len(OK) + len(NOT) + len(SKIPPED) + 1
    for f in fails:
        print("  FAIL " + f)
    if fails:
        print("\n%d od %d provjera pada" % (len(fails), total))
        sys.exit(1)
    print("  ok   %d naziva svrstano točno" % len(OK))
    print("  ok   %d naziva nije upalo u krivu grupu" % len(NOT))
    print("  ok   %d naziva preskočeno" % len(SKIPPED))
    print("  ok   svaka grupa ima barem jedan test")
    print("\nsvih %d provjera prolazi" % total)


main()
