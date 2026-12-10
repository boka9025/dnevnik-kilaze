# Dnevnik kilaže: baza znanja projekta

Ova datoteka nosi sav kontekst iz razgovora u kojem je aplikacija nastala (26.10.–28.11.2026). Claude Code je čita automatski kad otvoriš ovu mapu. Piši korisniku na hrvatskom.

## Što je aplikacija

Osobni dnevnik treninga za iPhone, napravljen po uzoru na funkcionalnost aplikacija poput Hevyja (vlastiti dizajn i kod, ništa preuzeto). Korisnik je jedan: vlasnik repozitorija (Boris, GitHub `boka9025`).

- Adresa: https://boka9025.github.io/dnevnik-kilaze/
- Repozitorij: https://github.com/boka9025/dnevnik-kilaze (javan, jer su GitHub Pages besplatne samo za javne repozitorije)
- Instalacija: Safari → Dijeli → Dodaj na početni zaslon. Bez certifikata i isteka, radi offline.

## Kako korisnik trenira i što mu je bitno

- Kilogrami, nikad funte.
- Trenira **total body**, da isti mišić pogodi više puta tjedno.
- Rutina mu je **bazen vježbi** (10 i više), a po treningu radi oko **6** koje mu taj dan odgovaraju. Aplikacija predlaže one koje najduže nije radio.
- Obično 3 seta po vježbi.
- Sučelje se prebacuje HR/EN. Korisnik ga drži na **engleskom** jer lakše nađe nazive sprava.
- Kad neka vježba fali, traži od Claudea da je doda u ugrađeni popis, uz hrvatski i engleski naziv i mišiće.
- Često šalje fotografiju naljepnice sa sprave. Iz nje uzmi naziv i označene mišiće.
- Kad mu postavljaš pitanja, daj ih kao izbor s ponuđenim odgovorima, ne kao popis u tekstu.

## Arhitektura

Nema build koraka ni ovisnosti. Sve je obični HTML/CSS/JS.

| Datoteka | Uloga |
|---|---|
| `index.html` | Cijela aplikacija: stilovi, popis vježbi, logika, prikazi |
| `sw.js` | Service worker: offline cache, stale-while-revalidate |
| `manifest.webmanifest` | Naziv, ikone, standalone prikaz |
| `icons/` | `apple-touch-icon.png` (180), `icon-192.png`, `icon-512.png` |
| `.nojekyll` | Isključuje Jekyll na GitHub Pages |

- Podaci su samo na uređaju, u `localStorage` pod ključem `dnevnik-kilaze-v1`. Nema servera ni sinkronizacije.
- **U repozitorij nikad ne stavljaj korisnikove podatke** (backup .json). Repozitorij je javan.
- Fontovi: Barlow Condensed (naslovi) preko Google Fonts, sistemski font za tekst. Boje su CSS tokeni na `:root`, sa svijetlom i tamnom temom.
- Funkcija `initDb()` je ostatak verzije koja je radila kao Claude artifact i odmah vraća (`return`). Može se obrisati.

## Model podataka (objekt `S`)

```
S = {
  routines: [{ id, name, perDay, ex: [{ exId, sets, rest, types? }] }],
  workouts: [{ id, name, start, end, routineId, prs: [{exId, kind, v}],
               exercises: [{ exId, notes, rest, sets: [{ kg, reps, t }] }] }],
  maxes:    [{ id, exId, d, kg, reps }],        // ručno upisani maksimumi
  meas:     [{ id, d, v: { weight, waist, chest, biceps, biceps_l, ... } }],
  custom:   [{ id, name, muscle, equip, type }], // vlastite vježbe, id počinje s "c"
  settings: { lang, rest, sound, measOn, measSides, lastBackup },
  active:   null | trening u tijeku,
  deleted:  [id, ...], bw: [] (staro, prebačeno u meas), seeded, metaAt, activeAt
}
```

- Vrste setova `t`: `n` normalni, `wu` zagrijavanje, `d` drop set, `f` do otkaza. Zagrijavanje se ne broji u volumen ni rekorde.
- `d`, `start` i `end` su vrijeme u milisekundama.
- Procijenjeni 1RM računa se Epley formulom: `kg × (1 + pon/30)`.
- Trenutni maksimum vježbe je set s najvećim procijenjenim 1RM-om, kroz treninge i ručne unose zajedno (`allData()`, `bestSet()`).
- Backup format (izvoz i uvoz): `{ app:'dnevnik-kilaze', version:1, exportedAt, routines, workouts, custom, settings, bw, meas, maxes }`. Uvoz spaja po `id` i ništa ne briše.

## Popis vježbi (`EX_RAW` u `index.html`)

Jedna vježba je jedan redak:

```
id|hrvatski naziv|engleski naziv|skupina|oprema|vrsta|primarni mišići|sekundarni mišići
```

- **skupina** (filter i statistika): `Prsa, Leđa, Ramena, Biceps, Triceps, Noge, Gluteus, Listovi, Trbuh, Podlaktice, Cijelo tijelo`
- **oprema**: `Šipka, Bučice, Sajla, Sprava, Tijelo, Kettlebell, Smith, Ostalo`
- **vrsta**: `w` kilaža × ponavljanja, `bw` vlastita težina (+ dodatni kg), `t` vrijeme u sekundama
- **mišići** (ključevi za lik tijela, odvojeni zarezom): `chest, delts, rdelt, biceps, triceps, forearms, abs, obliques, quads, hams, glutes, calves, traps, rhomboids, lats, lowback`. Primarni se boje crveno, a sekundarni svjetlije.
- Novi mišić traži ključ u `MK` (HR/EN naziv) i oblik u `BODY` (elipsa ili pravokutnik; prednji lik oko x=24, stražnji oko x=76).

