import {test} from 'node:test';
import assert from 'node:assert/strict';
import {eventsApi} from '../worker/events.mjs';
import {renderMail} from '../worker/mail.mjs';
import {berlinDay,reminderDedupKey,remindOpenPlayers} from '../worker/event-reminders.mjs';

const ws='11111111-1111-4111-8111-111111111111',teamId='22222222-2222-4222-8222-222222222222',otherTeam='33333333-3333-4333-8333-333333333333',eventId='44444444-4444-4444-8444-444444444444';
const ctx={workspaceId:ws,role:'trainer',user:{id:'user-a'},headers:{}};
const adminCtx={...ctx,role:'admin'};
const req=(path,body,{method='POST',origin='https://example.com',cookie='__Host-trainer-access=token'}={})=>new Request('https://example.com'+path,{method,headers:{origin,cookie,'x-workspace-id':ws,'Content-Type':'application/json'},...(method==='POST'?{body:JSON.stringify(body||{})}:{})});

// Mailumgebung des Workers, damit sendMail wirklich bis Resend läuft.
process.env.RESEND_API_KEY='re_test';
process.env.AI_LIMIT_SECRET='gate-secret';
process.env.APP_URL='https://www.taktelio.app';
process.env.MAIL_FROM='Taktelio <noreply@taktelio.app>';

const event={id:eventId,workspace_id:ws,team_id:teamId,title:'Abschlusstraining',starts_at:'2099-12-01T18:00:00.000Z',ends_at:'2099-12-01T19:30:00.000Z',meet_at:null,location:'Sportplatz',cancelled_at:null};
const roster=[
 {team_id:teamId,user_id:'p-zoe',name:'Zoe',email:'zoe@example.com',team_role:'player',deleted:false,email_notifications_enabled:true},
 {team_id:teamId,user_id:'p-bea',name:'Bea',email:'bea@example.com',team_role:'player',deleted:false,email_notifications_enabled:true},
 {team_id:teamId,user_id:'p-clara',name:'Clara',email:'clara@example.com',team_role:'player',deleted:false,email_notifications_enabled:true},
 {team_id:teamId,user_id:'p-dora',name:'Dora',email:'dora@example.com',team_role:'player',deleted:false,email_notifications_enabled:true},
 {team_id:teamId,user_id:'p-emil',name:'Gelöschtes Mitglied',email:null,team_role:'player',deleted:true,email_notifications_enabled:true},
 {team_id:teamId,user_id:'p-anna',name:'Anna',email:'anna@example.com',team_role:'player',deleted:false,email_notifications_enabled:true},
 {team_id:teamId,user_id:'c-fritz',name:'Fritz',email:'fritz@example.com',team_role:'coach',deleted:false,email_notifications_enabled:true},
 {team_id:otherTeam,user_id:'p-gina',name:'Gina',email:'gina@example.com',team_role:'player',deleted:false,email_notifications_enabled:true},
];
const responses=[
 {event_id:eventId,user_id:'p-bea',status:'accepted'},
 {event_id:eventId,user_id:'p-clara',status:'declined'},
 {event_id:eventId,user_id:'p-dora',status:'maybe'},
];

