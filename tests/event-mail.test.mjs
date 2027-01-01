import {test} from 'node:test';
import assert from 'node:assert/strict';
import {eventsApi} from '../worker/events.mjs';
import {clubApi} from '../worker/storage.mjs';
import {notifyEventCreated,eligibleRecipients,relevantEventChange} from '../worker/event-mail.mjs';

const ws='11111111-1111-4111-8111-111111111111',teamId='22222222-2222-4222-8222-222222222222',otherTeam='33333333-3333-4333-8333-333333333333',eventId='44444444-4444-4444-8444-444444444444';
const invitationId='66666666-6666-4666-8666-666666666666',inviteToken='a'.repeat(72);
const origin='https://example.com';
const mailEnv={RESEND_API_KEY:'re_test',AI_LIMIT_SECRET:'gate-secret',MAIL_FROM:'Taktelio <noreply@taktelio.app>',MAIL_REPLY_TO:'hilfe@taktelio.app',APP_URL:'https://www.taktelio.app'};
const base={teamId,kind:'training',title:'Abschlusstraining',startsAt:'2099-12-01T18:00:00.000Z',endsAt:null,meetAt:null,responseDeadline:null,location:'Sportplatz',notes:''};
const roster=[
 {team_id:teamId,user_id:'user-pia',name:'Pia',email:'pia@example.de',team_role:'player',deleted:false,email_notifications_enabled:true},
 {team_id:teamId,user_id:'user-max',name:'Max',email:'max@example.de',team_role:'player',deleted:false,email_notifications_enabled:true},
 {team_id:teamId,user_id:'user-quiet',name:'Quiet',email:'quiet@example.de',team_role:'player',deleted:false,email_notifications_enabled:false},
 {team_id:teamId,user_id:'user-gone',name:'Geloescht',email:'gone@example.de',team_role:'player',deleted:true,email_notifications_enabled:true},
 // Altbestand ohne Feld: Benachrichtigung gilt als aktiv.
 {team_id:teamId,user_id:'user-legacy',name:'Altbestand',email:'alt@example.de',team_role:'player',deleted:false},
 {team_id:otherTeam,user_id:'user-other',name:'Fremd',email:'other@example.de',team_role:'player',deleted:false,email_notifications_enabled:true},
];

const req=(path,body)=>new Request(origin+path,{method:'POST',headers:{origin,cookie:'__Host-trainer-access=token','x-workspace-id':ws,'Content-Type':'application/json'},body:JSON.stringify(body||{})});
const eventRow=(overrides={})=>({id:eventId,workspace_id:ws,team_id:teamId,created_by:'coach-1',kind:'training',title:'Abschlusstraining',starts_at:'2099-12-01T18:00:00.000Z',ends_at:null,meet_at:null,location:'Sportplatz',notes:'',response_deadline:null,cancelled_at:null,created_at:'2026-12-01T10:00:00.000Z',updated_at:'2026-12-01T10:00:00.000Z',training_plan_id:null,...overrides});

