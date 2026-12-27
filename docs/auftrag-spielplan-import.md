# Auftrag: Spielplan-Import aus fussball.de per Einfügen

Branch `feature/spielplan-import` (ab `main`). Zwei Läufe: Lauf 1 Regeln, Migration, Worker; Lauf 2 Oberfläche.

## Hintergrund

Trainer sollen den Spielplan ihrer Mannschaft von fussball.de kopieren und in Taktelio einfügen können. Kein Server-Abruf bei fussball.de (Nutzungsbedingungen des DFB verbieten Scraping), Quelle ist allein der eingefügte Text. Geprüfte Textform (Markieren der Tabelle auf fussball.de, Desktop, Spalte „Spielstätten“ angehakt):

```
So, 24.01.27 | 15:15	Kreisfreundschaftsspiele	FS | 260007374
SV Blau-Weiß Hand e.V.	:	SC 27 Bergisch Gladbach	:	Zum Spiel
Kunstrasenplatz, SRG-Sportpark ..., St.-Konrad-Str. 14, 51469 Bergisch Gladbach
Sonntag, 31.01.2027 - 15:15 Uhr | Kreisfreundschaftsspiele
So, 31.01.27 | 15:15	Kreisfreundschaftsspiele	FS | 260007384
SC 27 Bergisch Gladbach	:	DJK SSV Ommerborn Sand 1. Herren	:	Zum Spiel
Kunstrasenplatz, SC 27 Bergisch Gladbach Kunstrasen, Saaler Mühle, 51429 Bergisch Gladbach
```

Vorab stehen auf der Seite „Wichtiger Hinweis zum Spielplan …“, „Datum | Zeit Wettbewerb Info“. Tore fehlen bei kommenden Spielen; bei gespielten stehen Icon-Glyphen (Private Use Area U+E000–U+F8FF) um den Doppelpunkt. Namen können Zero-Width-Space (`\u200b`) enthalten, z. B. `SV Refrath/​Frankenforst II`. Trennzeichen sind Tabs oder Leerzeichen, Zeilenumbrüche `\n` oder `\r\n`, geschützte Leerzeichen `\u00a0`.

## Lauf 1: Regeln, Migration, Worker (keine UI-Dateien anfassen)

### 1. `shared/fussball-de.mjs`

`export function parseFussballDeMatchplan(text)` liefert ein Array (leer bei nichts erkannt), je Spiel:

```
{date:'2027-01-24', time:'15:15', home:'SV Blau-Weiß Hand e.V.', away:'SC 27 Bergisch Gladbach',
 competition:'Kreisfreundschaftsspiele', matchNumber:'260007374',
 venue:'Kunstrasenplatz, SRG-Sportpark ..., St.-Konrad-Str. 14, 51469 Bergisch Gladbach'}
```

Regeln:
- Eingabe zunächst normalisieren: `\r\n`→`\n`, `\u00a0`→Leerzeichen, `\u200b` entfernen, Icon-Glyphen `[\uE000-\uF8FF]` entfernen, Zeilen trimmen, leere Zeilen weg.
- Ein Spiel beginnt an einer Zeile `/^(Mo|Di|Mi|Do|Fr|Sa|So), (\d{2})\.(\d{2})\.(\d{2}) \| (\d{2}:\d{2})/`. Jahr ist `20JJ`.
- Wettbewerb: Text nach der Uhrzeit in derselben Zeile (durch Tab getrennt), sonst die nächste Zeile; das Muster `^\S{1,4} \| \d{6,12}$` (z. B. `FS | 260007374`) ist die Spielnummer, kein Wettbewerb. Fehlt beides → `competition:''`, `matchNumber:''`.
- Paarung: Zeile `:` trennt Heim und Gast; Heim ist die nicht-leere Zeile davor, Gast die nicht-leere Zeile danach. `Zum Spiel` und Icon-Reste ignorieren.
- Spielort: erste verbleibende Zeile im Block mit einer fünfstelligen Postleitzahl (`\b\d{5}\b`), sonst `venue:''`.
- Blöcke ohne Heim, Gast oder Uhrzeit fallen raus statt Fehler zu werfen. Kopfzeilen und Hinweise vor dem ersten Spiel werden ignoriert. Mehr als 200 Spiele: nur die ersten 200.
- Zusätzlich `export function matchTitle(teamName, opponent, isHome)`: `isHome ? `${teamName} – ${opponent}` : `${opponent} – ${teamName}``, Ergebnis auf 120 Zeichen gekürzt (`slice(0,120).trim()`). `export function sameTeam(a, b)`: Vergleich für den Mannschaftsnamen (klein, Leerraum zusammenfassen, `\u200b` entfernt, `ß`→`ss`, getrimmt).

