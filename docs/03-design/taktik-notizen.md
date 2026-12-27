# Taktikseite: Entwürfe A und B – Notizen für die Entwicklung

Stand: 27. Dezember 2026 · Aufgabe: Taktikseite (Aufgabe 5) · Grundlage: `docs/superpowers/specs/2026-12-27-taktikseite-design.md` (§2, §3, §6.4, §6.5)
Dateien: `taktik-mock-a.html`, `taktik-mock-b.html` (jeweils eigenständig, Schriften und Markenbilder eingebettet), `taktik-mock-a-390.png`, `taktik-mock-a-1280.png`, `taktik-mock-b-390.png`, `taktik-mock-b-1280.png`.

Die Dateien sind statische Entwürfe, keine Implementierung. Jede Datei zeigt die fünf Ansichten untereinander: (1) Taktikseite mit Reitern, (2) Liste mit Leer- und Fehlerzustand, (3) Brett-Editor, (4) Aufstellungs-Editor, (5) Lesansicht. Die Überschriften „Ansicht 1 von 5“ bis „Ansicht 5 von 5“ mit gestrichelter Oberlinie sind Annotation für die Besprechung, kein App-Inhalt.

## 1. Rahmen: Theme und Tokens

Der Auftrag nennt ein „dunkles Theme“. Der Bestand (`src/index.css`) ist ein helles Papiergrün (`--background #f1f3ee`) mit dunkler Sidebar (`#0b2a1c`), dunkler mobiler Navigation und dunklem Spielfeld (`#0b2f1f`). Beide Entwürfe folgen dem Bestand 1:1; „dunkel“ sind Navigation, Werkzeugleiste (B) und Feld. Keine neue Farbe, keine neue Designsprache, keine externen Requests: Barlow und Barlow Condensed stammen aus `docs/design/scouting/fonts`, die Markenbilder aus `docs/design/scouting/` und stecken als Data-URI in der Datei.

AppShell ist nachgebaut wie in `src/components/AppShell.jsx`: Sidebar ab 1024 px (264 px, Brand, Verein, fünf Navigationspunkte, Konto), darunter Bottom-Navigation mit fünf Punkten, Topbar 56 px mobil / 64 px ab 1024 px mit Seitentitel „Taktik“, Inhalt `max-width 80rem`.

Screenshot-Modus: `body.shot` stellt die klebenden Leisten (Sidebar, Topbar, Bottom-Navigation) für die Vollseiten-Aufnahme normal, damit nichts überlagert. Die Klasse wird nur für die PNGs gesetzt, nicht im Dokument selbst.

## 2. Richtung A – „Brett zuerst: eine ruhige Werkbank“

A bleibt am nächsten am Bestand: Reiter als gefüllte Pille wie im Training, Liste als eine geteilte Karte wie unter „Einheiten“, Editor als eine Spalte von höchstens 44 rem mit dem Feld in der Mitte. Werkzeuge, Rückgängig/Pfeil zurück/Leeren und die Objektfelder stehen in dieser Reihenfolge direkt unter dem Feld, die drei Abschlussknöpfe in einer Kartenfußzeile. Die Lesansicht ist eine helle Karte mit Hinweiszeile, Badge „Geteilt“ und nur „Teilen“ und „Drucken“; „Zurück zur Liste“ steht als Textknopf über der Karte.

## 3. Richtung B – „Zeichenbrett mit Inspektor“

B trennt Fläche und Werkzeug: Reiter als Unterstreichung mit Zähler-Chip, Liste als Datenblatt-Karten im Zweier-Raster (Name und Badge oben, Mannschaft/Formation/Geändert am als `dl`, Aktionen in der Fußzeile). Der Editor ist eine Arbeitsfläche mit dunkler Werkzeugleiste (Sidebar-Ton, aktives Werkzeug limettefarben) und einem Inspektor rechts, der ab 1024 px beim Scrollen stehen bleibt; mobil rutscht der Inspektor unter das Feld. Die Lesansicht ist ein dunkles Blatt mit Titel, Limetten-Badge, Formation und statischer Zeichnung, darunter nur „Teilen“ und „Drucken“.

## 4. Unterschiede auf einen Blick

