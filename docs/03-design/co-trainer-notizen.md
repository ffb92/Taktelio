# Co-Trainer auf der Startseite: Entwürfe A und B – Notizen

Stand: 01.01.2027 · Branch `feature/co-trainer` · Grundlage: `docs/superpowers/specs/2026-12-31-co-trainer-design.md` (§3, §4, §6, §8, §9, §11), Bestand `src/components/Training.jsx`, `AppShell.jsx`, `Library.jsx`, `src/index.css`, `src/components/ui/`.

Dateien:
- `co-trainer-mock-a.html`, `co-trainer-mock-b.html` (eigenständig, CSS inline, Schriften aus `fonts/`, Markenbilder aus `img/`, kein externer Request, keine Abhängigkeit)
- `co-trainer-mock-a-390.png` (390 × 12778), `co-trainer-mock-a-1280.png` (1280 × 12606), `co-trainer-mock-b-390.png` (390 × 13685), `co-trainer-mock-b-1280.png` (1280 × 12781)

Jede Datei zeigt sechs Anschnitte untereinander mit Zwischenüberschriften: 1 Startseite mit Chat und den drei Vorschlagskarten, 2 Wartezustand, 3 leerer Zustand mit den zwei Hinweisen, 4 die bisherigen Wege (4a KI-Formular, 4b manuell), 5 Verlaufsliste mit Löschen, 6 Handyansicht bei 390 px (zwei Telefonrahmen). Die Anschnitte sind Besprechungsannotation, kein App-Inhalt. Beide Dateien antworten auf die Fensterbreite: 390 px ergibt die Handyansicht, 1280 px die Desktopansicht mit Sidebar. Der App-Rahmen (Sidebar, Topbar, Bottom-Navigation) ist `AppShell.jsx` nachgebaut, die Chatflächen sind mit Container Queries auf den Rahmen bezogen, damit die Telefonrahmen in Anschnitt 6 unabhängig von der Fensterbreite stimmen.

## 1. Richtung A – „Composer oben, Verlauf darunter“

A bleibt beim Lesefluss: Begrüßung, ein großes Eingabefeld, darunter der Verlauf als eine ruhige Spalte von höchstens 46 rem, mittig im Inhalt. Die bisherigen Wege sitzen als schmale Leiste direkt unter dem Feld („Genauer planen“, „Manuell“), die Hinweise stehen als Zeilen mit Knopf unter dem Verlauf, und Vorschläge erscheinen als Karten im Gespräch selbst. Der Verlauf ist kein fester Bestandteil: ein Knopf oben rechts öffnet die Unterhaltungen als Karte rechts neben der Chatspalte, mobil unter dem Feld.

## 2. Richtung B – „Trainerbank: feste Liste links, Feld unten“

B behandelt den Co-Trainer als Werkbank: eine Karte mit fester Liste der eigenen Unterhaltungen links (264 px) und dem Chat rechts, dessen Eingabefeld am unteren Kartenrand steht und nicht unter dem Verlauf wandert. Die bisherigen Wege stehen in der Kopfzeile des Chats statt unter dem Feld, die Begrüßung sitzt im Verlauf wie eine erste Nachricht. Mobil klappt die Liste oben als `<details>` auf, der Chat bleibt eine Karte mit Feld unten.

### Unterschied auf einen Blick

| | A | B |
|---|---|---|
| Einstieg | Composer oben, Verlauf darunter | Chatkarte, Feld am unteren Rand |
| Verlauf | Knopf „Verlauf“ (Uhr-Icon) öffnet Karte rechts / unter dem Feld | feste Spalte links, mobil Ausklappliste oben |
| Alte Wege | Leiste unter dem Composer | Knöpfe in der Chatkopfzeile |
| Begrüßung | Kopf der Seite, über dem Feld | erste Nachricht im Verlauf |
| Wartezustand | Karte mit Schrittliste (5 Zeilen, Haken/Spinner) | Karte mit großem laufendem Schritt, Fortschrittsbalken, Schritt-Chips |
| Hinweise (leer) | Abschnitt unter dem Verlauf | Abschnitt im Verlauf, Liste zeigt „Noch keine Unterhaltung“ |
| Löschen | im geöffneten Verlauf, Rückfrage in der Zeile | in der festen Liste bzw. Ausklappliste, Rückfrage in der Zeile |

## 3. Tatsächlich geladene Skills

Alle sieben Pflicht-Skills wurden mit `skill_view` geladen:

- `frontend-design` (creative)
- `claude-design` (creative)
- `popular-web-designs` (creative) – nur als Referenz für Kompositionsmuster gelesen; keine Vorlage und kein externes Font-/CDN-Muster übernommen
- `unslop` (frontend)
- `accessibility` (web)
- `web-quality-audit` (web)
- `html-mock-verification` (web)

