# Scouting: Beobachtungen – Datenmodell, Schnittstelle und Rechte

Stand: 18.12.2026
Gilt für: Prototyp Spielbeobachtung (Datum, Gegner, Freitext) im Scouting-Modul (bisher `ComingSoon` in `src/App.jsx`).
Grundlage: [scouting-datenschutz-entscheidung.md](scouting-datenschutz-entscheidung.md) (Commit `5b84b9d`), [p3-rollenabgleich.md](p3-rollenabgleich.md), [loeschstrategie.md](loeschstrategie.md) (Kontolöschung), `supabase/migrations/20261122170000_team_coach_scope.sql` (`is_team_coach`, `is_workspace_admin`), `worker/events.mjs`, `shared/events.mjs`, [roadmap.md](roadmap.md) (Scouting).
Auftrag: t_7fd26e66. Umsetzung: t_ff811244. UI-Konzept: t_59936b81.

Verbindlich sind die Regelungen in §2 bis §7. Der SQL-Entwurf in §12 ist Orientierung und nicht angewendet. Abweichungen sind nur über §10 (offene Punkte) zulässig.

Nicht Umfang: Oberfläche und Wireframes, Spielerbezug, Fotos, Bewertungsskalen, Auswertungen, Datenschutzinformation im Profil, Ausbau des Rollenmodells.

## 1. Festlegungen in Kürze

| Frage | Festlegung |
| --- | --- |
| Tabelle | `public.scouting_observations`, eine Zeile je Beobachtung, gebunden an Verein und Mannschaft |
| Felder | Datum (Pflicht, Default heute), Gegner (optional, 120 Zeichen), Freitext (optional, 1.000 Zeichen) |
| Ersteller | `created_by` = angemeldete Person; kein Rollen-Snapshot |
| Frist | `delete_after` = `created_at` + 12 Monate, vom Trigger gesetzt, unveränderlich, harte Löschung |
| Rechte | Coach der Mannschaft und `owner`/`admin`; in der Datenbank durch RLS und Spaltenrechte durchgesetzt |
| Schnittstelle | `worker/scouting.mjs`, `/api/scouting/observations` (Liste, Detail, Anlegen, Bearbeiten, Löschen) |
| Löschjob | wöchentlich per Host-Cron über eine DB-Funktion (service_role), Prototyp bringt Funktion und Skript mit |
| Personenbezug | keiner: keine Spielerfelder, keine Verknüpfung zu `team_members` oder Spielerprofilen |

## 2. Datenmodell

### 2.1 Tabelle `public.scouting_observations`

Eine Beobachtung gehört zu genau einer Mannschaft. Der zusammengesetzte Fremdschlüssel `(team_id, workspace_id) → teams(id, workspace_id)` verhindert wie bei `events`, dass eine Mannschaft aus einem anderen Verein referenziert wird. Wird eine Mannschaft oder ein Verein gelöscht, werden ihre Beobachtungen hart mitgelöscht (`on delete cascade`).

### 2.2 Felder

DB-Spalten sind wie im Bestand englisch und snake_case, die API liefert camelCase (`worker/events.mjs`: `starts_at` → `startsAt`), die Oberfläche beschriftet deutsch.

| Auftragsfeld | DB-Spalte | Typ, Default, Constraints | API-Feld | Regel |
| --- | --- | --- | --- | --- |
| (Zuordnung) | `id` | `uuid`, PK, `default gen_random_uuid()` | `id` | nicht vom Client setzbar |
| (Verein) | `workspace_id` | `uuid not null`, FK `workspaces(id)` on delete cascade | – | aus `x-workspace-id`, nicht vom Client |
| (Mannschaft) | `team_id` | `uuid not null`, FK `(team_id, workspace_id) → teams(id, workspace_id)` on delete cascade | `teamId`, `teamName` | Pflicht; bei genau einer eigenen Mannschaft serverseitig gesetzt, beim Bearbeiten unveränderlich |
| `datum` | `observed_on` | `date not null default ((now() at time zone 'Europe/Berlin')::date)` | `date` | Pflicht, Default heute (Europe/Berlin), `2020-01-01` bis heute |
| `gegner` | `opponent` | `text not null default ''`, `check(char_length(opponent) <= 120)` | `opponent` | optional, höchstens 120 Zeichen |
| `freitext` | `note` | `text not null default ''`, `check(char_length(note) <= 1000)` | `note` | optional, höchstens 1.000 Zeichen, keine Inhaltsprüfung |
| `erstellt_von` | `created_by` | `uuid` (nullable), FK `auth.users(id)` on delete set null | `createdBy` | vom Server auf `auth.uid()` gesetzt; trägt keine Berechtigung. Bei harter Kontolöschung bleibt die Zeile, `created_by` wird NULL ([loeschstrategie.md](loeschstrategie.md)) |
| `erstellt_am` | `created_at` | `timestamptz not null default now()` | `createdAt` | unveränderlich |
| `geaendert_am` | `updated_at` | `timestamptz not null default now()` | `updatedAt` | Trigger setzt `now()` bei jedem UPDATE |
| `faellig_zur_loeschung` | `delete_after` | `timestamptz not null`, kein Default | `deleteAfter` | Trigger: `created_at + interval '12 months'`; unveränderlich; nicht von außen schreibbar |

**Zusätzlich, weil die Rechte-Matrix es verlangt:** `workspace_id` und `team_id`. Ohne Mannschaftsbindung ließe sich „Trainer nur eigene Mannschaft“ nicht durchsetzen.

**`erstellt_von` ohne Rolle:** Es wird nur die Konto-UUID gespeichert, kein Rollen-Snapshot zu dieser Beobachtung. Rollen werden bei jeder Anfrage aus `memberships` und `team_members` gelesen (`is_workspace_admin`, `is_team_coach`); ein gespeicherter Rollenwert würde veralten, sobald jemand herabgestuft wird, und wird von keiner Regel gebraucht. Die Spalte ist nullable mit `on delete set null`, weil die Beobachtung Inhalt der Mannschaft ist: Bei harter Kontolöschung wird der Autor anonymisiert, nicht der Eintrag gelöscht (Regel aus [loeschstrategie.md](loeschstrategie.md)); Berechtigungen hängen nicht an `created_by`.

**Keine Personen- oder Spieldaten:** kein Spielerfeld, keine Verknüpfung zu `team_members`, keine Bewertung, Kategorie, Fotos, Uhrzeit, Wettbewerb oder Ergebnis, kein Bezug zur Tabelle `events`. `opponent` ist freier Text (Vereinsname), kein Stammdatensatz.

**Abgeleitete Werte:** `teamName` kommt aus `teams.name` (Join). `deleteAfter` ist die gespeicherte Frist, nicht bei jeder Antwort neu gerechnet.

### 2.3 Trigger, Grants, Indizes

- **Trigger `scouting_observation_guard`** (BEFORE INSERT OR UPDATE, Funktion `private.guard_scouting_observation()`):
  - INSERT: setzt `delete_after := created_at + interval '12 months'` und `updated_at := created_at`. `delete_after` hat keinen Default und steht in keinem INSERT-Recht; er entsteht ausschließlich hier.
  - INSERT und UPDATE: lehnt `observed_on` vor `2020-01-01` oder nach heute (Europe/Berlin) ab (`errcode 23514` → 400).
  - UPDATE: lehnt Änderungen an `created_at`, `workspace_id`, `team_id`, `delete_after` ab (`errcode 42501`); `created_by` darf nur auf `NULL` wechseln (Kontolöschung, `on delete set null`), jede andere Änderung ebenfalls `42501`. Danach setzt der Trigger `updated_at := now()`. `authenticated` kann `updated_at` wegen des Spaltenrechts ohnehin nicht selbst schreiben; der Trigger greift dort, wo das Spaltenrecht fehlt (Tabelleneigentümer, `service_role`).
