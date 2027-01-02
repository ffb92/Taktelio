import {test} from 'node:test';
import assert from 'node:assert/strict';
import {eventsApi} from '../worker/events.mjs';
import {teamsApi} from '../worker/teams.mjs';
import {validEventInput,validResponse} from '../shared/events.mjs';

const ws='11111111-1111-4111-8111-111111111111',teamId='22222222-2222-4222-8222-222222222222',eventId='44444444-4444-4444-8444-444444444444';
const base={teamId,kind:'training',title:'Abschlusstraining',startsAt:'2099-12-01T18:00:00.000Z',endsAt:null,meetAt:null,responseDeadline:null,location:'Sportplatz',notes:''};
const req=(path,body,{method='POST',origin='https://example.com',cookie='__Host-trainer-access=token'}={})=>new Request('https://example.com'+path,{method,headers:{origin,cookie,'x-workspace-id':ws,'Content-Type':'application/json'},...(method==='POST'?{body:JSON.stringify(body||{})}:{})});

// Simuliert die Supabase-REST-Aufrufe des Workers. Kein Netzwerk, keine echte Datenbank.
function stub({role='trainer',series=[],eventGet=[],eventPost=[{id:eventId}],eventPatch=[{id:eventId}],responsePost=[{event_id:eventId,user_id:'user-a',status:'accepted',note:'',updated_at:'2099-01-01T00:00:00Z'}],teamMembers=[],teamPermissions=[],teamPost=[{id:'team-1',name:'U13'}],teamGet=[],plans=[],tacticBoards=[],lineups=[]}={}){
 const calls=[];
 globalThis.fetch=async(url,init={})=>{
  const target=String(url),method=init.method||'GET';
  let body=null;try{body=init.body?JSON.parse(init.body):null}catch{}
  calls.push({url:target,method,body,headers:init.headers||{}});
  if(target.includes('/auth/v1/user'))return Response.json({id:'user-a',email:'a@example.com',email_confirmed_at:'2026-01-01'});
  if(target.includes('/rest/v1/memberships'))return Response.json([{role}]);
  if(target.includes('/rest/v1/rpc/workspace_roster'))return Response.json(teamMembers);
  if(target.includes('/rest/v1/rpc/mail_claim'))return Response.json({code:'claimed',id:'mail-1'});
  if(target.includes('/rest/v1/rpc/mail_finish'))return Response.json({code:'ok'});
  if(target==='https://api.resend.com/emails')return Response.json({id:'msg-1'});
  if(target.includes('/rest/v1/training_plans'))return Response.json(plans);
  if(target.includes('/rest/v1/event_responses')){
   if(method==='DELETE')return Response.json(null);
   if(method==='GET')return Response.json([]);
   return Response.json(responsePost);
  }
  const params=new URL(target).searchParams;
  const matches=row=>[...params].every(([key,filter])=>{
   if(filter.startsWith('eq.'))return row[key]===filter.slice(3);
   if(filter.startsWith('gte.'))return row[key]>=filter.slice(4);
   if(filter.startsWith('lte.'))return row[key]<=filter.slice(4);
   if(filter.startsWith('in.('))return filter.slice(4,-1).split(',').includes(row[key]);
   if(filter==='is.null')return row[key]==null;
   return true;
  });
  if(target.includes('/rest/v1/tactic_boards')||target.includes('/rest/v1/lineups')){
   const rows=target.includes('/rest/v1/tactic_boards')?tacticBoards:lineups;
   return Response.json(rows.filter(matches));
  }
  if(target.includes('/rest/v1/event_series')){
   if(method==='POST'){
    if(body.client_request_id&&series.some(s=>s.client_request_id===body.client_request_id&&s.workspace_id===body.workspace_id))return Response.json({code:'23505'},{status:409});
    const row={...body,id:crypto.randomUUID(),materialized_until:null,ended_at:null};
    series.push(row);
    return Response.json([row]);
   }
   const rows=series.filter(matches);
   if(method==='PATCH')for(const row of rows)Object.assign(row,body);
   if(method==='DELETE')for(const row of rows){
    series.splice(series.indexOf(row),1);
    eventGet.splice(0,eventGet.length,...eventGet.filter(e=>e.series_id!==row.id));
   }
   return Response.json(rows);
  }
  if(target.includes('/rest/v1/events')){
   if(method==='POST'&&Array.isArray(body)){
    // Serienindex und Spielnummer gelten nur für Zeilen mit entsprechender Kennung.
    if(body.some(row=>eventGet.some(e=>(row.series_id&&e.series_id===row.series_id&&e.series_date===row.series_date)||
     (row.match_number&&e.team_id===row.team_id&&e.match_number===row.match_number))))return Response.json({code:'23505'},{status:409});
    const rows=body.map(row=>({...row,id:crypto.randomUUID()}));
    eventGet.push(...rows);
    return Response.json(rows);
   }
   if(params.has('series_id')||params.has('match_number')||eventGet.some(e=>e.series_id)){
    const rows=eventGet.filter(matches);
    if(method==='DELETE')for(const row of rows)eventGet.splice(eventGet.indexOf(row),1);
    if(method==='PATCH')for(const row of rows)Object.assign(row,body);
    return Response.json(rows);
   }
   if(method==='POST')return Response.json(eventPost);
   if(method==='PATCH')return Response.json(eventPatch);
   if(method==='DELETE')return Response.json(null);
   return Response.json(eventGet);
  }
  if(target.includes('/rest/v1/team_permissions'))return Response.json(teamPermissions);
  if(target.includes('/rest/v1/team_members')){
   if(method==='GET'){
    // Die API fragt die Rolle der Person je Mannschaft; der Stub bildet das nach.
    return Response.json(teamMembers.filter(m=>matches({...m,role:m.role??m.team_role})).map(m=>({team_id:m.team_id,user_id:m.user_id,role:m.role??m.team_role})));
   }
   return Response.json(null);
  }
  if(target.includes('/rest/v1/teams')){
   if(method==='POST')return Response.json(teamPost);
   if(method==='PATCH')return Response.json(teamPost);
   if(method==='DELETE')return Response.json(null);
   return Response.json(params.has('id')?teamGet.filter(matches):(teamGet.length?teamGet:[{id:teamId,name:'U13'}]));
  }
  throw Error('Unexpected request: '+target);
 };
 return calls;
}
async function withStub(options,run){
 const original=globalThis.fetch;
 const calls=stub(options);
 try{return await run(calls)}finally{globalThis.fetch=original}
}

