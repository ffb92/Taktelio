// Zugriffsprofil einer Person im Worker: Vereinsrolle plus je Mannschaft
// Teamrolle und Zusatzrechte aus team_permissions. Die REST-Abfragen laufen
// parallel; cloudQuery wird erst zur Laufzeit aufgerufen, deshalb ist der
// zirkulaere Import zu storage.mjs unkritisch.
import {cloudQuery} from './storage.mjs';

export async function loadAccess(ctx){
 const [teams,members,permissions]=await Promise.all([
  cloudQuery(ctx,'teams?workspace_id=eq.'+ctx.workspaceId+'&select=id,name'),
  cloudQuery(ctx,'team_members?user_id=eq.'+ctx.user.id+'&select=team_id,role'),
  cloudQuery(ctx,'team_permissions?user_id=eq.'+ctx.user.id+'&select=team_id,permission'),
 ]);
 const teamIds=new Set((teams||[]).map(t=>t.id));
 /** @type {Map<string,{teamId:string,role:string|null,permissions:string[]}>} */
 const byTeam=new Map();
 for(const row of members||[]){
  if(!teamIds.has(row.team_id))continue;
  // Der Schluessel (team_id,user_id) ist eindeutig; eine doppelte Zeile wuerde
  // sonst still die erste ueberschreiben.
  if(byTeam.has(row.team_id))continue;
  byTeam.set(row.team_id,{teamId:row.team_id,role:row.role??null,permissions:[]});
 }
 for(const row of permissions||[]){
  if(!teamIds.has(row.team_id))continue;
  let team=byTeam.get(row.team_id);
  if(!team){team={teamId:row.team_id,role:null,permissions:[]};byTeam.set(row.team_id,team)}
  team.permissions.push(row.permission);
 }
 return {
  role:ctx.role,
  teams:[...byTeam.values()],
  // Alle Mannschaften des Vereins mit Namen, damit Aufrufer (Taktik, Scouting)
  // die Liste nicht ein zweites Mal laden muessen.
  workspaceTeams:(teams||[]).map(t=>({id:t.id,name:t.name??''})),
 };
}
