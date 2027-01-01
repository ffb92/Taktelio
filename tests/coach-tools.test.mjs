import test from 'node:test';
import assert from 'node:assert/strict';
import {coachToolSchemasFor,runCoachTool} from '../worker/coach-tools.mjs';

const ws='11111111-1111-4111-8111-111111111111';
const teamA='22222222-2222-4222-8222-222222222222';
const teamB='33333333-3333-4333-8333-333333333333';
const event1='44444444-4444-4444-8444-444444444444';
const event2='44444444-4444-4444-8444-555555555555';
const plan1='55555555-5555-4555-8555-555555555555';
const plan2='55555555-5555-4555-8555-666666666666';
const plan3='55555555-5555-4555-8555-777777777777';
const planForeign='55555555-5555-4555-8555-888888888888';
const playerA='66666666-6666-4666-8666-666666666666';
const playerB='66666666-6666-4666-8666-777777777777';
const playerForeign='66666666-6666-4666-8666-888888888888';
const boardId='77777777-7777-4777-8777-777777777777';
const boardOther='77777777-7777-4777-8777-888888888888';
const lineupId='88888888-8888-4888-8888-888888888888';

const ctx={workspaceId:ws,user:{id:'user-a'},headers:{apikey:'key',Authorization:'Bearer token','Content-Type':'application/json'}};
const trainer={role:'trainer',teams:[]};
const player={role:'player',teams:[]};

const TOOL_NAMES=['get_club','get_roster','list_events','get_event','list_plans','get_plan','search_exercises','get_exercise','get_tactics','list_scouting'];

// Simuliert PostgREST: Routen sind [Präfix des Pfads ohne /rest/v1/, Antwort].
// Der erste Treffer gewinnt; eine Funktion bekommt Pfad und Aufrufliste.
function stub(routes){
 const calls=[];
 const original=globalThis.fetch;
 globalThis.fetch=async(url,options={})=>{
  const target=String(url);
  const path=target.includes('/rest/v1/')?target.split('/rest/v1/')[1]:target;
  let body=null;
  try{body=options.body?JSON.parse(options.body):null}catch{}
  calls.push({url:target,path,method:options.method||'GET',body});
  const match=routes.find(([prefix])=>path.startsWith(prefix));
  if(!match)throw Error('Unerwartete Abfrage: '+path);
  const value=typeof match[1]==='function'?match[1](path,calls):match[1];
  return Response.json(value);
 };
 return {calls,restore:()=>{globalThis.fetch=original}};
}

const rosterRows=[
 {team_id:teamA,user_id:'p1',name:'Mia Spieler',team_role:'player',email:'mia@example.com',phone:'0123 456',deleted:false},
 {team_id:teamA,user_id:'p2',name:'Ben Spieler',team_role:'player',email:'ben@example.com',phone:'0456 789',deleted:false},
 {team_id:teamA,user_id:'u2',name:'Tom Gelöscht',team_role:'player',email:'tom@example.com',phone:'0555 000',deleted:true},
 {team_id:teamA,user_id:'c1',name:'Kim Coach',team_role:'coach',email:null,phone:'0789 123',deleted:false},
 {team_id:teamB,user_id:'p9',name:'Fremder Spieler',team_role:'player',email:'fremd@example.com',phone:'0999 999',deleted:false},
];

test('tool schemas follow the workspace permissions',()=>{
 const tools=coachToolSchemasFor(trainer);
 assert.equal(tools.length,10);
 assert.deepEqual(tools.map(tool=>tool.name).sort(),TOOL_NAMES.slice().sort());
 for(const tool of tools){
  assert.equal(tool.type,'function');
  assert.ok(typeof tool.description==='string'&&tool.description.length>10);
  assert.equal(tool.parameters.type,'object');
  assert.equal(tool.parameters.additionalProperties,false);
 }
 for(const role of ['owner','admin'])assert.equal(coachToolSchemasFor({role,teams:[]}).length,10);
 const playerTools=coachToolSchemasFor(player).map(tool=>tool.name);
 assert.equal(playerTools.length,8);
 assert.ok(!playerTools.includes('get_tactics'));
 assert.ok(!playerTools.includes('list_scouting'));
});

