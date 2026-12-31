import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {createDatabase} from './fixtures/database.mjs';
import {freshDatabaseSql} from '../scripts/database-schema.mjs';

const baseMigration='20261218210000_event_series.sql';
const patternMigration='20261227140000_event_series_patterns.sql';
const owner='40000000-0000-4000-8000-000000000001';
const coach='40000000-0000-4000-8000-000000000002';
const player='40000000-0000-4000-8000-000000000003';
const outsider='40000000-0000-4000-8000-000000000004';

// Datenbank auf dem Stand vor den Serienmigrationen, mit zwei gewachsenen
// Einzelterminen und einer Rückmeldung, wie sie in Produktion vorhanden sind.
async function legacyDatabase(){
 const db=await createDatabase();
 try{
  const fresh=await freshDatabaseSql();
  const marker='-- supabase/migrations/'+baseMigration;
  const index=fresh.indexOf(marker);
  assert.ok(index>0,'fresh-install assembly must include '+baseMigration);
  await db.exec(fresh.slice(0,index)+'\ncommit;\n');
  await db.exec(`
   begin;
   insert into auth.users(id,email,email_confirmed_at) values
    ('${owner}','owner@example.invalid',now()),('${coach}','coach@example.invalid',now()),
    ('${player}','player@example.invalid',now()),('${outsider}','outsider@example.invalid',now());
   select set_config('request.jwt.claims','{"sub":"${owner}","role":"authenticated"}',true);
   select set_config('test.club',public.create_workspace('Serien Test')::text,false);
   do $$ declare tid uuid; begin
    insert into public.teams(workspace_id,name,created_by) values(current_setting('test.club')::uuid,'U13','${owner}') returning id into tid;
    perform set_config('test.team',tid::text,false);
    insert into public.team_members(team_id,user_id,role) values(tid,'${coach}','coach'),(tid,'${player}','player');
    insert into public.events(workspace_id,team_id,created_by,kind,title,starts_at,location)
    values(current_setting('test.club')::uuid,tid,'${owner}','training','Alttermin Eins','2027-01-05T17:00:00Z','Sportplatz');
    insert into public.events(workspace_id,team_id,created_by,kind,title,starts_at,cancelled_at)
    values(current_setting('test.club')::uuid,tid,'${owner}','training','Alttermin Zwei','2027-01-07T17:00:00Z',now());
   end $$;
   insert into public.event_responses(event_id,user_id,status,note)
   select id,'${player}','accepted','Komme' from public.events where title='Alttermin Eins';
   commit;
  `);
  return db;
 }catch(error){await db.close();throw error}
}

test('series migrations leave existing events and responses untouched and enable series rows',async()=>{
 const db=await legacyDatabase();
 const migration=name=>readFile(new URL('../supabase/migrations/'+name,import.meta.url),'utf8');
 try{
  await db.exec(await migration(baseMigration));
  const later=(await readdir(new URL('../supabase/migrations/',import.meta.url))).filter(f=>f.endsWith('.sql')&&f>baseMigration&&f<patternMigration);
  for(const file of later)await db.exec(await migration(file));
  await db.exec(await migration(patternMigration));

  await db.exec(`
   begin;
   select set_config('request.jwt.claims','{"sub":"${owner}","role":"authenticated"}',true);
   set local role authenticated;
   do $$ declare n int; legacy record; begin
    select count(*) into n from public.events;
    if n<>2 then raise exception 'TEST: legacy event count %',n;end if;
    select * into legacy from public.events where title='Alttermin Eins';
    if legacy.starts_at<>'2027-01-05T17:00:00Z'::timestamptz or legacy.location<>'Sportplatz' or legacy.cancelled_at is not null
     or legacy.series_id is not null or legacy.series_date is not null or legacy.series_status<>'regular' then
     raise exception 'TEST: legacy event changed';
    end if;
    select * into legacy from public.events where title='Alttermin Zwei';
    if legacy.cancelled_at is null or legacy.series_id is not null then raise exception 'TEST: cancelled legacy event changed';end if;
    select count(*) into n from public.event_responses where status='accepted' and note='Komme';
    if n<>1 then raise exception 'TEST: legacy response count %',n;end if;
   end $$;
   reset role;
   commit;
  `);

  await db.exec(`
   begin;
   select set_config('request.jwt.claims','{"sub":"${coach}","role":"authenticated"}',true);
   set local role authenticated;
   do $$ declare sid uuid; eid uuid; tid uuid:=current_setting('test.team')::uuid; club uuid:=current_setting('test.club')::uuid; begin
    insert into public.event_series(workspace_id,team_id,created_by,title,frequency,weekdays,starts_on,starts_time,client_request_id)
    values(club,tid,'${coach}','Wochentraining','weekly',array[1,4]::smallint[],'2027-01-04','18:00','abababab-abab-4bab-8bab-abababababab')
    returning id into sid;
    if (select weekdays from public.event_series where id=sid)<>array[1,4]::smallint[] then raise exception 'TEST: weekdays not stored';end if;
    begin
     insert into public.event_series(workspace_id,team_id,created_by,title,frequency,weekdays,starts_on,starts_time,client_request_id)
     values(club,tid,'${coach}','Dublette','weekly',array[1]::smallint[],'2027-01-04','18:00','abababab-abab-4bab-8bab-abababababab');
     raise exception 'TEST: duplicate request id accepted';
    exception when unique_violation then null;end;
    insert into public.events(workspace_id,team_id,created_by,kind,title,starts_at,series_id,series_date)
    values(club,tid,'${coach}','training','Wochentraining','2027-01-04T17:00:00Z',sid,'2027-01-04') returning id into eid;
    begin
     insert into public.events(workspace_id,team_id,created_by,kind,title,starts_at,series_id,series_date)
     values(club,tid,'${coach}','training','Wochentraining','2027-01-04T17:00:00Z',sid,'2027-01-04');
     raise exception 'TEST: duplicate occurrence accepted';
    exception when unique_violation then null;end;
    update public.events set series_status='modified' where id=eid;
    begin
     update public.events set series_id=(select id from public.event_series limit 1) where title='Alttermin Eins';
     raise exception 'TEST: series_id updatable';
    exception when insufficient_privilege then null;end;
    delete from public.event_series where id=sid;
    if exists(select 1 from public.events where id=eid) then raise exception 'TEST: occurrence survived series delete';end if;
   end $$;
   reset role;
   commit;
  `);

  await db.exec(`
   begin;
   select set_config('request.jwt.claims','{"sub":"${player}","role":"authenticated"}',true);
   set local role authenticated;
   do $$ begin
    begin
     insert into public.event_series(workspace_id,team_id,created_by,title,frequency,weekdays,starts_on,starts_time)
     values(current_setting('test.club')::uuid,current_setting('test.team')::uuid,'${player}','Spielerserie','weekly',array[1]::smallint[],'2027-01-04','18:00');
     raise exception 'TEST: player created series';
    exception when insufficient_privilege or check_violation then null;end;
   end $$;
   reset role;
   commit;
  `);

  await db.exec(`
   begin;
   select set_config('request.jwt.claims','{"sub":"${outsider}","role":"authenticated"}',true);
   set local role authenticated;
   do $$ declare n int; begin
    select count(*) into n from public.event_series;
    if n<>0 then raise exception 'TEST: outsider saw series %',n;end if;
   end $$;
   reset role;
   commit;
  `);
 }finally{await db.close()}
});
