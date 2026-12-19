# Beobachtungen (Scouting) – UI-Spezifikation für den Prototyp

Stand: 18.12.2026 · Aufgabe: t_59936b81 · Grundlage: Aufgabenbeschreibung, Roadmap-Abschnitt Scouting, `src/index.css`, `src/components/AppShell.jsx`, `docs/design/spieltagsbeitrag` (Formensprache)

Entwürfe: `mockup-a-erfassen.html`, `mockup-b-liste.html`, `mockup-c-detail.html`, `mockup-d-zustaende.html`, `mockup-e-desktop.html` (jeweils mit PNG; laufen allein im Browser, Schriften und Markenbilder liegen daneben). Erzeugt von `build_scouting.py`, Gestaltung in `scouting.css`. Kontraste geprüft mit `contrast.py` (38 von 38 Paaren erfüllen ihr Kriterium).

Alle Beobachtungen, Gegner und Vereine in den Entwürfen sind erfunden. Es kommt keine neue Schrift und keine neue Markenfarbe dazu.

Datenmodell (t_7fd26e66) und Datenschutzklärung (t_9161473c) lagen bei Erstellung noch nicht vor. Wo die Ansicht Annahmen trifft (Feldnamen, Limits, Antwortform), steht das in §11 und §13. Feldnamen und Limits sind an einer Stelle als Konstante definiert (Vorschlag: `shared/observations.mjs`); UI und Server lesen dieselbe Konstante.

---

## 1. Leitentscheidungen

1. **Die Liste ist die Startseite des Moduls.** Erfassen, Detail und Bearbeiten sind Ebenen darüber, kein eigener Navigationspunkt.
2. **Datum ist das einzige Pflichtfeld und kommt ausgefüllt.** Öffnen → tippen → speichern. Wer nur eine Freitextnotiz loswerden will, macht drei Taps und tippt einmal.
3. **Gegner ist ein Textfeld mit Vorschlagsliste, kein Auswahlfeld.** Der häufigste Fall ist ein neuer Gegner; ein Select würde zwei Schritte erzwingen. Frühere Gegner kommen als `datalist`-Vorschläge.
4. **Freitext hat einen sichtbaren Datenschutz-Hinweis direkt über dem Feld** – nicht in einem Tooltip, nicht nur als Platzhalter.
5. **„Speichern“ ist nie wegen fehlender Eingaben deaktiviert.** Es ist nur während des Speicherns gesperrt. Validierungsfehler erscheinen nach dem Klick am Feld, mit Fokus auf dem Feld. So gibt es keine stumme Behinderung.
6. **Fehlermeldungen sagen, was zu tun ist, und nie „ungültige Eingabe“.** Jede Meldung steht direkt am Feld oder in einem Kasten über der Speichern-Leiste; eingegebene Werte bleiben immer erhalten.
7. **Suche und Gegner-Filter sind UND-verknüpft**, treffen nur den Freitext (die Suche) bzw. das Gegnerfeld (der Filter), der Zähler nennt „x von y“, ein Link setzt beides zurück.
8. **Ebenen liegen nicht in der Bottom-Navigation.** In der Erfassung und in Bearbeiten ist die dunkle Navigation ausgeblendet, damit ein Tipp daneben keine Eingabe abbricht. Detail und Liste zeigen sie.
9. **Mobil Vollbild-Ebene, ab 1024 px Dialog.** Derselbe Inhalt, zwei Hüllen.
10. **Nach dem Anlegen werden Suche und Filter zurückgesetzt**, damit der neue Eintrag sichtbar ist (Rückmeldung). Nach Bearbeiten und Löschen bleiben sie stehen.

Zielerreichung „unter 60 Sekunden“: Der kürzeste Weg ist App → „Scouting“ → „Beobachtung erfassen“ → Freitext tippen → „Speichern“: drei Taps, kein Pflichtfeld ausfüllen, Datum vorbelegt, danach zurück in der Liste mit „Beobachtung gespeichert.“ (Mockup A1, Mockup D1).

---

## 2. Ebenen und Breiten

### 2.1 Ebenen

| Ebene | Einstieg | Verlassen |
|---|---|---|
| Liste | „Scouting“ in der Navigation | – |
| Erfassen | „Beobachtung erfassen“ (Kopf), „Erste Beobachtung erfassen“ (leerer Zustand) | „Abbrechen“, „Zurück“, System-Zurück, `Esc` |
| Detail | Tipp auf eine Karte | „Zurück“, System-Zurück, `Esc` |
| Bearbeiten | „Bearbeiten“ im Detail | „Abbrechen“, „Zurück“, System-Zurück, `Esc` |
| Löschen bestätigen | Papierkorb im Detail | „Behalten“, Tipp auf den Rand, `Esc` |
| Eingaben verwerfen | Abbrechen/Zurück/System-Zurück mit geänderten Eingaben | „Weiter bearbeiten“, Tipp auf den Rand, `Esc` |

Die Liste behält Suche, Filter und Scrollposition, während eine Ebene darüber offen ist. Die Ebenen sind Geschwister der Liste, keine Ersetzung: Schließen zeigt die Liste ohne Neuladen im selben Zustand.

Jede Ebene legt einen History-Eintrag an (`history.pushState`). Die Zurück-Geste des Systems (Android, Browser-Zurück) schließt die Ebene wie „Zurück“; sind Eingaben geändert, bleibt die Ebene offen und die Rückfrage erscheint. Ohne diesen Eintrag verlässt die Zurück-Geste die Seite und die Eingabe ist verloren.

### 2.2 Breiten

| Breite | Liste | Erfassen / Bearbeiten | Detail | Bestätigungen |
|---|---|---|---|---|
| < 640 px | eine Spalte, 16 px Rand | Vollbild-Ebene, eine Spalte, 16 px Rand | Vollbild-Ebene | Bottom-Sheet, volle Breite |
| 640–1023 px | eine Spalte, Inhalt `max-width: 672px`, zentriert | Vollbild-Ebene, Inhalt `max-width: 560px`, zentriert | Vollbild-Ebene, Inhalt `max-width: 640px`, zentriert | Sheet `max-width: 480px`, unten zentriert |
| ≥ 1024 px | zwei Spalten für Karten, Steuerleiste einzeilig | Dialog `max-width: 560px`, zentriert | Dialog `max-width: 640px`, zentriert | Dialog `max-width: 420px`, zentriert |

Der AppShell-Kopf (mobiler Marken-Balken 56 px, Desktop-Kopf mit `h1` „Scouting“) bleibt unverändert und ist in den Mockups nicht dargestellt. Das Seitenraster im Main ist `max-w-[80rem]`, mobil `px-4 py-5`, ab `lg` `px-10 py-8`; die Mockups nutzen 16 px bzw. 32 px Rand, im Desktop-Bild also 952 px Inhaltsbreite statt der 936 px der echten Shell.

---

## 3. Ansicht 1 – Beobachtung erfassen

### 3.1 Aufbau (mobil, 360 px)

```
┌──────────────────────────────────────┐
│ ‹ Beobachtungen                      │  Zurück, 44 px Trefferfläche
│ Beobachtung erfassen                 │  Barlow Condensed 27 px
│ Datum ist mit heute vorbelegt.       │  13,5 px
│ Gegner und Freitext sind optional.   │
│                                      │
│ Datum *                              │
│ [ 18.12.2026                    📅 ] │  48 px, natives date-Feld
│ Pflichtfeld, vorbelegt mit heute.    │  12 px
│                                      │
│ Gegner (optional)                    │
│ [ z. B. SV Musterbach              ] │  48 px + datalist
│ Höchstens 80 Zeichen. Vorschläge …   │
│                                      │
│ Freitext (optional)                  │
│ ┌──────────────────────────────────┐ │
│ │ 🛡 Keine sensiblen personen-     │ │  Hinweisblock, IMMER sichtbar
│ │    bezogenen Angaben eintragen.  │ │
│ │ Beschreibe das Verhalten der …   │ │
│ └──────────────────────────────────┘ │
│ [ Was ist dir aufgefallen? …       ] │  Textarea, 148–320 px
│ 0 / 2.000 Zeichen                    │
│                                      │
├──────────────────────────────────────┤
│ [ Abbrechen ]  [ ✓ Speichern        ]│  Leiste 52 px, klebt unten
└──────────────────────────────────────┘
```

Die Ebene ist ein Flex-Container in Spaltenrichtung (`position: fixed; inset: 0`). Der Formularbereich scrollt, die Speichern-Leiste bleibt unten. Implementierung als `sticky`-Footer im Scrollbereich (`bottom: 0`), damit sie auch bei geöffneter Tastatur erreichbar bleibt; im Mockup steht sie statisch am Ende, was bei 740 px Höhe dasselbe Bild ergibt.

### 3.2 Felder