test('gated tools refuse direct calls without permission and touch no data',async()=>{
 const backend=stub([]);
 try{
  assert.deepEqual(await runCoachTool(ctx,player,'get_tactics',{}),{error:'Keine Berechtigung.'});
  assert.deepEqual(await runCoachTool(ctx,player,'list_scouting',{}),{error:'Keine Berechtigung.'});
  assert.equal(backend.calls.length,0);
 }finally{backend.restore()}
});

test('unknown tools and non-object arguments are rejected',async()=>{
 const backend=stub([]);
 try{
  assert.deepEqual(await runCoachTool(ctx,trainer,'delete_club',{}),{error:'Unbekanntes Werkzeug.'});
  for(const args of [[],null,'x',42,undefined])assert.deepEqual(await runCoachTool(ctx,trainer,'get_club',args),{error:'Ungültige Anfrage.'});
  assert.equal(backend.calls.length,0);
 }finally{backend.restore()}
});

test('get_club names the club, own team roles and player counts',async()=>{
 const backend=stub([
  ['workspaces?',[{name:'SC Muster'}]],
  ['teams?',[{id:teamA,name:'C-Jugend'},{id:teamB,name:'D-Jugend'}]],
  ['rpc/workspace_roster',rosterRows],
 ]);
 try{
  const access={role:'trainer',teams:[{teamId:teamA,role:'coach',permissions:[]}]};
  const result=await runCoachTool(ctx,access,'get_club',{});
  assert.equal(result.name,'SC Muster');
  assert.deepEqual(result.teams,[
   {id:teamA,name:'C-Jugend',myRole:'coach',playerCount:2},
   {id:teamB,name:'D-Jugend',myRole:null,playerCount:1},
  ]);
  assert.equal(backend.calls.some(call=>call.path.startsWith('team_members?')),false);
  const rosterCall=backend.calls.find(call=>call.path.startsWith('rpc/workspace_roster'));
  assert.deepEqual(rosterCall.body,{wid:ws});
  assert.deepEqual(rosterCall.method,'POST');
 }finally{backend.restore()}
});

test('get_roster lists only active members of the requested team without phone numbers',async()=>{
 const backend=stub([
  ['teams?',path=>path.includes('id=eq.'+teamA)?[{id:teamA}]:[]],
  ['rpc/workspace_roster',rosterRows],
 ]);
 try{
  const result=await runCoachTool(ctx,trainer,'get_roster',{teamId:teamA});
  assert.equal(result.teamId,teamA);
  assert.deepEqual(result.members,[
   {name:'Mia Spieler',teamRole:'player',email:'mia@example.com'},
   {name:'Ben Spieler',teamRole:'player',email:'ben@example.com'},
   {name:'Kim Coach',teamRole:'coach',email:null},
  ]);
  const serialized=JSON.stringify(result);
  for(const phone of ['0123 456','0456 789','0555 000','0789 123','0999 999'])assert.ok(!serialized.includes(phone));
  assert.ok(!serialized.includes('Fremder Spieler'));
  assert.ok(!serialized.includes('Tom Gelöscht'));
  const rosterCall=backend.calls.find(call=>call.path.startsWith('rpc/workspace_roster'));
  assert.deepEqual(rosterCall.body,{wid:ws});
  assert.deepEqual(await runCoachTool(ctx,trainer,'get_roster',{teamId:'keine-uuid'}),{error:'Ungültige Anfrage.'});
  assert.deepEqual(await runCoachTool(ctx,trainer,'get_roster',{teamId:teamB}),{error:'Mannschaft nicht gefunden.'});
 }finally{backend.restore()}
});

