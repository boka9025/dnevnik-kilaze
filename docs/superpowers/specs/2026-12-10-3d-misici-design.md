# 3D prikaz mišića po vježbi — dizajn

Datum: 2026-12-10 · Status: čeka odobrenje

## Namjera i zašto

Uz svaku vježbu želimo prikaz preko cijelog zaslona s pravim 3D modelom ljudskog
tijela na kojem su obojeni mišići koje ta vježba radi: glavni jednom bojom,
pomoćni drugom. Model se okreće prstom, dodirom na mišić piše mu se naziv, a
klikom na mišić iz popisa kamera se glatko približi tom mišiću.

Zašto: sadašnji 2D lik tijela (36 elipsa i pravokutnika) govori samo grubo
"negdje u predjelu prsa". Korisnik trenira total body i bira oko 6 vježbi iz
bazena po treningu, pa mu je važno vidjeti stvarno pokrivanje — i prepoznati
mišić na spravi u teretani.

## Ciljevi

- Pravi anatomski model, mišić po mišić, iz Z-Anatomyja.
- Gumb „3D" u detalju vježbe otvara prikaz preko cijelog zaslona.
- Rotiranje, zumiranje, gumbi Sprijeda / Straga / Bok.
- Dodir na mišić ispiše njegov naziv (HR i EN) i stranu.
- Strelice s nazivima za istaknute mišiće, uz rubove, bez preklapanja.
- Klik na mišić iz popisa ispod modela = glatki prelet kamere (~650 ms) na njega.
- Duboki mišići: ostali mišići automatski postanu prozirni kad je istaknut
  duboki mišić; gumbom se to uključuje i isključuje.
- Gumb „Kostur".
- Sve radi offline, nakon prvog otvaranja 3D prikaza.

## Ne-ciljevi

- 3D ne zamjenjuje postojeći 2D lik tijela. 2D ostaje svugdje gdje je sad
  (ikone od 40 px u popisima, rutine, detalj vježbe, prikaz tijekom treninga).
  3D je dodatak iza gumba.
- Nema animacije pokreta vježbe. Model je statičan.
- Nema 3D-a na kartici rutine ni tijekom treninga u ovoj verziji.
- Nema mijenjanja modela podataka. Ni jedan zapis u `localStorage` se ne dira.

## Anti-ciljevi (ovo bi značilo neuspjeh i da sve "radi")

- Da se izgubi i jedan korisnikov maksimum, trening ili mjera.
- Da aplikacija prestane raditi offline.
- Da se obično korištenje aplikacije (upis seta tijekom treninga) uspori zato
  što negdje visi 3D kod ili model.

## Ograničenja

- Jedan korisnik, iPhone, Safari, PWA s početnog zaslona.
- Nema build koraka ni ovisnosti. Sve je obični HTML/CSS/JS.
- GitHub Pages, javni repozitorij. Korisnikovi podaci nikad ne idu u repozitorij.
- Podaci žive samo u `localStorage` pod `dnevnik-kilaze-v1`.
- Dogovorena granica veličine: do ~5 MB, i to se smije učitati tek kad se 3D
  prvi put otvori.
- Z-Anatomy je CC BY-SA 4.0 (ShareAlike): izvedena datoteka modela mora nositi
  istu licencu, uz navođenje izvora.

## Razmotreni pristupi

**A. Sve iz Z-Anatomyja — odabrano.**
Jedan izvor za sve mišiće i kosti. Blenderom se izvade mreže, pojednostave
meshoptimizerom, grupiraju po nazivu i zapakiraju u binarnu datoteku.
Za: sve proporcije se poklapaju, jedna licenca, svi mišići koje vježbe trebaju
postoje. Protiv: najdulja priprema (preuzimanja oko 2 GB, obrada do sat vremena).

**B. human-atlas kao baza, Z-Anatomy za ono što fali — odbačeno.**
Brže, jer je human-atlas već u web formatu. Ali human-atlasu nedostaju rectus
abdominis, latissimus dorsi, quadratus lumborum, transversus abdominis,
internal oblique i multifidus — a to su mišići koje korisnikove vježbe itekako
rade. To su dva različita tijela: latissimus iz jednog ne sjeda na leđa drugog,
pa bi se poravnavalo ručno i svejedno bi se vidjelo.

