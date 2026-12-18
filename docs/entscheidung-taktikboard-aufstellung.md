# Taktikboard und Aufstellung: Anforderungen klären

**Status:** Entwurf. Freigabe durch den Verein ausstehend (Abschnitt 5).
**Stand:** 18.12.2026
**Verfasser:** SC27 (Vereinsorganisation)
**Grundlage:** Taktelio, `main` @ `eca41c6` (18.12.2026); `docs/roadmap.md`; `docs/produktfragen.md`; `supabase/migrations/20261206160000_plan_team_sharing.sql`; `src/components/DiagramEditor.jsx`; `shared/diagram-edit.mjs`; `src/App.jsx`; `package.json`
**Zweck:** Entscheidungsgrundlage für Datenmodell (`t_a37a4408`) und Design (`t_769d88bc`)

Die Vorschläge in Abschnitt 2 stammen von SC27 und sind aus dem belegten Ist-Stand der App abgeleitet. Sie sind erst gültig, wenn der Verein sie bestätigt. Die Fragen an den Verein stehen in Abschnitt 4, die Rückfrage-Vorlage liegt in `rueckfrage-trainer.md`.

## 0. Überblick

| Nr. | Frage | Vorschlag (zu bestätigen) | Status |
|---|---|---|---|
| 1 | Bedienung am Handy | Tippen und Ziehen per Touch, Pfeile für Pass und Laufweg, kein Freihandzeichnen | offen |
| 2 | Formationen | Feste Startvorlagen (4-4-2, 4-3-3, 3-5-2, 4-2-3-1), danach frei verschiebbar | offen |
| 3 | Weitergabe an Spieler | Bild (PNG) über Handy-Freigabe und PDF über Druckfunktion; kein öffentlicher Link, keine Spieleransicht | offen |
| 4 | Umfang der Aufstellung | Startelf mit 11 Positionen, Name frei oder aus dem Kader, Nummer optional, Bank als Liste | offen |

## 1. Belegter Ausgangsstand

| Befund | Beleg |
|---|---|
| Beide Werkzeuge sind nur Platzhalter in `App.jsx` (Funktion `ComingSoon`). Beschreibungstexte: Taktikboard „Spielzüge auf dem Feld zeichnen, Laufwege und Pässe darstellen“, Aufstellung „Formation wählen und Spieler auf ihre Positionen setzen“. Keine Tabelle, keine API, keine Komponente. | `src/App.jsx` Z. 37–60 |
| Ein Zeichenwerkzeug für Übungsbilder existiert bereits: `DiagramEditor.jsx`, 161 Zeilen. Tools: Auswahl, Spieler A, Spieler B, Hütchen, Tor, Ball, Pass, Laufweg. Tippen legt Objekte ab, Ziehen per Touch oder Maus verschiebt sie. | `src/components/DiagramEditor.jsx` Z. 11–20, Kommentar Z. 33–34 |
| Datenvertrag der Zeichnung: `objects {x,y,label,kind,team}`, `arrows {x1,y1,x2,y2,kind}`. Koordinaten 0–100, ganzzahlig. Grenzen: 60 Objekte, 20 Pfeile, Label max. 20 Zeichen. | `shared/diagram-edit.mjs` Z. 2–6 |
| Sichtbarkeitsregel für gespeicherte Trainingseinheiten (Entscheidung vom 6.12.2026): Einheit mit Mannschaftsbezug ist für alle Trainer derselben Mannschaft lesbar, nicht vereinsweit. Ohne Mannschaft privat. Lesen: Ersteller, Trainer der Mannschaft, Vereinsadmins. Schreiben: nur Ersteller. | `supabase/migrations/20261206160000_plan_team_sharing.sql` Z. 1–30 |
| Der Mannschaftskader liefert Name, E-Mail, Teamrolle und Telefonsichtbarkeit. Keine Trikotnummer, keine Spielposition. | `supabase/migrations/20261205190000_profile_visibility.sql` (Funktion `workspace_roster`) |
| PDF entsteht heute über Browserdruck. Druck-CSS ist vorhanden (`print-hidden`, `print-avoid-break`). | `src/components/AppShell.jsx` Z. 64, 126; `src/components/Plan.jsx` Z. 95, 103 |
| Kein Bild-Export, kein `navigator.share`, keine Canvas-Bibliothek im Projekt. Canvas wird nur für die Avatar-Verkleinerung genutzt. | `package.json`; `src/lib/avatar.js` Z. 47–53 |
| Pilotgrenze: kein Elternkonto, nur Trainer und volljährige Spieler. Jugendmannschaften mit Einwilligungsbedarf sind nicht Testgegenstand. | `docs/produktfragen.md`, Abschnitt E1 (5.12.2026) |
| Roadmap verlangt vor dem Bau eine eigene Produktentscheidung zu Bedienung, Datenmodell und Weitergabe. | `docs/roadmap.md`, Abschnitt „Nach dem Pilot“, Punkt Taktik |

