import {cloudQuery} from './storage.mjs';

// Relevante Felder für eine Änderungsmail: Datum, Uhrzeit, Ort, Titel.
// Hinweise, Rückmeldefrist und der Planbezug lösen keine Mail aus.
const RELEVANT_FIELDS=['title','starts_at','ends_at','meet_at','location'];

const value=v=>v===undefined||v===''?null:v;

export function relevantEventChange(before,after){
 if(!before||!after)return false;
 return RELEVANT_FIELDS.some(key=>value(before[key])!==value(after[key]));
}

// Empfänger: Mitglieder der Mannschaft mit E-Mail-Adresse, nicht gelöscht und
// ohne aktiviertes Opt-out. Fehlt das Feld (Altbestand), gilt Benachrichtigung.
export function eligibleRecipients(roster,teamId){
 return (roster||[]).filter(person=>
  person.team_id===teamId
  &&!person.deleted
  &&typeof person.email==='string'&&person.email.includes('@')
  &&person.email_notifications_enabled!==false);
}

async function key(parts){
 const bytes=new TextEncoder().encode(parts.join('\u0000'));
 const digest=await crypto.subtle.digest('SHA-256',bytes);
 return Array.from(new Uint8Array(digest)).map(b=>b.toString(16).padStart(2,'0')).join('').slice(0,32);
}

// Versand über das Mail-Modul. Die Signatur ist an einer Stelle gebündelt,
// damit Aufrufer nicht vom Versanddienst abhängen.
async function deliver(to,template,vars,dedupKey,workspaceId){
 const {sendMail}=await import('./mail.mjs');
 return sendMail(to,template,vars,{dedupKey,...(workspaceId?{workspaceId}:{})});
}

function eventVars(event,teamName,origin,before){
 return {
  eventId:event.id,title:event.title,teamName,
  startsAt:event.starts_at,endsAt:event.ends_at??null,meetAt:event.meet_at??null,
  location:event.location??'',url:new URL('/',origin).toString(),
  previous:before?{title:before.title,startsAt:before.starts_at,endsAt:before.ends_at??null,meetAt:before.meet_at??null,location:before.location??''}:null,
 };
}

async function dispatchEventMail(ctx,{template,event,before=null,origin}){
 try{
  const roster=await cloudQuery(ctx,'rpc/workspace_roster','POST',{wid:ctx.workspaceId});
  const recipients=eligibleRecipients(roster,event.team_id);
  if(!recipients.length)return 0;
  const teams=await cloudQuery(ctx,'teams?id=eq.'+event.team_id+'&workspace_id=eq.'+ctx.workspaceId+'&select=name');
  const teamName=teams?.[0]?.name||'Mannschaft';
  const vars=eventVars(event,teamName,origin,before);
  const fingerprint=await key([template,event.id,
   event.title||'',event.starts_at||'',event.ends_at||'',event.meet_at||'',event.location||'',
   event.cancelled_at||'',event.updated_at||'',
  ]);
  const results=await Promise.allSettled(recipients.map(person=>{
   const dedupKey=template+':'+person.user_id+':'+fingerprint;
   return deliver(person.email,template,{...vars,recipientName:person.name||''},dedupKey,ctx.workspaceId);
  }));
  const failed=results.filter(result=>result.status==='rejected');
  for(const failure of failed)console.error('event_mail_failed',JSON.stringify({template,eventId:event.id,reason:String(failure.reason?.message||failure.reason).slice(0,200)}));
  return results.length-failed.length;
 }catch(error){
  // Ein Mailfehler darf den Termin-Write nie scheitern lassen.
  console.error('event_mail_failed',JSON.stringify({template,eventId:event?.id,reason:String(error?.message||error).slice(0,200)}));
  return 0;
 }
}

export async function notifyEventCreated(ctx,event,origin){
 if(!event?.team_id)return 0;
 return dispatchEventMail(ctx,{template:'event_created',event,origin});
}

export async function notifyEventUpdated(ctx,event,before,origin){
 if(!event?.team_id||!relevantEventChange(before,event))return 0;
 return dispatchEventMail(ctx,{template:'event_updated',event,before,origin});
}

export async function notifyEventCancelled(ctx,event,origin){
 if(!event?.team_id)return 0;
 return dispatchEventMail(ctx,{template:'event_cancelled',event,origin});
}

export async function notifyClubInvitation(ctx,{id,email,url,role,teamName,clubName,inviterName}){
 try{
  const roleLine=role==='player'?`als Spieler${teamName?` der Mannschaft ${teamName}`:''}`:'als Trainer';
  const vars={
   subject:`Einladung in den Verein ${clubName||'dein Verein'}`,
   club:clubName||'dein Verein',inviter:inviterName||'Ein Teammitglied',roleLine,url,
  };
  const dedupKey='club_invitation:'+(id||'')+':'+email;
  return await deliver(email,'club_invitation',vars,dedupKey,ctx.workspaceId);
 }catch(error){
  console.error('invite_mail_failed',JSON.stringify({invitationId:id,reason:String(error?.message||error).slice(0,200)}));
  return 0;
 }
}