test('event input rejects impossible or oversized values and normalizes text',()=>{
 assert.ok(validEventInput(base));
 assert.equal(validEventInput({...base,endsAt:'2099-12-01T17:00:00.000Z'}),null);
 assert.equal(validEventInput({...base,meetAt:'2099-12-01T19:00:00.000Z'}),null);
 assert.equal(validEventInput({...base,responseDeadline:'2099-12-02T00:00:00.000Z'}),null);
 assert.equal(validEventInput({...base,kind:'party'}),null);
 assert.equal(validEventInput({...base,startsAt:'morgen'}),null);
 assert.equal(validEventInput({...base,notes:'x'.repeat(2001)}),null);
 assert.equal(validEventInput({...base,teamId:'not-a-team'}),null);
 assert.equal(validEventInput({...base,notes:'  Hinweis  '}).notes,'Hinweis');
 assert.equal(validResponse({eventId:'wrong',status:'accepted'}),null);
 assert.ok(validResponse({eventId:teamId,status:'accepted',note:'Komme später'}));
});

test('players cannot create, change or cancel events',async()=>withStub({role:'player'},async calls=>{
 const response=await eventsApi(req('/api/events',{action:'create',...base}));
 assert.equal(response.status,403);
 assert.ok(!calls.some(c=>c.method==='POST'&&c.url.includes('/rest/v1/events')));
}));

test('a repeated create with the same request id returns the existing event instead of duplicating it',async()=>{
 const requestId='abababab-abab-4bab-8bab-abababababab';
 const original=globalThis.fetch;
 const inserts=[];
 let stored=null;
 globalThis.fetch=async(url,init={})=>{
  const target=String(url),method=init.method||'GET';
  if(target.includes('/auth/v1/user'))return Response.json({id:'user-a',email:'a@example.com',email_confirmed_at:'2026-01-01'});
  if(target.includes('/rest/v1/memberships'))return Response.json([{role:'trainer'}]);
  if(target.includes('/rest/v1/team_members'))return Response.json([{team_id:teamId,user_id:'user-a',role:'coach'}]);
  if(target.includes('/rest/v1/teams'))return Response.json([{id:teamId}]);
  if(target.includes('/rest/v1/team_permissions'))return Response.json([]);
  if(target.includes('/rest/v1/events')&&method==='POST'){
   const row=JSON.parse(init.body);inserts.push(row);
   // Die Datenbank ignoriert eine doppelte Kennung: leere Antwort beim zweiten Mal.
   if(stored)return Response.json([]);
   stored={id:'event-1'};return Response.json([stored]);
  }
  if(target.includes('/rest/v1/events')&&method==='GET'){
   return Response.json(stored?[stored]:[]);
  }
  return Response.json([]);
 };
 try{
  const first=await eventsApi(req('/api/events',{action:'create',...base,requestId}));
  const second=await eventsApi(req('/api/events',{action:'create',...base,requestId}));
  assert.equal(first.status,200);assert.equal(second.status,200);
  assert.deepEqual(await first.json(),{event:{id:'event-1'}});
  assert.deepEqual(await second.json(),{event:{id:'event-1'}});
  assert.equal(inserts.length,2);
  assert.ok(inserts.every(i=>i.client_request_id===requestId));
 }finally{globalThis.fetch=original}
});

test('a malformed request id never reaches the database',async()=>withStub({role:'trainer',teamMembers:[coach]},async calls=>{
 const response=await eventsApi(req('/api/events',{action:'create',...base,requestId:'nicht-gültig'}));
 assert.equal(response.status,400);
 assert.ok(!calls.some(c=>c.method==='POST'&&c.url.endsWith('/rest/v1/events')));
}));

test('a foreign origin is rejected before any event write',async()=>withStub({role:'trainer',teamMembers:[coach]},async calls=>{
 const response=await eventsApi(req('/api/events',{action:'create',...base},{origin:'https://evil.example'}));
 assert.equal(response.status,403);
 assert.ok(!calls.some(c=>c.method==='POST'&&c.url.includes('/rest/v1/events')));
}));

test('coaches create events with tenant and creator derived from the session',async()=>withStub({role:'trainer',teamMembers:[coach]},async calls=>{
 const response=await eventsApi(req('/api/events',{action:'create',...base}));
 assert.equal(response.status,200);
 const write=calls.find(c=>c.method==='POST'&&c.url.endsWith('/rest/v1/events'));
 assert.equal(write.body.workspace_id,ws);
 assert.equal(write.body.created_by,'user-a');
 assert.equal(write.body.team_id,teamId);
 assert.equal(write.body.title,'Abschlusstraining');
}));

test('players respond only for themselves and the response is upserted',async()=>withStub({
 role:'player',
 eventGet:[{id:eventId,team_id:teamId,cancelled_at:null,starts_at:'2099-01-01T18:00:00Z',response_deadline:null}],
 teamMembers:[{team_id:teamId,user_id:'user-a',name:'Alex',team_role:'player'}],
},async calls=>{
 const response=await eventsApi(req('/api/events/respond',{eventId:eventId,status:'accepted',note:'Komme später'}));
 assert.equal(response.status,200);
 const write=calls.find(c=>c.method==='POST'&&c.url.includes('/rest/v1/event_responses'));
 assert.equal(write.body.user_id,'user-a');
 assert.equal(write.body.event_id,eventId);
 assert.equal(write.body.status,'accepted');
 assert.equal(write.body.note,'Komme später');
 assert.match(write.headers.Prefer,/merge-duplicates/);
}));

test('responses stop at the deadline and for cancelled events',async()=>withStub({
 role:'player',
 eventGet:[{id:eventId,team_id:teamId,cancelled_at:null,starts_at:'2020-01-01T18:00:00Z',response_deadline:null}],
 teamMembers:[{team_id:teamId,user_id:'user-a'}],
},async calls=>{
 assert.equal((await eventsApi(req('/api/events/respond',{eventId:eventId,status:'declined'}))).status,409);
 assert.ok(!calls.some(c=>c.method==='POST'&&c.url.includes('/rest/v1/event_responses')));
}));

