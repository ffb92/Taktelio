# Scouting: Spieler-Notizblock Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Das Scouting-Modul wird ein Spieler-Notizblock: Spielerprofil mit festen Feldern, beliebig viele datierte Notizen, Teilen per Mannschaft, keine automatische Löschung; der alte Mannschafts-Beobachtungs-Prototyp verschwindet.

**Architecture:** Zwei neue Tabellen `scouting_players` und `scouting_notes` mit RLS nach dem Muster der Taktikseite (Ersteller schreibt, Teilung über `shared_team_id`, Trainer der Mannschaft und Admins lesen). Gemeinsame Regeln und Meldungen in `shared/scouting.mjs`, eine Worker-API unter `/api/scouting/players` und `/api/scouting/notes`, eine neu geschriebene Seite `src/components/Scouting.jsx`. Kontolöschung und Datenexport werden in einer Folgemigration erweitert.

**Tech Stack:** React/Vite, Tailwind, shadcn/ui, Cloudflare Worker (ESM, `worker/storage.mjs`), Supabase/Postgres (RLS, Migrationen), node --test, PGlite, JSDOM/@testing-library/react.

**Spec:** `docs/superpowers/specs/2026-12-27-scouting-spieler-design.md` (verbindlich; beim Arbeiten mitlesen).

## Global Constraints

- Arbeitsort: Worktree `/opt/data/workspace/Taktelio-scouting`, Branch `feature/scouting-spieler` (`node_modules` ist ein Symlink auf die Hauptkopie; nicht anfassen).
- Keine neuen Abhängigkeiten (`package.json` bleibt unverändert).
- UI-Texte, Meldungen und Kommentare auf Deutsch, knapp, ohne Emojis. Meldungen aus Spec §6/§7 wörtlich.
- Commits klein, deutsch, Betreff ohne Umlaute. Nur die im Brief genannten Pfade committen (`git add -- <pfade>`), nie `git add -A`. Kein Push, kein Deployment.
- API: JSON camelCase, `Cache-Control: no-store`; Schreibmethoden nur mit `Origin === origin`, sonst 403 `Anfrage nicht erlaubt.`; Rolle `player` überall 403 `Dieser Bereich ist Trainern vorbehalten.`
- DB: RLS- und Grant-Muster wie `supabase/migrations/20261227120000_tactics.sql`; neue Migrationen stehen in `scripts/database-schema.mjs` am Listenende.
- Oberfläche: Knöpfe, Eingaben und Aktionsflächen mindestens 44 px hoch (`min-h-11`/`h-12`), beschriftete Eingaben, sichtbarer Fokus, kein horizontales Scrollen bei 360 px.
- Prüfbefehle: `npm run test`, `npm run lint`, `npm run typecheck`, `npm run build`. Bestehende Tests zu Taktik, Konto, Export, Terminen, Plan und Katalog müssen grün bleiben.
- TDD: erst Test schreiben, rot laufen lassen, dann implementieren, grün laufen lassen, committen.

## Review Focus

Diese Fälle sind im Designdokument nur mittelbar enthalten; jede Zeile ist in der genannten Task mit Test abgesichert.

1. Manipulierter Client schickt falsche Typen, ungültige UUIDs, übergroße Bodies oder Arrays: Ergebnis ist 400/413 mit deutscher Meldung, nie 500, und nichts wird halb gespeichert (Task 3).
2. Geteilter Spieler, gelesen von einem Trainer der Mannschaft: lesen klappt, `PUT`/`DELETE` und alle Notiz-Schreibwege ergeben 403; wird die geteilte Mannschaft gelöscht, bleibt der Spieler privat beim Ersteller (Task 1, Task 3, Task 4).
3. Admin öffnet den privaten Spieler eines anderen Trainers: sieht die Daten, aber keine Bearbeiten-/Löschen-Knöpfe, kein Kennzeichen `Geteilt`, und Schreibzugriffe ergeben 403 (Task 4).
4. Suche `q` mit `%`, `_`, Anführungszeichen oder Umlauten: kein Muster-/Wildcard-Verhalten, kein Absturz, trifft nur eigene und geteilte Spieler (Task 3, Task 4).
5. Kontolöschung und Datenexport mit Spielern und Notizen: kein Fremdschlüsselfehler, Export enthält Spieler samt Notizen, Purge zählt `scouting_notes` und `scouting_players` und lässt fremde Zeilen stehen (Task 2).

---

### Task 1: Datenbank Spieler und Notizen, Altlast entfernen

**Files:**
- Create: `supabase/migrations/20261227150000_scouting_players.sql`
- Delete: `supabase/migrations/20261219090000_scouting_observations.sql`, `scripts/purge-scouting.mjs`, `tests/purge-scouting.test.mjs`
- Modify: `scripts/database-schema.mjs`, `scripts/apply-migrations.mjs`, `tests/apply-migrations.test.mjs`
- Test: `tests/scouting.sql` (Inhalt komplett ersetzen; Eintrag in `tests/database.test.mjs` bleibt)

**Interfaces:**
- Produces: Tabellen `public.scouting_players` (Spalten exakt wie unten) und `public.scouting_notes` (Spalten exakt wie unten), Policies `scouting_players_read/create/update/delete`, `scouting_notes_read/create/update/delete`, Grantee für `authenticated`.

- [ ] **Step 1: Migration schreiben** `supabase/migrations/20261227150000_scouting_players.sql` mit genau diesem SQL:

```sql
-- Scouting: Spielerprofil und datierte Notizen. Der Ersteller schreibt und
-- teilt per Mannschaft; Trainer der geteilten Mannschaft und Vereinsadmins
-- lesen. Eintraege gehoeren der Person (Kontoloeschung kaskadiert).
create table public.scouting_players (
 id uuid primary key default gen_random_uuid(),
 workspace_id uuid not null references public.workspaces(id),
 created_by uuid not null references auth.users(id) on delete cascade,
 shared_team_id uuid references public.teams(id) on delete set null,
 name text not null check(char_length(name) between 1 and 120),
 birth_year smallint check(birth_year is null or birth_year between 1940 and 2100),
 position text not null default '' check(char_length(position)<=60),
 foot text not null default '' check(foot in ('','left','right','both')),
 height_cm smallint check(height_cm is null or height_cm between 100 and 250),
 current_club text not null default '' check(char_length(current_club)<=120),
 current_team text not null default '' check(char_length(current_team)<=80),
 phone text not null default '' check(char_length(phone)<=40),
 email text not null default '' check(char_length(email)<=120),
 social_media text not null default '' check(char_length(social_media)<=300),
 status text not null default 'new' check(status in ('new','watching','contact','trial','signed','declined')),
 rating smallint check(rating is null or rating between 1 and 5),
 source text not null default '' check(char_length(source)<=120),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index scouting_players_owner_updated on public.scouting_players(workspace_id,created_by,updated_at desc);
create index scouting_players_shared_updated on public.scouting_players(shared_team_id,updated_at desc);

create table public.scouting_notes (
 id uuid primary key default gen_random_uuid(),
 workspace_id uuid not null references public.workspaces(id),
 player_id uuid not null references public.scouting_players(id) on delete cascade,
 created_by uuid not null references auth.users(id) on delete cascade,
 observed_on date not null default ((now() at time zone 'Europe/Berlin')::date)
  check(observed_on>=date '2020-01-01' and observed_on<=((now() at time zone 'Europe/Berlin')::date)),
 opponent text not null default '' check(char_length(opponent)<=120),
 note text not null default '' check(char_length(note)<=1000),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index scouting_notes_player_date on public.scouting_notes(player_id,observed_on desc,created_at desc);

alter table public.scouting_players enable row level security;
alter table public.scouting_notes enable row level security;
grant select,insert,delete on public.scouting_players,public.scouting_notes to authenticated;
grant update(name,birth_year,position,foot,height_cm,current_club,current_team,phone,email,social_media,status,rating,source,shared_team_id,updated_at) on public.scouting_players to authenticated;
grant update(observed_on,opponent,note,updated_at) on public.scouting_notes to authenticated;

create policy scouting_players_read on public.scouting_players for select to authenticated
 using(
  (created_by=(select auth.uid()) and workspace_id in(select workspace_id from public.memberships where user_id=(select auth.uid())))
  or (shared_team_id is not null and private.team_workspace(shared_team_id)=workspace_id and private.is_team_coach(shared_team_id))
  or private.is_workspace_admin(workspace_id)
 );

create policy scouting_players_create on public.scouting_players for insert to authenticated
 with check(
  created_by=(select auth.uid())
  and workspace_id in(select workspace_id from public.memberships where user_id=(select auth.uid()))
  and (shared_team_id is null or (private.team_workspace(shared_team_id)=workspace_id
       and (private.is_team_coach(shared_team_id) or private.is_workspace_admin(workspace_id))))
 );

create policy scouting_players_update on public.scouting_players for update to authenticated
 using(created_by=(select auth.uid()) and workspace_id in(select workspace_id from public.memberships where user_id=(select auth.uid())))
 with check(
  created_by=(select auth.uid())
  and workspace_id in(select workspace_id from public.memberships where user_id=(select auth.uid()))
  and (shared_team_id is null or (private.team_workspace(shared_team_id)=workspace_id
       and (private.is_team_coach(shared_team_id) or private.is_workspace_admin(workspace_id))))
 );

create policy scouting_players_delete on public.scouting_players for delete to authenticated
 using(created_by=(select auth.uid()) and workspace_id in(select workspace_id from public.memberships where user_id=(select auth.uid())));

create policy scouting_notes_read on public.scouting_notes for select to authenticated
 using(exists(select 1 from public.scouting_players p where p.id=scouting_notes.player_id and p.workspace_id=scouting_notes.workspace_id));

create policy scouting_notes_create on public.scouting_notes for insert to authenticated
 with check(
  created_by=(select auth.uid())
  and workspace_id in(select workspace_id from public.memberships where user_id=(select auth.uid()))
  and exists(select 1 from public.scouting_players p where p.id=scouting_notes.player_id and p.workspace_id=scouting_notes.workspace_id and p.created_by=(select auth.uid()))
 );

create policy scouting_notes_update on public.scouting_notes for update to authenticated
 using(created_by=(select auth.uid()) and exists(select 1 from public.scouting_players p where p.id=scouting_notes.player_id and p.workspace_id=scouting_notes.workspace_id and p.created_by=(select auth.uid())))
 with check(created_by=(select auth.uid()) and exists(select 1 from public.scouting_players p where p.id=scouting_notes.player_id and p.workspace_id=scouting_notes.workspace_id and p.created_by=(select auth.uid())));

create policy scouting_notes_delete on public.scouting_notes for delete to authenticated
 using(created_by=(select auth.uid()) and exists(select 1 from public.scouting_players p where p.id=scouting_notes.player_id and p.workspace_id=scouting_notes.workspace_id and p.created_by=(select auth.uid())));
```

In den Notiz-Policies ist die äußere Tabelle mit `scouting_notes.` qualifiziert, damit `scouting_notes.workspace_id` nicht mit `p.workspace_id` verwechselt wird.

- [ ] **Step 2: Tests schreiben** `tests/scouting.sql` nach dem Muster von `tests/events.sql`/`tests/tactics.sql` (`begin;`, `set_config('request.jwt.claims', …)`, `set local role authenticated`, Prüfungen mit `raise exception 'TEST: …'`). Inhalt: vier Nutzer (Ersteller A, Coach B derselben Mannschaft, Trainer C ohne `coach`-Zeile, Spieler P; dazu ein zweiter Verein und ein Admin), zwei Mannschaften im Verein 1 (M1, M2). Geprüft wird:

1. Spalten: `scouting_players` hat genau `id, workspace_id, created_by, shared_team_id, name, birth_year, position, foot, height_cm, current_club, current_team, phone, email, social_media, status, rating, source, created_at, updated_at`; `scouting_notes` genau `id, workspace_id, player_id, created_by, observed_on, opponent, note, created_at, updated_at`; beide mit RLS aktiv.
2. RLS Spieler: A legt privaten Spieler an und sieht ihn; Coach der Mannschaft M1 und Trainer C sehen ihn nicht, solange `shared_team_id` null ist; nach Teilung an M1 sieht der Coach von M1 ihn, kann ihn aber nicht ändern oder löschen (0 Zeilen bei UPDATE/DELETE), und ein INSERT mit `created_by` eines anderen scheitert; Trainer C und Spieler P sehen nichts; Admin sieht alle Spieler des Vereins; Verein 2 sieht nichts; `shared_team_id` auf eine Mannschaft aus Verein 2 scheitert an der Policy.
3. Werte: `name` leer oder 121 Zeichen abgelehnt; `status='foo'` abgelehnt; `rating=6` abgelehnt; `foot='x'` abgelehnt; `birth_year=1900` und `height_cm=50` abgelehnt; `opponent` 121 und `note` 1001 abgelehnt.
4. Spaltenrechte: als `authenticated` schlagen UPDATE auf `created_by`, `workspace_id`, `created_at` (Spieler) und `player_id`, `created_by` (Notiz) fehl; `updated_at` und die erlaubten Felder gehen.
5. Notizen: A legt Notiz an (Default `observed_on` = heute Europe/Berlin); fremder `created_by` scheitert; Coach von M1 liest die Notiz nach Teilung, kann aber weder anlegen noch ändern noch löschen; Trainer C und Spieler P sehen sie nicht.
6. Datum: `observed_on` morgen und `2019-12-31` werden abgelehnt.
7. Kaskaden: Spieler löschen löscht seine Notizen mit; Mannschaft M1 löschen setzt `shared_team_id` auf NULL (Spieler bleibt); `delete from auth.users` für A entfernt Spieler und Notizen.

- [ ] **Step 3: Rot laufen lassen**

Run: `npm run test:db`
Expected: FAIL (neue Migration fehlt in `scripts/database-schema.mjs` bzw. Tests schlagen an der fehlenden Tabelle an).

- [ ] **Step 4: Alte Migration und Aufräumjob entfernen und eintragen**

- `supabase/migrations/20261219090000_scouting_observations.sql` löschen.
- `scripts/purge-scouting.mjs` und `tests/purge-scouting.test.mjs` löschen.
- `scripts/database-schema.mjs`: Zeile `'supabase/migrations/20261219090000_scouting_observations.sql',` entfernen; `'supabase/migrations/20261227150000_scouting_players.sql',` als letzte Zeile der Liste (nach `20261227140000_event_series_patterns.sql`) anhängen.
- `scripts/apply-migrations.mjs`: `BLOCKED` und den Env-Parameter von `planPending(files, applied)` entfernen (keine Sperre mehr), `blocked`-Berechnung und `blocked`-Ausgabe in `applyMigrations` streichen; Kommentar zur Scouting-Sperre oben entfernen.
- `tests/apply-migrations.test.mjs`: `BLOCKED`-Import und Sperr-Test entfernen; der Test prüft nur Sortierung, Nicht-SQL-Dateien und Ausfiltern angewendeter Versionen (Beispielversionen ohne Scouting-Sperre, `planPending(files,['20261218130000'])` → `['20261219000000','20261220090000']` mit erfundenen Dateinamen). Im `applyMigrations`-Test die Liste der ausstehenden Versionen auf `['20261220090000','20261227150000']` umstellen (alle übrigen Dateien auf dem Stand als angewendet).

- [ ] **Step 5: Grün laufen lassen**

Run: `npm run test:db` und `npm run test`
Expected: PASS (alle bisherigen Tests grün, `scouting.sql` grün).

- [ ] **Step 6: Commit**

```bash
git add -- supabase/migrations/20261227150000_scouting_players.sql tests/scouting.sql scripts/database-schema.mjs scripts/apply-migrations.mjs tests/apply-migrations.test.mjs
git rm -q -- supabase/migrations/20261219090000_scouting_observations.sql scripts/purge-scouting.mjs tests/purge-scouting.test.mjs
git commit -m "Scouting: Spieler und Notizen in der Datenbank, alten Beobachtungsprototyp entfernen" -- supabase/migrations/20261227150000_scouting_players.sql supabase/migrations/20261219090000_scouting_observations.sql tests/scouting.sql scripts/database-schema.mjs scripts/apply-migrations.mjs tests/apply-migrations.test.mjs scripts/purge-scouting.mjs tests/purge-scouting.test.mjs
```

---

### Task 2: Kontolöschung und Datenexport um Scouting erweitern

**Files:**
- Create: `supabase/migrations/20261227151000_scouting_account.sql`
- Modify: `scripts/database-schema.mjs` (letzte Zeile anhängen), `tests/account-purge.sql`, `tests/user-data-export.sql`

**Interfaces:**
- Consumes: Tabellen aus Task 1 (`scouting_players`, `scouting_notes`).
- Produces: `private.purge_account_data(uuid)` zählt zusätzlich `scouting_notes` und `scouting_players` und löscht sie; `private.export_user_data()` liefert zusätzlich den Schlüssel `scoutingPlayers` (Array mit allen Spielerfeldern in camelCase und `notes`-Array).

- [ ] **Step 1: Test erweitern (rot)** `tests/account-purge.sql`: für das Zielkonto (Target) einen Spieler mit einer Notiz anlegen (`scouting_players` mit festen UUIDs `'78000000-0000-4000-8000-000000000001'`, Name `'Spieler Purge'`, `shared_team_id` Mannschaft `71000000-…-0001`; `scouting_notes` ID `'78100000-0000-4000-8000-000000000001'`, Notiz `'NOTIZ PURGE'`), dazu einen Spieler des Inhabers (`'78000000-0000-4000-8000-000000000002'`, Name `'Spieler Inhaber'`). In der Prüfung der `counts` zusätzlich `(c->>'scouting_notes')::int<>1 or (c->>'scouting_players')::int<>1`; nach dem Purge: `scouting_players`/`scouting_notes` mit `created_by` Target = 0, Spieler des Inhabers noch vorhanden. `tests/user-data-export.sql`: A legt einen Spieler (`'78000000-0000-4000-8000-000000000011'`, Name `'Spieler A'`, Status `'watching'`, Bewertung 4, Telefon `'+49 170 3333333'`) mit Notiz (`'NOTIZ EXPORT A'`, Gegner `'SV Test'`) an; in A's Export: `scoutingPlayers` ist ein Array der Länge 1, `name` = `'Spieler A'`, `status` = `'watching'`, `rating` = 4, `notes` Array der Länge 1 mit `note` = `'NOTIZ EXPORT A'` und `opponent` = `'SV Test'`, `date` im Format `JJJJ-MM-TT`; für B und P: `scoutingPlayers` ist ein leeres Array, und der Exporttext von B enthält `'Spieler A'` nicht.

