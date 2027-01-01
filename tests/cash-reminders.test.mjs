import {test} from 'node:test';
import assert from 'node:assert/strict';
import {cashApi} from '../worker/cash.mjs';
import {renderMail} from '../worker/mail.mjs';
import {berlinDay} from '../worker/event-reminders.mjs';
import {remindOpenCharges} from '../worker/cash-reminders.mjs';
import {formatEuro} from '../shared/cash.mjs';

const ws='11111111-1111-4111-8111-111111111111';
const teamId='22222222-2222-4222-8222-222222222222';
const otherTeam='33333333-3333-4333-8333-333333333333';
const feeId='66666666-6666-4666-8666-666666666666';
const feeId2='66666666-6666-4666-8666-777777777777';
const foreignFeeId='66666666-6666-4666-8666-888888888888';
const uMax='p-max',uLena='p-lena',uTom='p-tom',uEmma='p-emma',uCoach='p-coach',uGina='p-gina',uEmil='p-emil';
const ORIGIN='https://example.com';
const TEAM_FORBIDDEN='Keine Berechtigung für diese Mannschaft.';
const NOT_FOUND='Eintrag nicht gefunden.';
const INVALID='Ungültige Anfrage.';

const ctx={workspaceId:ws,role:'admin',user:{id:'user-a'},headers:{}};

// Mailumgebung des Workers, damit sendMail wirklich bis Resend läuft.
process.env.RESEND_API_KEY='re_test';
process.env.AI_LIMIT_SECRET='gate-secret';
process.env.APP_URL='https://www.taktelio.app';
process.env.MAIL_FROM='Taktelio <noreply@taktelio.app>';

const req=(path,body,{method='POST',origin=ORIGIN,cookie='__Host-trainer-access=token'}={})=>new Request(ORIGIN+path,{
 method,
 headers:{origin,cookie,'x-workspace-id':ws,'Content-Type':'application/json'},
 ...(method!=='GET'?{body:JSON.stringify(body??{})}:{}),
});

const feeRow=(over={})=>({
 id:feeId,workspace_id:ws,team_id:teamId,title:'Jahresbeitrag',season:'2026/27',amount_cents:5000,...over,
});
const fees=[
 feeRow(),
 feeRow({id:feeId2,title:'Trainingslager',amount_cents:2500}),
];
const charges=[
 {fee_id:feeId,user_id:uMax,status:'open'},
 {fee_id:feeId2,user_id:uMax,status:'open'},
 {fee_id:feeId,user_id:uLena,status:'open'},
 {fee_id:feeId,user_id:uTom,status:'paid'},
 {fee_id:feeId,user_id:uEmma,status:'waived'},
 {fee_id:feeId,user_id:uCoach,status:'open'},
 {fee_id:feeId,user_id:uGina,status:'open'},
];
const roster=[
 {team_id:teamId,user_id:uMax,name:'Max',email:'max@example.com',team_role:'player',deleted:false,email_notifications_enabled:true},
 {team_id:teamId,user_id:uLena,name:'Lena',email:'lena@example.com',team_role:'player',deleted:false,email_notifications_enabled:true},
 {team_id:teamId,user_id:uTom,name:'Tom',email:'tom@example.com',team_role:'player',deleted:false,email_notifications_enabled:true},
 {team_id:teamId,user_id:uEmma,name:'Emma',email:'emma@example.com',team_role:'player',deleted:false,email_notifications_enabled:true},
 {team_id:teamId,user_id:uCoach,name:'Coach',email:'coach@example.com',team_role:'coach',deleted:false,email_notifications_enabled:true},
 {team_id:otherTeam,user_id:uGina,name:'Gina',email:'gina@example.com',team_role:'player',deleted:false,email_notifications_enabled:true},
];
const playerIds=[uMax,uLena,uTom,uEmma];
const teams=[
 {id:teamId,name:'SC Muster'},
 {id:otherTeam,name:'Andere Mannschaft'},
];