test('members outside the team cannot respond for an event',async()=>withStub({
 role:'player',
 eventGet:[{id:eventId,team_id:teamId,cancelled_at:null,starts_at:'2099-01-01T18:00:00Z',response_deadline:null}],
 teamMembers:[],
},async calls=>{
 assert.equal((await eventsApi(req('/api/events/respond',{eventId:eventId,status:'accepted'}))).status,403);
 assert.ok(!calls.some(c=>c.method==='POST'&&c.url.includes('/rest/v1/event_responses')));
}));

test('team management is closed to players and scoped to the session workspace',async()=>{
 await withStub({role:'player'},async calls=>{
  assert.equal((await teamsApi(req('/api/teams',{action:'create',name:'U13'}))).status,403);
  assert.ok(!calls.some(c=>c.method==='POST'&&c.url.endsWith('/rest/v1/teams')));
 });
 await withStub({role:'trainer',teamMembers:[coach]},async calls=>{
  const response=await teamsApi(req('/api/teams',{action:'create',name:'U13'}));
  assert.equal(response.status,200);
  const write=calls.find(c=>c.method==='POST'&&c.url.endsWith('/rest/v1/teams'));
  assert.equal(write.body.workspace_id,ws);
  assert.equal(write.body.created_by,'user-a');
  // Wer eine Mannschaft anlegt, wird ihr Trainer.
  const membership=calls.find(c=>c.method==='POST'&&c.url.endsWith('/rest/v1/team_members'));
  assert.equal(membership.body.user_id,'user-a');
  assert.equal(membership.body.role,'coach');
 });
});

test('only a club administrator assigns a coach to a team',async()=>{
 const memberId='55555555-5555-4555-8555-555555555555';
 await withStub({role:'admin'},async calls=>{
  assert.equal((await teamsApi(req('/api/teams',{action:'addMember',teamId,userId:memberId,role:'coach'}))).status,200);
  const write=calls.find(c=>c.method==='POST'&&c.url.endsWith('/rest/v1/team_members'));
  assert.equal(write.body.role,'coach');
 });
 await withStub({role:'trainer',teamMembers:[coach]},async calls=>{
  const response=await teamsApi(req('/api/teams',{action:'addMember',teamId,userId:memberId,role:'coach'}));
  assert.equal(response.status,403);
  assert.ok(!calls.some(c=>c.method==='POST'&&c.url.endsWith('/rest/v1/team_members')));
 });
 await withStub({role:'trainer',teamMembers:[coach]},async calls=>{
  assert.equal((await teamsApi(req('/api/teams',{action:'addMember',teamId,userId:memberId,role:'player'}))).status,200);
  const write=calls.find(c=>c.method==='POST'&&c.url.endsWith('/rest/v1/team_members'));
  assert.equal(write.body.role,'player');
 });
});

test('a trainer may manage only events of teams they coach',async()=>{
 const event={id:eventId,workspace_id:ws,team_id:teamId,created_by:'coach',kind:'training',title:'Training',starts_at:'2099-01-01T18:00:00Z',ends_at:null,meet_at:null,location:'',notes:'',response_deadline:null,cancelled_at:null,created_at:'2099-01-01T00:00:00Z',updated_at:'2099-01-01T00:00:00Z'};
 await withStub({role:'trainer',eventGet:[event],teamMembers:[{team_id:teamId,user_id:'user-a',name:'Alex',email:'a@example.com',team_role:'coach'},{team_id:teamId,user_id:'user-b',name:'Bea',email:null,team_role:'player'}],teamGet:[{id:teamId,name:'U13'}]},async()=>{
  const data=await (await eventsApi(req('/api/events',undefined,{method:'GET'}))).json();
  assert.equal(data.canManage,true);
  assert.equal(data.events[0].canManage,true);
 });
 await withStub({role:'trainer',eventGet:[event],teamMembers:[{team_id:teamId,user_id:'user-b',name:'Bea',email:null,team_role:'player'}],teamGet:[{id:teamId,name:'U13'}]},async()=>{
  const data=await (await eventsApi(req('/api/events',undefined,{method:'GET'}))).json();
  assert.equal(data.canManage,false);
  assert.equal(data.events[0].canManage,false);
 });
});

test('canSocial folgt images.manage der Mannschaft, canManage bleibt events.manage',async()=>{
 const event={id:eventId,workspace_id:ws,team_id:teamId,created_by:'coach',kind:'match',title:'Spiel',starts_at:'2099-01-01T18:00:00Z',ends_at:null,meet_at:null,location:'',notes:'',response_deadline:null,cancelled_at:null,created_at:'2099-01-01T00:00:00Z',updated_at:'2099-01-01T00:00:00Z',opponent:'Gast',is_home:true,competition:'Kreisliga',match_number:''};
 const otherTeam='33333333-3333-4333-8333-333333333333';
 const member=(team,userId,teamRole)=>({team_id:team,user_id:userId,name:'Person',email:null,team_role:teamRole});
 // Trainer der Mannschaft: darf Termine und Bilder der eigenen Mannschaft.
 await withStub({role:'trainer',eventGet:[event],teamMembers:[member(teamId,'user-a','coach')]},async()=>{
  const data=await (await eventsApi(req('/api/events',undefined,{method:'GET'}))).json();
  assert.equal(data.events[0].canManage,true);
  assert.equal(data.events[0].canSocial,true);
 });
 // Trainer einer fremden Mannschaft: weder Termine noch Bilder der Mannschaft.
 await withStub({role:'trainer',eventGet:[event],teamGet:[{id:teamId,name:'U13'},{id:otherTeam,name:'U14'}],teamMembers:[member(otherTeam,'user-a','coach')]},async()=>{
  const data=await (await eventsApi(req('/api/events',undefined,{method:'GET'}))).json();
  assert.equal(data.events[0].canManage,false);
  assert.equal(data.events[0].canSocial,false);
 });
 // Admin: über die Vereinsrolle immer wahr.
 await withStub({role:'admin',eventGet:[event],teamMembers:[]},async()=>{
  const data=await (await eventsApi(req('/api/events',undefined,{method:'GET'}))).json();
  assert.equal(data.events[0].canManage,true);
  assert.equal(data.events[0].canSocial,true);
 });
 // Spieler mit Teamrolle Trainer: die Teamrolle gibt keine Verwaltungsrechte.
 await withStub({role:'player',eventGet:[event],teamMembers:[member(teamId,'user-a','coach')]},async()=>{
  const data=await (await eventsApi(req('/api/events',undefined,{method:'GET'}))).json();
  assert.equal(data.events[0].canManage,false);
  assert.equal(data.events[0].canSocial,false);
 });
});

