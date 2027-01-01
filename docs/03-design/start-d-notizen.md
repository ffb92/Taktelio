# Startseite mit Co-Trainer – Entwurf D „Dunkle Mitte“: Notizen

Stand: 01.01.2027 · Branch `feature/startseite` · Grundlage: `docs/superpowers/specs/2027-01-01-startseite-design.md`, `docs/03-design/start-notizen.md`, `docs/03-design/start-mock-a.html` (Struktur, Inhalt), `docs/03-design/start-mock-c.html` (dunkles Grün, Mono-Labels, Kommandoleiste, Verlaufs-Panel), Bennis Vorgabe „Die Optik mit dem Grün hinterlegt gefällt mir. kombinier das mit dem A Ansatz.“

## 1. Richtung in drei Sätzen

Entwurf D ist Entwurf A, aber die ganze Startseite steht auf dunklem Platzgrün (`#0b2a1c` mit Verlauf zu `#08261a` und feinem Platzlinien-Raster), mit weißen Überschriften, gedämpftem Text und Limette nur für Aktives und Mono-Labels.
Der Aufbau bleibt der von A: Begrüßung und Composer mittig, Starter als Liste unter dem Feld, zwei Hinweis-Karten dezent darunter, Gespräch in der 46-rem-Spalte, Verlauf als Leiste rechts bzw. Blatt von unten, Composer unten fixiert.
Dunkel ist allein die Startseite: der Training-Tab im selben Mock bleibt hell wie im Bestand, nur der Nav-Punkt „Start“ steht zusätzlich vorn.

## 2. Tatsächlich geladene Skills

Mit `skill_view` geladen (alle sieben Pflicht-Skills):

- `popular-web-designs` (creative) – Katalog und Muster für dunkles Chrome mit einem Akzent; keine Farben, Fonts oder CDN-Muster übernommen, Palette und Typo bleiben aus `src/index.css`.
- `claude-design` (creative) – Oberflächentyp „Command / Inspect“, Anti-Slop-Punkte, Artefakt- und Prüfregeln.
- `frontend-design` (creative) – Typo-/Farb-/Layout-Plan, Regeln zu Mock-Boards, Container Queries und Handy-Rahmen.
- `unslop` (frontend) – 4-px-Raster, gleiche Dinge gleiche Größe, keine Dekoration, zurückhaltende Kanten.
- `accessibility` (web) – Kontrast, Fokus, Zielgrößen, native Bedienelemente, `lang`, Live-Regionen.
- `web-quality-audit` (web) – Prüfraster (Kontrast, Fokus, Zielgrößen, Validität, keine Konsolenfehler).
- `html-mock-verification` (web) – Chrome per CDP, 390/1280 ohne Scrollbalken, Overflow-, Fokus- und Kontrastprüfung.

Kein weiterer Skill geladen.

## 3. Dateien

- `start-mock-d.html` – eigenständig, CSS inline, Schriften aus `fonts/`, Markenbilder aus `img/`, kein JavaScript, kein externer Request, keine Abhängigkeit.
- `start-mock-d-390.png` (390 × 15488), `start-mock-d-1280.png` (1280 × 11823) – ganze Seite.
- `mobile/start-d-handy-leer.png` (780 × 2568), `mobile/start-d-handy-chat.png` (780 × 5174) – die zwei Handy-Rahmen bei dpr 2.

Sieben Anschnitte untereinander mit Zwischenüberschriften: 1 Rahmen mit Navigation, 2 leere Startseite mit Fokus im Composer, 3 Gespräch mit den drei Vorschlagskarten, 4 Wartezustand, 5 Verlauf mit Rückfrage (Desktop-Leiste plus Handy-Blatt), 6 Training-Tab hell, 7 Handyansicht 390 px (leer und Gespräch).

## 4. Verwendete Bausteine

Aus `src/components/ui` nachgebaut (wie in A/B/C):

| Baustein | Verwendung in D |
|---|---|
| `button.jsx` | dunkle Varianten: `.d-btn--lime` („Übernehmen“), `.d-btn--ghost` („Verwerfen“, „Abbrechen“), `.d-btn--outline` (Aktionen in Hinweis-Karten, „Neue Unterhaltung“), `.d-btn--destructive` („Löschen“ in der Rückfrage); `sm` 44 px, Fokus 3-px-Ring |
| `textarea.jsx` | Composer in leerer Seite, Gespräch, Rückfrage-Fläche; `resize: none`, Fokusring in Limette |
| `native-select.jsx` | Mannschafts-Chip „U13“ im Composer als Knopf mit Chevron dargestellt |
| `card.jsx` | Vorschlagskarten (`.d-prop`), Hinweis-Karten, Verlaufs-Leiste/-Blatt, Wartekarte |
| `label.jsx` | `sr-only`-Label am Composer, `aria-label` an Icon-Knöpfen |