// Simuliert Auth, PostgREST, mail_log und Resend. Kein Netzwerk, keine echte Datenbank.
function stub({
 role='admin',coachedTeams=[],treasurerTeams=[],teams:teamRows=teams,
 roster:rosterRows=roster,players=playerIds,fees:feeRows=fees,charges:chargeRows=charges,
 errors=[],failFor=[],claimCode=null,
}={}){
 const original=globalThis.fetch;
 const state={claims:new Map(),sent:[],resendCalls:[],calls:[],failFor:[...failFor]};
 let resendAttempts=0;
 globalThis.fetch=async(url,init={})=>{
  const target=String(url),method=init.method||'GET';
  let body=null;try{body=init.body?JSON.parse(init.body):null}catch{}
  state.calls.push({target,method,body});
  if(target.includes('/rest/v1/'))for(const failure of errors){
   if(target.includes(failure.match))return Response.json({code:failure.code,message:'abgelehnt'},{status:failure.status??(failure.code==='PGRST205'?404:500)});
  }
  if(target.includes('/auth/v1/user'))return Response.json({id:'user-a',email:'a@example.com',email_confirmed_at:'2026-01-01'});
  if(target.includes('/rest/v1/memberships'))return Response.json([{role}]);
  if(target.includes('/rest/v1/rpc/workspace_roster'))return Response.json(rosterRows);
  if(target.includes('/rest/v1/rpc/mail_claim')){
   if(claimCode)return Response.json({code:claimCode});
   const key=body.p_dedup_key,existing=state.claims.get(key);
   if(!existing){
    const row={id:'00000000-0000-4000-8000-'+String(state.claims.size+1).padStart(12,'0'),status:'pending',attempts:1,recipient:body.p_recipient,template:body.p_template,workspace:body.p_workspace,event:body.p_event};
    state.claims.set(key,row);
    return Response.json({code:'claimed',id:row.id,attempt:1});
   }
   if(existing.status==='sent')return Response.json({code:'sent'});
   if(existing.status==='pending')return Response.json({code:'pending'});
   existing.attempts++;existing.status='pending';
   return Response.json({code:'claimed',id:existing.id,attempt:existing.attempts});
  }
  if(target.includes('/rest/v1/rpc/mail_finish')){
   for(const row of state.claims.values())if(row.id===body.p_id)row.status=body.p_ok?'sent':'failed';
   return Response.json({code:'ok'});
  }
  if(target.includes('/rest/v1/team_fee_charges')){
   let rows=chargeRows.slice();
   if(target.includes('status=eq.open'))rows=rows.filter(charge=>charge.status==='open');
   const many=/fee_id=in\.\(([^)]*)\)/.exec(target);
   if(many){
    const ids=new Set(many[1].split(',').map(decodeURIComponent));
    rows=rows.filter(charge=>ids.has(charge.fee_id));
   }
   const one=/fee_id=eq\.([^&]+)/.exec(target);
   if(one)rows=rows.filter(charge=>charge.fee_id===decodeURIComponent(one[1]));
   return Response.json(rows);
  }
  if(target.includes('/rest/v1/team_fees')){
   let rows=feeRows.slice();
   const idMatch=/[?&]id=eq\.([^&]+)/.exec(target);
   if(idMatch)rows=rows.filter(fee=>fee.id===decodeURIComponent(idMatch[1]));
   const teamMatch=/[?&]team_id=eq\.([^&]+)/.exec(target);
   if(teamMatch)rows=rows.filter(fee=>fee.team_id===decodeURIComponent(teamMatch[1]));
   const wsMatch=/[?&]workspace_id=eq\.([^&]+)/.exec(target);
   if(wsMatch)rows=rows.filter(fee=>fee.workspace_id===decodeURIComponent(wsMatch[1]));
   if(target.includes('select=id,team_id,workspace_id'))rows=rows.map(fee=>({id:fee.id,team_id:fee.team_id,workspace_id:fee.workspace_id}));
   else rows=rows.map(fee=>({id:fee.id,title:fee.title,season:fee.season,amount_cents:fee.amount_cents}));
   return Response.json(rows);
  }
  if(target.includes('/rest/v1/team_members')){
   if(target.includes('user_id=eq.'))return Response.json(coachedTeams.map(id=>({team_id:id,role:'coach'})));
   if(target.includes('role=eq.player'))return Response.json(players.map(id=>({user_id:id})));
   return Response.json([]);
  }
  if(target.includes('/rest/v1/team_permissions'))return Response.json(treasurerTeams.map(id=>({team_id:id,permission:'cash.write'})));
  if(target.includes('/rest/v1/teams')){
   let rows=teamRows.slice();
   const idMatch=/[?&]id=eq\.([^&]+)/.exec(target);
   if(idMatch)rows=rows.filter(team=>team.id===decodeURIComponent(idMatch[1]));
   return Response.json(rows);
  }
  if(target==='https://api.resend.com/emails'){
   resendAttempts++;
   state.resendCalls.push({to:body.to,subject:body.subject,html:body.html,headers:init.headers,attempt:resendAttempts});
   if(state.failFor.includes(body.to[0]))return Response.json({message:'provider down'},{status:500});
   state.sent.push(body.to[0]);
   return Response.json({id:'re-msg-'+state.sent.length});
  }
  throw Error('Unexpected request: '+method+' '+target);
 };
 return {state,restore(){globalThis.fetch=original}};
}
async function withStub(options,run){
 const stubState=stub(options);
 try{return await run(stubState)}finally{stubState.restore()}
}
// Sammelt console.error-Zeilen des Workers für Assertions über Logs.
async function captureErrors(run){
 const lines=[],original=console.error;
 console.error=(...args)=>{lines.push(args.map(String).join(' '))};
 try{return {lines,value:await run()}}finally{console.error=original}
}

