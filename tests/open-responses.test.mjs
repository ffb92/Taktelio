import {test} from 'node:test';
import assert from 'node:assert/strict';
import {eventsApi} from '../worker/events.mjs';
import {selectOpenPlayers,openPlayersForEvent} from '../worker/open-responses.mjs';

const ws='11111111-1111-4111-8111-111111111111',teamId='22222222-2222-4222-8222-222222222222',otherTeam='33333333-3333-4333-8333-333333333333',eventId='44444444-4444-4444-8444-444444444444';
const req=(path,{method='GET',cookie='__Host-trainer-access=token'}={})=>new Request('https://example.com'+path,{method,headers:{cookie,'x-workspace-id':ws}});

// Simuliert die Supabase-REST-Aufrufe des Workers. Kein Netzwerk, keine echte Datenbank.
function stub({role='trainer',eventGet=[],teamMembers=[],eventResponses=responses}={}){
 const calls=[];
 globalThis.fetch=async(url,init={})=>{
  const target=String(url),method=init.method||'GET';
  let body=null;try{body=init.body?JSON.parse(init.body):null}catch{}
  calls.push({url:target,method,body,headers:init.headers||{}});
  if(target.includes('/auth/v1/user'))return Response.json({id:'user-a',email:'a@example.com',email_confirmed_at:'2026-01-01'});
  if(target.includes('/rest/v1/memberships'))return Response.json([{role}]);
  if(target.includes('/rest/v1/rpc/workspace_roster'))return Response.json(teamMembers);
  if(target.includes('/rest/v1/event_responses'))return Response.json(eventResponses);
  if(target.includes('/rest/v1/events'))return Response.json(eventGet);
  throw Error('Unexpected request: '+target);
 };
 return calls;
}
async function withStub(options,run){
 const original=globalThis.fetch;
 const calls=stub(options);
 try{return await run(calls)}finally{globalThis.fetch=original}
}
const event={id:eventId,workspace_id:ws,team_id:teamId};
const roster=[
 {team_id:teamId,user_id:'p-zoe',name:'Zoe',email:'zoe@example.com',team_role:'player',deleted:false},
 {team_id:teamId,user_id:'p-bea',name:'Bea',email:'bea@example.com',team_role:'player',deleted:false},
 {team_id:teamId,user_id:'p-clara',name:'Clara',email:'clara@example.com',team_role:'player',deleted:false},
 {team_id:teamId,user_id:'p-dora',name:'Dora',email:'dora@example.com',team_role:'player',deleted:false},
 {team_id:teamId,user_id:'p-emil',name:'Gelöschtes Mitglied',email:null,team_role:'player',deleted:true},
 {team_id:teamId,user_id:'p-anna',name:'Anna',email:'anna@example.com',team_role:'player',deleted:false},
 {team_id:teamId,user_id:'c-fritz',name:'Fritz',email:'fritz@example.com',team_role:'coach',deleted:false},
 {team_id:otherTeam,user_id:'p-gina',name:'Gina',email:'gina@example.com',team_role:'player',deleted:false},
];
const responses=[
 {event_id:eventId,user_id:'p-bea',status:'accepted'},
 {event_id:eventId,user_id:'p-clara',status:'declined'},
 {event_id:eventId,user_id:'p-dora',status:'maybe'},
];

test('open players exclude accepted, declined, maybe, deleted, coaches and other teams',()=>{
 const players=selectOpenPlayers(roster,responses,teamId);
 assert.deepEqual(players,[
  {userId:'p-anna',name:'Anna',email:'anna@example.com'},
  {userId:'p-zoe',name:'Zoe',email:'zoe@example.com'},
 ]);
});

