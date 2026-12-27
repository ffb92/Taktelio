# Auftrag Designer: Taktikseite (Aufgabe 5)

Projekt: Taktelio, /opt/data/workspace/Taktelio. Lies zuerst das Designdokument docs/superpowers/specs/2026-12-27-taktikseite-design.md (Abschnitte 2, 3, 6.4, 6.5), dazu den Bestand: src/components/AppShell.jsx, src/components/SavedPlans.jsx, src/components/Training.jsx, src/components/DiagramEditor.jsx, src/index.css, src/components/ui/.

Aufgabe: zwei eigenständige, unterscheidbare Entwürfe (Richtung A und Richtung B) für die neue Taktikseite als statische, eigenständige HTML-Mocks, die die vorhandene Optik der App fortsetzen (dunkles Theme, brand-lime, AppShell-Rahmen mit Sidebar bzw. mobiler Navigation; keine neue Designsprache, keine externen Webfonts, keine Abhängigkeiten).

Jeder Mock zeigt in einem scrollbaren Dokument, sauber untereinander mit Zwischenüberschriften:
1. Taktikseite mit zwei Reitern „Taktikboard“ und „Aufstellung“, Kopfzeile „Taktik“.
2. Liste gespeicherter Bretter: Karten mit Name, Mannschaft (oder „Privat“), Formation, „Geändert am“, Badge „Geteilt“ bei fremden Einträgen; Knöpfe Öffnen, Neu, bei eigenen zusätzlich Umbenennen und Löschen; Leerzustand und Fehlerzustand.
3. Brett-Editor: Kopf mit Zurück, Name, Mannschaftsauswahl, Formationsauswahl (4-4-2, 4-3-3, 3-5-2, 4-2-3-1); Werkzeugleiste (Auswahl, Spieler A, Spieler B, Hütchen, Tor, Ball, Pass, Laufweg); Feld 440 × 280 wie DiagramEditor; Aktionen Rückgängig, Pfeil zurück, Leeren; Bezeichnung/Kind/Mannschaft des gewählten Objekts; Knöpfe Speichern, Teilen, Drucken.
4. Aufstellungs-Editor: Feld mit 11 Kreisen und Bezeichnungen, Feld für „Bezeichnung“ des gewählten Platzes, „Aus Kader“-Auswahl, Formation, Speichern, Teilen, Drucken.
5. Lesansicht eines geteilten Eintrags: statische Zeichnung, nur Teilen, Drucken, Zurück.

Anforderungen aus dem Designdokument: Handy zuerst, 390 px und 1280 px sauber; 320 px ohne horizontales Scrollen; Berührungsflächen von Knöpfen, Eingabefeldern und Aktionen mindestens 44 × 44 px; sichtbarer Tastaturfokus; Kontrast mindestens 4,5:1; Feldobjekte und Plätze nur per Pointer (nichts erfinden, was der Plan ausschließt: keine Zonen-Werkzeuge, keine Bank, keine Trikotnummern, keine Freigabe per Link).

Ablage:
- docs/03-design/taktik-mock-a.html und docs/03-design/taktik-mock-b.html
- Screenshots bei 390 px und 1280 px je Entwurf: docs/03-design/taktik-mock-a-390.png, taktik-mock-a-1280.png, taktik-mock-b-390.png, taktik-mock-b-1280.png
- docs/03-design/taktik-notizen.md: je Entwurf drei Sätze Richtung und Unterschied, welche UI-Bausteine aus src/components/ui verwendet werden, welche Werte für Abstände/Farben/Touch-Höhen gelten.

Lade die Skills frontend-design, claude-design, popular-web-designs, accessibility und web-quality-audit und prüfe die Mocks mit accessibility und web-quality-audit (Kontrast, Fokus, Touch-Targets, kein horizontales Scrollen). Keine Änderungen außerhalb von docs/03-design/. Keine Commits. Abschluss: kurze Antwort (höchstens 10 Zeilen): Dateien, geprüfte Punkte, offene Punkte.