test('only players of the team with at least one open charge are reminded',async()=>withStub({},async()=>{
 const calls=[];
 const deliver=async(to,template,vars,dedupKey,workspaceId)=>{
  calls.push({to,template,vars,dedupKey,workspaceId});
  return {ok:true,sent:true,skipped:false};
 };
 const result=await remindOpenCharges(ctx,teamId,null,{
  now:'2026-12-18T10:00:00.000Z',origin:'https://www.taktelio.app',deliver,
 });
 assert.deepEqual(result,{teamId,day:'2026-12-18',sent:2,skipped:[],failed:[],unreachable:[]});
 assert.deepEqual(calls.map(call=>call.to),['lena@example.com','max@example.com']);
 const lena=calls[0],max=calls[1];
 assert.equal(max.template,'cash_reminder');
 assert.equal(max.workspaceId,ws);
 assert.equal(max.dedupKey,'cash_reminder:'+teamId+':all:'+uMax+':2026-12-18');
 assert.deepEqual(max.vars,{
  greeting:'Hallo Max,',
  teamName:'SC Muster',
  lines:'Jahresbeitrag 2026/27: '+formatEuro(5000)+'\nTrainingslager 2026/27: '+formatEuro(2500),
  amountText:formatEuro(7500),
  url:'https://www.taktelio.app/app',
 });
 assert.equal(lena.dedupKey,'cash_reminder:'+teamId+':all:'+uLena+':2026-12-18');
 assert.equal(lena.vars.greeting,'Hallo Lena,');
 assert.equal(lena.vars.lines,'Jahresbeitrag 2026/27: '+formatEuro(5000));
 assert.equal(lena.vars.amountText,formatEuro(5000));
}));

test('feeId restricts the reminder to that fee and is part of the dedup key',async()=>withStub({},async()=>{
 const calls=[];
 const deliver=async(to,template,vars,dedupKey,workspaceId)=>{
  calls.push({to,template,vars,dedupKey,workspaceId});
  return {ok:true,sent:true,skipped:false};
 };
 const first=await remindOpenCharges(ctx,teamId,feeId,{
  now:'2026-12-18T10:00:00.000Z',origin:'https://www.taktelio.app',deliver,
 });
 assert.deepEqual(first,{teamId,day:'2026-12-18',sent:2,skipped:[],failed:[],unreachable:[]});
 const max=calls.find(call=>call.to==='max@example.com');
 assert.equal(max.dedupKey,'cash_reminder:'+teamId+':'+feeId+':'+uMax+':2026-12-18');
 assert.equal(max.vars.lines,'Jahresbeitrag 2026/27: '+formatEuro(5000));
 assert.equal(max.vars.amountText,formatEuro(5000));

 calls.length=0;
 const second=await remindOpenCharges(ctx,teamId,feeId2,{
  now:'2026-12-18T10:00:00.000Z',origin:'https://www.taktelio.app',deliver,
 });
 assert.equal(second.sent,1);
 assert.deepEqual(calls.map(call=>call.to),['max@example.com']);
 assert.equal(calls[0].dedupKey,'cash_reminder:'+teamId+':'+feeId2+':'+uMax+':2026-12-18');
 assert.equal(calls[0].vars.lines,'Trainingslager 2026/27: '+formatEuro(2500));
 assert.equal(calls[0].vars.amountText,formatEuro(2500));
}));

