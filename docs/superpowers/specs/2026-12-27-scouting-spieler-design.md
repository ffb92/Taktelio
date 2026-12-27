# Scouting: Spieler-Notizblock – Designdokument

Stand: 27. Dezember 2026
Branch: `feature/scouting-spieler` (ab `main` `0866d5d`)
Auftrag von Benni: Das Scouting-Modul wird ein ausführlicher Notizblock für Spieler, die für die eigene Mannschaft interessant sind. Zu jedem Spieler lassen sich Stammdaten, Kontakt und Social Media, aktueller Verein, Status und Bewertung erfassen, dazu beliebig viele datierte Notizen. Sichtbar ist ein Eintrag nur für den Ersteller, der ihn per Mannschaft teilen kann. Keine automatische Löschung.

## 1. Warum und was

Der bisherige Scouting-Prototyp („Beobachtungen“: Datum, Gegner, Freitext, gebunden an eine Mannschaft, 12-Monats-Löschfrist, ausdrücklich ohne Spielernamen) ist nie freigeschaltet worden; die Migration `20261219090000` steht auf der Sperrliste des Migrations-Runners und ist in keiner Datenbank angewendet. Benni hat am 27.12.2026 entschieden: Scouting soll Spieler erfassen dürfen, mit Namen und Kontaktdaten; der Mannschafts-Beobachtungs-Ansatz wird ersetzt, nicht weitergeführt. Brauchbare Teile des Prototyps (Datumsregeln, Gegner/Freitext einer Notiz, Listensuche, Fehler- und Leerzustände, Seitenstil) werden übernommen.

Ziele:

- Ein Spielerprofil je beobachtetem Spieler mit festen Feldern (Person, Verein, Kontakt, Scouting) und beliebig vielen datierten Notizen.
- Ein Ersteller sieht und ändert nur seine eigenen Einträge; er kann einen Spieler für eine seiner Mannschaften teilen. Geteilte Spieler lesen die Trainer dieser Mannschaft und die Vereinsadministration nur.
- Durchgängig Same-Origin-CSRF, RLS in der Datenbank, Spaltenrechte, 44-px-Bedienflächen, deutsche Texte, bestehendes Designsystem, keine neuen Abhängigkeiten.
- Kontolöschung und Datenexport nehmen Spieler und Notizen mit auf.

Nicht-Ziele (v1):

- Kein Foto-Upload, keine Kategorien/Tags, keine Wiedervorlage/Erinnerung, kein Export als Datei, keine KI, kein Terminbezug, keine Verknüpfung zum eigenen Kader (`team_members`), keine Spieler-Beobachtung mehrerer Spieler in einem Spiel (Match Report), kein Zugriff für Spieler.
- Kein Zweitverein, keine zweite Position, keine Bewertung mehrerer Kriterien.
- Keine automatische Löschung und kein Aufräumjob.

Anti-Ziele:

- Geteilte Einträge dürfen für Leser nie änderbar sein.
- Ein fremder Verein darf keine Spieler sehen; ein Ersteller darf fremde Einträge nicht ändern oder löschen.
- Ein Spieler-Eintrag darf ohne Namen nicht speicherbar sein.

## 2. Entscheidungen (Benni, 27.12.2026)

| Frage | Entscheidung |
| --- | --- |
| Sichtbarkeit | Nur der Ersteller sieht und ändert seine Spieler; er kann sie teilen (per Mannschaft). |
| Aufbau | Spielerprofil mit festen Feldern und darunter beliebig viele datierte Notizen mit Gegner und Freitext. |
| Aufbewahrung | Keine automatische Löschung; bleibt bis zum manuellen Löschen. |
| Alter Prototyp | Ersetzt: alte Tabelle, Migration, API, Aufräumjob und Tests verschwinden; die Seite wird neu geschrieben. |
| Feldliste | Name, Geburtsjahr, Position, Fuß, Größe, aktueller Verein, Mannschaft/Altersklasse, Telefon, E-Mail, Social Media, Status, Bewertung 1–5, Quelle, Teilen mit Mannschaft; Notiz: Datum, Gegner/Spiel, Freitext. |

Datenschutz: Die Entscheidung vom 18.12.2026 („kein Spielerbezug, keine Personendaten“) wird für Scouting ersetzt. Es werden personenbezogene Daten Dritter gespeichert (Name, Geburtsjahr, Kontakt, Verein). Festlegung für die neue Datenschutznotiz `docs/scouting-datenschutz.md`, die das Designdokument ablöst: Zweck ist die interne Kader- und Transfervorbereitung des Vereins; sichtbar sind der Ersteller, bei Teilung die Trainer der geteilten Mannschaft und die Vereinsadministration; Änderung und Löschung nur durch den Ersteller; Aufbewahrung bis zur manuellen Löschung durch den Ersteller; bei harter Kontolöschung werden eigene Spieler samt Notizen gelöscht (wie Trainingseinheiten und Taktikbretter); Datenexport enthält die eigenen Spieler samt Notizen. Die Bestätigung durch den Verein bleibt Bennis Aufgabe.