| Feld | Element | Pflicht | Default beim Öffnen | Grenzen | Normalisierung beim Speichern | Fehler |
|---|---|---|---|---|---|---|
| Datum | `<input type="date">`, `lang="de-DE"`, Wert `YYYY-MM-DD` | ja | heutiges Datum (lokale Zeitzone des Geräts), mit `value` vorbelegt | gültiges Kalenderdatum; keine Zukunftssperre, keine Vergangenheitsgrenze | bleibt `YYYY-MM-DD`, keine Zeitzone, kein `toISOString()` | „Bitte ein Datum wählen.“ (Feld leer oder ungültig) |
| Gegner | `<input type="text" list="gegner-vorschlaege" maxlength="80">` | nein | leer | 80 Zeichen; Vorschlagsliste höchstens 20 Einträge, alphabetisch nach `localeCompare('de')` | `trim`, Folgen von Leerzeichen → eines; leer → `null` | „Der Gegner darf höchstens 80 Zeichen lang sein.“ (nur wenn Server ablehnt; `maxlength` verhindert die Eingabe) |
| Freitext | `<textarea rows="5">` | nein | leer | 2.000 Zeichen, kein `maxlength`; Zähler; Warnung ab 1.800; Feld wächst bis 320 px, danach scrollt es | `trim` außen; Zeilenumbrüche und Innen-Leerzeichen bleiben; leer → `null` | „Bitte kürze den Freitext um N Zeichen (höchstens 2.000 Zeichen).“ |

Details, die beim Bauen sonst zu Rückfragen führen:

- **Datum heute:** `const now = new Date(); const iso = \`${now.getFullYear()}-${pad(now.getMonth()+1)}-${pad(now.getDate())}\``. `toISOString().slice(0,10)` ist zwischen 00:00 und 01:00 Uhr Berliner Zeit der Vortag und damit falsch. Der Default wird beim Öffnen der Ebene berechnet, nicht beim Laden der App.
- **Datum leeren:** Das native Feld erlaubt Leeren („Löschen“ im Picker). Es entsteht kein zweiter Fehlerzustand: Erst „Speichern“ prüft und zeigt „Bitte ein Datum wählen.“ (Mockup A3).
- **Datum im Mockup:** Die Entwürfe zeigen `18.12.2026` als Text, weil ein statisches HTML die deutsche Browseranzeige von `type="date"` nicht erzwingt. Die Umsetzung nutzt das native Feld (Anzeige richtet sich nach Browser/Systemsprache, deutsch bei `lang="de-DE"`).
- **Gegner-Vorschläge:** `datalist` mit `id="gegner-vorschlaege"`, Optionen aus der Gegnerliste der Antwort (§ 10.2). Kein Autocomplete-Skript, keine Pflichtauswahl. Der Hilfstext „Höchstens 80 Zeichen. Vorschläge kommen aus früheren Beobachtungen.“ erklärt die Liste.
- **Freitext-Zähler:** zeigt `value.length` mit Punkt als Tausendertrenner („389 / 2.000 Zeichen“), `font-variant-numeric: tabular-nums`, rechtsbündig unter dem Feld. Ab 1.800 Zeichen Farbe `#8a5200` und Zeile „Noch N Zeichen frei.“. Über 2.000: Zähler in `#9a2216`, darunter die Fehlermeldung; das Feld bekommt roten Rahmen. Es gibt **kein** `maxlength`, weil Einfügen sonst still abgeschnitten würde und der Fehler nie sichtbar wäre.
- **Höhe der Textarea:** `min-height: 148px`, `max-height: 320px`, wächst mit dem Inhalt (CSS `field-sizing: content`; für ältere Browser JS-Fallback über `scrollHeight`, oder feste Höhe 148 px + `resize: none`). Kein manueller Resize-Griff.
- **Schriftgröße der Eingaben:** 16 px, damit iOS beim Fokus nicht zoomt.
- **Pflicht-Kennzeichnung:** „Datum“ mit rotem Sternchen (`aria-hidden`), die beiden anderen Labels tragen sichtbar „(optional)“. Zusätzlich `aria-required="true"` am Datum. Der Hinweis unter dem Datum sagt „Pflichtfeld, vorbelegt mit heute.“, damit das Sternchen nicht der einzige Träger der Information ist.
- **Kein Autofokus auf ein Feld** (mobil): Der Fokus geht beim Öffnen auf die Überschrift (`tabindex="-1"`), damit die Tastatur nicht sofort den halben Bildschirm belegt. Ab 1024 px geht der Fokus auf das Datum-Feld.
- **Kein implizites Absenden per Enter:** `enterkeyhint="next"` am Gegner-Feld, Enter springt ins Freitextfeld; gespeichert wird nur über den Button. Im Freitext ist Enter ein Zeilenumbruch.

### 3.3 Datenschutz-Hinweis

Position: zwischen Label „Freitext (optional)“ und dem Textfeld, immer sichtbar, in allen Zuständen (auch bei Fehlern und beim Bearbeiten).

```
[ Schild-Icon ]  Keine sensiblen personenbezogenen Angaben eintragen.
                 Beschreibe das Verhalten der Mannschaft, nicht einzelne Personen.
```

- Fläche `#e4ebe1` (`--secondary`), Rahmen 1 px `#ccd8c8`, Radius 10 px, Padding 10/12 px, Icon 18 px in `--primary`.
- Erste Zeile 13,5 px / 600 in `#1b3526` (Kontrast 10,9:1), zweite Zeile 12,5 px / 400 in `#465a4d` (6,1:1).
- Das `div` hat `id="freitext-schutz"` und steht in `aria-describedby` des Textfelds: Screenreader lesen den Hinweis beim Fokus mit.
- Der Hinweis ist kein Platzhalter und kein Tooltip. Er wird nicht weggeklappt und nicht nur beim Fokus gezeigt.
- Textbausteine als Konstante (`PRIVACY_TEXT_LEAD`, `PRIVACY_TEXT_SUB`), damit eine spätere datenschutzrechtliche Anpassung nur an einer Stelle passiert.

### 3.4 Speichern und Abbrechen

| Element | Verhalten |
|---|---|
| „Abbrechen“ (Ghost, 52 px, links) | Schließt die Ebene. Sind Werte gegenüber dem Öffnungszustand geändert (bei Bearbeiten: gegenüber den geladenen Werten), erscheint zuerst „Eingaben verwerfen?“ (§ 6). Sonst direkt schließen. |
| „Speichern“ (Primary, 52 px, `flex: 1`, Check-Icon) | Prüft Datum und Freitextlänge, sendet `POST /api/observations` (bzw. `PATCH`). Bei Erfolg: Ebene zu, Liste neu laden, Suche/Filter zurücksetzen (nur Anlegen), Statuszeile „Beobachtung gespeichert.“, neuer Eintrag 4 s grün umrandet, Fokus zurück auf „Beobachtung erfassen“. |
| Beim Speichern | Beide Buttons `disabled`, Beschriftung „Speichert …“ mit rotierendem Spinner, Felder gesperrt (`fieldset disabled` oder `disabled` je Feld), damit Doppeltipp und Änderungen während des Requests ausgeschlossen sind. |
| „Änderungen speichern“ (Bearbeiten) | Wie „Speichern“, ohne Icon, Label länger. Erfolg: zurück ins Detail (aktualisiert), dort Statuszeile „Änderungen gespeichert.“ (4 s). |
| Fehler beim Speichern | Fehlerkasten über der Leiste, Buttons wieder aktiv, „Speichern“ ist die Wiederholung. Eingaben bleiben. |

### 3.5 Zustände des Formulars

| Zustand | Auslöser | Was zu sehen ist | Fokus | Mockup |
|---|---|---|---|---|
| Leer | Ebene geöffnet, nichts eingegeben | Datum = heute, Hinweis „Pflichtfeld, vorbelegt mit heute.“; Gegner leer mit Platzhalter; Freitext leer mit Platzhalter; Datenschutz-Hinweis; Zähler „0 / 2.000 Zeichen“; „Speichern“ aktiv | Überschrift (mobil) / Datum (Desktop) | A1 |
| Gefüllt | Gegner und/oder Freitext eingegeben | Textarea im Fokus (Rahmen `--primary`, Ring 3 px `rgba(15,59,38,.18)`), Zähler mit echtem Wert, Datenschutz-Hinweis unverändert sichtbar | Freitext | A2 |
| Fehler Datum | Datum geleert, „Speichern“ gedrückt | Feld leer mit Platzhalter `TT.MM.JJJJ`, Rahmen `#b42318`, Ring `rgba(180,35,24,.14)`, Meldung „Bitte ein Datum wählen.“ mit Icon direkt unter dem Feld (ersetzt die Pflichtfeld-Zeile); alle anderen Werte bleiben; kein Fehler an optionalen Feldern | Datum (`focus()`), Meldung per `role="alert"` | A3 |
| Fehler Länge | Freitext > 2.000 Zeichen, „Speichern“ gedrückt | Zähler rot „2.042 / 2.000 Zeichen“, Meldung „Bitte kürze den Freitext um 42 Zeichen (höchstens 2.000 Zeichen).“; Textarea scrollt intern (max. 320 px hoch) | Freitext | D5 |
| Fehler Server/Netz | `POST`/`PATCH` schlägt fehl (Netz, 5xx) | Kasten `#fbece9` über der Leiste: „Speichern hat nicht geklappt.“ / „Die Verbindung zum Server wurde unterbrochen. Deine Angaben bleiben erhalten – versuche es gleich noch einmal.“; Werte unverändert | „Speichern“ (bleibt) | D4 |
| Fehler Validierung (Server) | 422 mit Feldbezug | entsprechende Feldmeldung wie oben; ohne Feldbezug Kasten „Der Eintrag wurde nicht gespeichert.“ / „Prüfe deine Angaben und versuche es erneut.“ | erstes betroffenes Feld | – |
| Speichert | Request läuft | Felder gedimmt und gesperrt, „Abbrechen“ und „Speichert …“ gesperrt, Spinner im Primary-Button | bleibt auf dem Button | D9 |
| Ungespeichert | Abbrechen/Zurück/System-Zurück/`Esc` mit geänderten Werten | Bottom-Sheet „Eingaben verwerfen?“ (§ 6) | „Weiter bearbeiten“ | D7 |
| Erfolg | Request 2xx | Ebene geschlossen, Liste mit Statuszeile „Beobachtung gespeichert.“ (bzw. Detail mit „Änderungen gespeichert.“) | „Beobachtung erfassen“ (bzw. „Bearbeiten“) | D1 |