test('a player without name gets the plain greeting and the result name fallback',async()=>withStub({
 roster:roster.map(person=>person.user_id===uLena?{...person,name:''}:person),
},async()=>{
 const calls=[];
 const deliver=async(to,template,vars,dedupKey,workspaceId)=>{
  calls.push({to,template,vars,dedupKey,workspaceId});
  return {ok:true,sent:true,skipped:false};
 };
 await remindOpenCharges(ctx,teamId,feeId,{now:'2026-12-18T10:00:00.000Z',deliver});
 const lena=calls.find(call=>call.to==='lena@example.com');
 assert.equal(lena.vars.greeting,'Hallo,');
}));

test('opt-out, missing address and deleted players are unreachable and receive no mail',async()=>withStub({
 roster:roster.map(person=>person.user_id===uLena?{...person,email_notifications_enabled:false}
  :person.user_id===uMax?{...person,email:null}:person),
 players:[...playerIds,uEmil],
 charges:[...charges,
  {fee_id:feeId,user_id:uTom,status:'open'},
  {fee_id:feeId,user_id:uEmil,status:'open'},
 ],
},async()=>{
 const calls=[];
 const deliver=async(to,template,vars,dedupKey,workspaceId)=>{
  calls.push({to,template,vars,dedupKey,workspaceId});
  return {ok:true,sent:true,skipped:false};
 };
 const result=await remindOpenCharges(ctx,teamId,feeId,{now:'2026-12-18T10:00:00.000Z',deliver});
 assert.equal(result.sent,1);
 assert.deepEqual(result.unreachable,[
  {userId:uLena,name:'Lena',reason:'opted_out'},
  {userId:uMax,name:'Max',reason:'no_email'},
  {userId:uEmil,name:'Unbekannt',reason:'no_email'},
 ]);
 assert.deepEqual(calls.map(call=>call.to),['tom@example.com']);
}));

test('a second call on the same Berlin day skips and the next day sends again',async()=>withStub({},async()=>{
 const seen=new Set();
 const deliver=async(to,template,vars,dedupKey)=>{
  if(seen.has(dedupKey))return {ok:true,sent:false,skipped:true,code:'sent'};
  seen.add(dedupKey);
  return {ok:true,sent:true,skipped:false};
 };
 const first=await remindOpenCharges(ctx,teamId,feeId,{now:'2026-12-18T10:00:00.000Z',deliver});
 assert.equal(first.sent,2);
 const sameDay=await remindOpenCharges(ctx,teamId,feeId,{now:'2026-12-18T22:59:00.000Z',deliver});
 assert.deepEqual(sameDay,{teamId,day:'2026-12-18',sent:0,
  skipped:[{userId:uLena,name:'Lena'},{userId:uMax,name:'Max'}],failed:[],unreachable:[]});
 const nextDay=await remindOpenCharges(ctx,teamId,feeId,{now:'2026-12-18T23:00:00.000Z',deliver});
 assert.equal(nextDay.day,'2026-12-19');
 assert.equal(nextDay.sent,2);
 assert.deepEqual(nextDay.skipped,[]);
 assert.equal(seen.size,4);
}));

test('a failure for one recipient is isolated and the rest are still sent',async()=>withStub({},async()=>{
 const deliver=async to=>to==='max@example.com'
  ?{ok:false,sent:false,skipped:false,code:'send_failed'}
  :{ok:true,sent:true,skipped:false};
 const {lines,value}=await captureErrors(()=>remindOpenCharges(ctx,teamId,null,{now:'2026-12-18T10:00:00.000Z',deliver}));
 assert.equal(value.sent,1);
 assert.deepEqual(value.skipped,[]);
 assert.deepEqual(value.failed,[{userId:uMax,name:'Max',reason:'send_failed'}]);
 assert.ok(lines.some(line=>line.startsWith('cash_reminder_mail_failed')));
 assert.ok(!lines.join('\n').includes('max@example.com'));
}));

