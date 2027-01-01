# Auftrag Designer: Co-Trainer auf der Startseite

Projekt: Taktelio, /opt/data/workspace/Taktelio (Branch feature/co-trainer). Lies zuerst das Designdokument docs/superpowers/specs/2026-12-31-co-trainer-design.md (§3, §4, §6, §8, §9, §11), dazu den Bestand: src/components/Training.jsx, src/components/AppShell.jsx, src/components/Library.jsx, src/index.css, src/components/ui/.

Zuerst laden (Pflicht): frontend-design, claude-design, popular-web-designs, unslop, accessibility, web-quality-audit, html-mock-verification. In den Notizen auflisten, welche davon tatsächlich geladen wurden.

Aufgabe: zwei eigenständige, unterscheidbare Entwürfe (Richtung A und Richtung B) für die neue Startseite mit dem Co-Trainer-Chat, als statische, eigenständige HTML-Mocks. Die vorhandene Optik der App wird fortgesetzt, keine neue Designsprache, keine externen Webfonts, keine Abhängigkeiten. Die Farb- und Typo-Tokens stehen in src/index.css (Auszug): Inhalt hell `--background #f1f3ee`, Text `--foreground #14251b`, Karten `--card #ffffff`, Aktion `--primary #0f3b26`, Akzent `--secondary #e4ebe1`, `--accent #e7f4c4`, `--muted #e9eee6`, `--muted-foreground #58685e`, Rand `--border #d6ded3`, Fehler `--destructive #b42318`, Sidebar dunkel `--sidebar #0b2a1c` mit `--sidebar-foreground #eff4ec` und Limette `--sidebar-primary #c6f24e`, `--brand-lime #c6f24e`; Schriften Barlow (Fließtext) und Barlow Condensed (Überschriften), Dateien liegen unter docs/03-design/fonts bzw. website/fonts.

Jeder Mock zeigt in einem scrollbaren Dokument, sauber untereinander mit Zwischenüberschriften:
1. Startseite (Training) mit dem Co-Trainer-Chat als Einstieg: freundliche Begrüßung, großes Eingabefeld mit Senden-Knopf, Verlauf mit 2–3 Beispielnachrichten. Enthalten sein müssen die drei Vorschlagskarten: neuer Trainingsplan (Karte mit Titel, Blöcken, „Übernehmen“ und „Verwerfen“), Planänderung (alte Stelle → neue Stelle je Zeile), Übungsvorschlag (3 Übungen mit Titel, Dauer, Schwerpunkt, Link in die Bibliothek).
2. Wartezustand während der Antwort: Fortschritt in Schritten („schaut in den Kader …“), nicht nur ein Spinner, mit 60-Sekunden-Hinweis.
3. Leerer Zustand ohne Verlauf, mit den zwei proaktiven Hinweisen als Zeilen mit Knopf: „Nächster Termin ohne Trainingsplan“ und „Letzter Schwerpunkt: drei Übungsideen“.
4. Zugang zu den bisherigen Wegen: „Genauer planen“ öffnet das bestehende KI-Formular, „Manuell“ die manuelle Auswahl (die alte Zwei-Karten-Auswahl „Wie möchtest du planen?“ verschwindet als Einstieg oder bleibt als kleine Leiste).
5. Verlaufsliste bzw. Seitenleiste/Ausklappliste der eigenen Unterhaltungen mit Löschen.
6. Handyansicht bei 390 px.

Anforderungen aus dem Designdokument: Handy zuerst, 390 px und 1280 px sauber; 320 px ohne horizontales Scrollen; Berührungsflächen von Knöpfen, Eingabefeldern und Aktionen mindestens 44 × 44 px; sichtbarer Tastaturfokus; Kontrast mindestens 4,5:1; nichts erfinden, was die Spec ausschließt: keine Sprachsteuerung, keine Modellauswahl, keine Datei-Uploads, keine Quellenzeile, kein Gedächtnis-Bereich, keine Schreibwerkzeuge in Stufe 1.

Ablage:
- docs/03-design/co-trainer-mock-a.html und docs/03-design/co-trainer-mock-b.html
- Screenshots bei 390 px und 1280 px je Entwurf: docs/03-design/co-trainer-mock-a-390.png, co-trainer-mock-a-1280.png, co-trainer-mock-b-390.png, co-trainer-mock-b-1280.png
- docs/03-design/co-trainer-notizen.md: je Entwurf drei Sätze Richtung und Unterschied, Liste der tatsächlich geladenen Skills, verwendete UI-Bausteine aus src/components/ui, Werte für Abstände/Farben/Touch-Höhen.

Prüfe die Mocks mit accessibility und web-quality-audit (Kontrast, Fokus, Touch-Targets, kein horizontales Scrollen). Keine Änderungen außerhalb von docs/03-design/ (plus die Mock-Dateien), keine Commits. Abschluss: kurze Antwort (höchstens 10 Zeilen): Dateien, geprüfte Punkte, offene Punkte.