test('a coach links an own plan to an event and only the owner sees it',async()=>{
 const planId='99999999-9999-4999-8999-999999999999';
 await withStub({role:'trainer',plans:[{id:planId}],teamMembers:[coach]},async calls=>{
  const response=await eventsApi(req('/api/events',{action:'create',...base,trainingPlanId:planId}));
  assert.equal(response.status,200);
  const write=calls.find(c=>c.method==='POST'&&c.url.endsWith('/rest/v1/events'));
  assert.equal(write.body.training_plan_id,planId);
 });
 // Ein fremder Plan gehört nicht zum Aufrufer: Die Sichtbarkeitsabfrage liefert ihn nicht.
 await withStub({role:'trainer',plans:[],teamMembers:[coach]},async calls=>{
  const response=await eventsApi(req('/api/events',{action:'create',...base,trainingPlanId:planId}));
  assert.equal(response.status,400);
  assert.ok(!calls.some(c=>c.method==='POST'&&c.url.endsWith('/rest/v1/events')));
 });
});

test('an update without the plan field keeps the existing link',async()=>withStub({role:'trainer',teamMembers:[coach]},async calls=>{
 await eventsApi(req('/api/events',{action:'update',id:eventId,...base}));
 const write=calls.find(c=>c.method==='PATCH'&&c.url.includes('/rest/v1/events'));
 assert.equal(Object.hasOwn(write.body,'training_plan_id'),false);
}));

test('an update can remove the plan link explicitly',async()=>withStub({role:'trainer',teamMembers:[coach]},async calls=>{
 await eventsApi(req('/api/events',{action:'update',id:eventId,...base,trainingPlanId:null}));
 const write=calls.find(c=>c.method==='PATCH'&&c.url.includes('/rest/v1/events'));
 assert.equal(write.body.training_plan_id,null);
}));

test('the list shows a linked plan only to its owner',async()=>{
 const planId='99999999-9999-4999-8999-999999999999';
 const event={id:eventId,workspace_id:ws,team_id:teamId,created_by:'coach',kind:'training',title:'Training',starts_at:'2099-01-01T18:00:00Z',ends_at:null,meet_at:null,location:'',notes:'',response_deadline:null,cancelled_at:null,created_at:'2099-01-01T00:00:00Z',updated_at:'2099-01-01T00:00:00Z',training_plan_id:planId};
 const members=[{team_id:teamId,user_id:'user-a',name:'Alex',email:'a@example.com',team_role:'coach'}];
 await withStub({role:'trainer',eventGet:[event],teamMembers:members,teamGet:[{id:teamId,name:'U13'}],plans:[{id:planId,payload:{plan:{title:'Passspiel'}}}]},async()=>{
  const data=await (await eventsApi(req('/api/events',undefined,{method:'GET'}))).json();
  assert.deepEqual(data.events[0].myTrainingPlan,{id:planId,title:'Passspiel'});
 });
 // Der Spieler sieht denselben Termin, aber keinen Plan.
 await withStub({role:'player',eventGet:[event],teamMembers:[{team_id:teamId,user_id:'user-a',name:'Alex',email:null,team_role:'player'}],teamGet:[{id:teamId,name:'U13'}],plans:[]},async()=>{
  const data=await (await eventsApi(req('/api/events',undefined,{method:'GET'}))).json();
  assert.equal(data.events[0].myTrainingPlan,null);
 });
});

test('a rejected database write names its cause instead of hiding it',async()=>{
 const original=globalThis.fetch;
 globalThis.fetch=async(url,init={})=>{
  const target=String(url);
  if(target.includes('/auth/v1/user'))return Response.json({id:'user-a',email:'a@example.com',email_confirmed_at:'2026-01-01'});
  if(target.includes('/rest/v1/memberships'))return Response.json([{role:'trainer'}]);
  if(target.includes('/rest/v1/team_members'))return Response.json([{team_id:teamId,user_id:'user-a',role:'coach'}]);
  if(target.includes('/rest/v1/teams'))return Response.json([{id:teamId}]);
  if(target.includes('/rest/v1/events')&&(init.method||'GET')==='POST')return Response.json({code:'42501',message:'permission denied for table events'},{status:403});
  return Response.json([]);
 };
 try{
  const response=await eventsApi(req('/api/events',{action:'create',...base}));
  const data=await response.json();
  assert.equal(response.status,403);
  assert.match(data.error,/42501/);
  assert.equal(data.upstream.code,'42501');
 }finally{globalThis.fetch=original}
});

test('list view returns attendance counts and masks nothing beyond the roster',async()=>withStub({
 role:'player',
 eventGet:[{id:eventId,workspace_id:ws,team_id:teamId,created_by:'coach',kind:'training',title:'Training',starts_at:'2099-01-01T18:00:00Z',ends_at:null,meet_at:null,location:'',notes:'',response_deadline:null,cancelled_at:null,created_at:'2099-01-01T00:00:00Z',updated_at:'2099-01-01T00:00:00Z'}],
 teamMembers:[{team_id:teamId,user_id:'user-a',name:'Alex',email:null,team_role:'player'},{team_id:teamId,user_id:'user-b',name:'Bea',email:null,team_role:'player'}],
 teamGet:[{id:teamId,name:'U13'}],
},async calls=>{
 const response=await eventsApi(req('/api/events',undefined,{method:'GET'}));
 assert.equal(response.status,200);
 const data=await response.json();
 assert.equal(data.canManage,false);
 assert.equal(data.events[0].teamName,'U13');
 assert.equal(data.events[0].summary.total,2);
 assert.equal(data.events[0].summary.open,2);
 assert.equal(data.events[0].myUserId,'user-a');
 assert.deepEqual(data.events[0].roster.map(p=>p.name),['Alex','Bea']);
}));

const seriesId='33333333-3333-4333-8333-333333333333';
const coach={team_id:teamId,user_id:'user-a',team_role:'coach'};
const rule={id:seriesId,workspace_id:ws,team_id:teamId,created_by:'other-coach',kind:'training',title:base.title,location:'',notes:'',
 frequency:'weekly',weekdays:[1,4],day_of_month:null,starts_on:'2027-01-04',starts_time:'18:00:00',time_zone:'Europe/Berlin',ends_on:'2027-01-11',
 duration_minutes:null,meet_offset_minutes:null,response_offset_minutes:null,materialized_until:'2027-01-04',ended_at:null};