## 2. Die vier Fragen

### 2.1 Bedienung am Handy

**Frage:** Wird Zeichnen per Touch gebraucht (Pfeile, Laufwege, Zonen) oder reicht ein vorgegebenes Raster mit Spieler-Positionen?

**Vorschlag:** Kein Freihandzeichnen. Spieler und Objekte werden per Tippen abgelegt und per Ziehen verschoben. Pass und Laufweg sind Pfeile, die von Startpunkt zu Endpunkt gezogen werden. Das entspricht dem vorhandenen Diagramm-Modell.

- **Muss (v1):** Tippen legt Spieler oder Objekt ab. Ziehen per Touch verschiebt es. Pfeil für Pass (gestrichelt) und Laufweg (durchgezogen). Rückgängig. Objekt löschen. Speichern und Wiederöffnen.
- **Kann:** Zonen als Rechteck oder Kreis. Mehrere Bretter je Spielzug. Vorlagen. Freihandstift.
- **Ausgeklammert (v1):** Freihandzeichnen, Animation, Video-Überlagerung, Zoom und Verschieben der Feldansicht.
- **Begründung:** `DiagramEditor.jsx` kann Tippen, Ziehen und Pfeile bereits mit Touch (Beleg 1). Ein Pfeil mit zwei Endpunkten ist gegen Fehlbedienung robuster als Freihand. Freihand erzeugt viele Stützpunkte, lässt sich schlechter wiedergeben und vergrößert den Datenbestand.
- **Offen:** Werden Zonen gebraucht (z. B. „letzte Linie“, „Halbraum“)? Wenn ja, als Rechteck oder Kreis, nicht als Freihand.

### 2.2 Formationen

**Frage:** Welche Formationen müssen abbildbar sein? Feste Presets oder frei konfigurierbar?

**Vorschlag:** Vier feste Startvorlagen: 4-4-2, 4-3-3, 3-5-2, 4-2-3-1. Danach alle Spieler frei verschiebbar. Keine eigene Formationsverwaltung in v1.

- **Muss (v1):** Vier Vorlagen als Startbelegung. Alle Spieler frei verschiebbar. Je Brett eine Formation auswählbar.
- **Kann:** Weitere Vorlagen (z. B. 5-3-2, 4-1-4-1, 4-4-1-1). Formation umbenennen.
- **Ausgeklammert (v1):** Eigene Formationen speichern oder eine Bibliothek. Gegnerische Formation. Pflicht-Positionsnamen (RV, IV, ZM). Formationswechsel mit Spielerzuordnung.
- **Begründung:** Das Datenmodell sind freie Koordinaten (0–100, ganzzahlig). „Frei konfigurierbar“ ist damit technisch ohnehin gegeben; die Presets sind nur Startbelegungen. Eine eigene Formationsverwaltung bringt eigenen Aufwand und eine zweite Datenhaltung.
- **Offen:** Welche Formationen sind in den Jugendmannschaften des Vereins üblich? Werden Positionsbezeichnungen angezeigt oder nur die Punkte?

### 2.3 Weitergabe an Spieler

**Frage:** Sollen Aufstellungen und Taktik ans Team geteilt werden (Link, Bild, PDF, Chat)? Wer darf was sehen?