---

## 4. Ansicht 2 – Liste der Beobachtungen

### 4.1 Aufbau (mobil, 360 px)

```
SCOUTING                                  11 px, Versalien, #2f5a45
Beobachtungen                             Barlow Condensed 28 px
Halte fest, was dir am Mannschafts-       13 px, #465a4d
verhalten aufgefallen ist.
[ +  Beobachtung erfassen              ]   48 px, volle Breite
[ 🔍 Freitext durchsuchen            ✕ ]   48 px
[ Alle Gegner                        ▾ ]   48 px
7 Beobachtungen                            13 px / 600 + Zähler
──────────────────────────────────────────
Heute · Freitag, 18. Dezember 2026  (2)
┌────────────────────────────────────┐
│ SV Musterbach                       │  12,5 px / 600
│ Erste Halbzeit: Die Mannschaft hat │  14,5 px / 1,45, 3 Zeilen
│ hoch gepresst und den Gegner zu …  │  ›
└────────────────────────────────────┘
┌────────────────────────────────────┐ … zweiter Eintrag desselben Tages
Montag, 14. Dezember 2026  (1)
┌────────────────────────────────────┐ …
…
└────────────────────────────────────┘
[ Training  Termine  Social  Scouting  Taktik ]   AppShell, 66 px
```

Der Eyebrow „Scouting“ wird aus den Mockups übernommen (er benennt das Modul in allen drei Ebenen); die Termine-Seite hat keinen, das Raster bleibt identisch.

### 4.2 Kopf, Suche, Filter, Zähler

| Element | Verhalten |
|---|---|
| Kopf-Button „Beobachtung erfassen“ | Immer sichtbar, außer die Liste ist ganz leer (`total = 0`): dann gibt es nur den Button im leeren Zustand, damit nicht zwei gleichwertige Startpunkte konkurrieren. Auf Desktop rechts neben dem Titel, mobil volle Breite. |
| Suche | `<input type="search">` mit Lupe links, Platzhalter „Freitext durchsuchen“, `aria-label` gleichlautend, `enterkeyhint="search"`, `autocomplete="off"`. Bei Inhalt: Löschen-Button (X) rechts, 40 × 40 px Trefferfläche, `aria-label="Suche leeren"`. |
| Gegner-Filter | Natives `<select>` mit `aria-label="Nach Gegner filtern"`, erste Option „Alle Gegner“, danach die Gegnerliste aus der Antwort, alphabetisch. Ist ein Gegner gewählt, bekommt das Feld einen dunkelgrünen 2-px-Rand (`.is-set`) und bleibt dadurch auch ohne Blick ins Feld erkennbar. |
| Zählerzeile | Ohne Filter: „7 Beobachtungen“ (Singular „1 Beobachtung“). Mit Suche und/oder Filter: „2 von 7 Beobachtungen“ und rechts der Link-Button „Filter zurücksetzen“ (44 px hoch). Bei 0 Treffern: „0 von 7 Beobachtungen“ + Link. |
| Steuerleiste während des Ladens | nicht vorhanden (Skelett statt Feldern, D8). Nach Fehler oder im leeren Zustand ebenfalls nicht. |

### 4.3 Sortierung, Gruppierung, Karte

- **Sortierung:** `datum` absteigend, innerhalb eines Tages `erstellt_am` absteigend (der zuletzt erfasste Eintrag steht oben). Der Server liefert so; die UI sortiert nicht nach.
- **Gruppierung nach Tag:** Ein Tageskopf pro Datum, Text „Heute · Freitag, 18. Dezember 2026“, „Gestern · …“ (nur wenn passend) bzw. „Montag, 14. Dezember 2026“; 13 px / 600 in `#2f5a45`; dahinter die Anzahl als kleine Pill (19 px hoch, `--secondary`). „Heute“/„Gestern“ werden beim Rendern aus dem lokalen Datum berechnet.
- **Karte:** `<button type="button">` über die volle Breite, weiß, Rahmen `--border`, Radius 12 px, Padding 11/8/11/14 px, Abstand 8 px, Innenaufbau zweizeilig:
  - Gegnerzeile (nur wenn `gegner` gesetzt): 12,5 px / 600, `#2f5a45`, eine Zeile, `text-overflow: ellipsis`.
  - Freitext-Auszug: 14,5 px / 1,45, `#23382c`, auf 3 Zeilen gekürzt (`-webkit-line-clamp: 3`; Desktop 4 Zeilen). Fehlt der Freitext: „Kein Freitext“ in `--muted-foreground`, kursiv. Fehlt der Gegner: keine Gegnerzeile, keine Ersatzzeile.
  - Chevron rechts, 18 px, `#6f8172`, dekorativ.
  - Trefferfläche: ganze Karte, gemessene Höhe 106 px bei drei Zeilen (Minimum 64 px).
  - Hover: Rahmen `--input`, Fläche `#f7f9f5`; Fokus: 3-px-Ring `--ring/40`; aktiv: Fläche `--secondary`.
- **Desktop:** Zwei Karten je Zeile (`grid-template-columns: repeat(2, minmax(0,1fr))`, Spaltenabstand 14 px, Zeilenabstand 8 px). Der Tageskopf steht über beiden Spalten. Tage mit nur einem Eintrag lassen die rechte Spalte frei – die Reihenfolge bleibt chronologisch von oben nach unten.

### 4.4 Regeln für Suche und Filter

1. **Suchfeld:** getrimmt; gesucht wird ab 2 Zeichen (case-insensitive Teilstring im **Freitext**, nicht im Gegner, nicht im Datum). Bei genau 1 Zeichen wird nicht gesucht: Hinweis unter dem Feld „Suche beginnt ab 2 Zeichen. Noch 1 Zeichen.“, die Liste zeigt weiter alle Einträge (ein aktiver Gegner-Filter wirkt weiter). Der Hinweis hat `id="suche-hinweis"`, das Feld `aria-describedby`.
2. **Debounce 250 ms**, danach `GET /api/observations?q=…&gegner=…`. Jede Anfrage bekommt eine laufende Nummer (oder `AbortController`); nur die Antwort der jüngsten Anfrage wird übernommen. Kein Flackern alter Ergebnisse.
3. **UND-Verknüpfung:** `q` und `gegner` werden immer gemeinsam gesendet. Leeres `q` und `gegner = alle` → `total`-Liste.
4. **Auszug ab dem ersten Treffer:** Ist `q` gesetzt und liegt der erste Treffer im Freitext nach Zeichen 100, beginnt der Auszug 58 Zeichen davor (auf ein Wortende gerundet) und startet mit „… “. Sonst beginnt er am Textanfang. Der Auszug wird im Client aus dem vollständigen `freitext` berechnet (die Liste liefert den vollen Text, max. 2.000 Zeichen), damit die Karte ohne zweiten Request vollständig ist.
5. **Markierung:** Alle Vorkommen von `q` im Auszug (case-insensitive) stehen in `<mark>` mit Fläche `#d9f0a3`, Textfarbe bleibt `#23382c` (Kontrast 10,1:1). Kein Treffer-Text in der Gegnerzeile.
6. **Zurücksetzen:** „Filter zurücksetzen“ und „Suche und Filter zurücksetzen“ (keine Treffer) leeren `q` und `gegner` und setzen den Fokus auf das Suchfeld. Die Suche wird sofort ausgeführt, nicht erst nach Debounce.
7. **Gegnerliste:** kommt als `opponents` in jeder Listen-Antwort (siehe § 10.2) und speist Filter-Auswahl und `datalist`. Fällt der aktive Filtergegner weg (letzter Eintrag gelöscht/umbenannt), springt der Filter auf „Alle Gegner“.
8. **Nach dem Anlegen:** `q` und `gegner` werden geleert, die Liste neu geladen (der neue Eintrag steht in der Gruppe „Heute“ und wird 4 s grün umrandet). Nach Bearbeiten/Löschen bleiben Suche und Filter stehen; die Liste wird neu geladen.

