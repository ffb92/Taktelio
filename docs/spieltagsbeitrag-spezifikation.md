# Spieltagsbeitrag als Textvorschau – Spezifikation und Textvorlagen

Stand: 18.12.2026
Gilt für: Social-Media-Modul in Taktelio (Platzhalter „Social Media“ in `src/App.jsx`).
Bezug: Roadmap „Social Media“ ([roadmap.md](roadmap.md)); Umsetzung t_4859bcd2, UI t_6ca35280, Vereinsdaten t_0b189ead, Trainer-Test t_ebfeeac8.

Verbindlich: Anlass-IDs, Feldnamen, Platzhaltersyntax, Vorlagentexte und Regeln in §4 werden so umgesetzt. Die Vorlagen sind fertige Texte, keine Beispiele. Vereinsangaben kommen aus dem Datendokument der SC-27-Aufgabe; bis dahin gelten die Vorgaben in §2.4.

Nicht Umfang dieser Version: Bildvorlagen, Veröffentlichung, Freigaberollen, Speicherung, Server-Logik. Der Text entsteht clientseitig und wird nur kopiert.

## 1. Anlässe und Vorlagen

| Anlass-ID | Anlass | Vorlage-ID | Vorlage | Rolle |
|---|---|---|---|---|
| `ankuendigung` | Spielankündigung | `ankuendigung_standard` | Standard | Standard bei Auswahl des Anlasses |
| `ankuendigung` | Spielankündigung | `ankuendigung_kurz` | Kurz | Matchday-Variante |
| `rueckblick` | Spielrückblick | `rueckblick_standard` | Standard | Standard bei Auswahl des Anlasses |
| `rueckblick` | Spielrückblick | `rueckblick_spielbericht` | Spielbericht | kompakte Ergebnisform |
| `absage` | Spielabsage | `absage_standard` | Standard | einzige Vorlage |
| `turnier` | Turnier | `turnier_ankuendigung` | Ankündigung | einzige Vorlage |
| `vereinsfest` | Vereinsfest | `vereinsfest_einladung` | Einladung | einzige Vorlage |

Die fünf Anlässe stehen als Auswahl zur Verfügung, Standard ist `ankuendigung`. Hat ein Anlass zwei Vorlagen, ist die Standardvorlage aktiv und eine Umschaltung („Standard“ / „Kurz“ bzw. „Spielbericht“) ändert die Vorschau sofort. Vorlagen werden im UI mit dem Anlassnamen bezeichnet, nicht mit der Vorlage-ID.

## 2. Eingabefelder

### 2.1 Felddefinitionen

Alle Felder sind Text- oder Zahleneingaben. Die UI begrenzt die Eingabe auf die angegebene Grenze; die Generierung kürzt nicht.

| Key | UI-Label | Typ | Format und Hinweis | Grenze |
|---|---|---|---|---|
| `mannschaft` | Mannschaft | Text | z. B. „C-Jugend“, „1. Herren“; aus Mannschaftsliste vorbelegen, falls vorhanden | 60 |
| `gegner` | Gegner | Text | z. B. „SV Musterbach“ | 80 |
| `datum` | Datum | Datum | intern ISO `YYYY-MM-DD`; Ausgabe „Samstag, 20. Dezember 2026“ (de-DE, Wochentag lang, Zeitzone Europe/Berlin); vorbelegt mit heute | – |
| `uhrzeit` | Uhrzeit | Zeit | `HH:MM`, 24 Stunden; Ausgabe „15:30“; „Uhr“ steht in der Vorlage | – |
| `spielstaette` | Spielstätte | Text | z. B. „Kunstrasenplatz am Musterweg, Bergisch Gladbach“ | 120 |
| `wettbewerb` | Wettbewerb / Staffel | Text | z. B. „Kreispokal, Achtelfinale“ | 80 |
| `tore_eigene` | Tore SC 27 | Ganzzahl | 0–99; 0 ist ein gültiger Wert | 2 |
| `tore_gegner` | Tore Gegner | Ganzzahl | 0–99; 0 ist ein gültiger Wert | 2 |
| `torschuetzen` | Torschützen | Text | „Name (Minute), Name (Minute)“; bei Minderjährigen nur freigegebene Schreibweise (Vorname + Initial) | 200 |
| `besonderheit` | Kurze Besonderheit | Text, einzeilig | 1–2 Sätze, keine Zeilenumbrüche | 140 |
| `grund` | Grund der Absage | Text | z. B. „Unbespielbarkeit des Platzes“ | 80 |
| `neuer_termin` | Neuer Termin | Text | z. B. „Samstag, 17. Januar 2027, 14:00 Uhr“ | 100 |
| `titel` | Titel | Text | z. B. „Hallenturnier“, „Jahresabschluss“ | 100 |
| `ort` | Ort | Text | z. B. „Vereinsheim am Musterweg“ | 100 |
| `ansprechpartner` | Ansprechpartner | Text | z. B. „Team Social Media“ | 80 |