**C. Gotov pojednostavljen model s neta — odbačeno.**
Najbrže, ali takvi modeli nemaju mišiće razdvojene u zasebne objekte, pa se ne
može obojati pojedini mišić — a to je cijela poanta.

## Odluke o izvedbi

Ovo su odluke koje sam donio ja, uz obrazloženje, ne stvari koje je korisnik
tražio:

- **Prijenosni Blender umjesto `pip install bpy`.** Na računalu su Python 3.15
  i 3.12; bpy modul postoji samo za 3.11. Preuzme se Blender kao zip i pokrene
  `blender --background --python`. Ne dira postojeće Python instalacije.
- **Prava `.bin` datoteka umjesto base64.** Base64 je u originalnoj
  specifikaciji bio nužan samo dok je aplikacija bila Claude artifact. GitHub
  Pages servira `.bin` normalno, a base64 bi datoteku bespotrebno povećao za
  trećinu.
- **Novija three.js verzija (r16x, ES moduli) umjesto r128.** r128 je iz 2021.
  i njegov `OrbitControls` zna zapinjati na novijem iOS Safariju.
- **Model se učitava tek pri prvom otvaranju 3D prikaza**, dinamičkim unosom
  skripte. Dok korisnik ne pritisne „3D", aplikacija se ponaša točno kao danas.
- **Service worker dobiva zasebnu strategiju za `m3d/`**: cache-first i
  trajno, jer se model ne mijenja između verzija. Ostatak ostaje
  stale-while-revalidate kakav je sad.