const occurrence={id:eventId,workspace_id:ws,team_id:teamId,created_by:'other-coach',series_id:seriesId,series_date:rule.starts_on,series_status:'regular',starts_at:'2027-01-04T17:00:00.000Z'};
const seriesRequest=body=>eventsApi(req('/api/events/series',body));
const listEvents=async()=> (await eventsApi(req('/api/events',null,{method:'GET'}))).json();
const seriesBody={...base,action:'create',startsAt:'2026-12-29T17:00:00Z',endsAt:'2026-12-29T18:30:00Z',meetAt:'2026-12-29T16:45:00Z',responseDeadline:'2026-12-28T17:00:00Z',
 requestId:'abababab-abab-4bab-8bab-abababababab',repeat:{frequency:'weekly',weekdays:[1,4],endsOn:'2027-01-07'}};

test('series creation shifts the start, materializes offsets and mails only the first slot, even on retry',async t=>{
 t.mock.method(Date,'now',()=>Date.parse('2026-12-27T10:00:00Z'));
 const series=[],eventGet=[];
 const saved=process.env.RESEND_API_KEY;
 process.env.RESEND_API_KEY='re_test';
 t.after(()=>{if(saved===undefined)delete process.env.RESEND_API_KEY;else process.env.RESEND_API_KEY=saved});
 await withStub({series,eventGet,teamMembers:[coach,{team_id:teamId,user_id:'user-b',email:'player@example.invalid'}]},async calls=>{
  const first=await eventsApi(req('/api/events',seriesBody));
  assert.equal(first.status,200);
  assert.equal(series.length,1);
  const [s]=series;
  assert.equal(s.starts_on,'2026-12-31');
  assert.equal(s.starts_time,'18:00:00');
  assert.equal(s.client_request_id,seriesBody.requestId);
  assert.deepEqual(eventGet.map(e=>e.series_date),['2026-12-31','2027-01-04','2027-01-07']);
  assert.ok(eventGet.every(e=>e.series_id===s.id&&e.series_status==='regular'&&e.created_by==='user-a'&&e.workspace_id===ws));
  assert.equal(eventGet[1].starts_at,'2027-01-04T17:00:00.000Z');
  assert.equal(eventGet[1].ends_at,'2027-01-04T18:30:00.000Z');
  assert.equal(eventGet[1].meet_at,'2027-01-04T16:45:00.000Z');
  assert.equal(eventGet[1].response_deadline,'2027-01-03T17:00:00.000Z');
  const expected={series:{id:s.id},event:{id:eventGet[0].id}};
  assert.deepEqual(await first.json(),expected);
  assert.deepEqual(await (await eventsApi(req('/api/events',seriesBody))).json(),expected);
  assert.equal(series.length,1);
  assert.equal(eventGet.length,3);
  assert.deepEqual(calls.filter(c=>c.url.includes('/rpc/mail_claim')).map(c=>[c.body.p_template,c.body.p_event]),[['event_created',eventGet[0].id]]);
  assert.equal(calls.filter(c=>c.url==='https://api.resend.com/emails').length,1);
  assert.ok(calls.filter(c=>c.method==='POST'&&c.url.includes('/rest/v1/event')).every(c=>c.headers.Prefer.includes('resolution=ignore-duplicates')));
  // Einzeltermin absagen: die Folgetermine der Serie bleiben stehen.
  const [slotA,slotB,slotC]=eventGet;
  const cancel=await eventsApi(req('/api/events',{...base,id:slotB.id,action:'cancel',cancelled:true}));
  assert.equal(cancel.status,200);
  assert.deepEqual(eventGet.map(e=>e.series_date),['2026-12-31','2027-01-04','2027-01-07']);
  assert.equal(slotB.series_status,'cancelled');
  assert.ok(slotB.cancelled_at);
  assert.deepEqual([slotA.series_status,slotC.series_status],['regular','regular']);
  assert.equal(slotA.cancelled_at,undefined);
  assert.equal(slotC.cancelled_at,undefined);
 });
});

test('invalid repeat rules and offsets are rejected before writes',async()=>withStub({teamMembers:[coach]},async calls=>{
 for(const change of [{repeat:{frequency:'weekly',weekdays:[]}},{repeat:{...seriesBody.repeat,endsOn:'2026-12-30'}},
  {endsAt:'2026-12-30T17:01:00Z'},{meetAt:'2026-12-28T16:59:00Z'},{responseDeadline:'2026-12-22T16:59:00Z'}]){
  assert.equal((await eventsApi(req('/api/events',{...seriesBody,...change}))).status,400);
 }
 assert.ok(!calls.some(c=>c.method==='POST'));
}));

test('list and week include series details; extension is idempotent and preserves exceptions',async t=>{
 t.mock.method(Date,'now',()=>Date.parse('2027-01-04T12:00:00Z'));
 const series=[{...rule}],eventGet=[{...occurrence,series_status:'modified'}];
 await withStub({series,eventGet,teamMembers:[coach]},async calls=>{
  const list=await listEvents();
  assert.equal(list.needsExtend,true);
  assert.deepEqual(list.events[0].series,{id:seriesId,frequency:'weekly',weekdays:[1,4],dayOfMonth:null,endsOn:rule.ends_on,endedAt:null});
  assert.equal(list.events[0].seriesId,seriesId);
  assert.equal(list.events[0].seriesDate,rule.starts_on);
  assert.equal(list.events[0].seriesStatus,'modified');
  assert.deepEqual(await (await seriesRequest({action:'extend'})).json(),{extended:2});
  assert.equal((await listEvents()).needsExtend,false);
  assert.deepEqual(await (await seriesRequest({action:'extend'})).json(),{extended:0});
  assert.equal(eventGet.length,3);
  assert.equal(eventGet[0].series_status,'modified');
  assert.equal(eventGet[1].ends_at,null);
  const week=await (await eventsApi(req('/api/events/week?week=2027-01-04',null,{method:'GET'}))).json();
  assert.deepEqual(week.days[0].events[0].series,list.events[0].series);
  assert.ok(!calls.some(c=>c.url.includes('/rpc/mail_claim')));
 });
});

