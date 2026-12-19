import test from 'node:test';
import assert from 'node:assert/strict';
import {exerciseReportsApi,notifyExerciseReport,validateReportInput} from '../worker/exercise-reports.mjs';
import {sendMail,renderMail} from '../worker/mail.mjs';

const origin='https://example.com';
const workspaceId='11111111-1111-4111-8111-111111111111';
const reportId='22222222-2222-4222-8222-222222222222';
const created={code:'created',id:reportId,created_at:'2026-12-18T20:30:00.000Z',exercise_title:'Ballreise mit Richtungswechsel'};
const env={EXERCISE_REPORT_EMAIL:'meldungen@example.de',RESEND_API_KEY:'re_test',AI_LIMIT_SECRET:'gate-secret',MAIL_FROM:'Taktelio <noreply@taktelio.app>',APP_URL:'https://www.taktelio.app'};
const valid={exerciseId:'sc27-001',category:'Feldgröße',message:'Die Feldgröße passt nicht zur Altersgruppe.',contact:'pia@example.de'};

const req=(body,{method='POST',origin:originHeader=origin,cookie='__Host-trainer-access=token',workspace=workspaceId,raw}={})=>new Request(origin+'/api/exercise-report',{
 method,
 headers:{origin:originHeader,cookie,...(workspace?{'x-workspace-id':workspace}:{}),'Content-Type':'application/json'},
 ...(method==='POST'?{body:raw??JSON.stringify(body??{})}:{}),
});

// Simuliert Auth, Mitgliedschaft und die RPC create_exercise_report.
function backend({role='trainer',result=created,httpStatus=200}={}){
 const calls=[];const original=globalThis.fetch;
 globalThis.fetch=async(url,options={})=>{
  const target=String(url),body=options.body?JSON.parse(options.body):null;
  calls.push({target,method:options.method||'GET',body,headers:options.headers||{}});
  if(target.includes('/auth/v1/user'))return Response.json({
   id:'aaaa0000-0000-4000-8000-000000000001',email:'trainer@example.invalid',email_confirmed_at:'2026-01-01',
   user_metadata:{taktelio_profile:{firstName:'Pia',lastName:'Coach'}},
  });
  if(target.includes('/rest/v1/memberships'))return Response.json([{role}]);
  if(target.includes('/rest/v1/rpc/create_exercise_report')){
   if(httpStatus!==200)throw Error('upstream down');
   return Response.json(result);
  }
  throw Error('Unexpected request: '+target);
 };
 return {calls,rpcCalls:()=>calls.filter(call=>call.target.includes('/rpc/create_exercise_report')),restore(){globalThis.fetch=original}};
}

function fakeMailer(result={ok:true,sent:true}){
 const calls=[];
 const mailer=async(...args)=>{calls.push(args);return typeof result==='function'?result(...args):result};
 return {mailer,calls};
}

test('validateReportInput prüft Länge, Kategorie, Kontakt und Übungs-ID',()=>{
 assert.equal(validateReportInput({exerciseId:'sc27-001',message:'kurz'}).ok,false);
 assert.match(validateReportInput({exerciseId:'sc27-001',message:'kurz'}).error,/mindestens 10 Zeichen/);
 assert.equal(validateReportInput({exerciseId:'sc27-001',message:'x'.repeat(2001)}).ok,false);
 assert.equal(validateReportInput({exerciseId:'sc27-001',category:'Taktik',message:'Ein langer Meldungstext'}).ok,false);
 assert.equal(validateReportInput({exerciseId:'../fremd',message:'Ein langer Meldungstext'}).ok,false);
 assert.equal(validateReportInput({exerciseId:'sc27-001',message:'Ein langer Meldungstext',contact:'ab'}).ok,false);
 assert.equal(validateReportInput({exerciseId:'sc27-001',message:'Ein langer Meldungstext',contact:123}).ok,false);
 const minimal=validateReportInput({exerciseId:'sc27-001',message:'Ein langer Meldungstext'});
 assert.deepEqual(minimal,{ok:true,value:{exerciseId:'sc27-001',category:'Sonstiges',message:'Ein langer Meldungstext',contact:null}});
 const full=validateReportInput({exerciseId:'ex-'+'a'.repeat(24),category:'Material',message:'  Ein langer Meldungstext  ',contact:' Max '});
 assert.deepEqual(full.value,{exerciseId:'ex-'+'a'.repeat(24),category:'Material',message:'Ein langer Meldungstext',contact:'Max'});
});

