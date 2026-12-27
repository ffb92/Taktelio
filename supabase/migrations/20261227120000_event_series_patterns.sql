-- Mehrere Wochentage oder ein fester Kalendertag im Monat.
do $$
declare constraint_name text;
begin
 for constraint_name in select conname from pg_constraint
  where conrelid='public.event_series'::regclass and contype='c'
 loop
  execute format('alter table public.event_series drop constraint %I',constraint_name);
 end loop;
end $$;

alter table public.event_series
 add column weekdays smallint[] not null default '{}',
 add column day_of_month smallint,
 add column materialized_until date,
 add column client_request_id uuid;
-- Ein Coach darf keinen fremden Einzeltermin an eine Serie hängen und ihn
-- danach über das Serien-Löschrecht entfernen. series_status bleibt änderbar.
revoke update(series_id,series_date) on public.events from authenticated;
grant update(series_status) on public.events to authenticated;
update public.event_series set weekdays=array[weekday];
alter table public.event_series drop column weekday;

alter table public.event_series
 add check(kind in ('training','match','other')),
 add check(length(title) between 1 and 120),
 add check(length(location)<=200),
 add check(length(notes)<=2000),
 add check(length(time_zone) between 1 and 64),
 add check(duration_minutes between 1 and 1440),
 add check(meet_offset_minutes between 0 and 1440),
 add check(response_offset_minutes between 0 and 10080),
 add check(frequency in ('weekly','biweekly','monthly')),
 add constraint event_series_pattern_check check(
  (frequency in ('weekly','biweekly') and day_of_month is null
   and cardinality(weekdays) between 1 and 7 and weekdays <@ array[1,2,3,4,5,6,7]::smallint[]
   and array_ndims(weekdays)=1 and array_to_string(weekdays,'','?') ~ '^1?2?3?4?5?6?7?$')
  or (frequency='monthly' and weekdays='{}' and day_of_month is not null and day_of_month between 1 and 31)
 ),
 add check(frequency='monthly' or extract(isodow from starts_on)::int=any(weekdays)),
 add check(ends_on is null or ends_on>=starts_on);

grant insert(weekdays,day_of_month,materialized_until,client_request_id),
 update(weekdays,day_of_month,materialized_until,client_request_id) on public.event_series to authenticated;
create unique index event_series_workspace_request on public.event_series(workspace_id,client_request_id)
 where client_request_id is not null;

drop policy if exists event_delete on public.events;
create policy event_delete on public.events for delete to authenticated
 using(
  private.is_workspace_admin(workspace_id)
  or (created_by=(select auth.uid()) and private.is_team_coach(team_id))
  or (series_id is not null and private.is_team_coach(team_id))
 );

-- Ab dem ersten Termin löscht der Coach die Serie selbst (ON DELETE CASCADE).
alter policy event_series_delete on public.event_series
 using(private.is_workspace_admin(workspace_id) or private.is_team_coach(team_id));

-- Der Kontoexport liest die entfallene Spalte direkt. Nur dieses Feld ersetzen.
do $$
declare definition text:=pg_get_functiondef('private.export_user_data()'::regprocedure);
begin
 if strpos(definition,'''weekday'',s.weekday,')=0 then raise exception 'Serienfelder im Kontoexport prüfen'; end if;
 execute replace(definition,'''weekday'',s.weekday,','''weekdays'',s.weekdays,''dayOfMonth'',s.day_of_month,');
end $$;
