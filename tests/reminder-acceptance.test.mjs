import {test} from 'node:test';
import assert from 'node:assert/strict';
import {eventsApi} from '../worker/events.mjs';
import {selectOpenPlayers} from '../worker/open-responses.mjs';
import {remindOpenPlayers} from '../worker/event-reminders.mjs';

const ws='11111111-1111-4111-8111-111111111111',teamId='22222222-2222-4222-8222-222222222222',otherTeam='33333333-3333-4333-8333-333333333333',eventId='44444444-4444-4444-8444-444444444444';
const ctx={workspaceId:ws,role:'trainer',user:{id:'user-a'},headers:{}};

// Mailumgebung, damit der Versand wirklich bis Resend läuft (kein Netzwerk).
process.env.RESEND_API_KEY='re_test';
process.env.AI_LIMIT_SECRET='gate-secret';
process.env.APP_URL='https://www.taktelio.app';
process.env.MAIL_FROM='Taktelio <noreply@taktelio.app>';

const event={id:eventId,workspace_id:ws,team_id:teamId,title:'Abschlusstraining',starts_at:'2099-12-01T18:00:00.000Z',ends_at:'2099-12-01T19:30:00.000Z',meet_at:null,location:'Sportplatz',cancelled_at:null};
// Mischfall: offen (Anna, Zoe), zugesagt (Bea), abgesagt (Clara), entfernt (Emil, deleted),
// Trainer (Fritz) und ein Spieler einer anderen Mannschaft (Gina).
const roster=[
 {team_id:teamId,user_id:'p-zoe',name:'Zoe',email:'zoe@example.com',team_role:'player',deleted:false,email_notifications_enabled:true},
 {team_id:teamId,user_id:'p-bea',name:'Bea',email:'bea@example.com',team_role:'player',deleted:false,email_notifications_enabled:true},
 {team_id:teamId,user_id:'p-clara',name:'Clara',email:'clara@example.com',team_role:'player',deleted:false,email_notifications_enabled:true},
 {team_id:teamId,user_id:'p-emil',name:'Emil',email:'emil@example.com',team_role:'player',deleted:true,email_notifications_enabled:true},
 {team_id:teamId,user_id:'p-anna',name:'Anna',email:'anna@example.com',team_role:'player',deleted:false,email_notifications_enabled:true},
 {team_id:teamId,user_id:'c-fritz',name:'Fritz',email:'fritz@example.com',team_role:'coach',deleted:false,email_notifications_enabled:true},
 {team_id:otherTeam,user_id:'p-gina',name:'Gina',email:'gina@example.com',team_role:'player',deleted:false,email_notifications_enabled:true},
];
const responses=[
 {event_id:eventId,user_id:'p-bea',status:'accepted'},
 {event_id:eventId,user_id:'p-clara',status:'declined'},
];

// Simuliert Supabase-REST, mail_log (Tabelle über mail_claim/mail_finish) und Resend.
function stubBackend({eventRow=event,eventResponses=responses}={}){
 const original=globalThis.fetch;
 const state={responses:[...eventResponses],claims:new Map(),sent:[],resendCalls:[],calls:[]};
 globalThis.fetch=async(url,init={})=>{
  const target=String(url);
  let body=null;try{body=init.body?JSON.parse(init.body):null}catch{}
  state.calls.push({target,body});
  if(target.includes('/auth/v1/user'))return Response.json({id:'user-a',email:'trainer@example.com',email_confirmed_at:'2026-01-01'});
  if(target.includes('/rest/v1/memberships'))return Response.json([{role:'trainer'}]);
  if(target.includes('/rest/v1/rpc/workspace_roster'))return Response.json(roster);
  if(target.includes('/rest/v1/event_responses'))return Response.json(state.responses);
  if(target.includes('/rest/v1/events'))return Response.json(eventRow?[eventRow]:[]);
  if(target.includes('/rest/v1/team_permissions'))return Response.json([]);
  if(target.includes('/rest/v1/team_members'))return Response.json([{team_id:teamId,user_id:'user-a',role:'coach'}]);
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
   state.resendCalls.push({to:body.to,subject:body.subject,html:body.html});
   state.sent.push(body.to[0]);
   return Response.json({id:'re-msg-'+state.sent.length});
  }
  throw Error('Unexpected request: '+target);
 };
 return {state,restore(){globalThis.fetch=original}};
}
async function withBackend(options,deps,run){
 const backend=stubBackend(options);
 try{return await run(backend.state)}finally{backend.restore()}
}
const req=(body)=>new Request('https://example.com/api/events/remind',{method:'POST',headers:{origin:'https://example.com',cookie:'__Host-trainer-access=token','x-workspace-id':ws,'Content-Type':'application/json'},body:JSON.stringify(body)});

test('open players: mixed answers and removed members yield only the open ones, empty when nobody is open',()=>{
 assert.deepEqual(selectOpenPlayers(roster,responses,teamId),[
  {userId:'p-anna',name:'Anna',email:'anna@example.com'},
  {userId:'p-zoe',name:'Zoe',email:'zoe@example.com'},
 ]);
 // Termin ohne offene Spieler: alle haben geantwortet.
 const allAnswered=[
  ...responses,
  {event_id:eventId,user_id:'p-anna',status:'accepted'},
  {event_id:eventId,user_id:'p-zoe',status:'declined'},
 ];
 assert.deepEqual(selectOpenPlayers(roster,allAnswered,teamId),[]);
 // Entferntes Mitglied mit Nachzügler-Antwortzeile bleibt außen vor.
 assert.deepEqual(selectOpenPlayers(roster,[{event_id:eventId,user_id:'p-emil',status:'accepted'},...responses,{event_id:eventId,user_id:'p-anna',status:'accepted'},{event_id:eventId,user_id:'p-zoe',status:'accepted'}],teamId),[]);
});

