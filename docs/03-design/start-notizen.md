# Startseite mit Co-Trainer – Runde 2, drei Entwürfe: Notizen

Stand: 01.01.2027 · Branch `feature/startseite` · Grundlage: `docs/superpowers/specs/2027-01-01-startseite-design.md`, `docs/superpowers/specs/2026-12-31-co-trainer-design.md` (§3, §4, §6, §8, §11), Bestand `src/index.css`, `src/components/AppShell.jsx`, `src/components/Training.jsx`, `src/components/CoachChat.jsx`, `src/components/ui/`, abgelehnter Vorentwurf `co-trainer-mock-a.html`.

Dateien in `docs/03-design/`:
- `start-mock-a.html`, `start-mock-b.html`, `start-mock-c.html` – eigenständig, CSS inline, Schriften aus `fonts/`, Markenbilder aus `img/`, kein JavaScript, kein externer Request, keine Abhängigkeit.
- `start-mock-a-390.png` (390 × 14556), `start-mock-a-1280.png` (1280 × 11357)
- `start-mock-b-390.png` (390 × 16058), `start-mock-b-1280.png` (1280 × 11793)
- `start-mock-c-390.png` (390 × 16305), `start-mock-c-1280.png` (1280 × 11462)

Jede Datei zeigt sieben Anschnitte untereinander mit Zwischenüberschriften: 1 App-Rahmen mit Navigation, 2 Leere Startseite (mit Tastaturfokus im Composer), 3 Gespräch mit drei Vorschlagskarten und offenem Verlauf, 4 Wartezustand, 5 Verlauf mit Löschen und Rückfrage, 6 Training-Tab mit der Zwei-Karten-Auswahl, 7 Handyansicht 390 px (leere Startseite und Gespräch). Die Anschnitte sind Besprechungsannotation, kein App-Inhalt. Der Rahmen (Sidebar, Topbar, Bottom-Navigation) ist `AppShell.jsx` nachgebaut; alles Weitere hängt an Container Queries auf den Rahmen, damit die Telefonrahmen unabhängig von der Fensterbreite stimmen. In der Sidebar und der unteren Leiste ist „Start“ der erste Eintrag und aktiv, danach Training, Termine, Social Media, Scouting, Taktik; die Kopfzeile trägt Vereinsname und Seitentitel.

## 1. Die drei Entwürfe

### Entwurf A – „Mitte“ (Vorbild: Claude und ChatGPT)

A setzt die leere Startseite als ruhige helle Bühne: Begrüßung „Guten Tag, Benni“ mittig, ein Satz zum Können, darunter der große Composer mit Mannschafts-Chip U13 im Feld und rundem Senden-Knopf. Die vier Starter stehen als Liste unter dem Feld, die zwei Hinweis-Karten dezent darunter, jeweils mit Aktion und Verwerfen. Der Unterschied zu B und C liegt im Gespräch: alles bleibt in einer engen Spalte von 46 rem, der Verlauf öffnet sich als Leiste rechts bzw. als Blatt von unten, der Composer bleibt als Leiste unten stehen. (Richtung: Mitte und Lesefluss. Vorbild: Claude/ChatGPT, Composer als Hero. Unterschied: keine feste Nebenleiste, Hinweise und Starter sind Listen, das Gespräch bleibt zentriert.)

### Entwurf B – „Arbeitsfläche“ (Vorbild: Glean und Microsoft Copilot)

B behandelt die Startseite als Arbeitsfläche: Begrüßung linksbündig oben, der Composer als markante weiße Karte mit Kontext-Chip und beschriftetem „Senden“, die Starter als Raster aus vier Karten, die Hinweise als Stapel mit Aktion und Verwerfen. Am linken Rand des Inhalts steht dauerhaft eine schmale Leiste (224 px) mit den letzten Unterhaltungen und „Neue Unterhaltung“; sie bleibt auch im Gespräch stehen. Der Unterschied zu A und C: Der Verlauf ist immer da (Desktop), auf dem Handy klappt er über einen Knopf oben rechts als Karte auf, und die Vorschläge sind gleichgewichtige Karten statt Chips. (Richtung: Arbeitsfläche mit festem Verlauf. Vorbild: Glean/Copilot, Vorschlagskarten als Raster und Stapel. Unterschied: feste Leiste links, Kartenraster, Composer als Karte.)