test('a valid report is stored through the RPC and mailed to the configured address',async()=>{
 const stub=backend();const {mailer,calls:mailCalls}=fakeMailer();
 try{
  const response=await exerciseReportsApi(req(valid),env,{mailer});
  assert.equal(response.status,201);
  assert.deepEqual(await response.json(),{ok:true,id:reportId});
  assert.equal(stub.rpcCalls().length,1);
  assert.deepEqual(stub.rpcCalls()[0].body,{
   p_exercise_id:'sc27-001',p_category:'Feldgröße',p_message:'Die Feldgröße passt nicht zur Altersgruppe.',
   p_contact:'pia@example.de',p_workspace:workspaceId,
  });
  assert.equal(mailCalls.length,1);
  const [to,template,vars,options]=mailCalls[0];
  assert.equal(to,'meldungen@example.de');
  assert.equal(template,'exercise_report');
  assert.equal(vars.exerciseTitle,'Ballreise mit Richtungswechsel');
  assert.equal(vars.exerciseId,'sc27-001');
  assert.equal(vars.category,'Feldgröße');
  assert.equal(vars.message,'Die Feldgröße passt nicht zur Altersgruppe.');
  assert.equal(vars.contact,'pia@example.de');
  assert.equal(vars.reportedBy,'Pia Coach');
  assert.match(vars.reportedAt,/18\.12\.2026/);
  assert.equal(options.dedupKey,'exercise_report:'+reportId);
  assert.equal(options.workspaceId,workspaceId);
  assert.equal(options.env,env);
 }finally{stub.restore()}
});

test('optional fields stay empty and the honeypot is discarded without saving or mailing',async()=>{
 const stub=backend();const {mailer,calls:mailCalls}=fakeMailer();
 try{
  const minimal=await exerciseReportsApi(req({exerciseId:'sc27-001',message:'Ein langer Meldungstext'}),env,{mailer});
  assert.equal(minimal.status,201);
  assert.deepEqual(stub.rpcCalls()[0].body,{
   p_exercise_id:'sc27-001',p_category:'Sonstiges',p_message:'Ein langer Meldungstext',p_contact:null,p_workspace:workspaceId,
  });
  assert.equal(mailCalls[0][2].contact,'Keine Angabe');
  // Honeypot: ausgefülltes unsichtbares Feld sieht wie Erfolg aus, speichert aber nichts.
  const spam=await exerciseReportsApi(req({...valid,website:'https://spam.example'}),env,{mailer});
  assert.equal(spam.status,201);
  assert.deepEqual(await spam.json(),{ok:true});
  assert.equal(stub.rpcCalls().length,1);
  assert.equal(mailCalls.length,1);
 }finally{stub.restore()}
});