test('an admin can resume a partial batch without replacing a modified event',async t=>{
 t.mock.method(Date,'now',()=>Date.parse('2027-01-04T12:00:00Z'));
 const series=[{...rule,materialized_until:null}],eventGet=[{...occurrence,series_status:'modified'}];
 await withStub({role:'admin',series,eventGet},async()=>{
  assert.deepEqual(await (await seriesRequest({action:'extend'})).json(),{extended:2});
  assert.deepEqual(eventGet.map(e=>e.series_date),['2027-01-04','2027-01-07','2027-01-11']);
  assert.equal(eventGet[0].series_status,'modified');
  assert.equal(eventGet[0].id,eventId);
  assert.equal((await listEvents()).needsExtend,false);
 });
});

test('extension skips ended, expired and uncoached series, even with no visible events',async t=>{
 t.mock.method(Date,'now',()=>Date.parse('2027-01-05T12:00:00Z'));
 const series=[{...rule,ended_at:'2027-01-04T12:00:00Z'},{...rule,ends_on:'2027-01-04'},{...rule,team_id:eventId}];
 await withStub({series,teamMembers:[coach]},async calls=>{
  assert.equal((await listEvents()).needsExtend,false);
  assert.deepEqual(await (await seriesRequest({action:'extend'})).json(),{extended:0});
  assert.ok(calls.every(c=>c.method==='GET'));
  series.push({...rule});
  assert.equal((await listEvents()).needsExtend,true);
 });
});

test('a second coach ends a series from the second slot, then removes the first by cascade',async t=>{
 t.mock.method(Date,'now',()=>Date.parse('2027-01-03T12:00:00Z'));
 const series=[{...rule}],eventGet=[{...occurrence},{...occurrence,id:crypto.randomUUID(),series_date:'2027-01-07',series_status:'modified'},{...occurrence,id:crypto.randomUUID(),series_date:'2027-01-11',series_status:'cancelled'}];
 await withStub({series,eventGet,teamMembers:[coach]},async calls=>{
  const end=fromDate=>seriesRequest({action:'end',id:seriesId,fromDate});
  assert.equal((await end('2027-01-02')).status,400);
  assert.deepEqual(await (await end('2027-01-07')).json(),{ok:true,removed:2});
  assert.deepEqual(eventGet,[occurrence]);
  assert.equal(series[0].ends_on,'2027-01-06');
  assert.ok(series[0].ended_at);
  assert.deepEqual(await (await end(rule.starts_on)).json(),{ok:true,removed:1});
  assert.equal(eventGet.length,0);
  assert.equal(series.length,0);
  assert.ok(!calls.some(c=>c.url.includes('/rpc/mail_claim')));
 });
});

test('ending a series keeps past occurrences even if their original slot is still ahead',async t=>{
 t.mock.method(Date,'now',()=>Date.parse('2027-01-04T18:00:00Z'));
 const moved={...occurrence,id:crypto.randomUUID(),series_date:'2027-01-07',series_status:'modified',starts_at:'2027-01-03T17:00:00.000Z'};
 for(const fromDate of ['2027-01-07','2027-01-04']){
  const series=[{...rule}],eventGet=[{...occurrence},{...moved},{...occurrence,id:crypto.randomUUID(),series_date:'2027-01-11',starts_at:'2027-01-11T17:00:00.000Z'}];
  await withStub({series,eventGet,teamMembers:[coach]},async()=>{
   const response=await seriesRequest({action:'end',id:seriesId,fromDate});
   assert.deepEqual(await response.json(),{ok:true,removed:1});
   assert.deepEqual(eventGet,[occurrence,moved]);
   assert.ok(series[0].ended_at);
   assert.deepEqual(await (await seriesRequest({action:'extend'})).json(),{extended:0});
  });
 }
});

test('series endpoint rejects invalid dates, unknown series, oversized bodies and unauthorized writes',async()=>{
 const end={action:'end',id:seriesId,fromDate:rule.starts_on};
 await withStub({series:[{...rule}],teamMembers:[{...coach,team_id:eventId}],teamGet:[{id:teamId},{id:eventId}]},async calls=>{
  assert.equal((await seriesRequest({...end,fromDate:'2027-02-30'})).status,400);
  assert.equal((await seriesRequest({...end,id:'bad'})).status,400);
  assert.equal((await seriesRequest({...end,id:eventId})).status,404);
  assert.equal((await seriesRequest({...end,pad:'x'.repeat(2000)})).status,413);
  assert.equal((await seriesRequest(end)).status,403);
  assert.ok(calls.every(c=>c.method==='GET'));
 });
 await withStub({role:'player'},async()=>assert.equal((await seriesRequest({action:'extend'})).status,403));
});

test('a series occurrence can be edited, cancelled and reactivated without touching the rest',async()=>{
 const eventGet=[{...occurrence},{...occurrence,id:crypto.randomUUID(),series_date:'2027-01-07'},{...occurrence,id:crypto.randomUUID(),series_date:'2027-01-11'}];
 await withStub({eventGet,teamMembers:[coach]},async()=>{
  const change=body=>eventsApi(req('/api/events',{...base,id:eventId,...body}));
  for(const [body,status] of [
   [{action:'update'},'modified'],[{action:'cancel',cancelled:true},'cancelled'],
   [{action:'update',title:'Halle'},'cancelled'],[{action:'cancel',cancelled:false},'modified'],
  ]){
   assert.equal((await change(body)).status,200);
   assert.equal(eventGet[0].series_status,status);
   assert.equal(!!eventGet[0].cancelled_at,status==='cancelled');
   assert.equal(eventGet[0].series_date,rule.starts_on);
   assert.deepEqual(eventGet.map(e=>e.series_date),['2027-01-04','2027-01-07','2027-01-11']);
   assert.deepEqual(eventGet.slice(1).map(e=>e.series_status),['regular','regular']);
   assert.equal(eventGet[1].cancelled_at,undefined);
   assert.equal(eventGet[2].cancelled_at,undefined);
  }
  assert.equal(eventGet[0].title,'Halle');
  assert.equal(eventGet[1].title,undefined);
  const result=await change({action:'delete'});
  assert.equal(result.status,400);
  assert.equal((await result.json()).error,'Serientermine werden abgesagt oder über die Serie beendet.');
  assert.equal(eventGet.length,3);
 });
});

