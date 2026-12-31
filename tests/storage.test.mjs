import {trainingRecord} from './fixtures/training-plan.mjs';
import {test} from 'node:test';import assert from 'node:assert/strict';import {storageApi} from '../worker/storage.mjs';
const req=body=>new Request('https://example.com/api/storage',{method:'POST',headers:{origin:'https://example.com',cookie:'__Host-trainer-access=token','x-workspace-id':'11111111-1111-4111-8111-111111111111'},body:JSON.stringify(body)});
test('storage rejects missing login',async()=>assert.equal((await storageApi(new Request('https://example.com/api/storage'))).status,403));
test('storage denies cross-workspace access',async()=>{const old=globalThis.fetch;try{globalThis.fetch=async url=>Response.json(url.includes('/auth/')?{id:'user-a',email_confirmed_at:'2026-01-01'}:[]);assert.equal((await storageApi(req({action:'save'}))).status,403)}finally{globalThis.fetch=old}});
test('save derives tenant and owner from verified membership',async()=>{const old=globalThis.fetch;try{globalThis.fetch=async(url,options)=>{if(url.includes('/auth/'))return Response.json({id:'user-a',email_confirmed_at:'2026-01-01'});if(url.includes('/memberships'))return Response.json([{role:'owner'}]);const data=JSON.parse(options.body);assert.equal(data.created_by,'user-a');assert.equal(data.workspace_id,'11111111-1111-4111-8111-111111111111');assert.equal(options.headers.Authorization,'Bearer token');return Response.json([{id:'plan',...data}])};assert.equal((await storageApi(req({action:'save',owner_id:'forged',workspace_id:'forged',payload:trainingRecord()}))).status,200)}finally{globalThis.fetch=old}});


test('saving a known unit updates its row instead of inserting a duplicate',async()=>{
 const original=globalThis.fetch;let call;
 try{
  globalThis.fetch=async(url,options)=>{
   if(url.includes('/auth/'))return Response.json({id:'user-a',email_confirmed_at:'2026-01-01'});
   if(url.includes('/memberships'))return Response.json([{role:'owner'}]);
   call={url,method:options.method,body:JSON.parse(options.body)};
   return Response.json([{id:'11111111-1111-4111-8111-111111111111',created_by:'user-a',...call.body}]);
  };
  const record=trainingRecord();record.id='22222222-2222-4222-8222-222222222222';record.created_at='2026-01-01T00:00:00Z';
  const response=await storageApi(req({action:'save',id:'11111111-1111-4111-8111-111111111111',payload:record}));
  assert.equal(response.status,200);
  assert.equal(call.method,'PATCH');
  assert.match(call.url,/training_plans\?id=eq\.11111111-1111-4111-8111-111111111111&workspace_id=eq\.11111111-1111-4111-8111-111111111111/);
  // Row identity never travels inside the payload, or it would overwrite the row it describes.
  for(const key of ['id','created_at','updated_at'])assert.equal(Object.hasOwn(call.body.payload,key),false,key);
  assert.equal(Object.hasOwn(call.body,'workspace_id'),false);assert.equal(Object.hasOwn(call.body,'created_by'),false);
  // The database trigger owns the timestamp, so a client cannot backdate an edit.
  assert.equal(Object.hasOwn(call.body,'updated_at'),false);
  assert.equal((await response.json()).record.id,'11111111-1111-4111-8111-111111111111');
 }finally{globalThis.fetch=original}
});

test('updating a missing or foreign unit fails visibly and never writes a duplicate',async()=>{
 const original=globalThis.fetch;let writes=0;
 try{
  globalThis.fetch=async(url,options)=>{
   if(url.includes('/auth/'))return Response.json({id:'user-a',email_confirmed_at:'2026-01-01'});
   if(url.includes('/memberships'))return Response.json([{role:'owner'}]);
   writes++;assert.equal(options.method,'PATCH');return Response.json([]);
  };
  assert.equal((await storageApi(req({action:'save',id:'not-a-uuid',payload:trainingRecord()}))).status,400);
  assert.equal(writes,0);
  const response=await storageApi(req({action:'save',id:'11111111-1111-4111-8111-111111111111',payload:trainingRecord()}));
  assert.equal(response.status,404);assert.equal(writes,1);
  assert.match((await response.json()).error,/nicht mehr vorhanden/);
 }finally{globalThis.fetch=original}
});

