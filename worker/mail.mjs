import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {supabaseConfig} from './config.mjs';
import {isUuid} from '../shared/events.mjs';
import {APP_BASE} from '../shared/app-paths.mjs';

// Wiederverwendbarer Mailversand über die Resend-HTTP-API.
//
// Aufruf: sendMail(to, template, vars[, options])
//   to       Empfängeradresse (bereits gefiltert; Opt-out prüft der Aufrufer)
//   template Name der Vorlage in emails/<template>.html
//   vars     Termindaten und Texte, siehe prepareVars
//   options  String = eigener Dedup-Key, oder Objekt:
//            {dedupKey?, version?, workspaceId?, env?}
//
// Der Versand bricht nie mit einer Ausnahme ab: Fehler werden protokolliert
// (ohne Empfängeradresse) und als {ok:false, code} zurückgegeben, damit ein
// Termin-Write nicht am Mailfehler scheitert.
//
// Doppelversand-Schutz: Vor dem Versand wird der Dedup-Key in mail_log
// beansprucht (public.mail_claim). Ist derselbe Trigger für Empfänger und
// Versionsstand schon zugestellt, wird keine zweite Mail gesendet. Ein
// fehlgeschlagener Versand wird beim nächsten Aufruf mit demselben Schlüssel
// wiederholt, höchstens fünf Versuche. Die Beanspruchung läuft über das
// Servergeheimnis AI_LIMIT_SECRET (Hash in private.ai_gate_config), weil der
// Worker keine Nutzersitzung für Hintergrundversand voraussetzen soll.
//
// Env: RESEND_API_KEY (Pflicht zum Versand), MAIL_FROM, MAIL_REPLY_TO,
// APP_URL (Antwortlink), AI_LIMIT_SECRET (Mail-Log).

const RESEND_ENDPOINT='https://api.resend.com/emails';
const DEFAULT_FROM='Taktelio <noreply@taktelio.app>';
const DEFAULT_APP_URL='https://www.taktelio.app';
const MAX_DELIVERY_ATTEMPTS=5;
const TEMPLATE_NAME=/^[a-z][a-z0-9_]{1,40}$/;
const RECIPIENT=/^[^\s@,<>]+@[^\s@,<>]+\.[^\s@,<>]+$/;
const STATIC_TEMPLATES={
 event_created:new URL('../emails/event_created.html',import.meta.url),
 event_updated:new URL('../emails/event_updated.html',import.meta.url),
 event_cancelled:new URL('../emails/event_cancelled.html',import.meta.url),
};
const SUBJECTS={
 event_created:vars=>`Neuer Termin: ${vars.title}`,
 event_updated:vars=>`Termin geändert: ${vars.title}`,
 event_cancelled:vars=>`Termin abgesagt: ${vars.title}`,
 event_reminder:vars=>`Erinnerung: ${vars.title}`,
 exercise_report:vars=>`Problem gemeldet: ${vars.exerciseTitle||vars.exerciseId}`,
 cash_reminder:vars=>`Zahlungserinnerung: ${vars.teamName}`,
};
const templateCache=new Map();

const escapeHtml=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const sha256=value=>createHash('sha256').update(value,'utf8').digest('hex');
const cleanText=(value,max)=>{
 if(typeof value!=='string')return '';
 return value.replace(/[\r\n]+/g,' ').trim().slice(0,max);
};

function httpUrl(value){
 if(typeof value!=='string'||!value.trim())return null;
 try{
  const url=new URL(value.trim());
  return url.protocol==='https:'||url.protocol==='http:'?url:null;
 }catch{return null}
}

export function validRecipient(value){
 return typeof value==='string'&&value.length<=254&&RECIPIENT.test(value.trim());
}

export function formatEventWhen(startsAt,endsAt=null,timeZone='Europe/Berlin'){
 const start=new Date(startsAt);
 if(!Number.isFinite(start.getTime()))return null;
 const dateFmt=new Intl.DateTimeFormat('de-DE',{weekday:'short',day:'2-digit',month:'2-digit',year:'numeric',timeZone});
 const timeFmt=new Intl.DateTimeFormat('de-DE',{hour:'2-digit',minute:'2-digit',timeZone});
 const startDate=dateFmt.format(start),startTime=timeFmt.format(start);
 if(!endsAt)return `${startDate}, ${startTime} Uhr`;
 const end=new Date(endsAt);
 if(!Number.isFinite(end.getTime())||end.getTime()<=start.getTime())return `${startDate}, ${startTime} Uhr`;
 const endDate=dateFmt.format(end),endTime=timeFmt.format(end);
 return endDate===startDate?`${startDate}, ${startTime}–${endTime} Uhr`:`${startDate}, ${startTime} Uhr bis ${endDate}, ${endTime} Uhr`;
}