test('invalid input and access problems answer 4xx with a readable message and never reach the database',async()=>{
 const stub=backend();const {mailer,calls:mailCalls}=fakeMailer();
 const cases=[
  [{...valid,message:'kurz'},400,/mindestens 10 Zeichen/],
  [{...valid,message:'x'.repeat(2001)},400,/höchstens 2000 Zeichen/],
  [{...valid,category:'Taktik'},400,/gültige Kategorie/],
  [{...valid,contact:'ab'},400,/Kontakt/],
  [{...valid,exerciseId:'kein gueltiger wert'},400,/Übung wurde nicht gefunden/],
 ];
 try{
  for(const [body,status,pattern] of cases){
   const response=await exerciseReportsApi(req(body),env,{mailer});
   assert.equal(response.status,status,JSON.stringify(body).slice(0,80));
   assert.match((await response.json()).error,pattern);
  }
  const brokenJson=await exerciseReportsApi(req(null,{raw:'{kaputt'}),env,{mailer});
  assert.equal(brokenJson.status,400);
  const wrongOrigin=await exerciseReportsApi(req(valid,{origin:'https://evil.example'}),env,{mailer});
  assert.equal(wrongOrigin.status,403);
  const get=await exerciseReportsApi(req(null,{method:'GET'}),env,{mailer});
  assert.equal(get.status,405);
  const anonymous=await exerciseReportsApi(req(valid,{cookie:''}),env,{mailer});
  assert.equal(anonymous.status,401);
  const withoutClub=await exerciseReportsApi(req(valid,{workspace:null}),env,{mailer});
  assert.equal(withoutClub.status,403);
  assert.match((await withoutClub.json()).error,/Verein/);
  const tooBig=await exerciseReportsApi(req({...valid,message:'x'.repeat(9000)}),env,{mailer});
  assert.equal(tooBig.status,413);
  assert.equal(stub.rpcCalls().length,0);
  assert.equal(mailCalls.length,0);
 }finally{stub.restore()}
 const player=backend({role:'player'});
 try{
  const response=await exerciseReportsApi(req(valid),env,{mailer});
  assert.equal(response.status,403);
  assert.match((await response.json()).error,/Trainern/);
  assert.equal(player.rpcCalls().length,0);
 }finally{player.restore()}
});

test('database refusals become readable answers instead of 500',async()=>{
 const cases=[
  [{code:'rate_limited'},429,/Zu viele Meldungen/],
  [{code:'invalid_exercise'},404,/nicht gefunden/],
  [{code:'invalid_message'},400,/zwischen 10 und 2000/],
  [{code:'invalid_category'},400,/gültige Kategorie/],
  [{code:'invalid_contact'},400,/Kontakt/],
  [{code:'unauthorized'},403,/anmelden/],
  [{code:'unavailable'},503,/nicht gespeichert/],
 ];
 for(const [result,status,pattern] of cases){
  const stub=backend({result});const {mailer,calls:mailCalls}=fakeMailer();
  try{
   const response=await exerciseReportsApi(req(valid),env,{mailer});
   assert.equal(response.status,status,JSON.stringify(result));
   assert.match((await response.json()).error,pattern);
   assert.equal(mailCalls.length,0);
  }finally{stub.restore()}
 }
 const failing=backend({httpStatus:500});const {mailer,calls:mailCalls}=fakeMailer();
 try{
  const response=await exerciseReportsApi(req(valid),env,{mailer});
  assert.equal(response.status,503);
  assert.match((await response.json()).error,/nicht gespeichert/);
  assert.equal(mailCalls.length,0);
 }finally{failing.restore()}
});

test('a mail failure never prevents saving the report',async()=>{
 const stub=backend();
 try{
  const throwing=fakeMailer(()=>{throw Error('smtp down')});
  const first=await exerciseReportsApi(req(valid),env,{mailer:throwing.mailer});
  assert.equal(first.status,201);
  assert.deepEqual(await first.json(),{ok:true,id:reportId});
  const refused=fakeMailer({ok:false,sent:false,code:'send_failed'});
  const second=await exerciseReportsApi(req(valid),env,{mailer:refused.mailer});
  assert.equal(second.status,201);
  assert.equal(stub.rpcCalls().length,2);
  assert.equal(throwing.calls.length,1);
  assert.equal(refused.calls.length,1);
 }finally{stub.restore()}
 const unconfigured=backend();const {mailer,calls:mailCalls}=fakeMailer();
 try{
  const response=await exerciseReportsApi(req(valid),{...env,EXERCISE_REPORT_EMAIL:''},{mailer});
  assert.equal(response.status,201);
  assert.equal(unconfigured.rpcCalls().length,1);
  assert.equal(mailCalls.length,0);
 }finally{unconfigured.restore()}
});

