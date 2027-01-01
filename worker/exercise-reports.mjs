import {verifiedUser} from './auth.mjs';
import {cloudContext,cloudQuery} from './storage.mjs';
import {profileName} from './profile.mjs';
import {sendMail,validRecipient,formatEventWhen} from './mail.mjs';
import {REPORT_CATEGORIES,REPORT_MESSAGE_MIN,REPORT_MESSAGE_MAX,REPORT_CONTACT_MAX,validateReportInput} from '../shared/exercise-reports.mjs';
import {can,workspaceAccess} from '../shared/permissions.mjs';

const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});

export {REPORT_CATEGORIES,REPORT_MESSAGE_MIN,REPORT_MESSAGE_MAX,REPORT_CONTACT_MAX,validateReportInput};

// Benachrichtigt die per EXERCISE_REPORT_EMAIL konfigurierte Adresse.
// Läuft best effort: Fehler werden protokolliert (ohne Meldungstext oder
// Kontaktdaten) und als Ergebnis zurückgegeben, nie geworfen. Ohne
// Empfängeradresse oder ohne RESEND_API_KEY wird nicht versendet.
export async function notifyExerciseReport(env,report,{mailer=sendMail}={}){
 const recipient=typeof env?.EXERCISE_REPORT_EMAIL==='string'?env.EXERCISE_REPORT_EMAIL.trim():'';
 if(!validRecipient(recipient)){
  console.warn('exercise_report_mail_not_configured',JSON.stringify({reportId:report.id}));
  return {ok:false,sent:false,skipped:true,code:'not_configured'};
 }
 const send=typeof mailer==='function'?mailer:sendMail;
 try{
  const result=await send(recipient,'exercise_report',{
   exerciseTitle:report.exerciseTitle||report.exerciseId,
   exerciseId:report.exerciseId,
   category:report.category,
   message:report.message,
   contact:report.contact||'Keine Angabe',
   reportedBy:report.reportedBy||'Unbekannt',
   reportedAt:formatEventWhen(report.createdAt)||'Unbekannt',
  },{dedupKey:'exercise_report:'+report.id,workspaceId:report.workspaceId,env});
  if(!result?.ok)console.error('exercise_report_mail_failed',JSON.stringify({reportId:report.id,code:typeof result?.code==='string'?result.code:'unknown'}));
  return result;
 }catch(error){
  console.error('exercise_report_mail_failed',JSON.stringify({reportId:report.id,reason:String(error?.message||error).slice(0,160)}));
  return {ok:false,sent:false,code:'failed'};
 }
}

function logFailure(event,error,extra={}){
 console.error(event,JSON.stringify({...extra,reason:String(error?.message||error).slice(0,160)}));
}

// POST /api/exercise-report {exerciseId, category?, message, contact?, website?}
// website ist ein für Menschen unsichtbares Honeypot-Feld: ausgefüllte
// Anfragen werden verworfen, ohne zu speichern oder zu mailen.
export async function exerciseReportsApi(request,env,deps={}){
 try{
  if(request.method!=='POST')return json({error:'POST erforderlich.'},405);
  if(request.headers.get('origin')!==new URL(request.url).origin)return json({error:'Anfrage nicht erlaubt.'},403);
  if(!await verifiedUser(request))return json({error:'Bitte anmelden.'},401);
  let ctx;
  try{
   ctx=await cloudContext(request);
   if(!can(workspaceAccess(ctx.role),'library.use'))return json({error:'Dieser Bereich ist Trainern vorbehalten.'},403);
  }catch(error){return json({error:error.message},403)}
  const raw=await request.text();
  if(raw.length>8000)return json({error:'Anfrage zu groß.'},413);
  let body;
  try{body=JSON.parse(raw)}catch{return json({error:'Ungültige Anfrage.'},400)}
  if(!body||typeof body!=='object'||Array.isArray(body))return json({error:'Ungültige Anfrage.'},400);
  if(typeof body.website==='string'&&body.website.trim())return json({ok:true},201);
  const checked=validateReportInput(body);
  if(!checked.ok)return json({error:checked.error},400);
  const {exerciseId,category,message,contact}=checked.value;
  let result;
  try{
   result=await cloudQuery(ctx,'rpc/create_exercise_report','POST',{
    p_exercise_id:exerciseId,p_category:category,p_message:message,p_contact:contact,p_workspace:ctx.workspaceId,
   });
  }catch(error){
   logFailure('exercise_report_save_failed',error,{exerciseId});
   return json({error:'Die Meldung konnte nicht gespeichert werden. Bitte später erneut versuchen.'},503);
  }
  const code=typeof result?.code==='string'?result.code:'unavailable';
  if(code==='created'&&typeof result.id==='string'){
   const report={
    id:result.id,exerciseId,exerciseTitle:typeof result.exercise_title==='string'?result.exercise_title:'',
    category,message,contact,createdAt:typeof result.created_at==='string'?result.created_at:null,
    reportedBy:profileName(ctx.user)||'Unbekannt',workspaceId:ctx.workspaceId,
   };
   // Die Meldung ist gespeichert; ein Mailfehler ändert daran nichts.
   try{await notifyExerciseReport(env,report,{mailer:deps.mailer})}
   catch(error){logFailure('exercise_report_mail_failed',error,{reportId:report.id})}
   return json({ok:true,id:report.id},201);
  }
  if(code==='rate_limited')return json({error:'Zu viele Meldungen in kurzer Zeit. Bitte in einigen Minuten erneut versuchen.'},429);
  if(code==='invalid_exercise')return json({error:'Diese Übung wurde nicht gefunden.'},404);
  if(code==='invalid_message')return json({error:`Die Meldung muss zwischen ${REPORT_MESSAGE_MIN} und ${REPORT_MESSAGE_MAX} Zeichen lang sein.`},400);
  if(code==='invalid_category')return json({error:'Bitte eine gültige Kategorie wählen.'},400);
  if(code==='invalid_contact')return json({error:'Kontakt: 3 bis 200 Zeichen oder leer lassen.'},400);
  if(code==='unauthorized')return json({error:'Bitte anmelden.'},403);
  logFailure('exercise_report_unavailable',Error(code),{exerciseId});
  return json({error:'Die Meldung konnte nicht gespeichert werden. Bitte später erneut versuchen.'},503);
 }catch(error){
  logFailure('exercise_report_failed',error);
  return json({error:'Die Meldung konnte gerade nicht gesendet werden. Bitte später erneut versuchen.'},503);
 }
}