// Simuliert Supabase, mail_log und Resend. Kein Netzwerk, keine echte Datenbank.
function stubMail({role='trainer',members=roster,event=eventRow(),invitation=null,failMail=false}={}){
 const original=globalThis.fetch;
 const calls=[],mails=[],mailLog=new Map();
 const store={event:{...event},created:null};
 const viewer={id:'coach-1',email:'coach@example.de',email_confirmed_at:'2026-01-01',user_metadata:{taktelio_profile:{firstName:'Tina',lastName:'Trainer'}}};
 globalThis.fetch=async(url,init={})=>{
  const target=String(url),method=(init.method||'GET').toUpperCase(),headers=init.headers||{};
  let body=null;try{body=init.body?JSON.parse(init.body):null}catch{}
  calls.push({target,method,body,headers});
  if(target.includes('/auth/v1/user'))return Response.json(viewer);
  if(target.includes('/rest/v1/memberships'))return Response.json([{role}]);
  if(target.includes('/rest/v1/rpc/workspace_roster'))return Response.json(members);
  if(target.includes('/rest/v1/training_plans'))return Response.json([]);
  if(target.includes('/rest/v1/teams'))return Response.json([{id:teamId,name:'U13'}]);
  if(target.includes('/rest/v1/workspaces'))return Response.json([{id:ws,name:'SC 27'}]);
  if(target.includes('/rest/v1/team_permissions'))return Response.json([]);
  if(target.includes('/rest/v1/team_members'))return Response.json(method==='GET'?[{team_id:teamId,role:'coach'}]:null);
  if(target.includes('/rest/v1/rpc/create_club_invitation'))return Response.json(invitation);
  if(target.includes('/rest/v1/events')){
   if(method==='POST'){
    // on_conflict=client_request_id,ignore-duplicates: vorhandene Kennung liefert keine Zeile.
    if(body?.client_request_id&&store.created)return Response.json([]);
    store.created={...eventRow(),...body,id:eventId};store.event={...store.created};
    return Response.json([store.created]);
   }
   if(method==='PATCH'){store.event={...store.event,...body};return Response.json([store.event]);}
   if(method==='GET'){
    if(target.includes('client_request_id=eq.'))return Response.json(store.created?[{id:store.created.id}]:[]);
    return Response.json([store.event]);
   }
  }
  if(target.includes('/rest/v1/rpc/mail_claim')){
   const existing=mailLog.get(body.p_dedup_key);
   if(!existing){
    const row={id:'00000000-0000-4000-8000-'+String(mailLog.size+1).padStart(12,'0'),status:'pending',attempts:1,template:body.p_template,recipient:body.p_recipient,event:body.p_event,workspace:body.p_workspace,secret:body.p_gate_secret};
    mailLog.set(body.p_dedup_key,row);
    return Response.json({code:'claimed',id:row.id,attempt:1});
   }
   if(existing.status==='sent')return Response.json({code:'sent'});
   if(existing.status==='pending')return Response.json({code:'pending'});
   existing.attempts++;existing.status='pending';
   return Response.json({code:'claimed',id:existing.id,attempt:existing.attempts});
  }
  if(target.includes('/rest/v1/rpc/mail_finish')){
   for(const row of mailLog.values())if(row.id===body.p_id){row.status=body.p_ok?'sent':'failed';row.lastError=body.p_error||null;}
   return Response.json({code:'ok'});
  }
  if(target==='https://api.resend.com/emails'){
   if(failMail)return Response.json({message:'provider down'},{status:500});
   mails.push({to:body.to,subject:body.subject,html:body.html,idempotency:headers['Idempotency-Key']});
   return Response.json({id:'re-msg-'+mails.length});
  }
  throw Error('Unexpected request: '+target);
 };
 return {calls,mails,mailLog,store,restore(){globalThis.fetch=original}};
}
async function withMail(options,run){
 const saved=Object.fromEntries(Object.keys(mailEnv).map(name=>[name,process.env[name]]));
 Object.assign(process.env,mailEnv);
 const stub=stubMail(options);
 try{return await run(stub)}
 finally{
  stub.restore();
  for(const name of Object.keys(mailEnv)){if(saved[name]===undefined)delete process.env[name];else process.env[name]=saved[name]}
 }
}
const recipients=stub=>stub.mails.map(mail=>mail.to[0]).sort();
const rows=stub=>[...stub.mailLog.values()];
const claims=stub=>stub.calls.filter(call=>call.target.includes('/rest/v1/rpc/mail_claim'));

test('only reachable team members without opt-out are recipients',()=>{
 assert.deepEqual(eligibleRecipients(roster,teamId).map(person=>person.email),['pia@example.de','max@example.de','alt@example.de']);
 assert.equal(eligibleRecipients(roster,teamId).some(person=>person.email==='quiet@example.de'),false);
 assert.equal(eligibleRecipients(null,teamId).length,0);
 assert.equal(relevantEventChange({title:'Training',starts_at:'a'},{title:'Training',starts_at:'b'}),true);
 assert.equal(relevantEventChange({title:'Training',starts_at:'a',location:'Halle'},{title:'Training',starts_at:'a',location:'Platz'}),true);
 assert.equal(relevantEventChange({title:'Training',starts_at:'a',notes:'alt'},{title:'Training',starts_at:'a',notes:'neu'}),false);
 assert.equal(relevantEventChange(null,{title:'Training'}),false);
});

