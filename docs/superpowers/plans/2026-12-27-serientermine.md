# Serientermine Implementierungsplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (oder bei Profil-Ausführung die Aufgaben einzeln abarbeiten). Steps use checkbox (`- [ ]`) syntax.

**Goal:** Trainer können wiederkehrende Termine (wöchentlich, zweiwöchentlich, monatlich, mehrere Wochentage) anlegen, die als echte Termine erzeugt werden, einzeln bearbeiten/absagen und als Serie ab hier beenden.

**Architecture:** Neue Migration erweitert `event_series`; `shared/event-series.mjs` rechnet Slots und validiert; `worker/event-series.mjs` legt Serien an, erzeugt Vorkommen rollierend (12 Wochen) und beendet Serien; `Events.jsx`/`EventsWeek.jsx` bekommen Wiederholungsfelder, Serienhinweis und Serien-Dialog.

**Tech Stack:** React 19/Vite, Tailwind/shadcn, Cloudflare Worker, Supabase/Postgres, `node --test` + jsdom.

**Spec:** `docs/superpowers/specs/2026-12-27-serientermine-design.md`

## Global Constraints

- Arbeit im Worktree `/opt/data/workspace/Taktelio-termine`, Branch `feature/termine`. Keine Commits durch Profil-Agenten.
- Bestehende Einzeltermine, Mails, Erinnerungen, RLS-Grenzen und UI-Muster bleiben.
- Texte deutsch, knapp, ohne Werbewörter/Emojis.
- Commits mit `git -c user.name="ffb92" -c user.email="147039536+ffb92@users.noreply.github.com" commit --author="ffb92 <147039536+ffb92@users.noreply.github.com>"`.
- Prüfbefehle: `npm run test`, `npm run lint`, `npm run typecheck`, `npm run build`.

## Review Focus

- Serienanlage doppelt nach Timeout (gleiche `requestId` legt keine zweite Serie an).
- Monatlich am 31. in kurzen Monaten (28./30.) und Beginn nach dem gewählten Tag (erster Slot im Folgemonat).
- Einzeltermin-Löschen an einem Serientermin (abgelehnt, Serie bleibt intakt).
- Zweiter Coach derselben Mannschaft beendet fremde Serie (RLS erlaubt Löschen der Vorkommen).
- `extend` bei beendeter Serie oder überschrittenem `ends_on` (erzeugt nichts).

---

### Task 1: Regeln und Validierung in `shared/event-series.mjs`

**Files:**
- Create: `shared/event-series.mjs`
- Test: `tests/event-series.test.mjs`

**Interfaces (Produces):**
- `SERIES_FREQUENCIES=['weekly','biweekly','monthly']`
- `WEEKDAY_LABELS={1:'Mo',2:'Di',3:'Mi',4:'Do',5:'Fr',6:'Sa',7:'So'}`
- `validRepeatInput(value)` → `{frequency,weekdays,dayOfMonth,endsOn,timeZone}` oder `null`. `value` = `{frequency,weekdays?,dayOfMonth?,endsOn?,timeZone?}`. `timeZone` fehlt → `'Europe/Berlin'`; muss `validTimeZone` bestehen. `weekly`/`biweekly`: `weekdays` nichtleere Liste eindeutiger Ganzzahlen 1–7, aufsteigend sortiert zurückgeben, `dayOfMonth=null`. `monthly`: `weekdays=[]`, `dayOfMonth` Ganzzahl 1–31. `endsOn` null oder gültiges `JJJJ-MM-TT` (echtes Datum).
- `resolveSeriesStart(repeat, startDate)` → `{startsOn, firstDate}` oder `null`. `startDate` = `JJJJ-MM-TT` (lokales Datum des gewählten Beginns). `firstDate` = erster Slot `>= startDate` nach Regel (weekly/biweekly: erster Tag `>= startDate` mit `isodow in weekdays`; monthly: erster Tag `>= startDate` mit Tag `min(dayOfMonth, letzter Tag des Monats)`). `startsOn = firstDate`. `null`, wenn `endsOn` gesetzt und `endsOn < firstDate` oder `endsOn > addDays(firstDate, 730)`.
- `seriesSlots(series, {from, to}={})` → aufsteigende Liste `JJJJ-MM-TT`. `series` = `{frequency,weekdays,dayOfMonth,startsOn,endsOn}`. Gültig ab `startsOn`, bis `endsOn` einschließlich, sonst bis `to`; `from` default `startsOn`; höchstens 366 Einträge. Weekly/biweekly: Wochenblock `k=floor((mondayOf(d)-mondayOf(startsOn))/7)`, bei `biweekly` nur gerade `k`; Kandidaten mit `isodow(d) in weekdays`. Monthly: je Monat Datum `min(dayOfMonth, letzter Tag des Monats)`.
- `seriesHorizon(now, timeZone)` → `JJJJ-MM-TT`: Sonntag der aktuellen Woche (`weekRange(null,{timeZone,now}).endDate`) plus 84 Tage.
- `slotInstant(slot, startsTime, timeZone)` → ISO-Zeitstempel (`startsTime` `'HH:MM'` oder `'HH:MM:SS'`; `zonedTimeToUtc` aus `shared/events.mjs`).
- `seriesLabel(series)` → z. B. `'Jede Woche Mo und Do · bis 31.03.2027'`, `'Alle zwei Wochen Di · unbegrenzt'`, `'Jeden Monat am 15. · unbegrenzt'`. Wochentage mit `WEEKDAY_LABELS`, bei ≥2 mit `' und '` vor dem letzten (mehr als 2: `'Mo, Di und Do'`). Datum `TT.MM.JJJJ`.