### Pravila za dodavanje vježbe

1. **Prvo provjeri postoji li već.** Dva puta je korisnik tražio vježbu koja je postojala pod drugim imenom (Pec Deck, Reverse Fly). Tada je samo preimenuj tako da se nađe po nazivu koji korisnik koristi.
2. **`id` se nikad ne mijenja**, jer ga referenciraju treninzi, maksimumi i rutine. Naziv se smije mijenjati.
3. Engleski naziv piši u stilu `Naziv (Oprema)`, npr. `Chest Fly (Machine)`.
4. Različita sprava za isti pokret je zasebna vježba, jer kilaže nisu usporedive (npr. `machine_sp` i `iso_sp`).
5. Redak dodaj uz srodne vježbe iste skupine.

Primjer:

```
iso_sp|Jednoručni potisak za ramena (Hammer Strength)|Iso-Lateral Shoulder Press (Hammer Strength)|Ramena|Sprava|w|delts|triceps,traps
```

Vježbe dodane na korisnikov zahtjev: `machine_fly`, `rear_delt_row` (uveden mišić `rhomboids`), `machine_sp`, `iso_sp`, `ez_reverse`. Preimenovane: `rear_delt` → Rear Delt Machine (Reverse Fly), `pec_deck` → Pectoral Fly / Pec Deck (Machine), `bb_curl` → Bicep Curl (Straight Barbell).

## Značajke

- **Trening u tijeku**: setovi s kg i ponavljanjima, prethodni rezultat uz svaki set, vrste setova, rest timer (zadano 90 s, ±15 s, zvuk), PR obavijesti, ekran ostaje upaljen.
- **Rutine**: vlastite rutine kao bazen vježbi s brojem vježbi po treningu. „Odaberi današnje vježbe” predlaže one koje najduže nisu rađene. Lik tijela pokazuje koje mišiće rutina pokriva.
- **Povijest**: treninzi po mjesecima, detalj treninga, ponovi trening, spremi kao rutinu.
- **Vježbe**: pretraga HR/EN, filteri po skupini i „Moje”, uz svaku trenutni maksimum. Dodir otvara brzi unos maksimuma bez pokretanja treninga. Detalj vježbe ima rekorde i graf (1RM, max kg, volumen, ponavljanja).
- **Mjere**: težina, struk, prsa, biceps (zadano), plus po izboru postotak masti, vrat, ramena, bokovi, bedro, list, podlaktica (jedna strana ili L/D). Uz svaku mjeru je uputa kako mjeriti. Prikazuje promjenu za tjedan, 4 tjedna i od početka, omjer struk/prsa te graf snage za skupinu.
- **Profil**: statistika, tjedni niz, setovi po mišićima u 30 dana, kalkulator pločica i 1RM, jezik, zadani odmor, zvuk, izvoz i uvoz backupa (iOS izbornik za dijeljenje u Datoteke).
- Na iPhoneu postoji podsjetnik „Tjedne mjere” svake nedjelje u 7:30 (aplikacija Podsjetnici), a nedjeljom i ponedjeljkom aplikacija prikazuje traku za unos mjera.

## Objava nove verzije

1. Izmijeni `index.html`.
2. Podigni `APP_VERSION` na vrhu skripte u `index.html` i `CACHE` u `sw.js` na isti datum, npr. `2026.12.05`.
3. Provjeri:
   - sintaksu skripte: izvuci sadržaj `<script>` i pokreni `node --check`
   - po mogućnosti klik-test u Playwrightu na širini 390 px (uvoz backupa, trening, unos maksimuma, offline)
4. Commit i push na granu `main`. GitHub Pages objavi za 1–2 minute.
5. Korisniku reci da zatvori i ponovno otvori aplikaciju. Prvo otvaranje preuzme novu verziju u pozadini, a drugo je prikaže.

## Povijest odluka

- **26.10.2026.** Nastala kao Claude artifact, otvaran kao prečac na početnom zaslonu. Podaci su bili u bazi Claude artifacta.
- **27.10.** Dodani HR/EN, lik tijela s mišićima, vlastite rutine kao bazen, tjelesne mjere i nedjeljni podsjetnik.
- **7.11.** Dodan brzi unos maksimuma iz popisa vježbi.
- **11.11.** Prečac se odjavljivao iz Claudea, pa je sinkronizacija bila nepouzdana.
- **28.11.** Korisniku je artifact bio prespor. Odbačena je native iOS aplikacija (besplatni potpis istječe za 7 dana, a plaćeni Apple račun stoji 99 USD godišnje). Prijelaz na PWA na GitHub Pages. Svi podaci su preneseni backupom (3 treninga, 1 rutina, 27 maksimuma, 3 vlastite vježbe).

## Ideje za kasnije

- Automatski backup u privatni GitHub repozitorij ili Gist (osobni token), da Claude može čitati treninge bez ručnog slanja backupa.
- Obrisati suvišnu podmapu `dnevnik-kilaze/` u repozitoriju i mrtvi kod `initDb()`.
