# Auftrag Designer: Startseite Entwurf D – A-Aufbau auf dunklem Grün

Projekt: Taktelio, Worktree /opt/data/workspace/Taktelio-start (Branch feature/startseite). Lies docs/superpowers/specs/2027-01-01-startseite-design.md, docs/03-design/start-notizen.md und den Entwurf docs/03-design/start-mock-a.html (Struktur, Inhalt) sowie docs/03-design/start-mock-c.html (dunkles Grün, Mono-Labels, Kommandoleiste). Bennis Vorgabe: „Die Optik mit dem Grün hinterlegt gefällt mir. kombinier das mit dem A Ansatz.“ Als Referenz dient sein Bildschirmfoto der Verlauf-Ansicht aus C: dunkelgrüner Grund `#0b2a1c`, feines Platzlinien-Raster, Limette `#c6f24e` für aktive Elemente und Mono-Labels, weiße Überschriften, dunkle untere Leiste mit Limetten-Markierung.

Zuerst laden (Pflicht): popular-web-designs, claude-design, frontend-design, unslop, accessibility, web-quality-audit, html-mock-verification. In den Notizen auflisten, was tatsächlich geladen wurde.

Aufgabe: genau ein Entwurf D als eigenständige HTML-Datei. Struktur, Inhalt und Anordnung von A, Farbwelt von C:

- **Grundfläche der Startseite dunkelgrün** (`#0b2a1c` mit Verlauf zu `#08261a`, feines Platzlinien-Raster wie in C, sparsam), Text weiß `#eff4ec`, gedämpft `rgba(239,244,236,.72)`, Limette `#c6f24e` für aktive Elemente, Links, Fokus und den Senden-Knopf, Mono-Labels (z. B. „START / CO-TRAINER“, „VORSCHLÄGE“, „HINWEISE“) in Limette.
- **A-Aufbau bleibt**: Begrüßung „Guten Tag, Benni“ mittig, ein Satz zum Können, großer Composer mittig (mehrzeilig, Mannschafts-Chip U13, runder Limetten-Senden-Knopf), vier Starter als Liste unter dem Feld, zwei Hinweis-Karten dezent darunter mit Aktion und Verwerfen. Karten dunkelgrün aufgehellt (`#143b29` bzw. `rgba(255,255,255,.05)`) mit 1-px-Kante `rgba(255,255,255,.10)`, keine hellen weißen Karten auf der Startseite.
- **Gespräch**: zentrierte Spalte 46 rem, Nutzerblase in Limette/`#143b29`, Assistentenantwort als Fließtext auf dunklem Grund, Vorschlagskarten dunkel mit Limetten-Aktionen („Übernehmen“ Limette auf dunkel, „Verwerfen“ Ghost), Planänderung alt → neu, Übungsvorschlag mit Bibliotheks-Link, 2–3 Folge-Chips, Composer unten fixiert in derselben dunklen Optik.
- **Verlauf**: wie in Bennis Bildschirmfoto („START / VERLAUF“, „Unterhaltungen“, Liste mit Limetten-Titel der aktiven Unterhaltung, Papierkorb, Rückfrage mit rotem Löschen), auf dem Desktop als Leiste rechts neben der Spalte, mobil als Blatt.
- **Wartezustand**: Schritte in Limette/Mono, 60-Sekunden-Hinweis.
- **Rest der App bleibt hell**: Der Training-Tab im selben Mock zeigt weiter die helle Zwei-Karten-Auswahl („Mit KI planen“ / „Selbst erstellen“) mit heller Sidebar wie im Bestand, nur der neue Nav-Punkt „Start“ steht zusätzlich vorn. So ist sichtbar, dass die dunkle Fläche allein die Startseite ist.
- Kopfzeile der Startseite dunkel wie die Seite (Marke, Vereinsname, Titel „Start“), Sidebar bzw. untere Leiste wie in C (dunkel, Limetten-Markierung bei „Start“).

Anschnitte je Mock untereinander mit Zwischenüberschriften: 1 Rahmen mit Navigation (Start aktiv), 2 leere Startseite (mit Fokus im Composer), 3 Gespräch mit den drei Vorschlagskarten, 4 Wartezustand, 5 Verlauf mit Rückfrage, 6 Training-Tab hell zurückgesetzt, 7 Handyansicht 390 px (leer und Gespräch). Die Handyansicht ist Benni am wichtigsten.

Farben und Schriften aus src/index.css, Barlow und Barlow Condensed lokal aus docs/03-design/fonts, keine externen Requests, kein JavaScript. Kontrast: weiße und gedämpfte Texte auf `#0b2a1c`/`#143b29` ≥ 4,5:1, gedämpfter Text auf `#143b29` prüfen und ggf. heller nehmen; Limette auf Dunkel ≥ 4,5:1; Feld- und Kartenkanten ≥ 3:1. Touch-Ziele ≥ 44 × 44 px, Fokusring 3 px in Limette auf Dunkel (nicht entfernen), 320 px ohne horizontales Scrollen, Handy zuerst.

Ablage:
- docs/03-design/start-mock-d.html
- Screenshots: docs/03-design/start-mock-d-390.png und start-mock-d-1280.png (ganze Seite) sowie einzeln die zwei Handy-Rahmen: docs/03-design/mobile/start-d-handy-leer.png und start-d-handy-chat.png (wie bei a/b/c)
- docs/03-design/start-d-notizen.md: Richtung in drei Sätzen, geladene Skills, verwendete Bausteine, Farb-/Kontrastwerte, geprüfte Punkte.

Prüfe mit accessibility und web-quality-audit. Keine Änderungen außerhalb von docs/03-design/, keine Commits. Abschluss: kurze Antwort (höchstens 10 Zeilen): Dateien, geprüfte Punkte, offene Punkte.