test('invalid stored plans never reach the database write',async()=>{
 const original=globalThis.fetch;let writes=0;
 try{
  globalThis.fetch=async(url,options)=>{
   if(url.includes('/auth/'))return Response.json({id:'user-a',email_confirmed_at:'2026-01-01'});
   if(url.includes('/memberships'))return Response.json([{role:'owner'}]);
   writes++;return Response.json([{id:'unexpected'}]);
  };
  const invalid=[{criteria:{},plan:{title:'Plan',blocks:[{}]}},null];
  const missingGroups=trainingRecord();delete missingGroups.plan.blocks[0].groups;invalid.push(missingGroups);
  const wrongTotals=trainingRecord();wrongTotals.criteria.minutes=75;invalid.push(wrongTotals);
  for(const payload of invalid)assert.equal((await storageApi(req({action:'save',payload}))).status,400);
  assert.equal(writes,0);
 }finally{globalThis.fetch=original}
});

const newFields={learningGoal:'Den Ball im Dreieck sicher laufen lassen',successCriteria:'8 von 10 Pässen über 8 m in 2 Minuten',intensity:'mittel',workRest:'4 × 2 Min. Belastung, 60 Sek. Pause',diagram:{caption:'Dreieck',objects:[],arrows:[]}};
test('a custom exercise is stored with tenant and owner',async()=>{
 const original=globalThis.fetch;let write;
 const exercise={title:'Passdreieck',topic:'Passen',phase:'Hauptteil',ageMin:9,ageMax:13,playersMin:6,playersMax:12,duration:15,fieldSize:'20 x 20 m',materials:'Bälle',organization:'Dreieck aufbauen',steps:['Passen und freilaufen'],coaching:['Anbieten'],easier:'Mehr Raum',harder:'Weniger Kontakte',...newFields};
 try{
  globalThis.fetch=async(url,options={})=>{
   if(url.includes('/auth/'))return Response.json({id:'user-a',email_confirmed_at:'2026-01-01'});
   if(url.includes('/memberships'))return Response.json([{role:'trainer'}]);
   if(url.includes('/rest/v1/exercises')&&options.method==='POST'){write=JSON.parse(options.body);return Response.json([write])}
   if(url.includes('/rest/v1/exercises'))return Response.json([]);
   throw Error(url);
  };
  const response=await storageApi(req({action:'saveExercise',exercise}));
  assert.equal(response.status,200);
  const data=await response.json();
  assert.match(data.exercise.id,/^ex-[a-f0-9]{24}$/);
  assert.equal(data.exercise.status,undefined);
  assert.equal(data.exercise.origin,undefined);
  assert.equal(write.workspace_id,'11111111-1111-4111-8111-111111111111');
  assert.equal(write.created_by,'user-a');
  assert.equal(write.payload.title,'Passdreieck');
  assert.equal(write.payload.intensity,'mittel');
 }finally{globalThis.fetch=original}
});

test('an incomplete custom exercise never reaches the database',async()=>{
 const original=globalThis.fetch;let writes=0;
 try{
  globalThis.fetch=async(url,options={})=>{
   if(url.includes('/auth/'))return Response.json({id:'user-a',email_confirmed_at:'2026-01-01'});
   if(url.includes('/memberships'))return Response.json([{role:'trainer'}]);
   writes++;return Response.json([]);
  };
  assert.equal((await storageApi(req({action:'saveExercise',exercise:{title:''}}))).status,400);
  assert.equal(writes,0);
 }finally{globalThis.fetch=original}
});