### 4.5 Zustände der Liste

| Zustand | Auslöser | Darstellung | Mockup |
|---|---|---|---|
| Gefüllt | mind. 1 Eintrag | Kopf mit Button, Suche, Filter, Zähler „7 Beobachtungen“, Tagesgruppen, Karten, Bottom-Navigation | B1 |
| Gefiltert | Suche und/oder Gegner aktiv, Treffer vorhanden | Suchfeld mit X, Auswahl `is-set`, „2 von 7 Beobachtungen“ + „Filter zurücksetzen“, nur passende Tagesgruppen, Treffer markiert, Auszug ggf. verschoben | B2 |
| Leer | `total = 0` | Kopf ohne Button, kein Suchfeld, kein Filter, kein Zähler. Karte: Buch-Icon, „Noch keine Beobachtungen“, „Halte fest, was dir am Mannschaftsverhalten aufgefallen ist. Datum genügt, Gegner und Freitext sind optional.“, Button „Erste Beobachtung erfassen“ | B3 |
| Keine Treffer | `total > 0`, `matched = 0` | Suchfeld und Filter bleiben stehen, Zähler „0 von 7 Beobachtungen“ + „Filter zurücksetzen“; gestrichelte Karte: Lupe, „Keine Treffer“, Text „Für „{q}“ und den Gegner „{gegner}“ gibt es keine Beobachtung.“ (bzw. nur eines von beidem), Button „Suche und Filter zurücksetzen“ | D2 |
| Suche zu kurz | `q.length = 1` | Hinweis unter dem Suchfeld, Liste ungefiltert, Zähler wie ohne Suche | D3 |
| Lädt | erste Anfrage oder Neuladen ohne vorhandene Daten | Kopf mit Button, Statuszeile „Beobachtungen werden geladen …“ (`role="status"`), drei Skelettkarten (Titelbalken + zwei Textbalken), keine Steuerleiste, kein Layoutsprung | D8 |
| Fehler | Liste nicht ladbar (Netz, 5xx, 403) | Kopf mit Button, Fehlerkasten „Die Beobachtungen konnten nicht geladen werden.“ / „Prüfe die Verbindung und versuche es erneut. Deine gespeicherten Einträge bleiben erhalten.“, Button „Erneut versuchen“; keine Steuerleiste | D6 |
| Nach dem Speichern | Erfolg aus Erfassen | wie Gefüllt, zusätzlich Statuszeile „Beobachtung gespeichert.“ (grün, `role="status"`, 4 s), erster Eintrag grün umrandet (4 s) | D1 |
| Nach dem Löschen | Erfolg aus dem Detail | Liste (Filter bleiben), Statuszeile „Beobachtung gelöscht.“ (4 s); war es der letzte Eintrag: Leer-Zustand | – |

---

## 5. Detail, Bearbeiten, Löschen

### 5.1 Detail

```
‹ Beobachtungen
BEOBACHTUNG                                 11 px, Versalien
Freitag, 18. Dezember 2026                  Barlow Condensed 30 px
GEGNER
SV Musterbach                               16 px / 600
FREITEXT
Erste Halbzeit: Die Mannschaft hat hoch …  16 px / 1,6, vollständig
…
Erfasst am 18.12.2026, 21:20 Uhr            12 px, muted
Geändert am 19.12.2026, 08:05 Uhr           (nur wenn geaendert_am gesetzt)
───────────────────────────────────────────
[ ✎ Bearbeiten ]                    [ 🗑 ]   52 px, Fußleiste über der Navigation
[ Training  Termine  Social  Scouting  Taktik ]
```

- Datum als Überschrift (Wochentag + Datum, lokal formatiert), darunter die Blöcke „Gegner“ und „Freitext“ mit Kleinlabel (11 px, Versalien, `letter-spacing .12em`, `#2f5a45`).
- Fehlt der Gegner: „Kein Gegner angegeben“ (kursiv, `--muted-foreground`). Fehlt der Freitext: „Kein Freitext erfasst.“
- Zeitzeilen aus `erstellt_am` / `geaendert_am`: `dd.MM.yyyy, HH:mm Uhr` in lokaler Zeit; die zweite Zeile nur, wenn sich der Eintrag nach dem Anlegen geändert hat. Ein Verfassername wird im Prototyp nicht angezeigt (kein Personenbezug nötig; `erstellt_von` bleibt reine Rechte-Info).
- Fußleiste: „Bearbeiten“ primär (`flex: 1`) mit Stift-Icon; Papierkorb als Icon-Button 52 × 52 px, `aria-label="Beobachtung löschen"`, Rahmen `--input`, Icon `#9a2216`. Löschen ist bewusst nicht rot gefüllt, damit es nicht mit „Bearbeiten“ konkurriert; die Zerstörung passiert erst im Bestätigungsschritt.
- Die Bottom-Navigation bleibt sichtbar. Nach dem Bearbeiten erscheint im Detail für 4 s „Änderungen gespeichert.“ (`role="status"`).
- Desktop (≥ 1024 px): derselbe Inhalt als Dialog, `max-width: 640px`, Schließen-Button oben rechts.

### 5.2 Bearbeiten

Gleiche Komponente wie Erfassen, vorbefüllt mit den geladenen Werten.

| Element | Wert |
|---|---|
| Zurück-Link | „Beobachtung“ (führt zurück ins Detail, nicht in die Liste) |
| Titel | „Beobachtung bearbeiten“ |
| Lead | „Datum ist Pflicht. Gegner und Freitext kannst du leer lassen.“ |
| Speichern-Button | „Änderungen speichern“ (ohne Icon), `PATCH /api/observations/:id` |
| Abbrechen / Zurück / `Esc` / System-Zurück | nur bei geänderten Werten Rückfrage, sonst zurück ins Detail |
| Erfolg | zurück ins Detail (aktualisiert), Statuszeile „Änderungen gespeichert.“ |
| Datenschutz-Hinweis | wie beim Anlegen, immer sichtbar |

„Geändert“ heißt: mindestens eines der drei Felder weicht vom geladenen Stand ab (Vergleich der getrimmten Werte).

### 5.3 Löschen bestätigen

Bottom-Sheet (mobil) bzw. Dialog 420 px (Desktop), `role="alertdialog"`, `aria-modal="true"`, `aria-labelledby` auf die Überschrift.

```
┌───────────────────────────────────────┐
│              ▔▔▔▔                     │  Griff 36 × 4 px
│ Beobachtung löschen?                  │  Barlow Condensed 23 px
│ Die Beobachtung vom Freitag, 18.      │
│ Dezember 2026 (Gegner: SV Musterbach) │
│ wird endgültig gelöscht. Das lässt    │
│ sich nicht rückgängig machen.         │
│ [ Beobachtung löschen ]               │  rot, 52 px, oben
│         Behalten                      │  Ghost-Text, 52 px
└───────────────────────────────────────┘
```

- Der Satz nennt Datum (mit Wochentag) und, falls vorhanden, den Gegner, damit der richtige Eintrag gemeint ist. Ohne Gegner: „Die Beobachtung vom {Datum} wird endgültig gelöscht. Das lässt sich nicht rückgängig machen.“
- Reihenfolge: destruktive Aktion oben, „Behalten“ darunter; Fokus beim Öffnen auf „Behalten“ (die sichere Wahl), nicht auf „Löschen“.
- Tipp auf den dunklen Rand, „Behalten“ oder `Esc` schließt ohne Wirkung; Fokus zurück auf den Papierkorb.
- „Beobachtung löschen“ sendet `DELETE /api/observations/:id`. Erfolg: Sheet und Detail zu, Liste mit Statuszeile „Beobachtung gelöscht.“, Fokus auf „Beobachtung erfassen“ (oder die erste Karte).
- Fehler: Sheet bleibt offen, über den Buttons erscheint „Löschen hat nicht geklappt.“ / „Die Verbindung zum Server wurde unterbrochen. Die Beobachtung ist noch da – versuche es erneut.“, Button wieder aktiv.

---

## 6. Rückfrage bei ungespeicherten Eingaben

Bottom-Sheet, `role="alertdialog"`:

```
Eingaben verwerfen?
Diese Beobachtung ist noch nicht gespeichert. Wenn du jetzt zurückgehst,
sind deine Angaben weg.
[ Weiter bearbeiten ]        primär, 52 px
   Eingaben verwerfen         destruktiver Text-Button, 52 px
```

- Auslöser: „Abbrechen“, Zurück-Link, System-Zurück, `Esc` – aber nur, wenn die Eingaben vom Ausgangszustand abweichen. Ohne Änderung wird direkt geschlossen, ohne Sheet.
- „Weiter bearbeiten“ schließt das Sheet und setzt den Fokus zurück ins zuletzt bearbeitete Feld. „Eingaben verwerfen“ schließt die Ebene; die Liste bleibt, wie sie war.
- Fokus beim Öffnen auf „Weiter bearbeiten“. Rand-Tipp und `Esc` bedeuten „Weiter bearbeiten“.
- Im Sheet trägt der Primary-Button den sicheren Weg (im Lösch-Sheet ist es umgekehrt, weil dort die destruktive Aktion die einzige ist, die der Nutzer erreichen will).

