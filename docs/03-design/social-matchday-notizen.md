# Social Media: Matchday-Bilder – Entwürfe A, B, C und Seiten-Mock

Stand: 01.01.2027 · Branch `feature/social-media` · Grundlage: `docs/superpowers/specs/2027-01-02-social-media-design.md` (Ziel, Festlegungen, Bildaufbau und Formate, Oberfläche, Prüfung), Bestand `src/index.css`, `src/components/AppShell.jsx`, `src/components/Cash.jsx`, `src/components/Events.jsx`, `src/lib/tactic-export.js`.

## Dateien

- `social-matchday-a.html` – Richtung A, vier Ansichten: Story mit Logo, Feed mit Logo, Story mit Initialen-Badge, Feed mit Initialen-Badge
- `social-matchday-b.html` – Richtung B, dieselben vier Ansichten
- `social-matchday-c.html` – Richtung C, dieselben vier Ansichten
- `social-page-mock.html` – Seite „Social Media“ mit Zustandsleiste (Warten, Fehler, leer)
- `social-matchday-a-story.png` (540 × 960), `social-matchday-a-feed.png` (540 × 675)
- `social-matchday-b-story.png` (540 × 960), `social-matchday-b-feed.png` (540 × 675)
- `social-matchday-c-story.png` (540 × 960), `social-matchday-c-feed.png` (540 × 675)
- `social-page-mock-390.png` (390 × 3465), `social-page-mock-1280.png` (1280 × 2245)

Alle HTML-Dateien sind eigenständig: CSS inline, Schriften per `@font-face` aus `fonts/` (Barlow 400/600/700, Barlow Condensed 600/700), Markenbilder in der Seite aus `img/brand-icon.webp` und `img/brand-wordmark.webp`. Kein externer Request, keine CDN-Schrift, kein Paket. Die Bildseiten haben einen `?shot=story-logo|feed-logo|story-badge|feed-badge`-Modus (nur das gewählte Bild, 540 px breit) für die Screenshots.

Die gezeigten Wappen sind **Platzhaltergrafiken** (Inline-SVG, Schild für den Verein, Kreis für den Gegner), keine echten Vereinslogos und keine KI-Bilder. Der KI-Hintergrund ist in jeder Ansicht als eigener `.bg`-Layer als Platzhalter markiert (Flutlicht bei A und B, abstrakte Grafik bei C) und enthält keinen Text und keine Wappen. Alle Texte, Logos und Badges liegen als eigene Ebene darüber.

## 1. Richtung A – Klassisches Poster: Duell in der Mitte

Streng symmetrischer Aufbau auf einer Mittelachse: Wettbewerb, Vereinslogo, „MATCHDAY“ als breite Kopfzeile, darunter das Duell links gegen rechts mit „VS“ im Kreis. Datum, große Anstoßzeit, Ort und Taktelio-Schriftzug schließen den Block unten ab, sodass die Hierarchie ohne Blickwechsel von oben nach unten läuft. Der Feed übernimmt dieselbe Reihenfolge, ist aber für 4:5 neu gesetzt: kleinerer Kopf, engeres Duell, Zeitblock tiefer und kompakter.

### Maße A – Story 1080 × 1920

| Element | Position (x / y) | Größe | Schrift / Farbe |
|---|---|---|---|
| Wettbewerb | zentriert, y 176 | 32 px, Laufweite .32em, zwei 52-px-Linien | Barlow 600, `#c6f24e` |
| Vereinslogo | x 474–606, y 250–395 | 132 × 145 px | Schild-Platzhalter |
| Vereinsname | zentriert, y 420 | 30 px | Barlow 600, Weiß 86 % |
| Trennlinie | x 480–600, y 508 | 120 × 6 px | `#c6f24e` |
| MATCHDAY | zentriert, y 536 | 236 px, Zeilenhöhe .94 | Barlow Condensed 700, `#ffffff` |
| Heim/Auswärts-Pille | zentriert, y 800 | 30 px, Padding 12 × 30, Radius 4 | Limette auf `#0b1220` |
| Duell | y 900, Spalten 84–996 | Heim x 94–514, Gast x 566–986 | – |
| Heimlogo („U15“) | x 206–402, y 900–1116 | 196 × 216 px | Schild-Platzhalter |
| „VS“ | x 540, y 974 | 92 px, Ring 1,25 em | Barlow Condensed 700, `#c6f24e` |
| Gastlogo | x 683–869, y 912–1098 | 186 × 186 px | Kreis-Platzhalter |
| „U15“ | Spaltenmitte 304, y 1138 | 124 px | Barlow Condensed 700, Weiß |
| Gastname („DJK SSV / Ommerborn Sand“) | Spaltenmitte 776, y 1132 | 58 px, 2 Zeilen | Barlow Condensed 600, Weiß |
| Zusätze („SC 27 …“, „Gast“) | y 1260 / 1251 | 26 px | Barlow 400, Weiß 68 % |
| Datum | zentriert, y 1390 | 40 px, Laufweite .14em | Barlow 600, Weiß |
| Uhrzeit | zentriert, y 1444 | 176 px, „Uhr“ 46 px | Barlow Condensed 700, `#c6f24e` |
| Ort | zentriert, y 1622 | 34 px | Barlow 400, Weiß 82 % |
| Haarlinie / Taktelio | y 1698 / y 1728 | 912 px breit / 32 px + 9-px-Punkt | Weiß 20 % / Weiß 86 %, Punkt Limette |

