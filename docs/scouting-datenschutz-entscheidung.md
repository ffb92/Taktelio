# Scouting: Zweck, Zugriff und Aufbewahrung personenbezogener Daten

**Status:** Entscheidungsvorlage. Die Antworten in Abschnitt 1 sind konkrete Vorgaben für Bau und Prüfung; der Verein bestätigt sie in der kurzen Abstimmung (Abschnitt 3). Bis zur Bestätigung gilt die hier getroffene Wahl.
**Stand:** 18.12.2026
**Verfasser:** SC27 (Vereinsorganisation)
**Grundlage:** `docs/roadmap.md` (Scouting), `docs/p3-rollenabgleich.md` (Rollenmodell), `supabase/migrations/20261122170000_team_coach_scope.sql` (`is_team_coach`, `is_workspace_admin`), `worker/events.mjs` (Rechtemuster Termine), `src/components/AppShell.jsx` (Scouting nur für Trainer), `docs/produktfragen.md` E1 (kein Elternkonto im Pilot)
**Zweck:** Vorgabe für die Spezifikation des Beobachtungs-Prototyps (Datum, Gegner, Freitext)

## 0. Belegter Ausgangsstand

| Befund | Beleg |
| --- | --- |
| Scouting ist nur ein Platzhalter (`ComingSoon`), keine Tabelle, keine API, keine Komponente. Der Menüpunkt ist `coachOnly`, Spieler sehen ihn nicht. | `src/App.jsx` Z. 59–72, `AppShell.jsx` Z. 11 |
| Rollen im Bestand: Vereinsrolle `owner`, `admin`, `trainer`, `player`; Mannschaftsrolle `coach`, `player`. Einen Kassenwart gibt es im Rollenmodell nicht. | `docs/p3-rollenabgleich.md`, Abschnitt „Rollenmodell im Bestand“ |
| Beschlossene Regel vom 22.11.2026: Mannschaftsgrenze gilt auch für personenbezogene Daten (Trainer und Teilnehmernamen nur eigene Mannschaft). | `docs/p3-rollenabgleich.md`, Abschnitt „Beschlossene Soll-Rechte“ |
| Termine: Anlegen und Ändern durch Coach der Mannschaft und Vereinsadministratoren, Löschen nur Ersteller oder Vereinsadministratoren. | `worker/events.mjs` Z. 84, 127–129, 275 |
| Pilotgrenze: Trainer und volljährige Spieler, kein Elternkonto, keine Jugendmannschaften mit Einwilligungsbedarf. | `docs/produktfragen.md` E1 |
| Roadmap: erster Prototyp ist eine Spielbeobachtung mit Datum, Gegner und Freitext **zum Mannschaftsverhalten**. | `docs/roadmap.md`, Scouting |

## 1. Die fünf Entscheidungen

### 1.1 Zweck

**Entscheidung:** Nur internes Scouting als Spielbeobachtung **zum Mannschaftsverhalten**. Verwendung ausschließlich durch die Trainer der beobachteten Mannschaft und die Vereinsadministration für Trainings- und Spielvorbereitung.

**Nicht Zweck:** keine Rückmeldung an einzelne Spieler, keine Nachwuchsplanung, keine Beurteilung oder Auswahl einzelner Spieler, keine Weitergabe an Dritte, keine Veröffentlichung.

**Rechtsgrundlage:** berechtigtes Interesse des Vereins an der Spiel- und Trainingsanalyse (Art. 6 Abs. 1 lit. f DSGVO). Zweckbindung: eine andere Verwendung braucht eine neue Entscheidung und, bei Spielerbezug, eine Information der Betroffenen.

### 1.2 Zugriff

| Recht | Trainer/Coach der Mannschaft | Vereinsadministration (`owner`, `admin`) | Trainer anderer Mannschaften | Spieler | Kassenwart |
| --- | --- | --- | --- | --- | --- |
| Beobachtung anlegen | ja | ja | nein | nein | kein Zugriff |
| Lesen | ja, eigene Mannschaft | ja, vereinsweit | nein | nein | kein Zugriff |
| Ändern | ja, eigene Mannschaft | ja, vereinsweit | nein | nein | kein Zugriff |
| Löschen | ja, eigene Mannschaft | ja, vereinsweit | nein | nein | kein Zugriff |

**Entscheidung:** Die Rechte folgen der Mannschaftsgrenze vom 22.11.2026, nicht der Vereinsrolle allein. Die Vereinsadministration darf vereinsweit lesen, ändern und löschen. Spieler haben keinen Zugriff (Menü ist bereits `coachOnly`, die Datenbankregeln setzen das zusätzlich durch). Der Kassenwart bekommt keine Sonderrolle: das Rollenmodell kennt ihn nicht, und der Zweck trägt keinen Zugriff auf Beobachtungen. Löschrecht liegt enger als das Änderungsrecht: nur Coach der Mannschaft oder Vereinsadministration, nicht jeder Vereinstrainer.

### 1.3 Aufbewahrung und Löschung

**Entscheidung:** Jede Beobachtung wird **12 Monate nach Erstellung** gelöscht (harte Löschung, keine Archivkopie, kein Papierkorb). Die Frist wird aus `erstellt_am` abgeleitet, ein Änderungsdatum verlängert sie nicht.