Datums- und Uhrzeitfelder werden nie als Freitext geparst. Ein ungültiger oder leerer Wert gilt als leer.

### 2.2 Pflichtfelder je Anlass

P = Pflicht, o = optional, – = nicht verwendet.

| Feld | Ankündigung | Rückblick | Absage | Turnier | Vereinsfest |
|---|---|---|---|---|---|
| `mannschaft` | P | P | P | P | – |
| `gegner` | P | P | P | – | – |
| `datum` | P | P | P | P | P |
| `uhrzeit` | P | o | o | o | o |
| `spielstaette` | o | o | o | o | – |
| `wettbewerb` | o | o | o | – | – |
| `tore_eigene` | – | P | – | – | – |
| `tore_gegner` | – | P | – | – | – |
| `torschuetzen` | – | o | – | – | – |
| `besonderheit` | o | o | o | o | o |
| `grund` | – | – | o | – | – |
| `neuer_termin` | – | – | o | – | – |
| `titel` | – | – | – | P | P |
| `ort` | – | – | – | – | o |
| `ansprechpartner` | – | – | – | – | o |

### 2.3 Abgeleitete Werte

Diese Werte werden nicht eingegeben, sondern vor dem Rendern berechnet:

| Platzhalter | Berechnung | Beispiel |
|---|---|---|
| `ergebnis` | nur wenn beide Tore gültig: `tore_eigene` + „:“ + `tore_gegner` | „3:1“ |
| `ausgang` | `tore_eigene` > `tore_gegner` → „Sieg“; kleiner → „Niederlage“; gleich → „Unentschieden“ | „Sieg“ |
| `schluss_satz` | feste Zuordnung nach `ausgang` (siehe unten) | – |

`schluss_satz` wörtlich:

- Sieg: „Danke an alle, die bis zum Schluss mitgefiebert haben. Nächste Woche wollen wir nachlegen.“
- Niederlage: „Kopf hoch, nächste Woche greifen wir wieder an. Danke an alle, die trotzdem unterstützt haben.“
- Unentschieden: „Ein Punkt, der uns weiterbringt. Danke an alle, die bis zum Schluss dabei waren.“

### 2.4 Feste Vereinsangaben (Konfiguration)

| Key | Vorgabe bis zur Bestätigung durch SC 27 | Verwendung |
|---|---|---|
| `verein` | `SC 27` | Vereinsfest |
| `hashtags` | `#SC27 #BergischGladbach #Amateurfussball #Fussball #Spieltag` | Ankündigung, Rückblick, Absage |
| `hashtags_verein` | `#SC27 #BergischGladbach #Amateurfussball #Fussball #Vereinsleben` | Turnier, Vereinsfest |

Die Werte kommen aus dem Dokument der SC-27-Aufgabe (t_0b189ead) und werden an genau diesen drei Schlüsseln gepflegt, nicht in den Vorlagen. Fehlt ein Hashtag-Block, entfällt die letzte Zeile.

## 3. Platzhaltersyntax

- `{{key}}` wird durch den Wert ersetzt.
- `{{#if key}}…{{/if}}` erscheint nur, wenn `key` nicht leer ist.
- `{{#if key}}…{{else}}…{{/if}}` wählt den zweiten Teil, wenn `key` leer ist.
- Schlüssel sind kleingeschrieben, ASCII, snake_case. Keine Ausdrücke, Schleifen oder Verschachtelungen nötig.
- Je Zeile der Vorlage entsteht höchstens eine Ausgabezeile. Absätze gibt es nicht.

## 4. Verhalten bei fehlenden Angaben