### Maße A – Feed 1080 × 1350

| Element | Position / Größe |
|---|---|
| Wettbewerb | zentriert, y 74, 30 px |
| Vereinslogo | x 490–590, y 128–238, 100 × 110 px |
| Vereinsname | y 254, 26 px |
| Linie / MATCHDAY | y 312 (96 × 5) / y 332, 178 px |
| Pille | y 528, 26 px, Padding 10 × 24 |
| Duell | y 604: Heimlogo 150 × 165 (Mitte 304), Gastlogo 140 (Mitte 776, y 616), „VS“ 72 px bei y 644 |
| „U15“ / Gastname | y 785 (96 px) / y 782 (46 px, 2 Zeilen) |
| Zusätze | 22 px |
| Datum / Uhrzeit | y 974 (34 px) / y 1024 (132 px, „Uhr“ 34 px) |
| Ort / Linie / Taktelio | y 1160 (28 px) / 1224 / 1244 (28 px) |

Badge-Fall A: Kreis 132 px oben (Font 50 px) bzw. 100 px im Feed (38 px); in den Duellspalten 186 px (Story: „SC“ 68 px, „DJK“ 62 px) bzw. 140 px (Feed: 52/48 px), Ring 5 px `#c6f24e` auf `#0b1220`.

## 2. Richtung B – Modern reduziert: die Anstoßzeit ist das Motiv

Alles steht linksbündig an der Kante x = 84, das Vereinslogo allein oben rechts. „15:15“ ist mit 430 px (Story) der größte Block des Bildes; Datum, Wettbewerb und Verein bleiben klein, das Duell rückt als zwei schmale Zeilen unter eine Linie mit „VS“ in der Mitte. Der Feed setzt dieselbe Ordnung kompakter, die Zeit bleibt auch dort der Blickfang.

### Maße B – Story 1080 × 1920

| Element | Position (x / y) | Größe | Schrift / Farbe |
|---|---|---|---|
| Wettbewerb | x 84, y 170 | 30 px, .3em, 12-px-Quadrat davor | Barlow 600, `#c6f24e` |
| Vereinsname | x 84, y 216 | 26 px | Barlow 400, Weiß 55 % |
| Vereinslogo | x 886–996, y 150–271 | 110 × 121 px | Schild-Platzhalter |
| „Anstoß“ | x 84, y 516 | 28 px, .34em | Barlow 600, Weiß 55 % |
| Datum | x 84, y 558 | 84 px | Barlow Condensed 600, Weiß |
| Uhrzeit | x 76, y 648 | 430 px, Zeilenhöhe .8 | Barlow Condensed 700, `#c6f24e` |
| „Uhr“ | x 88, y 1012 | 40 px, .3em | Barlow 600, Weiß 58 % |
| Linie mit Limettenstrich | x 84–996, y 1110 | 1 px, Strich 132 × 4 px | Weiß 22 % / Limette |
| VS-Linie | x 84–996, y 1310 | 1 px, „VS“ 34 px mittig | Weiß 14 % / Limette |
| Heimzeile | y 1158, Logo x 84–202 | Logo 118 × 130, Name 86 px, Zusatz 28 px | Abstand Logo–Text 30 px |
| Gastzeile | y 1346, Logo x 84–202 | Logo 118 × 118 (rund), Name 62 px, Zusatz 28 px | – |
| Ort | x 84, y 1602 | 34 px, 10-px-Quadrat davor | Barlow 400, Weiß 82 % |
| Taktelio | x 84, y 1730 | 32 px + 9-px-Punkt | Weiß 88 % / Limette |