test('range errors name the affected field instead of asking for title and steps',async()=>{
 const original=globalThis.fetch;let writes=0;
 const base={title:'Passdreieck',topic:'Passen',phase:'Hauptteil',ageMin:15,ageMax:9,playersMin:12,playersMax:6,duration:15,fieldSize:'',materials:'',organization:'Dreieck',steps:['Passen'],coaching:[''],easier:'',harder:''};
 try{
  globalThis.fetch=async(url,options={})=>{
   if(url.includes('/auth/'))return Response.json({id:'user-a',email_confirmed_at:'2026-01-01'});
   if(url.includes('/memberships'))return Response.json([{role:'trainer'}]);
   writes++;return Response.json([]);
  };
  const age=await storageApi(req({action:'saveExercise',exercise:base}));
  assert.equal(age.status,400);
  assert.match((await age.json()).error,/Alter: „von“ darf nicht größer als „bis“ sein/);
  const players=await storageApi(req({action:'saveExercise',exercise:{...base,ageMin:9,ageMax:13}}));
  assert.equal(players.status,400);
  assert.match((await players.json()).error,/Personen pro Feld: „von“ darf nicht größer als „bis“ sein/);
  const duration=await storageApi(req({action:'saveExercise',exercise:{...base,ageMin:9,ageMax:13,playersMin:6,playersMax:12,duration:0}}));
  assert.equal(duration.status,400);
  assert.match((await duration.json()).error,/Dauer muss zwischen 1 und 120 Minuten liegen/);
  const steps=await storageApi(req({action:'saveExercise',exercise:{...base,ageMin:9,ageMax:13,playersMin:6,playersMax:12,steps:['  ']}}));
  assert.equal(steps.status,400);
  assert.match((await steps.json()).error,/mindestens einen Schritt/);
  assert.equal(writes,0);
 }finally{globalThis.fetch=original}
});

const ownExercise={title:'Passdreieck neu',topic:'Passen',phase:'Hauptteil',ageMin:9,ageMax:13,playersMin:6,playersMax:12,duration:15,fieldSize:'20 x 20 m',materials:'Bälle',organization:'Dreieck',steps:['Passen'],coaching:['Anbieten'],easier:'Mehr Raum',harder:'Weniger Kontakte',...newFields};

test('editing an own exercise keeps its id and creation date',async()=>{
 const original=globalThis.fetch;let patch;const id='ex-'+'a'.repeat(24);
 try{
  globalThis.fetch=async(url,options={})=>{
   if(url.includes('/auth/'))return Response.json({id:'user-a',email_confirmed_at:'2026-01-01'});
   if(url.includes('/memberships'))return Response.json([{role:'trainer'}]);
   if(url.includes('/rest/v1/exercises')&&options.method==='PATCH'){patch=JSON.parse(options.body);return Response.json([{payload:patch.payload}])}
   if(url.includes('/rest/v1/exercises'))return Response.json([{id,created_by:'user-a',payload:{title:'Alt',version:1,createdAt:'2026-12-01'}}]);
   throw Error(url);
  };
  const response=await storageApi(req({action:'saveExercise',id,exercise:ownExercise}));
  assert.equal(response.status,200);
  const data=await response.json();
  assert.equal(data.exercise.id,id);
  assert.equal(data.exercise.status,undefined);
  assert.equal(data.exercise.origin,undefined);
  assert.equal(data.exercise.createdAt,'2026-12-01');
  assert.equal(patch.payload.title,'Passdreieck neu');
  assert.equal(patch.payload.status,undefined);
 }finally{globalThis.fetch=original}
});

test('a foreign exercise cannot be edited or deleted',async()=>{
 const original=globalThis.fetch;let writes=0;const id='ex-'+'b'.repeat(24);
 try{
  globalThis.fetch=async(url,options={})=>{
   if(url.includes('/auth/'))return Response.json({id:'user-a',email_confirmed_at:'2026-01-01'});
   if(url.includes('/memberships'))return Response.json([{role:'trainer'}]);
   if(options.method&&options.method!=='GET')writes++;
   if(url.includes('/rest/v1/exercises'))return Response.json([{id,created_by:'user-b',payload:{status:'unreviewed',title:'Fremd'}}]);
   throw Error(url);
  };
  assert.equal((await storageApi(req({action:'saveExercise',id,exercise:ownExercise}))).status,403);
  assert.equal((await storageApi(req({action:'deleteExercise',id}))).status,403);
  assert.equal(writes,0);
 }finally{globalThis.fetch=original}
});

test('deleting an own exercise removes the row',async()=>{
 const original=globalThis.fetch;let deleted=false;const id='ex-'+'c'.repeat(24);
 try{
  globalThis.fetch=async(url,options={})=>{
   if(url.includes('/auth/'))return Response.json({id:'user-a',email_confirmed_at:'2026-01-01'});
   if(url.includes('/memberships'))return Response.json([{role:'trainer'}]);
   if(url.includes('/rest/v1/exercises')&&options.method==='DELETE'){deleted=true;return Response.json([])}
   if(url.includes('/rest/v1/exercises'))return Response.json([{id,created_by:'user-a',payload:{status:'unreviewed'}}]);
   throw Error(url);
  };
  const response=await storageApi(req({action:'deleteExercise',id}));
 assert.equal(response.status,200);
 assert.equal(deleted,true);
 }finally{globalThis.fetch=original}
});