## 3. Marktvergleich (Hilfeseiten der Anbieter, gelesen am 27.12.2026)

| Quelle | Was dort ein Spielerprofil ausmacht | Übernommen | Nicht übernommen |
| --- | --- | --- | --- |
| Scouty, https://scouty.football/de | Spielerprofil mit Identität, Position, Notizen, Beobachtungsberichten, Verlauf; Teilen mit Rollen; Schattenteams | Ein vollständiges Profil je Spieler, datierte Notizen als Verlauf, Teilen | Automatische Anreicherung (Marktwerte, Statistiken), Schattenteams, Rollenmodell, KI-Zusammenfassung |
| Scoutpad, https://intercom.help/scoutpad/en/articles/6009630-how-do-i-create-a-scouting-report | Zwei Berichtsarten: Match Report (mehrere Spieler je Spiel) und Player Report (ein Spieler) | Ein Bericht/Notiz je Spieler | Match-Report-Ebene mit Liga, Aufstellung und Mehrfachbewertung |
| ScoutApp, https://scout-app.de/trainerwissen/spielerbewertung | Beobachtbares Verhalten statt Etiketten; „nicht beobachtet“ ist ein eigener Status, nicht die schlechteste Note; eine Skala braucht eine erklärte Bedeutung | Bewertung ist optional (keine Angabe), Freitext statt Kriterienkatalog | Feste Kriterienbögen, Durchschnittsnoten, Mehrfachbewertung |

## 4. Verworfene Ansätze

A. **Neues Tabellenpaar `scouting_players` und `scouting_notes` mit Teilen wie bei der Taktikseite** (gewählt). Die Taktikseite hat exakt dasselbe Rechtebild (Ersteller schreibt, Teilung per Mannschaft, Trainer der Mannschaft und Admins lesen, Kontolöschung löscht eigene Einträge) und liefert erprobte Policies, Grants und Tests als Vorlage.

B. **Alte `scouting_observations` erweitern** (um `player_id` und eine Spielertabelle). Verworfen: Die alte Migration ist nie angewendet, sie brächte Mannschaftspflicht, `delete_after`, Suchfunktion und Aufräumjob tot mit; man müsste sie erst freischalten und dann in einer zweiten Migration umbauen.

C. **Freies JSON-Feld für eigene Attribute.** Verworfen: keine Prüfung, keine Filter, deutlich mehr Formular- und Darstellungsaufwand, null Vorteil für Bennis Feldliste.

## 5. Datenmodell

Zwei Migrationen (Zeitstempel nach dem jüngsten `20261227140000_event_series_patterns.sql`):

- `supabase/migrations/20261227170000_scouting_players.sql`: Tabellen, Indizes, RLS, Grants.
- `supabase/migrations/20261227171000_scouting_account.sql`: `private.purge_account_data` und `private.export_user_data` per `create or replace` mit Scouting-Block, öffentliche Wrapper und Rechte wie in `20261227121000_tactics_account.sql`. Basis der Funktionskörper ist die jeweils jüngste Fassung: Purge aus `20261227121000_tactics_account.sql` (dort unverändert), Export aus `20261227130000_exercise_review_removal.sql` (ohne `reviewed`-Felder) mit der Serien-Ersetzung aus `20261227140000_event_series_patterns.sql` (`'weekday',s.weekday` → `'weekdays',s.weekdays,'dayOfMonth',s.day_of_month`). Aus `20261227121000` wörtlich kopiert würde der Export gedroppte Spalten lesen und zur Laufzeit scheitern.

Beide Dateien stehen in `scripts/database-schema.mjs` am Ende der Liste in Zeitstempel-Reihenfolge, nach `20261227140000_event_series_patterns.sql`; die alte Zeile `20261219090000_scouting_observations.sql` entfällt.

### 5.1 Tabelle `public.scouting_players`