test('an exception while delivering one recipient becomes failed without aborting',async()=>withStub({},async()=>{
 const deliver=async to=>{
  if(to==='max@example.com')throw Error('kaputt');
  return {ok:true,sent:true,skipped:false};
 };
 const {value}=await captureErrors(()=>remindOpenCharges(ctx,teamId,null,{now:'2026-12-18T10:00:00.000Z',deliver}));
 assert.equal(value.sent,1);
 assert.deepEqual(value.failed,[{userId:uMax,name:'Max',reason:'failed'}]);
}));

test('cash reminder template renders details, subject and Kasse link',async()=>{
 const mail=await renderMail('cash_reminder',{
  greeting:'Hallo Max,',teamName:'SC Muster',
  lines:'Jahresbeitrag 2026/27: 50,00 €\nTrainingslager 2026/27: 25,00 €',
  amountText:'75,00 €',url:'https://www.taktelio.app/app',
 });
 assert.equal(mail.subject,'Zahlungserinnerung: SC Muster');
 assert.ok(!mail.html.includes('{{'));
 assert.ok(!mail.html.includes('Variable fehlt'));
 assert.ok(mail.html.includes('Hallo Max,'));
 assert.ok(mail.html.includes('SC Muster'));
 assert.ok(mail.html.includes('Jahresbeitrag 2026/27: 50,00 €'));
 assert.ok(mail.html.includes('Trainingslager 2026/27: 25,00 €'));
 assert.ok(mail.html.includes('75,00 €'));
 assert.ok(mail.html.includes('href="https://www.taktelio.app/app"'));
 assert.ok(mail.html.includes('Kasse öffnen'));
 assert.ok(mail.html.includes('background:#b0f800'));
 assert.ok(mail.html.includes('www.taktelio.app'));
 const escaped=await renderMail('cash_reminder',{
  greeting:'Hallo,',teamName:'SC <Muster> & Co',lines:'<b>offen</b>',
  amountText:'50,00 €',url:'https://www.taktelio.app/app',
 });
 assert.ok(escaped.html.includes('SC &lt;Muster&gt; &amp; Co'));
 assert.ok(escaped.html.includes('&lt;b&gt;offen&lt;/b&gt;'));
});

test('POST /api/cash/remind sends reminders and returns the result object',async()=>withStub({},async({state})=>{
 const response=await cashApi(req('/api/cash/remind',{teamId}));
 assert.equal(response.status,200);
 assert.equal(response.headers.get('cache-control'),'no-store');
 const data=await response.json();
 assert.equal(data.teamId,teamId);
 assert.equal(data.day,berlinDay(new Date()));
 assert.equal(data.sent,2);
 assert.deepEqual(data.skipped,[]);
 assert.deepEqual(data.failed,[]);
 assert.deepEqual(data.unreachable,[]);
 assert.equal(state.resendCalls.length,2);
 for(const call of state.resendCalls){
  assert.equal(call.subject,'Zahlungserinnerung: SC Muster');
  assert.ok(call.html.includes('Kasse öffnen'));
  assert.ok(call.html.includes('https://example.com/app'));
  assert.ok(call.html.includes(formatEuro(5000)));
 }
 const maxCall=state.resendCalls.find(call=>call.to[0]==='max@example.com');
 assert.ok(maxCall.html.includes('Hallo Max,'));
 assert.ok(maxCall.html.includes('Trainingslager 2026/27: '+formatEuro(2500)));
 assert.ok(maxCall.html.includes(formatEuro(7500)));
 const claims=state.calls.filter(call=>call.target.includes('/rpc/mail_claim'));
 assert.equal(claims.length,2);
 for(const claim of claims){
  assert.equal(claim.body.p_template,'cash_reminder');
  assert.equal(claim.body.p_workspace,ws);
  assert.equal(claim.body.p_event,null);
  assert.equal(claim.body.p_gate_secret,'gate-secret');
  assert.match(claim.body.p_dedup_key,/^[a-f0-9]{64}$/);
 }
 assert.notEqual(claims[0].body.p_dedup_key,claims[1].body.p_dedup_key);
 const second=await cashApi(req('/api/cash/remind',{teamId}));
 assert.equal(second.status,200);
 const again=await second.json();
 assert.equal(again.sent,0);
 assert.deepEqual(again.skipped,[{userId:uLena,name:'Lena'},{userId:uMax,name:'Max'}]);
 assert.equal(state.resendCalls.length,2);
}));