- **Vlastite vježbe** (`custom`, id počinje s „c") nemaju upisane mišiće, samo
  skupinu. Za njih 3D prikaže tipične mišiće te skupine i to napiše.

## Tehnička izvedba

### Priprema modela (jednokratno, lokalno)

1. Preuzeti prijenosni Blender i `Z-Anatomy.zip` iz
   `github.com/Z-Anatomy/Models-of-human-anatomy` u zasebnu privremenu mapu.
2. Blenderovom skriptom uzeti mesh objekte iz kolekcija „4: Muscular system" i
   „1: Skeletal system" čija imena završavaju na `.l` ili `.r`; preskočiti
   bursa / fascia / sheath / tendon / ligament / cartilage. Primijeniti world
   matricu, trianguliranje.
3. Koordinate: Blender je Z-gore. Pretvorba u (x, z, −y) tako da je Y gore, a
   prednja strana tijela gleda prema +z.
4. Svakom objektu dodijeliti grupu regexom po anatomskom nazivu (popis grupa
   niže). Što ne upada ni u jednu grupu: `other` za mišiće, `bone` za kosti.
5. Pojednostaviti meshoptimizerom (`MeshoptSimplifier.simplify`, `LockBorder`)
   na ukupno ~300 tisuća trokuta: mišići koje vježbe ističu ~20 %, ostali
   mišići ~8 %, kosti ~3,5 %.
6. Zapakirati u `m3d/body.json` (zaglavlje: granice, popis grupa, po dijelu
   naziv, strana, grupa, offset, broj točaka i indeksa) + `m3d/body.bin`
   (pozicije kvantizirane u Int16 prema granicama, indeksi Uint16, Uint32 ako
   dio ima >65535 točaka, poravnato na 4 bajta). Normale se računaju u
   pregledniku (`computeVertexNormals`).
7. Privremena mapa s Blenderom i izvornim modelom se briše.

### Preglednik

- Boje: glavni mišići `#c4161c`, pomoćni `#f28c82`, ostali mišići `#b98580`,
  kosti `#e9e1cf`. `MeshStandardMaterial`, hemisferno svjetlo + dva usmjerena.
- Početni pogled: straga ako je ijedan istaknuti mišić stražnji (gluteusi,
  hamstrings, erector, QL, lats, trapezi), inače sprijeda.
- Duboki mišići (transversus, internal oblique, psoas, QL, multifidus,
  piriformis, gluteus medius): kad ih vježba ističe, ostali mišići se
  automatski prikažu prozirno (opacity ~0,14, `depthWrite false`).
- Strelice: oznaka „Engleski naziv (hrvatski naziv)". Sidro je točka mreže
  najbliža težištu mišića, jedna strana tijela. Oznake naizmjence uz lijevi i
  desni rub, poredane po visini bez preklapanja, SVG linija i točka do sidra,
  ažurirane svaki kadar projekcijom kamere. Glavni: tamnocrveni rub, puna
  linija. Pomoćni: svjetlocrveni rub, isprekidana.
- Dodir na mišić: raycast, samo ako nije bilo povlačenja.
- Na dnu: „3D model: Z-Anatomy (CC BY-SA 4.0), temeljen na BodyParts3D
  © The Database Center for Life Science (CC BY 4.0); pojednostavljen i
  prilagođen."

### Objava

1. Povezati ovu mapu s `github.com/boka9025/dnevnik-kilaze` (`git init`,
   remote, prvi commit). Suvišna podmapa `dnevnik-kilaze/` se briše.
2. Korisnik prije objave izveze backup iz Profila.
3. `APP_VERSION` u `index.html` i `CACHE` u `sw.js` na isti datum.
4. Provjera: `node --check` nad skriptom, pa klik-test u headless Chromiumu s
   WebGL-om (`--use-gl=swiftshader`) na širini 390 px: uvoz backupa, pokretanje
   treninga, unos maksimuma, otvaranje 3D-a, fokus kamere, offline.
   Jedna snimka pogleda sprijeda i jedna nakon fokusa.

## Što ostaje izvođaču

- Točni regexi za grupiranje po nazivu (nazivi u Z-Anatomyju su latinski i
  treba ih provjeriti na stvarnim podacima).
- Točni postoci pojednostavljenja, da se pogodi ~300 tisuća trokuta.
- Raspored oznaka pri vrlo uskom zaslonu.
- Odabir točne three.js verzije.

## Mišićne grupe u 3D modelu (34)

| ključ | engleski | hrvatski |
|---|---|---|
| pect | Pectoralis major | Veliki prsni |
| serratus | Serratus anterior | Nazubljeni |
| delt_ant | Anterior deltoid | Prednje rame |
| delt_lat | Lateral deltoid | Bočno rame |
| delt_post | Posterior deltoid | Stražnje rame |
| rotator | Rotator cuff | Rotatorna manžeta |
| biceps | Biceps brachii | Biceps |
| brachialis | Brachialis / brachioradialis | Nadlaktični i nadlaktično-palčani |
| triceps | Triceps brachii | Triceps |
| forearm_flex | Forearm flexors | Pregibači podlaktice |
| forearm_ext | Forearm extensors | Ispružači podlaktice |
| lats | Latissimus dorsi | Latissimus |
| teres | Teres major | Veliki obli |
| traps_up | Upper trapezius | Gornji trapez |
| traps_mid | Middle & lower trapezius | Srednji i donji trapez |
| rhomboids | Rhomboids | Romboidi |
| erector | Erector spinae | Ispravljači kralježnice |
| multifidus | Multifidus | Multifidus (duboki) |
| ql | Quadratus lumborum | Kvadratni slabinski (duboki) |
| rectus_abd | Rectus abdominis | Ravni trbušni |
| obliques | External & internal oblique | Kosi trbušni |
| transversus | Transversus abdominis | Poprečni trbušni (duboki) |
| psoas | Iliopsoas | Slabinsko-bočni (duboki) |
| glutmax | Gluteus maximus | Veliki gluteus |
| glutmed | Gluteus medius & minimus | Srednji i mali gluteus (duboki) |
| piri | Deep hip rotators | Duboki rotatori kuka (duboki) |
| hams | Hamstrings | Stražnja loža |
| quads_rf | Rectus femoris | Ravni bedreni |
| quads_vast | Vastus lateralis / medialis / intermedius | Vastusi |
| adductors | Adductors | Primicači |
| gastro | Gastrocnemius | Dvoglavi listni |
| soleus | Soleus | Listni (soleus) |
| tibialis | Tibialis anterior | Prednji goljenični |
| other / bone | ostali mišići / kosti | — |

## Tablica mišića po vježbi

★ = odstupa od onoga što aplikacija ima upisano danas; obrazloženje u zadnjem stupcu.

### Prsa

| vježba | glavni | pomoćni | ★ |
|---|---|---|---|
| Bench Press (Barbell) | pect, delt_ant | triceps, serratus | |
| Incline Bench Press (Barbell) | pect, delt_ant | triceps | |
| Bench Press (Dumbbell) | pect, delt_ant | triceps, serratus | |
| Incline Bench Press (Dumbbell) | pect, delt_ant | triceps | |
| Chest Fly (Dumbbell) | pect | delt_ant | |
| Cable Crossover | pect | delt_ant, serratus | |
| Chest Press (Machine) | pect, delt_ant | triceps | |
| Pectoral Fly / Pec Deck | pect | delt_ant | |
| Chest Fly (Machine) | pect | delt_ant | |
| Push-Up | pect, delt_ant | triceps, rectus_abd, transversus, serratus | ★ dodan transversus — sklek je i izometrija trupa |
| Chest Dip | pect, triceps | delt_ant | |

### Leđa

| vježba | glavni | pomoćni | ★ |
|---|---|---|---|
| Deadlift (Barbell) | erector, glutmax, hams | quads_vast, traps_up, lats, forearm_flex, multifidus, ql, adductors | ★ dodani multifidus i ql — oni drže kralježnicu u mrtvom dizanju |
| Pull-Up | lats | biceps, brachialis, teres, delt_post, traps_mid, rhomboids, forearm_flex | ★ razdvojen teres i srednji trapez |
| Chin-Up | lats, biceps | brachialis, teres, forearm_flex | |
| Lat Pulldown (Cable) | lats | biceps, teres, delt_post, traps_mid, rhomboids | |
| Bent Over Row (Barbell) | lats, traps_mid | rhomboids, delt_post, biceps, erector | |
| Single Arm Row (Dumbbell) | lats | teres, delt_post, biceps, traps_mid, rhomboids | |
| Seated Cable Row | lats, traps_mid, rhomboids | delt_post, biceps, erector | ★ romboidi su glavni, ne pomoćni |
| T-Bar Row | lats, traps_mid | rhomboids, delt_post, biceps, erector | |
| Straight Arm Pulldown | lats | teres, triceps, pect | |
| Back Extension | erector | glutmax, hams, multifidus | ★ dodan multifidus |
| Shrug (Dumbbell) | traps_up | traps_mid, forearm_flex | ★ slijeganje radi gornji trapez, ne cijeli |
| Rear Delt Row (Machine) | delt_post, traps_mid, rhomboids | lats, biceps, rotator | ★ dodana rotatorna manžeta |

### Ramena

| vježba | glavni | pomoćni | ★ |
|---|---|---|---|
| Overhead Press (Barbell) | delt_ant, delt_lat | triceps, traps_up, rectus_abd | ★ dodan delt_lat |
| Shoulder Press (Dumbbell) | delt_ant, delt_lat | triceps, traps_up | ★ dodan delt_lat |
| Shoulder Press (Machine) | delt_ant, delt_lat | triceps, traps_up | ★ dodan delt_lat |
| Iso-Lateral Shoulder Press | delt_ant, delt_lat | triceps, traps_up | ★ dodan delt_lat |
| Arnold Press (Dumbbell) | delt_ant, delt_lat | triceps, rotator | ★ dodani delt_lat i rotator |
| Lateral Raise (Dumbbell) | delt_lat | delt_ant, traps_up, rotator | ★★ aplikacija danas boja PREDNJE rame; odručenje radi bočno |
| Lateral Raise (Cable) | delt_lat | delt_ant, traps_up | ★★ isto kao gore |
| Front Raise (Dumbbell) | delt_ant | pect, delt_lat | |
| Face Pull (Cable) | delt_post, rotator | traps_mid, rhomboids | ★ dodana rotatorna manžeta |
| Rear Delt Machine (Reverse Fly) | delt_post | rotator, traps_mid, rhomboids | ★ dodani rotator i romboidi |

### Biceps

| vježba | glavni | pomoćni | ★ |
|---|---|---|---|
| Bicep Curl (Straight Barbell) | biceps | brachialis, forearm_flex | |
| Bicep Curl (Dumbbell) | biceps | brachialis, forearm_flex | |
| Hammer Curl (Dumbbell) | brachialis, biceps | forearm_flex, forearm_ext | ★ hammer pregib prvenstveno radi brachialis / brachioradialis |
| Z Bar Reverse Biceps Curl | forearm_ext, brachialis | biceps | ★ obrnuti hvat prebacuje posao na ispružače i brachialis |
| Preacher Curl (Barbell) | biceps | brachialis, forearm_flex | |
| Bicep Curl (Cable) | biceps | brachialis, forearm_flex | |
| Concentration Curl | biceps | brachialis | |

### Triceps

| vježba | glavni | pomoćni | ★ |
|---|---|---|---|
| Close Grip Bench Press | triceps, pect | delt_ant | |
| Skullcrusher (Barbell) | triceps | — | |
| Triceps Pushdown (Cable) | triceps | forearm_ext | ★ dodani ispružači podlaktice |
| Overhead Triceps Extension | triceps | — | |
| Bench Dip | triceps | pect, delt_ant | |

### Noge

| vježba | glavni | pomoćni | ★ |
|---|---|---|---|
| Squat (Barbell) | quads_vast, quads_rf, glutmax | hams, adductors, erector, multifidus, rectus_abd | ★ dodani primicači i duboki stabilizatori |
| Front Squat (Barbell) | quads_vast, quads_rf | glutmax, rectus_abd, erector, adductors | ★ dodani primicači |
| Leg Press (Machine) | quads_vast, glutmax | hams, adductors | ★ dodani primicači |
| Hack Squat (Machine) | quads_vast | glutmax, adductors | ★ dodani primicači |
| Goblet Squat | quads_vast, glutmax | adductors, rectus_abd, erector | ★ dodani primicači i ispravljači |
| Bulgarian Split Squat | quads_vast, glutmax | hams, glutmed, adductors | ★ dodan gluteus medius — on drži ravnotežu na jednoj nozi |
| Lunge (Dumbbell) | quads_vast, glutmax | hams, glutmed, adductors | ★ dodan gluteus medius |
| Leg Extension (Machine) | quads_rf, quads_vast | — | ★ razdvojen ravni bedreni od vastusa |
| Lying Leg Curl (Machine) | hams | gastro | |
| Seated Leg Curl (Machine) | hams | gastro | |
| Romanian Deadlift (Barbell) | hams, glutmax | erector, ql, lats, forearm_flex | ★ dodani ql i latissimus (drže šipku uz tijelo) |
| Sumo Deadlift (Barbell) | glutmax, quads_vast, hams, adductors | erector, ql, traps_up | ★ primicači su u sumo stavu glavni, ne pomoćni |
| Squat (Smith Machine) | quads_vast, glutmax | hams, adductors, erector | ★ dodani primicači |

### Gluteus

| vježba | glavni | pomoćni | ★ |
|---|---|---|---|
| Hip Thrust (Barbell) | glutmax | hams, quads_vast, glutmed | ★ dodan gluteus medius |
| Hip Abduction (Machine) | glutmed, glutmax | piri | ★★ abdukcija radi SREDNJI gluteus i duboke rotatore; aplikacija danas boja veliki |
| Glute Kickback (Cable) | glutmax | hams, glutmed, erector | ★ dodani gluteus medius i ispravljači |

### Listovi

| vježba | glavni | pomoćni | ★ |
|---|---|---|---|
| Standing Calf Raise | gastro, soleus | tibialis | ★ stojeći radi oba, s naglaskom na dvoglavi |
| Seated Calf Raise | soleus | gastro | ★★ sjedeći izolira soleus — savijeno koljeno isključuje dvoglavi |

### Trbuh

| vježba | glavni | pomoćni | ★ |
|---|---|---|---|
| Plank | rectus_abd, transversus | obliques, delt_ant, erector | ★ transversus je glavni mišić planka |
| Crunch | rectus_abd | obliques | |
| Hanging Leg Raise | rectus_abd, psoas | obliques, forearm_flex | ★ dodan iliopsoas — on podiže nogu |
| Ab Wheel Rollout | rectus_abd, transversus | lats, obliques, erector | ★ dodan transversus |
| Cable Crunch | rectus_abd | obliques, transversus | ★ dodan transversus |
| Russian Twist | obliques | rectus_abd, transversus | ★ dodan transversus |

### Podlaktice i cijelo tijelo

| vježba | glavni | pomoćni | ★ |
|---|---|---|---|
| Wrist Curl (Barbell) | forearm_flex | — | |
| Kettlebell Swing | glutmax, hams | erector, ql, delt_ant, rectus_abd | ★ dodan ql |
| Power Clean | quads_vast, glutmax, traps_up | hams, delt_ant, erector, forearm_flex, gastro | ★ trapez gore je glavni u drugom povlaku |

### Vlastite vježbe (nemaju upisane mišiće, prijedlog)

| vježba | glavni | pomoćni |
|---|---|---|
| Seated leg press | quads_vast, glutmax | hams, adductors |
| Triceps dumbell behind head | triceps | — |
| Upper back guliver | traps_mid, rhomboids, delt_post | lats, biceps |