Run: `npm run test:db`
Expected: FAIL (Spalte/Funktion kennt Scouting nicht; Insert schlägt fehl, weil die Filter-Bedingungen greifen).

- [ ] **Step 2: Migration schreiben** `supabase/migrations/20261227151000_scouting_account.sql`:

1. Kopfkommentar: Quellen `20261227121000_tactics_account.sql` (Purge), `20261227130000_exercise_review_removal.sql` (Export ohne `reviewed`-Felder), `20261227140000_event_series_patterns.sql` (Serienfelder im Export).
2. `private.purge_account_data(p_user uuid)` vollständig aus `20261227121000_tactics_account.sql` übernehmen und nach dem Block `3b. Persoenliche Taktikbretter und Aufstellungen` einfügen:

```sql
 -- 3c. Persoenliches Scouting
 delete from public.scouting_notes where created_by=p_user;
 get diagnostics n=row_count; v_counts:=v_counts||jsonb_build_object('scouting_notes',n);
 delete from public.scouting_players where created_by=p_user;
 get diagnostics n=row_count; v_counts:=v_counts||jsonb_build_object('scouting_players',n);
```

3. `private.export_user_data()` vollständig aus `20261227130000_exercise_review_removal.sql` übernehmen, darin `'weekday',s.weekday,` durch `'weekdays',s.weekdays,'dayOfMonth',s.day_of_month,` ersetzen (wie `20261227140000_event_series_patterns.sql`), und nach dem Block `'lineups'` einfügen:

```sql
  'scoutingPlayers', coalesce((
   select jsonb_agg(jsonb_build_object(
     'id',p.id,'workspaceId',p.workspace_id,'workspaceName',w.name,
     'name',p.name,'birthYear',p.birth_year,'position',p.position,'foot',p.foot,'heightCm',p.height_cm,
     'currentClub',p.current_club,'currentTeam',p.current_team,'phone',p.phone,'email',p.email,
     'socialMedia',p.social_media,'status',p.status,'rating',p.rating,'source',p.source,
     'sharedTeamId',p.shared_team_id,
     'notes',coalesce((
      select jsonb_agg(jsonb_build_object(
        'id',n.id,'date',n.observed_on,'opponent',n.opponent,'note',n.note,
        'createdAt',n.created_at,'updatedAt',n.updated_at)
       order by n.observed_on,n.id)
      from public.scouting_notes n where n.player_id=p.id),'[]'::jsonb),
     'createdAt',p.created_at,'updatedAt',p.updated_at)
    order by p.created_at,p.id)
   from public.scouting_players p join public.workspaces w on w.id=p.workspace_id
   where p.created_by=uid
  ),'[]'::jsonb),
```

4. Öffentliche Wrapper (`public.purge_account_data(uuid)`, `public.export_user_data()`) und `revoke`/`grant`-Zeilen genau wie in `20261227121000_tactics_account.sql` übernehmen (inklusive `grant usage on schema private to service_role`).

- [ ] **Step 3: Migration eintragen** `scripts/database-schema.mjs`: `'supabase/migrations/20261227151000_scouting_account.sql',` als letzte Zeile anhängen.

- [ ] **Step 4: Grün laufen lassen**

Run: `npm run test:db`
Expected: PASS (frische Installation und alle SQL-Tests grün).

- [ ] **Step 5: Commit**

```bash
git add -- supabase/migrations/20261227151000_scouting_account.sql scripts/database-schema.mjs tests/account-purge.sql tests/user-data-export.sql
git commit -m "Scouting: Kontoloeschung und Datenexport um Spieler und Notizen erweitern" -- supabase/migrations/20261227151000_scouting_account.sql scripts/database-schema.mjs tests/account-purge.sql tests/user-data-export.sql
```

---

### Task 3: Gemeinsame Regeln und Worker-API

**Files:**
- Modify: `shared/scouting.mjs` (komplett neue Fassung)
- Modify: `worker/scouting.mjs` (komplett neue Fassung)
- Test: `tests/scouting.test.mjs` (alte API-Tests ersetzen durch Tests der gemeinsamen Regeln), `tests/scouting-api.test.mjs` (neu)

**Interfaces:**
- Consumes: Tabellen aus Task 1; `isUuid`, `cleanText`, `localDate` aus `shared/events.mjs`; `cloudContext`, `cloudQuery` aus `worker/storage.mjs`; Muster aus `worker/tactics.mjs` und `tests/tactics-api.test.mjs`.
- Produces für Task 4: die unten aufgeführten Exporte aus `shared/scouting.mjs` und die API aus Spec §7.

- [ ] **Step 1: Tests der gemeinsamen Regeln schreiben** `tests/scouting.test.mjs` (ersetzen) mit `node:test`: `normalizePlayerInput` (vollständiges Beispiel → alle Felder normalisiert; `null`/`''` → `''` bzw. `null`; `status` fehlt → `'new'`; Name fehlt/leer/121 → `Bitte einen Namen mit höchstens 120 Zeichen angeben.`; `birthYear` 1900, 2100 erlaubt, 2101, 1899, `'2008'` → `Geburtsjahr: bitte eine Jahreszahl zwischen 1940 und 2100 angeben.`; `position` 61; `foot='x'` → `Bitte einen gültigen Fuß angeben.`; `heightCm` 99/251/`'180'`; `currentClub` 121; `currentTeam` 81; `phone` 41; `email` 121; `socialMedia` 301; `status='foo'` → `Ungültiger Status.`; `rating=0`, `6`, `'4'` → `Bewertung: bitte 1 bis 5 Sterne oder keine Angabe.`; `source` 121; `sharedTeamId='x'` → `Ungültige Mannschaft.`; unbekannte Felder ignoriert; Reihenfolge: Name vor Geburtsjahr); `normalizeNoteInput` (create ohne Datum → `date` `undefined`; create mit Datum; update ohne Datum → 400-Meldung; morgen → `Das Datum darf nicht in der Zukunft liegen.`; `2026-02-30` und `14.12.2026` → `Bitte ein gültiges Datum angeben (JJJJ-MM-TT).`; `2019-12-31`; `opponent` 121; `note` 1001/1000; `null` → `''`); `validScoutingDate`; `defaultScoutingDate` (mit festem `now`); `SCOUTING_STATUS_LABELS` (sechs Schlüssel mit den Beschriftungen Neu, Beobachten, Kontakt, Probetraining, Zugesagt, Abgesagt) und `SCOUTING_FOOT_LABELS` (`''` Keine Angabe, `left` Links, `right` Rechts, `both` Beidfüßig).