- **Grants** (Spaltenrechte, gegen direkten PostgREST-Zugriff):
  - `select` auf die ganze Tabelle, `delete` auf die Tabelle für `authenticated`.
  - `insert(workspace_id, team_id, created_by, observed_on, opponent, note)` für `authenticated`.
  - `update(observed_on, opponent, note)` für `authenticated` – damit sind `team_id`, `workspace_id`, `created_by`, `created_at`, `updated_at`, `delete_after` schon per Recht nicht änderbar.
  - `revoke all` von `public` und `anon`.
- **Indizes:** `(team_id, observed_on desc, created_at desc)`, `(workspace_id, observed_on desc, created_at desc)`, `(delete_after)` für den Löschjob.
- **Suchfunktion** `public.search_scouting_observations(wid uuid, search text default '', opponent text default '', team uuid default null, sort text default 'datum_ab', page_offset integer default 0, page_limit integer default 50)`: `security invoker` (wie `search_training_plans`), damit die RLS-Policies unverändert greifen. Siehe §4.2.

## 3. Rechte

### 3.1 Rollenbegriffe

| Begriff | Woher |
| --- | --- |
| Vereinsadministration | `memberships.role` in (`owner`, `admin`), geprüft über `private.is_workspace_admin(workspace_id)` |
| Coach der Mannschaft | `team_members.role = 'coach'` für diese Mannschaft, geprüft über `private.is_team_coach(team_id)` |
| Trainer ohne Mannschaft | Vereinsrolle `trainer`, aber keine `coach`-Zeile – hat kein Recht |
| Spieler | Vereinsrolle `player` – kein Recht, außer ausdrücklich als `coach` zugeordnet (§3.2) |
| Kassenwart | existiert im Rollenmodell nicht (siehe §9) |
| Löschjob | `service_role` (Host-Cron), umgeht RLS nur für die reine Löschfunktion |

Mehrere Mannschaften je Coach sind möglich (`team_members` kennt keine Obergrenze). Betreut eine Person eine Mannschaft als Coach und eine andere als Spieler, zählt nur die `coach`-Zeile.

### 3.2 Rechte-Matrix

| Recht | `owner`/`admin` | Coach der Mannschaft | Trainer ohne `coach`-Zeile | Coach einer anderen Mannschaft | `player` | Kassenwart |
| --- | --- | --- | --- | --- | --- | --- |
| Beobachtung anlegen | ja, vereinsweit | ja, eigene Mannschaft | nein | nein | nein | Rolle nicht vorhanden |
| Lesen (Liste, Detail) | ja, vereinsweit | ja, eigene Mannschaft | nein | nein | nein | – |
| Ändern | ja, vereinsweit | ja, eigene Mannschaft | nein | nein | nein | – |
| Löschen von Hand | ja, vereinsweit | ja, eigene Mannschaft | nein | nein | nein | – |
| Abgelaufene Einträge sehen | nein | nein | nein | nein | nein | – |
| Automatischer Löschjob | `service_role` (Cron), kein Personenrecht | – | – | – | – | – |

Zwei Punkte, die von den Terminen abweichen und hier bewusst so gelten (Entscheidung 1.2 der Datenschutzvorlage):

- **Löschen ist nicht auf die erstellende Person beschränkt.** Jede `coach`-Person der Mannschaft und die Vereinsadministration darf jede Beobachtung der Mannschaft ändern und löschen. Anders als bei `events` (`created_by` oder Admin) wird `created_by` nicht zum Löschkriterium, weil die Vorlage die Löschung „nur Coach der Mannschaft oder Vereinsadministration“ und nicht „nur Ersteller“ verlangt.
- **Wer eine Zeile sieht, darf sie auch ändern und löschen.** Die Mengen sind identisch; deshalb gibt es keine zeilenweisen `canEdit`/`canDelete`-Flags. Eine Zeile, die nicht sichtbar ist (fremde Mannschaft, fremder Verein, Frist abgelaufen), beantwortet die API mit 404.

Ein Trainer ohne `coach`-Zeile und ein `player` ohne `coach`-Zeile erhalten auf jedem Endpunkt 403 und sehen in der Datenbank keine Zeile. Einzige Ausnahme: Hat ein Administrator eine Person mit Vereinsrolle `player` ausdrücklich als `coach` einer Mannschaft eingetragen, ist diese `coach`-Zeile maßgeblich; DB und API behandeln die Person dann als Coach dieser Mannschaft (die API prüft `canManage` aus Admin-Rolle oder `coach`-Zeile, nicht aus `ctx.role === 'player'`). Die Vereinsrolle allein gewährt kein Recht.

### 3.3 Durchsetzung in der Datenbank (RLS)

`alter table public.scouting_observations enable row level security;` dazu vier Policies für `to authenticated`:

| Policy | Bedingung |
| --- | --- |
| `scouting_observation_read` (SELECT) | `(is_workspace_admin(workspace_id) or is_team_coach(team_id)) and delete_after > now()` |
| `scouting_observation_create` (INSERT) | `created_by = (select auth.uid()) and (is_workspace_admin(workspace_id) or is_team_coach(team_id))` |
| `scouting_observation_update` (UPDATE) | `using`: wie `read` (also auch `delete_after > now()`); `with check`: admin oder Coach |
| `scouting_observation_delete` (DELETE) | `is_workspace_admin(workspace_id) or is_team_coach(team_id)` |

Die API prüft dieselben Regeln zusätzlich für verständliche Meldungen; maßgeblich sind die Policies und Spaltenrechte. Ein Test gegen die DB allein (ohne Worker) muss dieselben Ergebnisse liefern.

### 3.4 Feldinhalte

`note` ist Freitext ohne automatische Inhaltsprüfung (Entscheidung 1.4). Verantwortlich ist die erfassende Person; der Hinweistext nach §5.3 steht am Feld. Verstöße entfernen Coach oder Vereinsadministration über die normale Bearbeitung oder Löschung. Es gibt bewusst keinen Filter, keine Stichwortliste und keinen KI-Check (zu unzuverlässig, im Prototyp nicht gebaut).

## 4. Schnittstelle

### 4.1 Endpunkte

Neues Modul `worker/scouting.mjs`, in `worker/api.mjs` neben `/api/events` eingetragen (nach der Anmeldeprüfung, also 401 ohne Sitzung). Jede Anfrage braucht Session-Cookie und Header `x-workspace-id`; `cloudContext(request)` liefert `user`, `workspaceId`, `role`. Schreiben nur per POST mit `action` wie bei `/api/events`; POST prüft `Origin === new URL(request.url).origin`, sonst 403. Antworten: `application/json`, `Cache-Control: no-store`.

| Nr. | Methode und Pfad | Zweck | Eingabe | Erfolg |
| --- | --- | --- | --- | --- |
| 1 | `GET /api/scouting/observations` | Liste mit Suche, Filter, Sortierung | Query: `q`, `gegner`, `teamId`, `sort`, `limit`, `offset` | 200 `{role, teams, observations, limit, offset, nextOffset}` |
| 2 | `GET /api/scouting/observations/detail?id=<uuid>` | Detail | `id` | 200 `{observation}` |
| 3 | `POST /api/scouting/observations` `{action:"create"}` | Anlegen | `teamId`?, `date`?, `opponent`?, `note`? | 200 `{observation}` |
| 4 | `POST /api/scouting/observations` `{action:"update"}` | Bearbeiten | `id`, `date`, `opponent`, `note` | 200 `{observation}` |
| 5 | `POST /api/scouting/observations` `{action:"delete"}` | Hart löschen | `id` | 200 `{ok:true}` |

`GET`-Endpunkte sind rein lesend. Andere Methoden als GET und POST: 405 `Methode nicht erlaubt.` Andere Pfade unter `/api/scouting/`: 404 `Nicht gefunden.`

**Warum POST mit `action` statt PUT/PATCH/DELETE:** `worker/api.mjs` und alle bestehenden Module (`events`, `storage`, `club`) arbeiten so; die CSRF-Prüfung gilt damit für jeden Schreibweg und der Adapter (`api/index.mjs`, `scripts/dev-api.mjs`) braucht keine Änderung.