| DB-Spalte | Typ, Default, Constraints | API-Feld | Regel |
| --- | --- | --- | --- |
| `id` | `uuid` PK `default gen_random_uuid()` | `id` | nicht vom Client |
| `workspace_id` | `uuid not null references public.workspaces(id)` | – | aus `x-workspace-id` |
| `created_by` | `uuid not null references auth.users(id) on delete cascade` | `createdBy` | Server setzt `auth.uid()`; Eintrag gehört der Person, harte Kontolöschung entfernt ihn |
| `shared_team_id` | `uuid references public.teams(id) on delete set null` | `sharedTeamId`, `sharedTeamName` | `null` = privat; sonst Teilung an diese Mannschaft |
| `name` | `text not null check(char_length(name) between 1 and 120)` | `name` | Pflicht, getrimmt |
| `birth_year` | `smallint check(birth_year is null or birth_year between 1940 and 2100)` | `birthYear` | optional |
| `position` | `text not null default '' check(char_length(position)<=60)` | `position` | optional, Freitext |
| `foot` | `text not null default '' check(foot in ('','left','right','both'))` | `foot` | optional |
| `height_cm` | `smallint check(height_cm is null or height_cm between 100 and 250)` | `heightCm` | optional |
| `current_club` | `text not null default '' check(char_length(current_club)<=120)` | `currentClub` | optional |
| `current_team` | `text not null default '' check(char_length(current_team)<=80)` | `currentTeam` | optional, Mannschaft/Altersklasse des Spielers |
| `phone` | `text not null default '' check(char_length(phone)<=40)` | `phone` | optional, Freitext |
| `email` | `text not null default '' check(char_length(email)<=120)` | `email` | optional, keine Formatprüfung |
| `social_media` | `text not null default '' check(char_length(social_media)<=300)` | `socialMedia` | optional, Freitext für mehrere Profile/Links |
| `status` | `text not null default 'new' check(status in ('new','watching','contact','trial','signed','declined'))` | `status` | feste Liste |
| `rating` | `smallint check(rating is null or rating between 1 and 5)` | `rating` | optional, `null` = keine Bewertung |
| `source` | `text not null default '' check(char_length(source)<=120)` | `source` | optional, wie gefunden |
| `created_at` | `timestamptz not null default now()` | `createdAt` | unveränderlich (Spaltenrecht) |
| `updated_at` | `timestamptz not null default now()` | `updatedAt` | Worker setzt `now()` bei jedem PUT |

Status-Werte und deutsche Beschriftungen (eine Quelle in `shared/scouting.mjs`):

| Wert | Beschriftung |
| --- | --- |
| `new` | Neu |
| `watching` | Beobachten |
| `contact` | Kontakt |
| `trial` | Probetraining |
| `signed` | Zugesagt |
| `declined` | Abgesagt |

Fuß-Werte: `''` = Keine Angabe, `left` = Links, `right` = Rechts, `both` = Beidfüßig.

Indizes: `scouting_players_owner_updated (workspace_id, created_by, updated_at desc)`, `scouting_players_shared_updated (shared_team_id, updated_at desc)`.

### 5.2 Tabelle `public.scouting_notes`

| DB-Spalte | Typ, Default, Constraints | API-Feld | Regel |
| --- | --- | --- | --- |
| `id` | `uuid` PK `default gen_random_uuid()` | `id` | nicht vom Client |
| `workspace_id` | `uuid not null references public.workspaces(id)` | – | aus `x-workspace-id` |
| `player_id` | `uuid not null references public.scouting_players(id) on delete cascade` | `playerId` | beim Bearbeiten unveränderlich |
| `created_by` | `uuid not null references auth.users(id) on delete cascade` | `createdBy` | Server setzt `auth.uid()`; immer der Ersteller des Spielers |
| `observed_on` | `date not null default ((now() at time zone 'Europe/Berlin')::date) check(observed_on>=date '2020-01-01')` | `date` | Pflicht beim Ändern, beim Anlegen Default heute (Berlin); nicht in der Zukunft (Worker + Trigger/Check, s. u.) |
| `opponent` | `text not null default '' check(char_length(opponent)<=120)` | `opponent` | optional |
| `note` | `text not null default '' check(char_length(note)<=1000)` | `note` | optional, keine Inhaltsprüfung |
| `created_at` | `timestamptz not null default now()` | `createdAt` | unveränderlich (Spaltenrecht) |
| `updated_at` | `timestamptz not null default now()` | `updatedAt` | Worker setzt `now()` bei jedem PUT |

Datumsgrenze „nicht in der Zukunft“ braucht die Datenbank zusätzlich zur Worker-Prüfung: ein `check(observed_on <= ((now() at time zone 'Europe/Berlin')::date))` reicht nicht, weil Postgres `now()` in Check-Constraints bei späteren Updates neu prüft, aber nur bei geänderten Zeilen; das ist hier gewollt (jede Änderung prüft neu). Also `check(observed_on >= date '2020-01-01' and observed_on <= ((now() at time zone 'Europe/Berlin')::date))`. Kein Trigger nötig (Abweichung vom alten Prototyp, weil hier nichts Unveränderliches außer Spaltenrechten zu schützen ist).

Indizes: `scouting_notes_player_date (player_id, observed_on desc, created_at desc)`.

### 5.3 Rechte (RLS und Grants)

Muster `20261227120000_tactics.sql`: `enable row level security`, `grant select,insert,delete` und spaltenweise `grant update` für `authenticated`.

`scouting_players`:

- `scouting_players_read` (SELECT): `(created_by=(select auth.uid()) and workspace_id in (select workspace_id from public.memberships where user_id=(select auth.uid()))) or (shared_team_id is not null and private.team_workspace(shared_team_id)=workspace_id and private.is_team_coach(shared_team_id)) or private.is_workspace_admin(workspace_id)`
- `scouting_players_create` (INSERT): `created_by=(select auth.uid()) and workspace_id in (memberships des Aufrufers) and (shared_team_id is null or (private.team_workspace(shared_team_id)=workspace_id and (private.is_team_coach(shared_team_id) or private.is_workspace_admin(workspace_id))))`
- `scouting_players_update` (UPDATE): `using` wie Ersteller-Teil der Read-Policy; `with check` wie Create.
- `scouting_players_delete` (DELETE): `using` wie Ersteller-Teil der Read-Policy.
- `grant update(name,birth_year,position,foot,height_cm,current_club,current_team,phone,email,social_media,status,rating,source,shared_team_id,updated_at)`; `created_by`, `workspace_id`, `created_at` sind damit nicht änderbar.

