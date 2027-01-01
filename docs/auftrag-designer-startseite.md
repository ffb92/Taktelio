# Auftrag Designer: Startseite mit Co-Trainer (Runde 2, drei Entwürfe)

Projekt: Taktelio, Worktree /opt/data/workspace/Taktelio-start (Branch feature/startseite). Lies zuerst docs/superpowers/specs/2027-01-01-startseite-design.md und docs/superpowers/specs/2026-12-31-co-trainer-design.md (§3, §4, §6, §8, §11). Sieh dir den Bestand an: src/index.css, src/components/AppShell.jsx, src/components/App.jsx, src/components/Training.jsx, src/components/CoachChat.jsx, src/components/ui/. Benni hat den bisherigen Entwurf docs/03-design/co-trainer-mock-a.html abgelehnt („Optisch gefällt mir das noch nicht so“). Es braucht eine neue Runde, die aussieht wie der Start einer großen App, nicht wie eine Formularseite.

Zuerst laden (Pflicht): popular-web-designs, claude-design, frontend-design, unslop, accessibility, web-quality-audit, html-mock-verification. In den Notizen auflisten, welche davon tatsächlich geladen wurden. Nutze die Vorlagen und Muster aus popular-web-designs.

Aufgabe: drei eigenständige, deutlich unterscheidbare Entwürfe, je als eigenständige HTML-Datei mit benanntem Vorbild:

- **Entwurf A „Mitte“** nach Claude und ChatGPT: Composer groß in der Mitte der leeren Startseite, ruhige helle Fläche, Begrüßung darüber, Starter-Chips als Liste unter dem Feld, Kontext-Chip für die Mannschaft im Composer, Hinweis-Karten dezent darunter.
- **Entwurf B „Arbeitsfläche“** nach Glean und Microsoft Copilot: Begrüßung linksbündig oben, Starter- und Hinweis-Karten als Raster bzw. Stapel mit Aktion und Verwerfen, Composer als markante Karte mit Kontext-Chip, letzte Unterhaltungen als feste schmale Leiste am linken Rand des Inhalts.
- **Entwurf C „Kommandozeile“** nach Raycast und Linear: dunkler Kopfbereich (Sidebar-Grün `#0b2a1c`) mit Composer wie eine Kommandoleiste, Mono-Labels, zweispaltige Vorschlags-Karten, Gespräch im hellen Bereich darunter oder als Panel.

Farben und Typo aus src/index.css: heller Inhalt `--background #f1f3ee`, Text `--foreground #14251b`, Karten `--card #ffffff`, Aktion `--primary #0f3b26`, `--secondary #e4ebe1`, `--accent #e7f4c4`, gedämpft `--muted-foreground #58685e`, Rand `--border #d6ded3`, Fehler `--destructive #b42318`, dunkle Sidebar `--sidebar #0b2a1c` mit `--sidebar-foreground #eff4ec` und Limette `--sidebar-primary #c6f24e`; Schriften Barlow und Barlow Condensed (Dateien unter docs/03-design/fonts bzw. website/fonts). Keine externen Webfonts, keine Abhängigkeiten.

Jeder Mock zeigt in einem scrollbaren Dokument, sauber untereinander mit Zwischenüberschriften:
1. **App-Rahmen mit Navigation**: Sidebar (Desktop) bzw. untere Leiste (Handy) wie in AppShell.jsx, aber mit neuem erstem Eintrag „Start“ (aktiv), danach Training, Termine, Social Media, Scouting, Taktik; Kopfzeile „Start“ mit Vereinsname.
2. **Leere Startseite**: Begrüßung mit Vornamen („Guten Tag, Benni“ oder ähnlich), ein Satz zum Können, großer Composer mit Platzhalter als echtem Beispielsatz (kein „Frag mich alles“), Mannschafts-Chip (z. B. „U13“), 3–4 Starter-Chips in voller Sprache, z. B. „Plan für das Training am Dienstag“, „Wer hat für Donnerstag zugesagt?“, „Übungsideen für Passspiel“, „Letzte Einheit leichter machen“; Hinweis-Karten („Nächster Termin ohne Trainingsplan“, „Letzter Schwerpunkt: drei Übungsideen“) mit Aktion und Verwerfen.
3. **Gespräch**: Verlauf in zentrierter Spalte (rund 46rem), Nutzer- und Assistentenblasen, mindestens eine Vorschlagskarte (Plan mit „Übernehmen“/„Verwerfen“), eine Planänderung alt → neu, eine Übungsvorschlags-Karte mit Bibliotheks-Link, 2–3 Folge-Chips nach der Antwort, Composer unten fixiert, Verlauf-Leiste bzw. -Blatt offen.
4. **Wartezustand**: Fortschritt als Schritte („schaut in den Kader …“, „sieht Termine durch …“), 60-Sekunden-Hinweis.
5. **Verlauf**: Liste der Unterhaltungen mit „Neue Unterhaltung“ und Löschen mit Rückfrage (je Entwurf: Leiste, Spalte oder Blatt).
6. **Training-Tab zurückgesetzt**: die frühere Zwei-Karten-Auswahl „Mit KI planen“ und „Selbst erstellen“, ohne Chat.
7. **Handyansicht 390 px** der leeren Startseite und des Gesprächs.

Anforderungen: Handy zuerst, 390 px und 1280 px sauber, 320 px ohne horizontales Scrollen; Berührungsflächen mindestens 44 × 44 px; sichtbarer Tastaturfokus (3-px-Ring, nicht entfernen); Kontrast mindestens 4,5:1; nichts erfinden, was die Spec ausschließt (keine Spracheingabe, keine Modellauswahl, keine Datei-Uploads, keine Quellenzeile, kein Gedächtnis-Bereich, kein Streaming-Schalter, keine erfundenen Personen- oder Vereinsnamen außer den Beispielen SV Odenthal / U13 wie im Bestand).

Ablage:
- docs/03-design/start-mock-a.html, start-mock-b.html, start-mock-c.html
- Je Entwurf Screenshots bei 390 px und 1280 px: docs/03-design/start-mock-a-390.png, start-mock-a-1280.png, ebenso für b und c
- docs/03-design/start-notizen.md: je Entwurf drei Sätze Richtung, Vorbild und Unterschied, Liste der tatsächlich geladenen Skills, verwendete Bausteine aus src/components/ui, Werte für Abstände/Farben/Touch-Höhen.

Prüfe alle drei Mocks mit accessibility und web-quality-audit (Kontrast, Fokus, Touch-Targets, kein horizontales Scrollen). Keine Änderungen außerhalb von docs/03-design/, keine Commits. Abschluss: kurze Antwort (höchstens 10 Zeilen): Dateien, geprüfte Punkte, offene Punkte.