1. Optionale Felder: Ist der Wert leer, wird der gesamte `{{#if}}`-Block entfernt, einschließlich Beschriftung, Doppelpunkt und Trennzeichen. Beispiel: In `ankuendigung_kurz` beginnt die zweite Zeile ohne `wettbewerb` mit `datum`.
2. Pflichtfelder: Ist ein Pflichtfeld leer, zeigt die Vorschau an dessen Stelle einen Marker in eckigen Klammern, z. B. `[Gegner fehlt]`, `[Datum fehlt]`, `[Tore SC 27 fehlt]`. Der Marker ist sichtbar als Lücke gestaltet, nie Teil des kopierten Textes. Der Kopieren-Button ist gesperrt, bis alle Pflichtfelder gefüllt sind; der Hinweis nennt die fehlenden Felder („Bitte ergänzen: Gegner, Uhrzeit“). Es gibt keine Fehlermeldung und kein leeres Pflichtfeld-Segment mit „None“, „null“, „undefined“ oder „–“.
3. Trennzeichen wie ` · ` stehen innerhalb des `{{#if}}`-Blocks, damit bei fehlendem Feld weder doppelte noch führende Trennzeichen entstehen.
4. Nach dem Ersetzen gilt für jede Zeile: Leerzeichen an den Rändern entfernen, mehrfache Leerzeichen zu einem zusammenfassen, leere Zeilen löschen. Das Ergebnis enthält keine Leerzeile und keine doppelten Leerzeichen.
5. `uhrzeit` wird ohne „Uhr“ eingesetzt; die Vorlage enthält „Uhr“ genau einmal (nie „15:30 Uhr Uhr“).
6. `datum` wird nur aus dem Datumsfeld erzeugt. Ist es leer, gilt es als leer (Marker, weil Pflichtfeld).
7. `tore_eigene` und `tore_gegner`: „0“ ist ein gültiger Wert und wird nie als leer behandelt; „0:0“ ist ein reguläres Ergebnis. Die Prüfung auf leer erfolgt als String-/NULL-Prüfung, nicht über Wahrheitswert.
8. `ergebnis`, `ausgang` und `schluss_satz` werden nur berechnet, wenn beide Torwerte gültig sind.
9. Manuelle Änderungen im Textfeld bleiben erhalten, bis ein Eingabefeld, der Anlass oder die Vorlage geändert wird. Dann wird der Vorschlag neu erzeugt; ein einmaliger Hinweis „Vorschlag neu erzeugt“ erklärt das. „Vorschlag neu erzeugen“ stellt den generierten Text wieder her.
10. Enthält eine Zeile nach dem Ersetzen nur Interpunktion oder ein Trennzeichen, wird sie wie eine leere Zeile entfernt.
11. Kein automatisches Ergänzen, Umformulieren oder Gendern. Die Vorlagen sind so formuliert, dass sie mit allen zulässigen Feldinhalten grammatikalisch passen.

## 5. Textvorlagen

Zeichenzahlen in Klammern gelten mit den vollständigen fiktiven Beispieldaten aus §5.8 einschließlich Hashtags. Mit ausschließlich Pflichtfeldern sind die Texte kürzer (245–375 Zeichen); das ist beabsichtigt.

### 5.1 `ankuendigung_standard` – Spielankündigung, Standard (484 Zeichen)

```text
{{#if wettbewerb}}{{wettbewerb}}: {{/if}}{{mannschaft}} trifft auf {{gegner}}.
Am {{datum}} ist es soweit: Um {{uhrzeit}} Uhr heißt es für unsere {{mannschaft}} gegen {{gegner}} alles rausholen.
{{#if spielstaette}}Spielstätte: {{spielstaette}}{{/if}}
{{#if besonderheit}}{{besonderheit}}{{/if}}
Kommt vorbei, unterstützt das Team und macht die Ränge voll. Jede Stimme von außen hilft. Wir freuen uns auf euch.
{{hashtags}}
```

### 5.2 `ankuendigung_kurz` – Spielankündigung, Kurz (429 Zeichen)

```text
Spieltag! {{mannschaft}} gegen {{gegner}}.
{{#if wettbewerb}}{{wettbewerb}} · {{/if}}{{datum}} · {{uhrzeit}} Uhr
{{#if spielstaette}}Spielstätte: {{spielstaette}}{{/if}}
{{#if besonderheit}}{{besonderheit}}{{/if}}
Unsere {{mannschaft}} freut sich auf jede Unterstützung. Kommt vorbei und seid laut. Ob zum ersten Mal oder jede Woche: Wir freuen uns auf euch.
{{hashtags}}
```