**Vorschlag:** In v1 wird als Bild (PNG) über die Handy-Freigabe geteilt (WhatsApp, Teams, Signal) und als PDF über die vorhandene Druckfunktion. Kein öffentlicher Link, keine Spieleransicht in der App.

- **Muss (v1):** Teilen-Button erzeugt ein Bild. Aufruf der nativen Freigabe, Fallback: Bild speichern oder herunterladen. PDF über Browserdruck.
- **Kann:** PDF direkt als Download. Dateiname mit Datum und Gegner.
- **Ausgeklammert (v1):** Öffentlicher Link oder URL, Freigabelink mit Ablauf, Spielerzugang in der App, Chat-Integration, Kommentare, Lesebestätigung, Freigabehistorie.
- **Sichtbarkeit:** Bretter und Aufstellungen folgen der Regel vom 6.12.2026. Der Ersteller schreibt. Die Trainer derselben Mannschaft lesen. Vereinsadmins lesen. Ohne Mannschaftsbezug bleibt es privat. Spieler erhalten nur das weitergegebene Bild oder PDF und brauchen kein Konto.
- **Datenschutz:** Auf geteilten Bildern keine Namen von Minderjährigen. Dann nur Trikotnummer oder Kürzel. Namen nur bei volljährigen Spielern aus dem Kader.
- **Begründung:** Bild-Export und Teilen fehlen im Projekt noch (`package.json`, kein `navigator.share`); der Weg über SVG, Canvas und `navigator.share` braucht keine neue Bibliothek. Druck-CSS ist vorhanden. Ein öffentlicher Link braucht eigene Rechte-, Lösch- und Aufbewahrungsregeln und widerspricht der Pilotgrenze (kein Kontozwang für Spieler).
- **Offen:** Reicht ein Bild in WhatsApp in der Praxis? Soll das Bild Vereins- oder Mannschaftslogo tragen? Wer darf teilen (nur Trainer, auch Spieler)?

### 2.4 Umfang der Aufstellung

**Frage:** Nur Startelf und Positionen oder auch Bank, Nummern, Namen aus dem Kader?

**Vorschlag:** Startelf mit 11 Positionen. Name als freie Bezeichnung oder aus dem Mannschaftskader. Trikotnummer optional. Bank als einfache Liste.

- **Muss (v1):** Feld mit 11 Plätzen. Spielerbezeichnung eintragen (Kürzel oder Name, max. 20 Zeichen) oder aus dem Mannschaftskader wählen. Position per Ziehen. Speichern und Wiederöffnen.
- **Kann:** Bank mit 5–7 Namen. Trikotnummer 1–99. Kapitänsmarkierung. Gegnerzeile (Name, Datum).
- **Ausgeklammert (v1):** Wechselplan mit Minuten, Kaderpflege (Nummern und Positionen im Profil), Statistik und Einsatzzeiten, Verletzungen und Sperren, Nominierungsstatus.
- **Begründung:** Der Kader liefert nur Name, E-Mail und Teamrolle, keine Nummer und keine Position (`workspace_roster`). Die Auswahl aus dem Kader spart Tippen. Die freie Bezeichnung ist nötig, weil Jugendspieler ohne Konto nicht im Kader stehen. Die Nummer gehört zur Aufstellung, nicht zum Profil.
- **Offen:** Sind Trikotnummern in den Jugendmannschaften stabil? Soll die Bank mit auf das geteilte Bild?

## 3. Muss, Kann, ausgeklammert (Gesamtliste)

**Muss (v1)**
1. Taktikbrett: Spieler und Objekte per Tippen ablegen, per Ziehen verschieben (Touch).
2. Pfeile für Pass und Laufweg als Zwei-Punkt-Werkzeug.
3. Rückgängig, Objekt löschen, Speichern, Wiederöffnen.
4. Vier Formationsvorlagen, Spieler frei verschiebbar.
5. Aufstellung: 11 Plätze, Bezeichnung frei oder aus dem Kader, Position per Ziehen.
6. Teilen als Bild über die Handy-Freigabe, PDF über Browserdruck.
7. Sichtbarkeit wie Trainingseinheiten: Ersteller schreibt, Trainer derselben Mannschaft und Vereinsadmins lesen, ohne Mannschaft privat.