### Entwurf C – „Kommandozeile“ (Vorbild: Raycast und Linear)

C beginnt mit einem dunklen Kopfbereich in Sidebar-Grün (`#0b2a1c`) mit feinem Platzlinien-Raster: Mono-Label „START / CO-TRAINER“, große Begrüßung in Weiß, darunter der Composer als Kommandoleiste mit Prompt-Zeichen, Feld, U13-Chip in Limette und Limetten-Senden. Im hellen Bereich darunter stehen die Vorschläge als zweispaltige Karten mit Mono-Befehlen (`/plan`, `/zusagen`, `/uebungen`, `/aendern`), die Hinweise mit Mono-Kategorien (TERMIN, SCHWERPUNKT). Der Unterschied zu A und B: Der Composer wandert im Gespräch an den unteren Rand und bleibt eine dunkle Kommandoleiste, der Verlauf ist ein dunkles Panel rechts bzw. ein Blatt, der Kopf bleibt als schmale dunkle Leiste stehen. (Richtung: Kommandozeile mit dunklem Kopf. Vorbild: Raycast/Linear, dunkles Chrome und Mono-Labels. Unterschied: Composer als Kommandoleiste, zweispaltige Karten, dunkles Verlaufs-Panel.)

### Unterschiede auf einen Blick

| | A „Mitte“ | B „Arbeitsfläche“ | C „Kommandozeile“ |
|---|---|---|---|
| Einstieg leer | zentriert, Composer als Hero | linksbündig, Composer als Karte | dunkler Kopf, Kommandoleiste |
| Starter | Liste aus 4 Zeilen | Raster aus 4 Karten | zweispaltige Karten mit Mono-Befehl |
| Hinweise | dezente Karten unter der Bühne | Stapel mit Aktion/Verwerfen | zwei Karten mit Mono-Kategorie |
| Verlauf | Leiste rechts / Blatt von unten | feste schmale Leiste links / Karte mobil | dunkles Panel rechts / Blatt mobil |
| Composer im Gespräch | sticky Leiste unten, hell | sticky Karte unten, hell | sticky Kommandoleiste unten, dunkel |
| Signatur | ruhige 46-rem-Spalte | feste Arbeitsleiste | dunkles Chrome mit Limette |

## 2. Tatsächlich geladene Skills

Mit `skill_view` geladen (alle sieben Pflicht-Skills):

- `popular-web-designs` (creative) – zusätzlich die Vorlagen `claude.md`, `raycast.md`, `linear.app.md` gelesen. Übernommene Muster: zentrierter Hero mit großem Composer und ruhiger heller Fläche (Claude), dunkles Chrome mit Kommandoleiste, Mono-Labels und fester Breite (Raycast), schmale dunkle Kopfleiste, Karten mit 12-px-Radius und zurückhaltende Rahmen (Linear). Keine Farben, Fonts oder CDN-Muster übernommen; Farben und Typo bleiben aus `src/index.css`.
- `claude-design` (creative) – Oberflächentyp „Command / Inspect“, Anti-Slop-Punkte, Artefakt- und Prüfregeln.
- `frontend-design` (creative) – Typo-/Farb-/Layout-Plan, Regeln zu Mock-Boards, Container Queries und Schuss-Modus.
- `unslop` (frontend) – 4-px-Raster, gleiche Dinge gleiche Größe, keine Dekoration, Icons aus einem Satz, zurückhaltende Schatten.
- `accessibility` (web) – Kontrast, Fokus, Zielgrößen, native Bedienelemente, `lang`, Live-Regionen.
- `web-quality-audit` (web) – Prüfraster (Kontrast, Fokus, Zielgrößen, Validität, keine Konsolenfehler).
- `html-mock-verification` (web) – Chrome per CDP, 390/1280 ohne Scrollbalken, Overflow-, Fokus- und Kontrastprüfung.

Kein weiterer Skill geladen.

## 3. Verwendete Bausteine aus `src/components/ui`