Eigene kleine Bausteine: dunkler Composer, Kontext-Chip, Starter-Zeile, Hinweis-Karte mit Verwerfen und Mono-Kategorie, Folge-Chips, Vorschlagskarten (Plan, Planänderung alt → neu, Übungsvorschlag mit Bibliotheks-Link), Wartekarte mit Mono-Schritten, Verlaufszeile mit Löschen/Rückfrage, dunkles Blatt, helle Zwei-Karten-Auswahl im Training.

Farbwelt aus C übernommen: `.shellmain.dark` trägt Verlauf `#0b2a1c → #08261a`, das 44-px-Raster (`rgba(255,255,255,.045)`) liegt als Pseudo-Element darüber, die Kopfzeile ist transparent und dunkel wie die Seite (Marke invertiert, Vereinsname gedämpft, Titel weiß, 2-px-Balken in Limette). Die Sidebar ist dieselbe wie im Bestand (`AppShell.jsx`, `bg-sidebar`) mit Raster und Limettenmarker, die untere Leiste wie in C.

## 5. Werte

### Farben (Tokens aus `src/index.css`)

| Rolle | Wert |
|---|---|
| Grundfläche Startseite | `#0b2a1c` → `#08261a` (Verlauf 180°) |
| Text | `#eff4ec` |
| Gedämpft | `rgba(239,244,236,.72)` |
| Limette (Aktives, Links, Fokus, Mono-Labels, Senden, Nutzerblase, „Übernehmen“) | `#c6f24e` |
| Karten aufgehellt | `#143b29` (Composer, Vorschlagskarten, aktive Verlaufszeile) bzw. `rgba(255,255,255,.05)` (Starter, Hinweise, Warte-, Verlaufskarte) |
| Kartenkanten (dekorativ) | 1 px `rgba(255,255,255,.10)` |
| Kanten von Bedienelementen (Chip, Starter, Outline-Knopf, Folge-Chip) | 1 px `rgba(239,244,236,.40)` |
| Composer-Kante | 1 px `rgba(198,242,78,.55)`, im Fokus `#c6f24e` plus 3-px-Ring `rgba(198,242,78,.35)` |
| Fehler | `#b42318` mit Weiß (Löschen), Löschsymbol hover `#ffb4ab` |
| Fokusring dunkel | 3 px `#c6f24e`, Offset 2 px |

### Kontraste (mit sRGB-Formel gerechnet, teils aus dem gerenderten DOM)

| Paar | Kontrast |
|---|---|
| Weiß `#eff4ec` auf Grund `#0b2a1c` / `#08261a` / Karte `#143b29` | 13,82 / 14,45 / 11,15 |
| Gedämpft `.72` auf Grund / auf Karte `#143b29` / auf `rgba(255,255,255,.05)` | 7,76 / 6,58 / 6,99 |
| Limette auf Grund / auf Karte `#143b29` / auf `rgba(255,255,255,.05)` | 11,90 / 9,61 / 10,33 |
| Dunkel `#0b2a1c` auf Limette (Senden, Nutzerblase, „Übernehmen“) | 11,90 |
| Weiß auf `#143b29` / auf Chip `rgba(255,255,255,.06)` | 11,15 / 9,33 |
| Weiß auf Fehler `#b42318` | 6,57 |
| Platzhalter `.72` auf Composer `#143b29` | 6,58 |
| Kante `rgba(198,242,78,.55)` auf `#143b29` | 4,07 |
| Kante `rgba(239,244,236,.40)` auf Grund / auf Karte | 3,40 / 3,32 |
| Kanten `rgba(255,255,255,.10)` (dekorative Kartenkanten laut Vorgabe) | 1,34 (bewusst unter 3:1, nur Rahmen) |

### Typografie und Maße

Barlow 400/600/700, Barlow Condensed 600/700, lokal aus `fonts/`; Mono (`ui-monospace`) nur für Labels, Schritte und Meta-Zahlen. Mono-Labels 12 px, 600, Laufweite .08em, in Limette (`START / CO-TRAINER`, `VORSCHLÄGE`, `HINWEISE`, `START / VERLAUF`, `TERMIN`, `SCHWERPUNKT`, Vorschlagsarten). Begrüßung Barlow Condensed 600, 2,6 → 3,2 rem. Fließtext 15,5–17 px, Meta 13 px. Abstände auf dem 4-px-Raster; Lesespalte 46 rem; Verlaufsleiste 320 px mit 32 px Abstand; Composer Radius 22, Karten 14, Blatt 22; Composer-Textfeld `min-height` 84 (Rückfrage 56), bei Rahmen unter 360 px 112, damit der Beispielsatz nicht abschneidet.