| | A | B |
|---|---|---|
| Reiter | gefüllte Pille im weißen Container, Icon + Label + Zähler | Unterstreichung, Label + Zähler-Chip, ohne Icon |
| Liste | eine Karte, Zeilen mit Trennlinien, Aktionen rechts (ab 700 px) | Kartenraster, `dl` mit Labels, Aktionen in der Fußzeile |
| Listen-Aktionen mobil | „Öffnen“ über zwei Spalten, „Umbenennen“ / „Löschen“ halbbreit | „Öffnen“ voll, „Umbenennen“ / „Löschen“ halbbreit |
| Editor | eine Spalte, max. 44 rem; Werkzeuge hell, 4 × 2 | Arbeitsfläche + Inspektor (300 px, sticky); Werkzeuge dunkel, mobil 4 × 2, ab 640 px 8 × 1 |
| Objektfelder | eigener Kasten unter dem Feld, inkl. „Objekt entfernen“ | Inspektor mit „Objekt“, Aktionen unten im Inspektor |
| Abschlussknöpfe | Kartenfußzeile: Speichern / Teilen / Drucken | Inspektor: Speichern voll, Teilen + Drucken halb |
| Lesansicht | helle Karte, Hinweiszeile mit Info-Icon | dunkles Blatt, Hinweis unter den Knöpfen |
| Leer + Fehler | untereinander, volle Breite | nebeneinander (ab 720 px) |

## 5. Verwendete Bausteine

| Bereich | Bestand | Verwendung im Mock |
|---|---|---|
| Rahmen | `AppShell.jsx` | Sidebar, Bottom-Nav, Topbar, Brand, Konto-Avatar (Initialen), Nav-Marker in Limette |
| Seitenkopf | `SectionHeader.jsx` | Titel „Taktikboard“, Lead, Aktionen rechts; mobil Seitenkopf „Taktik“ im Inhalt, ab 1024 px im Topbar |
| Knöpfe | `ui/button.jsx` | Varianten default/primary, outline, ghost, destructive; Größen sm und Standard; alle auf 44 px Mindesthöhe |
| Karten | `ui/card.jsx` | Listenkarte (A), Kartenraster (B), Editor- und Inspektorkarten, Lesekarte |
| Badges | `ui/badge.jsx` | „Geteilt“ (accent, `#e7f4c4`/`#1f3810`), Zähler (secondary), „Geteilt“ auf dunklem Blatt (Limette) |
| Formular | `ui/input.jsx`, `ui/label.jsx`, `ui/native-select.jsx` | Name, Bezeichnung, Art, Mannschaft, Formation, „Aus Kader“; Select-Pfeil wie in `index.css` |
| Leerzustand | `EmptyPitch.jsx` | dieselbe Pitch-Grafik in beiden Leerzuständen |
| Werkzeuge | `DiagramEditor.jsx` | Reihenfolge, Glyphen (22 × 16) und Beschriftungen 1:1; Raster 4 Spalten; aktives Werkzeug `aria-pressed` |
| Feld | `DiagramEditor.jsx` | `viewBox 0 0 440 280`, Rasen `#0b2f1f`, Linien `#c6f24e` mit Deckung .7/.55, Mittelkreis r 34, Spieler r 10, Ball r 4, Hütchen 14 × 14, Tor 20 × 10, Pfeile weiß, Pass gestrichelt `6 4`, Beschriftung 10 px über dem Objekt, Auswahlring r 15 gestrichelt |
| Aufstellung | Design-Dokument §6.4 | dieselbe Feldgeometrie, elf Kreise r 11 mit Bezeichnung, gewählter Platz mit Ring r 17 |
| Reiter | `Training.jsx` | Muster „gefüllte Pille mit Limetten-Icon“ (A); Variante Unterstreichung (B) neu, aber aus denselben Tokens |
| Liste | `SavedPlans.jsx` | Kopf mit Zähler-Badge und „Neu“, geteilte Karte mit Zeilen (A), „Geteilt“ in der Metazeile |

Neue kleine Bausteine, die die Entwicklung als Markup nachbauen kann: `.objpanel` (A), `.inspector` und `.sobar` (B), `.sheet` (B, dunkles Blatt), `.state` (Leer/Fehler), `.tabs`/`.tab`, `.tools`/`.sobar__btn`.

## 6. Werte

### Abstände (px)