`scouting_notes`:

- `scouting_notes_read` (SELECT): `exists (select 1 from public.scouting_players p where p.id=player_id and p.workspace_id=workspace_id)` – die Unterabfrage läuft unter der Read-Policy von `scouting_players`, dadurch sieht man Notizen genau dann, wenn man den Spieler sieht.
- `scouting_notes_create` (INSERT): `created_by=(select auth.uid()) and workspace_id in (memberships) and exists (select 1 from public.scouting_players p where p.id=player_id and p.workspace_id=workspace_id and p.created_by=(select auth.uid()))`
- `scouting_notes_update` (UPDATE): `using` und `with check` wie Create (nur der Spieler-Ersteller, nur eigene Notiz; `player_id` bleibt per Spaltenrecht ohnehin unveränderlich).
- `scouting_notes_delete` (DELETE): `using` wie Create.
- `grant update(observed_on,opponent,note,updated_at)`.

Rechte-Matrix:

| Aktion | Ersteller | Trainer der geteilten Mannschaft | `owner`/`admin` | Trainer ohne Bezug | Spieler | fremder Verein |
| --- | --- | --- | --- | --- | --- | --- |
| Spieler sehen | ja (eigene) | ja (geteilte) | ja (alle im Verein, auch private) | nein | nein | nein |
| Spieler anlegen | ja | ja (eigene) | ja (eigene) | ja (eigene) | nein | nein |
| Spieler ändern/löschen | ja (eigene) | nein | nein (fremde), ja (eigene) | ja (eigene) | nein | nein |
| Teilen | ja, auf Mannschaft mit `coach`-Zeile (Admin: jede Mannschaft) | – | ja, jede Mannschaft des Vereins | – | – | – |
| Notiz anlegen/ändern/löschen | ja (am eigenen Spieler) | nein | nein (fremde Spieler) | ja am eigenen Spieler | nein | nein |

„Alle Trainer und Admins dürfen Scouting nutzen“ heißt: Vereinsrolle `owner`, `admin`, `trainer`; `player` nicht. Anders als beim alten Prototyp braucht der Ersteller keine `coach`-Zeile, um eigene Spieler anzulegen (Teilen verlangt sie, außer als Admin).

### 5.4 Kontolöschung und Datenexport

`private.purge_account_data(p_user)` (in `20261227171000_scouting_account.sql`): zusätzlich zu den vorhandenen Schritten

- `delete from public.scouting_notes where created_by=p_user` → Zähler `scouting_notes`
- `delete from public.scouting_players where created_by=p_user` → Zähler `scouting_players`

`private.export_user_data()`: neuer Schlüssel `scoutingPlayers`, Array der eigenen Spieler mit allen Feldern (camelCase wie API) und `notes` (Array mit `id,date,opponent,note,createdAt,updatedAt`), jeweils nach `createdAt`/`id` sortiert. Beide Funktionen sonst unverändert aus `20261227121000_tactics_account.sql` übernommen, Wrapper und Rechte wie dort.

## 6. Gemeinsamer Datenvertrag `shared/scouting.mjs` (neu geschrieben)

Konstanten:

- `SCOUTING_NAME_MAX=120`, `SCOUTING_POSITION_MAX=60`, `SCOUTING_CLUB_MAX=120`, `SCOUTING_CURRENT_TEAM_MAX=80`, `SCOUTING_PHONE_MAX=40`, `SCOUTING_EMAIL_MAX=120`, `SCOUTING_SOCIAL_MAX=300`, `SCOUTING_SOURCE_MAX=120`, `SCOUTING_OPPONENT_MAX=120`, `SCOUTING_NOTE_MAX=1000`, `SCOUTING_QUERY_MAX=100`
- `SCOUTING_TIME_ZONE='Europe/Berlin'`, `SCOUTING_MIN_DATE='2020-01-01'`
- `SCOUTING_STATUSES=['new','watching','contact','trial','signed','declined']` und `SCOUTING_STATUS_LABELS` (Tabelle §5.1)
- `SCOUTING_FEET=['','left','right','both']` und `SCOUTING_FOOT_LABELS`
- `SCOUTING_BIRTH_YEAR_MIN=1940`, `SCOUTING_BIRTH_YEAR_MAX=2100`, `SCOUTING_HEIGHT_MIN=100`, `SCOUTING_HEIGHT_MAX=250`, `SCOUTING_RATING_MIN=1`, `SCOUTING_RATING_MAX=5`

Funktionen und Meldungen (wörtlich, Client und Server nutzen dieselben):