**Wann 403 und wann 404:** Fehlt jedes Recht (Spieler, Trainer ohne `coach`-Zeile), antwortet jeder Endpunkt 403 `Scouting ist Trainern der Mannschaft und der Vereinsadministration vorbehalten.` Eine vorhandene, aber nicht sichtbare Beobachtung (andere Mannschaft, anderer Verein, abgelaufen) ergibt 404. Anlegen für eine Mannschaft, für die das Schreibrecht fehlt, ergibt 403 `Keine Berechtigung für diese Mannschaft.`

### 4.2 Liste

Query-Parameter:

| Parameter | Default | Regel | Wirkung |
| --- | --- | --- | --- |
| `q` | leer | ≤ 100 Zeichen, getrimmt | Teilstringsuche (case-insensitiv) nur im Freitext `note`; leere Eingabe = kein Filter |
| `gegner` | leer | ≤ 100 Zeichen, getrimmt | Teilstringfilter (case-insensitiv) nur in `opponent`; leere Eingabe = kein Filter |
| `teamId` | keiner | UUID | nur Zeilen dieser Mannschaft; bei fehlendem Recht auf die Mannschaft eine leere Liste, kein Fehler |
| `sort` | `datum_ab` | `datum_ab`, `datum_auf`, `erstellt_neu` | siehe unten; anderer Wert → 400 |
| `limit` | 50 | Ganzzahl 1–100 | Seitengröße; anderer Wert → 400 |
| `offset` | 0 | Ganzzahl 0–100000 | Versatz; ungültige Angabe → 400 |

Sortierung: `datum_ab` = `observed_on` absteigend, dann `created_at` absteigend; `datum_auf` = `observed_on` aufsteigend, dann `created_at` absteigend; `erstellt_neu` = `created_at` absteigend. Gleichstand entscheidet `id` aufsteigend. Gesucht wird mit `strpos(lower(text), lower(begriff)) > 0` wie in `search_training_plans` – keine LIKE-Muster, keine Sonderzeichenbehandlung, keine Umlautnormalisierung (`ä` findet nicht `ae`).

Ablauf im Worker:

1. `canManage = ['owner','admin'].includes(ctx.role) || coached.length > 0`. `coached` = `team_members?user_id=eq.<uid>&role=eq.coach&select=team_id`, mit den Mannschaften dieses Vereins geschnitten. Ist `canManage` falsch → 403.
2. `teams` = Mannschaften, für die geschrieben werden darf: Admin alle `teams?workspace_id=eq.<wid>`, sonst nur die geschnittenen `coach`-Mannschaften; je `{id, name}`, nach Name sortiert. Nicht nach `ctx.role` filtern: maßgeblich ist die `coach`-Zeile (§3.2).
3. Parameter prüfen (§5), dann `rpc/search_scouting_observations` mit `{wid, search:q, opponent:gegner, team:teamId ?? null, sort, page_offset:offset, page_limit:limit}` aufrufen. Die RLS filtert zusätzlich; eine fremde `teamId` liefert eine leere Liste.
4. Antwort zusammenbauen: `{role: ctx.role, teams, observations: rows.map(toObservation), limit, offset, nextOffset: rows.length===limit ? offset+limit : null}`.

`nextOffset` ist `null`, wenn die Seite nicht voll war. `limit` und `offset` werden in der Antwort als tatsächlich verwendete Werte zurückgegeben.

### 4.3 Detail

`GET /api/scouting/observations/detail?id=<uuid>`. `isUuid` prüfen (sonst 400). Zeile laden: `scouting_observations?id=eq.<id>&workspace_id=eq.<wid>&delete_after=gt.<now>&select=id,team_id,observed_on,opponent,note,created_by,created_at,updated_at,delete_after`. Keine Zeile → 404 `Beobachtung nicht gefunden oder abgelaufen.` `teamName` aus `teams` zum `team_id` ergänzen; Antwort `{observation}`.

### 4.4 Anlegen, Bearbeiten, Löschen

**Anlegen (`action:"create"`).** Body ≤ 8.000 Bytes, sonst 413. Eingabe nach §5 prüfen. Mannschaft bestimmen:

- `teamId` angegeben: muss in `teams` (§4.2 Schritt 2) liegen, sonst 403 `Keine Berechtigung für diese Mannschaft.`
- `teamId` fehlt: genau eine schreibbare Mannschaft → diese; mehrere → 400 `Bitte eine Mannschaft wählen.`; keine (Admin ohne Mannschaft) → 400 `Bitte zuerst eine Mannschaft anlegen.`

Dann Insert: `POST scouting_observations` mit `{workspace_id: ctx.workspaceId, team_id, created_by: ctx.user.id, observed_on, opponent, note}` und `return=representation`. `observed_on` nur senden, wenn `date` in der Anfrage stand; fehlt es, greift der DB-Default (heute, Europe/Berlin) und die Antwort enthält das gesetzte Datum. `delete_after`, `created_at`, `updated_at` sendet der Worker nicht. Antwort 200 `{observation}` mit `teamName`.

**Bearbeiten (`action:"update"`).** `id` und Eingabe prüfen; `date` ist hier Pflicht. `PATCH scouting_observations?id=eq.<id>&workspace_id=eq.<wid>&delete_after=gt.<now>` mit `{observed_on, opponent, note}` und `return=representation`. Keine Zeile → 404. `created_by`, `team_id`, `created_at`, `delete_after` werden nicht übertragen und sind auch per Spaltenrecht gesperrt; `teamId` in der Anfrage wird ignoriert (die Mannschaft einer Beobachtung wechselt nicht). Antwort 200 `{observation}` (teamName aus der Zeile).

**Löschen (`action:"delete"`).** `id` prüfen. Zuerst sichtbar? `scouting_observations?id=eq.<id>&workspace_id=eq.<wid>&delete_after=gt.<now>&select=id` – leer → 404. Dann `DELETE scouting_observations?id=eq.<id>&workspace_id=eq.<wid>` mit `return=minimal`. Es gibt keinen Papierkorb, kein `deleted_at` und keine Archivkopie: die Zeile ist danach weg. Ist sie zwischen Prüfung und Löschen schon entfernt, bleibt die Antwort 200 `{ok:true}`. Eine abgelaufene, aber noch nicht weggeräumte Zeile ist unsichtbar und wird wie eine fehlende behandelt (404); der Löschjob räumt sie weg.

### 4.5 Antwortobjekt `observation`

```jsonc
{
  "id": "7b1f0f5e-2b1f-4a5e-9d0e-3c9a1f2b4c6d",
  "teamId": "a2c1e0f4-1111-4222-8333-944455556666",
  "teamName": "C-Jugend",
  "date": "2026-12-14",                                  // Kalendertag, JJJJ-MM-TT
  "opponent": "SV Musterbach",                            // "" möglich
  "note": "Zweite Halbzeit: Kompaktheit im Mittelfeld ging verloren.", // "" möglich
  "createdBy": "c0000000-0000-4000-8000-000000000001",
  "createdAt": "2026-12-14T20:10:00.000Z",
  "updatedAt": "2026-12-14T20:10:00.000Z",
  "deleteAfter": "2027-12-14T20:10:00.000Z"              // harte Löschung ab diesem Zeitpunkt
}
```

Alle Zeitstempel sind UTC-ISO (`toISOString`-Form). `date` ist ein reines Kalenderdatum ohne Uhrzeit und Zeitzone. Feldnamen sind fest; zusätzliche Felder werden nicht geliefert. Die Listenantwort enthält in `teams` nur `{id, name}`. `createdBy` ist `null`, wenn das Konto des Erstellers hart gelöscht wurde; die Beobachtung bleibt dann bis zu ihrer Frist bestehen.

### 4.6 Fehlerantworten

Fehler haben die Form `{"error": "…"}` und `Cache-Control: no-store`. Die Meldungen sind wörtlich so auszuliefern.

