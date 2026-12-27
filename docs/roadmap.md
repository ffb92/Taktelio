# Taktelio: Arbeitspakete und Ausbaustufen

Gültiger Projektordner: G:\Code\Taktelio. P3–P5 beschreiben Abnahmeziele für die vorhandenen Mannschafts- und Terminfunktionen. Ausgangspunkte sind TeamsPage.jsx, Teams.jsx, Events.jsx, die Servermodule teams.mjs und events.mjs sowie die vorhandenen Terminmigrationen und Tests. Insbesondere den vollständigen Weg von der Mannschaftseinladung bis zur Terminansicht prüfen.

**Ziel.** Ein Trainer bereitet auf dem Handy ein Training vor, passt es an, speichert es und findet es zum geplanten Termin am Platz wieder. Der bekannte Weblink öffnet die App. Vercel und Resend sind eingerichtet und laut Betreiber funktionsfähig. Die Entwicklungsunterlagen liegen im Repository.

| Paket | Voraussetzung | Auftrag | Abnahme |
| --- | --- | --- | --- |
| P1 · Trainingsbestand | Sofort startbar | Vorhandene Abläufe prüfen: Zugang, Planung, Speichern und Öffnen einer Einheit. Je Abweichung einen reproduzierbaren Fehler festhalten und gezielt beheben. Bibliothek, drei Planungsmodi, Speichern, Wiederöffnen, Löschen und Drucken berücksichtigen. | Vom Login über Erzeugung, Änderung und Rückkehr zur Vorversion bis zur wieder geöffneten Einheit ist jeder Schritt mit Ergebnis belegt. |
| P2 · Verlässlichkeit am Handy | Vorhandenen Ablauf aus P1 kennen | Unterbrechung und Fehlerfälle abarbeiten. Eingaben und alten Plan nach Fehler erhalten, dieselbe ausstehende Anfrage nach Unterbrechung fortsetzen. Entwurfsstrategie und Löschverhalten dokumentieren. | Unterbrechung und alle vier Zielbreiten geprüft. Beim Vereins- oder Kontowechsel erscheint kein fremder Entwurf. |
| P3 · Rollenabgleich | [Produkt-Q&A](produktfragen.md) | Bestehende Vereinsrollen, Mannschaftszuordnung und Einladungsannahme mit dem gewünschten Betrieb vergleichen. Besonders prüfen, welche Termine ein Trainer einer anderen Mannschaft desselben Vereins verwalten darf. | Ist- und Sollrechte je Rolle sind festgehalten. Abweichende Produktentscheidungen sind vor Änderungen geklärt. |
| P4 · Kalenderzugriff | P3 geklärt | Vorhandene Termin-API und Datenbankregeln mit zwei Mannschaften prüfen. Einladung einmal annehmen, bestehenden und später erstellten Termin lesen, eine Antwort je Spieler ändern. | Mannschaftsgrenzen, Rückmeldefrist, Absage eines Spiels und Rechte beim Löschen sind belegt. Eine zusätzliche Migration braucht eine nachgewiesene Schemalücke. |
| P5 · Termine im Browser | Regeln aus P3 | Über die bestehende Terminansicht Spiel mit Datum, Zeit und Ort anlegen, verschieben und absagen. Als Spieler per Mannschaftseinladung beitreten und auf zwei Spiele getrennt antworten. | Nach Neuladen stimmen Ortszeit, Terminstatus und Antworten. Der Trainer erkennt ausstehende Antworten. |
| P6 · Optionaler Planbezug | Produktentscheidung erforderlich | Im aktuellen Terminvertrag fehlt eine Referenz auf eine gespeicherte Einheit. Erst bei Freigabe die persönliche Verknüpfung für Trainer ergänzen. | Eigener Plan ist vom Termin aus erreichbar, für Mitspieler bleibt er privat. Der Termin überlebt das Löschen des Plans. |
| P7 · Praxisabnahme | P1–P5, P6 bei Freigabe | Trainer und Spieler durchlaufen die Einladung, Spielansetzung und Rückmeldung. Trainer beurteilen A–C und nutzen eine Einheit am Platz. | QA-Protokoll mit Testergebnissen und Praxisbefunden. |

