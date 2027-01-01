import {cloudQuery} from './storage.mjs';
import {berlinDay} from './event-reminders.mjs';
import {validRecipient} from './mail.mjs';
import {cashTeamIds} from './cash-access.mjs';
import {chargesByFee} from './cash-charges.mjs';
import {formatEuro,validCashDate} from '../shared/cash.mjs';
import {APP_BASE} from '../shared/app-paths.mjs';

// Erinnerung an offene Beiträge einer Mannschaft. Einziger Versandweg ist der
// bestehende Mailpfad (worker/mail.mjs mit mail_log), kein weiterer Kanal.
//
// Doppelversand-Schutz: Der Dedup-Schlüssel enthält Mannschaft, Beitrag (oder
// 'all'), Person und den Berliner Kalendertag. sendMail beansprucht ihn in
// public.mail_log atomar; ein zweiter Aufruf am selben Tag erhält 'sent' oder
// 'pending' und versendet nichts. Am Folgetag ändert sich der Tag im Schlüssel,
// damit ist wieder ein Versand möglich. Ein fehlgeschlagener Versand bleibt mit
// demselben Schlüssel wiederholbar (mail_log: failed -> neuer Versuch).
//
// Empfänger: nur Spieler der Mannschaft (team_members.role='player') mit
// mindestens einer offenen Charge, dazu mit gültiger Adresse und ohne Opt-out.
// Namen, Adressen und Opt-out kommen aus dem Roster; fehlt dort ein Name, heißt
// die Person in der Rückgabe 'Unbekannt'.

const TEAM_FORBIDDEN='Keine Berechtigung für diese Mannschaft.';
const NOT_FOUND='Eintrag nicht gefunden.';
const UNKNOWN_NAME='Unbekannt';
const DEFAULT_ORIGIN='https://www.taktelio.app';

// Schlüssel je Mannschaft, Beitrag, Person und Tag. Die Person statt der
// Adresse sorgt für höchstens eine Erinnerung pro Tag, auch wenn sich die
// Adresse ändert.
export function cashReminderDedupKey(teamId,feeId,userId,day){
 return `cash_reminder:${teamId}:${feeId||'all'}:${userId}:${day}`;
}

const cleanReason=value=>String(value??'').replace(/[\r\n]+/g,' ').slice(0,160);

// Aufruf gebündelt, damit der Versandweg nur an einer Stelle hängt.
async function deliver(to,template,vars,dedupKey,workspaceId){
 const {sendMail}=await import('./mail.mjs');
 return sendMail(to,template,vars,{dedupKey,...(workspaceId?{workspaceId}:{})});
}

// Link in die App; der Pfad kommt aus der gemeinsamen App-Basis.
function appUrl(origin){
 let base;
 try{base=new URL(origin||DEFAULT_ORIGIN)}catch{base=new URL(DEFAULT_ORIGIN)}
 return new URL(APP_BASE,base).toString();
}

function feeLine(fee){
 const title=typeof fee?.title==='string'?fee.title.trim():'';
 const season=typeof fee?.season==='string'?fee.season.trim():'';
 const label=[title,season].filter(Boolean).join(' ');
 return `${label}: ${formatEuro(fee?.amount_cents||0)}`;
}

// Eine Person. Fehler werden hier abgefangen und als Ergebnis zurückgegeben,
// damit ein einzelner Fehlversand den Rest nicht abbricht.
async function remindOne({ctx,person,teamId,feeId,teamName,url,day,send}){
 const dedupKey=cashReminderDedupKey(teamId,feeId,person.userId,day);
 const name=String(person.rawName??'').trim();
 const lines=person.fees.map(feeLine).join('\n');
 const amountText=formatEuro(person.fees.reduce((sum,fee)=>sum+(Number.isFinite(fee.amount_cents)?fee.amount_cents:0),0));
 const vars={
  greeting:name?`Hallo ${name},`:'Hallo,',
  teamName,lines,amountText,url,
 };
 let mail;
 try{
  mail=await send(person.email,'cash_reminder',vars,dedupKey,ctx.workspaceId);
 }catch(error){
  console.error('cash_reminder_mail_failed',JSON.stringify({teamId,feeId:feeId||'all',userId:person.userId,code:'exception',reason:cleanReason(error?.message||error)}));
  return {status:'failed',reason:'failed'};
 }
 if(mail?.ok&&mail.sent)return {status:'sent'};
 // 'sent': heute bereits zugestellt. 'pending': ein paralleler Aufruf hält die
 // Beanspruchung gerade. Beides ist ein Überspringen, kein Fehler.
 if(mail?.ok&&mail.skipped&&['sent','pending'].includes(mail.code))return {status:'skipped'};
 const reason=typeof mail?.code==='string'?mail.code:'failed';
 console.error('cash_reminder_mail_failed',JSON.stringify({teamId,feeId:feeId||'all',userId:person.userId,code:reason}));
 return {status:'failed',reason};
}

