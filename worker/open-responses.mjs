import {cloudQuery} from './storage.mjs';
import {isUuid} from '../shared/events.mjs';

// Offene Spieler eines Termins: nur Mitglieder der Mannschaft mit Rolle
// 'player', die nicht gelöscht sind und noch keine Rückmeldung abgegeben haben.
// Jede vorhandene Antwortzeile (accepted, declined, maybe) gilt als beantwortet.
// Entfernte Mitglieder fehlen bereits im Roster; Coaches antworten nicht und
// zählen deshalb nicht als offen. Sortierung ist stabil nach Name, dann ID.
export function selectOpenPlayers(roster,responses,teamId){
 const answered=new Set((responses||[]).map(row=>row.user_id));
 return (roster||[])
  .filter(person=>person.team_id===teamId&&person.team_role==='player'&&!person.deleted&&!answered.has(person.user_id))
  .map(person=>({userId:person.user_id,name:person.name,email:person.email||null}))
  .sort((a,b)=>a.name.localeCompare(b.name,'de')||a.userId.localeCompare(b.userId));
}

// Gemeinsame Quelle für Terminansicht und Erinnerungsversand. Wirft Fehler mit
// status 400 bei ungültiger ID und 404, wenn der Termin im Verein nicht existiert.
export async function openPlayersForEvent(ctx,eventId){
 if(!isUuid(eventId))throw Object.assign(Error('Ungültiger Termin.'),{status:400});
 const rows=await cloudQuery(ctx,'events?id=eq.'+eventId+'&workspace_id=eq.'+ctx.workspaceId+'&select=id,team_id');
 if(!rows.length)throw Object.assign(Error('Termin nicht gefunden.'),{status:404});
 const event=rows[0];
 const [roster,responses]=await Promise.all([
  cloudQuery(ctx,'rpc/workspace_roster','POST',{wid:ctx.workspaceId}),
  cloudQuery(ctx,'event_responses?event_id=eq.'+eventId+'&select=event_id,user_id,status'),
 ]);
 return {eventId:event.id,teamId:event.team_id,players:selectOpenPlayers(roster,responses,event.team_id)};
}