test('list_events counts only player responses and derives open and total from the roster',async()=>{
 const eventRows=[
  {id:event1,team_id:teamA,title:'Training',kind:'training',starts_at:'2027-01-05T17:00:00.000Z',ends_at:null,opponent:'',is_home:null,competition:'',match_number:'',training_plan_id:plan1},
  {id:event2,team_id:teamA,title:'Spiel',kind:'match',starts_at:'2027-01-08T18:00:00.000Z',ends_at:'2027-01-08T20:00:00.000Z',opponent:'SV Muster',is_home:true,competition:'Kreisliga',match_number:'123456',training_plan_id:null},
 ];
 const responses=[
  {event_id:event1,user_id:'p1',status:'accepted'},
  {event_id:event1,user_id:'c1',status:'declined'},
  {event_id:event1,user_id:'u2',status:'declined'},
  {event_id:event2,user_id:'p2',status:'maybe'},
 ];
 const backend=stub([
  ['events?',eventRows],
  ['event_responses?',responses],
  ['rpc/workspace_roster',rosterRows],
 ]);
 try{
  const result=await runCoachTool(ctx,trainer,'list_events',{teamId:teamA});
  assert.equal(result.events.length,2);
  const [first,second]=result.events;
  assert.equal(first.id,event1);
  assert.equal(first.teamId,teamA);
  assert.equal(first.title,'Training');
  assert.equal(first.hasPlan,true);
  assert.deepEqual(first.counts,{accepted:1,declined:0,maybe:0,open:1,total:2});
  assert.equal(second.id,event2);
  assert.equal(second.opponent,'SV Muster');
  assert.equal(second.isHome,true);
  assert.equal(second.matchNumber,'123456');
  assert.equal(second.hasPlan,false);
  assert.deepEqual(second.counts,{accepted:0,declined:0,maybe:1,open:1,total:2});
  const eventsCall=backend.calls.find(call=>call.path.startsWith('events?'));
  assert.match(eventsCall.path,/^events\?workspace_id=eq\.11111111-1111-4111-8111-111111111111&team_id=eq\.22222222-2222-4222-8222-222222222222&cancelled_at=is\.null&starts_at=gte\./);
  assert.match(eventsCall.path,/starts_at=lt\./);
  assert.match(eventsCall.path,/order=starts_at\.asc&limit=50$/);
  const responsesCall=backend.calls.find(call=>call.path.startsWith('event_responses?'));
  assert.match(responsesCall.path,new RegExp('event_id=in\\.\\('+event1+','+event2+'\\)'));
  // Ohne Argumente: Standardzeitraum, keine Mannschaftsbindung, kein Absturz.
  const defaults=await runCoachTool(ctx,trainer,'list_events',{});
  assert.equal(defaults.events.length,2);
  const defaultCall=backend.calls.filter(call=>call.path.startsWith('events?')).at(-1);
  assert.ok(defaultCall.path.includes('cancelled_at=is.null'));
  assert.ok(!defaultCall.path.includes('team_id=eq.'));
  assert.deepEqual(await runCoachTool(ctx,trainer,'list_events',{from:'kein-datum'}),{error:'Ungültige Anfrage.'});
 }finally{backend.restore()}
});

