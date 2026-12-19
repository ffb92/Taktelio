import {cloudQuery} from './storage.mjs';
import {openPlayersForEvent} from './open-responses.mjs';
import {validRecipient} from './mail.mjs';

// Erinnerung an offene Spieler eines Termins. Einziger Versandweg ist der
// bestehende Mailpfad (worker/mail.mjs mit mail_log), kein weiterer Kanal.
//
// Doppelversand-Schutz: Der Dedup-Schlüssel enthält Termin, Person und den
// Berliner Kalendertag. sendMail beansprucht ihn in public.mail_log atomar
// (unique dedup_key); ein zweiter Aufruf am selben Tag erhält 'sent' oder
// 'pending' und versendet nichts. Am Folgetag ändert sich der Tag im Schlüssel,
// damit ist wieder ein Versand möglich. Ein fehlgeschlagener Versand bleibt
// mit demselben Schlüssel wiederholbar (mail_log: failed -> neuer Versuch).
//
// Empfänger: nur Spieler der Mannschaft mit offener Antwort aus
// openPlayersForEvent (Task-0-Quelle), dazu mit gültiger Adresse und ohne
// Opt-out. Zugesagte, abgesagte, entfernte und gelöschte Spieler liefert die
// Quelle bereits nicht mehr.

export const REMINDER_DAY_ZONE='Europe/Berlin';

// Kalendertag in Berlin (Sommer-/Winterzeit automatisch).
export function berlinDay(value=new Date()){
 const date=value instanceof Date?value:new Date(value);
 if(!Number.isFinite(date.getTime()))throw Error('Ungültiger Zeitpunkt.');
 const parts=new Intl.DateTimeFormat('en-GB',{timeZone:REMINDER_DAY_ZONE,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(date);
 const part=type=>parts.find(entry=>entry.type===type)?.value;
 return `${part('year')}-${part('month')}-${part('day')}`;
}

// Schlüssel je Termin, Person und Tag. Die Person statt der Adresse sorgt für
// höchstens eine Erinnerung pro Tag, auch wenn sich die Adresse ändert.
export function reminderDedupKey(eventId,userId,day){
 return `event_reminder:${String(eventId).toLowerCase()}:${userId}:${day}`;
}

const cleanReason=value=>String(value??'').replace(/[\r\n]+/g,' ').slice(0,160);

// Aufruf gebündelt, damit der Versandweg nur an einer Stelle hängt.
async function deliver(to,template,vars,dedupKey,workspaceId){
 const {sendMail}=await import('./mail.mjs');
 return sendMail(to,template,vars,{dedupKey,...(workspaceId?{workspaceId}:{})});
}

// Erinnern dürfen Vereinsadministratoren und Trainer der Mannschaft.
async function assertCanRemind(ctx,teamId){
 if(['owner','admin'].includes(ctx.role))return;
 const coached=await cloudQuery(ctx,'team_members?team_id=eq.'+teamId+'&user_id=eq.'+ctx.user.id+'&role=eq.coach&select=team_id');
 if(!coached?.length)throw Object.assign(Error('Nur Trainer dieser Mannschaft können erinnern.'),{status:403});
}

// Eine Person. Fehler werden hier abgefangen und als Ergebnis zurückgegeben,
// damit ein einzelner Fehlversand den Rest nicht abbricht.
async function remindOne({ctx,person,eventId,day,vars,send}){
 const dedupKey=reminderDedupKey(eventId,person.userId,day);
 let mail;
 try{
  mail=await send(person.email,'event_reminder',{...vars,recipientName:person.name||''},dedupKey,ctx.workspaceId);
 }catch(error){
  console.error('reminder_mail_failed',JSON.stringify({eventId,userId:person.userId,code:'exception',reason:cleanReason(error?.message||error)}));
  return {status:'failed',reason:'failed'};
 }
 if(mail?.ok&&mail.sent)return {status:'sent'};
 // 'sent': heute bereits zugestellt. 'pending': ein paralleler Aufruf hält die
 // Beanspruchung gerade. Beides ist ein Überspringen, kein Fehler.
 if(mail?.ok&&mail.skipped&&['sent','pending'].includes(mail.code))return {status:'skipped'};
 const reason=typeof mail?.code==='string'?mail.code:'failed';
 console.error('reminder_mail_failed',JSON.stringify({eventId,userId:person.userId,code:reason}));
 return {status:'failed',reason};
}

// Rückgabe: {eventId, day, sent: Anzahl tatsächlich versendeter Erinnerungen,
//   skipped: [{userId,name}] heute bereits erinnert (oder gerade in Versand),
//   failed: [{userId,name,reason}] Einzelfehler, Versand nicht abgebrochen,
//   unreachable: [{userId,name,reason}] kein Versand möglich (no_email|opted_out)}.
// Optionen: {origin, now, deliver}; now und deliver sind für Tests da.
export async function remindOpenPlayers(ctx,eventId,options={}){
 const day=berlinDay(options.now??new Date());
 const send=options.deliver||deliver;
 const open=await openPlayersForEvent(ctx,eventId);
 await assertCanRemind(ctx,open.teamId);
 const rows=await cloudQuery(ctx,'events?id=eq.'+open.eventId+'&workspace_id=eq.'+ctx.workspaceId+'&select=id,title,starts_at,ends_at,meet_at,location,cancelled_at');
 const event=rows?.[0];
 if(!event)throw Object.assign(Error('Termin nicht gefunden.'),{status:404});
 if(event.cancelled_at)throw Object.assign(Error('Dieser Termin wurde abgesagt.'),{status:409});

 const unreachable=[],candidates=[];
 // Opt-out kommt aus dem Roster; fehlt der Wert, gilt Benachrichtigung.
 const roster=open.players.length?await cloudQuery(ctx,'rpc/workspace_roster','POST',{wid:ctx.workspaceId}):[];
 const notify=new Map((roster||[]).map(person=>[person.user_id,person.email_notifications_enabled!==false]));
 for(const person of open.players){
  if(!validRecipient(person.email)){unreachable.push({userId:person.userId,name:person.name,reason:'no_email'});continue}
  if(notify.get(person.userId)===false){unreachable.push({userId:person.userId,name:person.name,reason:'opted_out'});continue}
  candidates.push(person);
 }
 const result={eventId:event.id,day,sent:0,skipped:[],failed:[],unreachable};
 if(!candidates.length)return result;

 const teams=await cloudQuery(ctx,'teams?id=eq.'+open.teamId+'&workspace_id=eq.'+ctx.workspaceId+'&select=name');
 const vars={
  eventId:event.id,title:event.title,teamName:teams?.[0]?.name||'Mannschaft',
  startsAt:event.starts_at,endsAt:event.ends_at??null,meetAt:event.meet_at??null,location:event.location??'',
 };
 if(options.origin){try{vars.url=new URL('/',options.origin).toString()}catch{}}

 const settled=await Promise.allSettled(candidates.map(person=>remindOne({ctx,person,eventId:event.id,day,vars,send})));
 settled.forEach((entry,index)=>{
  const person=candidates[index];
  if(entry.status==='rejected'){
   console.error('reminder_mail_failed',JSON.stringify({eventId:event.id,userId:person.userId,code:'exception',reason:cleanReason(entry.reason?.message||entry.reason)}));
   result.failed.push({userId:person.userId,name:person.name,reason:'failed'});
   return;
  }
  if(entry.value.status==='sent')result.sent++;
  else if(entry.value.status==='skipped')result.skipped.push({userId:person.userId,name:person.name});
  else result.failed.push({userId:person.userId,name:person.name,reason:entry.value.reason});
 });
 return result;
}