Kein weiterer Skill geladen.

## 4. Verwendete UI-Bausteine aus `src/components/ui`

| Baustein | Verwendung im Mock |
|---|---|
| `button.jsx` | alle Knöpfe: `default` (Senden, Übernehmen, KI-Training erstellen, Einheit anlegen, Neue, Löschen), `outline` (Genauer planen, Plan vorschlagen, Ideen zeigen, Verlauf, Schalter), `ghost` (Manuell, Verwerfen, Zurück zum Chat, Abbrechen), `destructive` (Löschen in der Rückfrage); Größen `sm` (44 px), Standard (44 px), `lg` (48 px), Icon (44 × 44). Radius 10 px wie `rounded-[0.55rem]` |
| `card.jsx` | Vorschlagskarten (`.prop`, Radius 14 px, Rand `--border`, Kopf/Hauptteil/Fußzeile getrennt), Formularkarten (`.formcard`), Werkbank (`.workspace`), Verlaufskarte (`.drawer`) |
| `textarea.jsx` | Chat-Eingabefeld (Pillen-Container mit Fokusring, `min-height 78 px`, 16 px Schrift), „Weitere Wünsche“ im KI-Formular |
| `input.jsx` | Felder im KI-Formular und in der manuellen Auswahl, 44 px hoch, Rand `--input` |
| `native-select.jsx` | Altersgruppe, Planungsmodus im KI-Formular; Pfeil wie im Bestand (Inline-SVG, `--muted-foreground`) |
| `label.jsx` | Feldbeschriftungen, 14 px, Medium; „(optional)“ in `--muted-foreground` |
| `dialog.jsx`, `dropdown-menu.jsx`, `avatar.jsx`, `badge.jsx`, `switch.jsx`, `separator.jsx`, `alert.jsx`, `select.jsx` | nicht verwendet (im Co-Trainer-Entwurf nicht nötig: Konto-Menü, Dialoge und Badges kommen hier nicht vor) |

Eigene kleine Bausteine (aus den Tokens gebaut, für die Entwicklung nachbaubar): `.composer` (Feldkarte), `.ways`/`.ws__ways` (alte Wege), `.prop` mit `.blocks`, `.diff`, `.exs` (drei Vorschlagsarten), `.wait`/`.steps`/`.chips` (Wartezustand), `.hint` (Hinweiszeile), `.conv`/`.conv--confirm` (Verlaufszeile mit Löschen), `.drawer` (A), `.workspace`/`.wsacc` (B), `.formcard`/`.seg`/`.stepper`/`.fold` (bestehende Formulare).

## 5. Werte

### Abstände (px, 4er-Raster)

| Element | Wert |
|---|---|
| Inhalt mobil / ab 1024 px | Padding 20/16/30 bzw. 32/40/56 |
| Chatspalte A | `max-width: 46rem` (736 px), mittig |
| Werkbank B | Liste 264 px, Chat `min-height 560 px` ab 1024 px |
| Vorschlagskarte | Kopf 14/16/12, Blöcke 10 oben/unten, Fuß 12/16, Radius 14 |
| Abstand Gesprächsschritte | 22 (A) bzw. 20 (B) |
| Composer | Padding 10/12/12, Feld `min-height 78`, Radius 16 |
| Verlaufszeile | 56 hoch, Löschen-Knopf 44 × 44, Zeilenabstand 0 mit Haarlinie |
| Formular | Lücke 16, Feldlücke 6, Karte 18/20/20 |
| Hinweiszeile | 14 oben/unten, Icon-Kachel 36 × 36, Radius 10 |
| Radius | Karte 14, Composer 16, Knopf/Feld 10, Kachel 8–10, Avatar rund |

### Farben (nur Tokens aus `src/index.css`)

| Rolle | Wert | Kontrast geprüft |
|---|---|---|
| Grund | `#f1f3ee` | Text `#14251b` 14,35:1 |
| Karte | `#ffffff` | `--muted-foreground #58685e` 5,90:1 |
| Sekundär (Nutzernachricht, Kachel) | `#e4ebe1` | Text 13,18:1, muted 4,86:1 |
| Gedämpft | `#58685e` auf Grund 5,28:1, auf `--muted #e9eee6` 5,02:1 | |
| Aktion | `#0f3b26` | weiß 12,55:1, Limette `#c6f24e` 9,69:1 |
| Akzent | `#e7f4c4` | Text `#14251b` 14:1 |
| Fehler | `#b42318` | auf Weiß 6,57:1, weiß auf Fehler 6,57:1 |
| Feldrand | `#7a8b75` auf Weiß 3,63:1 (Grenze ≥ 3:1) |
| Sidebar | `#0b2a1c`, Text `#eff4ec` 13,82:1, inaktiv 72 % Weiß 7,76:1, Limette 11,90:1 |
| Fokus | 2 px `#0f3b26` auf hell (11,23:1), 2 px `#c6f24e` auf dunkel |