Run: `node --import tsx --test tests/scouting.test.mjs`
Expected: FAIL (Exporte fehlen).

- [ ] **Step 2: `shared/scouting.mjs` neu schreiben** mit genau diesen Exporten: Konstanten `SCOUTING_NAME_MAX=120`, `SCOUTING_POSITION_MAX=60`, `SCOUTING_CLUB_MAX=120`, `SCOUTING_CURRENT_TEAM_MAX=80`, `SCOUTING_PHONE_MAX=40`, `SCOUTING_EMAIL_MAX=120`, `SCOUTING_SOCIAL_MAX=300`, `SCOUTING_SOURCE_MAX=120`, `SCOUTING_OPPONENT_MAX=120`, `SCOUTING_NOTE_MAX=1000`, `SCOUTING_QUERY_MAX=100`, `SCOUTING_TIME_ZONE='Europe/Berlin'`, `SCOUTING_MIN_DATE='2020-01-01'`, `SCOUTING_BIRTH_YEAR_MIN=1940`, `SCOUTING_BIRTH_YEAR_MAX=2100`, `SCOUTING_HEIGHT_MIN=100`, `SCOUTING_HEIGHT_MAX=250`, `SCOUTING_RATING_MIN=1`, `SCOUTING_RATING_MAX=5`, `SCOUTING_STATUSES`, `SCOUTING_STATUS_LABELS`, `SCOUTING_FEET`, `SCOUTING_FOOT_LABELS`; Funktionen `defaultScoutingDate(now=Date.now())`, `validScoutingDate(value,{today}={})` → `{ok:true,date}` oder `{ok:false,error}`, `normalizePlayerInput(input)` → `{ok:true,value}` oder `{ok:false,error}`, `normalizeNoteInput(input,{mode='create',today=defaultScoutingDate()}={})` → `{ok:true,value}` oder `{ok:false,error}`. Regeln, Reihenfolge und Meldungen wörtlich nach Spec §6. Übergangsweise (bis Task 4 die Seite ersetzt) zusätzlich `export const defaultObservationDate=defaultScoutingDate;` und `export const validObservationDate=validScoutingDate;`, damit die alte `Scouting.jsx` samt altem UI-Test grün bleibt; Kommentar `// Uebergang bis die Seite umgebaut ist`.

Run: `node --import tsx --test tests/scouting.test.mjs`
Expected: PASS.

- [ ] **Step 3: API-Tests schreiben** `tests/scouting-api.test.mjs` nach dem Muster von `tests/tactics-api.test.mjs` (Stub für `globalThis.fetch`: Auth/cloudContext und PostgREST; Requests über `new Request(ORIGIN+path, …)` mit `origin`, `cookie`, `x-workspace-id`; Aufruf `scoutingApi(request)`). Fälle:

1. Ohne Sitzung 401 `Bitte anmelden.`; Methode PATCH 405 `Methode nicht erlaubt.`; unbekannter Pfad `/api/scouting/foo` 404 `Nicht gefunden.`; POST mit fremdem Origin 403 `Anfrage nicht erlaubt.` ohne DB-Aufruf; Rolle `player` → 403 `Dieser Bereich ist Trainern vorbehalten.`.
2. `GET /api/scouting/players`: ruft `scouting_players?workspace_id=eq.<wid>&select=…&order=updated_at.desc`; Antwort `{players}` mit Kurzfeldern und `sharedTeamName`/`isOwner` (Ersteller true, Trainer der geteilten Mannschaft false); `q` filtert `name`, `current_club`, `position`, `current_team` case-insensitiv (`de-DE`), Sonderzeichen `%` und `_` wirken wörtlich; `status=watching` filtert; `q` 101 Zeichen → 400 `Suche: höchstens 100 Zeichen.`; `status=foo` → 400 `Ungültiger Status.`.
3. `GET /api/scouting/players?id=…`: 200 `{player}` mit allen Feldern, `notes` (neueste zuerst) und `isOwner`; nicht sichtbar → 404 `Spieler nicht gefunden.`; ungültige id → 400 `Ungültige Anfrage.`.
4. `POST /api/scouting/players`: Body ohne `id`, Insert enthält `workspace_id`, `created_by` = Aufrufer, snake_case-Felder, `shared_team_id: null`; Antwort `{player}`; `sharedTeamId` auf nicht gecoachte Mannschaft → 403 `Keine Berechtigung für diese Mannschaft.` (Admin darf jede Vereinsmannschaft); Validierungsfehler → 400 mit Meldung aus Task 3 Step 2; Body > 20.000 Bytes → 413 `Anfrage zu groß.`; ungültiges JSON/Array → 400 `Ungültige Anfrage.`.
5. `PUT /api/scouting/players`: lädt `id,created_by`; fremder Eintrag → 403 `Nur der Ersteller kann diesen Eintrag ändern.`; unbekannt → 404 `Spieler nicht gefunden.`; PATCH enthält alle Felder plus `updated_at`; `teamId`/`createdBy` aus dem Body ignoriert.
6. `DELETE /api/scouting/players?id=…`: fremd → 403; unbekannt → 404; sonst DELETE und `{ok:true}`.
7. `POST /api/scouting/notes`: fremder Spieler → 403 `Nur der Ersteller kann diesen Eintrag ändern.`; unbekannter Spieler → 404 `Spieler nicht gefunden.`; ohne `date` kein `observed_on` im Insert; mit `date` als `observed_on`; Antwort `{note}` mit `date` `JJJJ-MM-TT`.
8. `PUT /api/scouting/notes`: Note eines anderen → 403 `Nur der Ersteller kann diesen Eintrag ändern.`; unbekannt → 404 `Notiz nicht gefunden.`; PATCH nur `observed_on`, `opponent`, `note`, `updated_at`; `date` fehlt → 400.
9. `DELETE /api/scouting/notes?id=…`: 403/404 wie PUT, sonst DELETE und `{ok:true}`.
10. Fehlercode `42P01`/`PGRST205` aus der DB → 503 `{error:'Scouting ist noch nicht freigeschaltet.',code:'unavailable'}`; `42501` → 403 `Keine Berechtigung für diese Mannschaft.`; alle Antworten tragen `Cache-Control: no-store`.