test('get_event resolves response names, linked tactics and the own plan',async()=>{
 const record={criteria:{age:'U15',players:12,minutes:60,goal:'Passen',material:'',space:'',notes:''},mode:'hybrid',plan:{title:'Passspiel planen',summary:'',blocks:[]}};
 const eventRow={id:event1,team_id:teamA,title:'Heimspiel',kind:'match',starts_at:'2027-01-10T14:00:00.000Z',ends_at:'2027-01-10T16:00:00.000Z',opponent:'SV Muster',is_home:true,competition:'Kreisliga',match_number:'123456',notes:'',training_plan_id:plan1,tactic_board_id:boardId,lineup_id:lineupId};
 const backend=stub([
  ['events?',path=>path.includes('id=eq.'+event1)?[eventRow]:[]],
  ['event_responses?',[
   {user_id:'p1',status:'accepted',note:'Bin da'},
   {user_id:'c1',status:'declined',note:'Trainer sagt ab'},
   {user_id:'u2',status:'accepted',note:'Gelöschtes Konto'},
   {user_id:'fremd',status:'maybe',note:'Unbekannt'},
  ]],
  ['rpc/workspace_roster',rosterRows],
  ['lineups?',[{id:lineupId,name:'Aufstellung A'}]],
  ['tactic_boards?',[{id:boardId,name:'Brett A'}]],
  ['training_plans?',[{id:plan1,payload:record}]],
 ]);
 try{
  const result=await runCoachTool(ctx,trainer,'get_event',{eventId:event1});
  assert.equal(result.id,event1);
  assert.equal(result.teamId,teamA);
  assert.equal(result.title,'Heimspiel');
  assert.deepEqual(result.responses,[{name:'Mia Spieler',status:'accepted',note:'Bin da'}]);
  assert.deepEqual(result.lineup,{id:lineupId,name:'Aufstellung A'});
  assert.deepEqual(result.tacticBoard,{id:boardId,name:'Brett A'});
  assert.deepEqual(result.plan,{id:plan1,title:'Passspiel planen'});
  const planCall=backend.calls.find(call=>call.path.startsWith('training_plans?'));
  assert.match(planCall.path,/workspace_id=eq\./);
  assert.deepEqual(await runCoachTool(ctx,trainer,'get_event',{eventId:planForeign}),{error:'Termin nicht gefunden.'});
 }finally{backend.restore()}
});

const exerciseRow=(id,over={})=>({id,workspace_id:null,created_by:null,payload:{id,title:'Übung '+id,topic:'Passspiel',phase:'Hauptteil',ageMin:15,ageMax:17,playersMin:12,playersMax:12,duration:20,organization:'Feld aufbauen',step:'',steps:['Passen'],coaching:['Anbieten'],...over}});

test('search_exercises returns at most eight slim entries and defaults to U15 with twelve players',async()=>{
 const catalogRows=[
  exerciseRow('tk-u15',{title:'Passform U15'}),
  exerciseRow('tk-u9',{title:'Passform U9',ageMin:9,ageMax:9,playersMin:6,playersMax:6}),
  ...Array.from({length:10},(_,index)=>exerciseRow('tk-1'+String(index).padStart(2,'0'),{title:'Passübung '+(index+1)})),
 ];
 const backend=stub([['exercises?',catalogRows]]);
 try{
  const defaults=await runCoachTool(ctx,trainer,'search_exercises',{});
  assert.equal(defaults.exercises.length,8);
  assert.ok(defaults.exercises.some(entry=>entry.id==='tk-u15'));
  assert.ok(defaults.exercises.every(entry=>entry.id!=='tk-u9'));
  const result=await runCoachTool(ctx,trainer,'search_exercises',{query:'passen'});
  assert.equal(result.exercises.length,8);
  assert.deepEqual(Object.keys(result.exercises[0]).sort(),['ageMax','ageMin','duration','id','phase','playersMax','playersMin','title','topic']);
  assert.ok(result.exercises.every(entry=>!('organization' in entry)&&!('steps' in entry)));
  const callsBefore=backend.calls.length;
  assert.deepEqual(await runCoachTool(ctx,trainer,'search_exercises',{topic:'Unfug'}),{exercises:[]});
  assert.equal(backend.calls.length,callsBefore);
  const young=await runCoachTool(ctx,trainer,'search_exercises',{age:'U9',players:6,query:'passen'});
  assert.ok(young.exercises.some(entry=>entry.id==='tk-u9'));
  assert.ok(young.exercises.every(entry=>entry.id!=='tk-u15'));
 }finally{backend.restore()}
});