| Status | Anlass | Meldung |
| --- | --- | --- |
| 401 | keine gültige Sitzung | `Bitte anmelden.` |
| 403 | kein Scouting-Recht (Spieler, Trainer ohne `coach`-Zeile) | `Scouting ist Trainern der Mannschaft und der Vereinsadministration vorbehalten.` |
| 403 | `teamId` beim Anlegen nicht schreibbar | `Keine Berechtigung für diese Mannschaft.` |
| 403 | POST mit fremdem `Origin` | `Anfrage nicht erlaubt.` |
| 400 | Eingabe ungültig | Meldung der Regel aus §5.1 |
| 404 | unbekannter Pfad unter `/api/scouting/` | `Nicht gefunden.` |
| 404 | Beobachtung unbekannt, fremd oder abgelaufen (Detail, Update, Delete) | `Beobachtung nicht gefunden oder abgelaufen.` |
| 405 | Methode weder GET noch POST | `Methode nicht erlaubt.` |
| 413 | Body über 8.000 Bytes | `Anfrage zu groß.` |
| 503 | Datenbank nicht erreichbar oder unerwarteter Fehler | `Beobachtungen konnten nicht geladen oder gespeichert werden. Bitte erneut versuchen.` |

Ein unerwarteter Fehler darf wie in `worker/events.mjs` mit `upstreamDetail(e)` einen Suffix aus HTTP-Status und Fehlercode der Datenbank tragen. Die serverseitige Protokollzeile enthält Status, Fehlercode und Tabellenname, aber keine Feldinhalte (kein `note`- oder `opponent`-Text, keine Personendaten). Ein 403 der Datenbank nach bestandener Worker-Prüfung (etwa wegen Rollenwechsel zwischen Prüfung und Schreiben) wird als 403 mit derselben Meldung wie oben ausgegeben.

## 5. Validierung

### 5.1 Regeln

Client und Server nutzen dieselben Grenzen aus `shared/scouting.mjs` (analog `shared/events.mjs`: `isUuid`, `cleanText`, `localDate`, `addDays` werden wiederverwendet). Der Server prüft jede Eingabe erneut; die Datenbank setzt Längen, Datum, Frist und Unveränderlichkeit zusätzlich durch.

| Feld | Regel | Bei Verstoß (API) |
| --- | --- | --- |
| Anfrage | JSON-Objekt, ≤ 8.000 Bytes; ungültiges JSON oder Array → 400 | `Ungültige Anfrage.` / `Anfrage zu groß.` (413) |
| `action` | `create`, `update`, `delete` | 400 `Unbekannte Aktion.` |
| `id` | UUID (Form wie `isUuid`) | 400 `Ungültige Beobachtung.` |
| `teamId` | UUID; bei `create` Pflicht nur, wenn mehrere Mannschaften schreibbar sind | 400 `Ungültige Mannschaft.` / `Bitte eine Mannschaft wählen.` / 403 `Keine Berechtigung für diese Mannschaft.` |
| `date` | `JJJJ-MM-TT`, echtes Kalenderdatum; bei `create` optional (Default heute Europe/Berlin), bei `update` Pflicht; nicht vor `2020-01-01`, nicht nach heute (Europe/Berlin) | 400 `Bitte ein gültiges Datum angeben (JJJJ-MM-TT).` / `Das Datum darf nicht in der Zukunft liegen.` |
| `opponent` | optional; `null` oder fehlend = `''`; nur String; `cleanText(value, 120)`: höchstens 120 Zeichen vor dem Trim, getrimmt gespeichert, keine Steuerzeichen außer Tab/Zeilenumbruch | 400 `Gegner: höchstens 120 Zeichen.` |
| `note` | optional; `null` oder fehlend = `''`; nur String; `cleanText(value, 1000)`: höchstens 1.000 Zeichen vor dem Trim, Zeilenumbrüche erlaubt, getrimmt gespeichert; keine Inhaltsprüfung | 400 `Freitext: höchstens 1.000 Zeichen.` |
| `q`, `gegner` (Query) | ≤ 100 Zeichen | 400 `Suche: höchstens 100 Zeichen.` |
| `sort` | `datum_ab`, `datum_auf`, `erstellt_neu` | 400 `Ungültige Sortierung.` |
| `limit`, `offset` | Ganzzahl; `limit` 1–100 (Default 50), `offset` 0–100000 (Default 0); keine Dezimalstellen, kein Text | 400 `Ungültige Seitenangabe.` |
| `created_by` | wird nie aus der Anfrage gelesen; Server setzt `ctx.user.id`, Policy verlangt `auth.uid()` | – |
| unbekannte Felder | werden ignoriert | – |
| `date`/`opponent`/`note` als Zahl, Objekt, Array | ungültig | 400 mit der Meldung des Feldes |

**Keine Pflichtfelder außer `date`.** Eine Beobachtung nur mit Datum ist gültig; es gibt keine Regel „Gegner oder Freitext“. (Zur Abweichung von der Formulierung in 1.4 der Datenschutzvorlage siehe §10, Punkt 2.)

Reihenfolge der Prüfung: `action` → `id` → Mannschaft → `date` → `opponent` → `note`. Es wird die erste zutreffende Meldung geliefert.

### 5.2 Umsetzung in `shared/scouting.mjs`

| Export | Inhalt |
| --- | --- |
| `SCOUTING_OPPONENT_MAX` | `120` |
| `SCOUTING_NOTE_MAX` | `1000` |
| `SCOUTING_MIN_DATE` | `'2020-01-01'` |
| `SCOUTING_RETENTION_MONTHS` | `12` (nur Doku/Konstante; die Frist rechnet der DB-Trigger) |
| `SCOUTING_SORTS` | `['datum_ab','datum_auf','erstellt_neu']` |
| `validObservationDate(value, {today})` | prüft Format, echtes Datum und Bereich; liefert `{ok, date}` oder `{ok:false, error}` mit deutschem Text |
| `defaultObservationDate(now)` | `localDate(now, 'Europe/Berlin')` |
| `validObservationInput(input, {mode, today})` | normalisiert `{date, opponent, note}` oder liefert `{ok:false, error}`; `mode` `'create'` (Datum optional) oder `'update'` (Datum Pflicht) |

Die Oberfläche nutzt `defaultObservationDate(Date.now())` als Vorbelegung des Datums und den Zeichenzähler gegen `SCOUTING_NOTE_MAX`; die Fehlermeldungen sind wörtlich dieselben wie in §4.6/§5.1.

### 5.3 Hinweistext am Freitextfeld

Pflicht am Eingabefeld, direkt über oder unter der Textarea, dauerhaft sichtbar (nicht nur als Tooltip), Zeichenzähler `0 / 1.000` daneben:

> Bitte nur das Mannschaftsverhalten und die Spielsituation beschreiben. Keine Namen, keine Einzelbewertungen, keine Angaben zu Gesundheit, Herkunft, Religion oder politischer Einstellung.

Der Wortlaut kann aus dem UI-Konzept (t_59936b81) übernommen werden, solange er diese vier Punkte nennt: Mannschaftsverhalten, keine Namen, keine Einzelbewertungen, keine besonderen Kategorien. Die Feldbeschriftungen sind „Datum“ (Pflicht, mit Hinweis), „Gegner“ und „Freitext“; der Pflichtfeld-Hinweis für „Datum“ steht am Datumsfeld und nicht am Freitext (Entscheidung 1.4, letzter Satz).

## 6. Aufbewahrung und Löschung

### 6.1 Frist

Jede Beobachtung wird **12 Monate nach Erstellung** hart gelöscht. Die Frist steht in `delete_after` und wird beim INSERT vom Trigger auf `created_at + interval '12 months'` gesetzt (Postgres-Semantik: gleicher Tag und gleiche Uhrzeit 12 Monate später; der 29.02. wird zum 28.02.). `updated_at` hat keine Wirkung auf die Frist; eine Bearbeitung verlängert sie nicht. Ein Archiv, Papierkorb, `deleted_at` oder Ausblenden-Flag gibt es nicht.

### 6.2 Abfragefilter

Abgelaufene Einträge sind ab `delete_after <= now()` unsichtbar, auch wenn der Löschjob noch nicht gelaufen ist:

| Stelle | Filter |
| --- | --- |
| RLS-Policy `scouting_observation_read` | `delete_after > now()` (gilt für Listenfunktion, Detailabfrage und jeden direkten PostgREST-Zugriff) |
| `search_scouting_observations` | zusätzlich `o.delete_after > now()` |
| Detail, Update, Delete im Worker | `delete_after=gt.<now>` in der Abfrage |
| UI | kein eigenes Ausblenden; was die API liefert, ist gültig |

### 6.3 Wöchentlicher Löschjob

| Punkt | Festlegung |
| --- | --- |
| Rhythmus | sonntags 02:30 Europe/Berlin (`30 2 * * 0`), also vor dem `pg_dump` um 03:00, damit der jüngste Dump keine bereits abgelaufenen Zeilen mehr enthält |
| Mechanik | Hermes-Cron, Modus `no_agent`, Wrapper `/opt/data/scripts/taktelio-scouting-purge.sh` → `node scripts/purge-scouting.mjs` im Repo (Muster: Backup-Job in [runbook-backup-restore.md](runbook-backup-restore.md), Abschnitt 3) |
| Datenbank | `scripts/purge-scouting.mjs` ruft per PostgREST `POST /rest/v1/rpc/purge_expired_scouting_observations` mit `apikey` und `Authorization: Bearer <service_role>`; die Funktion `private.purge_expired_scouting_observations()` (security definer, öffentlicher invoker-Wrapper) führt `delete from public.scouting_observations where delete_after <= now()` aus und liefert die Zahl der gelöschten Zeilen; `grant execute` nur an `service_role` (in einem `do`-Block mit `pg_roles`-Prüfung, weil die lokale PGlite-Testdatenbank die Rolle nicht kennt) |
| Zugangsdaten | `/opt/data/secrets/taktelio-scouting-purge.env`, Rechte 600, nur `TAKTELIO_SUPABASE_URL` und `TAKTELIO_SERVICE_ROLE_KEY`; niemals im Repo, in der Ausgabe oder im Log; Fehlermeldungen nennen nur Statuscode oder Fehlerkennung |
| Log | eine Zeile je Lauf in `/opt/data/logs/taktelio-scouting-purge.log`: `OK <ISO-UTC> deleted=<n>` oder `ERROR <ISO-UTC> <code>` |
| Meldung | Erfolg ist still; bei Fehler Exit-Code ≠ 0, der Hermes-Cron meldet das an den Local-Chat (wie beim Backup) |
| Zeitlimit | 15 Sekunden pro HTTP-Aufruf, Abbruch mit `AbortSignal.timeout`; keine Wiederholung in derselben Minute |
| Ausfall | Der Job ist nicht die einzige Sicherung: abgelaufene Zeilen bleiben durch §6.2 unsichtbar. Sie werden physisch erst entfernt, wenn der Job wieder läuft; das Log und die Fehlermeldung machen den Ausfall sichtbar |

Skript und DB-Funktion gehören zur Umsetzung (t_ff811244). Das Anlegen des Cron-Jobs und der Secret-Datei ist eine Host-Aktion auf dem Hermes-Server und braucht die Freigabe von Benni; sie ist nicht Teil des Prototyp-Auftrags. Der manuelle Lauf ist `node scripts/purge-scouting.mjs --verbose` (gibt die gelöschte Zahl auf stdout aus), analog zum Backup-Skript. Ein kurzer Abschnitt im Runbook (Log, manueller Lauf) wird bei der Umsetzung ergänzt.

### 6.4 Manuelles Löschen

Coach der Mannschaft und Vereinsadministration dürfen jederzeit von Hand löschen (§4.4, Aktion `delete`). Das ist die harte Löschung derselben Zeile, kein Soft-Delete.

### 6.5 Sicherungen

Beobachtungen liegen in `public.scouting_observations` und damit im wöchentlichen `pg_dump` des bestehenden Runbooks. Sicherungen rotieren nach 8 Wochen. Ein gelöschter Eintrag kann daher bis zum Ablauf dieser Rotation in älteren Dumps stehen; dieser Restpunkt ist in Entscheidung 1.3 bereits benannt und wird hier nicht anders gelöst.

## 7. Datenschutzinformation für Trainer (nicht Modellbestandteil)

Entscheidung 1.5 verlangt zusätzlich eine kurze Information im Bereich Profil/Verein. Sie ist kein Feld und nicht Teil dieses Prototyps (t_ff811244), sondern ein offener Restpunkt. Textvorschlag, damit er beim Einbau nicht neu erfunden wird:

> **Scouting-Beobachtungen.** Trainer können Spielbeobachtungen zum Mannschaftsverhalten erfassen (Datum, Gegner, Freitext). Zweck ist die Vorbereitung von Training und Spiel; Rechtsgrundlage ist das berechtigte Interesse des Vereins (Art. 6 Abs. 1 lit. f DSGVO). Sichtbar sind die Beobachtungen für die Trainer der jeweiligen Mannschaft und die Vereinsadministration. Jede Beobachtung wird 12 Monate nach Erstellung automatisch gelöscht; vorher können Coach und Vereinsadministration sie löschen. Bitte keine Spielernamen, keine Einzelbewertungen und keine Angaben zu Gesundheit, Herkunft, Religion oder politischer Einstellung eintragen. Ansprechpartner: der Verein.

## 8. Abdeckung der Datenschutz-Vorgaben

Jede Vorgabe aus `docs/scouting-datenschutz-entscheidung.md` ist auf Feldebene umgesetzt oder bewusst nicht umgesetzt:

| Vorgabe (Abschnitt) | Umsetzung |
| --- | --- |
| 1.1 nur Mannschaftsverhalten, kein Personenbezug | Modell enthält nur `observed_on`, `opponent`, `note`; keine Spieler-, Bewertungs- oder Kategorienfelder, keine Verknüpfung zu Spielerprofilen. `created_by` ist das Konto der erfassenden Trainerperson, kein Spielerbezug |
| 1.1 keine Rückmeldung an Spieler, keine Weitergabe, keine Veröffentlichung | kein Endpunkt und keine Policy für `player` oder `anon`; keine Freigabe-, Export- oder Teilen-Felder |
| 1.2 Anlegen/Lesen/Ändern/Löschen: Coach eigene Mannschaft, `owner`/`admin` vereinsweit | `team_id` Pflicht; Policies und API-Prüfung nach `is_team_coach(team_id)` / `is_workspace_admin(workspace_id)` (§3.2, §3.3) |
| 1.2 kein Zugriff für fremde Trainer | RLS liefert 0 Zeilen; API: Detail/Update/Delete 404, Anlegen 403, Liste leer |
| 1.2 kein Zugriff für Spieler | `player` ohne `coach`-Zeile hat keine Policy-Bedingung; API 403; Menü bereits `coachOnly` (Ausnahme: ausdrücklich als Coach zugeordnet, §3.2) |
| 1.2 Löschen enger als Ändern, nicht jeder Vereinstrainer | `scouting_observation_delete` nur Coach der Mannschaft oder Admin; ein Trainer ohne `coach`-Zeile hat kein einziges Recht |
| 1.2 Kassenwart | siehe §9: Rolle existiert nicht, keine Sonderregel |
| 1.3 harte Löschung 12 Monate nach Erstellung | `delete_after` = `created_at + interval '12 months'` (Trigger); `delete` auf die Zeile; kein Archiv, kein Papierkorb, kein `deleted_at` |
| 1.3 Frist aus `erstellt_am`, Änderung verlängert nicht | Trigger setzt `delete_after` nur beim INSERT; UPDATE lehnt jede Änderung daran ab (`42501`); Spaltenrecht schließt die Spalte aus |
| 1.3 Filter bei jeder Listenabfrage | `delete_after > now()` in der RLS-SELECT-Policy, in `search_scouting_observations` und in den Worker-Abfragen (§6.2) |
| 1.3 wöchentlicher Löschjob per Host-Cron | §6.3: `purge-scouting.mjs`, Hermes-Cron `30 2 * * 0`, DB-Funktion `purge_expired_scouting_observations` |
| 1.3 Löschen von Hand | Aktion `delete` für Coach/Admin (§6.4) |
| 1.3 keine Spielerstammdaten, keine Verknüpfung zu Spielerprofilen | kein Feld, kein Fremdschlüssel, kein Join auf `team_members` oder `auth.users`-Profile; `createdBy` wird nicht aufgelöst und ist bei gelöschtem Konto `null` |
| 1.3 Sicherung | Beobachtungen im bestehenden `pg_dump` enthalten; Rotation 8 Wochen unverändert (§6.5) |
| 1.4 Freitext max. 1.000 Zeichen | DB-CHECK `char_length(note) <= 1000`, `cleanText(note, 1000)`, Zähler in der Oberfläche (§2.2, §5.1, §5.3) |
| 1.4 Hinweistext am Feld | §5.3: fester Text mit vier Punkten, sichtbar am Feld; Zähler `0 / 1.000` |
| 1.4 Pflichtfeld-Hinweis „Datum“ getrennt vom Freitext | §5.3: Hinweis am Datumsfeld, nicht am Freitext; nur `date` ist Pflicht (§10, Punkt 2 zu „Gegner“) |
| 1.4 keine technische Inhaltsprüfung | §3.4: kein Filter, keine Stichwortliste, kein KI-Check; Verantwortung bei der erfassenden Person |
| 1.4 keine Pseudonymisierung nötig | kein Personenbezug, daher nichts zu pseudonymisieren (§9) |
| 1.5 keine Einwilligung, keine Einzelinformation | kein Einwilligungsfeld, keine Einwilligungstabelle; kein Personenbezug (§9) |
| 1.5 kurze Datenschutzinformation für Trainer | §7: Textvorschlag; Umsetzung im Bereich Profil/Verein nicht Teil dieses Prototyps |
| 1.5 Spielerbezug nur als eigenes Paket | §9: nicht umgesetzt; Erweiterung bräuchte neue Felder, Einwilligung, Information nach Art. 13/14 |
| 2 Auflage 1 (Zeichenlimit + Hinweis) | §2.2, §5.1, §5.3 |
| 2 Auflage 2 (Rechte in der DB) | §3.3, §3.2, Tests §11.1 |
| 2 Auflage 3 (Frist + Filter + Job + Handlöschung) | §6 |
| 2 Auflage 4 (keine Stammdaten, kein Spielerzugriff) | §2.2, §3.2, §9 |