test('open players are sorted deterministically by name with id as tiebreaker',()=>{
 const tied=[
  {team_id:teamId,user_id:'u-2',name:'Anna',email:'b@example.com',team_role:'player'},
  {team_id:teamId,user_id:'u-1',name:'Anna',email:'a@example.com',team_role:'player'},
  {team_id:teamId,user_id:'u-3',name:'bernd',email:'c@example.com',team_role:'player'},
 ];
 const first=selectOpenPlayers(tied,[],teamId);
 const reversed=selectOpenPlayers([...tied].reverse(),[],teamId);
 assert.deepEqual(first.map(p=>p.userId),['u-1','u-2','u-3']);
 assert.deepEqual(reversed,first);
});

test('empty list when nobody is open or the team has no players',()=>{
 assert.deepEqual(selectOpenPlayers(roster,[
  ...responses,
  {event_id:eventId,user_id:'p-anna',status:'accepted'},
  {event_id:eventId,user_id:'p-zoe',status:'declined'},
 ],teamId),[]);
 assert.deepEqual(selectOpenPlayers([],responses,teamId),[]);
 assert.deepEqual(selectOpenPlayers(roster,responses,'99999999-9999-4999-8999-999999999999'),[]);
});

test('GET /api/events/open returns open players with id, name and email for a coach',async()=>withStub({
 role:'trainer',eventGet:[event],teamMembers:roster,
},async()=>{
 const response=await eventsApi(req('/api/events/open?eventId='+eventId));
 assert.equal(response.status,200);
 const data=await response.json();
 assert.deepEqual(data,{eventId,openPlayers:[
  {userId:'p-anna',name:'Anna',email:'anna@example.com'},
  {userId:'p-zoe',name:'Zoe',email:'zoe@example.com'},
 ]});
}));

test('GET /api/events/open keeps emails hidden when the roster masks them',async()=>withStub({
 role:'player',eventGet:[event],teamMembers:roster.map(p=>({...p,email:null})),
},async()=>{
 const response=await eventsApi(req('/api/events/open?eventId='+eventId));
 assert.equal(response.status,200);
 const data=await response.json();
 assert.deepEqual(data.openPlayers,[
  {userId:'p-anna',name:'Anna',email:null},
  {userId:'p-zoe',name:'Zoe',email:null},
 ]);
}));

test('unknown event yields 404 without loading roster or responses',async()=>withStub({role:'trainer',eventGet:[]},async calls=>{
 const response=await eventsApi(req('/api/events/open?eventId='+eventId));
 assert.equal(response.status,404);
 assert.deepEqual(await response.json(),{error:'Termin nicht gefunden.'});
 assert.ok(!calls.some(c=>c.url.includes('workspace_roster')||c.url.includes('event_responses')));
}));

test('invalid event id yields 400 before any event query',async()=>withStub({role:'trainer',eventGet:[event]},async calls=>{
 const response=await eventsApi(req('/api/events/open?eventId=not-uuid'));
 assert.equal(response.status,400);
 assert.deepEqual(await response.json(),{error:'Ungültiger Termin.'});
 assert.ok(!calls.some(c=>c.url.includes('/rest/v1/events')||c.url.includes('workspace_roster')));
 assert.equal((await eventsApi(req('/api/events/open'))).status,400);
}));

test('the reminder caller can use openPlayersForEvent directly with a workspace context',async()=>{
 const original=globalThis.fetch;
 const calls=stub({role:'trainer',eventGet:[event],teamMembers:roster});
 try{
  const result=await openPlayersForEvent({workspaceId:ws,user:{id:'user-a'},headers:{}},eventId);
  assert.equal(result.eventId,eventId);
  assert.equal(result.teamId,teamId);
  assert.deepEqual(result.players,[
   {userId:'p-anna',name:'Anna',email:'anna@example.com'},
   {userId:'p-zoe',name:'Zoe',email:'zoe@example.com'},
  ]);
  assert.ok(calls.some(c=>c.url.includes('events?id=eq.'+eventId)&&c.url.includes('workspace_id=eq.'+ws)));
  await assert.rejects(openPlayersForEvent({workspaceId:ws,user:{id:'user-a'},headers:{}},'not-uuid'),e=>e.status===400);
 }finally{globalThis.fetch=original}
});