| Funktion | Verhalten |
| --- | --- |
| `defaultScoutingDate(now=Date.now())` | `localDate(now,'Europe/Berlin')` |
| `validScoutingDate(value,{today})` | Format `JJJJ-MM-TT`, echtes Datum, ≥ `2020-01-01`, ≤ heute; sonst `Bitte ein gültiges Datum angeben (JJJJ-MM-TT).` bzw. `Das Datum darf nicht in der Zukunft liegen.`; liefert `{ok:true,date}` |
| `normalizePlayerInput(input)` | `{ok:true,value}` mit `{name,birthYear,position,foot,heightCm,currentClub,currentTeam,phone,email,socialMedia,status,rating,source,sharedTeamId}` oder `{ok:false,error}` |

`normalizePlayerInput` Regeln und Prüfreihenfolge (erste zutreffende Meldung gewinnt):

1. `name`: nur String, `cleanText(value,120)`, nicht leer → `Bitte einen Namen mit höchstens 120 Zeichen angeben.`
2. `birthYear`: fehlend/`null`/`''` → `null`; sonst ganze Zahl 1940–2100 → `Geburtsjahr: bitte eine Jahreszahl zwischen 1940 und 2100 angeben.`
3. `position`: `cleanText(value??'',60)` → `Position: höchstens 60 Zeichen.`
4. `foot`: fehlend/`null`/`''` → `''`; sonst einer aus `SCOUTING_FEET` → `Bitte einen gültigen Fuß angeben.`
5. `heightCm`: fehlend/`null`/`''` → `null`; sonst ganze Zahl 100–250 → `Größe: bitte einen Wert zwischen 100 und 250 cm angeben.`
6. `currentClub`: `cleanText(value??'',120)` → `Aktueller Verein: höchstens 120 Zeichen.`
7. `currentTeam`: `cleanText(value??'',80)` → `Mannschaft: höchstens 80 Zeichen.`
8. `phone`: `cleanText(value??'',40)` → `Telefon: höchstens 40 Zeichen.`
9. `email`: `cleanText(value??'',120)` → `E-Mail: höchstens 120 Zeichen.`
10. `socialMedia`: `cleanText(value??'',300)` → `Social Media: höchstens 300 Zeichen.`
11. `status`: fehlend/`null`/`''` → `new`; sonst in `SCOUTING_STATUSES` → `Ungültiger Status.`
12. `rating`: fehlend/`null`/`''` → `null`; sonst ganze Zahl 1–5 → `Bewertung: bitte 1 bis 5 Sterne oder keine Angabe.`
13. `source`: `cleanText(value??'',120)` → `Quelle: höchstens 120 Zeichen.`
14. `sharedTeamId`: fehlend/`null`/`''` → `null`; sonst `isUuid` → `Ungültige Mannschaft.`

`cleanText` aus `shared/events.mjs` (Länge vor dem Trim, keine Steuerzeichen außer Tab/Zeilenumbruch). Zahlenfelder nehmen nur `number` mit `Number.isInteger` an (Strings, Objekte, Arrays → Feldmeldung). Unbekannte Felder werden ignoriert. `null` bei Textfeldern bedeutet `''`.

| Funktion | Verhalten |
| --- | --- |
| `normalizeNoteInput(input,{mode,today})` | `{ok:true,value:{date?,opponent,note}}` oder `{ok:false,error}`; `mode` `'create'` (Datum optional; fehlt es, bleibt `date` `undefined` und die DB setzt heute) oder `'update'` (Datum Pflicht); Prüfreihenfolge `date` → `opponent` → `note`; Meldungen wie bisher: `Gegner: höchstens 120 Zeichen.`, `Freitext: höchstens 1.000 Zeichen.` |

## 7. API `worker/scouting.mjs` (neu geschrieben)

Grundgerüst wie `worker/tactics.mjs`: JSON-Antworten mit `Cache-Control: no-store`, `cloudContext`, `cloudQuery`, `sameOrigin` für alle Schreibmethoden, Fehlerbehandlung mit `missingSchema` → 503 `Scouting ist noch nicht freigeschaltet.` (`code:'unavailable'`), `42501` → 403, sonst 500 `Scouting konnte nicht geladen oder gespeichert werden. Bitte erneut versuchen.` Logging nur Status, Fehlercode, Tabelle, keine Feldinhalte. Body-Limit 20.000 Bytes. `cloudContext`-Fehler wie gehabt (401 `Bitte anmelden.` / 403 mit Meldung). `ctx.role==='player'` → 403 `Dieser Bereich ist Trainern vorbehalten.`

Mannschaften: wie `tacticsApi` laden (`team_members` coach-Zeilen + `teams?workspace_id=eq.<wid>`), `writable` = Admin alle Vereinsmannschaften, sonst gecoachte Mannschaften.

