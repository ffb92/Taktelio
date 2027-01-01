import {test} from 'node:test';
import assert from 'node:assert/strict';
import {tacticsApi} from '../worker/tactics.mjs';
import {api} from '../worker/api.mjs';

const ws='11111111-1111-4111-8111-111111111111';
const teamA='22222222-2222-4222-8222-222222222222';
const teamB='33333333-3333-4333-8333-333333333333';
const boardId='44444444-4444-4444-8444-444444444444';
const lineupId='55555555-5555-4555-8555-555555555555';
const ORIGIN='https://example.com';

const PLAYER_FORBIDDEN='Dieser Bereich ist Trainern vorbehalten.';
const TEAM_FORBIDDEN='Keine Berechtigung für diese Mannschaft.';
const NOT_FOUND='Eintrag nicht gefunden.';
const NOT_OWNER='Nur der Ersteller kann diesen Eintrag ändern.';
const NOT_RELEASED='Taktik ist noch nicht freigeschaltet.';
const SAVE_FAILED='Taktik konnte nicht gespeichert werden. Bitte erneut versuchen.';

const diagram={caption:'',objects:[{x:10,y:20,label:'1',kind:'player',team:1}],arrows:[]};
const slots=Array.from({length:11},(_,i)=>({x:i*8,y:50,label:String(i+1)}));

const board=(over={})=>({
 id:boardId,workspace_id:ws,created_by:'user-a',name:'Spielzug',team_id:teamA,
 formation:'4-4-2',diagram,created_at:'2026-12-27T10:00:00.000Z',updated_at:'2026-12-27T10:00:00.000Z',...over,
});
const lineup=(over={})=>({
 id:lineupId,workspace_id:ws,created_by:'user-a',name:'Startelf',team_id:teamA,
 formation:'4-4-2',slots,created_at:'2026-12-27T10:00:00.000Z',updated_at:'2026-12-27T10:00:00.000Z',...over,
});

const req=(path,body,{method='GET',from=ORIGIN,cookie='__Host-trainer-access=token'}={})=>new Request(ORIGIN+path,{
 method,
 headers:{origin:from,cookie,'x-workspace-id':ws,'Content-Type':'application/json'},
 ...(body!==undefined?{body:typeof body==='string'?body:JSON.stringify(body)}:{}),
});