---

## 7. Texte (Microcopy)

Alle Texte stehen im Entwurf wörtlich. `{…}` sind Laufzeitwerte.

### Liste

| Stelle | Text |
|---|---|
| Eyebrow / Titel / Lead | „Scouting“ · „Beobachtungen“ · „Halte fest, was dir am Mannschaftsverhalten aufgefallen ist.“ |
| Kopf-Button | „Beobachtung erfassen“ |
| Suche | Platzhalter und `aria-label`: „Freitext durchsuchen“; Löschen-Button: `aria-label` „Suche leeren“ |
| Filter | `aria-label` „Nach Gegner filtern“; erste Option „Alle Gegner“ |
| Zähler | „{n} Beobachtungen“ (n = 1: „1 Beobachtung“) · „{matched} von {total} Beobachtungen“ |
| Zurücksetzen | „Filter zurücksetzen“ · „Suche und Filter zurücksetzen“ |
| Suche zu kurz | „Suche beginnt ab 2 Zeichen. Noch 1 Zeichen.“ |
| Leer | „Noch keine Beobachtungen“ · „Halte fest, was dir am Mannschaftsverhalten aufgefallen ist. Datum genügt, Gegner und Freitext sind optional.“ · Button „Erste Beobachtung erfassen“ |
| Keine Treffer | „Keine Treffer“ · „Für „{q}“ und den Gegner „{gegner}“ gibt es keine Beobachtung.“ · nur Suche: „Für „{q}“ gibt es keine Beobachtung.“ · nur Filter: „Für den Gegner „{gegner}“ gibt es keine Beobachtung.“ |
| Lädt | „Beobachtungen werden geladen …“ |
| Ladefehler | „Die Beobachtungen konnten nicht geladen werden.“ · „Prüfe die Verbindung und versuche es erneut. Deine gespeicherten Einträge bleiben erhalten.“ · Button „Erneut versuchen“ |
| Nach Speichern / Löschen | „Beobachtung gespeichert.“ · „Beobachtung gelöscht.“ |
| Karte ohne Freitext | „Kein Freitext“ |

### Erfassen und Bearbeiten

| Stelle | Text |
|---|---|
| Zurück | „Beobachtungen“ (Erfassen) · „Beobachtung“ (Bearbeiten) |
| Titel | „Beobachtung erfassen“ · „Beobachtung bearbeiten“ |
| Lead | „Datum ist mit heute vorbelegt. Gegner und Freitext sind optional.“ · „Datum ist Pflicht. Gegner und Freitext kannst du leer lassen.“ |
| Labels | „Datum“ (+ Sternchen) · „Gegner (optional)“ · „Freitext (optional)“ |
| Datum-Hinweis | „Pflichtfeld, vorbelegt mit heute.“ |
| Datum-Fehler | „Bitte ein Datum wählen.“ |
| Gegner | Platzhalter „z. B. SV Musterbach“ · Hinweis „Höchstens 80 Zeichen. Vorschläge kommen aus früheren Beobachtungen.“ |
| Freitext | Platzhalter „Was ist dir aufgefallen? z. B. Aufbau, Pressing, Standards, Reaktion nach Rückstand.“ |
| Datenschutz-Hinweis | „Keine sensiblen personenbezogenen Angaben eintragen.“ · „Beschreibe das Verhalten der Mannschaft, nicht einzelne Personen.“ |
| Zähler | „{n} / 2.000 Zeichen“ · Warnung ab 1.800: „Noch {2000−n} Zeichen frei.“ · Fehler: „Bitte kürze den Freitext um {n−2000} Zeichen (höchstens 2.000 Zeichen).“ |
| Buttons | „Abbrechen“ · „Speichern“ · „Änderungen speichern“ · beim Speichern „Speichert …“ |
| Serverfehler | „Speichern hat nicht geklappt.“ · „Die Verbindung zum Server wurde unterbrochen. Deine Angaben bleiben erhalten – versuche es gleich noch einmal.“ |
| Validierungsfehler ohne Feld | „Der Eintrag wurde nicht gespeichert.“ · „Prüfe deine Angaben und versuche es erneut.“ |
| Eingaben verwerfen | „Eingaben verwerfen?“ · „Diese Beobachtung ist noch nicht gespeichert. Wenn du jetzt zurückgehst, sind deine Angaben weg.“ · „Weiter bearbeiten“ · „Eingaben verwerfen“ |

### Detail und Löschen

| Stelle | Text |
|---|---|
| Zurück / Eyebrow | „Beobachtungen“ · „Beobachtung“ |
| Blocklabels | „Gegner“ · „Freitext“ |
| Fehlende Werte | „Kein Gegner angegeben“ · „Kein Freitext erfasst.“ |
| Zeitzeilen | „Erfasst am {dd.MM.yyyy, HH:mm} Uhr“ · „Geändert am {dd.MM.yyyy, HH:mm} Uhr“ |
| Aktionen | „Bearbeiten“ · `aria-label` „Beobachtung löschen“ |
| Nach Bearbeiten | „Änderungen gespeichert.“ |
| Löschen bestätigen | „Beobachtung löschen?“ · „Die Beobachtung vom {Wochentag, Datum} (Gegner: {Gegner}) wird endgültig gelöscht. Das lässt sich nicht rückgängig machen.“ · ohne Gegner: „Die Beobachtung vom {Wochentag, Datum} wird endgültig gelöscht. Das lässt sich nicht rückgängig machen.“ · „Beobachtung löschen“ · „Behalten“ |
| Löschfehler | „Löschen hat nicht geklappt.“ · „Die Verbindung zum Server wurde unterbrochen. Die Beobachtung ist noch da – versuche es erneut.“ |

Anführungszeichen in Texten sind deutsche Anführungszeichen („…“), Auslassungspunkte ein Zeichen (…), kein Leerzeichen vor Satzzeichen. Zahlen mit Punkt als Tausendertrenner.

---

## 8. Gestaltung

### 8.1 Farben

Alle Markenfarben stammen aus `src/index.css`. Für Zustände kommen wenige Abstufungen dazu (Tints der vorhandenen Grün-/Rotfamilie); sie sind hier vollständig aufgeführt, damit nichts erfunden wird.

| Rolle | Wert | Text darauf | Kontrast | Herkunft |
|---|---|---|---|---|
| Grundfläche | `#f1f3ee` | `#14251b` | 14,35:1 | `--background` |
| Karte, Leisten, Eingaben | `#ffffff` | `#14251b` | 16,03:1 | `--card` |
| Primärfläche (Buttons, aktive Auswahl) | `#0f3b26` | `#ffffff` | 12,55:1 | `--primary` |
| Sekundärfläche (Hinweis, Pills, Skelett-Träger) | `#e4ebe1` | `#1b3526` | 10,90:1 | `--secondary` |
| Hinweis-Rahmen | `#ccd8c8` | – | – | Abstufung |
| Kartentext (Auszug) | `#23382c` | auf Weiß | 12,55:1 | Abstufung |
| Detail-Fließtext | `#1c2f24` | auf Grund | 12,69:1 | Abstufung |
| Kleinlabel, Eyebrow, Tageskopf, Gegnerzeile | `#2f5a45` | auf Weiß 7,87:1 · auf Grund 7,04:1 · auf `#e4ebe1` 6,47:1 | | Abstufung |
| Lead, Hilfstexte, Hinweis-Unterzeile | `#465a4d` | auf Grund 6,64:1 · auf Weiß 7,42:1 · auf `#e4ebe1` 6,10:1 | | `--muted-foreground`-Familie |
| Sekundärtext | `#58685e` | auf Weiß 5,90:1 · auf Grund 5,28:1 | | `--muted-foreground` |
| Platzhalter | `#647568` | auf Weiß | 4,90:1 | wie Spieltagsbeitrag |
| Icons in Eingaben/Hinweis | `#4a5d50` | auf Weiß | 7,06:1 | wie Spieltagsbeitrag |
| Chevron (dekorativ) | `#6f8172` | auf Weiß | 4,15:1 | Abstufung |
| Eingabe-Rahmen | `#7a8b75` | auf Weiß 3,63:1 · auf Grund 3,25:1 | ≥ 3:1 | `--input` |
| Fehlertext | `#9a2216` | auf Grund 7,19:1 · auf Weiß 8,03:1 · auf `#fbece9` 6,99:1 | | wie Spieltagsbeitrag |
| Fehlerfläche / Rahmen / Kasten-Text | `#fbece9` / `#e0b3ac` / `#7d1c13` (fett), `#6e2a22` (Unterzeile) | 8,93:1 · 9,06:1 | | wie Spieltagsbeitrag |
| Destruktiv | `#b42318` | Weiß darauf 6,57:1 | | `--destructive` |
| Erfolgsfläche / Rahmen / Text / Icon | `#eef7dd` / `#b7d98a` / `#1f3810` / `#2f6b1f` | 11,64:1 · Icon 5,85:1 | | neu für diesen Entwurf |
| Warnung Zähler | `#8a5200` auf Grund 5,72:1, auf `#fdf3e1` 5,80:1 | | | wie Spieltagsbeitrag |
| Markierung | `#d9f0a3` | `#23382c` | 10,12:1 | Tint von `--accent`/`--brand-lime` |
| Skelett | `#dde4da` | – | – | Abstufung |
| Sidebar / aktiv | `#0b2a1c` / `#143b29`, Text `#ffffff`, Icon `#c6f24e`, inaktive Beschriftung 62 % Weiß (gemischt `#98a79d`) 6,13:1 | | | `--sidebar*` |