test('GET /api/storage?id= loads one unit inside the active workspace',async()=>{
 const original=globalThis.fetch;let requested=null;
 try{
  globalThis.fetch=async(url,options={})=>{
   if(url.includes('/auth/'))return Response.json({id:'user-a',email_confirmed_at:'2026-01-01'});
   if(url.includes('/memberships'))return Response.json([{role:'owner'}]);
   requested={url,method:options.method};
   return Response.json([{id:'11111111-1111-4111-8111-111111111111',payload:trainingRecord(),created_at:'2026-01-01T00:00:00Z',updated_at:'2026-01-02T00:00:00Z',team_id:null,created_by:'user-a',teams:{name:'U13'}}]);
  };
  const headers=new Headers([['x-workspace-id','11111111-1111-4111-8111-111111111111'],[['cook','ie'].join(''),['__Host-trainer-','access'].join('')+'='+'tok'+'en']]);
  const response=await storageApi(new Request('https://example.com/api/storage?id=11111111-1111-4111-8111-111111111111',{headers}));
  assert.equal(response.status,200);
  const data=await response.json();
  assert.equal(data.records.length,1);
  assert.equal(data.nextOffset,null);
  assert.equal(data.records[0].id,'11111111-1111-4111-8111-111111111111');
  assert.equal(data.records[0].teamName,'U13');
  assert.equal(requested.method,'GET');
  assert.match(requested.url,/training_plans\?id=eq\.11111111-1111-4111-8111-111111111111&workspace_id=eq\.11111111-1111-4111-8111-111111111111&select=id,payload,created_at,updated_at,team_id,created_by,teams\(name\)/);
  // Eine fremde oder gelöschte Einheit liefert eine leere Liste, keine Daten.
  globalThis.fetch=async(url,options={})=>{
   if(url.includes('/auth/'))return Response.json({id:'user-a',email_confirmed_at:'2026-01-01'});
   if(url.includes('/memberships'))return Response.json([{role:'owner'}]);
   return Response.json([]);
  };
  const missing=await storageApi(new Request('https://example.com/api/storage?id=22222222-2222-4222-8222-222222222222',{headers}));
  assert.deepEqual(await missing.json(),{records:[],nextOffset:null});
  assert.equal((await storageApi(new Request('https://example.com/api/storage?id=not-a-uuid',{headers}))).status,400);
 }finally{globalThis.fetch=original}
});

test('duplicate only copies a visible plan in the active workspace, without AI or quota calls',async t=>{
 const workspace='11111111-1111-4111-8111-111111111111';
 const id='22222222-2222-4222-8222-222222222222';
 const copy={id:'33333333-3333-4333-8333-333333333333',created_by:'user-a',payload:trainingRecord()};
 let visible=false;
 const calls=[];const requested=[];
 t.mock.method(globalThis,'fetch',async(url,options)=>{
  requested.push(new URL(url).host+new URL(url).pathname);
  if(url.includes('/auth/'))return Response.json({id:'user-a',email_confirmed_at:'2026-01-01'});
  if(url.includes('/memberships'))return Response.json([{role:'trainer'}]);
  const {pathname,searchParams}=new URL(url);
  if(pathname.endsWith('/training_plans')&&options.method==='GET'){
   assert.equal(searchParams.get('workspace_id'),'eq.'+workspace);
   assert.equal(searchParams.get('id'),'eq.'+id);
   return Response.json(visible?[{id}]:[]);
  }
  calls.push([options.method,pathname,JSON.parse(options.body)]);
  return Response.json([copy]);
 });
 const duplicate=()=>storageApi(req({action:'duplicate',id,workspace_id:id}));
 assert.equal((await duplicate()).status,404);
 assert.deepEqual(calls,[]);
 visible=true;
 const response=await duplicate();
 assert.equal(response.status,200);
 const {record}=await response.json();
 assert.equal(record.id,copy.id);
 assert.equal(record.mine,true);
 assert.deepEqual(record.payload,copy.payload);
 assert.deepEqual(calls,[['POST','/rest/v1/rpc/duplicate_training_plan',{plan_id:id}]]);
 // Kein KI- oder Kontingentpfad: keine Anfrage an OpenAI und keine Kontingenttabelle/RPC.
 assert.equal(requested.some(u=>/openai|ai_usage|quota|limits/i.test(u)),false);
});

