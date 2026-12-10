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
| `m3d/` | 3D prikaz mišića: model (`body.json` + `body.bin`), preglednik (`body3d.js`, `body3d.css`), three.js r180, licenca |
| `tools/` | Priprema modela (Blender, pakiranje) i testovi; `tools/work/` nije u repozitoriju |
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
  custom:   [{ id, name, muscle, equip, type, p3?, s3?, p?, s? }], // vlastite vježbe, id počinje s "c"
  names:    { exId: { hr, en } },               // vlastiti nazivi vježbi (korisnik ih mijenja u aplikaciji)
  musc:     { exId: { p3, s3 } },               // vlastiti mišići bilo koje vježbe, ključevi iz M3K
  settings: { lang, rest, sound, measOn, measSides, lastBackup },
  active:   null | trening u tijeku,
  deleted:  [id, ...], bw: [] (staro, prebačeno u meas), seeded, metaAt, activeAt
}
```

- Vrste setova `t`: `n` normalni, `wu` zagrijavanje, `d` drop set, `f` do otkaza. Zagrijavanje se ne broji u volumen ni rekorde.
- `d`, `start` i `end` su vrijeme u milisekundama.
- Procijenjeni 1RM računa se Epley formulom: `kg × (1 + pon/30)`.
- Trenutni maksimum vježbe je set s najvećim procijenjenim 1RM-om, kroz treninge i ručne unose zajedno (`allData()`, `bestSet()`).
- Backup format (izvoz i uvoz): `{ app:'dnevnik-kilaze', version:1, exportedAt, routines, workouts, custom, names, musc, settings, bw, meas, maxes }`. Uvoz spaja po `id` i ništa ne briše.
- Vlastita vježba može imati odabrane mišiće: `p3`/`s3` su mišići 3D modela (ključevi iz `M3K`), a `p`/`s` isti ti mišići preslikani na 2D lik preko `M2D`. Bez njih vježba uzima tipične mišiće svoje skupine (`GROUP_MK`, `GRP3D`), uz napomenu „približno”.
- `names` je sloj preko ugrađenog popisa: `id` ostaje isti, mijenja se samo prikazani naziv. Vlastite vježbe se preimenuju u samom zapisu u `custom`, bez `names`. `allEx()` spaja popis i nazive i pamti rezultat; `touchMeta()` poništi to pamćenje.

## Popis vježbi (`EX_RAW` u `index.html`)

Jedna vježba je jedan redak:

```
id|hrvatski naziv|engleski naziv|skupina|oprema|vrsta|primarni mišići|sekundarni mišići
```

- **skupina** (filter i statistika): `Prsa, Leđa, Ramena, Biceps, Triceps, Noge, Gluteus, Listovi, Trbuh, Podlaktice, Cijelo tijelo`
- **oprema**: `Šipka, Bučice, Sajla, Sprava, Tijelo, Kettlebell, Smith, Ostalo`
- **vrsta**: `w` kilaža × ponavljanja, `bw` vlastita težina (+ dodatni kg), `t` vrijeme u sekundama
- **mišići** (ključevi za lik tijela, odvojeni zarezom): `chest, delts, delt_lat, rdelt, biceps, triceps, forearms, abs, obliques, quads, adductors, hams, glutes, calves, traps, rhomboids, lats, lowback`. Primarni se boje crveno, a sekundarni svjetlije.
- Novi mišić traži ključ u `MK` (HR/EN naziv) i oblik u `BODY` (elipsa ili pravokutnik; prednji lik oko x=24, stražnji oko x=76).

### Nazive mijenja korisnik, ne Claude

Naziv vježbe je korisnikov. Claude ga ne prepravlja sam, čak ni kad je netočan ili nespretan — samo ga spomene. Korisnik ga mijenja u aplikaciji: **olovka uz vježbu → Hrvatski/Engleski naziv**, uz gumb „Vrati izvorni naziv i mišiće”. Istim obrascem mijenja i zahvaćene mišiće svake vježbe; `S.musc` je sloj preko ugrađenog popisa i ima prednost pred `EX_RAW`/`EX3D_RAW`. Claude i dalje ispravlja mišiće u kodu, ali korisnikov odabir pobjeđuje.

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

**10.12.2026. — provjera mišića.** Svih 158 vježbi provjereno je naziv po naziv, uz ExRx.net kao mjerilo. Ispravljeno:

- **Primicanje nogu (sprava)** više ne tvrdi da radi kvadricepse i gluteus; radi samo primicače (ExRx: target primicači, sinergisti pectineus i gracilis). Isto u 3D tablici, gdje je kao pomoćni mišić stajao srednji gluteus, a on je odmicač, ne primicač.
- **Potisci iznad glave** (`ohp`, `db_press`, `machine_sp`, `iso_sp`, `seated_bb_press`, `push_press`, `smith_sp`) sada kao primarno imaju i bočno rame, ne samo prednje. Ključ `delts` u `MK` znači prednje rame.
- **Povlačenja i veslanja** (18 vježbi) dobila su romboide, koje su prije imale samo neke. ExRx ih kod svakog povlačenja i veslanja navodi uz srednji trapez.
- **Čučnjevi, iskoraci i pressovi za noge** (17 vježbi) dobili su primicače kao pomoćni mišić; sumo mrtvo dizanje kao primarni.
- **Stražnje rame**: `rear_delt` i `face_pull` dobili su romboide, kao što ih već imaju `rev_fly_db` i `cable_rear_fly`.
- Sitnije: `chinup` (trapez i romboidi), `hip_thrust` (kvadricepsi), `clean` (listovi), `low_high_fly` (prednje rame kao pomoćni, ne glavni).
- `GROUP_MK` (rezerva za vlastite vježbe): Leđa dobivaju romboide, Ramena bočno rame.

Testovi u `tools/test/t_2dfix.mjs` sada čuvaju ta pravila, a provjeravaju i da svaka vježba ima ispravan redak u `EX3D_RAW` i da nijedan mišić nije istovremeno primaran i sekundaran.

**10.12.2026.** Popis je proširen s 72 na 158 vježbi po korisnikovom katalogu teretane (šipka, bučice, sajle, Smith, Hammer Strength i ostale sprave). Tada je uveden i mišić `adductors` (primicači), s oblicima na prednjem liku i ključem `adductors` u `M3K`.

## Ikona uz naziv vježbe

Uz naziv vježbe stoji **ikona pokreta**: shema sprave i smjer pokreta strelicom, bez figure čovjeka. Prije je ondje bio mali lik tijela s obojanim mišićima; lik je ostao samo ondje gdje je velik i čitljiv (detalj vježbe, pokrivenost rutine).

- `EXI` u `index.html`: 44 ikone, svaka je sadržaj `<svg viewBox="0 0 24 24">`, `stroke="currentColor"`, debljina 1.6, bez ispune.
- `EXI_MAP`: `idVježbe: 'ikona'`. **Svaka nova vježba treba redak i ovdje.**
- `EXI_GRP`: rezerva po skupini, za vlastite vježbe i za svaku koja nije u `EXI_MAP`.
- `exIcon(ex)` vraća ikonu u kutijici `.exico`, `exIcoSvg(ex)` samo SVG.

## Značajke

- **Trening u tijeku**: setovi s kg i ponavljanjima, prethodni rezultat uz svaki set, vrste setova, rest timer (zadano 90 s, ±15 s, zvuk), PR obavijesti, ekran ostaje upaljen.
- **Rutine**: vlastite rutine kao bazen vježbi s brojem vježbi po treningu. „Odaberi današnje vježbe” predlaže one koje najduže nisu rađene. Lik tijela pokazuje koje mišiće rutina pokriva.
- **Povijest**: treninzi po mjesecima, detalj treninga, ponovi trening, spremi kao rutinu.
- **Nova vježba**: naziv, skupina, oprema, način bilježenja i **birač mišića s anatomskog 3D lika** — svih 33 mišića iz `M3K`, složenih po dijelovima tijela (`M3GRP`). Dodir redom: glavni → pomoćni → makni. Odabrano se upisuje u `p3`/`s3`, a `to2D()` iz toga složi `p`/`s` za 2D lik i legendu. Za takvu vježbu nema unaprijed izrenderane slike, pa se crta 2D lik (`bodySvg`), koji prikazuje točno te mišiće.
- **Uredi vježbu (olovka)**: uz svaki redak u popisu vježbi stoji tipka s olovkom, a isti gumb je i u detalju vježbe. Otvara jedan obrazac (`edEx`) za **svaku** vježbu, ugrađenu i vlastitu: hrvatski i engleski naziv, birač mišića s 3D lika i, samo za vlastite, mišićna skupina i oprema. Birač se otvori s mišićima koji za tu vježbu trenutno vrijede (`mus3d`), pa ih korisnik samo dotjera. „Vrati izvorni naziv i mišiće” briše oba sloja. Način bilježenja se namjerno ne mijenja, da upisani setovi ostanu čitljivi.
- **Vježbe**: pretraga HR/EN, filteri po skupini i „Moje”, uz svaku trenutni maksimum. Dodir otvara brzi unos maksimuma bez pokretanja treninga. Detalj vježbe ima rekorde, graf (1RM, max kg, volumen, ponavljanja) i **Uredi naziv i mišiće**.
- **Mjere**: težina, struk, prsa, biceps (zadano), plus po izboru postotak masti, vrat, ramena, bokovi, bedro, list, podlaktica (jedna strana ili L/D). Uz svaku mjeru je uputa kako mjeriti. Prikazuje promjenu za tjedan, 4 tjedna i od početka, omjer struk/prsa te graf snage za skupinu.
- **Profil**: statistika, tjedni niz, setovi po mišićima u 30 dana, kalkulator pločica i 1RM, jezik, zadani odmor, zvuk, izvoz i uvoz backupa (iOS izbornik za dijeljenje u Datoteke).
- Na iPhoneu postoji podsjetnik „Tjedne mjere” svake nedjelje u 7:30 (aplikacija Podsjetnici), a nedjeljom i ponedjeljkom aplikacija prikazuje traku za unos mjera.

## 3D prikaz mišića

Dodan 10.12.2026. Gumb **Pogledaj mišiće u 3D** stoji u detalju vježbe, a **3D mišići** i u brzom unosu maksimuma (dodir na vježbu u popisu), jer je u detalju bio prezakopan. Otvori cjeloekranski prikaz: pravi anatomski model, rotiranje, pogledi Sprijeda/Straga/Bok, dodir na mišić daje naziv, strelice s nazivima, fokus kamere na mišić, prozirnost ostalih i kostur. 2D lik ostaje svugdje gdje je i bio.

- Model je izveden iz **Z-Anatomy** (CC BY-SA 4.0, temeljen na BodyParts3D CC BY 4.0), pojednostavljen na ~348 000 trokuta i zapakiran u Int16 (3,2 MB). Atribucija je u `m3d/LICENSE.txt` i na dnu prikaza; mora ostati.
- Učitava se tek na pritisak gumba (`import('./m3d/body3d.js')`), ima **vlastiti cache** `dk-m3d-v1` u `sw.js` koji preživi nove verzije aplikacije. Kad se model promijeni, podigni taj broj.
- Mišići po vježbi su u `EX3D_RAW` u `index.html` (`id|glavni|pomoćni`), nazivi skupina u `M3K`, rezerva po skupini u `GRP3D`. Vlastita vježba bez upisanih mišića dobije mišiće svoje skupine uz napomenu „približno”.
- **Kad dodaješ vježbu, dodaj joj i redak u `EX3D_RAW`.** Ključ koji ne postoji u `M3K` se tiho izostavi.
- **Lik vježbe nije više 2D SVG nego slika izrenderana iz 3D modela** (`m3d/fig/*.webp`, 82 slike, 2 MB): mišići istaknuti, kostur vidljiv, ostali mišići prozirni — ista zadana postavka kao u 3D prikazu. Stranu odlučuje prvi, glavni mišić vježbe.
  - Priprema: `node tools/m3d/render_figs.mjs` izrenderira slike, pa `node tools/m3d/write_figmap.mjs` upiše popis u `index.html` između `FIG:start` i `FIG:end`. **Oba pokreni kad promijeniš `EX3D_RAW`, `GRP3D` ili izgled modela.**
  - **10.12.2026.** `tools/m3d/figkeys.mjs` je ključeve iz `M3K` čitao regexom `^\s{2}(\w+):`, koji hvata samo prvi ključ u retku. Ispadalo je 14 mišića, među njima bočno rame, stražnja loža, vastusi i kosi trbušni: pregib nogu i odručenje ostajali su bez ijednog istaknutog mišića, a pregib nogu je zbog toga pokazivao i prednju stranu tijela umjesto stražnje. Sad se čitaju svi (`(\w+):\s*\[`), slika je 98 umjesto 82, a `t_2dfix.mjs` to čuva.
  - Service worker ih pri instalaciji spremi u cache modela, pa rade offline i ne preuzimaju se opet pri novoj verziji. **Kad se slike promijene, podigni `FIGREV` u `sw.js`**: tada se dohvate ponovno, a veliki model ostaje u cacheu. Slika koje više nema u `m3d/fig/index.json` se izbaci.
  - 2D lik (`bodySvg`) ostaje za prikaz pokrivenosti rutine, jer je to proizvoljna unija mišića koja se ne da unaprijed izrenderati.
- Testovi: `cd tools && npm install` jednom, pa `node test/t_*.mjs` (17 datoteka, oko 175 provjera). `t_full.mjs` ostavlja snimke zaslona u `tools/work/`.
- Priprema modela (`tools/m3d/`) traži portable Blender i sirovi Z-Anatomy `.blend`; ništa od toga nije u repozitoriju.

## Objava nove verzije

1. Izmijeni `index.html`.
2. Podigni `APP_VERSION` na vrhu skripte u `index.html` i `CACHE` u `sw.js` na isti datum, npr. `2026.12.05`.
3. Provjeri:
   - sintaksu skripte: izvuci sadržaj `<script>` i pokreni `node --check`
   - po mogućnosti klik-test u Playwrightu na širini 390 px (uvoz backupa, trening, unos maksimuma, offline)
   - testovi u `tools/` pokreću se **iz korijena repozitorija**: `node tools/test/t_*.mjs`
4. Commit i push na granu `main`. GitHub Pages objavi za 1–2 minute.
5. Korisniku reci da u **Profil → Aplikacija** pritisne **Ažuriraj aplikaciju**. Gumb provjeri ima li nova verzija i sam ponovno učita aplikaciju. Alternativa je zatvoriti i dvaput otvoriti aplikaciju.

U Profilu je kartica **Aplikacija**: verzija, datum i sat kad je uređaj dobio tu verziju (`S.settings.ver` i `S.settings.updAt`, zapisuju se pri pokretanju kad se verzija promijeni) i gumb za ažuriranje.

## Povijest odluka

- **26.10.2026.** Nastala kao Claude artifact, otvaran kao prečac na početnom zaslonu. Podaci su bili u bazi Claude artifacta.
- **27.10.** Dodani HR/EN, lik tijela s mišićima, vlastite rutine kao bazen, tjelesne mjere i nedjeljni podsjetnik.
- **7.11.** Dodan brzi unos maksimuma iz popisa vježbi.
- **11.11.** Prečac se odjavljivao iz Claudea, pa je sinkronizacija bila nepouzdana.
- **10.12.** Provjera mišića po nazivu vježbe (ExRx), preimenovanje vježbe iz aplikacije, birač mišića pri dodavanju vježbe, olovka uz svaku vježbu za naziv i mišiće (`S.musc`) i popravak `figkeys.mjs` koji je ispuštao 14 mišića iz slika.
- **28.11.** Korisniku je artifact bio prespor. Odbačena je native iOS aplikacija (besplatni potpis istječe za 7 dana, a plaćeni Apple račun stoji 99 USD godišnje). Prijelaz na PWA na GitHub Pages. Svi podaci su preneseni backupom (3 treninga, 1 rutina, 27 maksimuma, 3 vlastite vježbe).

## Ideje za kasnije

- Automatski backup u privatni GitHub repozitorij ili Gist (osobni token), da Claude može čitati treninge bez ručnog slanja backupa.
- Obrisati suvišnu podmapu `dnevnik-kilaze/` u repozitoriju i mrtvi kod `initDb()`.
- Atribucija 3D modela ispisuje se samo na hrvatskom, i kad je sučelje na engleskom.