## 9. Bewusst nicht umgesetzt

| Punkt | Begründung |
| --- | --- |
| Kassenwart-Rolle | Das Rollenmodell kennt keinen Kassenwart (`memberships.role` nur `owner`, `admin`, `trainer`, `player`). Es wird keine Rolle und keine Ausnahme angelegt; alle Policies lassen ausschließlich Coach und Vereinsadministration zu, jede andere Rolle fällt automatisch heraus. |
| Spielerbezug (Spielernamen, Einzelbewertungen, Bewertungsskalen, Spieler-ID) | Nicht Zweck (1.1). Wäre ein eigenes Paket mit Einwilligung, Information nach Art. 13/14 DSGVO und Minderjährigenregel (E1). Das Modell lässt sich dafür später um Felder erweitern, ohne die Rechte zu ändern. |
| Automatische Inhaltsprüfung des Freitexts | Entschieden in 1.4: unzuverlässig, nicht gebaut. Verantwortung bei der erfassenden Person, Korrektur durch Coach/Admin. |
| Einwilligung und Einzelinformation der Spieler | Ohne Personenbezug nicht erforderlich (1.5). |
| Pseudonymisierung | Ohne Personenbezug nicht erforderlich (1.4). |
| Verschlüsselung einzelner Felder über den Supabase-Standard hinaus | Keine besonderen Kategorien vorgesehen; keine Anforderung in der Vorlage. |
| Änderungshistorie, Audit- oder Zugriffsprotokoll | Nicht gefordert; würde personenbezogene Nutzungsdaten erzeugen. `updated_at` zeigt nur den letzten Stand. |
| Papierkorb, Archiv, Soft-Delete | Ausdrücklich ausgeschlossen (1.3: harte Löschung). |
| Rollen-Snapshot in `created_by` | Rollen werden je Anfrage geprüft (§2.2); ein gespeicherter Wert wäre nach Rollenwechsel falsch. |
| Mannschaft einer Beobachtung ändern | Nicht nötig und würde die Rechteprüfung verkomplizieren; falsche Zuordnung wird gelöscht und neu angelegt. |
| Verknüpfung zu `events` (Termin) | Der Prototyp kennt nur Datum, Gegner, Freitext; ein Terminbezug ist nicht gefordert und würde eine weitere Abhängigkeit schaffen. |
| Gegner als Pflichtfeld | Entscheidungsvorlage 1.4 nennt einen Pflichtfeld-Hinweis für „Datum“ und „Gegner“; Auftrag (t_7fd26e66) und UI-Auftrag (t_59936b81) führen „Gegner“ als optional, ebenso dieser Entwurf (§10, Punkt 2). |

## 10. Offene Punkte und Abstimmung

1. **Vereinsbestätigung** der fünf Antworten aus Abschnitt 3 der Datenschutzvorlage steht aus. Bis dahin gilt die Vorlage. Bei abweichender Antwort sind genau diese Stellen betroffen: Frist (`interval '12 months'` im Trigger, Texte, `deleteAfter`), Zeichenlimit (`SCOUTING_NOTE_MAX` + CHECK), Rechte (Policies + Matrix), Freitext-Hinweis (§5.3). Die Rechte- und Feldstruktur bleibt bei jeder dieser Antworten gleich.
2. **Gegner optional oder Pflicht?** 1.4 der Vorlage spricht von einem Pflichtfeld-Hinweis „Datum“ und „Gegner“; der Auftrag t_7fd26e66 nennt `gegner` optional, der UI-Auftrag t_59936b81 „keine Pflichtfelder außer Datum“. Diese Spezifikation folgt dem Auftrag: nur `date` ist Pflicht. Soll Gegner Pflicht werden, ist das eine Zeile in `shared/scouting.mjs` (`validObservationInput`), die Meldung `Bitte einen Gegner angeben.` und der Hinweis am Feld; die DB-Spalte könnte `not null` bleiben. Vor Umsetzung mit dem Verein klären.
3. **Mannschaftsauswahl in der Oberfläche.** Das UI-Konzept (t_59936b81) sieht kein Teamfeld vor. Bei genau einer schreibbaren Mannschaft braucht es auch keins (Server setzt `teamId`). `owner`/`admin` und Coaches mehrerer Mannschaften brauchen eine Auswahl aus `teams` (Antwort der Liste), sonst lässt sich nicht anlegen (400 „Bitte eine Mannschaft wählen.“). Die Umsetzung ergänzt ein Auswahlfeld nur, wenn `teams.length > 1`; das ist die einzige Ergänzung gegenüber den Wireframes.
4. **Hinweistext-Wortlaut** kommt aus dem UI-Konzept; inhaltlich bindend ist §5.3. Weicht der Wortlaut ab, gelten trotzdem die vier Punkte und die Grenze 1.000.
5. **Cron-Job und Secret-Datei** auf dem Hermes-Server sind Host-Aktionen (Freigabe Benni), nicht Teil von t_ff811244. Ohne sie bleiben abgelaufene Zeilen unsichtbar, werden aber nicht physisch gelöscht (§6.3).
6. **Datenschutzinformation im Profil** (§7) ist nicht Teil des Prototyps und bleibt offen.
7. **Harte Kontolöschung.** Die parallele Entscheidung [loeschstrategie.md](loeschstrategie.md) (Migration `20261219000000_account_hard_delete.sql`) anonymisiert Autorenspalten: Inhalt bleibt, `created_by` wird `NULL`, Fremdschlüssel `on delete set null`. `scouting_observations` folgt dem (§2.2). Der Fremdschlüssel deckt den Löschweg ab (das Auth-Konto wird in Schritt 6 der Kontolöschung gelöscht). Zusätzlich gehört in `private.purge_account_data` die Zeile `update public.scouting_observations set created_by=null where created_by=p_user;` – sie ist in der Kontolöschungs-Aufgabe zu ergänzen oder in der Scouting-Migration per `create or replace` nachzuziehen. Fehlt sie, ist der Effekt derselbe, nur einen Schritt später.