### Berührung und Fokus

Alle Knöpfe, Chips, Verwerfen-, Löschen- und Senden-Knöpfe 44 px hoch, Icon-Knöpfe 44 × 44, Senden 48 × 48, Verlaufszeilen 56 px, Composer-Felder 56–112 px. Fokus: 3-px-Ring in Limette mit 2 px Offset auf allem Dunklen (inkl. Sidebar und unterer Leiste), auf hellen Flächen bleibt der grüne Ring des Bestands; Ringe werden nirgends entfernt.

## 6. Geprüfte Punkte

- Kein horizontales Scrollen: `documentElement.scrollWidth` = `clientWidth` bei 320, 360, 390, 768 und 1280 px, keine Elementkante über der Inhaltsbreite.
- Touch-Ziele: 156 sichtbare `button`, `a`, `input`, `textarea` je Breite geprüft, 0 Ausnahmen unter 44 × 44 px.
- Texteingaben: kein `textarea` mit `scrollHeight > clientHeight` bei 320/360/390/768/1280 (Platzhalter nirgends abgeschnitten).
- Kontrast: alle Textpaare ≥ 4,5:1 (Werte oben, aus dem gerenderten DOM nachgerechnet); Feld- und Bedienkanten ≥ 3:1; die 1-px-Kartenkanten `.10` bleiben wie vorgegeben dekorativ.
- Fokus: Tab-Sequenz geprüft, alle fokussierbaren Elemente in der dunklen Fläche zeigen `outline: 3px solid rgb(198,242,78)`, `:focus-visible` greift; Fokus im Composer in Anschnitt 2 als Zustand dargestellt.
- Schriften und Bilder: lokal, `document.fonts.check` für Barlow 400/600 und Barlow Condensed 600 positiv; Requests nur `start-mock-d.html`, 5 lokale Assets, keine externen URLs; 0 Skripte; keine Konsolen- oder Log-Einträge.
- IDs: 37, keine doppelt.
- Screenshots: bei genau 390 und 1280 px ohne Scrollbalken, ganze Dokumenthöhe (Maße in Abschnitt 3), Handy-Rahmen einzeln bei dpr 2.
- Sichtprüfung: dunkle Kopfzeile mit invertiertem Wordmark, Raster dezent, Verlaufsleiste rechts neben der 46-rem-Spalte (534 + 320 px bei 1280), Handy-Blatt mit Rückfrage, Training-Tab hell mit dunkler Sidebar.

## 7. Entscheidungen und offene Punkte

- **Nutzerblase in Limette** (`#c6f24e`, dunkler Text): Limette markiert damit „du handelst“ (Blase, Senden, „Übernehmen“), der Assistent bleibt Text auf Dunkel. Die Alternative `#143b29` wäre mangels Kontrast zur Fläche nur über eine Kante lesbar.
- **Kanten**: Die Vorgabe nennt für Karten 1 px `rgba(255,255,255,.10)`. Karten und Hinweise tragen genau das; bedienbare Elemente (Starter-Zeilen, Chip, Outline-Knöpfe, Folge-Chips) bekommen `rgba(239,244,236,.40)`, damit ihre Kante die 3:1 für Bedienelemente erreicht.
- **Sidebar im Training**: Benni schreibt „mit heller Sidebar wie im Bestand“; im Bestand ist die Sidebar laut `src/components/AppShell.jsx` (`bg-sidebar`) dunkelgrün. Deshalb bleibt die Sidebar in allen Anschnitten wie im Bestand dunkel, hell ist im Training die Fläche rechts (Kopfzeile und Inhalt). Wenn die Sidebar im Training tatsächlich hell werden soll, ist das eine Änderung am Bestand, nicht am Entwurf.
- Statische Mocks: Sticky-Verhalten (Composer unten, Sidebar) ist als Zustand dargestellt, nicht durch Scrollen erprobt; Hover, Disabled und Fokus der Rückfrage sind nur als Zustand gezeigt; die Bibliotheks-Links sind Anker (`#bibliothek`); Öffnen/Schließen des Verlaufsblatts und Fokusfang sind nicht Teil des Mocks.
- Keine Änderungen außerhalb von `docs/03-design/`, keine Commits.