test('creating an event mails every eligible team member once',async()=>withMail({},async stub=>{
 const response=await eventsApi(req('/api/events',{action:'create',...base}));
 assert.equal(response.status,200);
 assert.deepEqual(await response.json(),{event:{id:eventId}});
 assert.deepEqual(recipients(stub),['alt@example.de','max@example.de','pia@example.de']);
 for(const mail of stub.mails){
  assert.equal(mail.subject,'Neuer Termin: Abschlusstraining');
  assert.ok(mail.html.includes('01.12.2099'));
  assert.ok(mail.html.includes('19:00'));
  assert.ok(mail.html.includes('Sportplatz'));
  assert.ok(mail.html.includes('href="'+origin+'/app?event='+eventId+'"'));
  assert.equal(mail.idempotency.length,64);
 }
 assert.ok(stub.mails.find(mail=>mail.to[0]==='pia@example.de').html.includes('Hallo Pia,'));
 assert.equal(stub.mailLog.size,3);
 assert.equal(rows(stub).length,3);
 for(const row of rows(stub)){
  assert.equal(row.template,'event_created');
  assert.equal(row.event,eventId);
  assert.equal(row.workspace,ws);
  assert.equal(row.secret,'gate-secret');
  assert.equal(row.status,'sent');
 }
}));

test('updating the time mails the team about the change',async()=>withMail({event:eventRow()},async stub=>{
 const response=await eventsApi(req('/api/events',{action:'update',id:eventId,...base,startsAt:'2099-12-01T19:00:00.000Z'}));
 assert.equal(response.status,200);
 assert.deepEqual(await response.json(),{event:{id:eventId}});
 assert.deepEqual(recipients(stub),['alt@example.de','max@example.de','pia@example.de']);
 for(const mail of stub.mails){
  assert.equal(mail.subject,'Termin geändert: Abschlusstraining');
  assert.ok(mail.html.includes('Termin geändert'));
  assert.ok(mail.html.includes('20:00'));
  assert.ok(mail.html.includes('href="'+origin+'/app?event='+eventId+'"'));
 }
 assert.ok(rows(stub).every(row=>row.template==='event_updated'));
}));

test('saving an event without a relevant change sends no mail',async()=>withMail({event:eventRow()},async stub=>{
 const response=await eventsApi(req('/api/events',{action:'update',id:eventId,...base,notes:'Bitte Schienbeinschoner mitbringen'}));
 assert.equal(response.status,200);
 assert.equal(stub.mails.length,0);
 assert.equal(stub.mailLog.size,0);
 assert.equal(claims(stub).length,0);
}));

test('cancelling an event mails the team about the cancellation',async()=>withMail({event:eventRow()},async stub=>{
 const response=await eventsApi(req('/api/events',{action:'cancel',id:eventId,cancelled:true}));
 assert.equal(response.status,200);
 assert.deepEqual(await response.json(),{ok:true});
 assert.deepEqual(recipients(stub),['alt@example.de','max@example.de','pia@example.de']);
 for(const mail of stub.mails){
  assert.equal(mail.subject,'Termin abgesagt: Abschlusstraining');
  assert.ok(mail.html.includes('abgesagt'));
  assert.ok(mail.html.includes('href="'+origin+'/app?event='+eventId+'"'));
 }
 assert.ok(rows(stub).every(row=>row.template==='event_cancelled'));
}));

test('a member who turned off event emails receives nothing',async()=>{
 const members=[
  {team_id:teamId,user_id:'user-quiet',name:'Quiet',email:'quiet@example.de',team_role:'player',deleted:false,email_notifications_enabled:false},
  {team_id:teamId,user_id:'user-max',name:'Max',email:'max@example.de',team_role:'player',deleted:false,email_notifications_enabled:true},
 ];
 await withMail({members},async stub=>{
  const response=await eventsApi(req('/api/events',{action:'create',...base}));
  assert.equal(response.status,200);
  assert.deepEqual(recipients(stub),['max@example.de']);
  assert.ok(!rows(stub).some(row=>row.recipient==='quiet@example.de'));
  assert.ok(!claims(stub).some(call=>call.body.p_recipient==='quiet@example.de'));
 });
});