### Maße B – Feed 1080 × 1350

| Element | Position / Größe |
|---|---|
| Wettbewerb / Name | y 64 (28 px) / y 106 (24 px) |
| Vereinslogo | x 912–996, y 56–148, 84 × 92 px |
| „Anstoß“ / Datum | y 366 (26 px) / y 402 (66 px) |
| Uhrzeit / „Uhr“ | x 78, y 468, 330 px / y 746, 32 px |
| Linie / VS-Linie | y 818 / y 1014 |
| Heimzeile | y 880: Logo 100 × 112, Name 74 px, Zusatz 24 px |
| Gastzeile | y 1048: Logo 100 × 100, Name 52 px, Zusatz 24 px |
| Ort / Taktelio | y 1206 (28 px) / y 1282 (28 px) |

Badge-Fall B: 110 px oben rechts (44 px Schrift) bzw. 84 px im Feed (34 px); in den Zeilen 118 px (42 px) bzw. 100 px (36 px).

## 3. Richtung C – Kantig-grafisch: Limettenband, Schrägen, zwei Blöcke

Ein breites, um −6° geneigtes Limettenband läuft quer über die Mitte und trägt „MATCHDAY“ in Tinte. Darunter stehen sich zwei eckige Karten gegenüber (Heim in Limette, Gast dunkel mit Limettenrand, beide an einer Ecke angeschnitten), dazwischen ein Rauten-„VS“; Datum links, riesige Uhrzeit rechts. Keine Rundungen außer dem Badge-Kreis, harte Kanten und eine abstrakte grafische Hintergrundfläche als Platzhalter.

### Maße C – Story 1080 × 1920

| Element | Position (x / y) | Größe | Schrift / Farbe |
|---|---|---|---|
| Wettbewerb / Name | x 84, y 156 / y 204 | 30 px / 26 px | Weiß / Weiß 60 %, Limettenquadrat 14 px |
| Vereinslogo | x 880–996, y 140–268 | 116 × 128 px | Schild-Platzhalter |
| Limettenband | x −120 bis 1200, y 540–860 | Höhe 320 px, `skewY(-6deg)` | `#c6f24e` |
| MATCHDAY | im Band zentriert | 230 px | Barlow Condensed 700, `#0b1220` |
| Heimkarte | x 84–524, y 940–1340 | 440 × 400 px, Ecke unten rechts 44 px | `#c6f24e`, Text `#0b1220` |
| Gastkarte | x 556–996, y 940–1340 | 440 × 400 px, Ecke oben links 44 px | `rgba(11,18,32,.84)`, Rand 3 px Limette |
| Kartenlogo | 150 × 165 (Heim) / 150 × 150 (Gast) | Abstand oben 30 px | Platzhalter |
| „U15“ / Gastname | 110 px / 58 px (2 Zeilen) | Abstand 14 / 20 px | Barlow Condensed 700 / 600 |
| „Heim“ / „Gast“ | 28 px, .24em, 10-px-Quadrat | Abstand 16 px | Tinte / Limette |
| Raute „VS“ | Mitte (540, 1140), y 1084 | 112 × 112 px, 45° gedreht | `#0b1220`, Rand 3 px Limette, „VS“ 54 px |
| „Samstag“ / Datum | x 84, y 1400 / y 1444 | 34 px (.3em) / 92 px | Limette / Weiß |
| Uhrzeit / „Uhr“ | rechts x 996, y 1438 / y 1618 | 190 px / 26 px | Limette / Weiß 60 % |
| Ort | x 84, y 1652 | 30 px | Weiß 82 % |
| Haarlinie / Taktelio | y 1704 / y 1730 | 912 px / 30 px + Punkt | Weiß 20 % / Weiß 88 % |

### Maße C – Feed 1080 × 1350

| Element | Position / Größe |
|---|---|
| Wettbewerb / Name | y 60 (28 px) / y 104 (24 px) |
| Vereinslogo | x 912–996, y 52–144, 84 × 92 px |
| Band / MATCHDAY | y 258–486 / 156 px |
| Karten | y 566–932, je 440 × 366 px; Logos 120 × 132 bzw. 120 × 120; Namen 84 / 46 px; Tags 24 px |
| Raute „VS“ | Mitte (540, 746), y 702, 88 × 88 px |
| „Samstag“ / Datum | y 968 (28 px) / y 1004 (72 px) |
| Uhrzeit / „Uhr“ | rechts, y 996 (150 px) / y 1132 (24 px) |
| Ort / Haarlinie / Taktelio | y 1182 (26 px) / y 1244 / y 1262 (26 px) |