## 11. Abnahmekriterien und Tests

### 11.1 Datenbank (`tests/scouting.sql`, in `tests/database.test.mjs` aufnehmen)

Das Muster ist `tests/events.sql`: `set_config('request.jwt.claims', …)`, `set local role authenticated`, Prüfungen über `raise exception 'TEST: …'`.

1. **Spalten:** `public.scouting_observations` hat genau `id, workspace_id, team_id, observed_on, opponent, note, created_by, created_at, updated_at, delete_after`; kein Feld für Spieler, Bewertung, Kategorie, Foto oder Termin. RLS ist aktiv.
2. **Trigger:** INSERT setzt `delete_after = created_at + interval '12 months'` (und `updated_at = created_at`). UPDATE ändert `delete_after` nicht und erhöht `updated_at`. UPDATE auf `created_at`, `team_id`, `workspace_id` oder `delete_after` scheitert als `authenticated` am Spaltenrecht und als Tabelleneigentümer am Trigger (`42501`); setzt der Tabelleneigentümer `created_by` auf eine andere Kennung, ebenfalls `42501`. Der Wechsel von `created_by` auf `NULL` ist erlaubt (Kontolöschung).
3. **Datum:** Default `observed_on` ist heute in Europe/Berlin (`(now() at time zone 'Europe/Berlin')::date`); `2030-01-01` und `2019-12-31` werden abgelehnt; `2026-02-30` wird abgelehnt.
4. **Längen:** `note` mit 1.000 Zeichen wird angenommen, 1.001 abgelehnt; `opponent` mit 120 angenommen, 121 abgelehnt (DB-CHECK, unabhängig vom Worker).
5. **Rechte, je Rolle `authenticated`:**
   - Coach Mannschaft A legt an (mit `created_by = auth.uid()`), liest, ändert und löscht nur Zeilen von Mannschaft A.
   - Coach Mannschaft B (gleicher Verein) sieht 0 Zeilen von A, kann für A nicht anlegen (Policy), keine Zeile von A ändern oder löschen.
   - `owner`/`admin` liest, ändert und löscht Zeilen aller Mannschaften des Vereins.
   - `player` der Mannschaft A sieht 0 Zeilen und kann nicht anlegen.
   - Trainer ohne `coach`-Zeile sieht 0 Zeilen und kann nicht anlegen.
   - Verein 2 sieht die Zeilen von Verein 1 nicht; ein Insert mit `team_id` aus Verein 2 und `workspace_id` aus Verein 1 scheitert am zusammengesetzten Fremdschlüssel.
   - Insert mit fremdem `created_by` scheitert an der Policy.
6. **Frist:** Eine als Eigentümer eingefügte Zeile mit `created_at = now() - interval '13 months'` hat `delete_after` in der Vergangenheit. Als Coach und als Admin liefert SELECT sie nicht (0 Zeilen), UPDATE trifft sie nicht; `public.purge_expired_scouting_observations()` liefert 1, löscht genau diese Zeile und lässt frische Zeilen stehen; ein zweiter Aufruf liefert 0. `authenticated` darf die Funktion nicht ausführen.
7. **Suche/Sortierung:** `search_scouting_observations` liefert nur sichtbare, nicht abgelaufene Zeilen; `search` trifft nur `note`, `opponent` nur `opponent`, case-insensitiv; `datum_ab` (Standard), `datum_auf`, `erstellt_neu` sortieren wie §4.2; `page_limit` wird auf 100 begrenzt; `team` filtert; eine fremde `team`-ID liefert 0 Zeilen.
8. **Neuinstallation:** Die Migration ist in `scripts/database-schema.mjs` eingetragen (`tests/database.test.mjs` prüft das); `npm test` bleibt grün.
9. **Kontolöschung:** `delete from auth.users` für den Ersteller setzt `created_by = NULL`; die Zeile bleibt für Coach/Admin lesbar, änderbar und löschbar, bis die Frist abläuft (§10, Punkt 7).

### 11.2 API (`tests/scouting.test.mjs`, `globalThis.fetch` als Stub wie `tests/api.test.mjs`)

1. Ohne Sitzung 401; `PUT` 405; `POST` mit fremdem `Origin` 403, ohne jeden Datenbankaufruf.
2. `player` und Trainer ohne `coach`-Zeile: jeder Endpunkt 403.
3. `GET` Liste: reicht `q`, `gegner`, `teamId`, `sort`, `limit`, `offset` als `search`, `opponent`, `team`, `sort`, `page_offset`, `page_limit` an `rpc/search_scouting_observations` weiter; `role`, `teams` (Admin: alle, Coach: nur eigene `coach`-Mannschaften, auch wenn er daneben Spieler einer anderen Mannschaft ist), `nextOffset` stimmen; Antwort enthält `date`, `opponent`, `note`, `createdBy`, `createdAt`, `updatedAt`, `deleteAfter`, `teamId`, `teamName`.
4. `GET` Detail: unbekannte/abgelaufene/fremde `id` → 404; ungültige `id` → 400.
5. `create`: ohne `date` wird `observed_on` nicht gesendet (DB-Default) und die Antwort trägt das Datum; `created_by` = Konto des Aufrufers, `workspace_id` = `x-workspace-id`; ohne `teamId` bei genau einer Mannschaft wird `team_id` gesetzt, bei zwei → 400, bei Admin ohne Mannschaft → 400; `teamId` ohne Recht → 403.
6. `update`: sendet nur `observed_on`, `opponent`, `note`; `date` fehlt → 400; fremde/abgelaufene `id` → 404; `teamId` in der Anfrage wird nicht übertragen.
7. `delete`: prüft Sichtbarkeit und sendet danach `DELETE`; fremde/abgelaufene `id` → 404; bereits entfernte Zeile → 200.
8. Validierung: `note` 1.001 → 400, 1.000 → 200; `opponent` 121 → 400; Datum morgen → 400, `2026-02-30` → 400, `14.12.2026` → 400; `sort=foo` → 400; `limit=0`, `limit=abc`, `offset=-1` → 400; `action=foo` → 400; unbekannte Felder werden ignoriert; Body > 8.000 Bytes → 413.
9. Antworten haben `Cache-Control: no-store`; Fehlermeldungen sind wörtlich die aus §4.6/§5.1.

### 11.3 Oberfläche (t_ff811244, gegen diese Spec)

- Formular: Datum vorbelegt mit heute, Gegner, Freitext mit Zähler `0 / 1.000` und Hinweistext nach §5.3; Speichern/Abbrechen.
- Liste: Datum absteigend, Filter nach Gegner, Suche im Freitext, Detail/Bearbeiten/Löschen; Fehlermeldungen deutsch; nach Reload bleiben die Daten erhalten.
- Keine Pflicht außer Datum; ein Eintrag nur mit Datum ist speicherbar.
- Sichtbar nur für Coach/Admin; ein Trainer ohne Mannschaft und ein Spieler sehen eine verständliche Meldung (403-Text), keine leere Liste mit Anlegen-Knopf.

### 11.4 Prüfbefehle

`npm test` (enthält `tests/database.test.mjs` mit `tests/scouting.sql` und `tests/scouting.test.mjs`), `npm run build`, `npm run typecheck`, `npm run lint`.

## 12. Anhang: SQL-Entwurf (nicht angewendet)