test('reminder mails go only to players with a pending answer',async()=>withBackend({}, {}, async state=>{
 const result=await remindOpenPlayers(ctx,eventId,{now:'2026-12-18T10:00:00.000Z',origin:'https://www.taktelio.app'});
 assert.equal(result.sent,2);
 assert.deepEqual(result.skipped,[]);
 assert.deepEqual(state.sent.slice().sort(),['anna@example.com','zoe@example.com']);
 // Zugesagt (Bea), abgesagt (Clara), entfernt (Emil), Trainer (Fritz), fremde Mannschaft (Gina) und Doppel nicht im Versand.
 for(const address of ['bea@example.com','clara@example.com','emil@example.com','fritz@example.com','gina@example.com']){
  assert.ok(!state.sent.includes(address),address+' darf keine Erinnerung erhalten');
 }
 const resend=state.resendCalls;
 assert.equal(resend.length,2);
 for(const call of resend){
  assert.deepEqual(call.to.length,1);
  assert.equal(call.subject,'Erinnerung: Abschlusstraining');
 }
}));

test('term without open players sends no reminder at all',async()=>withBackend({eventResponses:[
 ...responses,
 {event_id:eventId,user_id:'p-anna',status:'accepted'},
 {event_id:eventId,user_id:'p-zoe',status:'declined'},
]}, {}, async state=>{
 const result=await remindOpenPlayers(ctx,eventId,{now:'2026-12-18T10:00:00.000Z'});
 assert.deepEqual(result,{eventId,day:'2026-12-18',sent:0,skipped:[],failed:[],unreachable:[]});
 assert.equal(state.resendCalls.length,0);
 assert.equal(state.claims.size,0);
}));

test('POST /api/events/remind reminds the open players; the second call the same day sends nothing and reports them as already reminded',async()=>withBackend({}, {}, async state=>{
 const first=await eventsApi(req({eventId}));
 assert.equal(first.status,200);
 const firstData=await first.json();
 assert.equal(firstData.ok,true);
 assert.equal(firstData.eventId,eventId);
 assert.equal(firstData.sent,2);
 assert.deepEqual(firstData.skipped,[]);
 assert.deepEqual(state.sent.slice().sort(),['anna@example.com','zoe@example.com']);
 assert.equal(state.resendCalls.length,2);

 const second=await eventsApi(req({eventId}));
 assert.equal(second.status,200);
 const secondData=await second.json();
 assert.equal(secondData.ok,true);
 assert.equal(secondData.sent,0);
 assert.deepEqual(secondData.skipped,[{userId:'p-anna',name:'Anna'},{userId:'p-zoe',name:'Zoe'}]);
 assert.equal(state.resendCalls.length,2,'zweiter Aufruf am selben Tag darf keine Mail senden');
 assert.equal(state.sent.length,2);
}));

test('two calls on the same Berlin calendar day send exactly once per recipient and event, the next day sends again',async()=>withBackend({}, {}, async state=>{
 const first=await remindOpenPlayers(ctx,eventId,{now:'2026-12-18T10:00:00.000Z'});
 assert.equal(first.day,'2026-12-18');
 assert.equal(first.sent,2);
 const countAfterFirst=state.resendCalls.length;
 assert.equal(countAfterFirst,2);

 // 22:59 UTC ist 23:59 in Berlin: derselbe Kalendertag, also zweiter Aufruf ohne Versand.
 const laterSameDay=await remindOpenPlayers(ctx,eventId,{now:'2026-12-18T22:59:00.000Z'});
 assert.equal(laterSameDay.day,'2026-12-18');
 assert.equal(laterSameDay.sent,0);
 assert.deepEqual(laterSameDay.skipped,[{userId:'p-anna',name:'Anna'},{userId:'p-zoe',name:'Zoe'}]);
 assert.equal(state.resendCalls.length,countAfterFirst);

 // 23:00 UTC ist 00:00 in Berlin: neuer Tag, Versand wieder erlaubt.
 const nextDay=await remindOpenPlayers(ctx,eventId,{now:'2026-12-18T23:00:00.000Z'});
 assert.equal(nextDay.day,'2026-12-19');
 assert.equal(nextDay.sent,2);
 assert.deepEqual(nextDay.skipped,[]);
 assert.equal(state.resendCalls.length,4);
 assert.equal(state.claims.size,4);
 // Jede Mail hat einen eigenen Schlüssel je Empfänger, Termin und Tag.
 const keys=[...state.claims.values()];
 assert.equal(new Set(keys.map(row=>row.recipient+'|'+row.event)).size,2);
}));

test('a player who answers between two calls is not reminded again',async()=>withBackend({}, {}, async state=>{
 const first=await remindOpenPlayers(ctx,eventId,{now:'2026-12-18T10:00:00.000Z'});
 assert.equal(first.sent,2);
 state.responses.push({event_id:eventId,user_id:'p-anna',status:'declined'});
 const nextDay=await remindOpenPlayers(ctx,eventId,{now:'2026-12-19T10:00:00.000Z'});
 assert.equal(nextDay.sent,1);
 assert.deepEqual(nextDay.skipped,[]);
 assert.equal(state.resendCalls.length,3);
 assert.equal(state.resendCalls[2].to[0],'zoe@example.com');
 assert.ok(!state.resendCalls.slice(2).some(call=>call.to[0]==='anna@example.com'));
}));