Badge-Fall C: 116 px oben rechts (46 px) bzw. 84 px (34 px); in den Karten 150 px (56/52 px) bzw. 120 px (44/42 px); auf der Limettenkarte mit dunklem Ring, auf der dunklen Karte mit Limettenring.

## Sichere Zonen und Abstände (alle drei Richtungen)

- Seitenrand 84 px links und rechts; nutzbare Textbreite 912 px (x 84–996).
- Story: Hauptinhalt zwischen y 140 und 1640. Instagram legt oben ca. 250 px (Avatar, Name, Fortschritt) und unten ca. 250 px (Antwortfeld, Teilen) über das Bild; der Taktelio-Schriftzug bei y 1728–1760 liegt bewusst in der unteren Deko-Zone und wird von der Antwortleiste nur leicht berührt. Spätere Zusatztexte (z. B. Ergebnis, Hinweis) gehören in y 140–1640.
- Feed: Inhalt zwischen y 52 und 1316, Unterkante 1350; nichts Wichtiges unter y 1320.
- Verlaufs-Schleier für Lesbarkeit: oben bis y 640 (A) bzw. 520 (B) / 480 (C), unten ab y 1120 (A) bzw. 1220 (B) / 1280 (C), jeweils `#0b1220` mit 86–94 % Deckung am Rand und 0 % zur Mitte. Feed: entsprechend 440/360/320 px oben und 560/460/420 px unten.
- Abstände folgen dem 4-px-Raster (84, 132, 236, 430 …); Gruppenabstände sind immer größer als der Abstand innerhalb einer Gruppe.

## Farben

- Platzgrün `#0b2a1c`, dunkles Platzgrün `#0b2f1f`, fast schwarzes Ink `#0b1220`, Limette `#c6f24e`, Weiß `#ffffff`; im Verlauf zusätzlich `#0b1220` mit 86–94 % Deckung.
- Badge: Limette `#c6f24e` auf Ink `#0b1220`, Ring 5 px (Story) / 3 px (App-Vorschau).
- App-Tokens für den Seiten-Mock: `--background #f1f3ee`, `--card #ffffff`, `--primary #0f3b26`, `--secondary #e4ebe1`, `--accent #e7f4c4`, `--ink #0b1220`, `--sidebar #0b2a1c`, `--brand-lime #c6f24e`.

## Tatsächlich geladene Skills

Alle sieben Pflicht-Skills wurden mit `skill_view` geladen:

- `frontend-design` (creative)
- `claude-design` (creative)
- `popular-web-designs` (creative) – nur als Referenz für Kompositionsmuster; keine Vorlage, kein CDN-Muster übernommen
- `unslop` (frontend)
- `accessibility` (web)
- `web-quality-audit` (web)
- `html-mock-verification` (web)

Kein weiterer Skill geladen.

## Seiten-Mock: Bausteine und Maße

