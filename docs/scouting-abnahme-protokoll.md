# Scouting-Prototyp: Abnahmeprotokoll

**Status:** Sitzung mit Trainern ausstehend. Abschnitte 1–3 und 8 sind belegt (Code, Spezifikation, Testlauf vom 18.12.2026). Abschnitte 4–7 sind die noch offene Feldvorlage; es liegen **keine** Äußerungen von Trainern vor. Vorläufige Änderungswünsche in Abschnitt 6 sind aus Spezifikation und Code abgeleitet, nicht vom Verein bestätigt.
**Stand:** 18.12.2026
**Verfasser:** SC27 (Vereinsorganisation)
**Aufgabe:** Kanban t_ffd25344
**Grundlage:** Commit `128c16c` (Prototyp), `docs/scouting-beobachtungen-spezifikation.md`, `docs/scouting-datenschutz-entscheidung.md`, `docs/design/scouting/beobachtungen-ui-spezifikation.md`, `README.md` Abschnitt „Scouting-Prototyp (Beobachtungen)“

## 1. Gegenstand

Prototyp „Beobachtung“ im Scouting-Modul: Spielbeobachtung mit Datum (Pflicht, mit heute vorbelegt), Gegner (optional, 120 Zeichen), Freitext (optional, 1.000 Zeichen), gebunden an eine Mannschaft.

- **Zugriff:** Coach der Mannschaft und Vereinsadministration (`owner`, `admin`); kein Zugriff für Spieler, Trainer ohne `coach`-Zeile, fremde Vereine.
- **Aufbewahrung:** harte Löschung 12 Monate nach Erstellung; Filter bei jeder Abfrage, Löschfunktion und wöchentlicher Aufräumjob.
- **Nicht enthalten:** Spielerbezug, Kategorien, Bewertungen, Fotos, Terminbezug, Export, Papierkorb.
- **Einordnung:** Nur Mannschaftsverhalten, keine personenbezogenen Daten einzelner Spieler (Datenschutzvorlage 1.1, 1.4).

## 2. Voraussetzungen für die Sitzung (Stand 18.12.2026)

| # | Voraussetzung | Stand | Beleg |
| --- | --- | --- | --- |
| 1 | Migration `20261219090000_scouting_observations.sql` in der Zielumgebung eingespielt | **offen**; ohne sie antworten die Scouting-Endpunkte mit 503 | `README.md`, Schritt 1; Migration im Repo vorhanden |
| 2 | Erreichbare Umgebung, Testkonto mit `coach`-Zeile oder `owner`/`admin` | **offen** (Host-Aktion) | `README.md`, Schritte 2–4 |
| 3 | Aufräumjob (sonntags 02:30) und Secret-Datei `/opt/data/secrets/taktelio-scouting-purge.env` | **offen**; abgelaufene Zeilen werden sonst nur ausgeblendet, nicht physisch gelöscht | `docs/runbook-backup-restore.md` Abschnitt 9 |
| 4 | Verein bestätigt die fünf Datenschutzantworten | **offen** | `docs/scouting-datenschutz-entscheidung.md`, Abschnitt 3 |
| 5 | Termin mit 1–2 Trainern/Verantwortlichen (30 Minuten) | **offen** | Kanban t_ffd25344 |

Ohne Punkt 1 und 2 lässt sich der Prototyp nicht am Handy bedienen; die Sitzung ist dann nicht sinnvoll durchführbar.

## 3. Ist-Stand aus Code und automatischen Prüfungen (ohne Vereinssitzung)

**Belegt (Stand 18.12.2026, Commit `128c16c`):**

- Datenbank: Tabelle `public.scouting_observations`, RLS, Spaltenrechte, Trigger für `delete_after` (12 Monate), Such- und Löschfunktion; in `scripts/database-schema.mjs` eingetragen.
- API: `/api/scouting/observations` mit Liste, Detail, Anlegen, Bearbeiten, Löschen; Rechte je `coach`-Zeile/Admin; Fehlerlogging ohne Feldinhalte.
- Oberfläche `src/components/Scouting.jsx`: Formular, Liste mit Tagesgruppierung, Suche ab 2 Zeichen, Gegner-Filter, Detail, Bearbeiten, Löschen mit Bestätigung, 403-Meldung statt leerer Liste.
- Neue Tests (23) grün: `tests/scouting.sql`, `tests/scouting.test.mjs` (12), `tests/scouting-ui.test.mjs` (7), `tests/purge-scouting.test.mjs` (3). `npm run lint`, `npm run typecheck`, `npm run build` grün. Dev-Server-Smoketest: ohne Sitzung 401.
- Nicht geprüft: End-to-End gegen laufendes Postgres/PostgREST, keine Migration angewendet, kein `service_role`-Key verfügbar.