| Nr. | Methode und Pfad | Eingabe | Erfolg |
| --- | --- | --- | --- |
| 1 | `GET /api/scouting/players` | Query `q` (≤100, getrimmt), `status` (optional) | 200 `{players:[…]}` sortiert `updated_at` absteigend |
| 2 | `GET /api/scouting/players?id=<uuid>` | `id` | 200 `{player:{…,sharedTeamName,isOwner,notes:[…]}}` |
| 3 | `POST /api/scouting/players` | kompletter Spieler (ohne `id`) | 200 `{player}` |
| 4 | `PUT /api/scouting/players` | kompletter Spieler mit `id` | 200 `{player}` |
| 5 | `DELETE /api/scouting/players?id=<uuid>` | `id` | 200 `{ok:true}` |
| 6 | `POST /api/scouting/notes` | `playerId`, `date`?, `opponent`?, `note`? | 200 `{note}` |
| 7 | `PUT /api/scouting/notes` | `id`, `date`, `opponent`, `note` | 200 `{note}` |
| 8 | `DELETE /api/scouting/notes?id=<uuid>` | `id` | 200 `{ok:true}` |

Regeln:

- Andere Methoden: 405 `Methode nicht erlaubt.` Andere Pfade unter `/api/scouting/`: 404 `Nicht gefunden.` Ungültige oder fehlende `id` (Query oder Body): 400 `Ungültige Anfrage.` Ungültiges JSON oder Array: 400 `Ungültige Anfrage.` Body zu groß: 413 `Anfrage zu groß.`
- Liste: `q` über 100 Zeichen → 400 `Suche: höchstens 100 Zeichen.`; `status` gesetzt und nicht in `SCOUTING_STATUSES` → 400 `Ungültiger Status.` Filter in JS auf `name`, `current_club`, `position`, `current_team` (case-insensitiv mit `toLocaleLowerCase('de-DE')`, `includes`). Liste liefert Kurzform je Spieler: `id,name,birthYear,position,currentClub,currentTeam,status,rating,sharedTeamId,sharedTeamName,isOwner,updatedAt`.
- Detail: Spielerzeile `scouting_players?id=eq.<id>&workspace_id=eq.<wid>&select=<alle Spalten>`; leer → 404 `Spieler nicht gefunden.` (RLS blendet fremde und nicht geteilte aus). Notizen `scouting_notes?player_id=eq.<id>&workspace_id=eq.<wid>&select=id,player_id,observed_on,opponent,note,created_by,created_at,updated_at&order=observed_on.desc,created_at.desc`; Antwort `{player}` mit `notes` (camelCase) und `isOwner = created_by === ctx.user.id`, `sharedTeamName` aus der Teamliste oder `null`.
- POST Spieler: `normalizePlayerInput`; `sharedTeamId` nicht `null` und nicht in `writable` → 403 `Keine Berechtigung für diese Mannschaft.`; Insert `{workspace_id, created_by: ctx.user.id, ...value in snake_case}`; Antwort `{player}` (ohne `notes`).
- PUT Spieler: Zeile laden `id,created_by`; leer → 404 `Spieler nicht gefunden.`; `created_by !== ctx.user.id` → 403 `Nur der Ersteller kann diesen Eintrag ändern.`; `sharedTeamId` prüfen wie POST; PATCH aller Felder aus `value` plus `updated_at: new Date().toISOString()`; Antwort `{player}` (ohne `notes`). `PUT` ersetzt den ganzen Eintrag.
- DELETE Spieler: Zeile laden `id,created_by`; 404/403 wie PUT; `DELETE`; `{ok:true}`. Notizen fallen per Kaskade.
- POST Notiz: `playerId` als UUID prüfen; Spieler laden `id,created_by` (RLS-gefiltert, mit `workspace_id`); leer → 404 `Spieler nicht gefunden.`; nicht eigener → 403 `Nur der Ersteller kann diesen Eintrag ändern.`; `normalizeNoteInput(mode:'create')`; Insert `{workspace_id, player_id: playerId, created_by: ctx.user.id, opponent, note, ...(date!==undefined?{observed_on:date}:{})}`; Antwort `{note}` (mit `date` als `JJJJ-MM-TT`).
- PUT Notiz: Notiz laden `id,player_id,created_by` (RLS-gefiltert); leer → 404 `Notiz nicht gefunden.`; Spieler laden und `created_by === ctx.user.id` prüfen, sonst 403 `Nur der Ersteller kann diesen Eintrag ändern.`; `normalizeNoteInput(mode:'update')`; PATCH `{observed_on: date, opponent, note, updated_at}`; Antwort `{note}`.
- DELETE Notiz: wie PUT prüfen, dann `DELETE`, `{ok:true}`.
- Texte: `observed_on` als `JJJJ-MM-TT` (`dateOnly`, Kalendertag unabhängig vom Treibertyp). Zeitstempel als UTC-ISO, wie PostgREST sie liefert.

## 8. Oberfläche `src/components/Scouting.jsx` (neu geschrieben)

