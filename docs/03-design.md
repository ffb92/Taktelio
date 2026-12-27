# Design Taktikseite: gewählte Richtung

Stand: 27. Dezember 2026. Entwürfe in `docs/03-design/`, Notizen des Designers in `docs/03-design/taktik-notizen.md`.

## Wahl

Benni hat Richtung A gewählt: „Brett zuerst: eine ruhige Werkbank“. Richtung B („Zeichenbrett mit Inspector“ mit dunkler Werkzeugleiste und Inspektor) wird nicht gebaut.

## Die zwei Richtungen in drei Sätzen

- Richtung A: Reiter als gefüllte Pille wie im Training, Liste als eine geteilte Karte mit Zeilen und Aktionen rechts, Editor als eine Spalte von höchstens 44 rem mit Feld in der Mitte. Werkzeuge, Rückgängig/Pfeil zurück/Leeren und die Objektfelder folgen direkt unter dem Feld, die Abschlussknöpfe Speichern, Teilen, Drucken stehen in einer Kartenfußzeile. Die Lesansicht ist eine helle Karte mit Hinweiszeile und Badge „Geteilt“, nur Teilen, Drucken und Zurück.
- Richtung B: Reiter als Unterstreichung mit Zähler-Chip, Liste als Kartenraster mit Datenblatt-Zeilen, Editor als Arbeitsfläche mit dunkler Werkzeugleiste und Inspektor rechts. Mobil rückt der Inspektor unter das Feld, die Lesansicht ist ein dunkles Blatt.

## Übernommene Regeln für den Bau (Richtung A)

- Bestand und Tokens aus `src/index.css`: heller Inhalt `#f1f3ee`, Text `#14251b`, dunkle Sidebar `#0b2a1c`, Limette `#c6f24e`, Karten weiß, Radius und Abstände wie in den vorhandenen Komponenten.
- Rahmen und Navigation wie `AppShell.jsx`; Seitenkopf „Taktik“ mit Lead, Reiter als gefüllte Pille mit Icon, Label und Anzahl (Muster aus `Training.jsx`).
- Liste: eine Karte, Zeilen mit Trennlinien, Metazeile (Mannschaft oder „Privat“, Formation, „Geändert am“), Badge „Geteilt“ bei fremden Einträgen; Aktionen Öffnen (über zwei Spalten auf dem Handy), bei eigenen Umbenennen und Löschen halbbreit. Leer- und Fehlerzustand wie im Mock (Pitch-Grafik aus `EmptyPitch.jsx`, Fehlerfläche `#fbece9` mit Rahmen `#e0b3ac`).
- Editor: eine Spalte, Feld in der Mitte, Werkzeuge hell in 4 × 2 (Reihenfolge und Glyphen aus `DiagramEditor.jsx`), Objektfelder in eigenem Kasten unter dem Feld, Abschlussknöpfe in der Kartenfußzeile.
- Aufstellung: gleiche Feldgeometrie, 11 Kreise mit Bezeichnung, gewählter Platz mit Ring, Felder „Bezeichnung“ und „Aus Kader“ unter dem Feld.
- Lesansicht: helle Karte, Badge „Geteilt“, Hinweiszeile mit Info-Icon, nur Teilen, Drucken und „Zurück zur Liste“ als Textknopf über der Karte.
- Alle Knöpfe, Reiter, Eingabefelder und Selects mindestens 44 px hoch, Eingaben 16 px Schrift, Fokusring `#0f3b26` 2 px mit Offset 2 (auf dunklen Flächen Limette), kein horizontales Scrollen bei 320, 390, 1280 px. Feldobjekte und Plätze nur per Pointer, nicht fokussierbar.
- Keine neuen Farben, keine externen Webfonts, keine zusätzlichen Abhängigkeiten.

Offen aus den Notizen, ohne Einfluss auf Aufgabe 8–10: kein Lighthouse-/axe-/Screenreader-Lauf und kein echter Touch-Test; Kader-Namen im Mock sind Beispielwerte; Fehlerfälle im Editor laufen über den vorhandenen Toast.