**Bekannte Abweichungen vom UI-Konzept und offene Entscheidungen (beim Test prüfen):**

| # | Punkt | Ist-Stand | Auswirkung |
| --- | --- | --- | --- |
| A1 | Zähler und Gegnerliste | Zähler über geladene Einträge („N Beobachtungen“/„N Treffer“); Gegnerliste aus geladenen Beobachtungen; Nachladen über `nextOffset` | Keine Gesamtzahl „x von y“; Gegnerfilter unvollständig, solange nicht alle Einträge geladen sind |
| A2 | Ebenen als Dialoge | Radix-Dialoge, kein `history.pushState` | Zurück-Geste des Handys schließt evtl. die Ebene nicht; Eingabenverlust prüfen |
| A3 | Grenzen | Gegner 120, Freitext 1.000 Zeichen (Datenmodell-Spezifikation) | UI-Konzept nannte 80/2.000; Zähler und Warnung ab 900 Zeichen |
| A4 | Datum | 2020-01-01 bis heute; Zukunft wird abgelehnt | Eine Beobachtung vor einem Spiel lässt sich nicht im Voraus anlegen |
| A5 | Gegner | optional; Hinweis am Feld | Datenschutzvorlage 1.4 nennt einen Pflichtfeld-Hinweis für „Datum“ und „Gegner“ |
| A6 | Datenschutztext am Feld | Führt nur Mannschaftsverhalten, keine Namen, keine Einzelbewertungen, keine besonderen Kategorien; **nennt keine Speicherdauer** | Trainer sehen am Feld nicht, dass Einträge nach 12 Monaten gelöscht werden |
| A7 | Datenschutzinformation im Profil | nicht Teil des Prototyps | Vorlage 1.5a verlangt kurze Information für Trainer (Zweck, 12 Monate, Löschweg, Ansprechpartner) |
| A8 | Spieler mit `coach`-Zeile | API/DB erlauben Zugriff, Menüpunkt ist in `AppShell.jsx` aber `coachOnly` | Betroffener sieht das Modul nicht, obwohl er dürfte |
| A9 | Mannschaftsauswahl | erscheint nur bei mehr als einer schreibbaren Mannschaft | Für Admin/Mehrfach-Coach Pflichtfeld; sonst automatisch gesetzt |

## 4. Sitzung (Vorlage, auszufüllen)

| Feld | Eintrag |
| --- | --- |
| Datum / Uhrzeit | |
| Ort / Form | |
| Dauer | |
| Leitung / Moderation | |
| Teilnehmende (Anzahl, Rolle, Mannschaft) | |
| Gerät | Handy, Modell/Browser: |
| Umgebung | |
| Migration angewendet (ja/nein) | |

**Ablauf (ca. 30 Minuten, am Handy):**

| Schritt | Aktion | Soll | Zeit / Beobachtung | ok? |
| --- | --- | --- | --- | --- |
| 1 | Als Trainer anmelden, „Scouting“ öffnen | Menüpunkt sichtbar, Liste lädt | | |
| 2 | Beobachtung erfassen: Datum heute, Gegner „TV Refrath“, Freitext (siehe unten) | Speichern in unter 60 Sekunden, keine Pflichtfelder außer Datum | | |
| 3 | In der Liste wiederfinden; nach Gegner filtern; „Ordnung“ suchen (ab 2 Zeichen) | Eintrag oben, Filter und Suche wirken zusammen | | |
| 4 | Eintrag öffnen, bearbeiten, speichern | Vorbefüllung korrekt, Änderung bleibt nach Neuladen erhalten | | |
| 5 | Löschen mit Bestätigung | Eintrag verschwindet, Meldung erscheint | | |
| 6 | Zweiten Eintrag nur mit Datum anlegen; Datenschutzhinweis über dem Freitext lesen | Anlegen klappt; Hinweis wird verstanden | | |
| 7 | Zurück-Geste am Handy in Formular und Detail | Ebene schließt, Eingaben gehen nicht verloren | | |