### 5.3 `rueckblick_standard` – Spielrückblick, Standard (453 Zeichen)

```text
Abpfiff am {{datum}}: {{mannschaft}} – {{gegner}} {{ergebnis}}.
{{#if wettbewerb}}{{wettbewerb}}{{/if}}
{{#if spielstaette}}Spielstätte: {{spielstaette}}{{/if}}
{{#if torschuetzen}}Für uns trafen: {{torschuetzen}}.{{/if}}
{{#if besonderheit}}{{besonderheit}}{{/if}}
{{ausgang}} für unsere {{mannschaft}}. {{schluss_satz}}
{{hashtags}}
```

### 5.4 `rueckblick_spielbericht` – Spielrückblick, Spielbericht (458 Zeichen)

```text
Spielbericht: {{mannschaft}} gegen {{gegner}}
{{#if wettbewerb}}{{wettbewerb}} · {{/if}}{{datum}}{{#if spielstaette}} · {{spielstaette}}{{/if}}
Endstand: {{ergebnis}} – {{ausgang}} für unsere {{mannschaft}}.
{{#if torschuetzen}}Torschützen: {{torschuetzen}}.{{/if}}
{{#if besonderheit}}{{besonderheit}}{{/if}}
{{schluss_satz}}
{{hashtags}}
```

### 5.5 `absage_standard` – Spielabsage (518 Zeichen)

```text
{{#if wettbewerb}}{{wettbewerb}}: {{/if}}Absage für {{mannschaft}} gegen {{gegner}}.
Das für {{datum}}{{#if uhrzeit}} um {{uhrzeit}} Uhr{{/if}} geplante Spiel findet nicht statt.
{{#if spielstaette}}Spielstätte: {{spielstaette}}{{/if}}
{{#if grund}}Grund: {{grund}}.{{/if}}
{{#if neuer_termin}}Neuer Termin: {{neuer_termin}}.{{else}}Ein neuer Termin steht noch nicht fest. Sobald er steht, geben wir ihn hier bekannt.{{/if}}
{{#if besonderheit}}{{besonderheit}}{{/if}}
Danke für euer Verständnis. Bitte gebt die Information an alle weiter, die beim Spiel dabei sein wollten.
{{hashtags}}
```

### 5.6 `turnier_ankuendigung` – Turnier (417 Zeichen)

```text
{{titel}} am {{datum}}{{#if uhrzeit}}, Start {{uhrzeit}} Uhr{{/if}}.
Unsere {{mannschaft}} ist mit dabei.{{#if spielstaette}} Spielort: {{spielstaette}}.{{/if}}
{{#if besonderheit}}{{besonderheit}}{{/if}}
Vorbeikommen, anfeuern und einen schönen Turniertag verbringen. Wir freuen uns auf zahlreiche Zuschauer und gute Spiele.
{{hashtags_verein}}
```

### 5.7 `vereinsfest_einladung` – Vereinsfest (470 Zeichen)

```text
{{titel}} beim {{verein}}: Am {{datum}}{{#if uhrzeit}} ab {{uhrzeit}} Uhr{{/if}}.
{{#if ort}}Ort: {{ort}}{{/if}}
{{#if besonderheit}}{{besonderheit}}{{/if}}
Alle Mitglieder, Familien und Freunde sind herzlich eingeladen. Kommt vorbei und feiert mit. Wir freuen uns auf viele bekannte und neue Gesichter. Ein guter Anlass, einmal alle aus dem Verein wiederzusehen.
{{#if ansprechpartner}}Fragen: {{ansprechpartner}}.{{/if}}
{{hashtags_verein}}
```

### 5.8 Fiktive Beispieldaten und gerenderte Beispiele

Beispieldaten für Tests (Personen, Vereine, Orte und Daten sind erfunden):

