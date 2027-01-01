import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';

const root=new URL('../',import.meta.url);
const sqlLiteral=value=>"'"+JSON.stringify(value).replaceAll("'","''")+"'::jsonb";

// A fresh-install snapshot assembled from the original SQL, not a migration
// for an existing project. Historical migration files remain unchanged.
export async function freshDatabaseSql(){
 const foundation=await readFile(new URL('db/workspace-foundation.sql',root),'utf8');
 const legacyCopy='insert into public.exercises(id,payload) select id,payload from public.sc27_exercises where created_by is null;';
 if(!foundation.includes(legacyCopy))throw Error('Foundation changed: review fresh-install assembly.');
 const files=[
  'db/workspace-grants.sql',
  'db/workspace-owner-constraint.sql',
  'db/club-profile-invitations.sql',
  'db/club-members-fix.sql',
  'supabase/migrations/20261113074651_ai_usage_limits.sql',
  'supabase/migrations/20261114162537_authenticated_invitation_preview.sql',
  'supabase/migrations/20261114183347_invitation_names_and_public_preview.sql',
  'supabase/migrations/20261114203043_raise_ai_pilot_limits.sql',
  'supabase/migrations/20261115120000_training_plan_updates.sql',
  'supabase/migrations/20261115130000_teams_events_attendance.sql',
  'supabase/migrations/20261115150000_event_write_privileges.sql',
  'supabase/migrations/20261122170000_team_coach_scope.sql',
  'supabase/migrations/20261122180000_event_idempotency.sql',
  'supabase/migrations/20261122190000_event_training_plan.sql',
  'supabase/migrations/20261205190000_profile_visibility.sql',
  'supabase/migrations/20261205200000_account_lifecycle.sql',
  'supabase/migrations/20261206120000_images.sql',
  'supabase/migrations/20261206130000_images_select_policy.sql',
  'supabase/migrations/20261206140000_club_member_admin.sql',
  'supabase/migrations/20261206150000_role_team_sync.sql',
  'supabase/migrations/20261206160000_plan_team_sharing.sql',
  'supabase/migrations/20261206170000_exercise_edit_delete.sql',
  'supabase/migrations/20261218120000_lint_policy_cleanup.sql',
  'supabase/migrations/20261218130000_plan_duplicate_search.sql',
  'supabase/migrations/20261218210000_event_series.sql',
  'supabase/migrations/20261218211500_mail_log.sql',
  'supabase/migrations/20261218213000_email_notification_optout.sql',
  'supabase/migrations/20261218220000_exercise_reports.sql',
  'supabase/migrations/20261218223000_exercise_review.sql',
  'supabase/migrations/20261218230000_player_login_gate.sql',
  'supabase/migrations/20261218233000_user_data_export.sql',
  'supabase/migrations/20261219000000_account_hard_delete.sql',
  'supabase/migrations/20261220090000_plan_search_total.sql',
  'supabase/migrations/20261227120000_tactics.sql',
  'supabase/migrations/20261227121000_tactics_account.sql',
  'supabase/migrations/20261227130000_exercise_review_removal.sql',
  'supabase/migrations/20261227140000_event_series_patterns.sql',
  'supabase/migrations/20261227150000_tactics_pin.sql',
  'supabase/migrations/20261227160000_event_tactics_link.sql',
  'supabase/migrations/20261227170000_event_match_fields.sql',
  'supabase/migrations/20261227180000_scouting_players.sql',
  'supabase/migrations/20261227181000_scouting_account.sql',
  'supabase/migrations/20270101130000_berechtigungen.sql',
  'supabase/migrations/20270101140000_team_cash.sql',
  'supabase/migrations/20270101141000_team_cash_account.sql',
  'supabase/migrations/20270101142000_cash_roster_treasurer.sql',
  'supabase/migrations/20270101143000_cash_team_visibility.sql',
  'supabase/migrations/20270101150000_remove_member_guard.sql',
  'supabase/migrations/20270101160000_coach_chat.sql',
  'supabase/migrations/20270101161000_coach_account.sql',
  'supabase/migrations/20270101162000_ai_quota_pilot.sql',
  'supabase/migrations/20270102090000_team_penalties.sql',
  'supabase/migrations/20270102091000_team_penalties_account.sql',
  'supabase/migrations/20270102100000_social_media.sql',
  'supabase/migrations/20270102101000_social_account.sql',
];
 const fragments=await Promise.all(files.map(async file=>'-- '+file+'\n'+await readFile(new URL(file,root),'utf8')));
 const exercises=JSON.parse(await readFile(new URL('data/exercises.json',root),'utf8'));
 const seed=exercises.map(e=>`insert into public.exercises(id,payload) values('${e.id.replaceAll("'","''")}',${sqlLiteral(e)});`).join('\n');
 return `-- Fresh Supabase database only. Never apply to an existing application database.
begin;
do $$ begin
 if to_regclass('auth.users') is null then raise exception 'Supabase Auth schema required'; end if;
 if exists(select 1 from pg_tables where schemaname='public') then
  raise exception 'Fresh-install schema requires an empty public schema';
 end if;
end $$;
${foundation.replace(legacyCopy,'-- Legacy catalog copy omitted; seed comes from data/exercises.json.')}
${fragments.join('\n')}
${seed}
commit;
`;
}

if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url))process.stdout.write(await freshDatabaseSql());
