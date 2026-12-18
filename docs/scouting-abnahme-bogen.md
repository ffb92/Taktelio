# Abnahmebogen: Scouting-Prototyp (30 Minuten, am Handy)

Für die Sitzung mit 1–2 Trainern/Verantwortlichen des SC 27. Ausfüllen und danach in `docs/scouting-abnahme-protokoll.md` Abschnitte 4–7 übertragen.

Termin: ______________  Ort: ______________  Leitung: ______________
Teilnehmende: ______________________________________________
Mannschaft: ______________  Gerät/Browser: ______________

**Vor Beginn prüfen:** Migration `20261219090000_scouting_observations.sql` eingespielt, App erreichbar, Testkonto mit `coach`-Zeile oder `owner`/`admin`. Ohne Migration antworten die Scouting-Endpunkte mit 503.

## Ablauf

| # | Aufgabe | Zeit | ok? | Bemerkung |
| --- | --- | --- | --- | --- |
| 1 | Anmelden, „Scouting“ öffnen | | | |
| 2 | Beobachtung erfassen: Datum heute, Gegner „TV Refrath“, Freitext unten | bis „gespeichert“: ____ s | | |
| 3 | In der Liste wiederfinden, Gegner filtern, „Ordnung“ suchen | bis Treffer: ____ s | | |
| 4 | Öffnen, bearbeiten, speichern, Seite neu laden | | | |
| 5 | Eintrag löschen und bestätigen | | | |
| 6 | Eintrag nur mit Datum anlegen; Datenschutzhinweis lesen | | | |
| 7 | Zurück-Geste des Handys in Formular und Detail | | | |

**Freitext für Schritt 2 (fiktiv, mannschaftsbezogen, keine Namen):**

> Nach dem frühen Gegentor brauchte die Mannschaft rund zehn Minuten, um wieder Ordnung im Aufbau zu finden. Das Pressing gegen den Ball war in der ersten Halbzeit geschlossen, in der zweiten Halbzeit fehlte die Abstimmung im Mittelfeld. Standards defensiv mit Zuordnungsproblemen.

## Leitfragen

1. **Reicht Datum/Gegner/Freitext für den Alltag? Was fehlt?**
   ____________________________________________________________
   ____________________________________________________________

2. **Fehlende Felder** (Spieler, Kategorie, Minute/Halbzeit, Ergebnis, Ort, Mannschaft, Foto):
   ____________________________________________________________
   ____________________________________________________________

3. **Bedienung am Handy schnell genug?** Wo stockt es?
   ____________________________________________________________
   ____________________________________________________________

4. **Datenschutzvorgaben verständlich und einhaltbar?** Hinweis über dem Freitext lesbar? Führt er zum Umformulieren? Unklare Begriffe?
   ____________________________________________________________
   ____________________________________________________________

5. **Suche und Filter:** Eintrag nach vier Wochen wiedergefunden?
   ____________________________________________________________

6. **Was ist überflüssig oder zu umständlich?**
   ____________________________________________________________
   ____________________________________________________________

## Änderungswünsche

Vorschläge aus Spezifikation und Code (nicht vom Verein bestätigt). Bitte je Punkt bestätigen, streichen oder ergänzen.

**Muss (vor produktivem Einsatz):**
- [ ] M1 Migration einspielen, Umgebung und Testkonto bereitstellen (Host-Aktion)
- [ ] M2 Datenschutzvorlage Abschnitt 3 bestätigen (5 Fragen: Zweck, Zugriff, 12 Monate, Freitextregel, Information der Trainer)
- [ ] M3 Aufräumjob und Secret-Datei einrichten (Host-Aktion)
- [ ] M4 Gegner zum Pflichtfeld machen? ja / nein
- [ ] M5 Zurück-Geste am Handy: Eingaben gingen verloren? ja / nein → dann `history.pushState` nachrüsten
- [ ] M6 Kurze Datenschutzinformation für Trainer im Profil ergänzen
- [ ] M7 Spielerbezug/Einzelbewertungen nur als eigenes Paket mit Einwilligung und Information (Art. 13/14 DSGVO) → bestätigt: ja / nein

**Nice-to-have (nach der Sitzung bewerten):**
- [ ] N1 Zähler „x von y“, vollständige Gegnerliste, Suche über alle Einträge
- [ ] N2 Speicherdauer 12 Monate im Hinweis und im Detail anzeigen
- [ ] N3 Spieler mit `coach`-Zeile sehen den Menüpunkt
- [ ] N4 Kategorien/Tags (Aufbau, Pressing, Standards, Umschaltung)
- [ ] N5 Verknüpfung mit einem Termin/Spiel
- [ ] N6 Export der Beobachtungen als Datei
- [ ] N7 Minute/Halbzeit oder Ergebnis

**Weitere Wünsche des Vereins (mit Priorität Muss/Nice-to-have):**
____________________________________________________________
____________________________________________________________
____________________________________________________________

## Ergebnis

- Ergebnis: `[ ] abgenommen ohne Auflagen`  `[ ] abgenommen mit Auflagen`  `[ ] Änderungsbedarf, keine Abnahme`
- Prototyp weiterführen: `[ ] ja`  `[ ] ja, nach den Muss-Punkten`  `[ ] nein`
- Auflagen/Begründung: ______________________________________
- Ort, Datum: ______________________
- Unterschrift Leitung: ______________________  Trainer 1: ______________________  Trainer 2: ______________________