Tests in `tests/fussball-de.test.mjs` (node:test, wie die anderen `tests/*.test.mjs`): der Beispieltext oben mit Kopfzeilen und zwei Spielen; Spielort fehlt; Wettbewerb und Nummer fehlen; Zero-Width-Name bleibt lesbar (`SV Refrath/Frankenforst II` ohne \u200b); Icon-Glyphen; `\r\n` und `\u00a0`; leerer Text → `[]`; Belanglosigkeitstext → `[]`; `matchTitle` beide Richtungen; `sameTeam` mit `\u200b` und Groß-/Kleinschreibung.

### 2. Migration `supabase/migrations/20261227170000_event_match_fields.sql`

- `alter table public.events add column opponent text not null default '' check(length(opponent)<=120), add column is_home boolean, add column competition text not null default '' check(length(competition)<=120), add column match_number text not null default '' check(length(match_number)<=40);`
- `create unique index events_team_match_number on public.events(team_id,match_number) where match_number<>'';`
- Spaltenrechte: `grant insert(opponent,is_home,competition,match_number) on public.events to authenticated;` und `grant update(opponent,is_home,competition,match_number) on public.events to authenticated;` (Rechte sind additiv, die bestehenden Grants bleiben).
- `private.export_user_data()` neu anlegen: Ausgangsbasis ist die Fassung aus `20261227130000_exercise_review_removal.sql` MIT der Ersetzung aus `20261227140000_event_series_patterns.sql` (`'weekday',s.weekday,` → `'weekdays',s.weekdays,'dayOfMonth',s.day_of_month,`). Also die Funktion vollständig kopieren, die Serien-Zeile ersetzen und im `'events'`-Block die Felder `'opponent',e.opponent,'isHome',e.is_home,'competition',e.competition,'matchNumber',e.match_number` ergänzen. Nichts anderes an der Funktion ändern (die Spalten `reviewed*` sind entfernt und dürfen nicht zurückkommen).
- In `scripts/database-schema.mjs` am Ende der Liste eintragen (nach `20261227160000_event_tactics_link.sql`).
- SQL-Test `tests/event-import.sql` anlegen (Muster der bestehenden `tests/*.sql`, Transaktion mit `rollback`), in dem die SQL-Prüfliste in `tests/database.test.mjs` aufnehmen: Spalten vorhanden; `has_column_privilege('authenticated','public.events','opponent','UPDATE')` wahr und `series_date` weiter falsch; zweiter Termin derselben Mannschaft mit derselben `match_number` scheitert am Unique-Index, zwei Termine mit leerer `match_number` gehen; ein Spieler (Rolle player) kann keinen Termin mit Match-Feldern anlegen; `private.export_user_data()` enthält für einen Trainer mit einem Match die Felder `opponent`, `isHome`, `competition`, `matchNumber` (Muster aus `tests/user-data-export.sql`).

### 3. Worker (`worker/events.mjs`)