### Berührungs- und Fokusflächen

- Alle Knöpfe, Felder, Auswahlen, `summary` und Links: `min-height: 44px`; Icon-Knöpfe 44 × 44 (Verlauf, Löschen); `lg` 48; Bottom-Navigation 56; Verlaufszeile 56; Ausklapp-Kopf 52.
- Formularfelder 44 hoch, Textarea 78–92, `summary` 48.
- Fokus: `:focus-visible` 2 px `outline` mit 2 px Abstand auf jedem Bedienelement, auf dunklen Flächen Limette; Textarea im Composer bekommt zusätzlich den Fokusring, der Container die grüne Kante.
- Reduzierte Bewegung: Spinner und Chevron-Übergang stehen still (`prefers-reduced-motion`).

## 6. Geprüfte Punkte

Browser: Chromium über die Browser-Harness (CDP, `Emulation.setDeviceMetricsOverride`), `file://`, Anschnitt über CSS-Container-Queries.

| Prüfpunkt | Ergebnis |
|---|---|
| Kein horizontales Scrollen | `documentElement.scrollWidth === clientWidth` bei 320, 360, 390, 768 und 1280 px in beiden Dateien; kein sichtbares Element ragt über die Fensterbreite |
| Touch-Ziele | Skriptlauf über alle sichtbaren `button`, `a[href]`, `input`, `select`, `textarea`, `summary`: 130 (A) bzw. 154 (B) geprüft, alle ≥ 44 × 44, keine Ausnahme |
| Kontrast | Skriptlauf über alle sichtbaren Textknoten (Blend über die Elternkette, Großtext ≥ 3:1, sonst ≥ 4,5:1): 0 Treffer bei 320–1280 px in beiden Dateien |
| Tastaturfokus | echte Tab-Events: `:focus-visible` trifft zu, `outline-style: solid`, 2 px; Sidebar/Bottom-Nav Limette, helle Flächen `#0f3b26`; Reihenfolge folgt der Lesereihenfolge (Sidebar-Navigation, dann Aktionen, dann Verlauf, dann Feld) |
| Keine externen Requests | einzige `http`-Zeichenkette ist die SVG-Namespace-URL; Schriften aus `fonts/`, Bilder aus `img/`, alles relativ |
| Aufnahme | Volle Seite, Scrollleisten für die Aufnahme per injiziertem Stil ausgeblendet, Pixeldichte 1; 390 und 1280 px Breite exakt |
| Sichtprüfung | Anschnittweise als Ausschnitte bei 1280 px und 390 px angesehen: Karten, Blöcke, Diffs, Übungslinks, Schrittlisten, Formulare, Verlaufsliste, Telefonrahmen ohne Abschneiden |

## 7. Offene Punkte

- Alle Inhalte sind Beispieltexte (Verein „SV Odenthal“, U13, 12 Spieler, Termine, Übungstitel). Keine echten Vereins-, Kader- oder Übungsdaten.
- A zeigt die Unterhaltungen als Karte im Inhalt (rechts ab 1024 px, darunter mobil), nicht als überlagerndes Blatt. Wenn das echte Blatt von unten mit Schleier gewünscht ist, ist das eine kleine Änderung an `.drawer`.
- B hat das Eingabefeld am unteren Kartenrand, nicht am unteren Fensterrand klebend. In der App wäre `position: sticky` im Chatbereich die naheliegende Umsetzung; im Mock bleibt es im Fluss, damit die Screenshots nichts überlagern.
- Sidebar, Topbar und Bottom-Navigation stehen im Mock im Fluss statt fixiert (gleicher Grund). In der App bleiben sie wie in `AppShell.jsx` fixiert.
- „Übernehmen“ bei Übungsvorschlägen setzt nur den Status; die Karte sagt das ausdrücklich („Speichert keine Übung“), damit der Unterschied zum Plan nicht überrascht.

## 8. Nicht enthalten (laut Spec §11)

Keine Sprachsteuerung, keine Modellauswahl, kein Datei-Upload, keine Quellenzeile, kein Gedächtnis-Bereich, keine Schreibwerkzeuge, keine proaktiven KI-Texte; die zwei Hinweise sind feste Regeln. Die alte Zwei-Karten-Auswahl „Wie möchtest du planen?“ ist als Einstieg entfernt und lebt nur als „Genauer planen“/„Manuell“ weiter.