### 8.2 Typografie

Keine neue Schrift. Barlow (Fließtext) und Barlow Condensed (Überschriften, Zahlenanzeigen).

| Element | Größe / Gewicht / Zeilenhöhe |
|---|---|
| Seiten- und Ebenentitel | Barlow Condensed 27 px (mobil Ebene), 28 px (Liste mobil), 30 px (Detail-Datum), 42 px (Desktop-Titel), 600, `line-height 1.04` |
| Tageskopf, Abschnittstitel auf dem Board | Barlow Condensed 21–26 px, 600 |
| Lead | 13–13,5 px, 400, 1,45, `#465a4d` |
| Label | 14 px, 600, 1,3 |
| Eingaben | 16 px, 400 (Gegner 500), 1,4 |
| Karten-Gegner | 12,5 px, 600, `letter-spacing .015em`, `#2f5a45` |
| Karten-Auszug | 14,5 px, 400, 1,45 (Desktop 15 px, 4 Zeilen) |
| Detailtext | 16 px, 1,6 |
| Kleinlabel | 11 px, 600, Versalien, `letter-spacing .12em` |
| Zähler, Hinweise | 12 px, `tabular-nums` |
| Fehlermeldung | 13 px, 600 (Serverfehler: 13,5 px fett + 12,5 px Unterzeile) |

### 8.3 Abstände und Maße (mobil, gemessen an 360 px; Inhalt 326 px im Mockup, 328 px in der App)

| Element | Wert |
|---|---|
| Seitenrand | 16 px |
| Kopf → Inhalt | 6 px oben, 14–16 px unten |
| Abstand zwischen Feldern | 18 px |
| Label → Kontrolle | 6 px |
| Eingabefeld | 48 px hoch, Radius 10 px, Padding 12 px (mit Icon rechts 42 px) |
| Textarea | min. 148 px, max. 320 px, Padding 11/12 px |
| Hinweisblock | Padding 10/12 px, Radius 10 px, Icon 18 px, Abstand zum Textfeld 8 px (gemessene Höhe 95 px bei zwei Zeilen) |
| Zähler | 6 px unter dem Feld, 12 px Schrift |
| Fehlermeldung | 6 px unter dem Feld, Icon 16 px, Gap 6 px |
| Primärbutton Kopf | 48 px hoch, Radius 10 px, 15 px / 600, volle Breite |
| Speichern-Leiste | Padding 10/16 px, Gap 8 px, Buttons 52 px; „Abbrechen“ 102 px, „Speichern“ 216 px (Rest) |
| Suche / Filter | 48 px hoch, Abstand 10 px zueinander und zum Zähler |
| Zählerzeile | 44 px Mindesthöhe, Link-Button 44 px Trefferfläche |
| Tageskopf | 19 px hoch (Text + Pill), 7 px Abstand zur ersten Karte, Abstand zur nächsten Gruppe 14 px |
| Karte | Padding 11/8/11/14 px, Radius 12 px, 8 px Abstand, Chevron 18 px |
| Leere Zustände | Padding 26/18/22 px, Radius 14 px, Icon-Kreis 48 px, Button volle Breite |
| Bottom-Navigation | wie AppShell, ca. 66 px + `env(safe-area-inset-bottom)` |
| Bottom-Sheet | Radius 20 px oben, Padding 16 px unten + Safe-Area, Buttons 52 px |
| Detail | Datum 30 px, Blöcke 16 px Abstand, Zeitzeilen 12 px |
| Detail-Fußleiste | Padding 10/16/12 px, „Bearbeiten“ `flex: 1`, Papierkorb 52 × 52 px |
| Radius | 10 px Eingaben/Buttons, 12 px Karten, 14 px Leer-Karten, 20–30 px Ebenen/Telefon |

Desktop: Kartenraster mit 14 px Spaltenabstand, Seitenränder aus der AppShell (`lg:px-10`), Dialog 560/640/420 px, Overlay `rgba(8,38,26,.48)`.

---

## 9. Barrierefreiheit und mobile Bedienung

- **Rollen:** Vollbild-Ebenen und Dialoge `role="dialog"` + `aria-modal="true"` + `aria-labelledby` auf den Titel; Bestätigungen `role="alertdialog"`. Fokusfalle in Ebenen und Sheets, Fokus kehrt beim Schließen an den Auslöser zurück.
- **Fokusführung:** Beim Öffnen mobil auf die Überschrift (`tabindex="-1"`), Desktop auf das Datum. Nach „Speichern“ in der Liste auf „Beobachtung erfassen“ (bzw. „Bearbeiten“ im Detail). Nach „Filter zurücksetzen“ ins Suchfeld. Nach „Weiter bearbeiten“ ins zuletzt bearbeitete Feld. Beim Lösch-Sheet auf „Behalten“, beim Verwerfen-Sheet auf „Weiter bearbeiten“.
- **Fehler:** `aria-invalid="true"` am Feld, `aria-describedby` verweist auf Meldung, Hinweis und Zähler; Meldung mit `role="alert"`. Fehler stehen immer als Text + Icon, nie nur als Farbe.
- **Live-Meldungen:** Ergebniszähler `aria-live="polite"`; Statuszeilen („Beobachtung gespeichert.“, „Änderungen gespeichert.“, „Beobachtung gelöscht.“, „Beobachtungen werden geladen …“) `role="status"`; Fehlerkästen `role="alert"`.
- **Tastatur:** `Esc` schließt Ebene oder Sheet (mit Rückfrage, wenn geändert). Enter in „Datum“/„Gegner“ springt weiter, löst kein Absenden aus. Alle Aktionen sind mit Tab erreichbar; die Karte ist ein `<button>`, kein `div` mit `onClick`.
- **Trefferflächen:** mindestens 44 × 44 px (Feldhöhe 48, Buttons 48/52, Zurück-Link 44, Icon-Buttons 52, Karte 64+; der Zurücksetzen-Link hat 44 px Höhe). Die sichtbare Feldhöhe ist zugleich die Trefferfläche.
- **Kontrast:** 38 gemessene Paare erfüllen 4,5:1 (Text) bzw. 3:1 (Rahmen, Fokus, Icons); Werte in § 8.1. Gesperrte Felder während „Speichert …“ sind von der Anforderung ausgenommen.
- **Kein Farbkanal allein:** gewählter Filter trägt Rahmen + Schriftstärke + Wert; Fehler tragen Icon und Text; Treffer tragen zusätzlich den verschobenen Auszug.
- **Bewegung:** nur der Spinner. Bei `prefers-reduced-motion: reduce` wird die Rotation abgeschaltet, der Button zeigt weiter „Speichert …“.
- **Zoom und schmale Geräte:** kein `maximum-scale`, Eingaben 16 px, damit iOS nicht zoomt. Die Telefonrahmen wurden auf 320 px verengt geprüft: kein horizontales Scrollen, kein Umbruch in den Aktionsbuttons („Änderungen speichern“ passt in 176 px). Alle Maße sind in px, keine festen Breiten.
- **Tastaturbelegung der Eingaben:** Datum `inputmode` nativ (Picker), Gegner `autocapitalize="words"`, `autocomplete="off"`, Freitext normale Groß-/Kleinschreibung; `enterkeyhint="next"` (Gegner) bzw. `"search"` (Suche).
- **Safe Areas:** Speichern-Leiste, Sheets und Detail-Fußleiste berücksichtigen `env(safe-area-inset-bottom)`; die AppShell-Navigation macht das bereits.
- **Längere Inhalte:** Freitext bleibt vollständig lesbar (Detail ohne Kürzung); in der Karte ist die Kürzung sichtbar durch das Auslassungszeichen der Line-Clamp.
- **Sprache:** `<html lang="de">`; `lang="de-DE"` am Datumsfeld; Zahlen- und Datumsformate über `Intl.DateTimeFormat('de-DE')` bzw. feste Formatierer, nicht über `toLocaleString()` ohne Locale.

---

## 10. Datenvertrag

Die Ansicht braucht folgende Felder (Vorschlag; Namen gemäß Aufgabenbeschreibung t_7fd26e66: `datum`, `gegner`, `freitext`, `erstellt_am`, `geaendert_am`).