- `EVENT_FIELDS` um `opponent,is_home,competition,match_number` ergänzen und in `load()` je Termin ausliefern: `opponent:row.opponent||''`, `isHome:row.is_home??null`, `competition:row.competition||''`, `matchNumber:row.match_number||''`.
- Neue Route `POST /api/events/import` (nach der Player-Ablehnung und der Origin-Prüfung, vor der generischen Aktionsauswertung). Body `{teamId, items:[{date,time,home,away,competition,matchNumber,venue}]}`, Limit 60000 Zeichen, 1–200 Einträge.
  - Berechtigung: `ctx.role` owner/admin oder `team_members` mit `role=eq.coach` für `teamId` und `user_id=ctx.user.id`; sonst 403 `{error:'Nur Trainer dieser Mannschaft können den Spielplan übernehmen.'}`.
  - Mannschaftsname aus `teams?id=eq.<teamId>&workspace_id=eq.<ws>&select=id,name`; fehlt sie → 404.
  - Je Eintrag prüfen: `date` `^\d{4}-\d{2}-\d{2}$` und echtes Datum, `time` `^([01]\d|2[0-3]):[0-5]\d$`, `home`/`away` über `cleanText(...,120)` Pflicht, `competition` 120, `matchNumber` `^\d{6,12}$` oder leer, `venue` 200. Ungültiger Eintrag → 400 mit `{error:'Bitte alle Spiele prüfen. Datum, Uhrzeit und Mannschaften müssen stimmen.'}`.
  - Paarung: `sameTeam(home, teamName)` → Heimspiel, `opponent=away`, `isHome=true`; `sameTeam(away, teamName)` → Auswärtsspiel, `opponent=home`, `isHome=false`; sonst 400 mit `{error:'Die Mannschaft <Name> kommt in <home> – <away> nicht vor. Bitte die richtige Mannschaft wählen.'}`.
  - `startsAt` serverseitig aus Datum und Uhrzeit in `Europe/Berlin` rechnen (`zonedTimeToUtc`/`zonedParts` aus `shared/events.mjs`, Stunde/Minute/Sekunde 0), nicht vom Client übernehmen. `kind:'match'`, `title:matchTitle(teamName,opponent,isHome)`, `location:venue`, `notes:''`, `ends_at/meet_at/response_deadline` null, `created_by:ctx.user.id`.
  - Doppelte: Spielnummern, die es bei der Mannschaft schon gibt (`events?team_id=eq.<teamId>&workspace_id=eq.<ws>&match_number=in.(...)&select=match_number`), werden übersprungen, ebenso Wiederholungen derselben Spielnummer innerhalb der Anfrage; Termine ohne Spielnummer werden immer angelegt. Antwort: `{created:[ids], skipped:[{matchNumber,reason:'exists'}]}` mit Status 200. Einfügen in Blöcken zu maximal 50 Zeilen (Array-Body an `/rest/v1/events`), `select=id` damit die IDs zurückkommen.
  - Keine Mails für importierte Termine (bewusst, Massenimport).
- Bestehende Aktionen `create`/`update` bleiben unverändert; Match-Felder werden dort weder gesetzt noch geleert.
- Tests in `tests/events.test.mjs` (vorhandene `stub()`-Hilfe erweitern): Import legt Termine mit allen Feldern und korrektem Titel an; Zeitzonengrenzen 13:00 Berlin im Januar = `12:00:00.000Z`, im Juli = `11:00:00.000Z`; bestehende Spielnummer wird übersprungen und nicht neu angelegt; doppelte Nummer innerhalb der Anfrage nur einmal; Auswärtsspiel dreht den Titel; unbekannter Mannschaftsname → 400; `role:'player'` → 403; Coach einer fremden Mannschaft → 403; ungültige Uhrzeit → 400; > 200 Einträge → 400; keine Mail an Resend.

## Lauf 2: Oberfläche