- Shell wie `AppShell.jsx`: Sidebar dunkel 264 px ab 1024 px, Topbar 56/64 px, mobile Bottom-Navigation mit sechs Punkten (Start, Training, Termine, Social, Scouting, Taktik), Social aktiv mit Limettenmarker. Markenbilder aus `img/`, Schriften aus `fonts/`.
- Inhalt: Kopf „Matchday-Bilder“ mit Hinweis „Die KI erzeugt nur den Hintergrund …“; eine Spalte bis 1023 px, ab 1024 px zweispaltig (`minmax(0,1fr)` + `minmax(380px,440px)`, Abstand 24 px). Rechte Spalte (Vorschau) ist ab 1024 px `position: sticky`.
- „Kommende Spiele“: drei Termine als Knöpfe, 64 px hoch, `aria-pressed`, gewählter Termin mit Limettenfläche `#e7f4c4`, Rand `#0f3b26` und 3-px-Marker; Klick belegt Mannschaft, Heim/Auswärts, Gegner, Datum, Uhrzeit, Wettbewerb und Ort vor.
- „Angaben zum Bild“: sieben Felder, Inputs und Selects 44 px hoch, 16 px Schrift, Rand `--input #7a8b75`; zweispaltig ab 480 px, Gegner und Ort über die volle Breite.
- „Stimmung“: Knopfgruppe mit `aria-pressed` (Flutlicht, Spieltag, Grafisch), genau eine Option gedrückt, aktiver Knopf `--primary` mit Limettenpunkt; daneben/darunter „Neues Motiv“ als Outline-Knopf mit Hinweis „erzeugt ein neues KI-Bild“. Knopfgruppe bleibt auch bei 360 px in einer Zeile.
- „Logos“: Vereinslogo mit Vorschau und „In der Verein-Seite änderbar“ (keine Bearbeitung); Gegnerlogo mit Vorschau und „Hochladen“, „Freistellen“, „Entfernen“; darunter Badge-Vorschau („DJK“) mit „Ohne Logo wird ein Initialen-Badge verwendet“.
- „Vorschau“: Feed (1080 × 1350) und Story (1080 × 1920) als SVG-Vorschauen nebeneinander, je „Herunterladen“ (primary) und „Teilen“ (nur unter 1024 px sichtbar, analog `navigator.share`). Labels stehen über den Bildern, Knöpfe unten bündig.
- Zustandsleiste unter der Seite: „Warten“ (Spinner `aria-hidden`, Text „Hintergrund wird erzeugt …“, bei `prefers-reduced-motion: reduce` steht der Spinner), „Fehler“ (Meldung „Der Hintergrund konnte nicht erzeugt werden. Bitte später erneut versuchen.“ + „Erneut versuchen“), „Leer“ („Keine kommenden Spiele gefunden. Termine unter Termine anlegen oder importieren.“).
- Verwendete UI-Bausteine aus dem Bestand: `button` (default/primary, outline, ghost nicht verwendet, danger, `sm`, `min-h-11`), `card` (Panel mit Kopf/Body), `input`, `native-select`, `label`, `badge`-Muster (Initialen-Badge), AppShell-Sidebar/Bottom-Nav, `Alert`-Farben für die Fehlerzeile. Keine Dialoge, keine Menüs, keine neuen Pakete.

## Geprüfte Punkte

- Story-/Feed-Screenshots der Richtungen A, B, C: 540 × 960 bzw. 540 × 675 px, per echtem Chromium aufgenommen; Bonus-Ansichten mit Badge im HTML sichtbar geprüft.
- Seiten-Mock bei 360, 390 und 1280 px: `scrollWidth == innerWidth`, kein Element über den rechten Rand; alle sichtbaren Knöpfe, Inputs und Selects ≥ 44 × 44 px; 1280 px zweispaltig (Inhalt 856 px, Vorschau 440 px).
- Interaktion getestet: Klick auf Stimmung setzt genau ein `aria-pressed="true"`; Klick auf Termin 2 hebt ihn hervor und belegt Gegner „TuS Moitzfeld“ sowie Datum 31.01.2027 vor.
- Tastaturfokus: Tab auf den Konto-Knopf, `:focus-visible` aktiv, Outline 2 px `#0f3b26`, Offset 2 px; auf dunklen Flächen Limette.
- Kontraste per sRGB-Formel gerechnet: `#58685e` auf `#f1f3ee` 5,28; auf `#ffffff` 5,90; `#3f5247` auf `#f1f3ee` 7,49; `#9a2216` auf `#fbece9` 6,99; `#c6f24e` auf `#0b1220` 14,45; Weiß auf `#0f3b26` 12,55; `#1b3526` auf `#e4ebe1` 10,90; Weiß auf `#0b2a1c` 15,42; Limette auf `#0b2a1c` 11,90. Alle ≥ 4,5:1.
- Keine externen Requests: alle `url(...)`/`src`/`href` sind relativ oder Data-URI; `grep http` findet nur den SVG-Namespace in einer Data-URI.
- Keine Änderungen außerhalb von `docs/03-design/`, keine Commits.

## Offene Punkte

- Auswahl der Richtung durch Benni; danach werden die Maße in `shared/social.mjs` / `src/lib/matchday-render.js` als Konstanten übernommen.
- Echtes Vereinslogo und Gegnerlogos liegen noch nicht vor; im Mock stehen Platzhaltergrafiken und Badges.
- Native Datums-/Zeitfelder zeigen im Screenshot die Locale des Test-Browsers (MM/TT/JJJJ, 12-h); im deutschen Browser erscheinen „24.01.2027“ und „15:15“.
- „Teilen“ ist im Mock nur sichtbar geschaltet; die echte Sichtbarkeit hängt an `navigator.share`.