| Element | Wert |
|---|---|
| Seitenrand | 16 mobil, 40 ab 1024 px (wie AppShell) |
| Innenabstand Karten | 16 (Listenzeilen, Editor, Inspektor), 20 für Zustandskarten (B) |
| Abstand Gruppen im Editor | 14–16 |
| Abstand nach Abschnittsüberschrift | 16, davor 40 mit 16 oben |
| Raster | 2, 4, 6, 8, 12, 14, 16, 20 |
| Reiter-Container | Padding 4, Gap 4 (A); Tab-Innenabstand 10–16 (B) |
| Werkzeugraster | Gap 6, Kachel 56 hoch, Padding 8 im dunklen Balken (B) |
| Knopf | Höhe min. 44, Padding 0 14 (sm: 0 12), Gap 8 zum Icon, Radius 8 |
| Feld | Höhe 48, Padding 0 12, Radius 8, Label 14/600 mit 6 darunter |
| Untere Aktionen | 8 Gap, 14 Abstand nach oben, 1 px Trennlinie |
| Statuszeile | 8 Gap, 5–6 Abstand zum Feld |
| Bottom-Nav | 56 hoch je Punkt + 6/8 Padding + `env(safe-area-inset-bottom)` |

### Berührungsflächen

Alle Knöpfe, Reiter, Eingabefelder, Selects und Links im Mock: mindestens 44 × 44 px, gemessen bei 320, 390 und 1280 px (Skript, siehe §7). Werkzeugkacheln 56 px, Bottom-Nav-Punkte 56 px, Topbar-Konto 44 px, „Zurück zur Liste“ 44 px. Felder und Selects sind 48 px hoch und tragen 16 px Schrift, damit iOS nicht zoomt. Karten und ihre Polster sind keine Ziele; nur die Knöpfe sind Ziele. Feldobjekte und Plätze sind nicht fokussierbar und nicht als Knopf ausgezeichnet (nur Pointer, wie §2 und §6.4 es vorsehen).

### Farben (alle aus `src/index.css`, Kontraste gerechnet)

| Rolle | Wert | Kontrast |
|---|---|---|
| Grundfläche / Text | `#f1f3ee` / `#14251b` | 14,35:1 |
| Sekundärtext auf Grund | `#58685e` auf `#f1f3ee` | 5,28:1 |
| Sekundärtext auf Karte | `#58685e` auf `#ffffff` | 5,90:1 |
| Doku-Lede / Kicker | `#3f5247` / `#2f5a45` auf `#f1f3ee` | 7,49:1 / 7,04:1 |
| Primärknopf | `#ffffff` auf `#0f3b26` | 12,55:1 |
| Badge „Geteilt“ | `#1f3810` auf `#e7f4c4` | 11,12:1 |
| Badge Limette (B) | `#08261a` auf `#c6f24e` | 12,45:1 |
| Zähler-Badge | `#1b3526` auf `#e4ebe1` | 10,90:1 |
| Destruktiv | `#9a2216` auf `#ffffff` / auf `#fbece9` | 8,03:1 / 6,99:1 |
| Platzhalter | `#647568` auf `#ffffff` | 4,90:1 |
| Feldrahmen (Nicht-Text) | `#7a8b75` auf `#ffffff` | 3,63:1 |
| Sidebar: aktiv / inaktiv / Mikrotext | `#ffffff` / 64 % Weiß / 62 % Weiß auf `#0b2a1c` | 15,42 / 7,06 / 6,73:1 |
| Werkzeugleiste inaktiv (B) | 76 % Weiß auf `#0b2a1c` | 9,42:1 |
| Fokusring | `#0f3b26`, 2 px, Offset 2; auf dunklen Flächen `#c6f24e` | 11,23:1 |

Karten- und Trennlinien (`#d6ded3`, 1,38:1) sind dekorativ. Fehlerflächen nutzen `#fbece9` mit Rahmen `#e0b3ac` (zusätzlich zum Icon und Text, nicht nur Farbe). Es kommt keine neue Farbe hinzu; `#fbece9` und `#e0b3ac` sind die Werte aus `docs/design/scouting/scouting.css` bzw. den bestehenden Fehlerzuständen.

### Typografie

