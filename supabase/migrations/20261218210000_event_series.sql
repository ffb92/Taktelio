-- Serientermine: Definition einer Wiederholung und Zuordnung der Termine.
--
-- Rein additiv. Bestehende Termine bleiben unverändert gültige Einzeltermine
-- (series_id null, series_status 'regular'). Keine Spalte wird gelöscht oder
-- umbenannt, bestehende Policies, Grants und Constraints bleiben bestehen.
-- Dokumentation und Rückrollplan: docs/serientermine-datenmodell.md
--
-- Modell
-- ------
-- public.event_series beschreibt die Wiederholung (Regel und Vorlage).
-- Jede Occurrence ist eine echte Zeile in public.events. Das entspricht der
-- bestehenden Architektur: Rückmeldungen (event_responses), Anwesenheit,
-- Planbezug und Sichtbarkeit hängen an events.id. Eine Expansion erst beim
-- Lesen würde all das ein zweites Mal brauchen; deshalb werden Termine
-- materialisiert.
--
-- events.series_id     -> Serie, zu der der Termin gehört (null = Einzeltermin).
-- events.series_date   -> Slot der Serie: das Datum, für das die Occurrence
--   erzeugt wurde (Kalendertag in der Zeitzone der Serie). Der Slot bleibt
--   stehen, auch wenn der Termin auf ein anderes Datum verschoben wird. Er ist
--   der Schlüssel innerhalb der Serie (eindeutig je Serie).
-- events.series_status -> 'regular'   entspricht der Serie
--                         'modified'  Einzeltermin geändert, Serie unangetastet
--                         'cancelled' Einzeltermin abgesagt (cancelled_at gesetzt)
--   Ausnahme im Sinne der Seriensteuerung ist jeder Termin mit
--   series_status <> 'regular' oder gesetztem cancelled_at.
--
-- Wiederholungsregel
-- ------------------
-- Slot k (k >= 0) = starts_on + k * 7 Tage * (weekly = 1, biweekly = 2).
-- weekday ist der ISO-Wochentag von starts_on (1 = Montag ... 7 = Sonntag) und
-- wird per Constraint daran gebunden. Ein Slot gehört zur Serie, solange
-- ends_on null ist (unbegrenzt) oder slot <= ends_on gilt (einschließlich).
-- Beginn in UTC: (slot + starts_time) at time zone time_zone. Dadurch bleibt
-- die Wanduhrzeit über Sommer-/Winterzeit gleich, weil jeder Slot neu in der
-- Zeitzone gerechnet wird.
-- ends_at            = starts_at + duration_minutes
-- meet_at            = starts_at - meet_offset_minutes
-- response_deadline  = starts_at - response_offset_minutes
-- kind, title, location, notes und team_id stammen aus der Serie.
-- ended_at stoppt die Serie sofort (keine neuen Termine mehr), ohne bereits
-- materialisierte Termine zu löschen.

create table public.event_series (
 id uuid primary key default gen_random_uuid(),
 workspace_id uuid not null references public.workspaces(id) on delete cascade,
 team_id uuid not null,
 created_by uuid not null references auth.users(id),
 kind text not null default 'training' check(kind in ('training','match','other')),
 title text not null check(length(title) between 1 and 120),
 location text not null default '' check(length(location)<=200),
 notes text not null default '' check(length(notes)<=2000),
 frequency text not null default 'weekly' check(frequency in ('weekly','biweekly')),
 weekday smallint not null check(weekday between 1 and 7),
 starts_on date not null,
 ends_on date,
 starts_time time not null,
 time_zone text not null default 'Europe/Berlin' check(length(time_zone) between 1 and 64),
 duration_minutes integer check(duration_minutes>0 and duration_minutes<=1440),
 meet_offset_minutes integer check(meet_offset_minutes>=0 and meet_offset_minutes<=1440),
 response_offset_minutes integer check(response_offset_minutes>=0 and response_offset_minutes<=10080),
 ended_at timestamptz,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(id,workspace_id),
 foreign key(team_id,workspace_id) references public.teams(id,workspace_id) on delete cascade,
 check(extract(isodow from starts_on)::int=weekday),
 check(ends_on is null or ends_on>=starts_on)
);
create index event_series_workspace_start on public.event_series(workspace_id,starts_on);
create index event_series_team_start on public.event_series(team_id,starts_on);

-- Zuordnung der Termine zur Serie. Der zusammengesetzte Fremdschlüssel stellt
-- sicher, dass eine Serie nie aus einem anderen Verein referenziert wird.
-- Ein Termin mit series_id null bleibt ein Einzeltermin; series_date und
-- series_status sind dann null bzw. 'regular'.
alter table public.events
 add column series_id uuid,
 add column series_date date,
 add column series_status text not null default 'regular',
 add constraint events_series_status_check check(series_status in ('regular','modified','cancelled')),
 add constraint events_series_shape_check check(
  (series_id is null and series_date is null and series_status='regular')
  or (series_id is not null and series_date is not null)
 ),
 add constraint events_series_cancelled_check check(series_status<>'cancelled' or cancelled_at is not null),
 add constraint events_series_fkey foreign key(series_id,workspace_id)
  references public.event_series(id,workspace_id) on delete cascade;

-- Eine Occurrence je Serie und Slot. Schützt auch gegen Dubletten, wenn zwei
-- Anfragen gleichzeitig fehlende Termine nachtragen.
create unique index events_series_occurrence on public.events(series_id,series_date)
 where series_id is not null;

-- Spaltenrechte: der Worker schreibt mit dem JWT der Person, daher müssen die
-- neuen Spalten für authenticated schreibbar sein. Zeilenrechte bleiben
-- unverändert (event_create/event_update/event_delete).
grant insert(series_id,series_date,series_status) on public.events to authenticated;
grant update(series_id,series_date,series_status) on public.events to authenticated;

alter table public.event_series enable row level security;
revoke all on public.event_series from anon,authenticated;
grant select on public.event_series to authenticated;
grant insert(workspace_id,team_id,created_by,kind,title,location,notes,frequency,weekday,starts_on,ends_on,starts_time,time_zone,duration_minutes,meet_offset_minutes,response_offset_minutes)
 on public.event_series to authenticated;
grant update(kind,title,location,notes,frequency,weekday,starts_on,ends_on,starts_time,time_zone,duration_minutes,meet_offset_minutes,response_offset_minutes,ended_at,updated_at)
 on public.event_series to authenticated;
grant delete on public.event_series to authenticated;

-- Sichtbarkeit wie bei Terminen: Administratoren vereinsweit, sonst die eigene
-- Mannschaft. Verwalten dürfen Vereinsadministratoren und Trainer der Mannschaft.
create policy event_series_read on public.event_series for select to authenticated
 using(private.is_workspace_admin(workspace_id) or private.is_team_member(team_id));
create policy event_series_create on public.event_series for insert to authenticated
 with check(
  created_by=(select auth.uid())
  and (private.is_workspace_admin(workspace_id) or private.is_team_coach(team_id))
 );
create policy event_series_update on public.event_series for update to authenticated
 using(private.is_workspace_admin(workspace_id) or private.is_team_coach(team_id))
 with check(private.is_workspace_admin(workspace_id) or private.is_team_coach(team_id));
create policy event_series_delete on public.event_series for delete to authenticated
 using(
  private.is_workspace_admin(workspace_id)
  or (created_by=(select auth.uid()) and private.is_team_coach(team_id))
 );