// Eindeutiger Schlüssel pro (Termin-ID, Vorfall-Typ, Empfänger, Versionsstand).
export function mailDedupKey({eventId,template,recipient,version=''}){
 if(!isUuid(eventId))throw Error('Termin-ID fehlt oder ist ungültig.');
 if(typeof template!=='string'||!TEMPLATE_NAME.test(template))throw Error('Ungültige Vorlage.');
 if(!validRecipient(recipient))throw Error('Ungültige Empfängeradresse.');
 return sha256(`taktelio-mail-v1|${eventId.toLowerCase()}|${template}|${recipient.trim().toLowerCase()}|${String(version).slice(0,200)}`);
}

function contentVersion(vars){
 return [vars.title,vars.startsAt,vars.endsAt,vars.location,vars.meetAt].map(value=>String(value??'')).join('|');
}

function prepareVars(template,rawVars,env){
 const vars=rawVars&&typeof rawVars==='object'?{...rawVars}:{};
 if(!template.startsWith('event_'))return vars;
 const eventId=vars.eventId;
 if(!isUuid(eventId))throw Error('Termin-ID fehlt oder ist ungültig.');
 const title=cleanText(vars.title,120);
 if(!title)throw Error('Termin-Titel fehlt.');
 const when=cleanText(vars.when,160)||formatEventWhen(vars.startsAt,vars.endsAt);
 if(!when)throw Error('Terminzeit fehlt oder ist ungültig.');
 const location=cleanText(vars.location,200)||'Ort wird noch bekannt gegeben';
 const rawTeam=cleanText(vars.teamName,80);
 const teamPhrase=rawTeam&&!/^(mannschaft|team)$/i.test(rawTeam)?`die Mannschaft ${rawTeam}`:'deine Mannschaft';
 const recipientName=cleanText(vars.recipientName,80);
 const greeting=recipientName?`Hallo ${recipientName},`:'Hallo,';
 const appUrl=httpUrl(env.APP_URL)||httpUrl(env.SITE_URL)||httpUrl(DEFAULT_APP_URL);
 let responseUrl=httpUrl(vars.responseUrl)?.toString()||null;
 if(!responseUrl){
  const base=httpUrl(vars.url)||appUrl;
  const target=new URL(APP_BASE,base);
  target.searchParams.set('event',eventId);
  responseUrl=target.toString();
 }
 return {...vars,eventId,title,teamPhrase,greeting,when,location,responseUrl};
}

async function templateSource(template){
 if(templateCache.has(template))return templateCache.get(template);
 const location=STATIC_TEMPLATES[template]||new URL(`../emails/${template}.html`,import.meta.url);
 const source=await readFile(location,'utf8');
 templateCache.set(template,source);
 return source;
}

export async function renderMail(template,vars){
 if(typeof template!=='string'||!TEMPLATE_NAME.test(template))throw Error('Ungültige Vorlage.');
 const source=await templateSource(template);
 const missing=[];
 const html=source.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g,(_,key)=>{
  if(!vars||!(key in vars)||vars[key]===undefined||vars[key]===null){missing.push(key);return '';}
  return escapeHtml(vars[key]);
 });
 if(missing.length)throw Error(`Vorlage ${template}: Variable fehlt (${[...new Set(missing)].join(', ')}).`);
 const fallback=SUBJECTS[template];
 const subject=cleanText(vars?.subject,200)||(typeof fallback==='function'?cleanText(fallback(vars||{}),200):'');
 if(!subject)throw Error(`Vorlage ${template}: Betreff fehlt.`);
 return {template,subject,html};
}

async function gateRpc(env,name,payload){
 const {url,key}=supabaseConfig(env);
 const response=await fetch(url+'/rest/v1/rpc/'+name,{
  method:'POST',
  headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'},
  body:JSON.stringify(payload),
  signal:AbortSignal.timeout(15000),
 });
 if(!response.ok)throw Object.assign(Error('Mail-Log nicht erreichbar.'),{status:response.status});
 return response.json();
}