| Rolle | Familie | Größe / Gewicht |
|---|---|---|
| Doku-Titel | Barlow Condensed | 30–42 px, 600 |
| Ansichtsüberschrift (Annotation) | Barlow Condensed | 26 px, 600 |
| Seiten- und Kartenname | Barlow Condensed | 1,3–1,7 rem, 600, `line-height 1.02–1.05` |
| Fließtext, Labels | Barlow | 13–15 px; Labels 14 px / 600 |
| Eingaben, Selects | Barlow | 16 px |
| Mikrotexte, Badges, Zähler | Barlow | 11–12 px, 600; Zähler `tabular-nums` |
| Kicker, „Ansicht x von 5“, Zustandslabel | Mono-Stack | 11 px, 600, Tracking .10–.14 em, groß geschrieben |

## 7. Geprüfte Punkte

Gemessen im Browser (Chromium) an den fertigen Dateien; Skriptwerte, keine Schätzung.

| Prüfung | A | B |
|---|---|---|
| Kein horizontales Scrollen bei 320 / 390 / 1280 px | `scrollWidth` 320 / 390 / 1265 (1280 minus 15 px Scrollleiste) | 320 / 390 / 1265 |
| Knöpfe, Felder, Selects, Links ≥ 44 × 44 px | 0 Treffer unter 44 px (alle geprüften Breiten) | 0 Treffer |
| Accessible Name je Bedienelement | keins ohne Namen | keins ohne Namen |
| Doppelte IDs | keine | keine |
| `lang`, ein `h1` | `de`, 1 | `de`, 1 |
| Tastaturfokus | Tab-Reihe geprüft: `:focus-visible` greift, 2 px `#0f3b26`, Offset 2 | gleiche Regel; dunkle Leisten `#c6f24e` |
| Kontrast Text | kleinster Wert 4,90:1 (Platzhalter), sonst ≥ 5,28:1 | identisch |
| Reflow 320 px | Reiter ohne Icons, Formular einspaltig unter 380 px | Reiter 14 px, Werkzeuge 4 Spalten, Karten gestapelt |

Nicht automatisiert geprüft und offen: kein Lighthouse-/axe-Lauf (die Mocks laufen ohne Netz und ohne Node-Werkzeug im Designer-Profil), kein Screenreader-Test, kein echter Touch-Test auf Gerät. Die Kontraste sind nach WCAG-Formel gerechnet, nicht aus einem Tool.

## 8. Offene Punkte

1. **Theme-Begriff:** Auftrag sagt „dunkles Theme“, Bestand ist heller Inhalt mit dunkler Navigation und dunklem Feld. Die Entwürfe folgen dem Bestand. Wenn ein durchgehend dunkler Inhalt gewollt ist, ist das eine Änderung an `src/index.css` und nicht Teil dieser Mocks.
2. **Reiter-Muster B:** Die Unterstreichung ist neu, aber aus vorhandenen Tokens gebaut. Bitte mit dem Training-Reiter vergleichen und festlegen, ob beide Muster nebeneinander existieren dürfen.
3. **„Zurück zur Liste“** steht in beiden Entwürfen als Textknopf über dem Inhalt, nicht in der Kopfzeile. Falls die Zurück-Aktion in die Topbar soll, braucht der Topbar mobil Platz (Logo + Konto sind dort schon gesetzt).
4. **Kader-Namen** im Select „Aus Kader“ (Jonas Berger, Milan Korte, Tobias Reimann, Finn Albrecht) sind Beispielwerte; die echte Liste kommt aus `/api/teams`.
5. **Fehlerzustand** ist nur für die Liste gezeigt. Für Speichern/Teilen/Drucken greift laut §6.4 der bestehende Toast; ein eigener Fehlerzustand im Editor ist nicht gestaltet.
6. **Datumsangaben** in den Beispieldaten sind fiktiv und in Liste, Editor und Lesansicht auf denselben Eintrag abgestimmt („Standard Ecke links“, 19.12.2026).
7. **Kein Payload in der Liste:** Die Karten zeigen bewusst keine Brettvorschau, weil die Liste laut §6.3 kein Diagramm liefert. Eine Vorschau bräuchte eine API-Erweiterung.
8. **Screenshot-Modus:** Die PNGs entstehen mit `body.shot`. Ohne diese Klasse kleben Sidebar, Topbar und Bottom-Navigation wie in der App.