- **Wer löscht:** automatisch per Löschjob; zusätzlich darf Coach der Mannschaft und Vereinsadministration jederzeit von Hand löschen.
- **Wie:** `delete` auf die Zeile. Abgelaufene Einträge werden bei jeder Listenabfrage zusätzlich ausgefiltert, damit die Frist auch dann greift, wenn der Job ausfällt.
- **Wann:** Löschjob wöchentlich (nächtlich Sonntag) per Host-Cron auf dem Server, wie das wöchentliche `pg_dump` (`docs/runbook-backup-restore.md`). Ein Vercel-Cron oder `pg_cron` ist nicht eingerichtet.
- **Sicherung:** Beobachtungen laufen in die wöchentliche Datenbanksicherung; Sicherungen rotieren nach dem bestehenden Runbook. Ein Rechtsanspruch auf Löschung aus Altkopien innerhalb der Rotationszeit bleibt der bekannte Restpunkt.
- **Personenbezug:** keine Spielerstammdaten, keine Verknüpfung zu Spielerprofilen.

### 1.4 Freitext

**Entscheidung:** Der Freitext ist ein Sachtext zum Mannschaftsverhalten und zur Spielsituation, **maximal 1.000 Zeichen**. Erfasst werden keine Namen (auch keine Spielernamen), keine Einzelbewertungen von Spielern und keine besonderen Kategorien nach Art. 9 DSGVO (Gesundheit, Ethnie, Religion, politische Einstellung, sexuelle Orientierung). Verhalten wird nur auf Mannschaftsebene beschrieben, nicht als Eigenschaft einer Person.

- **Umsetzung:** fester Hinweistext am Eingabefeld mit dieser Regel, Zeichenzähler mit Grenze 1.000, Pflichtfeld-Hinweis „Datum“ und „Gegner“ getrennt vom Freitext.
- **Keine technische Inhaltsprüfung:** eine automatische Erkennung von Namen oder sensiblen Angaben ist unzuverlässig und wird im Prototyp nicht gebaut. Verantwortlich ist der erfassende Trainer; Verstöße entfernt der Coach oder die Vereinsadministration.
- **Keine Pseudonymisierung nötig:** solange nur Mannschaftsverhalten beschrieben wird, fehlt der Personenbezug. Wird später Spielerbezug gewünscht, ist das ein eigenes Paket mit Pseudonymisierung und Information nach Art. 13/14 DSGVO.

### 1.5 Einwilligung und Information

**Entscheidung:** Für diesen Prototyp ist **keine Einwilligung** und **keine Einzelinformation** der Spieler erforderlich, weil keine personenbezogenen Daten einzelner Spieler verarbeitet werden (Mannschaftsebene, keine Namen, keine Stammdaten).

**Trotzdem festgelegt:** (a) eine kurze Datenschutzinformation für Trainer im Bereich Profil/Verein nennt Zweck, Speicherdauer (12 Monate), Löschweg und Ansprechpartner; (b) sobald Spielernamen, Einzelbewertungen oder Gesundheitsangaben erfasst werden sollen, ist vorher eine Einwilligung der Betroffenen und bei Minderjährigen der Erziehungsberechtigten einzuholen sowie eine Information nach Art. 13/14 DSGVO bereitzustellen; das ist ausdrücklich nicht Teil dieses Prototyps und fällt unter E1 (kein Elternkonto).

## 2. Empfehlung für den Prototyp

**Der Prototyp mit Datum, Gegner und Freitext ist startklar, sobald vier Auflagen umgesetzt sind.** Datum und Gegner sind unbedenklich (Termin und Vereinsname, kein Personenbezug). Auflagen:

1. Freitext auf 1.000 Zeichen begrenzt, Hinweistext mit der Regel nach 1.4 am Feld.
2. Sichtbarkeit und Schreibrechte nach der Matrix in 1.2, technisch in der Datenbank durchgesetzt, nicht nur in der Oberfläche.
3. Frist 12 Monate ab Erstellung: Filter bei jeder Abfrage plus wöchentlicher Löschjob; Löschen von Hand für Coach und Vereinsadministration.
4. Keine Spieler- oder Personenstammdaten im Modell; kein Zugriff für Spieler.

Ohne diese vier Auflagen nicht ausliefern: Freitext ohne Hinweis und Begrenzung lädt zu Personendaten ein, und eine Beobachtung ohne Frist wäre ohne Löschkonzept gespeichert.

## 3. Abstimmung mit dem Verein (5 Minuten, je Punkt ja oder konkrete Alternative)

1. Zweck nur Mannschaftsverhalten, nur intern? (1.1)
2. Trainer nur eigene Mannschaft, Vorstand vereinsweit, Spieler und Kassenwart kein Zugriff? (1.2)
3. Löschung nach 12 Monaten, automatisch plus von Hand durch Coach/Vorstand? (1.3)
4. Freitext max. 1.000 Zeichen, keine Namen, keine besonderen Kategorien, kein Personenbezug? (1.4)
5. Keine Einwilligung, aber kurze Datenschutzinformation für Trainer? (1.5)

Eine abweichende Antwort wird hier eingetragen und in der Spezifikation des Prototyps geführt.