test('saving the same change twice sends one mail per recipient and writes one mail_log row each',async()=>withMail({event:eventRow()},async stub=>{
 const change={action:'update',id:eventId,...base,startsAt:'2099-12-01T19:00:00.000Z'};
 const first=await eventsApi(req('/api/events',change));
 const second=await eventsApi(req('/api/events',change));
 assert.equal(first.status,200);assert.equal(second.status,200);
 assert.equal(stub.mails.length,3);
 assert.equal(stub.mailLog.size,3);
 assert.ok(rows(stub).every(row=>row.template==='event_updated'&&row.status==='sent'));
}));

test('retrying a create with the same request id sends no second mail',async()=>withMail({},async stub=>{
 const requestId='abababab-abab-4bab-8bab-abababababab';
 const first=await eventsApi(req('/api/events',{action:'create',...base,requestId}));
 const second=await eventsApi(req('/api/events',{action:'create',...base,requestId}));
 assert.equal(first.status,200);assert.equal(second.status,200);
 assert.deepEqual(await second.json(),{event:{id:eventId}});
 assert.equal(stub.mails.length,3);
 assert.equal(stub.mailLog.size,3);
}));

test('the same event trigger processed twice is delivered once per recipient',async()=>withMail({},async stub=>{
 // Wiederholter Aufruf derselben Triggerdaten, etwa nach einem Retry des Termin-Writes.
 const ctx={workspaceId:ws,headers:{apikey:'test',Authorization:'Bearer token','Content-Type':'application/json'},user:{id:'coach-1'}};
 const row=eventRow();
 await notifyEventCreated(ctx,row,origin);
 await notifyEventCreated(ctx,row,origin);
 assert.equal(stub.mails.length,3);
 assert.equal(stub.mailLog.size,3);
 assert.equal(claims(stub).length,6);
 assert.ok(rows(stub).every(entry=>entry.status==='sent'));
}));

test('inviting a player by mail delivers the invite link',async()=>withMail({invitation:{id:invitationId,email:'neu@example.de',role:'player',teamId,token:inviteToken}},async stub=>{
 const link=origin+'/app?invite='+inviteToken;
 const response=await clubApi(req('/api/club/invite',{email:'neu@example.de',role:'player',teamId,sendMail:true}));
 assert.equal(response.status,200);
 const data=await response.json();
 assert.equal(data.id,invitationId);
 assert.equal(data.url,link);
 assert.equal(stub.mails.length,1);
 const mail=stub.mails[0];
 assert.deepEqual(mail.to,['neu@example.de']);
 assert.equal(mail.subject,'Einladung in den Verein SC 27');
 assert.ok(mail.html.includes('href="'+link+'"'));
 assert.ok(mail.html.includes('Tina Trainer'));
 assert.ok(mail.html.includes('als Spieler der Mannschaft U13'));
 assert.equal(stub.mailLog.size,1);
 const [row]=rows(stub);
 assert.equal(row.template,'club_invitation');
 assert.equal(row.recipient,'neu@example.de');
 assert.equal(row.event,null);
 assert.equal(row.workspace,ws);
 assert.equal(row.status,'sent');
}));

test('an invitation without the mail flag returns the link and sends nothing',async()=>withMail({invitation:{id:invitationId,email:'neu@example.de',role:'player',teamId,token:inviteToken}},async stub=>{
 const response=await clubApi(req('/api/club/invite',{email:'neu@example.de',role:'player',teamId}));
 assert.equal(response.status,200);
 assert.equal((await response.json()).url,origin+'/app?invite='+inviteToken);
 assert.equal(stub.mails.length,0);
 assert.equal(stub.mailLog.size,0);
}));

test('a mail provider failure keeps the invitation and its link',async()=>withMail({invitation:{id:invitationId,email:'neu@example.de',role:'player',teamId,token:inviteToken},failMail:true},async stub=>{
 const response=await clubApi(req('/api/club/invite',{email:'neu@example.de',role:'player',teamId,sendMail:true}));
 assert.equal(response.status,200);
 assert.equal((await response.json()).url,origin+'/app?invite='+inviteToken);
 assert.equal(stub.mails.length,0);
 assert.equal(rows(stub)[0].status,'failed');
}));