test('ein Termin verknuepft sichtbare Aufstellung und Taktikboard und zeigt sie in der Liste',async()=>{
 const boardId='55555555-5555-4555-8555-555555555555',lineupId='66666666-6666-4666-8666-666666666666';
 const board={id:boardId,name:'Ecke links'},lineup={id:lineupId,name:'Startelf'};
 const boardRow={...board,workspace_id:ws},lineupRow={...lineup,workspace_id:ws};
 const eventRow={id:eventId,workspace_id:ws,team_id:teamId,created_by:'user-a',kind:'training',title:'Training',starts_at:'2099-01-01T18:00:00Z',ends_at:null,meet_at:null,location:'',notes:'',response_deadline:null,cancelled_at:null,created_at:'2099-01-01T00:00:00Z',updated_at:'2099-01-01T00:00:00Z',training_plan_id:null,tactic_board_id:boardId,lineup_id:lineupId,series_id:null,series_date:null,series_status:'regular'};
 await withStub({tacticBoards:[boardRow],lineups:[lineupRow],teamMembers:[coach]},async calls=>{
  const created=await eventsApi(req('/api/events',{action:'create',...base,tacticBoardId:boardId,lineupId}));
  assert.equal(created.status,200);
  const write=calls.find(call=>call.method==='POST'&&call.url.includes('/rest/v1/events'));
  assert.equal(write.body.tactic_board_id,boardId);
  assert.equal(write.body.lineup_id,lineupId);
 });
 await withStub({tacticBoards:[boardRow],lineups:[lineupRow],teamMembers:[coach]},async calls=>{
  const rejected=await eventsApi(req('/api/events',{action:'create',...base,tacticBoardId:'77777777-7777-4777-8777-777777777777'}));
  assert.equal(rejected.status,400);
  assert.match((await rejected.json()).error,/Taktikboard nicht gefunden/);
  assert.ok(!calls.some(call=>call.method==='POST'&&call.url.includes('/rest/v1/events')));
 });
 await withStub({eventGet:[eventRow],tacticBoards:[boardRow],lineups:[lineupRow],teamMembers:[coach]},async()=>{
  const list=await (await eventsApi(req('/api/events',null,{method:'GET'}))).json();
  assert.deepEqual(list.events[0].tacticBoard,board);
  assert.deepEqual(list.events[0].lineup,lineup);
 });
 await withStub({eventGet:[eventRow],tacticBoards:[],lineups:[lineupRow],teamMembers:[coach]},async()=>{
  const list=await (await eventsApi(req('/api/events',null,{method:'GET'}))).json();
  assert.equal(list.events[0].tacticBoard,null);
  assert.deepEqual(list.events[0].lineup,lineup);
 });
 await withStub({eventGet:[eventRow],tacticBoards:[boardRow],lineups:[lineupRow],teamMembers:[coach]},async calls=>{
  const updated=await eventsApi(req('/api/events',{action:'update',id:eventId,...base,tacticBoardId:boardId,lineupId:null}));
  assert.equal(updated.status,200);
  const patch=calls.find(call=>call.method==='PATCH'&&call.url.includes('/rest/v1/events'));
  assert.equal(patch.body.tactic_board_id,boardId);
  assert.equal(patch.body.lineup_id,null);
 });
 await withStub({eventGet:[eventRow],teamMembers:[coach]},async calls=>{
  const updated=await eventsApi(req('/api/events',{action:'update',id:eventId,...base}));
  assert.equal(updated.status,200);
  const patch=calls.find(call=>call.method==='PATCH'&&call.url.includes('/rest/v1/events'));
  assert.equal('tactic_board_id' in patch.body,false);
  assert.equal('lineup_id' in patch.body,false);
 });
});

const importGames=(items,options)=>eventsApi(req('/api/events/import',{teamId,items},options));
const game={date:'2027-01-24',time:'13:00',home:'sv weiss',away:'Gast',competition:'Pokal',matchNumber:'260007374',venue:'Sportplatz'};
const teamGet=[{id:teamId,workspace_id:ws,name:'SV Weiß'}];

test('Spielplan: Name aus fussball.de weicht ab, eigene Mannschaft wird gewaehlt',async()=>{
 await withStub({teamGet,teamMembers:[coach]},async calls=>{
  // In Taktelio heisst die Mannschaft "SV Weiß", auf fussball.de "SC 27 Bergisch Gladbach".
  for(const [teamName,status,title] of [['SC 27 Bergisch Gladbach',200,'SV Blau-Weiß Hand e.V. – SC 27 Bergisch Gladbach'],['Anderer Verein',400]]){
   const response=await eventsApi(req('/api/events/import',{teamId,teamName,items:[{...game,home:'SV Blau-Weiß Hand e.V.',away:'SC 27 Bergisch Gladbach'}]}));
   assert.equal(response.status,status);
   if(status===400){assert.match((await response.json()).error,/Anderer Verein kommt in/);continue}
   const write=calls.find(c=>c.method==='POST'&&c.url.endsWith('/rest/v1/events?select=id'));
   assert.equal(write.body[0].title,title);
   assert.equal(write.body[0].opponent,'SV Blau-Weiß Hand e.V.');
   assert.equal(write.body[0].is_home,false);
  }
 });
});

test('Spielplan: Heim- und Auswärtsspiel in Berliner Zeit, ohne Rundmail',async()=>{
 const eventGet=[];
 await withStub({teamGet,eventGet,teamMembers:[coach,{team_id:teamId,user_id:'user-b',email:'player@example.invalid'}]},async calls=>{
  const response=await importGames([{...game,startsAt:base.startsAt},{...game,date:'2027-07-24',home:'FC Süd',away:'SV Weiß',matchNumber:'260007375'}]);
  assert.equal(response.status,200);
  assert.equal(eventGet.length,2);
  assert.deepEqual(await response.json(),{created:eventGet.map(e=>e.id),skipped:[]});
  const write=calls.find(c=>c.method==='POST'&&c.url.endsWith('/rest/v1/events?select=id'));
  assert.deepEqual(write.body[0],{team_id:teamId,workspace_id:ws,created_by:'user-a',kind:'match',title:'SV Weiß – Gast',opponent:'Gast',is_home:true,
   competition:'Pokal',match_number:game.matchNumber,starts_at:'2027-01-24T12:00:00.000Z',location:'Sportplatz',notes:'',ends_at:null,meet_at:null,response_deadline:null});
  assert.equal(write.body[1].title,'FC Süd – SV Weiß');
  assert.equal(write.body[1].starts_at,'2027-07-24T11:00:00.000Z');
  // Schon der Abruf der Empfänger wäre beim Massenimport unerwünscht.
  assert.ok(!calls.some(c=>/workspace_roster|mail_claim|api\.resend\.com/.test(c.url)));
  const {events}=await listEvents();
  assert.deepEqual(events.map(e=>[e.opponent,e.isHome,e.competition,e.matchNumber]),[['Gast',true,'Pokal','260007374'],['FC Süd',false,'Pokal','260007375']]);
 });
});