| Baustein | Verwendung im Mock |
|---|---|
| `button.jsx` | alle Knöpfe: `default` (Senden, Übernehmen, Löschen im Training), `outline` (Plan vorschlagen, Ideen ansehen, Verlauf, Neue Unterhaltung), `ghost` (Verwerfen, Abbrechen), `destructive` (Löschen in der Rückfrage); Größen `sm` (44 px), Standard (44 px), Icon (44 × 44), `lg` nicht verwendet. Radius 10 px wie `rounded-[0.55rem]`, Fokus 3-px-Ring |
| `textarea.jsx` | Composer-Feld in A und B (16–17 px, `resize: none`, Fokusring), in C als einzeiliges Textfeld in der Kommandoleiste |
| `native-select.jsx` | Mannschafts-Chip „U13“ im Composer (A rund, B eckig, C Mono/Limette): als Knopf mit Chevron dargestellt, weil im statischen Mock kein Select aufgeklappt wird |
| `card.jsx` | Vorschlagskarten (`.prop`, Radius 14 px, Kopf/Blöcke/Fußzeile), Hinweis-Karten, Starter-Karten in B/C, Verlaufs-Leiste/Panel |
| `label.jsx` | `sr-only`-Label am Composer („Nachricht an den Co-Trainer“), sichtbare Labels ersetzt durch `aria-label` an Icon-Knöpfen |
| `alert.jsx`, `dialog.jsx`, `dropdown-menu.jsx`, `badge.jsx`, `switch.jsx`, `separator.jsx`, `input.jsx`, `select.jsx` | nicht verwendet: kein Fehlerzustand im Anschnitt, kein Dialog, kein Konto-Menü, keine Badges, kein Streaming-Schalter, keine Trennlinien-Komponente; die Rückfrage vor dem Löschen steht in der Zeile (wie im Bestand `confirm`) statt in einem Dialog |

Eigene kleine Bausteine (aus den Tokens, für die Entwicklung nachbaubar): Composer je Entwurf, Kontext-Chip, Starter-Zeile/-Karte, Hinweis-Karte mit Verwerfen, Folge-Chips, Vorschlagskarte mit drei Arten (Plan, Planänderung alt → neu, Übungsvorschlag mit Bibliotheks-Link), Wartekarte mit Schritten, Verlaufszeile mit Löschen/Rückfrage, Zwei-Karten-Auswahl im Training.

## 4. Werte

### Abstände (px, 4er-Raster)

| Element | Wert |
|---|---|
| Inhalt mobil / ab 1024 px | Padding 20/16/30 bzw. 32/40/56; C oben/unten ohne Padding (flush) |
| Lesespalte Gespräch | `max-width: 46rem` (736 px), mittig |
| B-Verlaufsleiste | 224 px, Abstand zur Spalte 36 px |
| A-Verlaufsleiste | 320 px, Abstand 32 px |
| C-Verlaufs-Panel | 320 px |
| Composer (A) | Padding 14/16, Textbereich `min-height 84`, Radius 22, unten sticky Padding 12/16 |
| Composer (B) | Padding 18/18/14, Textbereich `min-height 80`, Radius 20 |
| Kommandoleiste (C) | Padding 8/8/8/14, Feld `min-height 44`, Radius 14 |
| Starter | A Zeile `min-height 60`, Lücke 8; B/C Karte `min-height 132–136`, Lücke 12 |
| Vorschlagskarte | Kopf 14/16/12, Blöcke 10 oben/unten, Fuß 12/16, Radius 14 |
| Gesprächsschritte | 22 px Lücke |
| Hinweis-Karte | Padding 14–16, Icon-Kachel 36–40, Lücke 12 |
| Verlaufszeile | `min-height 56`, Löschen 44 × 44 |
| Raster | 4 px; alle festen Werte sind Vielfache von 4 (Ausnahme: optische 2-px-Nudges an Kanten) |

### Radien

10 px Knopf/Feld/Chip (B), 12 px C-Karten, 14 px A/B-Karten und Vorschlagskarten, 16 px Trainingskarten, 20–22 px Composer A/B, 22 px Blatt oben, 999 px runde Chips (A, Folge-Chips).

### Farben (nur Tokens aus `src/index.css`, Kontraste mit sRGB-Formel gerechnet)