test('get_exercise finds a catalog entry or reports it as missing',async()=>{
 const catalogRows=[exerciseRow('tk-u15',{title:'Passform U15'})];
 const backend=stub([['exercises?',catalogRows]]);
 try{
  const found=await runCoachTool(ctx,trainer,'get_exercise',{id:'tk-u15'});
  assert.equal(found.id,'tk-u15');
  assert.equal(found.title,'Passform U15');
  assert.equal(found.scope,'global');
  assert.deepEqual(await runCoachTool(ctx,trainer,'get_exercise',{id:'tk-999'}),{error:'Übung nicht gefunden.'});
 }finally{backend.restore()}
});

const record=(title,goal,minutes=60)=>({criteria:{age:'U15',players:12,minutes,goal,material:'',space:'',notes:''},mode:'hybrid',plan:{title,summary:'',blocks:[]}});

test('list_plans filters by team and limit, get_plan hides foreign entries',async()=>{
 const planRows=[
  {id:plan1,team_id:teamA,updated_at:'2027-01-02T10:00:00.000Z',payload:record('Passspiel planen','Passen')},
  {id:plan2,team_id:teamA,updated_at:'2027-01-01T10:00:00.000Z',payload:record('Zweiter Plan','Dribbling',45)},
  {id:plan3,team_id:teamB,updated_at:'2026-12-31T10:00:00.000Z',payload:record('Fremder Plan','Torschuss')},
 ];
 const backend=stub([['training_plans?',path=>{
  if(path.startsWith('training_plans?id=eq.'+plan1))return [planRows[0]];
  if(path.startsWith('training_plans?id=eq.'))return [];
  return planRows;
 }]]);
 try{
  const result=await runCoachTool(ctx,trainer,'list_plans',{teamId:teamA});
  assert.equal(result.plans.length,2);
  assert.deepEqual(result.plans[0],{id:plan1,title:'Passspiel planen',minutes:60,goal:'Passen',updatedAt:'2027-01-02T10:00:00.000Z',teamId:teamA,name:'Passspiel planen'});
  assert.ok(result.plans.every(plan=>plan.teamId===teamA));
  const limited=await runCoachTool(ctx,trainer,'list_plans',{limit:1});
  assert.equal(limited.plans.length,1);
  const all=await runCoachTool(ctx,trainer,'list_plans',{limit:50});
  assert.equal(all.plans.length,3);
  const listCall=backend.calls.find(call=>call.path.startsWith('training_plans?'));
  assert.match(listCall.path,/workspace_id=eq\./);
  assert.match(listCall.path,/order=updated_at\.desc&limit=50/);
  assert.deepEqual(await runCoachTool(ctx,trainer,'get_plan',{planId:planForeign}),{error:'Diese Einheit ist nicht mehr vorhanden.'});
  const plan=await runCoachTool(ctx,trainer,'get_plan',{planId:plan1});
  assert.equal(plan.id,plan1);
  assert.equal(plan.teamId,teamA);
  assert.deepEqual(plan.record,planRows[0].payload);
 }finally{backend.restore()}
});