Run: `node --import tsx --test tests/scouting-api.test.mjs`
Expected: FAIL.

- [ ] **Step 4: `worker/scouting.mjs` neu schreiben** nach Spec §7. Festgelegt:

- Routen `/api/scouting/players` (GET Liste, GET mit `?id=`, POST, PUT, DELETE) und `/api/scouting/notes` (POST, PUT, DELETE); alles andere 404 `Nicht gefunden.`; Methoden GET/POST/PUT/DELETE.
- `sameOrigin` für alle Methoden außer GET; `cloudContext`-Fehler → 401 `Bitte anmelden.` bei dieser Meldung, sonst 403; `ctx.role==='player'` → 403 `Dieser Bereich ist Trainern vorbehalten.`.
- Teams wie in `worker/tactics.mjs`: `coached` (`team_members?user_id=eq.<uid>&role=eq.coach&select=team_id`), `teams?workspace_id=eq.<wid>&select=id,name`; `writable` = Admin alle Vereinsmannschaften, sonst gecoachte; `teamNames`-Map.
- Feldlisten: Spieler `id,workspace_id,created_by,shared_team_id,name,birth_year,position,foot,height_cm,current_club,current_team,phone,email,social_media,status,rating,source,created_at,updated_at`; Liste `id,created_by,shared_team_id,name,birth_year,position,current_club,current_team,status,rating,updated_at`; Notiz `id,player_id,observed_on,opponent,note,created_by,created_at,updated_at`.
- `toPlayer(row,{teamNames,userId})` → alle Felder camelCase (`birthYear`, `heightCm`, `rating` als Zahl oder `null`), `sharedTeamId`, `sharedTeamName: teamNames.get(row.shared_team_id) ?? null`, `createdBy`, `createdAt`, `updatedAt`, `isOwner: row.created_by===userId`; Listen-Kurzform mit `id,name,birthYear,position,currentClub,currentTeam,status,rating,sharedTeamId,sharedTeamName,isOwner,updatedAt`. `toNote(row)` → `{id,playerId,date,opponent,note,createdBy,createdAt,updatedAt}` mit `date` = `JJJJ-MM-TT` (Kalendertag, Treibertyp egal).
- Detail: `{player:{...toPlayer, notes:[...]}}`; Notizen `order=observed_on.desc,created_at.desc`.
- POST/PUT Spieler: `normalizePlayerInput`; `sharedTeamId` nicht `null` und nicht in `writable` → 403 `Keine Berechtigung für diese Mannschaft.`; POST Insert `{workspace_id,created_by:ctx.user.id,...snake}`; PUT vorher Zeile `id,created_by` laden (404/403), PATCH alle Felder plus `updated_at: new Date().toISOString()`; Antwort jeweils `{player}` ohne `notes`.
- Notizen: POST prüft Spieler (`scouting_players?id=eq.<playerId>&workspace_id=eq.<wid>&select=id,created_by`; leer → 404 `Spieler nicht gefunden.`; nicht eigener → 403 `Nur der Ersteller kann diesen Eintrag ändern.`), Insert `{workspace_id,player_id:playerId,created_by:ctx.user.id,opponent,note,...(date!==undefined?{observed_on:date}:{})}`; PUT/DELETE laden die Notiz `id,player_id,created_by` mit Workspace-Filter (leer → 404 `Notiz nicht gefunden.`), prüfen `created_by===ctx.user.id` (gleichwertig zum Spieler-Ersteller, weil nur der erstellen darf; sonst 403 `Nur der Ersteller kann diesen Eintrag ändern.`); PUT PATCH `observed_on,opponent,note,updated_at`; DELETE mit `return=minimal`; Antwort `{note}` bzw. `{ok:true}`.
- Body-Limit 20.000; `id` aus Query oder Body mit `isUuid` prüfen, sonst 400 `Ungültige Anfrage.`; `q`/`status`-Fehler wie in Step 3; Fehlerbehandlung wie `worker/tactics.mjs`: `missingSchema` (`PGRST202`,`PGRST205`,`42P01`,`42883`) → 503 `Scouting ist noch nicht freigeschaltet.` mit `code:'unavailable'`; `42501` → 403 `Keine Berechtigung für diese Mannschaft.`; sonst `console.error('scouting_api_failed', …)` nur mit Status/Code/Tabelle und 500 `Scouting konnte nicht geladen oder gespeichert werden. Bitte erneut versuchen.`. `worker/api.mjs` bleibt unverändert (Route `/api/scouting/` ist eingetragen).

Run: `npm run test`, `npm run lint`, `npm run typecheck`
Expected: PASS (alte UI-Tests bleiben dank Übergangs-Aliase grün).

- [ ] **Step 5: Commit**

```bash
git add -- shared/scouting.mjs worker/scouting.mjs tests/scouting.test.mjs tests/scouting-api.test.mjs
git commit -m "Scouting: gemeinsame Regeln und API fuer Spieler und Notizen" -- shared/scouting.mjs worker/scouting.mjs tests/scouting.test.mjs tests/scouting-api.test.mjs
```

---

### Task 4: Oberfläche Scouting

**Files:**
- Modify: `src/components/Scouting.jsx` (komplett neue Fassung)
- Modify: `shared/scouting.mjs` (Übergangs-Aliase `defaultObservationDate`, `validObservationDate` entfernen)
- Test: `tests/scouting-ui.test.mjs` (ersetzen)

**Interfaces:**
- Consumes: `normalizePlayerInput`, `normalizeNoteInput`, `validScoutingDate`, `defaultScoutingDate`, `SCOUTING_*` aus `shared/scouting.mjs`; API aus Task 3; `apiFetch`, `notify`, Dialog-/Form-Bausteine wie in der bisherigen `Scouting.jsx` und `Tactics.jsx`; Teams über `apiFetch('/api/teams',{workspaceId,signal})` (`teams` mit `id,name,myRole`, `role`).

