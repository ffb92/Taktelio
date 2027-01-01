// Zugriffsprofil einer Person im Worker: Vereinsrolle plus je Mannschaft
// Teamrolle und Zusatzrechte aus team_permissions. Die REST-Abfragen laufen
// parallel; cloudQuery wird erst zur Laufzeit aufgerufen, deshalb ist der
// zirkulaere Import zu storage.mjs unkritisch.
import {cloudQuery} from './storage.mjs';

export async function loadAccess(ctx){
 const [teams,members,permissions]=await Promise.all([
  cloudQuery(ctx,'teams?workspace_id=eq.'+ctx.workspaceId+'&select=id'),
  cloudQuery(ctx,'team_members?user_id=eq.'+ctx.user.id+'&select=team_id,role'),
  cloudQuery(ctx,'team_permissions?user_id=eq.'+ctx.user.id+'&select=team_id,permission'),
 ]);
 const teamIds=new Set((teams||[]).map(t=>t.id));
 /** @type {Map<string,{teamId:string,role:string|null,permissions:string[]}>} */
 const byTeam=new Map();
 for(const row of members||[]){
  if(!teamIds.has(row.team_id))continue;
  const existing=byTeam.get(row.team_id);
  if(existing)existing.role=row.role??null;
  else byTeam.set(row.team_id,{teamId:row.team_id,role:row.role??null,permissions:[]});
 }
 for(const row of permissions||[]){
  if(!teamIds.has(row.team_id))continue;
  let team=byTeam.get(row.team_id);
  if(!team){team={teamId:row.team_id,role:null,permissions:[]};byTeam.set(row.team_id,team)}
  team.permissions.push(row.permission);
 }
 return {role:ctx.role,teams:[...byTeam.values()]};
}