test('list_scouting returns base fields only and loads details and notes on request',async()=>{
 const playerRows=[
  {id:playerA,created_by:'user-a',shared_team_id:teamA,name:'Max Mustermann',birth_year:2008,position:'Sturm',current_club:'FC Muster',current_team:'U17',phone:'012345',email:'max@example.com',social_media:'@max',status:'watching',rating:4,updated_at:'2027-01-01T10:00:00.000Z'},
  {id:playerB,created_by:'user-a',shared_team_id:null,name:'Erika Beispiel',birth_year:2009,position:'Tor',current_club:'SV Andere',current_team:'U15',phone:'999',email:'erika@example.com',social_media:'',status:'new',rating:null,updated_at:'2026-12-30T10:00:00.000Z'},
 ];
 const backend=stub([
  ['scouting_players?',path=>{
   if(path.startsWith('scouting_players?id=eq.'+playerA))return [playerRows[0]];
   if(path.startsWith('scouting_players?id=eq.'))return [];
   return playerRows;
  }],
  ['scouting_notes?',[{observed_on:'2026-12-20',opponent:'SV Musterbach',note:'Stark im Pressing.'}]],
 ]);
 try{
  const list=await runCoachTool(ctx,trainer,'list_scouting',{});
  assert.equal(list.players.length,2);
  assert.deepEqual(Object.keys(list.players[0]).sort(),['birthYear','createdBy','currentClub','currentTeam','id','name','position','rating','sharedTeamId','status','updatedAt']);
  const serialized=JSON.stringify(list);
  for(const leaked of ['012345','max@example.com','@max','phone','email','social_media'])assert.ok(!serialized.includes(leaked));
  const listCall=backend.calls.find(call=>call.path.startsWith('scouting_players?'));
  assert.ok(!/phone|email|social_media/.test(listCall.path));
  const filtered=await runCoachTool(ctx,trainer,'list_scouting',{query:'MUSTER'});
  assert.deepEqual(filtered.players.map(entry=>entry.id),[playerA]);
  const detail=await runCoachTool(ctx,trainer,'list_scouting',{id:playerA});
  assert.equal(detail.player.id,playerA);
  assert.equal(detail.player.phone,'012345');
  assert.equal(detail.player.email,'max@example.com');
  assert.equal(detail.player.socialMedia,'@max');
  assert.deepEqual(detail.notes,[{observedOn:'2026-12-20',opponent:'SV Musterbach',note:'Stark im Pressing.'}]);
  assert.deepEqual(await runCoachTool(ctx,trainer,'list_scouting',{id:playerForeign}),{error:'Spieler nicht gefunden.'});
 }finally{backend.restore()}
});

test('get_tactics lists boards and lineups and loads one entry by kind and id',async()=>{
 const backend=stub([
  ['tactic_boards?',path=>{
   if(path.startsWith('tactic_boards?id=eq.'+boardId))return [{id:boardId,name:'Brett A',diagram:{caption:'',objects:[],arrows:[]}}];
   if(path.startsWith('tactic_boards?id=eq.'))return [];
   return [{id:boardId,name:'Brett A',updated_at:'2027-01-01T10:00:00.000Z'}];
  }],
  ['lineups?',path=>{
   if(path.startsWith('lineups?id=eq.'+lineupId))return [{id:lineupId,name:'Aufstellung A',slots:[]}];
   if(path.startsWith('lineups?id=eq.'))return [];
   return [{id:lineupId,name:'Aufstellung A',updated_at:'2027-01-01T10:00:00.000Z'}];
  }],
 ]);
 try{
  const list=await runCoachTool(ctx,trainer,'get_tactics',{teamId:teamA});
  assert.deepEqual(list,{boards:[{id:boardId,name:'Brett A'}],lineups:[{id:lineupId,name:'Aufstellung A'}]});
  const listCall=backend.calls.find(call=>call.path.startsWith('tactic_boards?'));
  assert.match(listCall.path,/^tactic_boards\?workspace_id=eq\.[^&]+&team_id=eq\./);
  assert.match(listCall.path,/select=id,name,updated_at$/);
  const board=await runCoachTool(ctx,trainer,'get_tactics',{id:boardId,kind:'board'});
  assert.deepEqual(board,{id:boardId,name:'Brett A',payload:{caption:'',objects:[],arrows:[]}});
  const lineup=await runCoachTool(ctx,trainer,'get_tactics',{id:lineupId,kind:'lineup'});
  assert.deepEqual(lineup,{id:lineupId,name:'Aufstellung A',payload:[]});
  const boardCall=backend.calls.find(call=>call.path.includes('tactic_boards?id=eq.'+boardId));
  assert.ok(boardCall.path.includes('workspace_id=eq.'+ws));
  assert.deepEqual(await runCoachTool(ctx,trainer,'get_tactics',{id:boardOther,kind:'board'}),{error:'Eintrag nicht gefunden.'});
  assert.deepEqual(await runCoachTool(ctx,trainer,'get_tactics',{id:boardId,kind:'fremd'}),{error:'Ungültige Anfrage.'});
 }finally{backend.restore()}
});
