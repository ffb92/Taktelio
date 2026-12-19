import {test} from 'node:test';
import assert from 'node:assert/strict';
import {scoutingApi} from '../worker/scouting.mjs';
import {api} from '../worker/api.mjs';
import {addDays} from '../shared/events.mjs';
import {validObservationDate,validObservationInput,defaultObservationDate,SCOUTING_NOTE_MAX,SCOUTING_OPPONENT_MAX} from '../shared/scouting.mjs';

const ws='11111111-1111-4111-8111-111111111111';
const teamA='22222222-2222-4222-8222-222222222222';
const teamB='33333333-3333-4333-8333-333333333333';
const obsId='44444444-4444-4444-8444-444444444444';
const ORIGIN='https://example.com';
const NO_ACCESS='Scouting ist Trainern der Mannschaft und der Vereinsadministration vorbehalten.';
const NOT_FOUND='Beobachtung nicht gefunden oder abgelaufen.';
const SAVE_FAILED='Beobachtungen konnten nicht geladen oder gespeichert werden. Bitte erneut versuchen.';

const observation=(over={})=>({
 id:obsId,workspace_id:ws,team_id:teamA,team_name:'C-Jugend',observed_on:'2026-12-14',
 opponent:'SV Musterbach',note:'Erste Halbzeit: Kompaktheit ging verloren.',
 created_by:'user-a',created_at:'2026-12-14T20:10:00.000Z',updated_at:'2026-12-14T20:10:00.000Z',
 delete_after:'2027-12-14T20:10:00.000Z',...over,
});

const req=(path,body,{method='POST',from=ORIGIN,cookie='__Host-trainer-access=token'}={})=>new Request(ORIGIN+path,{
 method,
 headers:{origin:from,cookie,'x-workspace-id':ws,'Content-Type':'application/json'},
 ...(method==='POST'?{body:typeof body==='string'?body:JSON.stringify(body??{})}:{}),
});