| Feld | Wert |
|---|---|
| `verein` | SC 27 |
| `mannschaft` | C-Jugend |
| `gegner` | SV Musterbach |
| `datum` | 2026-12-20 → „Samstag, 20. Dezember 2026“ |
| `uhrzeit` | 15:30 |
| `spielstaette` | Kunstrasenplatz am Musterweg, Bergisch Gladbach |
| `wettbewerb` | Kreispokal, Achtelfinale |
| `tore_eigene` / `tore_gegner` | 3 / 1 → `ergebnis` 3:1, `ausgang` Sieg |
| `torschuetzen` | Luca M. (14.), Jonas K. (38.), Luca M. (72.) |
| `besonderheit` (Ankündigung) | Das Hinspiel gewannen wir mit 2:1, jetzt wollen wir nachlegen. |
| `besonderheit` (Rückblick) | Das Team bleibt damit im dritten Spiel in Folge unbesiegt. |
| `besonderheit` (Absage) | Das Spiel wird voraussichtlich im Januar nachgeholt. |
| `besonderheit` (Turnier) | Neben der C-Jugend sind auch unsere D- und B-Jugend am Start. |
| `besonderheit` (Vereinsfest) | Programm: Kaffee und Kuchen, Tombola und Musik für die ganze Familie. |
| `grund` | Unbespielbarkeit des Platzes |
| `neuer_termin` | Samstag, 17. Januar 2027, 14:00 Uhr |
| `titel` (Turnier) | Hallenturnier des SV Musterbach |
| `titel` (Vereinsfest) | Jahresabschluss |
| `ort` | Vereinsheim am Musterweg |
| `ansprechpartner` | Team Social Media |
| `hashtags` | #SC27 #BergischGladbach #Amateurfussball #Fussball #Spieltag |
| `hashtags_verein` | #SC27 #BergischGladbach #Amateurfussball #Fussball #Vereinsleben |

`ankuendigung_standard` mit diesen Daten:

```text
Kreispokal, Achtelfinale: C-Jugend trifft auf SV Musterbach.
Am Samstag, 20. Dezember 2026 ist es soweit: Um 15:30 Uhr heißt es für unsere C-Jugend gegen SV Musterbach alles rausholen.
Spielstätte: Kunstrasenplatz am Musterweg, Bergisch Gladbach
Das Hinspiel gewannen wir mit 2:1, jetzt wollen wir nachlegen.
Kommt vorbei, unterstützt das Team und macht die Ränge voll. Jede Stimme von außen hilft. Wir freuen uns auf euch.
#SC27 #BergischGladbach #Amateurfussball #Fussball #Spieltag
```

`rueckblick_standard` mit diesen Daten:

```text
Abpfiff am Samstag, 20. Dezember 2026: C-Jugend – SV Musterbach 3:1.
Kreispokal, Achtelfinale
Spielstätte: Kunstrasenplatz am Musterweg, Bergisch Gladbach
Für uns trafen: Luca M. (14.), Jonas K. (38.), Luca M. (72.).
Das Team bleibt damit im dritten Spiel in Folge unbesiegt.
Sieg für unsere C-Jugend. Danke an alle, die bis zum Schluss mitgefiebert haben. Nächste Woche wollen wir nachlegen.
#SC27 #BergischGladbach #Amateurfussball #Fussball #Spieltag
```

## 6. Akzeptanzkriterien für die Vorschau