- Neue Datei `src/components/MatchImportDialog.jsx`, eingebunden in `src/components/Events.jsx` mit Knopf `Spielplan einfügen` (Icon `ClipboardPaste` aus lucide-react, `variant="outline" size="lg" className="min-h-11 sm:shrink-0"`, `disabled={!teams.length}`) neben `Termin anlegen`. Der Dialog öffnet nur über diesen Knopf; `canManage` bleibt die Bedingung für das Anzeigen.
- Dialog (Stil wie die anderen Dialoge in `Events.jsx`, `sm:max-w-xl`, `max-h-[92dvh] overflow-y-auto`): Titel `Spielplan einfügen`, Beschreibung `Auf fussball.de die Spielplan-Tabelle markieren und kopieren, hier einfügen. Die Spiele werden als Termine mit Heim- und Auswärtsspiel angelegt.`
  - `NativeSelect` (`id="match-import-team"`) für die Mannschaft, Vorauswahl `teams[0].id`.
  - `Textarea` (`id="match-import-text"`, `rows={6}`, `min-h-24`, `maxLength={100000}`) mit Platzhalter, der die zwei Beispielzeilen zeigt.
  - Parser beim Tippen/Einfügen über `useMemo(() => parseFussballDeMatchplan(text), [text])`. Text leer → keine Meldung. Text nicht leer, 0 Spiele → `Kein Spielplan erkannt. Bitte die Tabelle auf fussball.de markieren und kopieren.` (Text in `text-destructive` oder als Hinweis, gut lesbar).
  - Treffer: Kopfzeile `N Spiele erkannt` und Liste (max. Höhe mit `overflow-y-auto`), je Zeile Checkbox (`aria-label` mit Heim – Gast), Datum `24.01.2027`, Uhrzeit, Paarung, Wettbewerb, Spielort klein darunter. Vorbelegung: alle Häkchen gesetzt außer Spiele, deren `matchNumber` in `events` bereits als Termin dieser Mannschaft vorkommt; solche Zeilen sind deaktiviert und tragen `schon vorhanden`. Alle/keine-Auswahl nicht nötig.
  - Fuß: `Abbrechen` (schließt, `Disabled` bei `busy`), `N Spiele importieren` (`disabled` ohne Auswahl oder `busy`, `LoaderCircle` bei `busy`), sendet `apiFetch('/api/events/import', {workspaceId, body:{teamId, items:[...ausgewählte Treffer]}})` (Treffer unverändert senden, nur ausgewählte). Erfolg: `notify.success` mit `X Spiele importiert.` und, wenn `skipped` nicht leer, ` Y schon vorhanden.`; dann `onDone()` (Liste neu laden, Dialog zu).
- Termin-Detail (`EventDetail` in `Events.jsx`): bei gesetztem `event.opponent` im Kopf neben dem Art-Badge ein `Badge` `Heimspiel` oder `Auswärtsspiel` (je nach `event.isHome`, null → keins), und in der Beschreibungszeile unter dem Ort eine Zeile `Wettbewerb · Spielnr. 260007374` (nur vorhandene Teile, Trenner `·`).
- `EVENT_KIND_LABELS` bleibt; der Titel zeigt die Paarung schon.
- UI-Tests in `tests/events-browser.test.mjs` (Muster der bestehenden fetch-Stubs; `/api/events/import` bedienen): Knopf öffnet Dialog; Beispieltext einfügen zeigt `2 Spiele erkannt` und zwei Zeilen; Abwählen sendet nur das verbleibende Spiel; schon vorhandene Spielnummer ist deaktiviert und markiert; Erfolgsmeldung und Neu-Laden (`GET /api/events` öfter als vorher); leere Eingabe zeigt keinen Hinweis; Text ohne Spielplan zeigt die Fehlermeldung.

## Prüfen (beide Läufe)

`npm run test`, `npm run lint`, `npm run typecheck`, `npm run test:db`, `npm run build`. Typecheck prüft auch `shared/*.mjs` mit checkJs: exportierte Funktionen mit Optionsobjekten brauchen JSDoc. Nach `git branch --show-current` prüfen, dass `feature/spielplan-import` aktiv ist, und nur die eigenen Pfade committen (`git add -- <pfad> && git commit -m "…" -- <pfad>`). Nicht pushen, nicht deployen, keine Migration einspielen.