| Paar | Kontrast |
|---|---|
| Text `#14251b` auf Grund `#f1f3ee` / Karte `#ffffff` | 14,35 / 16,03 |
| Gedämpft `#58685e` auf Grund / Karte / Secondary / Hinweiskarte | 5,28 / 5,90 / 4,86 / 5,64 |
| Weiß auf Aktion `#0f3b26` | 12,55 |
| Limette `#c6f24e` auf Sidebar `#0b2a1c` / Sidebar-Accent `#143b29` / Aktion | 11,90 / 9,61 / 9,69 |
| Sidebar-Text `#eff4ec` 80 % auf `#0b2a1c` / `#143b29` | 9,31 / 7,74 |
| Sidebar-Text 74 % (untere Leiste) auf `#0b2a1c` | 8,13 |
| Aktion `#0f3b26` auf Grund / Karte (Links, Aktivtexte) | 11,23 / 12,55 |
| Geist `#1b3526` auf Grund / Secondary | 11,87 / 10,90 |
| Fehler `#b42318` auf Karte, Weiß auf Fehler | 6,57 |
| Platzhalter `#58685e` auf Karte | 5,90 |
| Rahmen `--input #7a8b75` auf Karte / Grund (Feld- und Chipkanten) | 3,63 / 3,25 |
| C-Kommandoleiste: Limette 55 % auf `#143b29` (Kante) | 4,07 |
| Fokusring `#0f3b26` auf Grund / Karte, Limette auf Sidebar | 11,23 / 12,55, 11,90 |

### Typografie

Barlow 400/600/700, Barlow Condensed 600/700, lokal aus `fonts/`; Mono nur für Labels und Zahlen (`ui-monospace`). Begrüßung A 2,6 → 3,2 rem, B 2,5 → 3,0 rem, C 2,7 → 3,6 rem (Barlow Condensed 600, `letter-spacing .008em`). Fließtext 15,5–17 px, Meta 13–13,5 px, Mono-Labels 12 px. Keine Negativ-Laufweite bei kleiner Schrift.

### Berührung und Fokus

Alle Knöpfe, Chips, Verwerfen-Knöpfe, Löschen-Knöpfe, Verlaufszeilen und Sendeknöpfe: `min-height` 44 px, Icon-Knöpfe 44 × 44 px, Composer-Felder 44–84 px. Tastaturfokus: `:focus-visible` mit 3-px-Ring, 2 px Offset, `--ring #0f3b26` auf hellen Flächen, `--sidebar-primary #c6f24e` auf dunklen Flächen; Ringe werden nirgends entfernt. Die fokussierte Kommandoleiste und der fokussierte Composer zeigen zusätzlich 3 px `box-shadow`-Ring.

## 5. Geprüfte Punkte

- Kein horizontales Scrollen: `documentElement.scrollWidth` = 320/360/390/1280 minus Scrollbalken, an allen vier Breiten je Entwurf gleich der Inhaltsbreite; kein Element ragt über den Rahmen (Element-Prüfung per `getBoundingClientRect`).
- Touch-Ziele: alle sichtbaren `button`, `a`, `input`, `textarea` bei 320, 360, 390 und 1280 px mindestens 44 × 44 px – 0 Ausnahmen.
- Kontrast: alle Textpaare ≥ 4,5:1, Feld-/Chipkanten ≥ 3:1 (Werte oben).
- Fokus: Tab-Sequenz geprüft; Sidebar (Limette) und helle Flächen (Grün) zeigen 3-px-Ring, `:focus-visible` greift; Composer-Fokus im Anschnitt 2 als Zustand dargestellt.
- Schriften und Bilder: lokal, `document.fonts.check` für Barlow und Barlow Condensed positiv; keine externen Ressourcen, kein JavaScript.
- Screenshots: bei exakt 390 px und 1280 px ohne Scrollbalken, ganze Dokumenthöhe (Maße oben).

## 6. Offene Punkte

- Statische Mocks: Sticky-Verhalten (Composer unten, Sidebar, B-Leiste) ist als Zustand dargestellt, nicht durch Scrollen erprobt; das echte Verhalten kommt mit `position: sticky` im Build.
- Mobiles Verlaufs-Blatt (A) und Karte (B) sowie das dunkle Blatt (C) sind als eigene Anschnitte gezeigt; Öffnen/Schließen und Fokusfang sind nicht Teil des Mocks.
- Hover- und Disabled-Zustände sind nur angedeutet; Fehlerzustand (Alert) ist in keinem Anschnitt gezeigt, weil er in der Aufgabe nicht verlangt ist.
- Die Bibliotheks-Links in den Übungsvorschlägen sind Anker (`#bibliothek`), kein echter Sprung in den Training-Tab.
- Keine Änderungen außerhalb von `docs/03-design/`, keine Commits.