- [ ] **Step 1: UI-Tests schreiben** `tests/scouting-ui.test.mjs` mit JSDOM + `@testing-library/react` (Kopf wie `tests/tactics-ui.test.mjs`, `Toaster` mitmounten, `globalThis.fetch` stubben: `/api/teams` liefert `{role:'trainer',canManage:true,teams:[{id:teamA,name:'C-Jugend',myRole:'coach'},{id:teamB,name:'D-Jugend',myRole:null}]}`, `/api/scouting/players` GET liefert `{players:[…]}`, GET `?id=` liefert `{player:{…,notes:[…]}}`, POST/PUT/DELETE und `/api/scouting/notes` protokollieren Requests und antworten passend). Tests:

1. Liste: lädt Spieler und Teams, zeigt Karten mit Name, Position, Verein, Status-Beschriftung, Bewertung und bei `sharedTeamId !== null` das Kennzeichen `Geteilt`; Suchfeld sendet nach Eingabe `q`, Statusfilter sendet `status`; Trefferzähler und `Filter zurücksetzen`.
2. Geteilter fremder Spieler: Detail zeigt Hinweis „Dieser Spieler ist für deine Mannschaft geteilt. Ändern kann ihn nur der Ersteller.“ und keine Knöpfe `Bearbeiten`, `Löschen`, `Notiz hinzufügen`, kein Bearbeiten/Löschen an Notizen. Fremder privater Spieler (Admin-Fall): Hinweis „Dieser Spieler ist privat. Ändern kann ihn nur der Ersteller.“ und kein `Geteilt`-Kennzeichen.
3. Neuer Spieler: Formular zeigt alle Felder; Speichern ohne Namen zeigt `Bitte einen Namen mit höchstens 120 Zeichen angeben.` ohne fetch; gültige Eingaben senden POST mit `name`, `birthYear`/`heightCm`/`rating` als Zahl oder `null`, `status`, `sharedTeamId` (`''` → `null`); Erfolg zeigt Meldung `Spieler gespeichert.` und lädt die Liste neu.
4. Bearbeiten: PUT mit `id` und allen Feldern; `Löschen` öffnet Bestätigung, die auf die Notizen hinweist, DELETE sendet `?id=`, Meldung `Spieler gelöscht.`.
5. Notizen: Detail listet Notizen; `Notiz hinzufügen` sendet POST `/api/scouting/notes` mit `playerId`, `date`, `opponent`, `note`; Freitext über 1.000 Zeichen zeigt `Freitext: höchstens 1.000 Zeichen.`; Zähler `0 / 1.000`; Datum morgen zeigt `Das Datum darf nicht in der Zukunft liegen.`; Notiz bearbeiten sendet PUT, Notiz löschen fragt nach und sendet DELETE; Meldungen `Notiz gespeichert.`, `Notiz gelöscht.`.
6. 403-Antwort der Liste zeigt „Dieser Bereich ist Trainern vorbehalten.“ statt leerer Liste; Netzwerkfehler zeigt Fehlerkarte mit `Erneut versuchen`; leere Liste zeigt `Noch keine Spieler`.
7. 44-px-Klassen: Knopf `Neuer Spieler`, Formularfelder und Speichern/Abbrechen tragen `min-h-11` oder `h-12` (über `className` der gerenderten Elemente geprüft).

Run: `node --import tsx --test tests/scouting-ui.test.mjs`
Expected: FAIL.

- [ ] **Step 2: `src/components/Scouting.jsx` neu schreiben** nach Spec §8. Festgelegt:

- Kopf `Scouting` / Überschrift `Spieler` / Unterzeile „Halte fest, welche Spieler dir aufgefallen sind.“ und Knopf `Neuer Spieler`; Suche (Platzhalter „Name, Verein, Position durchsuchen“), Statusfilter (`Alle Status` + Beschriftungen aus `SCOUTING_STATUS_LABELS`), Trefferzähler („1 Spieler“/„N Spieler“ bzw. „1 Treffer“/„N Treffer“).
- Karte: Name, `position` · `currentClub` (nur gesetzte Teile), Status-Badge (`SCOUTING_STATUS_LABELS[status]`), Bewertung als `★`-Wiederholung mit `aria-label` „Bewertung: X von 5“, Kennzeichen `Geteilt` bei `sharedTeamId !== null`.
- Detail (Dialog): Gruppen Person (Name, Geburtsjahr, Position, Fuß, Größe in cm), Verein (Aktueller Verein, Mannschaft/Altersklasse), Kontakt (Telefon, E-Mail, Social Media), Scouting (Status, Bewertung, Quelle), jeweils nur gesetzte Werte, leere Gruppen weglassen; Kennzeichen `Geteilt` nur bei `sharedTeamId !== null`; Hinweise und Knöpfe nach Test 2; Notizen neueste zuerst mit Datum (`Heute · …`/`Gestern · …`/Datum wie bisher), Gegner und Freitext (`whitespace-pre-wrap`), für `isOwner` je Notiz `Bearbeiten` und `Löschen` sowie `Notiz hinzufügen`; Fußzeile `Bearbeiten` und `Löschen` (Bestätigungsdialog „Spieler löschen?“ nennt die Notizen, Knöpfe `Behalten`/`Spieler löschen`) nur für `isOwner`.
- Spieler-Formular (Dialog): Labels Name (Pflicht), Geburtsjahr, Position, Fuß, Größe in cm, Aktueller Verein, Mannschaft/Altersklasse, Telefon, E-Mail, Social Media (Textarea), Status, Bewertung, Quelle, Teilen mit; Selects mit Optionen aus den Label-Tabellen, Bewertung mit `Keine Bewertung` + 1–5, Teilen mit `Nur ich` + Teams (Admin `role==='owner'||role==='admin'` alle aus `/api/teams`, sonst `myRole==='coach'`); Verwerfen-Rückfrage bei Änderungen wie bisher; nach Speichern: Anlegen → Formular zu, Liste neu laden, Meldung `Spieler gespeichert.`; Bearbeiten → PUT, Detail via GET `?id=` neu laden, Meldung `Änderungen gespeichert.`.
- Notiz-Formular (Dialog) und Notiz-Löschen-Bestätigung (`Notiz löschen?`, `Behalten`/`Notiz löschen`) wie in den Tests; Datum mit `defaultScoutingDate()` vorbelegt; Gegner-Vorschläge aus den Notizen des Spielers (datalist); nach Speichern Detail neu laden und Meldung.
- Fehler aus `normalizePlayerInput`/`normalizeNoteInput` unter dem jeweiligen Feld, Serverfehler im Formularbanner; Lade-, Leer-, Fehler- und 403-Zustände wie bisher; Bedienflächen `min-h-11`/`h-12`, Nummernfelder `type="number"` mit `inputMode="numeric"`, `min`/`max` aus den Konstanten.
- `App.jsx` und `AppShell.jsx` bleiben unverändert.