1. **Anlass-Auswahl und sofortige Vorschau.** Alle fünf Anlässe aus §1 sind wählbar, Standard ist Spielankündigung. Nach Auswahl erscheint ohne Ladeanzeige und ohne Serveranfrage innerhalb von 100 ms eine Vorschau mit der Standardvorlage. Ohne Eingaben enthält sie die Pflichtfeld-Marker aus §4.2, keine Fehlermeldung und keinen leeren Text. Bei zwei Vorlagen ändert das Umschalten den Text sofort.
2. **Eingabe und Aktualisierung.** Die Felder entsprechen §2.1 und §2.2, Pflichtfelder sind gekennzeichnet, das Datum ist mit heute vorbelegt. Jede Änderung an einem Eingabefeld, am Anlass oder an der Vorlage erzeugt innerhalb von 100 ms einen neuen Vorschlag; manuelle Änderungen werden dabei ersetzt und der Hinweis „Vorschlag neu erzeugt“ erscheint.
3. **Editierbarkeit.** Die Vorschau steht in einem editierbaren Mehrzeilenfeld (Textarea). Tippen, Einfügen, Auswählen und Löschen funktionieren; der Text bleibt bis zum nächsten Neuezeugen (Kriterium 2) oder bis zum Klick auf „Vorschlag neu erzeugen“ erhalten.
4. **Kopierfunktion.** Der Button „Text kopieren“ liegt auf dem Handy in Daumenreichweite. Ein Klick kopiert exakt den sichtbaren Text einschließlich Zeilenumbrüchen und Hashtag-Block, ohne Marker. Danach erscheint etwa 2 Sekunden lang die Bestätigung „Kopiert“. Schlägt die Clipboard-API fehl, greift der Fallback (Text markieren, `execCommand('copy')`); erst wenn auch der scheitert, erscheint „Kopieren hat nicht geklappt. Der Text ist markiert – bitte manuell kopieren.“ Fehlen Pflichtfelder, ist der Button gesperrt und nennt die fehlenden Felder.
5. **Zeichenzähler.** Ein Zähler zeigt die Zeichenzahl des sichtbaren Textes einschließlich Leerzeichen und Zeilenumbrüchen. 400 bis 800 Zeichen gelten als Zielbereich. Unter 400 erscheint ein neutraler Hinweis („Kürzer als 400 Zeichen“), über 2.200 die Warnung „Über dem Instagram-Limit (2.200 Zeichen)“. Kopieren bleibt in beiden Fällen möglich.
6. **Fehlende Angaben.** Kein sichtbarer Text enthält „None“, „null“, „undefined“, `{{`, `}}`, doppelte Leerzeichen oder Zeilen, die nur aus Trennzeichen bestehen. Optionale leere Felder verhalten sich wie in §4 beschrieben. Ein Pflichtfeld-Marker wird nie kopiert.
7. **Prüfbare Abnahme.** Mit den Beispieldaten aus §5.8 ergeben alle sieben Vorlagen einen Text zwischen 400 und 800 Zeichen. Leere optionale Felder und „0“ als Torwert sind getestet. Kopieren ist auf Desktop-Chrome und Mobile-Safari geprüft. Die Vorschau funktioniert ohne Login und ohne Netz, weil die Generierung lokal im Browser läuft.
8. **Keine Nebenwirkungen.** Es werden keine Eingaben gespeichert oder an einen Server gesendet, nichts veröffentlicht und keine Bilder erzeugt.

## 7. Leitfaden für den Trainer-Test

Aufwand: 20–30 Minuten je Trainer, möglichst direkt vor oder nach einem echten Spiel. Jeder Trainer erstellt einmal Ankündigung und einmal Rückblick für ein echtes Spiel, denkt dabei laut und beantwortet danach diese sechs Fragen. Der Testleiter notiert zusätzlich die Dauer vom Öffnen bis zum fertigen Text und die Zahl der Änderungen.

1. **Reicht der Text, um ihn ohne Änderung zu posten?** (Ja / Nein – wenn nein: was änderst du?)
2. **Wie viele Änderungen waren nötig?** (0 / 1–2 / mehr als 2)
3. **Was fehlt dir zum Posten?** (Bild / Ergebnisgrafik / Aufstellung / Gegnerlogo / Sonstiges: ______)
4. **Würdest du den Beitrag nächste Woche wieder mit dem Modul erstellen?** (Ja / Nein / nur mit Bild)
5. **Wo war der Text zu lang, zu kurz, zu förmlich oder zu locker?**
6. **Was war überflüssig oder passt nicht zum SC 27?**

Die Antworten fließen in die Entscheidung „Text reicht“, „Text plus einfache Bildvorlagen“ oder „Modul anders zuschneiden“ (t_ebfeeac8). Vorlagentexte werden erst auf Basis dieses Tests geändert.

## 8. Übergabehinweise

- **Entwicklung:** §1 bis §5 sind umzusetzen wie beschrieben; Testdaten aus §5.8 als Fixture verwenden. Die drei festen Werte aus §2.4 sind Konfiguration, keine Konstanten in Vorlagen.
- **Design:** Zustände aus §6: leerer Start mit Pflichtfeld-Markern, vollständig mit Text, manuell bearbeitet (Hinweis), kopiert (Bestätigung), Pflichtfeld fehlt (gesperrter Button), Länge außerhalb des Zielbereichs. Mikrotexte: „Text kopieren“, „Kopiert“, „Vorschlag neu erzeugen“, „Bitte ergänzen: …“, „Vor dem Posten durch den Trainer prüfen“.
- **Offen:** endgültige Hashtags und Vereinsname aus t_0b189ead; Wortlaut der Vorlagen nach Trainer-Test.