**Steps:**
- [ ] **Step 1:** Test `tests/event-series.test.mjs` schreiben: `validRepeatInput` (weekly [3,1] → [1,3]; lehnt leere Wochentage, Dubletten, 0/8, `dayOfMonth` bei weekly, monthly ohne `dayOfMonth`, monthly mit weekdays, `endsOn:'2027-02-30'`, ungültige Zeitzone ab; Default-Zeitzone `'Europe/Berlin'`).
- [ ] **Step 2:** Test `resolveSeriesStart`: monthly Tag 5, Start `2026-12-27` → `startsOn '2027-01-05'`; weekly [1], Start `2026-12-29` → `'2027-01-04'`; `endsOn '2027-01-04'` bei monthly Start `2026-12-27` → `null`; `endsOn '2029-01-01'` → `null`.
- [ ] **Step 3:** Test `seriesSlots`: weekly [1,4] ab `2027-01-04` bis `2027-01-17` → `['2027-01-04','2027-01-07','2027-01-11','2027-01-14']`; biweekly [2] ab `2027-01-05` bis `2027-02-02` → `['2027-01-05','2027-01-19','2027-02-02']`; weekly [2] ab `2027-01-05` bis `2027-01-19` → `['2027-01-05','2027-01-12','2027-01-19']`; monthly 31 ab `2027-01-31` bis `2027-04-30` → `['2027-01-31','2027-02-28','2027-03-31','2027-04-30']`; `endsOn '2027-01-12'` schließt ein; `from` filtert.
- [ ] **Step 4:** Test `seriesHorizon(new Date('2026-12-27T10:00:00Z'),'Europe/Berlin')` → `'2027-03-21'`; `slotInstant('2027-03-28','18:00','Europe/Berlin')` → `'2027-03-28T16:00:00.000Z'`; `slotInstant('2027-01-04','18:00','Europe/Berlin')` → `'2027-01-04T17:00:00.000Z'`; `seriesLabel` für die drei Beispiele oben.
- [ ] **Step 5:** Tests laufen lassen (rot wegen fehlendem Modul), Modul implementieren, `node --import tsx --test tests/event-series.test.mjs` grün.

### Task 2: Migration `20261227120000_event_series_patterns.sql`

**Files:**
- Create: `supabase/migrations/20261227120000_event_series_patterns.sql`
- Modify: `scripts/database-schema.mjs` (Pfad nach `20261220090000_plan_search_total.sql` in `files` aufnehmen)

**Inhalt der Migration:**
- Alle Check-Constraints auf `public.event_series` per `do $$`-Schleife über `pg_constraint` (`conrelid='public.event_series'::regclass and contype='c'`) droppen, dann `alter table public.event_series drop column weekday;`.
- `add column weekdays smallint[] not null default '{}'`, `add column day_of_month smallint`, `add column materialized_until date`, `add column client_request_id uuid`.
- Checks neu anlegen: kind (`training/matches/other`), title 1–120, location <=200, notes <=2000, time_zone 1–64, duration 1–1440, meet_offset 0–1440, response_offset 0–10080, `frequency in ('weekly','biweekly','monthly')`, Muster-Check `(frequency in ('weekly','biweekly') and day_of_month is null and cardinality(weekdays) between 1 and 7 and weekdays <@ array[1,2,3,4,5,6,7]) or (frequency='monthly' and weekdays='{}' and day_of_month between 1 and 31)`, `frequency='monthly' or extract(isodow from starts_on)::int = any(weekdays)`, `ends_on is null or ends_on>=starts_on`.
- Grants `insert/update` für `weekdays, day_of_month, materialized_until, client_request_id` an `authenticated`.
- Unique-Index `event_series_workspace_request on public.event_series(workspace_id, client_request_id) where client_request_id is not null`.
- Policy `event_delete` auf `public.events` neu anlegen wie `20261122170000_team_coach_scope.sql`, zusätzlich `or (series_id is not null and private.is_team_coach(team_id))`.