**Fiktiver Freitext für Schritt 2 (mannschaftsbezogen, keine Namen):**

> Nach dem frühen Gegentor brauchte die Mannschaft rund zehn Minuten, um wieder Ordnung im Aufbau zu finden. Das Pressing gegen den Ball war in der ersten Halbzeit geschlossen, in der zweiten Halbzeit fehlte die Abstimmung im Mittelfeld. Standards defensiv mit Zuordnungsproblemen.

## 5. Leitfragen und Antworten (Vorlage)

| # | Frage | Antwort (stichpunktartig) | Bezug |
| --- | --- | --- | --- |
| 1 | Reicht Datum/Gegner/Freitext für den Alltag? Was fehlt konkret? | | |
| 2 | Fehlende Felder: Spieler, Kategorie (z. B. Aufbau, Pressing, Standards), Minute/Halbzeit, Ergebnis, Ort, Mannschaft, Foto, Sonstiges? | | |
| 3 | Ist die Bedienung am Handy schnell genug? Zeit von Öffnen bis „gespeichert“; wo stockt es? | | |
| 4 | Sind die Datenschutzvorgaben in der Praxis verständlich? Ist der Hinweis lesbar, führt er zum Umformulieren? Unklare Begriffe? | | |
| 5 | Reicht die Suche, um einen Eintrag nach vier Wochen wiederzufinden? | | |
| 6 | Was ist überflüssig oder zu umständlich? | | |
| 7 | Wird der Prototyp nach der Sitzung weitergeführt? In welchem Umfang? | | |

## 6. Änderungswünsche, priorisiert

**Vorläufig** (abgeleitet aus Spezifikation und Code, nicht mit dem Verein abgestimmt). Nach der Sitzung ergänzen, streichen und bestätigen; nur dann gilt die Liste als Abnahmeergebnis.

### Muss (vor produktivem Einsatz oder vor der Sitzung)

| # | Änderung | Quelle | Aufwand | Status |
| --- | --- | --- | --- | --- |
| M1 | Migration einspielen, Umgebung erreichbar machen, Testkonto mit `coach`-Zeile anlegen | `README.md`; Voraussetzung 1–2 | Host-Aktion, Benni-Freigabe | offen |
| M2 | Datenschutzvorlage Abschnitt 3 mit dem Verein bestätigen; bei Abweichung Frist, Rechte, Limit und Hinweis anpassen | Datenschutzvorlage Abschnitt 3; Spezifikation §10.1 | Gespräch, ggf. kleine Änderungen | offen |
| M3 | Aufräumjob und Secret-Datei einrichten | Runbook Abschnitt 9; Voraussetzung 3 | Host-Aktion | offen |
| M4 | Entscheiden, ob Gegner Pflichtfeld wird (Datenschutzvorlage 1.4 nennt Pflichtfeld-Hinweis) | Spezifikation §10.2 | klein: eine Zeile in `shared/scouting.mjs` plus Feldmeldung; DB-Spalte kann `not null` bleiben | offen |
| M5 | Zurück-Geste am Handy prüfen; falls Eingaben verloren gehen, `history.pushState` nachrüsten | UI-Konzept §45, Ist-Stand A2 | mittel, nur falls im Test bestätigt | offen |
| M6 | Kurze Datenschutzinformation für Trainer im Profil (Zweck, 12 Monate, Löschweg, Ansprechpartner) | Datenschutzvorlage 1.5a; Spezifikation §10.6 | klein | offen, vor Rollout an alle Trainer |
| M7 | Spielerbezug, Einzelbewertungen, Gesundheitsangaben nur als eigenes Paket mit Einwilligung und Information nach Art. 13/14 DSGVO (bei Minderjährigen Erziehungsberechtigte); nicht in dieser Stufe | Datenschutzvorlage 1.4/1.5; Roadmap E1 | eigenes Paket | beschlossen in der Vorlage, Vereinsbestätigung offen |