Einstieg bleibt `<Scouting key={workspaceId} workspaceId={workspaceId}/>` in `src/App.jsx`; Menüpunkt `Scouting` in `AppShell.jsx` bleibt `coachOnly` (Spieler sehen ihn nicht) und die Seite prüft zusätzlich die 403-Antwort.

Aufbau (Stil des bisherigen Scouting-Blocks und der Taktikseite, Überschrift „Spieler“):

- Kopfzeile: „Scouting“ / „Spieler“ / Unterzeile, Knopf `Neuer Spieler` (44 px).
- Suche über Name, Verein, Position und Mannschaft (entprellt wie bisher, sendet `q`), Statusfilter (`Alle Status` + die sechs Beschriftungen; sendet `status`). Trefferzähler wie bisher („N Spieler“ / „N Treffer“), `Filter zurücksetzen` bei aktivem Filter.
- Liste: Karten mit Name, Position · aktueller Verein (falls gesetzt), Status-Badge, Bewertung (Sterne), Kennzeichen `Geteilt` bei geteilten Einträgen (`sharedTeamId !== null`). Klick öffnet die Detailansicht. Leerzustand „Noch keine Spieler“ mit Anlegen-Knopf; Fehlerzustand mit `Erneut versuchen`; 403-Meldung mit `ShieldCheck` wie bisher („Dieser Bereich ist Trainern vorbehalten.“).
- Detailansicht (Dialog wie bisher, scrollbar): alle Felder in Gruppen (Person, Verein, Kontakt, Scouting), Kennzeichen `Geteilt` nur bei `sharedTeamId !== null` (Festlegung aus dem Builder-Check; ein Admin sieht auch fremde private Spieler, dort wäre „geteilt“ falsch). Hinweis bei `!isOwner`: geteilt → „Dieser Spieler ist für deine Mannschaft geteilt. Ändern kann ihn nur der Ersteller.“, privat (nur Admin betroffen) → „Dieser Spieler ist privat. Ändern kann ihn nur der Ersteller.“ Bearbeiten, Löschen und die Notizknöpfe hängen an `isOwner`. Darunter die Notizen, neueste zuerst, je Notiz Datum (mit Heute/Gestern wie bisher), Gegner, Freitext; für den Ersteller je Notiz Bearbeiten und Löschen und der Knopf `Notiz hinzufügen`. Fußzeile: `Bearbeiten` und `Löschen` (mit Bestätigungsdialog, der auf die Notizen hinweist) nur für den Ersteller.
- Spieler-Formular (Dialog): Name (Pflicht), Geburtsjahr, Position, Fuß (Select), Größe in cm, aktueller Verein, Mannschaft/Altersklasse, Telefon, E-Mail, Social Media (Textarea, 2 Zeilen), Status (Select), Bewertung (Select: Keine Bewertung, 1–5), Quelle, Teilen mit (Select: `Nur ich` + Mannschaften; Admin alle Vereinsmannschaften, sonst die Teams mit `myRole==='coach'` aus `/api/teams`). Speichern/Abbrechen, Verwerfen-Rückfrage bei ungespeicherten Änderungen wie im bisherigen Formular. Eingaben `h-12`/`min-h-11`, Nummernfelder `inputMode="numeric"`. Feldmeldungen aus `shared/scouting.mjs` unter dem Feld, Serverfehler im Formularbanner. Nach dem Speichern zurück zur Liste bzw. Detail (wie Taktikseite: nach Anlegen zur Liste mit Hervorhebung und Meldung „Spieler gespeichert.“, nach Bearbeiten Detail aktualisieren).
- Notiz-Formular (Dialog): Datum (Pflicht, heute vorbelegt, nicht in Zukunft), Gegner/Spiel (optional, 120, Vorschläge aus den Notizen des Spielers), Freitext (optional, 1.000 Zeichen, Zähler, Warnung ab 900). Speichern/Abbrechen. Nach Speichern Detail neu laden, Meldung „Notiz gespeichert.“
- Meldungen (Toast/Statuszeile): `Spieler gespeichert.`, `Änderungen gespeichert.`, `Spieler gelöscht.`, `Notiz gespeichert.`, `Notiz gelöscht.`
- Kein Datenschutztext „keine Namen“ mehr; kein Freitext-Pflichtfeld. Tastaturbedienung, sichtbarer Fokus, beschriftete Eingaben, Zielgrößen 360/390/768/1280 px ohne horizontales Scrollen.

## 9. Aufräumen des alten Prototyps

Entfernt (Dateien gelöscht oder umgeschrieben):