**Kann (nach Freigabe, nicht blockierend)**
1. Zonen als Rechteck oder Kreis.
2. Weitere Formationsvorlagen, Formation umbenennen.
3. PDF-Direktdownload, Dateiname mit Datum und Gegner.
4. Bank als Liste, Trikotnummer 1–99, Kapitänsmarkierung, Gegnerzeile.
5. Mehrere Bretter je Spielzug.

**Ausgeklammert (v1)**
1. Freihandzeichnen, Animation, Video-Überlagerung, Zoom und Pan.
2. Eigene Formationen speichern, Formationsbibliothek, gegnerische Formation, Pflicht-Positionsnamen.
3. Öffentlicher Link, Freigabelink, Spielerzugang in der App, Chat-Integration, Kommentare, Lesebestätigung.
4. Wechselplan mit Minuten, Kaderpflege im Profil, Statistik, Verletzungen und Sperren, Nominierung.

## 4. Offene Fragen an den Verein

| Nr. | Frage | an | Warum wichtig |
|---|---|---|---|
| F1 | Werden Zonen gebraucht? Wenn ja: Rechteck, Kreis oder Freihand? | Trainer | Entscheidet, ob ein Zonen-Werkzeug Muss oder Kann wird |
| F2 | Welche Formationen sind in den Jugendmannschaften üblich? | Trainer | Bestimmt die vier Startvorlagen |
| F3 | Sollen Positionsbezeichnungen (RV, IV, ZM) sichtbar sein? | Trainer | Bestimmt Beschriftung und Datenfeld |
| F4 | Reicht ein Bild in WhatsApp, oder wird ein PDF gebraucht? | Trainer | Bestimmt, ob PDF Muss oder Kann ist |
| F5 | Wer darf teilen: nur Trainer oder auch Spieler? | Vorstand / Trainer | Bestimmt die Rechteprüfung |
| F6 | Sollen Namen von Minderjährigen auf geteilten Bildern stehen? | Vorstand / Datenschutz | Bestimmt die Datenschutzregel für Export |
| F7 | Sind Trikotnummern stabil, und soll die Bank aufs Bild? | Trainer | Bestimmt Umfang der Aufstellung |

Ohne Antwort auf F1 bis F4 bleiben die betroffenen Punkte Kann und nicht Muss.

## 5. Freigabe

Dieses Dokument ist als Grundlage für Datenmodell und Design freigegeben:

- Datum: ____________________
- Name: ____________________
- Entscheidung: [ ] unverändert freigegeben  [ ] mit Änderungen freigegeben
- Änderungen: ____________________________________________

Bis zur Freigabe gilt der Status Entwurf. Datenmodell und Design dürfen die Muss-Punkte vorbereiten, aber nicht auf Kann-Punkte bauen. Weicht der Verein von einem Vorschlag ab, wird der betroffene Abschnitt geändert und die Freigabe erneut eingeholt.

## 6. Was Datenmodell und Design aus dem Entwurf übernehmen dürfen

- Taktikbrett: eigenes Objekt mit `id`, `name`, `team_id`, `formation`, `diagram` (Objekte und Pfeile im Format von `shared/diagram-edit.mjs`), `created_by`, `updated_at`.
- Aufstellung: eigenes Objekt mit `id`, `name`, `team_id`, `formation`, `slots` (11 Startelf, optional Bank), `created_by`, `updated_at`.
- Sichtbarkeit und Rechte wie bei `training_plans` (Mannschaftsbezug, `is_team_coach`, `is_workspace_admin`).
- Keine Verknüpfung zu Spielerkonten nötig. Keine personenbezogenen Daten im Brett außer der freien Bezeichnung (max. 20 Zeichen).
- Export über Bild und PDF. Kein Share-Link, keine öffentliche URL.

Verbindlich erst nach Abschnitt 5.