// Simuliert Auth und PostgREST. Kein Netzwerk, keine echte Datenbank.
function stub({role='trainer',coached=[teamA],teams=[{id:teamA,name:'C-Jugend'},{id:teamB,name:'D-Jugend'}],searchRows=[],getRows=[],insertRows,insertError=null,patchRows=[],patchError=null,searchError=null}={}){
 const calls=[];
 globalThis.fetch=async(url,init={})=>{
  const target=String(url),method=init.method||'GET';
  let body=null;try{body=init.body?JSON.parse(init.body):null}catch{}
  calls.push({url:target,method,body,headers:init.headers||{}});
  if(target.includes('/auth/v1/user'))return Response.json({id:'user-a',email:'a@example.com',email_confirmed_at:'2026-01-01'});
  if(target.includes('/rest/v1/memberships'))return Response.json([{role}]);
  if(target.includes('/rest/v1/team_members'))return Response.json(target.includes('role=eq.coach')?coached.map(id=>({team_id:id})):[]);
  if(target.includes('/rest/v1/rpc/search_scouting_observations')){
   if(searchError)return Response.json({code:searchError},{status:500});
   return Response.json(searchRows);
  }
  if(target.includes('/rest/v1/teams'))return Response.json(teams);
  if(target.includes('/rest/v1/scouting_observations')){
   if(method==='GET')return Response.json(getRows);
   if(method==='POST'){
    if(insertError)return Response.json({code:insertError.code||'XX000',message:'abgelehnt'},{status:insertError.status||400});
    const created=insertRows??[observation({...body,observed_on:body.observed_on||'2026-12-18'})];
    return Response.json(created);
   }
   if(method==='PATCH'){
    if(patchError)return Response.json({code:patchError.code||'XX000',message:'abgelehnt'},{status:patchError.status||400});
    return Response.json(patchRows);
   }
   if(method==='DELETE')return new Response(null,{status:204});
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
const writes=calls=>calls.filter(c=>c.url.includes('/rest/v1/scouting_observations')&&c.method!=='GET');

test('observation validation enforces date, length and type rules with German messages',()=>{
 const today='2026-12-18';
 assert.deepEqual(validObservationDate('2026-12-18',{today}),{ok:true,date:'2026-12-18'});
 assert.deepEqual(validObservationDate('2020-01-01',{today}),{ok:true,date:'2020-01-01'});
 assert.deepEqual(validObservationDate('2019-12-31',{today}),{ok:false,error:'Bitte ein gültiges Datum angeben (JJJJ-MM-TT).'});
 assert.deepEqual(validObservationDate('2026-12-19',{today}),{ok:false,error:'Das Datum darf nicht in der Zukunft liegen.'});
 assert.deepEqual(validObservationDate('2026-02-30',{today}),{ok:false,error:'Bitte ein gültiges Datum angeben (JJJJ-MM-TT).'});
 assert.deepEqual(validObservationDate('14.12.2026',{today}),{ok:false,error:'Bitte ein gültiges Datum angeben (JJJJ-MM-TT).'});
 assert.deepEqual(validObservationDate(20261218,{today}),{ok:false,error:'Bitte ein gültiges Datum angeben (JJJJ-MM-TT).'});
 // Default date is the Berlin calendar day, also shortly after midnight UTC.
 assert.equal(defaultObservationDate(Date.parse('2026-12-17T23:30:00Z')),'2026-12-18');
 // Feldreihenfolge date → opponent → note; null/fehlend wird zu ''.
 assert.deepEqual(validObservationInput({opponent:null,note:undefined},{today}),{ok:true,date:undefined,opponent:'',note:''});
 assert.deepEqual(validObservationInput({date:'2026-12-01',opponent:' SV Musterbach ',note:' Text '},{today}),{ok:true,date:'2026-12-01',opponent:'SV Musterbach',note:'Text'});
 assert.equal(validObservationInput({opponent:'x'.repeat(SCOUTING_OPPONENT_MAX+1)},{today}).error,'Gegner: höchstens 120 Zeichen.');
 assert.equal(validObservationInput({note:'x'.repeat(SCOUTING_NOTE_MAX+1)},{today}).error,'Freitext: höchstens 1.000 Zeichen.');
 assert.equal(validObservationInput({opponent:5},{today}).error,'Gegner: höchstens 120 Zeichen.');
 assert.equal(validObservationInput({note:['x']},{today}).error,'Freitext: höchstens 1.000 Zeichen.');
 assert.equal(validObservationInput({note:'x',opponent:7},{today}).error,'Gegner: höchstens 120 Zeichen.');
 assert.equal(validObservationInput({},{mode:'update',today}).error,'Bitte ein gültiges Datum angeben (JJJJ-MM-TT).');
 assert.ok(validObservationInput({note:'a'.repeat(SCOUTING_NOTE_MAX),opponent:'o'.repeat(SCOUTING_OPPONENT_MAX)},{today}).ok);
});

test('scouting endpoints require a session and reject wrong methods, paths and origins early',async()=>{
 const original=globalThis.fetch;let calls=0;
 globalThis.fetch=async()=>{calls++;return Response.json({msg:'invalid'},{status:401})};
 try{
  const anonymous=await api(new Request(ORIGIN+'/api/scouting/observations'),{});
  assert.equal(anonymous.status,401);
  assert.equal((await anonymous.json()).error,'Bitte anmelden.');
  assert.equal(calls,0);
 }finally{globalThis.fetch=original}
 // Methode, Pfad und Origin werden vor jedem Datenbankzugriff geprüft.
 await withStub({},async dbCalls=>{
  assert.equal((await scoutingApi(req('/api/scouting/observations',undefined,{method:'PUT'}))).status,405);
  assert.equal((await scoutingApi(req('/api/scouting/observations/missing',undefined,{method:'GET'}))).status,404);
  const foreign=await scoutingApi(req('/api/scouting/observations',{action:'create'},{from:'https://evil.example'}));
  assert.equal(foreign.status,403);
  assert.equal((await foreign.json()).error,'Anfrage nicht erlaubt.');
  const onlyOne=dbCalls.filter(c=>c.url.includes('/rest/v1/'));
  assert.equal(onlyOne.length,0);
 });
});

test('players and trainers without a coach row receive 403 on every endpoint',async()=>{
 for(const options of [{role:'player',coached:[]},{role:'trainer',coached:[]}]){
  await withStub({...options,teams:[{id:teamA,name:'C-Jugend'}]},async calls=>{
   for(const [path,body,method] of [
    ['/api/scouting/observations',undefined,'GET'],
    ['/api/scouting/observations/detail?id='+obsId,undefined,'GET'],
    ['/api/scouting/observations',{action:'create'},'POST'],
    ['/api/scouting/observations',{action:'update',id:obsId,date:'2026-12-01'},'POST'],
    ['/api/scouting/observations',{action:'delete',id:obsId},'POST'],
   ]){
    const response=await scoutingApi(req(path,body,{method}));
    assert.equal(response.status,403,path+' '+method);
    assert.equal((await response.json()).error,NO_ACCESS);
    assert.equal(response.headers.get('cache-control'),'no-store');
   }
   assert.equal(writes(calls).length,0);
   assert.ok(!calls.some(c=>c.url.includes('rpc/search_scouting_observations')));
  });
 }
});

test('list forwards filters to the search function and returns only the caller\'s writable teams',async()=>{
 const row=observation();
 await withStub({role:'trainer',coached:[teamA],teams:[{id:teamB,name:'D-Jugend'},{id:teamA,name:'C-Jugend'}],searchRows:Array.from({length:10},()=>row)},async calls=>{
  const response=await scoutingApi(req('/api/scouting/observations?q=%20Pressing%20&gegner=SV%20Muster&teamId='+teamA+'&sort=datum_auf&limit=10&offset=20',undefined,{method:'GET'}));
  assert.equal(response.status,200);
  assert.equal(response.headers.get('content-type'),'application/json');
  assert.equal(response.headers.get('cache-control'),'no-store');
  const data=await response.json();
  const rpcCall=calls.find(c=>c.url.includes('rpc/search_scouting_observations'));
  assert.deepEqual(rpcCall.body,{wid:ws,search:'Pressing',opponent:'SV Muster',team:teamA,sort:'datum_auf',page_offset:20,page_limit:10});
  assert.equal(data.role,'trainer');
  assert.deepEqual(data.teams,[{id:teamA,name:'C-Jugend'}]);
  assert.equal(data.limit,10);assert.equal(data.offset,20);assert.equal(data.nextOffset,30);
  assert.equal(data.observations.length,10);
  assert.deepEqual(Object.keys(data.observations[0]).sort(),['createdAt','createdBy','date','deleteAfter','id','note','opponent','teamId','teamName','updatedAt'].sort());
  assert.equal(data.observations[0].date,'2026-12-14');
  assert.equal(data.observations[0].teamName,'C-Jugend');
 });
 await withStub({role:'owner',coached:[],teams:[{id:teamB,name:'D-Jugend'},{id:teamA,name:'C-Jugend'}],searchRows:[row]},async calls=>{
  const response=await scoutingApi(req('/api/scouting/observations',undefined,{method:'GET'}));
  assert.equal(response.status,200);
  const data=await response.json();
  const rpcCall=calls.find(c=>c.url.includes('rpc/search_scouting_observations'));
  assert.deepEqual(rpcCall.body,{wid:ws,search:'',opponent:'',team:null,sort:'datum_ab',page_offset:0,page_limit:50});
  assert.deepEqual(data.teams,[{id:teamA,name:'C-Jugend'},{id:teamB,name:'D-Jugend'}]);
  assert.equal(data.nextOffset,null);
 });
 // Spieler mit ausdrücklicher coach-Zeile zählt als Coach dieser Mannschaft.
 await withStub({role:'player',coached:[teamB],teams:[{id:teamA,name:'C-Jugend'},{id:teamB,name:'D-Jugend'}],searchRows:[]},async()=>{
  const response=await scoutingApi(req('/api/scouting/observations',undefined,{method:'GET'}));
  assert.equal(response.status,200);
  const data=await response.json();
  assert.deepEqual(data.teams,[{id:teamB,name:'D-Jugend'}]);
 });
});

test('list rejects invalid query parameters with the documented messages',async()=>{
 await withStub({role:'owner',coached:[]},async calls=>{
  const cases=[
   ['q='+'x'.repeat(101),'Suche: höchstens 100 Zeichen.'],
   ['gegner='+'x'.repeat(101),'Suche: höchstens 100 Zeichen.'],
   ['sort=foo','Ungültige Sortierung.'],
   ['sort=','Ungültige Sortierung.'],
   ['limit=0','Ungültige Seitenangabe.'],
   ['limit=101','Ungültige Seitenangabe.'],
   ['limit=abc','Ungültige Seitenangabe.'],
   ['limit=2.5','Ungültige Seitenangabe.'],
   ['offset=-1','Ungültige Seitenangabe.'],
   ['offset=100001','Ungültige Seitenangabe.'],
   ['teamId=keine-uuid','Ungültige Mannschaft.'],
  ];
  for(const [query,message] of cases){
   const response=await scoutingApi(req('/api/scouting/observations?'+query,undefined,{method:'GET'}));
   assert.equal(response.status,400,query);
   assert.equal((await response.json()).error,message,query);
  }
  assert.ok(!calls.some(c=>c.url.includes('rpc/search_scouting_observations')));
 });
});

test('detail rejects invalid ids with 400 and unknown ids with 404, otherwise adds teamName',async()=>{
 await withStub({role:'owner',coached:[],getRows:[]},async calls=>{
  const invalid=await scoutingApi(req('/api/scouting/observations/detail?id=nope',undefined,{method:'GET'}));
  assert.equal(invalid.status,400);
  assert.equal((await invalid.json()).error,'Ungültige Beobachtung.');
  const missing=await scoutingApi(req('/api/scouting/observations/detail?id='+obsId,undefined,{method:'GET'}));
  assert.equal(missing.status,404);
  assert.equal((await missing.json()).error,NOT_FOUND);
  const detailCall=calls.find(c=>c.url.includes('/rest/v1/scouting_observations'));
  assert.ok(detailCall.url.includes('id=eq.'+obsId));
  assert.ok(detailCall.url.includes('workspace_id=eq.'+ws));
  assert.ok(detailCall.url.includes('delete_after=gt.'));
 });
 await withStub({role:'owner',coached:[],getRows:[observation({team_name:undefined})]},async()=>{
  const response=await scoutingApi(req('/api/scouting/observations/detail?id='+obsId,undefined,{method:'GET'}));
  assert.equal(response.status,200);
  const data=await response.json();
  assert.equal(data.observation.teamName,'C-Jugend');
  assert.deepEqual(Object.keys(data.observation).sort(),['createdAt','createdBy','date','deleteAfter','id','note','opponent','teamId','teamName','updatedAt'].sort());
 });
});

test('create derives workspace, creator and single team from the session and leaves the date to the database default',async()=>{
 await withStub({role:'trainer',coached:[teamA],teams:[{id:teamA,name:'C-Jugend'}]},async calls=>{
  const response=await scoutingApi(req('/api/scouting/observations',{action:'create',opponent:' SV Musterbach ',note:' Zweite Halbzeit '}));
  assert.equal(response.status,200);
  const write=calls.find(c=>c.method==='POST'&&c.url.endsWith('/rest/v1/scouting_observations'));
  assert.deepEqual(write.body,{workspace_id:ws,team_id:teamA,created_by:'user-a',opponent:'SV Musterbach',note:'Zweite Halbzeit'});
  assert.ok(!('observed_on' in write.body));
  const data=await response.json();
  assert.equal(data.observation.date,'2026-12-18');
  assert.equal(data.observation.teamName,'C-Jugend');
  assert.equal(data.observation.createdBy,'user-a');
 });
 await withStub({role:'trainer',coached:[teamA],teams:[{id:teamA,name:'C-Jugend'}]},async calls=>{
  const response=await scoutingApi(req('/api/scouting/observations',{action:'create',date:'2026-12-01',teamId:teamA}));
  assert.equal(response.status,200);
  const write=calls.find(c=>c.method==='POST'&&c.url.endsWith('/rest/v1/scouting_observations'));
  assert.equal(write.body.observed_on,'2026-12-01');
  assert.equal(write.body.opponent,'');
  assert.equal(write.body.note,'');
 });
});

test('create enforces team selection and team write rights',async()=>{
 await withStub({role:'trainer',coached:[teamA,teamB]},async calls=>{
  const response=await scoutingApi(req('/api/scouting/observations',{action:'create',date:'2026-12-01'}));
  assert.equal(response.status,400);
  assert.equal((await response.json()).error,'Bitte eine Mannschaft wählen.');
  assert.equal(writes(calls).length,0);
 });
 await withStub({role:'owner',coached:[],teams:[]},async()=>{
  const response=await scoutingApi(req('/api/scouting/observations',{action:'create',date:'2026-12-01'}));
  assert.equal(response.status,400);
  assert.equal((await response.json()).error,'Bitte zuerst eine Mannschaft anlegen.');
 });
 await withStub({role:'trainer',coached:[teamA]},async()=>{
  const foreign=await scoutingApi(req('/api/scouting/observations',{action:'create',date:'2026-12-01',teamId:teamB}));
  assert.equal(foreign.status,403);
  assert.equal((await foreign.json()).error,'Keine Berechtigung für diese Mannschaft.');
  const invalid=await scoutingApi(req('/api/scouting/observations',{action:'create',date:'2026-12-01',teamId:'keine-uuid'}));
  assert.equal(invalid.status,400);
  assert.equal((await invalid.json()).error,'Ungültige Mannschaft.');
 });
});

test('create validates fields, action and body limits on the server',async()=>{
 await withStub({role:'trainer',coached:[teamA]},async calls=>{
  const today=defaultObservationDate();
  const cases=[
   [{action:'create',date:addDays(today,1)},'Das Datum darf nicht in der Zukunft liegen.'],
   [{action:'create',date:'2026-02-30'},'Bitte ein gültiges Datum angeben (JJJJ-MM-TT).'],
   [{action:'create',date:'14.12.2026'},'Bitte ein gültiges Datum angeben (JJJJ-MM-TT).'],
   [{action:'create',date:20261218},'Bitte ein gültiges Datum angeben (JJJJ-MM-TT).'],
   [{action:'create',date:'2026-12-01',note:'x'.repeat(1001)},'Freitext: höchstens 1.000 Zeichen.'],
   [{action:'create',date:'2026-12-01',opponent:'x'.repeat(121)},'Gegner: höchstens 120 Zeichen.'],
   [{action:'create',date:'2026-12-01',opponent:12},'Gegner: höchstens 120 Zeichen.'],
   [{action:'create',date:'2026-12-01',note:{} },'Freitext: höchstens 1.000 Zeichen.'],
   [{action:'foo'},'Unbekannte Aktion.'],
  ];
  for(const [body,message] of cases){
   const response=await scoutingApi(req('/api/scouting/observations',body));
   assert.equal(response.status,400,JSON.stringify(body).slice(0,60));
   assert.equal((await response.json()).error,message);
  }
  const tooBig=await scoutingApi(req('/api/scouting/observations',{action:'create',note:'x'.repeat(8100)}));
  assert.equal(tooBig.status,413);
  assert.equal((await tooBig.json()).error,'Anfrage zu groß.');
  const invalidJson=await scoutingApi(req('/api/scouting/observations','{kaputt'));
  assert.equal(invalidJson.status,400);
  assert.equal((await invalidJson.json()).error,'Ungültige Anfrage.');
  const arrayBody=await scoutingApi(req('/api/scouting/observations','[]'));
  assert.equal(arrayBody.status,400);
  assert.equal((await arrayBody.json()).error,'Ungültige Anfrage.');
  assert.equal(writes(calls).length,0);
  // Grenzen exakt angenommen, unbekannte Felder ignoriert.
  const ok=await scoutingApi(req('/api/scouting/observations',{action:'create',date:'2026-12-01',opponent:'o'.repeat(120),note:'n'.repeat(1000),created_by:'fremd',workspace_id:'fremd',extra:true}));
  assert.equal(ok.status,200);
  const write=calls.find(c=>c.method==='POST'&&c.url.endsWith('/rest/v1/scouting_observations'));
  assert.equal(write.body.created_by,'user-a');
  assert.equal(write.body.workspace_id,ws);
  assert.equal(Object.hasOwn(write.body,'extra'),false);
 });
});

test('update sends only editable fields, requires a date and ignores a different team',async()=>{
 await withStub({role:'trainer',coached:[teamA],patchRows:[observation({note:'Neu',observed_on:'2026-12-02'})]},async calls=>{
  const missingDate=await scoutingApi(req('/api/scouting/observations',{action:'update',id:obsId,opponent:'SV'}));
  assert.equal(missingDate.status,400);
  assert.equal((await missingDate.json()).error,'Bitte ein gültiges Datum angeben (JJJJ-MM-TT).');
  assert.equal(writes(calls).length,0);
  const invalidId=await scoutingApi(req('/api/scouting/observations',{action:'update',id:'nope',date:'2026-12-02'}));
  assert.equal(invalidId.status,400);
  assert.equal((await invalidId.json()).error,'Ungültige Beobachtung.');
  const response=await scoutingApi(req('/api/scouting/observations',{action:'update',id:obsId,date:'2026-12-02',opponent:' SV Musterbach ',note:'Neu',teamId:teamB,created_by:'fremd'}));
  assert.equal(response.status,200);
  const write=calls.find(c=>c.method==='PATCH');
  assert.deepEqual(write.body,{observed_on:'2026-12-02',opponent:'SV Musterbach',note:'Neu'});
  assert.ok(write.url.includes('id=eq.'+obsId));
  assert.ok(write.url.includes('workspace_id=eq.'+ws));
  assert.ok(write.url.includes('delete_after=gt.'));
  const data=await response.json();
  assert.equal(data.observation.note,'Neu');
  assert.equal(data.observation.date,'2026-12-02');
  assert.equal(data.observation.teamName,'C-Jugend');
 });
 await withStub({role:'trainer',coached:[teamA],patchRows:[]},async()=>{
  const response=await scoutingApi(req('/api/scouting/observations',{action:'update',id:obsId,date:'2026-12-02'}));
  assert.equal(response.status,404);
  assert.equal((await response.json()).error,NOT_FOUND);
 });
});

test('delete checks visibility first and then removes the row hard',async()=>{
 await withStub({role:'trainer',coached:[teamA],getRows:[{id:obsId}]},async calls=>{
  const response=await scoutingApi(req('/api/scouting/observations',{action:'delete',id:obsId}));
  assert.equal(response.status,200);
  assert.deepEqual(await response.json(),{ok:true});
  const check=calls.find(c=>c.method==='GET'&&c.url.includes('/rest/v1/scouting_observations'));
  assert.ok(check.url.includes('id=eq.'+obsId));
  assert.ok(check.url.includes('workspace_id=eq.'+ws));
  assert.ok(check.url.includes('delete_after=gt.'));
  const remove=calls.find(c=>c.method==='DELETE');
  assert.ok(remove.url.includes('id=eq.'+obsId));
  assert.ok(remove.url.includes('workspace_id=eq.'+ws));
  assert.equal(remove.headers.Prefer,'return=minimal');
 });
 await withStub({role:'trainer',coached:[teamA],getRows:[]},async calls=>{
  const response=await scoutingApi(req('/api/scouting/observations',{action:'delete',id:obsId}));
  assert.equal(response.status,404);
  assert.equal((await response.json()).error,NOT_FOUND);
  assert.ok(!calls.some(c=>c.method==='DELETE'));
  const invalid=await scoutingApi(req('/api/scouting/observations',{action:'delete',id:'nope'}));
  assert.equal(invalid.status,400);
  assert.equal((await invalid.json()).error,'Ungültige Beobachtung.');
 });
});

test('database refusals map to clear messages and logs never contain note or opponent text',async()=>{
 const logged=[];const originalLog=console.error;console.error=(...args)=>logged.push(args.map(String).join(' '));
 try{
  await withStub({role:'trainer',coached:[teamA],insertError:{code:'42501',status:403}},async()=>{
   const response=await scoutingApi(req('/api/scouting/observations',{action:'create',date:'2026-12-01',note:'Geheime Notiz',opponent:'Geheimer Gegner'}));
   assert.equal(response.status,403);
   assert.equal((await response.json()).error,NO_ACCESS);
  });
  await withStub({role:'trainer',coached:[teamA],insertError:{code:'23514',status:400}},async()=>{
   const response=await scoutingApi(req('/api/scouting/observations',{action:'create',date:'2026-12-01'}));
   assert.equal(response.status,400);
   assert.equal((await response.json()).error,'Bitte ein gültiges Datum angeben (JJJJ-MM-TT).');
  });
  await withStub({role:'trainer',coached:[teamA],insertError:{code:'XX000',status:500}},async()=>{
   const response=await scoutingApi(req('/api/scouting/observations',{action:'create',date:'2026-12-01',note:'Geheime Notiz',opponent:'Geheimer Gegner'}));
   assert.equal(response.status,503);
   const data=await response.json();
   assert.ok(data.error.startsWith(SAVE_FAILED+' (500'));
   assert.equal(response.headers.get('cache-control'),'no-store');
  });
  await withStub({role:'owner',coached:[],searchError:'XX000'},async()=>{
   const response=await scoutingApi(req('/api/scouting/observations',undefined,{method:'GET'}));
   assert.equal(response.status,503);
   assert.ok((await response.json()).error.startsWith(SAVE_FAILED+' (500'));
  });
  assert.ok(logged.length>0);
  const joined=logged.join('\n');
  assert.ok(!joined.includes('Geheime Notiz'));
  assert.ok(!joined.includes('Geheimer Gegner'));
 }finally{console.error=originalLog}
});

test('a missing scouting schema reads as not yet enabled and never exposes database codes',async()=>{
 const logged=[];const originalLog=console.error;console.error=(...args)=>logged.push(args.map(String).join(' '));
 try{
  await withStub({role:'trainer',coached:[teamA],searchError:'PGRST202'},async()=>{
   const response=await scoutingApi(req('/api/scouting/observations',undefined,{method:'GET'}));
   assert.equal(response.status,503);
   const data=await response.json();
   assert.equal(data.error,'Scouting ist noch nicht freigeschaltet.');
   assert.equal(data.code,'unavailable');
   assert.ok(!JSON.stringify(data).includes('PGRST'));
  });
  await withStub({role:'trainer',coached:[teamA],insertError:{code:'PGRST202',status:404}},async()=>{
   const response=await scoutingApi(req('/api/scouting/observations',{action:'create',date:'2026-12-01'}));
   assert.equal(response.status,503);
   const data=await response.json();
   assert.equal(data.error,'Scouting ist noch nicht freigeschaltet.');
   assert.equal(data.code,'unavailable');
  });
  assert.equal(logged.length,0);
 }finally{console.error=originalLog}
});