### 10.1 Datensatz

| Feld | Typ | Hinweise |
|---|---|---|
| `id` | string (UUID) | |
| `datum` | string `YYYY-MM-DD` | Pflicht, Kalendertag ohne Zeitzone |
| `gegner` | string \| null | optional, max. 80 Zeichen, getrimmt |
| `freitext` | string \| null | optional, max. 2.000 Zeichen, getrimmt, Zeilenumbrüche erhalten |
| `erstellt_am` | ISO-8601 (UTC) | vom Server gesetzt, für Sortierung innerhalb eines Tages und Zeitzeile |
| `geaendert_am` | ISO-8601 \| null | vom Server gesetzt bei `PATCH` |

`erstellt_von`, Löschfrist und Rechteprüfung kommen aus der Datenmodell-Spezifikation und werden in der UI nicht angezeigt.

### 10.2 Endpunkte (Erwartung der Ansicht)

| Methode / Pfad | Zweck | Anfrage | Antwort |
|---|---|---|---|
| `GET /api/observations?q=&gegner=` | Liste, gefiltert, sortiert | `q`: Suchtext (getrimmt, ab 2 Zeichen; kürzer wird ignoriert), `gegner`: exakter Gegnerwert; beide optional, UND | `{ items: [Beobachtung…], matched: number, total: number, opponents: string[] }` |
| `POST /api/observations` | Anlegen | `{ datum, gegner, freitext }` | `201 { item }` |
| `PATCH /api/observations/:id` | Bearbeiten | `{ datum, gegner, freitext }` (alle drei, leere Werte als `null`) | `200 { item }` |
| `DELETE /api/observations/:id` | Löschen | – | `204` |

- `items` ist sortiert: `datum` absteigend, dann `erstellt_am` absteigend. Enthält den vollständigen `freitext` (die Karte berechnet den Auszug im Client).
- `matched` = Anzahl nach Suche/Filter, `total` = Anzahl aller Beobachtungen der Arbeitsfläche, `opponents` = alle vorkommenden Gegner (nicht leer), alphabetisch nach `localeCompare('de')`. Kommt `opponents` nicht mit, kann die UI sie aus der ungefilterten Antwort bilden; `total`/`matched` wären dann aus `items.length` nicht bestimmbar – deshalb gehören beide Zahlen in die Antwort.
- Fehler: `401` behandelt die AppShell (Sitzung abgelaufen). `403` und `404` zeigt die UI als Fehlerkasten der Liste („Die Beobachtungen konnten nicht geladen werden.“), `404` beim Löschen/Ändern als „Löschen hat nicht geklappt.“ bzw. Serverfehler im Formular.
- Validierungsfehler: `422 { error: { code, field?, excess? } }`. Codes: `DATE_REQUIRED`, `DATE_INVALID` (→ „Bitte ein Datum wählen.“, Feld `datum`), `TEXT_TOO_LONG` mit `excess` (→ Meldung mit der Zahl, Feld `freitext`), `OPPONENT_TOO_LONG` (→ „Der Gegner darf höchstens 80 Zeichen lang sein.“, Feld `gegner`). Unbekannte Codes → Kasten „Der Eintrag wurde nicht gespeichert.“ / „Prüfe deine Angaben und versuche es erneut.“
- Netzwerkfehler und `5xx` → Serverfehler-Kasten mit „Speichern hat nicht geklappt.“ (Texte in § 7).
- Server validiert dieselben Grenzen wie die UI: Datum vorhanden und gültig, `gegner` ≤ 80, `freitext` ≤ 2.000, nach dem Trimmen. Der Server darf nicht auf `maxlength` im Browser vertrauen.

---

## 11. Umsetzungshinweise

### 11.1 Komponenten (Vorschlag, an die vorhandene Struktur angelehnt)

| Teil | Aufgabe |
|---|---|
| `Scouting.jsx` (Seite in `App.jsx` statt `ComingSoon`) | Zustand der Liste: `q`, `gegner`, `items`, `matched`, `total`, `opponents`, `status` (idle/loading/error), offene Ebene `{mode: 'list' \| 'create' \| 'detail' \| 'edit', id?}` |
| `ObservationForm` | Inhalt der Ebenen Erfassen/Bearbeiten, kontrollierte Felder, Validierung, Zähler, Datenschutz-Hinweis, Fehlerkästen |
| `ObservationList` + `ObservationCard` | Gruppen, Karten, Auszug, Markierung |
| `ObservationDetail` | Detailblöcke, Zeitzeilen, Fußleiste |
| `ConfirmSheet` | ein Sheet für „Löschen“ und „Verwerfen“, `tone="danger" \| "safe"` |
| `useObservations` | Laden, Nachladen, Fehler, laufende Nummer gegen veraltete Antworten |

Vorhandene Bausteine nutzen: `Button`, `Input`, `Textarea`, `Label`, `NativeSelect`, `Dialog` (Desktop) aus `components/ui`. Die Formular- und Listenoptik der Mockups ist mit Tokens der App gebaut und lässt sich als Tailwind-Klassen abbilden; `scouting.css` ist nur die Mockup-Vorlage, keine Datei für die App.

### 11.2 Verhalten im Detail

- **Anfragen:** Suchanfragen 250 ms nach dem letzten Tastendruck; Gegner-Filter sofort. Jede Anfrage inkrementiert einen Zähler; Antworten mit älterem Zähler werden verworfen. Laufende Anfrage beim Unmount abbrechen.
- **Laden:** Beim ersten Laden Skelett; beim Nachladen nach Filterwechsel bleiben die bisherigen Einträge stehen, bis die Antwort da ist (kein Skelett-Flackern), der Zähler zeigt die alten Werte. Nur wenn noch keine Daten vorhanden sind, erscheint das Skelett.
- **Ebenen und History:** Beim Öffnen `history.pushState({ scoutingLayer: mode, id })`. `popstate`: Ebene schließen, bei geänderten Eingaben Rückfrage (und den History-Eintrag erneut anlegen, damit die Geste nicht durchrutscht). Beim Schließen über Button `history.back()` (Flag setzen, damit `popstate` nicht doppelt schließt).
- **Scrollen:** `document.body` beim Öffnen einer Ebene nicht scrollen (overflow hidden), Scrollposition der Liste merken und beim Schließen wiederherstellen. Die Ebenen selbst scrollen im mittleren Bereich.
- **Speichern:** `POST`/`PATCH` mit `AbortController` und Timeout (z. B. 15 s). Buttons und Felder gesperrt, „Speichert …“. Bei 2xx: Ebene schließen; Liste neu laden (Query mit leerem `q` und leerem `gegner` nach dem Anlegen); Statuszeile 4 s; Karte 4 s mit grünem Rahmen (`obscard--new`). Timer beim Unmount aufräumen.
- **Fehlermeldungen und Fokus:** Nach fehlgeschlagener Validierung den ersten Fehler ankündigen (`role="alert"`), Fokus auf das Feld setzen und es in den sichtbaren Bereich scrollen (`scrollIntoView({ block: 'center' })`). Andere Felder bleiben unberührt.
- **Datum:** `value` immer `YYYY-MM-DD` oder `""`; Anzeige nativ. Kein `min`/`max` (Zukunft ist erlaubt; eine Sperre würde die Erfassung eines angesetzten Spiels verhindern – falls fachlich gewünscht, nur `max` auf heute setzen und Meldung „Das Datum darf nicht in der Zukunft liegen.“ ergänzen).
- **Gegner normalisieren:** beim Speichern `value.trim().replace(/\s+/g, ' ')`; leeres Ergebnis → `null`. Anzeige in Karte/Detail mit dem gespeicherten Wert.
- **Freitext:** beim Speichern `value.trim()`; leeres Ergebnis → `null`. Zähler und Limit beziehen sich auf `value.length` (ungeschnitten), damit Anzeige und Prüfung nie auseinanderlaufen.
- **Suche:** `q` wird getrimmt; gesendet wird erst ab 2 Zeichen. Bei 1 Zeichen: Hinweis anzeigen, Anfrage ohne `q` (mit aktivem `gegner`), Liste nicht als „gefiltert“ zählen.
- **Markierung:** `q` für die Regex escapen (`replace(/[.*+?^${}()|[\]\\]/g, '\\$&')`), case-insensitive; nur im Auszug des Freitexts.
- **Auszug:** `const i = text.toLocaleLowerCase('de-DE').indexOf(q.toLocaleLowerCase('de-DE'))`; wenn `i > 100`: `start = max(0, i - 58)`, dann auf das nächste Leerzeichen vor `i` schieben und `'… ' + text.slice(start)`. Kein Akzent-/Umlaut-Folding im Prototyp („ruckstand“ findet „Rückstand“ nicht) – bewusst, damit die Suche identisch zum Server ist.
- **Zahlen und Datum formatieren:** `new Intl.DateTimeFormat('de-DE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })` für Überschriften/Tagesköpfe; „Heute“/„Gestern“ gegen das lokale Datum vergleichen; `dd.MM.yyyy, HH:mm` für Zeitzeilen. Zähler mit `Intl.NumberFormat('de-DE')`.
- **Leere Zustände:** `total === 0` blendet Steuerleiste und Kopf-Button aus; `matched === 0 && total > 0` zeigt die Keine-Treffer-Karte. Der Text im Keine-Treffer-Zustand wird aus den aktiven Kriterien zusammengesetzt (§ 7).
- **Löschen:** Nur aus dem Detail. Nach Erfolg Detail und Sheet schließen, Liste nachladen, Filter beibehalten, Statuszeile. Ist der gelöschte Eintrag der letzte, wechselt die Seite in den leeren Zustand; die Gegnerliste wird aus der neuen Antwort übernommen (ein weggefallener Filtergegner springt auf „Alle Gegner“).
- **Doppelte Aktionen:** Speichern-Button während des Requests gesperrt; Löschen-Button im Sheet ebenso (Label „Löscht …“ mit Spinner, hier nicht extra bebildert).
- **Reduced Motion:** `@media (prefers-reduced-motion: reduce) { .spin { animation: none } }`.
- **Kein `alert()`, kein `confirm()`, kein `prompt()`.** Bestätigungen sind die Sheets aus Mockup C3 und D7.