// Rückgabe: {teamId, day, sent: Anzahl tatsächlich versendeter Erinnerungen,
//   skipped: [{userId,name}] heute bereits erinnert (oder gerade in Versand),
//   failed: [{userId,name,reason}] Einzelfehler, Versand nicht abgebrochen,
//   unreachable: [{userId,name,reason}] kein Versand möglich (no_email|opted_out)}.
// Optionen: {origin, now, deliver}; now und deliver sind für Tests da.
export async function remindOpenCharges(ctx,teamId,feeId=null,options={}){
 const day=berlinDay(options.now??new Date());
 if(!validCashDate(day))throw Error('Ungültiger Tag.');
 const allowed=await cashTeamIds(ctx);
 if(!allowed.has(teamId))throw Object.assign(Error(TEAM_FORBIDDEN),{status:403});

 const feeRows=await cloudQuery(ctx,'team_fees?team_id=eq.'+teamId+'&workspace_id=eq.'+ctx.workspaceId+'&select=id,title,season,amount_cents')||[];
 const selected=feeId?feeRows.filter(fee=>fee.id===feeId):feeRows;
 if(feeId&&!selected.length)throw Object.assign(Error(NOT_FOUND),{status:404});
 const result={teamId,day,sent:0,skipped:[],failed:[],unreachable:[]};
 if(!selected.length)return result;

 const feeById=new Map(selected.map(fee=>[fee.id,fee]));
 const feeOrder=new Map(selected.map((fee,index)=>[fee.id,index]));
 const [chargeRows,playerRows,roster]=await Promise.all([
  feeId
   ?cloudQuery(ctx,'team_fee_charges?fee_id=eq.'+feeId+'&status=eq.open&select=fee_id,user_id')
   :chargesByFee(ctx,selected.map(fee=>fee.id),{status:'open',select:'fee_id,user_id'}),
  cloudQuery(ctx,'team_members?team_id=eq.'+teamId+'&role=eq.player&select=user_id'),
  cloudQuery(ctx,'rpc/workspace_roster','POST',{wid:ctx.workspaceId}),
 ]);

 const playerIds=new Set((playerRows||[]).map(row=>row.user_id));
 const rosterByUser=new Map();
 for(const person of roster||[]){
  if(!person?.user_id)continue;
  if(!rosterByUser.has(person.user_id)||person.team_id===teamId)rosterByUser.set(person.user_id,person);
 }

 const feesByUser=new Map();
 for(const charge of chargeRows||[]){
  if(charge.status&&charge.status!=='open')continue;
  if(!playerIds.has(charge.user_id)||!feeById.has(charge.fee_id))continue;
  if(!feesByUser.has(charge.user_id))feesByUser.set(charge.user_id,[]);
  const list=feesByUser.get(charge.user_id),fee=feeById.get(charge.fee_id);
  if(!list.includes(fee))list.push(fee);
 }
 const people=[...feesByUser.entries()].map(([userId,userFees])=>{
  const info=rosterByUser.get(userId);
  const rawName=typeof info?.name==='string'?info.name.trim():'';
  const email=typeof info?.email==='string'?info.email.trim():'';
  return {
   userId,name:rawName||UNKNOWN_NAME,rawName,email,
   fees:userFees.slice().sort((a,b)=>feeOrder.get(a.id)-feeOrder.get(b.id)),
   notify:info?.email_notifications_enabled!==false,
  };
 }).sort((a,b)=>a.name.localeCompare(b.name,'de')||a.userId.localeCompare(b.userId));

 const candidates=[];
 for(const person of people){
  if(person.notify===false){result.unreachable.push({userId:person.userId,name:person.name,reason:'opted_out'});continue}
  if(!validRecipient(person.email)){result.unreachable.push({userId:person.userId,name:person.name,reason:'no_email'});continue}
  candidates.push(person);
 }
 if(!candidates.length)return result;

 const teamRows=await cloudQuery(ctx,'teams?id=eq.'+teamId+'&workspace_id=eq.'+ctx.workspaceId+'&select=name');
 const teamName=teamRows?.[0]?.name||'Mannschaft';
 const url=appUrl(options.origin);
 const send=options.deliver||deliver;

 const settled=await Promise.allSettled(candidates.map(person=>remindOne({ctx,person,teamId,feeId,teamName,url,day,send})));
 settled.forEach((entry,index)=>{
  const person=candidates[index];
  if(entry.status==='rejected'){
   console.error('cash_reminder_mail_failed',JSON.stringify({teamId,feeId:feeId||'all',userId:person.userId,code:'exception',reason:cleanReason(entry.reason?.message||entry.reason)}));
   result.failed.push({userId:person.userId,name:person.name,reason:'failed'});
   return;
  }
  if(entry.value.status==='sent')result.sent++;
  else if(entry.value.status==='skipped')result.skipped.push({userId:person.userId,name:person.name});
  else result.failed.push({userId:person.userId,name:person.name,reason:entry.value.reason});
 });
 return result;
}
