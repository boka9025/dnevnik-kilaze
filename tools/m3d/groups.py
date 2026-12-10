# -*- coding: utf-8 -*-
"""Svrstavanje anatomskih naziva iz Z-Anatomyja u mišićne grupe aplikacije.

group_of(naziv, kolekcija="") vraća jedan od ključeva iz GROUPS.
SKIP(naziv) kaže treba li objekt uopće izvesti.
"""
import re

GROUPS = [
    "pect", "serratus", "delt_ant", "delt_lat", "delt_post", "rotator",
    "biceps", "brachialis", "triceps", "forearm_flex", "forearm_ext",
    "lats", "teres", "traps_up", "traps_mid", "rhomboids",
    "erector", "multifidus", "ql",
    "rectus_abd", "obliques", "transversus", "psoas",
    "glutmax", "glutmed", "piri", "hams",
    "quads_rf", "quads_vast", "adductors",
    "gastro", "soleus", "tibialis",
    "other", "bone",
]

# Potporno tkivo: ne izvozi se. Tensor fasciae latae je mišić, iako mu je
# u nazivu "fasciae", pa ga se izuzima prije provjere.
_SKIP = re.compile(
    r"bursa|bursae|fascia|fasciae|sheath|tendon|ligament|cartilage|"
    r"retinaculum|trochlea|aponeurosis|raphe|septum|capsule",
    re.I,
)
_SKIP_EXCEPT = re.compile(r"tensor fasciae latae", re.I)

# Redoslijed je bitan: prvi pogodak pobjeđuje.
_RULES = [
    ("pect",         r"pectoralis major"),
    ("serratus",     r"serratus anterior"),
    ("delt_ant",     r"clavicular part of deltoid"),
    ("delt_lat",     r"acromial part of deltoid"),
    ("delt_post",    r"spinal part of deltoid"),
    ("rotator",      r"supraspinatus|infraspinatus|teres minor|subscapularis"),
    ("teres",        r"teres major"),
    ("lats",         r"latissimus dorsi"),
    ("traps_up",     r"descending part of trapezius"),
    ("traps_mid",    r"(transverse|ascending) part of trapezius"),
    ("rhomboids",    r"rhomboid (major|minor)"),
    ("biceps",       r"biceps brachii"),
    ("triceps",      r"triceps brachii|anconeus"),
    ("brachialis",   r"\bbrachialis\b|brachioradialis"),
    ("forearm_flex", r"flexor carpi|palmaris longus|"
                     r"flexor digitorum (superficialis|profundus)|"
                     r"flexor pollicis longus|pronator"),
    ("forearm_ext",  r"extensor carpi|extensor digitorum$|"
                     r"extensor digiti minimi$|extensor indicis|"
                     r"extensor pollicis|abductor pollicis longus|supinator"),
    ("rectus_abd",   r"rectus abdominis"),
    ("obliques",     r"(external|internal) abdominal oblique"),
    ("transversus",  r"transversus abdominis"),
    ("ql",           r"quadratus lumborum"),
    ("multifidus",   r"multifidus (lumborum|thoracis)"),
    ("erector",      r"(iliocostalis|longissimus|spinalis|semispinalis) "
                     r"(lumborum|thoracis)"),
    ("psoas",        r"psoas|iliacus"),
    ("glutmax",      r"gluteus maximus"),
    ("glutmed",      r"gluteus (medius|minimus)|tensor fasciae latae"),
    ("piri",         r"piriformis|gemellus|obturator (internus|externus)|"
                     r"quadratus femoris"),
    ("hams",         r"biceps femoris|semitendinosus|semimembranosus"),
    ("quads_rf",     r"rectus femoris"),
    ("quads_vast",   r"vastus"),
    ("adductors",    r"adductor (brevis|longus|magnus|minimus)|gracilis|"
                     r"pectineus"),
    ("gastro",       r"gastrocnemius"),
    ("soleus",       r"soleus"),
    ("tibialis",     r"tibialis anterior"),
]
_RULES = [(g, re.compile(p, re.I)) for g, p in _RULES]

_SIDE = re.compile(r"\.[lrj]$", re.I)


def clean(name):
    """Naziv bez sufiksa strane i bez zagrada oko cijelog naziva."""
    n = _SIDE.sub("", name).strip()
    if n.startswith("(") and n.endswith(")"):
        n = n[1:-1].strip()
    return n


def SKIP(name):
    n = clean(name)
    if _SKIP_EXCEPT.search(n):
        return False
    return bool(_SKIP.search(n))


def group_of(name, collection=""):
    n = clean(name)
    for g, rx in _RULES:
        if rx.search(n):
            return g
    if re.search(r"skeletal system|bone", collection, re.I):
        return "bone"
    return "other"