test('the report template renders all fields escaped and with its own subject',async()=>{
 const vars={
  exerciseTitle:'Ballreise <U13> & Gäste',exerciseId:'sc27-001',category:'Feldgröße',
  message:'Zeile 1\nZeile 2 <script>alert(1)</script>',contact:'pia@example.de',reportedBy:'Pia Coach',
  reportedAt:'Fr., 18.12.2026, 21:30 Uhr',
 };
 const mail=await renderMail('exercise_report',vars);
 assert.equal(mail.subject,'Problem gemeldet: Ballreise <U13> & Gäste');
 assert.ok(mail.html.includes('Ballreise &lt;U13&gt; &amp; Gäste'));
 assert.ok(mail.html.includes('Zeile 1\nZeile 2 &lt;script&gt;alert(1)&lt;/script&gt;'));
 assert.ok(mail.html.includes('pia@example.de'));
 assert.ok(mail.html.includes('Fr., 18.12.2026, 21:30 Uhr'));
 assert.ok(!mail.html.includes('{{'));
 await assert.rejects(renderMail('exercise_report',{...vars,message:undefined}),/Variable fehlt/);
});

test('notifyExerciseReport sends through the real mailer path with dedup key and workspace',async()=>{
 const original=globalThis.fetch;
 const calls=[],log=new Map();
 globalThis.fetch=async(url,init={})=>{
  const target=String(url),body=init.body?JSON.parse(init.body):null;
  calls.push({target,body,headers:init.headers||{}});
  if(target.includes('/rest/v1/rpc/mail_claim')){
   const row={id:'00000000-0000-4000-8000-000000000001',status:'pending'};
   log.set(body.p_dedup_key,row);
   return Response.json({code:'claimed',id:row.id,attempt:1});
  }
  if(target.includes('/rest/v1/rpc/mail_finish'))return Response.json({code:'ok'});
  if(target==='https://api.resend.com/emails')return Response.json({id:'re-report-1'});
  throw Error('Unexpected request: '+target);
 };
 try{
  const result=await notifyExerciseReport(env,{
   id:reportId,exerciseId:'sc27-001',exerciseTitle:'Ballreise mit Richtungswechsel',category:'Feldgröße',
   message:'Die Feldgröße passt nicht zur Altersgruppe.',contact:null,createdAt:'2026-12-18T20:30:00.000Z',
   reportedBy:'Pia Coach',workspaceId,
  });
  assert.deepEqual(result,{ok:true,sent:true,skipped:false,id:'re-report-1'});
  const claim=calls.find(call=>call.target.includes('/rpc/mail_claim'));
  assert.equal(claim.body.p_template,'exercise_report');
  assert.equal(claim.body.p_recipient,'meldungen@example.de');
  assert.equal(claim.body.p_event,null);
  assert.equal(claim.body.p_workspace,workspaceId);
  assert.match(claim.body.p_dedup_key,/^[a-f0-9]{64}$/);
  const resend=calls.find(call=>call.target==='https://api.resend.com/emails');
  assert.deepEqual(resend.body.to,['meldungen@example.de']);
  assert.equal(resend.body.subject,'Problem gemeldet: Ballreise mit Richtungswechsel');
  assert.ok(resend.body.html.includes('Die Feldgröße passt nicht zur Altersgruppe.'));
  assert.ok(resend.body.html.includes('Keine Angabe'));
 }finally{globalThis.fetch=original}
});

test('notifyExerciseReport reports a missing address without attempting a send',async()=>{
 const {mailer,calls}=fakeMailer();
 const result=await notifyExerciseReport({EXERCISE_REPORT_EMAIL:''},{id:reportId,exerciseId:'sc27-001',workspaceId},{mailer});
 assert.deepEqual(result,{ok:false,sent:false,skipped:true,code:'not_configured'});
 assert.equal(calls.length,0);
 const invalid=await notifyExerciseReport({EXERCISE_REPORT_EMAIL:'keine-adresse'},{id:reportId,exerciseId:'sc27-001',workspaceId},{mailer});
 assert.equal(invalid.code,'not_configured');
 assert.equal(calls.length,0);
 const failing=await notifyExerciseReport({EXERCISE_REPORT_EMAIL:'meldungen@example.de'},{id:reportId,exerciseId:'sc27-001',workspaceId},{mailer:async()=>{throw Error('down')}});
 assert.deepEqual(failing,{ok:false,sent:false,code:'failed'});
 assert.equal(typeof sendMail,'function');
});