Dateiname bei Umsetzung: `supabase/migrations/20261219090000_scouting_observations.sql` (im Baum liegt inzwischen `20261219000000_account_hard_delete.sql`, die Scouting-Migration kommt danach), Eintrag in `scripts/database-schema.mjs`. Verbindlich sind die Regeln in §2 bis §6. Der Entwurf ist am 18.12.2026 gegen PGlite gelaufen (frisches Schema aus `scripts/database-schema.mjs` plus Auth-Fixture wie `tests/fixtures/database.mjs`, Prüfskript außerhalb des Repos): 47 von 47 Prüfungen bestanden – Anlegen und Default-Datum, Frist 12 Monate, Unveränderlichkeit (Spaltenrecht und Trigger), Rechte für Coach A, Coach B, Spieler, Trainer ohne `coach`-Zeile, Admin und fremden Verein, Datums- und Längengrenzen, unsichtbare abgelaufene Zeilen, Löschfunktion (auch als `service_role`, nicht als `authenticated`), Suche, Filter, Sortierung, Seitengrenzen sowie harte Kontolöschung (`delete from auth.users` → `created_by NULL`, Zeile bleibt). Nicht abgedeckt: PostgREST-Verhalten (Header, Statusabbildung) und der Worker; die eigentlichen Regressionstests `tests/scouting.sql` und `tests/scouting.test.mjs` entstehen in t_ff811244 nach §11.

```sql
create table public.scouting_observations (
 id uuid primary key default gen_random_uuid(),
 workspace_id uuid not null references public.workspaces(id) on delete cascade,
 team_id uuid not null,
 observed_on date not null default ((now() at time zone 'Europe/Berlin')::date),
 opponent text not null default '' check(char_length(opponent)<=120),
 note text not null default '' check(char_length(note)<=1000),
 created_by uuid references auth.users(id) on delete set null,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 delete_after timestamptz not null,
 foreign key(team_id,workspace_id) references public.teams(id,workspace_id) on delete cascade,
 check(observed_on>=date '2020-01-01')
);
create index scouting_observations_team_date on public.scouting_observations(team_id,observed_on desc,created_at desc);
create index scouting_observations_workspace_date on public.scouting_observations(workspace_id,observed_on desc,created_at desc);
create index scouting_observations_delete_after on public.scouting_observations(delete_after);

alter table public.scouting_observations enable row level security;
revoke all on public.scouting_observations from public,anon,authenticated;
grant select on public.scouting_observations to authenticated;
grant insert(workspace_id,team_id,created_by,observed_on,opponent,note) on public.scouting_observations to authenticated;
grant update(observed_on,opponent,note) on public.scouting_observations to authenticated;
grant delete on public.scouting_observations to authenticated;

create policy scouting_observation_read on public.scouting_observations for select to authenticated
 using((private.is_workspace_admin(workspace_id) or private.is_team_coach(team_id)) and delete_after>now());
create policy scouting_observation_create on public.scouting_observations for insert to authenticated
 with check(created_by=(select auth.uid()) and (private.is_workspace_admin(workspace_id) or private.is_team_coach(team_id)));
create policy scouting_observation_update on public.scouting_observations for update to authenticated
 using((private.is_workspace_admin(workspace_id) or private.is_team_coach(team_id)) and delete_after>now())
 with check(private.is_workspace_admin(workspace_id) or private.is_team_coach(team_id));
create policy scouting_observation_delete on public.scouting_observations for delete to authenticated
 using(private.is_workspace_admin(workspace_id) or private.is_team_coach(team_id));

create or replace function private.guard_scouting_observation() returns trigger
language plpgsql set search_path='' as $$
begin
 if new.observed_on<date '2020-01-01' or new.observed_on>(now() at time zone 'Europe/Berlin')::date then
  raise exception 'Ungültiges Beobachtungsdatum.' using errcode='23514';
 end if;
 if tg_op='INSERT' then
  new.delete_after:=new.created_at+interval '12 months';
  new.updated_at:=new.created_at;
 else
  if new.created_at is distinct from old.created_at
   or new.workspace_id is distinct from old.workspace_id
   or new.team_id is distinct from old.team_id
   or new.delete_after is distinct from old.delete_after
   or (new.created_by is distinct from old.created_by and new.created_by is not null) then
   raise exception 'Unveränderliches Feld einer Beobachtung.' using errcode='42501';
  end if;
  new.updated_at:=now();
 end if;
 return new;
end $$;
create trigger scouting_observation_guard before insert or update on public.scouting_observations
 for each row execute function private.guard_scouting_observation();

create function public.search_scouting_observations(
 wid uuid, search text default '', opponent text default '', team uuid default null,
 sort text default 'datum_ab', page_offset integer default 0, page_limit integer default 50)
returns table(id uuid, team_id uuid, team_name text, observed_on date, opponent text, note text,
 created_by uuid, created_at timestamptz, updated_at timestamptz, delete_after timestamptz)
language sql stable security invoker set search_path='' as $$
 with term as (select lower(btrim(coalesce(search,''))) as q, lower(btrim(coalesce(opponent,''))) as g)
 select o.id,o.team_id,t.name,o.observed_on,o.opponent,o.note,o.created_by,o.created_at,o.updated_at,o.delete_after
 from public.scouting_observations o
 join public.teams t on t.id=o.team_id
 cross join term
 where o.workspace_id=wid
  and o.delete_after>now()
  and (team is null or o.team_id=team)
  and (term.q='' or strpos(lower(o.note),term.q)>0)
  and (term.g='' or strpos(lower(o.opponent),term.g)>0)
 order by
  case when sort='datum_auf' then o.observed_on end asc,
  case when sort not in ('datum_auf','erstellt_neu') then o.observed_on end desc,
  case when sort='erstellt_neu' then o.created_at end desc,
  case when sort<>'erstellt_neu' then o.created_at end desc,
  o.id
 limit greatest(1,least(coalesce(page_limit,50),100))
 offset greatest(0,coalesce(page_offset,0))
$$;
revoke all on function public.search_scouting_observations(uuid,text,text,uuid,text,integer,integer) from public,anon;
grant execute on function public.search_scouting_observations(uuid,text,text,uuid,text,integer,integer) to authenticated;

create or replace function private.purge_expired_scouting_observations() returns integer
language plpgsql security definer set search_path='' as $$
declare removed integer;
begin
 delete from public.scouting_observations where delete_after<=now();
 get diagnostics removed = row_count;
 return removed;
end $$;
create function public.purge_expired_scouting_observations() returns integer
language sql security invoker set search_path='' as $$ select private.purge_expired_scouting_observations() $$;
revoke all on function private.purge_expired_scouting_observations(),public.purge_expired_scouting_observations() from public,anon,authenticated;
do $$ begin
 if exists(select 1 from pg_roles where rolname='service_role') then
  grant execute on function private.purge_expired_scouting_observations(),public.purge_expired_scouting_observations() to service_role;
 end if;
end $$;
```

Hinweise zur Umsetzung:

- `service_role` gibt es nur in Supabase; die lokale PGlite-Testdatenbank (`tests/fixtures/database.mjs`) kennt nur `anon` und `authenticated`. Deshalb steht der `grant` in einem `do`-Block mit `pg_roles`-Prüfung (Muster wie `to_regclass('storage.objects') is null` in `20261206120000_images.sql`). Ohne Rolle bleibt das Ausführungsrecht entzogen; in Supabase erhält sie es.
- `search_scouting_observations` hat einen Parameter `opponent` und eine Ausgabespalte `opponent`; im Funktionsrumpf durchgehend `o.opponent` und `term.g` verwenden. Falls PGlite oder Postgres mehrdeutig meldet, Parameter auf `p_search`, `p_opponent`, `p_team`, `p_sort`, `p_offset`, `p_limit` umbenennen und im Worker dieselben Namen verwenden.
- `now() at time zone 'Europe/Berlin'` ist absichtlich fest verdrahtet (wie `DEFAULT_TIME_ZONE` in `shared/events.mjs`); der heutige Tag des Prototyps ist Berliner Zeit.
- Die Policies rufen ausschließlich `private.is_workspace_admin` und `private.is_team_coach` aus `20261122170000_team_coach_scope.sql`; für `team_members.role = 'coach'` genügt das. Keine neue Hilfsfunktion nötig.
- `authenticated` hat kein Ausführungsrecht auf die Löschfunktion (`revoke`); sie wird nur von `service_role` aufgerufen.