test('duplicate rejects an invalid id and maps a vanished plan from the rpc to 404',async t=>{
 const id='22222222-2222-4222-8222-222222222222';
 const calls=[];
 t.mock.method(globalThis,'fetch',async(url,options={})=>{
  if(url.includes('/auth/'))return Response.json({id:'user-a',email_confirmed_at:'2026-01-01'});
  if(url.includes('/memberships'))return Response.json([{role:'trainer'}]);
  const {pathname}=new URL(url);
  calls.push([options.method||'GET',pathname]);
  if(pathname.endsWith('/training_plans'))return Response.json([{id}]);
  return Response.json({code:'P0002',message:'not found'},{status:404});
 });
 const bad=await storageApi(req({action:'duplicate',id:'not-a-uuid'}));
 assert.equal(bad.status,400);
 assert.deepEqual(calls,[]);
 const gone=await storageApi(req({action:'duplicate',id}));
 assert.equal(gone.status,404);
 assert.match((await gone.json()).error,/nicht mehr vorhanden/);
 assert.deepEqual(calls,[['GET','/rest/v1/training_plans'],['POST','/rest/v1/rpc/duplicate_training_plan']]);
});

test('duplicate and search return a storage error when the database is unavailable',async t=>{
 t.mock.method(globalThis,'fetch',async url=>{
  if(url.includes('/auth/'))return Response.json({id:'user-a',email_confirmed_at:'2026-01-01'});
  if(url.includes('/memberships'))return Response.json([{role:'trainer'}]);
  return Response.json({message:'Database unavailable'},{status:503});
 });
 const post=req({action:'duplicate',id:'22222222-2222-4222-8222-222222222222'});
 for(const request of [post,new Request(post.url+'?q=training',{headers:post.headers})]){
  const response=await storageApi(request);
  assert.equal(response.ok,false);
  assert.match((await response.json()).error,/Daten konnten nicht/);
 }
});

test('GET /api/storage lists a page with the total match count from the database function',async()=>{
 const original=globalThis.fetch;const bodies=[];let page=0;
 try{
  globalThis.fetch=async(url,options={})=>{
   if(url.includes('/auth/'))return Response.json({id:'user-a',email_confirmed_at:'2026-01-01'});
   if(url.includes('/memberships'))return Response.json([{role:'owner'}]);
   assert.match(url,/rpc\/search_training_plans/);
   bodies.push(JSON.parse(options.body));
   page++;
   if(page===1)return Response.json(Array.from({length:50},(_,i)=>({id:`11111111-1111-4111-8111-${String(i).padStart(12,'0')}`,payload:trainingRecord(),created_by:'user-a',total_count:120})));
   if(page===2)return Response.json([]);
   return Response.json([]);
  };
  const headers=new Headers([['x-workspace-id','11111111-1111-4111-8111-111111111111'],[['cook','ie'].join(''),['__Host-trainer-','access'].join('')+'='+'tok'+'en']]);
  const first=await (await storageApi(new Request('https://example.com/api/storage?q=pass&offset=0',{headers}))).json();
  assert.equal(first.records.length,50);assert.equal(first.nextOffset,50);assert.equal(first.total,120);
  assert.deepEqual(bodies[0],{wid:'11111111-1111-4111-8111-111111111111',search:'pass',page_offset:0,page_limit:50});
  // Eine leere Folgeseite kennt die Gesamtzahl nicht und meldet null statt einer falschen Null.
  const end=await (await storageApi(new Request('https://example.com/api/storage?offset=50',{headers}))).json();
  assert.equal(end.records.length,0);assert.equal(end.nextOffset,null);assert.equal(end.total,null);
  // Erste Seite ohne Treffer: null Treffer sind bekannt.
  const empty=await (await storageApi(new Request('https://example.com/api/storage?q=nichts',{headers}))).json();
  assert.equal(empty.records.length,0);assert.equal(empty.total,0);
 }finally{globalThis.fetch=original}
});