async function finishClaim(env,id,ok,error=null){
 try{
  return await gateRpc(env,'mail_finish',{p_id:id,p_ok:ok,p_error:error,p_gate_secret:env.AI_LIMIT_SECRET||''});
 }catch(err){
  console.error('mail_finish_failed',JSON.stringify({status:err?.status||null}));
  return null;
 }
}

export async function sendMail(to,template,vars={},options){
 const opts=typeof options==='string'?{dedupKey:options}:options&&typeof options==='object'?options:{};
 const env=opts.env||process.env;
 const recipient=typeof to==='string'?to.trim():'';
 try{
  if(!validRecipient(recipient)){
   console.error('mail_invalid_recipient',JSON.stringify({template}));
   return {ok:false,sent:false,skipped:false,code:'invalid_recipient'};
  }
  if(typeof template!=='string'||!TEMPLATE_NAME.test(template))return {ok:false,sent:false,skipped:false,code:'invalid_template'};
  const prepared=prepareVars(template,vars,env);
  const mail=await renderMail(template,prepared);
  const explicit=typeof opts.dedupKey==='string'&&opts.dedupKey.trim()?opts.dedupKey.trim():null;
  const version=opts.version??vars?.version??vars?.updatedAt??(template==='event_updated'?contentVersion(vars):'');
  const dedupKey=explicit?sha256(`taktelio-mail-key-v1|${explicit}`):mailDedupKey({eventId:prepared.eventId,template,recipient,version});
  if(!env.RESEND_API_KEY){
   console.error('mail_not_configured',JSON.stringify({template}));
   return {ok:false,sent:false,skipped:false,code:'not_configured'};
  }
  const eventId=template.startsWith('event_')?prepared.eventId:null;
  const claim=await gateRpc(env,'mail_claim',{
   p_dedup_key:dedupKey,p_template:template,p_recipient:recipient,p_event:eventId,
   p_workspace:opts.workspaceId||null,p_gate_secret:env.AI_LIMIT_SECRET||'',
  });
  if(claim?.code==='sent'||claim?.code==='pending'){
   return {ok:true,sent:false,skipped:true,code:claim.code};
  }
  if(claim?.code==='exhausted'){
   console.error('mail_retry_exhausted',JSON.stringify({template}));
   return {ok:false,sent:false,skipped:true,code:'exhausted'};
  }
  if(claim?.code!=='claimed'||typeof claim.id!=='string'){
   console.error('mail_claim_rejected',JSON.stringify({template,code:typeof claim?.code==='string'?claim.code:'unknown'}));
   return {ok:false,sent:false,skipped:false,code:'claim_failed'};
  }
  try{
   const payload={from:cleanText(env.MAIL_FROM,200)||DEFAULT_FROM,to:[recipient],subject:mail.subject,html:mail.html};
   if(env.MAIL_REPLY_TO?.trim())payload.reply_to=cleanText(env.MAIL_REPLY_TO,254);
   const response=await fetch(RESEND_ENDPOINT,{
    method:'POST',
    headers:{Authorization:'Bearer '+env.RESEND_API_KEY,'Content-Type':'application/json','Idempotency-Key':dedupKey},
    body:JSON.stringify(payload),
    signal:AbortSignal.timeout(15000),
   });
   if(!response.ok){
    let detail='';
    try{const body=await response.json();detail=typeof body?.message==='string'?body.message.slice(0,160):'';}catch{}
    throw Object.assign(Error('Resend abgelehnt.'),{status:response.status,detail});
   }
   const data=await response.json().catch(()=>({}));
   await finishClaim(env,claim.id,true,null);
   return {ok:true,sent:true,skipped:false,id:typeof data?.id==='string'?data.id:null};
  }catch(error){
   const status=Number.isInteger(error?.status)?error.status:null;
   const detail=typeof error?.detail==='string'?error.detail:'';
   console.error('mail_send_failed',JSON.stringify({template,status,reason:cleanText(detail||error?.message||'',160)}));
   await finishClaim(env,claim.id,false,`${status?`Versandstatus ${status}`:'Versand fehlgeschlagen'}${detail?`: ${detail}`:''}`);
   return {ok:false,sent:false,skipped:false,code:'send_failed'};
  }
 }catch(error){
  console.error('mail_failed',JSON.stringify({template,reason:cleanText(error?.message||String(error),160)}));
  return {ok:false,sent:false,skipped:false,code:'failed'};
 }
}

export {MAX_DELIVERY_ATTEMPTS,DEFAULT_FROM,DEFAULT_APP_URL};