### 11.3 Fallstricke

| Fallstrick | Folge | Vermeidung |
|---|---|---|
| `toISOString()` für das Default-Datum | falscher Tag zwischen 00:00 und 01:00 Berlin | lokale Bestandteile verwenden |
| `maxlength` am Freitext | Einfügen wird still abgeschnitten, kein Fehler sichtbar | Zähler + Validierung, Server prüft |
| Ältere Suchantwort überschreibt neuere | falsche Trefferliste | laufende Nummer / `AbortController` |
| Filter bleibt nach dem Anlegen stehen | neuer Eintrag unsichtbar, Nutzer denkt, Speichern sei fehlgeschlagen | nach Anlegen zurücksetzen |
| Zurück-Geste ohne History-Eintrag | Seite verlassen, Eingaben weg | `pushState` + `popstate` |
| `aria-hidden` auf dem Datenschutz-Hinweis | Screenreader liest die Pflichtinformation nicht | Hinweis sichtbar lassen und in `aria-describedby` |
| Fokus geht beim Öffnen ins Textfeld | Tastatur verdeckt Felder, Datum-Hinweis nicht lesbar | Fokus auf Überschrift (mobil) |
| „Speichern“ wegen leerer Optionalfelder deaktiviert | Nutzer sucht den Grund | nur während des Speicherns sperren |
| `overflow: auto` am `<body>` beim Öffnen der Ebene | Liste scrollt unter dem Sheet | Body-Scroll sperren und Position merken |

---

## 12. Abnahme-Checkliste

Formular (Mockup A, C2, D):
- [ ] Datum ist beim Öffnen mit dem heutigen lokalen Datum vorbelegt; Gegner und Freitext sind leer; „Speichern“ ist aktiv.
- [ ] Leeren des Datums und „Speichern“ zeigt „Bitte ein Datum wählen.“ direkt am Feld, setzt den Fokus dorthin und erhält Gegner und Freitext.
- [ ] Datenschutz-Hinweis steht direkt über dem Freitextfeld, ganzzeilig, in allen Zuständen (leer, gefüllt, Fehler, Bearbeiten).
- [ ] Freitext über 2.000 Zeichen: Zähler rot, Meldung mit der Zahl der zu viel eingegebenen Zeichen; Absenden blockiert, Fokus auf dem Feld.
- [ ] Während des Speicherns sind Felder und beide Buttons gesperrt, Beschriftung „Speichert …“.
- [ ] Server-/Netzfehler erscheint als Kasten über der Leiste, Eingaben bleiben, Wiederholung über „Speichern“ möglich.
- [ ] „Abbrechen“/Zurück/`Esc` mit Änderungen öffnet „Eingaben verwerfen?“; ohne Änderungen wird direkt geschlossen.
- [ ] Gegnerfeld zeigt Vorschläge aus früheren Einträgen (`datalist`), akzeptiert aber jeden neuen Text.
- [ ] Bearbeiten ist vorbefüllt, Titel und Button „Änderungen speichern“; Zurück führt ins Detail.

Liste (Mockup B, D):
- [ ] Sortierung Datum absteigend, innerhalb des Tages zuletzt erfasst zuerst; Tageskopf mit Anzahl; „Heute“-Kennzeichnung.
- [ ] Suche filtert im Freitext ab 2 Zeichen (Debounce), Treffer markiert, Auszug ggf. ab dem ersten Treffer.
- [ ] Gegner-Auswahl filtert exakt; Suche und Filter wirken zusammen als UND; Zähler „x von y“; „Filter zurücksetzen“ leert beides.
- [ ] Leere Liste: keine Steuerleiste, kein Kopf-Button, Karte mit „Noch keine Beobachtungen“ und Button „Erste Beobachtung erfassen“.
- [ ] Keine Treffer: Meldung nennt die aktiven Kriterien, „Suche und Filter zurücksetzen“.
- [ ] Laden zeigt Skelett; Ladefehler zeigt Kasten mit „Erneut versuchen“.
- [ ] Nach dem Anlegen: Rückkehr zur Liste, Filter zurückgesetzt, Statuszeile „Beobachtung gespeichert.“, neuer Eintrag oben und markiert.
- [ ] Karten ohne Gegner zeigen keine Gegnerzeile; Karten ohne Freitext zeigen „Kein Freitext“.

Detail und Löschen (Mockup C):
- [ ] Detail zeigt Datum als Überschrift, Gegner, vollständigen Freitext, Zeitzeilen; fehlende Werte mit Ersatztext.
- [ ] Papierkorb öffnet die Bestätigung mit Datum und Gegner; „Behalten“/Rand/`Esc` schließt ohne Wirkung; „Beobachtung löschen“ löscht, kehrt zur Liste zurück und meldet „Beobachtung gelöscht.“.
- [ ] Löschfehler bleibt im Sheet, Eintrag bleibt bestehen, Wiederholung möglich.

Quer:
- [ ] Kein horizontaler Scroll bei 320 px Breite; Eingaben 16 px; Trefferflächen ≥ 44 px.
- [ ] `Esc` schließt jede Ebene; Fokusfalle in Ebenen und Sheets; Fokus kehrt an den Auslöser zurück.
- [ ] System-Zurück schließt die Ebene (nicht die Seite); bei geänderten Eingaben erscheint die Rückfrage.
- [ ] Kontraste nach § 8.1; Fehler nie nur farblich; Statusmeldungen werden von Screenreadern angesagt.
- [ ] Keine Konsolenfehler, keine `alert`/`confirm`-Dialoge.

---

## 13. Annahmen und offene Punkte

1. **Feldnamen und Limits** (`datum`, `gegner`, `freitext`; 80 / 2.000 Zeichen) sind ein Vorschlag aus der Aufgabenbeschreibung. Die Datenmodell-Spezifikation (t_7fd26e66) kann andere Limits oder Namen festlegen; dann nur die Konstante und das Mapping in `useObservations` anpassen. Die Oberfläche bleibt gleich.
2. **Datenschutz** (t_9161473c): Der Hinweistext ist der Vorgabetext der Aufgabe. Falls die Klärung weitere Pflichtangaben ergibt (z. B. Aufbewahrungsdauer im Hinweis), gehört der Text in den Hinweisblock unter der fett gesetzten Zeile; das Layout ist dafür ausgelegt.
3. **Zukunftsdaten** sind erlaubt (keine Sperre). Eine Spielbeobachtung kann vor dem Spiel angelegt werden; eine Sperre wäre eine fachliche Entscheidung.
4. **Verfasser** wird nicht angezeigt; `erstellt_von` bleibt reine Rechte-Info. Falls im Prototyp gewünscht, käme eine Zeile „Erfasst von {Name}“ in die Zeitzeilen.
5. **Aufbewahrung/Löschfrist** hat keine eigene Oberfläche; abgelaufene Einträge verschwinden serverseitig aus der Liste. Ein Hinweis „wird nach X Monaten gelöscht“ im Detail wäre eine Ergänzung nach Datenschutzvorgabe.
6. **Rollen:** Die Ansicht geht davon aus, dass nur Trainer das Modul sehen (AppShell blendet es für Spieler aus). Wie mit Leserechten, fremden Arbeitsflächen und 403 umgegangen wird, regelt die Rechte-Matrix der Datenmodell-Spezifikation; die UI zeigt bei 403 denselben Ladefehler.
7. **500-Zeichen-Ansicht o. Ä.** nicht vorgesehen; Erweiterungen (Kategorien, Spielerbezug, Bewertungen, Fotos, Export) sind bewusst nicht Teil des Prototyps.
8. **`field-sizing: content`** für die mitwachsende Textarea ist in Chrome/Edge verfügbar; für Safari/Firefox ist der JS-Fallback (Höhe aus `scrollHeight`, gekappt bei 320 px) einzuplanen oder die Höhe fest auf 148 px zu setzen.