### Task 3: Worker `worker/event-series.mjs` und `worker/events.mjs`

**Files:**
- Create: `worker/event-series.mjs`
- Modify: `worker/events.mjs`
- Test: `tests/events.test.mjs` (ergänzen)

**Interfaces (Produces in `worker/event-series.mjs`):**
- `async createSeriesEvent(ctx, {input, repeat, requestId})` → `{series, event}`; `input` = Ergebnis `validEventInput`, `repeat` roh aus Request-Body. Wirft `Error` mit `.status=400` bei ungültigem `repeat` oder unmöglichen Offsets (duration/meet/response außerhalb DB-Grenzen). Legt `event_series` an (`client_request_id=requestId??null`, `resolution=ignore-duplicates); bei Dublette bestehende Serie + ersten Termin über `client_request_id` nachschlagen und zurückgeben. `starts_on = resolveSeriesStart(...).startsOn`, `starts_time` = lokale Uhrzeit von `input.startsAt` in `timeZone` (Format `HH:MM:SS`), Offsets aus `endsAt/meetAt/responseDeadline` in Minuten. Erzeugt Vorkommen bis `seriesHorizon(now, timeZone)` mit `materialize`.
- `async materializeSeries(ctx, series, horizon)` → `number` neu eingefügter Termine: Slots `seriesSlots(series,{from: max(startsOn, materialized_until+1 Tag), to: horizon})`; Events `POST` mit `resolution=ignore-duplicates,return=representation`, Felder `workspace_id, team_id, created_by=ctx.user.id, kind, title, location, notes, starts_at, ends_at, meet_at, response_deadline, series_id, series_date, series_status:'regular'`; danach `PATCH event_series?id=eq.…` mit `materialized_until=horizon, updated_at=now`.
- `async extendSeries(ctx, {now}={})` → `{extended}`: lädt sichtbare Serien (`select=id,team_id,workspace_id,kind,title,location,notes,frequency,weekdays,day_of_month,starts_on,ends_on,starts_time,time_zone,duration_minutes,meet_offset_minutes,response_offset_minutes,materialized_until,ended_at,created_by`), filtert aktive (`!ended_at`, `!ends_on || ends_on >= heute` in Serien-TZ), deren Mannschaft der Aufrufer coacht oder Admin ist; materialisiert je Serie bis Horizont; summiert.
- `async endSeries(ctx, {id, fromDate})` → `{removed}`: prüft `isUuid(id)` und `fromDate` gültiges Datum (400). Lädt Serie (`id=eq.`, `workspace_id=eq.`), 404 wenn leer. Rechte prüft RLS (Updates/DELETE wirken nur bei Coach/Admin; 0 gelöschte Zeilen plus Serie nicht gefunden → 403/404). Wenn `fromDate <= starts_on`: `DELETE event_series?id=eq.…` (Kaskade löscht Vorkommen), `removed` = gelöschte `events` (vorher zählen). Sonst `DELETE events?series_id=eq.…&series_date=gte.…` mit `return=representation`, `removed=rows.length`; `PATCH event_series` mit `ends_on = min(ends_on, addDays(fromDate,-1))`, `ended_at=now`, `updated_at=now`.
- `async seriesForEvents(ctx, rows)` → `Map` Serien-ID → `{id,frequency,weekdays,dayOfMonth,endsOn,endedAt}` (eine Abfrage `event_series?id=in.(…)&workspace_id=eq.…`).

**Änderungen `worker/events.mjs`:**
- `EVENT_FIELDS` um `series_id,series_date,series_status` erweitern; `load()` mappt Serienfelder je Termin (`seriesId, seriesDate, seriesStatus, series:{...}|null`).
- `GET /api/events`: zusätzlich `needsExtend` (true, wenn eine sichtbare aktive Serie für Aufrufer coach/admin existiert mit `materialized_until is null` oder `< seriesHorizon(heute, time_zone)`).
- `create`: bei `b.repeat` → `const {series,event}=await createSeriesEvent(ctx,{input,repeat:b.repeat,requestId}); await notifyEventCreated(ctx,event,origin); return json({event:{id:event.id},series:{id:series.id}})`; sonst wie bisher.
- `update`: `before?.series_id` → PATCH zusätzlich `series_status:'modified'`.
- `cancel`: `before?.series_id` → PATCH zusätzlich `series_status: b.cancelled?'cancelled':'modified'`.
- `delete`: Select um `series_id`; `series_id` gesetzt → 400 `{error:'Serientermine werden abgesagt oder über die Serie beendet.'}`.
- Neue Route vor der allgemeinen Body-Verarbeitung: `POST /api/events/series` mit `action:'end'|'extend'`, Body-Limit 2000, Fehler mit Status 400/403/404 wie bei `/remind` abbilden.

**Tests `tests/events.test.mjs`:**
- Serie anlegen (repeat weekly [1,4]) → Antwort enthält `series.id`, erzeugte Events mit `series_id`, `series_date`, `series_status='regular'`, genau eine `event_created`-Mail für den ersten Termin.
- `needsExtend` in GET ist true bei aktiver Serie mit kleinem `materialized_until`, false nach `extend`.
- `extend` zweimal → zweiter Lauf `extended:0`.
- `end` ab zweitem Slot löscht nur Vorkommen ab Datum und setzt `ends_on` auf den Vortag, `ended_at`.
- `end` ab `starts_on` löscht die Serie.
- `update`/`cancel` an Serientermin setzen `series_status` `modified` bzw. `cancelled`.
- `delete` an Serientermin → 400.
- Stub in `tests/events.test.mjs` um `/rest/v1/event_series` erweitern (GET/POST/PATCH/DELETE mit Zustand, damit create/extend/end testbar sind).

### Task 4: Formular `Events.jsx`

**Files:**
- Modify: `src/components/Events.jsx`
- Test: `tests/events-browser.test.mjs`

- Schalter „Wiederholen“ nur beim Anlegen (shadcn `Switch` aus `@/components/ui/switch`). Eingeschaltet: Rhythmus (`NativeSelect`: `weekly` Jede Woche, `biweekly` Alle zwei Wochen, `monthly` Jeden Monat), bei weekly/biweekly sieben Schalter Mo–So (Default: Wochentag des Beginns), bei monthly Eingabe „Tag im Monat“ (Default: Tag des Beginns, min 1 max 31, Hinweis „Kürzere Monate enden am letzten Tag.“), „Ende (optional)“ `Input type="date"` mit Hinweis „Ohne Ende werden Termine rollierend für zwölf Wochen im Voraus angelegt.“
- Beim Senden: `repeat` nur wenn `!editing && repeatOn`: `{frequency, ...(monthly?{dayOfMonth:Number(dayOfMonth)}:{weekdays}), endsOn:endsOn||null, timeZone:deviceTimeZone()}`. Vorher prüfsen: weekly/biweekly mindestens ein Wochentag, monthly 1–31, `endsOn` nicht vor dem lokalen Beginn-Datum; sonst `notify.error` und nicht senden.
- Test: Formular zeigt Felder, Default-Wochentag passt zum Beginn, Anlegen sendet `repeat` (weekly mit [Mo,Do] über Klick auf Wochentagsschalter), Validierung ohne Wochentag sendet nicht, monatlich sendet `dayOfMonth`.

### Task 5: Anzeige, Serien-Dialog, Verlängern

**Files:**
- Modify: `src/components/Events.jsx`, ggf. `tests/events-week-ui.test.mjs`
- Test: `tests/events-browser.test.mjs`, `tests/events-week-ui.test.mjs`

- Detaildialog bei `event.series`: Badge „Serientermin“ (mit `Repeat`), Zeile `seriesLabel(event.series)` unter Beschreibung. „Löschen“ nur ohne Serie. Bei Serie und `!isPast(event)`: Button „Serie“ (outline, `Repeat`) öffnet Dialog „Serie verwalten“ mit Text `seriesLabel` und Button „Serie ab hier beenden“ → Bestätigungsschritt im selben Dialog („Dieser und alle folgenden Termine der Serie werden entfernt. Frühere Termine bleiben.“, Buttons Abbrechen/Bestätigen) → `apiFetch('/api/events/series',{workspaceId,body:{action:'end',id:event.series.id,fromDate:event.seriesDate}})`, `notify.success('Serie beendet.')`, `onChanged('series-end')`, Dialog schließen.
- Karten in Liste und Woche: bei `seriesId` `Repeat`-Symbol (`aria-label="Serientermin"`) neben der Art-Badge.
- Verlängern: `Events` merkt sich `needsExtend` aus GET `/api/events`; ein `useEffect` ruft einmal `POST /api/events/series {action:'extend'}`, bei `extended>0` `load()` und `setWeekReload+1`. Mock-Backends in Tests brauchen kein `needsExtend` (Default undefined → kein Aufruf).
- Tests: Detail zeigt Serienhinweis und keinen Löschen-Knopf; Serien-Dialog sendet `end` mit `fromDate`; Karte zeigt Serientermin-Symbol; `needsExtend:true` löst genau einen `extend`-Aufruf aus und lädt danach neu.

### Task 6: Abschluss

- `PROJEKT.md` Zeile Termine: Wiederholungen vorhanden (wöchentlich/zweiwöchentlich/monatlich, „Serie ab hier beenden“), Limit-Spalte anpassen; Testzahl aktualisieren.
- `STATUS.md` (lokal) ergänzen.
- `npm run test`, `npm run lint`, `npm run typecheck`, `npm run build` grün.
- Commits auf `feature/termine`.
