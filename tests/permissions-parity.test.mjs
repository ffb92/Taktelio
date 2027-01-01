import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {ASSIGNABLE_PERMISSIONS} from '../shared/permissions.mjs';

const migrationFile='20270101130000_berechtigungen.sql';
const normalize=sql=>sql.replace(/\s+/g,' ').trim();
const migration=normalize(await readFile(new URL('../supabase/migrations/'+migrationFile,import.meta.url),'utf8'));

test('team_permissions erlaubt genau die assignable-Rechte aus shared/permissions.mjs',()=>{
 const match=migration.match(/check\s*\(\s*permission\s+in\s*\(([^)]*)\)\s*\)/i);
 assert.ok(match,'check(permission in (...)) fehlt in '+migrationFile);
 const listed=[...match[1].matchAll(/'([^']+)'/g)].map(m=>m[1]);
 assert.deepEqual([...listed].sort(),[...ASSIGNABLE_PERMISSIONS].sort());
});

test('SQL-Helfer fuer team_permissions haben Grants nur fuer authenticated',()=>{
 assert.ok(
  migration.includes('revoke all on function private.has_team_permission(uuid,text),private.can_manage_team_cash(uuid) from public,anon'),
  'revoke all fuer die Helfer fehlt'
 );
 assert.ok(
  migration.includes('grant execute on function private.has_team_permission(uuid,text),private.can_manage_team_cash(uuid) to authenticated'),
  'grant execute fuer die Helfer fehlt'
 );
});

test('can_manage_team_cash prueft Admin, Team-Coach und cash.write-Eintrag',()=>{
 const match=migration.match(/create or replace function private\.can_manage_team_cash\(tid uuid\) returns boolean(.*?)\$\$;/i);
 assert.ok(match,'can_manage_team_cash fehlt in '+migrationFile);
 const body=match[1];
 assert.match(body,/is_workspace_admin\s*\(/);
 assert.match(body,/is_team_coach\s*\(/);
 assert.match(body,/has_team_permission\s*\(\s*tid\s*,\s*'cash\.write'\s*\)/);
});

test('alle Funktionen der Migration setzen search_path und entziehen anon vor dem Grant',()=>{
 const creations=(migration.match(/create or replace function /gi)||[]).length;
 const searchPaths=(migration.match(/set search_path\s*=\s*''/gi)||[]).length;
 assert.equal(searchPaths,creations,'jede Funktion braucht set search_path=\'\'');
 assert.ok(/create or replace function private\.club_member_teams\b[^;]*security definer/i.test(migration));
 assert.match(migration,/create or replace function public\.club_member_teams\b[^;]*security invoker/i);
 for(const match of migration.matchAll(/grant execute on function ([^;]+?) to (authenticated|service_role)/gi)){
  const targets=match[1];
  const grantAt=match.index;
  const before=migration.slice(0,grantAt);
  for(const fn of targets.split(/,(?![^(]*\))/)){
   const signature=fn.trim().replace(/^where\s+/,'');
   const name=signature.split('(')[0];
   assert.ok(before.includes('revoke all on function')||before.includes(name),'revoke vor grant fehlt für '+name);
  }
  assert.ok(/revoke all on function [^;]*from [^;]*(public|anon|authenticated)/i.test(before),'revoke vor grant fehlt vor '+targets);
 }
});