Die Paketnummern dieser Roadmap geben die Arbeitsreihenfolge an. PROJEKT.md verwendet P0/P1/P2 als Prioritätsstufen. Zum Trainingsumfang von P1 gehören Altersregeln, Nettospielzeit, Belastung/Erholung und Lesbarkeit älterer Pläne. Lernziele mit Erfolgskriterium, Progression, Torwartrolle und Zeitpuffer aus PROJEKT.md als eigene Befunde verfolgen.

## Ausbau (offen)

**Nominierung.** Trainer könnten einzelne Spieler pro Spiel auf „nicht nominiert“ setzen. Wie sich das auf Sichtbarkeit und Rückmeldungen auswirkt, wird bei Beauftragung entschieden.

**Social Media.** Als ersten Versuch einen Spieltagsbeitrag vorschlagen lassen. Ein Trainer wählt Anlass und freigegebene Vereinsangaben, prüft eine Textvorschau und kopiert sie. Feedbackfrage für den Verein: Spart das bei Spielankündigung, Ergebnis oder Trainingsrückblick am meisten Zeit? Erst danach über Bildvorlagen, Freigaberollen und Veröffentlichung entscheiden.

**Scouting.** Umgesetzt als Spieler-Notizblock: je Spieler ein Profil mit Person, Verein, Kontakt, Status, Bewertung und Quelle, beliebig viele datierte Notizen mit Datum, Gegner und Freitext, Teilen per Mannschaft (andere nur lesen), keine automatische Löschung; nur für Trainer und Admins. Aufbau, Rechte und Datenschutz stehen in [docs/superpowers/specs/2026-12-27-scouting-spieler-design.md](superpowers/specs/2026-12-27-scouting-spieler-design.md) und [docs/scouting-datenschutz.md](scouting-datenschutz.md).

**Taktik.** Zwei Werkzeuge sind als Platzhalter in der Navigation, aber noch ohne Funktion. Taktikboard: Spielzüge und Laufwege auf dem Feld zeichnen. Aufstellung: Formation wählen und Spieler auf Positionen setzen. Beides braucht eine eigene Produktentscheidung zu Bedienung (Zeichnen am Handy), Datenmodell und Weitergabe an Spieler.

## Zurückgestellt (notiert am 6. Dezember 2026)

Diese Punkte blockieren die nächsten Funktionen nicht. Vor einem öffentlichen Betrieb sind sie aber Pflicht; die Datenschutzpunkte spätestens dann, wenn Module personenbezogene Daten wie Beobachtungen oder Fotos verarbeiten.

- [ ] **Datenexport.** Eigenes Konto als Datei ausgeben (Profil, Mitgliedschaften, eigene Pläne, eigene Rückmeldungen). Gehört ins Profil, neben die Kontolöschung.
- [ ] **Harte Kontolöschung.** `DELETE /admin/users/{id}` über den Service-Role-Key im Worker. Vorher entscheiden, was mit erstellten Inhalten geschieht; die Fremdschlüssel `workspaces.owner_id`, `exercises.created_by`, `training_plans.created_by` und `club_invitations.created_by` haben kein `on delete cascade`. Die weiche Löschung bleibt bis dahin der Weg.
- [ ] **Support- und Datenschutzinformation.** Auffindbare Seite mit Ansprechperson, Aufbewahrung, Löschweg und Kontakt. D7 verlangt das vor einem öffentlichen Betrieb.
- [ ] **Live-Smoke-Test Bilder.** Einmal mit echtem Konto gegen Produktion hochladen, anzeigen, löschen und Rechte prüfen. Die Storage-Policies sind bisher nur gegen einen lokalen Nachbau getestet.
- [ ] **Linter oder Typecheck.** Die automatische Prüfung umfasst weiterhin nur Tests und Build.