test('POST /api/cash/remind with feeId only reminds open charges of that fee',async()=>withStub({},async({state})=>{
 const response=await cashApi(req('/api/cash/remind',{teamId,feeId:feeId2}));
 assert.equal(response.status,200);
 const data=await response.json();
 assert.equal(data.sent,1);
 assert.equal(state.resendCalls.length,1);
 assert.deepEqual(state.resendCalls[0].to,['max@example.com']);
 assert.ok(state.resendCalls[0].html.includes('Trainingslager 2026/27: '+formatEuro(2500)));
 assert.ok(!state.resendCalls[0].html.includes('Jahresbeitrag'));
}));

test('POST /api/cash/remind checks method, origin, input, rights and fee ownership',async()=>{
 await withStub({role:'admin'},async({state})=>{
  const get=await cashApi(req('/api/cash/remind',undefined,{method:'GET'}));
  assert.equal(get.status,405);
  assert.equal((await get.json()).error,'Methode nicht erlaubt.');
  const foreign=await cashApi(req('/api/cash/remind',{teamId},{origin:'https://evil.example'}));
  assert.equal(foreign.status,403);
  assert.equal((await foreign.json()).error,'Anfrage nicht erlaubt.');
  for(const body of [{teamId:'nope'},{teamId,feeId:'nope'},{},{teamId,feeId:''}]){
   const response=await cashApi(req('/api/cash/remind',body));
   assert.equal(response.status,400,JSON.stringify(body));
   assert.equal((await response.json()).error,INVALID);
  }
  assert.equal(state.resendCalls.length,0);
 });
 await withStub({role:'player',coachedTeams:[],treasurerTeams:[]},async({state})=>{
  const response=await cashApi(req('/api/cash/remind',{teamId}));
  assert.equal(response.status,403);
  assert.equal((await response.json()).error,TEAM_FORBIDDEN);
  assert.equal(state.resendCalls.length,0);
 });
 await withStub({role:'admin'},async({state})=>{
  const missing=await cashApi(req('/api/cash/remind',{teamId,feeId:foreignFeeId}));
  assert.equal(missing.status,404);
  assert.equal((await missing.json()).error,NOT_FOUND);
  assert.equal(state.resendCalls.length,0);
 });
 for(const wrong of [
  feeRow({id:foreignFeeId,team_id:otherTeam}),
  feeRow({id:foreignFeeId,workspace_id:'99999999-9999-4999-8999-999999999999'}),
 ]){
  await withStub({role:'admin',fees:[wrong]},async({state})=>{
   const response=await cashApi(req('/api/cash/remind',{teamId,feeId:foreignFeeId}));
   assert.equal(response.status,404);
   assert.equal((await response.json()).error,NOT_FOUND);
   assert.equal(state.resendCalls.length,0);
  });
 }
});

test('a player who is treasurer of the team may remind',async()=>withStub({
 role:'player',coachedTeams:[],treasurerTeams:[teamId],
},async({state})=>{
 const response=await cashApi(req('/api/cash/remind',{teamId}));
 assert.equal(response.status,200);
 const data=await response.json();
 assert.equal(data.sent,2);
 assert.equal(state.resendCalls.length,2);
}));

test('missing cash schema reports 503 unavailable through cashFailure',async()=>withStub({
 role:'admin',errors:[{match:'team_fees',code:'PGRST205',status:404}],
},async()=>{
 const {value:response}=await captureErrors(()=>cashApi(req('/api/cash/remind',{teamId})));
 assert.equal(response.status,503);
 const data=await response.json();
 assert.equal(data.error,'Die Mannschaftskasse ist noch nicht freigeschaltet.');
 assert.equal(data.code,'unavailable');
}));