- `supabase/migrations/20261219090000_scouting_observations.sql` (nie angewendet)
- `scripts/purge-scouting.mjs`, `tests/purge-scouting.test.mjs`
- `tests/scouting.sql`, `tests/scouting.test.mjs`, `tests/scouting-ui.test.mjs` (werden neu geschrieben)
- `scripts/apply-migrations.mjs`: `BLOCKED` und `RELEASE_SCOUTING` entfallen (keine gesperrte Migration mehr); `tests/apply-migrations.test.mjs` prüft nur noch Sortierung/Ausstehendes; `blocked`-Ausgabe darf leer bleiben oder verschwinden
- `scripts/database-schema.mjs`: alte Zeile entfernen, die beiden neuen Migrationen am Listenende anhängen (nicht an der alten Stelle, sonst überschreiben im Fresh-Install-Snapshot `20261227130000`/`20261227140000` die Scouting-Erweiterungen von Purge/Export)
- `docs/scouting-beobachtungen-spezifikation.md`, `docs/scouting-datenschutz-entscheidung.md`, `docs/scouting-abnahme-bogen.md`, `docs/scouting-abnahme-protokoll.md`, `docs/design/scouting/` (Mocks und UI-Konzept des verworfenen Prototyps)
- `docs/runbook-backup-restore.md`: Abschnitt 9 (Aufräumjob) entfällt; kurzer Hinweis, dass Scouting-Einträge von Hand gelöscht werden und im `pg_dump` liegen

Neu: `docs/scouting-datenschutz.md` (Inhalt nach §2, Datenschutzabsatz).

Angepasst: `README.md` Abschnitt „Scouting-Prototyp“ → „Scouting“ (Beschreibung, keine Migrationseinspielung nötig, Hinweis auf Freigabe der Migration durch den normalen Runner); `PROJEKT.md` (Scouting als Modul in der Bestands-Tabelle, „Weitere Module“ nur noch Social Media; Testzahl nach dem Lauf); `docs/superpowers/specs/2026-12-27-scouting-spieler-design.md` (dieses Dokument) ersetzt die alten Scouting-Dokumente als Planungsgrundlage.

## 10. Tests

- `tests/scouting.sql` (PGlite, in `tests/database.test.mjs` wie bisher gelistet): Spalten/Constraints der beiden Tabellen; RLS-Matrix aus §5.3 mit mindestens vier Nutzern (Ersteller, Coach derselben Mannschaft, Coach anderer Mannschaft, Admin, Spieler, fremder Verein); Teilen (Coach liest, kann nicht schreiben; `shared_team_id` auf fremde Mannschaft → Policy-Fehler); Kaskaden (Spieler löschen → Notizen weg; Mannschaft löschen → `shared_team_id` NULL; `auth.users` löschen → Spieler und Notizen weg); Datum morgen abgelehnt; Längen- und Wertegrenzen (`status`, `rating`, `foot`, `birth_year`, `height_cm`); Spaltenrechte (`created_by`, `workspace_id`, `player_id`, `created_at` nicht änderbar).
- `tests/scouting.test.mjs` (API mit Stub wie `tests/tactics-api.test.mjs`/`tests/api.test.mjs`): 401 ohne Sitzung, 405, 403 bei fremdem Origin, 403 für `player`; Liste mit `q`/`status` und Filterlogik; Detail mit Notizen und `isOwner`; POST/PUT/DELETE Spieler inkl. Teilungsrechte (Admin geteilte Mannschaft ok, Trainer nur gecoachte, fremde Mannschaft 403); PUT/DELETE fremder Eintrag 403; Notiz-CRUD nur durch Spieler-Ersteller; Validierungsmeldungen wörtlich; 413; 503 bei fehlendem Schema mit `code:'unavailable'`; `Cache-Control: no-store` auf Erfolg und Fehler; alle Fehlermeldungen aus §7.
- `tests/scouting-ui.test.mjs` (wie `tests/scouting-ui.test.mjs`/`tests/tactics-ui.test.mjs`, SSR/React-Testrenderer ohne Browser): Formularfelder und Pflichtregeln, Liste mit Suche/Statusfilter, Detail mit Notizen, Anlegen/Bearbeiten/Löschen, Notiz anlegen/ändern/löschen, geteilter Eintrag ohne Bearbeiten/Löschen, 403-Meldung, Fehler- und Leerzustände; 44-px-Klassen (`min-h-11`/`h-12`) an Knöpfen und Feldern.
- `tests/account-purge.sql` und `tests/user-data-export.sql`: um Spieler samt Notizen erweitern (Löschzähler, Exportfeld `scoutingPlayers`).
- `npm run test` (enthält `tests/database.test.mjs`), `npm run lint`, `npm run typecheck`, `npm run build`.

## 11. Was dem Umsetzer bleibt

- Aufteilung der Seite in Komponenten innerhalb von `src/components/` (eine Datei wie bisher oder Teile für Liste/Detail/Formulare) und exakte Klassennamen im bestehenden Design.
- Genaue Formulierung der Unterzeile und der Leer-/Fehlertexte, solange sie zu den bestehenden Seiten passen und die Meldungen aus §6/§7 wörtlich bleiben.
- Ob die Liste nach dem Anlegen hervorgehoben wird (wie bisher) oder die Detailansicht öffnet; festgelegt ist nur: nach Anlegen zurück in die Liste, nach Bearbeiten Detail aktualisiert, Meldungen aus §8.
- Aufteilung der Aufgaben und Reihenfolge im Plan; Migrationsdateien und Funktionsnamen sind festgelegt.