- [ ] **Step 3: Übergangs-Aliase entfernen** in `shared/scouting.mjs` (`defaultObservationDate`, `validObservationDate`).

- [ ] **Step 4: Grün laufen lassen**

Run: `npm run test`, `npm run lint`, `npm run typecheck`, `npm run build`
Expected: alles PASS.

- [ ] **Step 5: Commit**

```bash
git add -- src/components/Scouting.jsx shared/scouting.mjs tests/scouting-ui.test.mjs
git commit -m "Scouting: Spielerliste, Profilformular, Notizen und Teilen in der Oberflaeche" -- src/components/Scouting.jsx shared/scouting.mjs tests/scouting-ui.test.mjs
```

---

### Task 5: Dokumentation und Aufräumen

**Files:**
- Delete: `docs/scouting-beobachtungen-spezifikation.md`, `docs/scouting-datenschutz-entscheidung.md`, `docs/scouting-abnahme-bogen.md`, `docs/scouting-abnahme-protokoll.md`, `docs/design/scouting/` (ganzer Ordner)
- Create: `docs/scouting-datenschutz.md`
- Modify: `README.md`, `PROJEKT.md`, `docs/runbook-backup-restore.md`, `docs/roadmap.md`

**Interfaces:** keine; reine Doku.

- [ ] **Step 1: Alte Doku löschen** (Dateien und Ordner `docs/design/scouting/` per `git rm -r`).

- [ ] **Step 2: `docs/scouting-datenschutz.md` anlegen** mit Datum 27.12.2026 und dem Inhalt aus Spec §2 (Datenschutzabsatz): Zweck interne Kader- und Transfervorbereitung, gespeicherte Daten (Name, Geburtsjahr, Position, Fuß, Größe, aktueller Verein und Mannschaft, Telefon, E-Mail, Social Media, Status, Bewertung, Quelle, Notizen mit Datum, Gegner, Freitext), Sichtbarkeit (Ersteller; bei Teilung Trainer der geteilten Mannschaft und Vereinsadministration; Ersteller allein ändert und löscht), Aufbewahrung bis zur manuellen Löschung durch den Ersteller, Kontolöschung entfernt eigene Spieler samt Notizen, Datenexport enthält sie, Vereinsbestätigung offen, kein Zugriff für Spieler. Satz: ersetzt die Entscheidung vom 18.12.2026.

- [ ] **Step 3: Bestehende Doku anpassen**

- `README.md`: Abschnitt „Scouting-Prototyp (Beobachtungen)“ ersetzen durch „Scouting“ (Spieler-Notizblock, Verweis auf `docs/scouting-datenschutz.md` und das Designdokument; Migrationen `20261227150000_scouting_players.sql` und `20261227151000_scouting_account.sql` laufen mit dem normalen Migrations-Runner ohne Freigabeschalter; keine Passage mehr zu 12 Monaten, Aufräumjob, `purge-scouting.mjs`, `RELEASE_SCOUTING` oder `scouting_observations`).
- `PROJEKT.md`: in der Bestands-Tabelle (`## 4.`) neue Zeile `| Scouting | Spieler-Notizblock: Profil mit Person, Verein, Kontakt, Status, Bewertung, Quelle; datierte Notizen mit Datum, Gegner, Freitext; Teilen per Mannschaft (andere nur lesen); keine automatische Löschung; nur für Trainer und Admins | Kein Foto, keine Kategorien, kein Termin- oder Kaderbezug | …`; Zeile „Weitere Module“ auf „Navigationsplatzhalter für Social Media“ kürzen; Abschnitt 7 Zeile zu Scouting/Social Media auf Social Media kürzen; Testzahl in der Zeile `Qualität` nach dem letzten Testlauf eintragen.
- `docs/runbook-backup-restore.md`: Abschnitt 9 (Scouting-Löschjob) entfernen; stattdessen ein kurzer Absatz: Scouting-Daten liegen im `pg_dump`, werden nicht automatisch gelöscht, gelöscht wird von Hand durch den Ersteller (Kontolöschung entfernt eigene Spieler samt Notizen).
- `docs/roadmap.md`: Scouting-Absatz auf den umgesetzten Stand kürzen (Spieler-Notizblock, Verweis auf `docs/superpowers/specs/2026-12-27-scouting-spieler-design.md`).

- [ ] **Step 4: Restbezüge suchen und bereinigen**

Run: `search_files` bzw. `grep -rn` (ohne `node_modules`, `.git`, `dist`) nach `RELEASE_SCOUTING`, `purge-scouting`, `scouting_observations`, `scouting-beobachtungen`, `delete_after` und `12 Monate` in `docs/` und `README.md`; verbleibende Stellen, die den alten Prototyp beschreiben, entfernen. Historische Plan-/Spec-Dokumente anderer Module (z. B. Taktikseite) bleiben unverändert.

- [ ] **Step 5: Prüfen und committen**

Run: `npm run test`
Expected: PASS.

```bash
git add -- README.md PROJEKT.md docs/runbook-backup-restore.md docs/roadmap.md docs/scouting-datenschutz.md docs/superpowers/specs/2026-12-27-scouting-spieler-design.md
git rm -r -q -- docs/scouting-beobachtungen-spezifikation.md docs/scouting-datenschutz-entscheidung.md docs/scouting-abnahme-bogen.md docs/scouting-abnahme-protokoll.md docs/design/scouting
git commit -m "Scouting: Doku und Datenschutznotiz auf Spieler-Notizblock umstellen" -- README.md PROJEKT.md docs/runbook-backup-restore.md docs/roadmap.md docs/scouting-datenschutz.md docs/scouting-beobachtungen-spezifikation.md docs/scouting-datenschutz-entscheidung.md docs/scouting-abnahme-bogen.md docs/scouting-abnahme-protokoll.md docs/design/scouting
```