// Simuliert Auth und PostgREST. Kein Netzwerk, keine echte Datenbank.
function stub({role='trainer',coached=[teamA],teams=[{id:teamA,name:'C-Jugend'},{id:teamB,name:'D-Jugend'}],
 listRows=[],getRows=[],insertRows,insertError=null,patchRows,patchError=null,listError=null}={}){
 const calls=[];
 globalThis.fetch=async(url,init={})=>{
  const target=String(url),method=init.method||'GET';
  let body=null;try{body=init.body?JSON.parse(init.body):null}catch{}
  calls.push({url:target,method,body,headers:init.headers||{}});
  if(target.includes('/auth/v1/user'))return Response.json({id:'user-a',email:'a@example.com',email_confirmed_at:'2026-01-01'});
  if(target.includes('/rest/v1/memberships'))return Response.json([{role}]);
  if(target.includes('/rest/v1/team_members'))return Response.json(coached.map(id=>({team_id:id,user_id:'user-a',role:'coach'})));
  if(target.includes('/rest/v1/team_permissions'))return Response.json([]);
  if(target.includes('/rest/v1/teams'))return Response.json(teams);
  if(target.includes('/rest/v1/tactic_boards')||target.includes('/rest/v1/lineups')){
   const isBoard=target.includes('/rest/v1/tactic_boards');
   const table=isBoard?'tactic_boards':'lineups';
   const fallback=row=>isBoard?board(row):lineup(row);
   const isDetail=/\?id=eq\./.test(target);
   if(method==='GET'){
    if(listError&&!isDetail)return Response.json({code:listError,message:'abgelehnt'},{status:listError==='PGRST205'?404:500});
    return Response.json(isDetail?getRows:listRows);
   }
   if(method==='POST'){
    if(insertError)return Response.json({code:insertError.code||'XX000',message:'abgelehnt'},{status:insertError.status||400});
    const created=insertRows??[fallback({...body,id:isBoard?boardId:lineupId,created_at:'2026-12-27T10:00:00.000Z',updated_at:'2026-12-27T10:00:00.000Z'})];
    return Response.json(created);
   }
   if(method==='PATCH'){
    if(patchError)return Response.json({code:patchError.code||'XX000',message:'abgelehnt'},{status:patchError.status||400});
    const updated=patchRows??[fallback({...body,id:boardId})];
    return Response.json(updated);
   }
   if(method==='DELETE')return new Response(null,{status:204});
   throw Error('Unexpected method '+method+' on '+table);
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
const tableCalls=(calls,table)=>calls.filter(c=>c.url.includes('/rest/v1/'+table));
const writes=(calls,table)=>tableCalls(calls,table).filter(c=>c.method!=='GET');

test('GET /api/tactics/boards liefert sichtbare Bretter mit isOwner und teamName, ohne diagram',async()=>{
 const own=board({id:boardId,created_by:'user-a'});
 const shared=board({id:lineupId,created_by:'user-b'});
 await withStub({role:'trainer',coached:[teamA],listRows:[own,shared]},async calls=>{
  const response=await tacticsApi(req('/api/tactics/boards'));
  assert.equal(response.status,200);
  assert.equal(response.headers.get('content-type'),'application/json');
  assert.equal(response.headers.get('cache-control'),'no-store');
  const data=await response.json();
  assert.equal(data.boards.length,2);
  assert.equal(data.boards[0].isOwner,true);
  assert.equal(data.boards[1].isOwner,false);
  assert.equal(data.boards[0].teamName,'C-Jugend');
  assert.equal(data.boards[1].teamName,'C-Jugend');
  assert.equal(Object.hasOwn(data.boards[0],'diagram'),false);
  assert.equal(Object.hasOwn(data.boards[0],'slots'),false);
  assert.deepEqual(Object.keys(data.boards[0]).sort(),['createdBy','formation','id','isOwner','name','teamId','teamName','updatedAt','pinned','pinnedAt'].sort());
  const list=calls.find(c=>c.method==='GET'&&c.url.includes('/rest/v1/tactic_boards'));
  assert.ok(list.url.includes('workspace_id=eq.'+ws));
  assert.ok(list.url.includes('order=updated_at.desc'));
 });
});

test('GET /api/tactics/boards?id= liefert geteiltes Brett mit diagram und 404 bei fehlender Zeile',async()=>{
 await withStub({role:'trainer',coached:[teamA],getRows:[board({created_by:'user-b'})]},async calls=>{
  const response=await tacticsApi(req('/api/tactics/boards?id='+boardId));
  assert.equal(response.status,200);
  const data=await response.json();
  assert.deepEqual(data.board.diagram,diagram);
  assert.equal(data.board.isOwner,false);
  assert.equal(data.board.teamName,'C-Jugend');
  const call=calls.find(c=>c.method==='GET'&&c.url.includes('/rest/v1/tactic_boards'));
  assert.ok(call.url.includes('id=eq.'+boardId));
 });
 await withStub({role:'trainer',coached:[teamA],getRows:[]},async()=>{
  const response=await tacticsApi(req('/api/tactics/boards?id='+boardId));
  assert.equal(response.status,404);
  assert.equal((await response.json()).error,NOT_FOUND);
 });
});

test('POST /api/tactics/boards normalisiert Name, Zeichnung und Sessionfelder',async()=>{
 await withStub({role:'trainer',coached:[teamA],insertRows:[board()]},async calls=>{
  const response=await tacticsApi(req('/api/tactics/boards',{name:'  Spielzug  ',teamId:teamA,formation:'4-4-2',diagram:{objects:[],arrows:[]},created_by:'fremd',workspace_id:'fremd'},{method:'POST'}));
  assert.equal(response.status,200);
  const write=calls.find(c=>c.method==='POST'&&c.url.includes('/rest/v1/tactic_boards'));
  assert.deepEqual(write.body,{
   workspace_id:ws,created_by:'user-a',name:'Spielzug',team_id:teamA,formation:'4-4-2',
   diagram:{caption:'',objects:[],arrows:[]},
  });
  const data=await response.json();
  assert.equal(data.board.name,'Spielzug');
  assert.equal(data.board.teamId,teamA);
  assert.equal(data.board.teamName,'C-Jugend');
  assert.equal(data.board.isOwner,true);
  assert.deepEqual(data.board.diagram,diagram);
 });
});

test('POST verweigert nicht gecoachte Mannschaften und ungueltige Eingaben',async()=>{
 await withStub({role:'trainer',coached:[teamA]},async calls=>{
  const forbidden=await tacticsApi(req('/api/tactics/boards',{name:'Spielzug',teamId:teamB,formation:'4-4-2',diagram:{objects:[],arrows:[]}},{method:'POST'}));
  assert.equal(forbidden.status,403);
  assert.equal((await forbidden.json()).error,TEAM_FORBIDDEN);
  assert.equal(writes(calls,'tactic_boards').length,0);

  const cases=[
   [{name:'   ',teamId:null,formation:'4-4-2',diagram:{objects:[],arrows:[]}},'Bitte einen Namen mit höchstens 80 Zeichen angeben.'],
   [{name:'x'.repeat(81),teamId:null,formation:'4-4-2',diagram:{objects:[],arrows:[]}},'Bitte einen Namen mit höchstens 80 Zeichen angeben.'],
   [{name:'Spielzug',teamId:null,formation:'5-5-5',diagram:{objects:[],arrows:[]}},'Bitte eine Formation wählen.'],
   [{name:'Spielzug',teamId:null,formation:'4-4-2',diagram:'x'},'Die Zeichnung fehlt.'],
   [{name:'Spielzug',teamId:null,formation:'4-4-2',diagram:[]},'Die Zeichnung fehlt.'],
  ];
  for(const [body,message] of cases){
   const response=await tacticsApi(req('/api/tactics/boards',body,{method:'POST'}));
   assert.equal(response.status,400,JSON.stringify(body).slice(0,80));
   assert.equal((await response.json()).error,message);
  }
  const tooBig=await tacticsApi(req('/api/tactics/boards',JSON.stringify({name:'Spielzug',teamId:null,formation:'4-4-2',diagram:{objects:[],arrows:[]},pad:'x'.repeat(20001)}),{method:'POST'}));
  assert.equal(tooBig.status,413);
  assert.equal((await tooBig.json()).error,'Anfrage zu groß.');
  assert.equal(writes(calls,'tactic_boards').length,0);
 });
});

test('POST /api/tactics/lineups verlangt genau elf Plaetze und speichert slots',async()=>{
 await withStub({role:'trainer',coached:[teamA]},async calls=>{
  const response=await tacticsApi(req('/api/tactics/lineups',{name:'Startelf',teamId:teamA,formation:'4-4-2',slots:slots.slice(0,10)},{method:'POST'}));
  assert.equal(response.status,400);
  assert.equal((await response.json()).error,'Die Aufstellung braucht genau 11 Plätze.');
  assert.equal(writes(calls,'lineups').length,0);
 });
 await withStub({role:'trainer',coached:[teamA],insertRows:[lineup()]},async calls=>{
  const response=await tacticsApi(req('/api/tactics/lineups',{name:' Startelf ',teamId:teamA,formation:'4-4-2',slots},{method:'POST'}));
  assert.equal(response.status,200);
  const write=calls.find(c=>c.method==='POST'&&c.url.includes('/rest/v1/lineups'));
  assert.equal(write.body.name,'Startelf');
  assert.equal(write.body.team_id,teamA);
  assert.equal(write.body.slots.length,11);
  const data=await response.json();
  assert.equal(data.lineup.name,'Startelf');
  assert.equal(data.lineup.slots.length,11);
  assert.equal(data.lineup.teamName,'C-Jugend');
 });
});

test('PUT auf fremdes Brett ergibt 403 ohne PATCH, eigenes Brett speichert mit updated_at',async()=>{
 await withStub({role:'trainer',coached:[teamA],getRows:[board({created_by:'user-b'})]},async calls=>{
  const response=await tacticsApi(req('/api/tactics/boards',{id:boardId,name:'Neu',teamId:null,formation:'4-3-3',diagram,},{method:'PUT'}));
  assert.equal(response.status,403);
  assert.equal((await response.json()).error,NOT_OWNER);
  assert.ok(!calls.some(c=>c.method==='PATCH'));
 });
 await withStub({role:'trainer',coached:[teamA],getRows:[board()],patchRows:[board({name:'Neu',team_id:null,formation:'4-3-3',updated_at:'2026-12-27T12:00:00.000Z'})]},async calls=>{
  const before=Date.now();
  const response=await tacticsApi(req('/api/tactics/boards',{id:boardId,name:' Neu ',teamId:null,formation:'4-3-3',diagram},{method:'PUT'}));
  assert.equal(response.status,200);
  const write=calls.find(c=>c.method==='PATCH');
  assert.ok(write.url.includes('id=eq.'+boardId));
  assert.ok(write.url.includes('workspace_id=eq.'+ws));
  assert.equal(write.body.name,'Neu');
  assert.equal(write.body.team_id,null);
  assert.equal(write.body.formation,'4-3-3');
  assert.deepEqual(write.body.diagram,{caption:'',objects:[{x:10,y:20,label:'1',kind:'player',team:1}],arrows:[]});
  assert.ok(typeof write.body.updated_at==='string');
  assert.ok(!Number.isNaN(Date.parse(write.body.updated_at)));
  assert.ok(Date.parse(write.body.updated_at)>=before-1000);
  assert.equal(Object.hasOwn(write.body,'created_by'),false);
  assert.equal(Object.hasOwn(write.body,'workspace_id'),false);
  const data=await response.json();
  assert.equal(data.board.name,'Neu');
  assert.equal(data.board.teamName,null);
 });

 await withStub({role:'trainer',coached:[teamA],getRows:[]},async calls=>{
  const response=await tacticsApi(req('/api/tactics/boards',{id:boardId,name:'Neu',teamId:null,formation:'4-3-3',diagram},{method:'PUT'}));
  assert.equal(response.status,404);
  assert.equal((await response.json()).error,NOT_FOUND);
  assert.ok(!calls.some(c=>c.method==='PATCH'));
 });
});

test('DELETE prueft Ersteller und loescht nur das eigene Brett',async()=>{
 await withStub({role:'trainer',coached:[teamA],getRows:[board({created_by:'user-b'})]},async calls=>{
  const response=await tacticsApi(req('/api/tactics/boards?id='+boardId,undefined,{method:'DELETE'}));
  assert.equal(response.status,403);
  assert.equal((await response.json()).error,NOT_OWNER);
  assert.ok(!calls.some(c=>c.method==='DELETE'));
 });
 await withStub({role:'trainer',coached:[teamA],getRows:[board()]},async calls=>{
  const response=await tacticsApi(req('/api/tactics/boards?id='+boardId,undefined,{method:'DELETE'}));
  assert.equal(response.status,200);
  assert.deepEqual(await response.json(),{ok:true});
  const remove=calls.find(c=>c.method==='DELETE');
  assert.ok(remove.url.includes('id=eq.'+boardId));
  assert.ok(remove.url.includes('workspace_id=eq.'+ws));
 });
 await withStub({role:'trainer',coached:[teamA],getRows:[]},async calls=>{
  const response=await tacticsApi(req('/api/tactics/lineups?id='+lineupId,undefined,{method:'DELETE'}));
  assert.equal(response.status,404);
  assert.equal((await response.json()).error,NOT_FOUND);
  assert.ok(!calls.some(c=>c.method==='DELETE'));
 });
});

test('Spielerrolle erhaelt auf allen Endpunkten 403, auch ueber api()',async()=>{
 await withStub({role:'player',coached:[teamA]},async calls=>{
  for(const [path,body,method] of [
   ['/api/tactics/boards',undefined,'GET'],
   ['/api/tactics/boards?id='+boardId,undefined,'GET'],
   ['/api/tactics/boards',{name:'Spielzug',teamId:null,formation:'4-4-2',diagram:{objects:[],arrows:[]}},'POST'],
   ['/api/tactics/boards',{id:boardId,name:'Neu',teamId:null,formation:'4-4-2',diagram:{objects:[],arrows:[]}},'PUT'],
   ['/api/tactics/boards?id='+boardId,undefined,'DELETE'],
   ['/api/tactics/lineups',undefined,'GET'],
  ]){
   const response=await tacticsApi(req(path,body,{method}));
   assert.equal(response.status,403,path+' '+method);
   assert.equal((await response.json()).error,PLAYER_FORBIDDEN);
   assert.equal(response.headers.get('cache-control'),'no-store');
  }
  assert.equal(writes(calls,'tactic_boards').length+writes(calls,'lineups').length,0);
  const viaApi=await api(req('/api/tactics/boards'),{});
  assert.equal(viaApi.status,403);
  assert.equal((await viaApi.json()).error,PLAYER_FORBIDDEN);
 });
});

test('Methoden, Pfade und fremde Origins werden vor jedem Datenbankzugriff abgewiesen',async()=>{
 await withStub({role:'trainer',coached:[teamA]},async calls=>{
  for(const method of ['HEAD','OPTIONS']){
   const response=await tacticsApi(req('/api/tactics/boards',undefined,{method}));
   assert.equal(response.status,405,method);
   assert.equal((await response.json()).error,'Methode nicht erlaubt.');
  }
  const missing=await tacticsApi(req('/api/tactics/other'));
  assert.equal(missing.status,404);
  const foreign=await tacticsApi(req('/api/tactics/boards',{name:'Spielzug',teamId:null,formation:'4-4-2',diagram:{objects:[],arrows:[]}},{method:'POST',from:'https://evil.example'}));
  assert.equal(foreign.status,403);
  assert.equal((await foreign.json()).error,'Anfrage nicht erlaubt.');
  const foreignDelete=await tacticsApi(req('/api/tactics/boards?id='+boardId,undefined,{method:'DELETE',from:'https://evil.example'}));
  assert.equal(foreignDelete.status,403);
  assert.equal((await foreignDelete.json()).error,'Anfrage nicht erlaubt.');
  assert.equal(calls.filter(c=>c.url.includes('/rest/v1/')).length,0);
 });
});

test('Anheften setzt pinned_at nur am eigenen Eintrag und die Liste zeigt Angeheftete zuerst',async()=>{
 const pinned=board({id:'66666666-6666-4666-8666-666666666666',name:'Fixiert',pinned_at:'2026-12-20T10:00:00.000Z',updated_at:'2026-12-20T10:00:00.000Z'});
 const newest=board({id:boardId,name:'Neu',updated_at:'2026-12-27T10:00:00.000Z'});
 const older=board({id:'77777777-7777-4777-8777-777777777777',name:'Alt',updated_at:'2026-12-21T10:00:00.000Z'});
 await withStub({listRows:[newest,older,pinned]},async()=>{
  const response=await tacticsApi(req('/api/tactics/boards'));
  const data=await response.json();
  assert.deepEqual(data.boards.map(item=>item.name),['Fixiert','Neu','Alt']);
  assert.deepEqual(data.boards.map(item=>item.pinned),[true,false,false]);
  assert.equal(data.boards[0].pinnedAt,'2026-12-20T10:00:00.000Z');
 });
 await withStub({getRows:[{id:boardId,created_by:'user-a'}],patchRows:[board({pinned_at:'2026-12-27T15:00:00.000Z'})]},async calls=>{
  const response=await tacticsApi(req('/api/tactics/boards?id='+boardId,{pinned:true},{method:'PATCH'}));
  assert.equal(response.status,200);
  const data=await response.json();
  assert.equal(data.board.pinned,true);
  const call=calls.find(entry=>entry.method==='PATCH'&&entry.url.includes('/rest/v1/tactic_boards'));
  assert.ok(call);
  assert.equal(typeof call.body.pinned_at,'string');
  assert.ok(!('updated_at' in call.body));
 });
 await withStub({getRows:[{id:lineupId,created_by:'user-a'}],patchRows:[lineup({pinned_at:null})]},async calls=>{
  const response=await tacticsApi(req('/api/tactics/lineups?id='+lineupId,{pinned:false},{method:'PATCH'}));
  assert.equal(response.status,200);
  assert.equal((await response.json()).lineup.pinned,false);
  const call=calls.find(entry=>entry.method==='PATCH');
  assert.equal(call.body.pinned_at,null);
 });
 await withStub({},async calls=>{
  assert.equal((await tacticsApi(req('/api/tactics/boards',{pinned:true},{method:'PATCH'}))).status,400);
  assert.equal((await tacticsApi(req('/api/tactics/boards?id='+boardId,{pinned:'ja'},{method:'PATCH'}))).status,400);
  assert.equal(calls.filter(c=>c.method==='PATCH').length,0);
 });
 await withStub({getRows:[{id:boardId,created_by:'user-b'}]},async calls=>{
  const response=await tacticsApi(req('/api/tactics/boards?id='+boardId,{pinned:true},{method:'PATCH'}));
  assert.equal(response.status,403);
  assert.equal((await response.json()).error,NOT_OWNER);
  assert.equal(calls.filter(c=>c.method==='PATCH').length,0);
 });
 await withStub({},async()=>{
  const foreign=await tacticsApi(req('/api/tactics/boards?id='+boardId,{pinned:true},{method:'PATCH',from:'https://evil.example'}));
  assert.equal(foreign.status,403);
 });
});

test('fehlende Tabelle meldet 503, Datenbankfehler 500 ohne interne Codes',async()=>{
 const logged=[];const originalLog=console.error;console.error=(...args)=>logged.push(args.map(String).join(' '));
 try{
  await withStub({role:'trainer',coached:[teamA],listError:'PGRST205'},async()=>{
   const response=await tacticsApi(req('/api/tactics/boards'));
   assert.equal(response.status,503);
   const data=await response.json();
   assert.equal(data.error,NOT_RELEASED);
   assert.equal(data.code,'unavailable');
   assert.ok(!JSON.stringify(data).includes('PGRST'));
  });
  await withStub({role:'trainer',coached:[teamA],insertError:{code:'XX000',status:500}},async()=>{
   const response=await tacticsApi(req('/api/tactics/boards',{name:'Spielzug',teamId:null,formation:'4-4-2',diagram:{objects:[],arrows:[]}},{method:'POST'}));
   assert.equal(response.status,500);
   const data=await response.json();
   assert.equal(data.error,SAVE_FAILED);
   assert.ok(!JSON.stringify(data).includes('XX000'));
   assert.equal(response.headers.get('cache-control'),'no-store');
  });
  await withStub({role:'trainer',coached:[teamA],insertError:{code:'42501',status:403}},async()=>{
   const response=await tacticsApi(req('/api/tactics/boards',{name:'Spielzug',teamId:null,formation:'4-4-2',diagram:{objects:[],arrows:[]}},{method:'POST'}));
   assert.equal(response.status,403);
   assert.equal((await response.json()).error,TEAM_FORBIDDEN);
  });
  const before=logged.length;
  await withStub({role:'trainer',coached:[teamA],insertRows:[]},async()=>{
   const response=await tacticsApi(req('/api/tactics/boards',{name:'Spielzug',teamId:null,formation:'4-4-2',diagram:{objects:[],arrows:[]}},{method:'POST'}));
   assert.equal(response.status,500);
   const data=await response.json();
   assert.equal(data.error,SAVE_FAILED);
   assert.ok(!JSON.stringify(data).includes('insert returned no row'));
  });
  assert.ok(logged.length>before,'500 ohne upstream wird geloggt');
  assert.ok(logged.at(-1).includes('insert returned no row'));
  assert.ok(logged.length>0);
 }finally{console.error=originalLog}
});