### Nice-to-have (nach der Sitzung zu bewerten)

| # | Änderung | Quelle | Aufwand |
| --- | --- | --- | --- |
| N1 | Zähler „x von y“, vollständige Gegnerliste aus der Datenbank, Suche über alle Einträge | UI-Konzept §6, Ist-Stand A1 | mittel |
| N2 | Speicherdauer von 12 Monaten im Datenschutzhinweis am Feld und im Detail anzeigen | Datenschutzvorlage 1.3, Ist-Stand A6 | klein |
| N3 | Spieler mit ausdrücklicher `coach`-Zeile sehen den Menüpunkt | Ist-Stand A8 | klein |
| N4 | Kategorien/Tags für Beobachtungen (z. B. Aufbau, Pressing, Standards, Umschaltung) | nur, wenn Trainer das in der Sitzung als Muss nennen | mittel, Datenmodell und Filter |
| N5 | Verknüpfung mit einem Termin/Spiel aus `events` | Spezifikation §9 | mittel |
| N6 | Export der Beobachtungen als Datei | wiederkehrender Wunsch aus Datenschutz-/Betriebssicht, nicht gefordert | mittel |
| N7 | Feld für Minute/Halbzeit oder Ergebnis | nur, wenn in der Sitzung genannt | klein bis mittel |

## 7. Ergebnis der Abnahme (Vorlage, nach der Sitzung ausfüllen)

- **Ergebnis:** `[ ] abgenommen ohne Auflagen` `[ ] abgenommen mit Auflagen` `[ ] Änderungsbedarf, keine Abnahme`
- **Weiterführung des Prototyps:** `[ ] ja` `[ ] ja, nach Umsetzung der Muss-Punkte` `[ ] nein`
- **Auflagen / Begründung:**
- **Ort, Datum:**
- **Unterschrift Leitung:**
- **Trainer 1:**
- **Trainer 2:**

## 8. Empfehlung für die nächste Ausbaustufe (vorläufig)

1. **Weiterführen, aber erst betriebsfähig machen.** Ohne Migration, erreichbare Umgebung und Aufräumjob ist der Prototyp nicht benutzbar und die 12-Monats-Frist nicht vollständig durchgesetzt. Das sind Host-Aufgaben mit Benni-Freigabe, kein Entwicklungsaufwand.
2. **Sitzung nach Voraussetzung 1–2 ansetzen** (30 Minuten, ein Handy, eine echte Mannschaft, fiktiver oder echter Gegner). Ergebnis in Abschnitt 7 eintragen; erst danach gilt der Prototyp als abgenommen.
3. **Feldumfang bis dahin nicht erweitern.** Datum, Gegner und Freitext decken Mannschaftsverhalten ab. Ob Kategorien, Minute oder Spielerbezug nötig sind, entscheiden die Trainer in der Sitzung. Spielerbezug bleibt ein eigenes Paket mit Einwilligung und Information nach Art. 13/14 DSGVO.
4. **Nach der Sitzung zwei bis drei Wochen Praxis testen** (zwei Trainer, je zwei bis drei Beobachtungen). Danach einmal prüfen, ob die Muss-Punkte erledigt sind und ob ein Nice-to-have-Punkt wirklich benutzt würde.
5. **Empfohlene nächste Stufe danach:** Kategorien als Ausbaustufe 1, wenn die Trainer sie als Muss bestätigen; Zähler/Gegnerliste aus der Datenbank (N1) und Speicherdauer-Hinweis (N2) als kleine Mitnahme. Spielerbezug und Terminbezug zurückstellen, bis ein belegter Bedarf und die Datenschutzfragen geklärt sind.

## 9. Ablage

- Ablauf- und Fragebogen für die Sitzung: `docs/scouting-abnahme-bogen.md`
- Datenschutzentscheidung: `docs/scouting-datenschutz-entscheidung.md`
- Datenmodell und Rechte: `docs/scouting-beobachtungen-spezifikation.md`
- Oberflächenkonzept: `docs/design/scouting/beobachtungen-ui-spezifikation.md`