// Simuliert Supabase-REST, mail_log und Resend. Kein Netzwerk, keine echte Datenbank.
function stub({role='trainer',eventRow=event,teamMembers=roster,eventResponses=responses,coached=true,failFor=[]}={}){
 const original=globalThis.fetch;
 const state={responses:[...eventResponses],claims:new Map(),sent:[],resendCalls:[],calls:[],failFor:[...failFor]};
 let resendAttempts=0;
 globalThis.fetch=async(url,init={})=>{
  const target=String(url),method=init.method||'GET';
  let body=null;try{body=init.body?JSON.parse(init.body):null}catch{}
  state.calls.push({target,method,body});
  if(target.includes('/auth/v1/user'))return Response.json({id:'user-a',email:'trainer@example.com',email_confirmed_at:'2026-01-01'});
  if(target.includes('/rest/v1/memberships'))return Response.json([{role}]);
  if(target.includes('/rest/v1/rpc/workspace_roster'))return Response.json(teamMembers);
  if(target.includes('/rest/v1/event_responses'))return Response.json(state.responses);
  if(target.includes('/rest/v1/events'))return Response.json(eventRow?[eventRow]:[]);
  if(target.includes('/rest/v1/team_permissions'))return Response.json([]);
  if(target.includes('/rest/v1/team_members'))return Response.json(coached?[{team_id:teamId,user_id:'user-a',role:'coach'}]:[]);
  if(target.includes('/rest/v1/teams'))return Response.json([{id:teamId,name:'U13'}]);
  if(target.includes('/rest/v1/rpc/mail_claim')){
   const key=body.p_dedup_key,existing=state.claims.get(key);
   if(!existing){
    const row={id:'00000000-0000-4000-8000-'+String(state.claims.size+1).padStart(12,'0'),status:'pending',attempts:1,recipient:body.p_recipient,template:body.p_template,event:body.p_event};
    state.claims.set(key,row);
    return Response.json({code:'claimed',id:row.id,attempt:1});
   }
   if(existing.status==='sent')return Response.json({code:'sent'});
   if(existing.status==='pending')return Response.json({code:'pending'});
   existing.status='pending';existing.attempts++;
   return Response.json({code:'claimed',id:existing.id,attempt:existing.attempts});
  }
  if(target.includes('/rest/v1/rpc/mail_finish')){
   for(const row of state.claims.values())if(row.id===body.p_id)row.status=body.p_ok?'sent':'failed';
   return Response.json({code:'ok'});
  }
  if(target==='https://api.resend.com/emails'){
   resendAttempts++;
   state.resendCalls.push({to:body.to,subject:body.subject,html:body.html,headers:init.headers,attempt:resendAttempts});
   if(state.failFor.includes(body.to[0]))return Response.json({message:'provider down'},{status:500});
   state.sent.push(body.to[0]);
   return Response.json({id:'re-msg-'+state.sent.length});
  }
  throw Error('Unexpected request: '+target);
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

test('Berlin calendar day switches at midnight Berlin time, not UTC',()=>{
 assert.equal(berlinDay('2026-12-18T22:30:00.000Z'),'2026-12-18');
 assert.equal(berlinDay('2026-12-18T22:59:59.000Z'),'2026-12-18');
 assert.equal(berlinDay('2026-12-18T23:00:00.000Z'),'2026-12-19');
 // Sommerzeit: Berlin ist UTC+2.
 assert.equal(berlinDay('2026-07-01T21:59:59.000Z'),'2026-07-01');
 assert.equal(berlinDay('2026-07-01T22:00:00.000Z'),'2026-07-02');
 assert.throws(()=>berlinDay('kein Datum'));
});

test('reminder dedup key is scoped by event, person and day',()=>{
 const key=reminderDedupKey(eventId,'p-anna','2026-12-18');
 assert.equal(key,'event_reminder:'+eventId+':p-anna:2026-12-18');
 assert.notEqual(key,reminderDedupKey(eventId,'p-anna','2026-12-19'));
 assert.notEqual(key,reminderDedupKey(eventId,'p-zoe','2026-12-18'));
 assert.notEqual(key,reminderDedupKey('55555555-5555-4555-8555-555555555555','p-anna','2026-12-18'));
});

test('reminder template renders term details, subject and response link',async()=>{
 const mail=await renderMail('event_reminder',{
  greeting:'Hallo Anna,',title:'Abschlusstraining <U13> & Gäste',teamPhrase:'die Mannschaft U13',
  when:'Di., 01.12.2099, 19:00–20:30 Uhr',location:'Sportplatz "Nord"',responseUrl:'https://www.taktelio.app/?event='+eventId,
 });
 assert.equal(mail.subject,'Erinnerung: Abschlusstraining <U13> & Gäste');
 assert.ok(mail.html.includes('Abschlusstraining &lt;U13&gt; &amp; Gäste'));
 assert.ok(mail.html.includes('Di., 01.12.2099, 19:00–20:30 Uhr'));
 assert.ok(mail.html.includes('Sportplatz &quot;Nord&quot;'));
 assert.ok(mail.html.includes('href="https://www.taktelio.app/?event='+eventId+'"'));
 assert.ok(!mail.html.includes('{{'));
});

test('first reminder reaches exactly the open players and nobody else',async()=>withStub({},async ({state})=>{
 const result=await remindOpenPlayers(ctx,eventId,{now:'2026-12-18T10:00:00.000Z',origin:'https://www.taktelio.app'});
 assert.deepEqual(result,{eventId,day:'2026-12-18',sent:2,skipped:[],failed:[],unreachable:[]});
 assert.deepEqual(state.sent,['anna@example.com','zoe@example.com']);
 const recipients=state.resendCalls.map(call=>call.to[0]).sort();
 assert.deepEqual(recipients,['anna@example.com','zoe@example.com']);
 for(const call of state.resendCalls){
  assert.equal(call.subject,'Erinnerung: Abschlusstraining');
  assert.ok(call.html.includes('Hallo '+(call.to[0].startsWith('anna')?'Anna':'Zoe')+','));
  assert.ok(call.html.includes('Sportplatz'));
  assert.ok(call.html.includes('Di., 01.12.2099, 19:00–20:30 Uhr'));
  assert.ok(call.html.includes('https://www.taktelio.app/app?event='+eventId));
 }
 const claims=state.calls.filter(call=>call.target.includes('/rpc/mail_claim'));
 assert.equal(claims.length,2);
 for(const claim of claims){
  assert.equal(claim.body.p_template,'event_reminder');
  assert.equal(claim.body.p_event,eventId);
  assert.equal(claim.body.p_gate_secret,'gate-secret');
 }
 assert.ok(claims.every(call=>call.body.p_dedup_key.match(/^[a-f0-9]{64}$/)));
 assert.notEqual(claims[0].body.p_dedup_key,claims[1].body.p_dedup_key);
}));

test('second call on the same Berlin day sends nothing and reports skipped players',async()=>withStub({},async ({state})=>{
 const first=await remindOpenPlayers(ctx,eventId,{now:'2026-12-18T10:00:00.000Z'});
 assert.equal(first.sent,2);
 const second=await remindOpenPlayers(ctx,eventId,{now:'2026-12-18T22:59:00.000Z'});
 assert.deepEqual(second,{eventId,day:'2026-12-18',sent:0,
  skipped:[{userId:'p-anna',name:'Anna'},{userId:'p-zoe',name:'Zoe'}],failed:[],unreachable:[]});
 assert.equal(state.resendCalls.length,2);
 assert.equal(state.sent.length,2);
}));

test('a new Berlin day allows reminding again',async()=>withStub({},async ({state})=>{
 const dayOne=await remindOpenPlayers(ctx,eventId,{now:'2026-12-18T10:00:00.000Z'});
 const sameDay=await remindOpenPlayers(ctx,eventId,{now:'2026-12-18T22:59:00.000Z'});
 const nextDay=await remindOpenPlayers(ctx,eventId,{now:'2026-12-18T23:00:00.000Z'});
 assert.equal(dayOne.sent,2);
 assert.equal(sameDay.sent,0);
 assert.equal(nextDay.day,'2026-12-19');
 assert.equal(nextDay.sent,2);
 assert.deepEqual(nextDay.skipped,[]);
 assert.equal(state.resendCalls.length,4);
 assert.equal(new Set(state.claims.keys()).size,4);
}));

test('a player who answers between two calls is not reminded again',async()=>withStub({},async ({state})=>{
 await remindOpenPlayers(ctx,eventId,{now:'2026-12-18T10:00:00.000Z'});
 state.responses.push({event_id:eventId,user_id:'p-anna',status:'accepted'});
 const nextDay=await remindOpenPlayers(ctx,eventId,{now:'2026-12-19T10:00:00.000Z'});
 assert.equal(nextDay.sent,1);
 assert.deepEqual(nextDay.skipped,[]);
 assert.deepEqual(nextDay.failed,[]);
 assert.equal(state.resendCalls.length,3);
 assert.equal(state.resendCalls[2].to[0],'zoe@example.com');
}));

test('parallel calls on the same day deliver exactly one reminder per player',async()=>withStub({},async ({state})=>{
 const [a,b]=await Promise.all([
  remindOpenPlayers(ctx,eventId,{now:'2026-12-18T10:00:00.000Z'}),
  remindOpenPlayers(ctx,eventId,{now:'2026-12-18T10:00:00.000Z'}),
 ]);
 assert.equal(a.sent+b.sent,2);
 assert.equal(a.skipped.length+b.skipped.length,2);
 assert.equal(state.resendCalls.length,2);
 assert.equal(state.sent.length,2);
}));

test('mail errors stay isolated per recipient, are logged and can be retried the same day',async()=>{
 const {lines,first,second,state,sentAfterFirst,attemptsAfterFirst}=await withStub({failFor:['zoe@example.com']},async ({state})=>{
  const captured=await captureErrors(()=>remindOpenPlayers(ctx,eventId,{now:'2026-12-18T10:00:00.000Z'}));
  const sentAfterFirst=[...state.sent],attemptsAfterFirst=state.resendCalls.length;
  state.failFor=[];
  const second=await remindOpenPlayers(ctx,eventId,{now:'2026-12-18T11:00:00.000Z'});
  return {first:captured.value,lines:captured.lines,second,state,sentAfterFirst,attemptsAfterFirst};
 });
 assert.equal(first.sent,1);
 assert.deepEqual(first.skipped,[]);
 assert.deepEqual(first.failed,[{userId:'p-zoe',name:'Zoe',reason:'send_failed'}]);
 assert.deepEqual(sentAfterFirst,['anna@example.com']);
 assert.equal(attemptsAfterFirst,2);
 assert.equal(state.resendCalls.length,3);
 const logged=lines.filter(line=>line.startsWith('reminder_mail_failed')).map(line=>JSON.parse(line.slice(line.indexOf(' ')+1)));
 assert.deepEqual(logged,[{eventId,userId:'p-zoe',code:'send_failed'}]);
 assert.ok(!lines.some(line=>line.includes('zoe@example.com')),'log must not contain the recipient address');
 // Der fehlgeschlagene Versand wird mit demselben Tagesschlüssel wiederholt,
 // Anna wird wegen des erfolgreichen Versands übersprungen.
 assert.equal(second.sent,1);
 assert.deepEqual(second.skipped,[{userId:'p-anna',name:'Anna'}]);
 assert.deepEqual(state.sent,['anna@example.com','zoe@example.com']);
 assert.equal(state.resendCalls.length,3);
});

test('players without address or with opt-out are reported as unreachable and receive no mail',async()=>{
 const teamMembers=roster.map(person=>person.user_id==='p-zoe'?{...person,email:null}:person.user_id==='p-anna'?{...person,email_notifications_enabled:false}:person)
  .concat([{team_id:teamId,user_id:'p-hugo',name:'Hugo',email:'hugo@example.com',team_role:'player',deleted:false,email_notifications_enabled:true}]);
 await withStub({teamMembers},async ({state})=>{
  const result=await remindOpenPlayers(ctx,eventId,{now:'2026-12-18T10:00:00.000Z'});
  assert.equal(result.sent,1);
  assert.deepEqual(result.unreachable,[
   {userId:'p-anna',name:'Anna',reason:'opted_out'},
   {userId:'p-zoe',name:'Zoe',reason:'no_email'},
  ]);
  assert.deepEqual(state.sent,['hugo@example.com']);
 });
});

test('only coaches of the team and club admins may remind',async()=>{
 await withStub({coached:false},async ({state})=>{
  await assert.rejects(remindOpenPlayers(ctx,eventId,{now:'2026-12-18T10:00:00.000Z'}),error=>error.status===403);
  assert.equal(state.resendCalls.length,0);
 });
 await withStub({role:'admin',coached:false},async ({state})=>{
  const result=await remindOpenPlayers(adminCtx,eventId,{now:'2026-12-18T10:00:00.000Z'});
  assert.equal(result.sent,2);
  assert.ok(!state.calls.some(call=>call.target.includes('team_members?team_id=')));
 });
});

test('a cancelled event cannot be reminded',async()=>{
 await withStub({eventRow:{...event,cancelled_at:'2026-12-17T10:00:00.000Z'}},async ({state})=>{
  await assert.rejects(remindOpenPlayers(ctx,eventId,{now:'2026-12-18T10:00:00.000Z'}),error=>error.status===409&&error.message==='Dieser Termin wurde abgesagt.');
  assert.equal(state.resendCalls.length,0);
 });
});

test('POST /api/events/remind returns counts and skipped list, second call sends nothing',async()=>withStub({},async ({state})=>{
 const first=await eventsApi(req('/api/events/remind',{eventId}));
 assert.equal(first.status,200);
 const firstData=await first.json();
 assert.equal(firstData.ok,true);
 assert.equal(firstData.eventId,eventId);
 assert.equal(firstData.sent,2);
 assert.deepEqual(firstData.skipped,[]);
 assert.deepEqual(firstData.failed,[]);
 assert.deepEqual(firstData.unreachable,[]);
 assert.equal(firstData.day,berlinDay(new Date()));
 const second=await eventsApi(req('/api/events/remind',{eventId}));
 assert.equal(second.status,200);
 const secondData=await second.json();
 assert.equal(secondData.ok,true);
 assert.equal(secondData.sent,0);
 assert.deepEqual(secondData.skipped,[{userId:'p-anna',name:'Anna'},{userId:'p-zoe',name:'Zoe'}]);
 assert.equal(state.resendCalls.length,2);
}));

test('POST /api/events/remind rejects bad requests, players and foreign origins',async()=>withStub({},async ({state})=>{
 const invalid=await eventsApi(req('/api/events/remind',{eventId:'not-uuid'}));
 assert.equal(invalid.status,400);
 assert.deepEqual(await invalid.json(),{error:'Ungültiger Termin.'});
 const foreign=await eventsApi(req('/api/events/remind',{eventId},{origin:'https://evil.example'}));
 assert.equal(foreign.status,403);
 assert.deepEqual(await foreign.json(),{error:'Anfrage nicht erlaubt.'});
 assert.equal(state.resendCalls.length,0);
 const missing=await withStub({eventRow:null},async()=>eventsApi(req('/api/events/remind',{eventId})));
 assert.equal(missing.status,404);
 assert.deepEqual(await missing.json(),{error:'Termin nicht gefunden.'});
 const asPlayer=await withStub({role:'player'},async()=>eventsApi(req('/api/events/remind',{eventId})));
 assert.equal(asPlayer.status,403);
 assert.deepEqual(await asPlayer.json(),{error:'Nur Trainer können Termine verwalten.'});
 assert.equal(state.resendCalls.length,0);
}));