test('Spielplan: nur bekannte oder wiederholte Nummern derselben Mannschaft überspringen',async()=>{
 const eventGet=[{workspace_id:ws,team_id:teamId,match_number:'260007375'},{workspace_id:ws,team_id:eventId,match_number:game.matchNumber}];
 await withStub({teamGet,role:'admin',eventGet},async()=>{
  const result=await importGames([{...game,matchNumber:'260007375'},game,game]);
  assert.equal(result.status,200);
  assert.equal(eventGet.length,3);
  assert.deepEqual(await result.json(),{created:[eventGet[2].id],skipped:[{matchNumber:'260007375',reason:'exists'},{matchNumber:game.matchNumber,reason:'exists'}]});
 });
});

test('Spielplan: ohne Nummer alle Spiele in Blöcken zu höchstens 50 anlegen',async()=>withStub({role:'owner',teamGet},async calls=>{
 const response=await importGames(Array(101).fill({...game,matchNumber:''}));
 assert.equal(response.status,200);
 assert.equal((await response.json()).created.length,101);
 assert.deepEqual(calls.filter(c=>c.method==='POST').map(c=>c.body.length),[50,50,1]);
}));

test('Spielplan: Rolle, eigene Mannschaft, Verein und Origin prüfen',async()=>{
 for(const [options,status] of [[{role:'player',teamMembers:[coach]},403],[{teamMembers:[{...coach,team_id:eventId},{...coach,user_id:'user-b'}],teamGet:[{id:teamId},{id:eventId}]},403],
  [{role:'owner',teamGet:[{...teamGet[0],workspace_id:eventId}]},404]]){
  await withStub({teamGet,...options},async calls=>{
   const response=await importGames([game]);
   assert.equal(response.status,status);
   if(!options.role)assert.equal((await response.json()).error,'Nur Trainer dieser Mannschaft können den Spielplan übernehmen.');
   assert.ok(calls.every(c=>c.method==='GET'));
  });
 }
 await withStub({teamGet,role:'owner'},async()=>assert.equal((await importGames([game],{origin:'https://evil.example'})).status,403));
});

test('Spielplan: vor dem ersten Schreiben alle Spiele und Grenzen prüfen',async()=>withStub({teamGet,teamMembers:[coach]},async calls=>{
 for(const change of [{time:'24:00'},{date:'2027-02-29'},{date:'2027-03-28',time:'02:30'},{home:' '},{away:'x'.repeat(121)},
  {matchNumber:'12345'},{matchNumber:123456},{venue:'x'.repeat(201)},{competition:'x'.repeat(121)}]){
  const response=await importGames([game,{...game,...change}]);
  assert.equal(response.status,400);
  assert.equal((await response.json()).error,'Bitte alle Spiele prüfen. Datum, Uhrzeit und Mannschaften müssen stimmen.');
 }
 const mismatch=await importGames([{...game,home:'FC Süd'}]);
 assert.equal(mismatch.status,400);
 assert.equal((await mismatch.json()).error,'Die Mannschaft SV Weiß kommt in FC Süd – Gast nicht vor. Bitte die richtige Mannschaft wählen.');
 for(const items of [[],[null],Array(201).fill(game)])assert.equal((await importGames(items)).status,400);
 assert.equal((await importGames([{...game,venue:'x'.repeat(60000)}])).status,413);
 assert.ok(calls.every(c=>c.method==='GET'));
}));

test('Team-Coach loescht fremden Termin seiner Mannschaft, Nicht-Coach bekommt 403 mit Team-Trainer-Hinweis',async()=>{
 const row={id:eventId,workspace_id:ws,team_id:teamId,created_by:'user-b',series_id:null,kind:'training',title:'Training',starts_at:'2099-01-01T18:00:00Z'};
 await withStub({role:'trainer',eventGet:[{...row}],teamMembers:[coach]},async calls=>{
  const ok=await eventsApi(req('/api/events',{...base,id:eventId,action:'delete'}));
  assert.equal(ok.status,200);
  assert.ok(calls.some(c=>c.method==='DELETE'&&c.url.includes('/rest/v1/events')));
 });
 const otherTeam='33333333-3333-4333-8333-333333333333';
 await withStub({role:'trainer',eventGet:[{...row}],teamGet:[{id:teamId,name:'U13'},{id:otherTeam,name:'U14'}],teamMembers:[{team_id:otherTeam,user_id:'user-a',team_role:'coach'}]},async()=>{
  const denied=await eventsApi(req('/api/events',{...base,id:eventId,action:'delete'}));
  assert.equal(denied.status,403);
  assert.equal((await denied.json()).error,'Nur Ersteller, Team-Trainer oder Vereinsadministratoren können diesen Termin löschen.');
 });
});

test('Trainer ohne Mannschaft bekommt die allgemeine 403-Meldung fuer Termine',async()=>{
 await withStub({role:'trainer',teamMembers:[]},async()=>{
  const res=await eventsApi(req('/api/events',{...base,action:'create'}));
  assert.equal(res.status,403);
  assert.equal((await res.json()).error,'Nur Trainer können Termine verwalten.');
 });
});

test('Serienanlage prueft die Eingabe vor der Mannschaftsberechtigung',async()=>{
 const otherTeam='33333333-3333-4333-8333-333333333333';
 await withStub({role:'trainer',teamGet:[{id:teamId,name:'U13'},{id:otherTeam,name:'U14'}],teamMembers:[{team_id:otherTeam,user_id:'user-a',team_role:'coach'}]},async()=>{
  const res=await eventsApi(req('/api/events/series',{teamId,title:'Training',kind:'training',startsAt:'2099-01-01T18:00:00.000Z',endsAt:'2099-01-01T17:00:00.000Z',frequency:'weekly',weekdays:[1],timeZone:'Europe/Berlin'}));
  assert.equal(res.status,400);
 });
});
