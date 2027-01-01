# Kasse-Umbau nach SpielerPlus-Vorbild (01.01.2027)

## Ziel

Die Kassenseite (`Cash.jsx`) bekommt den Aufbau der SpielerPlus-Teamkasse: großer Kassenstand im Kopf, drei Unterreiter, Zahlen über der Beitragsliste, Beitrag-Detail mit Bezahldatum und Spieler-Checkboxen, Ein-/Ausgaben mit zwei Farbknöpfen, Tagesgruppen und Filter. Übernommen werden nur Struktur und Bausteine, keine Texte, Farben, Marke oder Daten.

Quelle: live beobachtet am 01.01.2027 mit dem eigenen Konto (SC 27, Team 18) über die Desktop-Vorschau der Hermes-App (Login per Vault, `spielerplus.de/nu/de/teamfund`), ergänzt um die öffentlichen Hilfe-Artikel. REA selbst kam von der Server-IP nicht durch Cloudflare.

## Übernommene Bausteine (Bennis Auswahl)

1. Kopf: Kassenstand groß zentriert, darunter „Stand: TT.MM.JJJJ“.
2. Reiterleiste in der Kasse: Beiträge | Ein-/Ausgaben | Meine Kasse.
3. Beiträge: zwei Kennzahlen über der Liste, „Offene Beiträge“ in Euro und „Bezahlt“ als x/y.
4. Beitrag-Detail als Dialog mit Bezahldatum oben und Spieler-Checkboxen, Speichern.
5. Ein-/Ausgaben: „+ Einnahme“ und „− Ausgabe“ als zwei große Farbknöpfe nebeneinander.
6. Ein-/Ausgaben nach Datum gruppiert mit Tagesüberschrift, Beträge farbig +/−.
7. Umsätze filtern: Suche im Text (Beschreibung) und Art (Alle, Einnahmen, Ausgaben).

## Bewusst nicht übernommen

- Strafen und Strafenkatalog (Taktelio hat bewusst keine Strafen, Spec §8).
- „Mehr laden“ (wir laden die Mannschaft komplett).
- „Schulden begleichen“ (keine Online-Zahlung, Spec §8).
- Einstellungen-Dialog (Währung, Sichtbarkeit, Archive, Zurücksetzen).
- Die Profil-Karte „Meine Beiträge“ bleibt für Spieler ohne Kassenrecht bestehen; der Reiter „Meine Kasse“ ist die Sicht für alle mit Zugriff auf die Kasse.

## Festgelegte Regeln

- **Stand-Datum**: jüngstes Datum aus `paidOn` bezahlter Chargen und `entryDate` aller Ein-/Ausgaben der Mannschaft; ohne Daten das heutige Datum (Europe/Berlin).
- **Offene Beiträge**: Summe `amountCents` aller Chargen mit Status `open`, in Euro.
- **Bezahlt x/y**: erledigte Chargen (`paid` oder `waived`) / alle Chargen des angezeigten Zeitraums (die Übersicht zeigt alle Beiträge; ein Saisonfilter bleibt API-Parameter ohne UI).
- **Beitrag-Detail**: Kopf Beitragstitel, darunter „Bezahldatum“ (Date-Feld, Vorgabe: jüngstes vorhandenes `paidOn` des Beitrags, sonst heute) mit Hinweis „Änderungen werden mit diesem Bezahldatum übernommen.“ Liste aller Spieler des Beitrags: Name, Status, Checkbox. Abgehakt = `paid` mit `paidOn = Bezahldatum`; abwählen = `open`, `paidOn = null`; `waived` erscheint als „Befreit“ und ist nicht abwählbar. Notiz bleibt unverändert. „Speichern“ sendet nacheinander `PATCH /api/cash/charges` je geänderter Charge; bei Fehler Abbruch mit Meldung, danach Übersicht neu laden. Ohne Änderung ist Speichern deaktiviert.
- **Ein-/Ausgaben**: Knöpfe „+ Einnahme“ (grün, bestehende Erfolgsfarbe) und „− Ausgabe“ (rot, bestehende Gefahrfarbe), öffnen das bestehende Formular mit vorgewählter Art. Liste nach `entryDate` absteigend gruppiert; je Gruppe Tagesüberschrift „TT.MM.JJJJ“, Zeile mit Beschreibung, Betrag mit „+“/“−“ und Farbe, Löschen wie bisher.
- **Filter**: clientseitig, kein neuer Endpunkt. Suchfeld prüft Beschreibung und Spielername (bei Umsätzen; Beiträge und Erinnerungen unberührt), Art-Auswahl Alle/Einnahmen/Ausgaben. Leerer Filter = alles. Leerzustand „Keine Umsätze für diesen Filter.“
- **Meine Kasse**: nutzt `GET /api/cash/mine` wie die Profil-Karte. Kopf mit Name und „X € offen“, Schalter „Nur offene anzeigen“ (Standard an), Liste je Posten mit Datum und Betrag, Status. Kein Bezahl-Knopf.
- **Kopf der Kasse**: bestehende Funktionen (Teamwahl, Erinnerung an Offene, Kassenbericht drucken, CSV) bleiben, Kassenstand rückt als zentrierter Block darüber.
- Keine Änderung an API, Datenbank oder Migrationen; keine neuen npm-Pakete. Bestehende Bausteine (Card, Button, Dialog, Input) und Tokens; Bedienelemente `min-h-11`, 360 px ohne horizontales Scrollen, Fokus sichtbar, `role="tablist"`/`tab` wie im Club-Reiter.

## Prüfung

- Unit-Tests für die Regeln (Stand-Datum, Kennzahlen, Tagesgruppen, Filter) in `tests/cash.test.mjs`.
- UI-Tests in `tests/cash-ui.test.mjs`: Reiterwechsel, Kennzahlen, Beitrag-Detail (Speichern sendet PATCH nur für geänderte Spieler mit Bezahldatum), Ein-/Ausgaben-Knöpfe und Tagesgruppen, Filter, Meine Kasse mit Schalter.
- Bestehende Tests der Profil-Karte, des Drucks, CSV und der Erinnerung bleiben grün.
- `npm run test`, `npm run test:db`, `npm run lint`, `npm run typecheck`, `npm run build`, Sichtprüfung 360/1280 px.
