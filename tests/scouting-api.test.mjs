import {test} from 'node:test';
import assert from 'node:assert/strict';
import {scoutingApi} from '../worker/scouting.mjs';
import {addDays} from '../shared/events.mjs';
import {defaultScoutingDate} from '../shared/scouting.mjs';
import {supabaseConfig} from '../worker/config.mjs';

const ws='11111111-1111-4111-8111-111111111111';
const teamA='22222222-2222-4222-8222-222222222222';
const teamB='33333333-3333-4333-8333-333333333333';
const playerId='44444444-4444-4444-8444-444444444444';
const otherPlayerId='44444444-4444-4444-8444-555555555555';
const noteId='55555555-5555-4555-8555-555555555555';
const ORIGIN='https://example.com';

const PLAYER_FORBIDDEN='Dieser Bereich ist Trainern vorbehalten.';
const TEAM_FORBIDDEN='Keine Berechtigung für diese Mannschaft.';
const NOT_OWNER='Nur der Ersteller kann diesen Eintrag ändern.';
const PLAYER_NOT_FOUND='Spieler nicht gefunden.';
const NOTE_NOT_FOUND='Notiz nicht gefunden.';
const NOT_RELEASED='Scouting ist noch nicht freigeschaltet.';
const SAVE_FAILED='Scouting konnte nicht geladen oder gespeichert werden. Bitte erneut versuchen.';
const INVALID='Ungültige Anfrage.';

const PLAYER_FIELDS='id,workspace_id,created_by,shared_team_id,name,birth_year,position,foot,height_cm,current_club,current_team,phone,email,social_media,status,rating,source,created_at,updated_at';
const LIST_FIELDS='id,created_by,shared_team_id,name,birth_year,position,current_club,current_team,status,rating,updated_at';
const NOTE_FIELDS='id,player_id,observed_on,opponent,note,created_by,created_at,updated_at';

const player=(over={})=>({
 id:playerId,workspace_id:ws,created_by:'user-a',shared_team_id:null,name:'Max Mustermann',
 birth_year:2008,position:'Sturm',foot:'left',height_cm:180,current_club:'FC Muster',current_team:'U17',
 phone:'0123 456',email:'max@example.com',social_media:'@max',status:'watching',rating:4,source:'Turnier',
 created_at:'2026-12-27T10:00:00.000Z',updated_at:'2026-12-27T10:00:00.000Z',...over,
});
const note=(over={})=>({
 id:noteId,workspace_id:ws,player_id:playerId,observed_on:'2026-12-20',opponent:'SV Musterbach',
 note:'Stark im Pressing.',created_by:'user-a',created_at:'2026-12-20T10:00:00.000Z',
 updated_at:'2026-12-20T10:00:00.000Z',...over,
});

const req=(path,body,{method='GET',from=ORIGIN,cookie='__Host-trainer-access=token'}={})=>new Request(ORIGIN+path,{
 method,
 headers:{origin:from,cookie,'x-workspace-id':ws,'Content-Type':'application/json'},
 ...(method!=='GET'&&body!==undefined?{body:typeof body==='string'?body:JSON.stringify(body)}:{}),
});

// Simuliert Auth und PostgREST. Kein Netzwerk, keine echte Datenbank.
function stub({
 role='trainer',coached=[teamA],teams=[{id:teamA,name:'C-Jugend'},{id:teamB,name:'D-Jugend'}],
 playerListRows=[],playerDetailRows=[],playerOwnerRows=[],playerInsertRows,playerPatchRows,
 playerListError=null,playerDetailError=null,playerInsertError=null,playerPatchError=null,playerDeleteError=null,
 noteListRows=[],noteOwnerRows=[],noteInsertRows,notePatchRows,
 noteListError=null,noteOwnerError=null,noteInsertError=null,notePatchError=null,noteDeleteError=null,
}={}){
 const calls=[];
 const upstream=error=>Response.json({code:error.code||'XX000',message:'abgelehnt'},{status:error.status||500});
 globalThis.fetch=async(url,init={})=>{
  const target=String(url),method=init.method||'GET';
  let body=null;try{body=init.body?JSON.parse(init.body):null}catch{}
  calls.push({url:target,method,body,headers:init.headers||{}});
  if(target.includes('/auth/v1/user'))return Response.json({id:'user-a',email:'a@example.com',email_confirmed_at:'2026-01-01'});
  if(target.includes('/rest/v1/memberships'))return Response.json([{role}]);
  if(target.includes('/rest/v1/team_members'))return Response.json(coached.map(id=>({team_id:id,user_id:'user-a',role:'coach'})));
  if(target.includes('/rest/v1/team_permissions'))return Response.json([]);
  if(target.includes('/rest/v1/teams'))return Response.json(teams);
  if(target.includes('/rest/v1/scouting_players')){
   if(method==='GET'){
    if(/[?&]select=id,created_by(&|$)/.test(target))return Response.json(playerOwnerRows);
    if(/\?id=eq\./.test(target)){
     if(playerDetailError)return upstream({code:playerDetailError,status:playerDetailError==='PGRST205'?404:500});
     return Response.json(playerDetailRows);
    }
    if(playerListError)return upstream({code:playerListError,status:playerListError==='PGRST205'?404:500});
    return Response.json(playerListRows);
   }
   if(method==='POST'){
    if(playerInsertError)return upstream(playerInsertError);
    const created=playerInsertRows??[player({...body,id:playerId})];
    return Response.json(created);
   }
   if(method==='PATCH'){
    if(playerPatchError)return upstream(playerPatchError);
    return Response.json(playerPatchRows??[player({...body,id:playerId})]);
   }
   if(method==='DELETE'){
    if(playerDeleteError)return upstream(playerDeleteError);
    return new Response(null,{status:204});
   }
  }
  if(target.includes('/rest/v1/scouting_notes')){
   if(method==='GET'){
    if(/\?player_id=eq\./.test(target)){
     if(noteListError)return upstream({code:noteListError,status:500});
     return Response.json(noteListRows);
    }
    if(noteOwnerError)return upstream(noteOwnerError);
    return Response.json(noteOwnerRows);
   }
   if(method==='POST'){
    if(noteInsertError)return upstream(noteInsertError);
    return Response.json(noteInsertRows??[note({...body,id:noteId})]);
   }
   if(method==='PATCH'){
    if(notePatchError)return upstream(notePatchError);
    return Response.json(notePatchRows??[note({...body,id:noteId})]);
   }
   if(method==='DELETE'){
    if(noteDeleteError)return upstream(noteDeleteError);
    return new Response(null,{status:204});
   }
  }
  throw Error('Unexpected request: '+method+' '+target);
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
const restCalls=calls=>calls.filter(c=>c.url.includes('/rest/v1/'));
const restUrl=path=>supabaseConfig().url+'/rest/v1/'+path;

test('Sitzung, Methode, Pfad und Origin werden vor jedem Datenbankzugriff geprueft',async()=>{
 await withStub({},async calls=>{
  const anonymous=await scoutingApi(req('/api/scouting/players',undefined,{cookie:''}));
  assert.equal(anonymous.status,401);
  assert.equal((await anonymous.json()).error,'Bitte anmelden.');
  for(const method of ['PATCH','HEAD','OPTIONS']){
   const response=await scoutingApi(req('/api/scouting/players',undefined,{method}));
   assert.equal(response.status,405,method);
   assert.equal((await response.json()).error,'Methode nicht erlaubt.');
   assert.equal(response.headers.get('cache-control'),'no-store');
  }
  const missing=await scoutingApi(req('/api/scouting/foo'));
  assert.equal(missing.status,404);
  assert.equal((await missing.json()).error,'Nicht gefunden.');
  const foreign=await scoutingApi(req('/api/scouting/players',{name:'Max'},{method:'POST',from:'https://evil.example'}));
  assert.equal(foreign.status,403);
  assert.equal((await foreign.json()).error,'Anfrage nicht erlaubt.');
  const foreignDelete=await scoutingApi(req('/api/scouting/notes?id='+noteId,undefined,{method:'DELETE',from:'https://evil.example'}));
  assert.equal(foreignDelete.status,403);
  assert.equal((await foreignDelete.json()).error,'Anfrage nicht erlaubt.');
  assert.equal(restCalls(calls).length,0);
 });
});

test('Spielerrolle erhaelt auf allen Endpunkten 403',async()=>{
 await withStub({role:'player',coached:[teamA]},async calls=>{
  for(const [path,body,method] of [
   ['/api/scouting/players',undefined,'GET'],
   ['/api/scouting/players?id='+playerId,undefined,'GET'],
   ['/api/scouting/players',{name:'Max'},'POST'],
   ['/api/scouting/players',{id:playerId,name:'Max'},'PUT'],
   ['/api/scouting/players?id='+playerId,undefined,'DELETE'],
   ['/api/scouting/notes',{playerId,note:'Text'},'POST'],
   ['/api/scouting/notes',{id:noteId,date:'2026-12-01'},'PUT'],
   ['/api/scouting/notes?id='+noteId,undefined,'DELETE'],
  ]){
   const response=await scoutingApi(req(path,body,{method}));
   assert.equal(response.status,403,path+' '+method);
   assert.equal((await response.json()).error,PLAYER_FORBIDDEN);
   assert.equal(response.headers.get('cache-control'),'no-store');
  }
  assert.equal(writes(calls,'scouting_players').length+writes(calls,'scouting_notes').length,0);
 });
});

test('GET /api/scouting/players liefert Kurzform mit sharedTeamName und isOwner',async()=>{
 const own=player({id:playerId,created_by:'user-a',shared_team_id:teamA});
 const shared=player({id:otherPlayerId,created_by:'user-b',shared_team_id:teamA});
 await withStub({role:'trainer',coached:[teamA],playerListRows:[own,shared]},async calls=>{
  const response=await scoutingApi(req('/api/scouting/players'));
  assert.equal(response.status,200);
  assert.equal(response.headers.get('content-type'),'application/json');
  assert.equal(response.headers.get('cache-control'),'no-store');
  const data=await response.json();
  assert.equal(data.players.length,2);
  assert.equal(data.players[0].isOwner,true);
  assert.equal(data.players[1].isOwner,false);
  assert.equal(data.players[0].sharedTeamName,'C-Jugend');
  assert.equal(data.players[1].sharedTeamName,'C-Jugend');
  assert.deepEqual(Object.keys(data.players[0]).sort(),[
   'id','name','birthYear','position','currentClub','currentTeam','status','rating',
   'sharedTeamId','sharedTeamName','isOwner','updatedAt',
  ].sort());
  assert.equal(data.players[0].birthYear,2008);
  assert.equal(data.players[0].rating,4);
  const list=tableCalls(calls,'scouting_players').find(c=>c.method==='GET');
  assert.equal(list.url,restUrl('scouting_players?workspace_id=eq.'+ws+'&select='+LIST_FIELDS+'&order=updated_at.desc'));
 });
});

test('GET /api/scouting/players filtert q woertlich und status, weist ungueltige Filter ab',async()=>{
 const rows=[
  player({id:playerId,created_by:'user-a',name:'Max Müller',current_club:'FC Muster',position:'Sturm',current_team:'U17',status:'watching',shared_team_id:teamA}),
  player({id:otherPlayerId,created_by:'user-b',name:'Tom 100%',current_club:'FC _Sonder',position:'Tor',current_team:'U19',status:'contact',shared_team_id:teamA}),
 ];
 const search=async(q,extra='')=>{
  let result;
  await withStub({role:'trainer',coached:[teamA],playerListRows:rows},async()=>{
   const response=await scoutingApi(req('/api/scouting/players?q='+encodeURIComponent(q)+extra));
   assert.equal(response.status,200,q);
   result=(await response.json()).players.map(p=>p.id);
  });
  return result;
 };
 assert.deepEqual(await search('müller'),[playerId]);
 assert.deepEqual(await search('MÜLLER'),[playerId]);
 assert.deepEqual(await search('sturm'),[playerId]);
 assert.deepEqual(await search('u17'),[playerId]);
 assert.deepEqual(await search('sonder'),[otherPlayerId]);
 assert.deepEqual(await search('%'),[otherPlayerId]);
 assert.deepEqual(await search('_'),[otherPlayerId]);
 assert.deepEqual(await search('"'),[]);
 assert.deepEqual(await search('nichts'),[]);
 const filtered=await search('', '&status=watching');
 assert.deepEqual(filtered,[playerId]);
 await withStub({role:'trainer',coached:[teamA]},async calls=>{
  const tooLong=await scoutingApi(req('/api/scouting/players?q='+'x'.repeat(101)));
  assert.equal(tooLong.status,400);
  assert.equal((await tooLong.json()).error,'Suche: höchstens 100 Zeichen.');
  const badStatus=await scoutingApi(req('/api/scouting/players?status=foo'));
  assert.equal(badStatus.status,400);
  assert.equal((await badStatus.json()).error,'Ungültiger Status.');
  assert.equal(tableCalls(calls,'scouting_players').length,0);
 });
});

test('GET /api/scouting/players?id= liefert alle Felder, Notizen und 404/400',async()=>{
 const detail=player({created_by:'user-b',shared_team_id:teamA});
 const first=note({id:noteId,observed_on:'2026-12-20',opponent:'SV Musterbach',note:'Neu',created_by:'user-b'});
 const second=note({id:otherPlayerId,observed_on:'2026-12-01T00:00:00.000Z',opponent:'',note:'Alt',created_by:'user-b'});
 await withStub({role:'trainer',coached:[teamA],playerDetailRows:[detail],noteListRows:[first,second]},async calls=>{
  const response=await scoutingApi(req('/api/scouting/players?id='+playerId));
  assert.equal(response.status,200);
  const {player:full}=await response.json();
  assert.equal(full.isOwner,false);
  assert.equal(full.sharedTeamId,teamA);
  assert.equal(full.sharedTeamName,'C-Jugend');
  assert.deepEqual(Object.keys(full).sort(),[
   'id','workspaceId','createdBy','sharedTeamId','sharedTeamName','name','birthYear','position','foot',
   'heightCm','currentClub','currentTeam','phone','email','socialMedia','status','rating','source',
   'createdAt','updatedAt','isOwner','notes',
  ].sort());
  assert.equal(full.birthYear,2008);
  assert.equal(full.heightCm,180);
  assert.equal(full.rating,4);
  assert.equal(full.notes.length,2);
  assert.deepEqual(Object.keys(full.notes[0]).sort(),['id','playerId','date','opponent','note','createdBy','createdAt','updatedAt'].sort());
  assert.equal(full.notes[0].date,'2026-12-20');
  assert.equal(full.notes[0].playerId,playerId);
  assert.equal(full.notes[1].date,'2026-12-01');
  const rowCall=tableCalls(calls,'scouting_players')[0];
  assert.equal(rowCall.url,restUrl('scouting_players?id=eq.'+playerId+'&workspace_id=eq.'+ws+'&select='+PLAYER_FIELDS));
  const noteCall=tableCalls(calls,'scouting_notes').find(c=>c.method==='GET');
  assert.equal(noteCall.url,restUrl('scouting_notes?player_id=eq.'+playerId+'&workspace_id=eq.'+ws+'&select='+NOTE_FIELDS+'&order=observed_on.desc,created_at.desc'));
 });
 await withStub({role:'trainer',coached:[teamA],playerDetailRows:[]},async()=>{
  const response=await scoutingApi(req('/api/scouting/players?id='+playerId));
  assert.equal(response.status,404);
  assert.equal((await response.json()).error,PLAYER_NOT_FOUND);
 });
 await withStub({role:'trainer',coached:[teamA]},async()=>{
  const response=await scoutingApi(req('/api/scouting/players?id=nope'));
  assert.equal(response.status,400);
  assert.equal((await response.json()).error,INVALID);
 });
});

test('POST /api/scouting/players setzt Workspace und Ersteller und speichert snake_case',async()=>{
 await withStub({role:'trainer',coached:[teamA]},async calls=>{
  const response=await scoutingApi(req('/api/scouting/players',{
   name:'  Max Mustermann  ',birthYear:2008,position:' Sturm ',foot:'left',heightCm:180,
   currentClub:' FC Muster ',currentTeam:' U17 ',phone:' 0123 456 ',email:' max@example.com ',
   socialMedia:' @max ',status:'watching',rating:4,source:' Turnier ',sharedTeamId:'',
   id:'fremd',teamId:teamB,createdBy:'fremd',workspaceId:'fremd',workspace_id:'fremd',extra:true,
  },{method:'POST'}));
  assert.equal(response.status,200);
  assert.equal(response.headers.get('cache-control'),'no-store');
  const write=writes(calls,'scouting_players').find(c=>c.method==='POST');
  assert.deepEqual(write.body,{
   workspace_id:ws,created_by:'user-a',name:'Max Mustermann',birth_year:2008,position:'Sturm',foot:'left',
   height_cm:180,current_club:'FC Muster',current_team:'U17',phone:'0123 456',email:'max@example.com',
   social_media:'@max',status:'watching',rating:4,source:'Turnier',shared_team_id:null,
  });
  const data=await response.json();
  assert.equal(data.player.name,'Max Mustermann');
  assert.equal(data.player.isOwner,true);
  assert.equal(data.player.sharedTeamName,null);
  assert.equal(Object.hasOwn(data.player,'notes'),false);
 });
});

test('POST /api/scouting/players prueft Teilungsrechte, Validierung, Groesse und JSON',async()=>{
 await withStub({role:'trainer',coached:[teamA]},async calls=>{
  const forbidden=await scoutingApi(req('/api/scouting/players',{name:'Max',sharedTeamId:teamB},{method:'POST'}));
  assert.equal(forbidden.status,403);
  assert.equal((await forbidden.json()).error,TEAM_FORBIDDEN);
  assert.equal(writes(calls,'scouting_players').length,0);
  const invalid=await scoutingApi(req('/api/scouting/players',{name:'   '},{method:'POST'}));
  assert.equal(invalid.status,400);
  assert.equal((await invalid.json()).error,'Bitte einen Namen mit höchstens 120 Zeichen angeben.');
  const birth=await scoutingApi(req('/api/scouting/players',{name:'Max',birthYear:1900},{method:'POST'}));
  assert.equal(birth.status,400);
  assert.equal((await birth.json()).error,'Geburtsjahr: bitte eine Jahreszahl zwischen 1940 und 2100 angeben.');
  const tooBig=await scoutingApi(req('/api/scouting/players',JSON.stringify({name:'Max',pad:'x'.repeat(20001)}),{method:'POST'}));
  assert.equal(tooBig.status,413);
  assert.equal((await tooBig.json()).error,'Anfrage zu groß.');
  const broken=await scoutingApi(req('/api/scouting/players','{kaputt',{method:'POST'}));
  assert.equal(broken.status,400);
  assert.equal((await broken.json()).error,INVALID);
  const array=await scoutingApi(req('/api/scouting/players','[]',{method:'POST'}));
  assert.equal(array.status,400);
  assert.equal((await array.json()).error,INVALID);
  assert.equal(writes(calls,'scouting_players').length,0);
 });
 await withStub({role:'owner',coached:[]},async calls=>{
  const response=await scoutingApi(req('/api/scouting/players',{name:'Max',sharedTeamId:teamB},{method:'POST'}));
  assert.equal(response.status,200);
  const write=writes(calls,'scouting_players').find(c=>c.method==='POST');
  assert.equal(write.body.shared_team_id,teamB);
  assert.equal(write.body.created_by,'user-a');
 });
});

test('PUT /api/scouting/players prueft Ersteller, patcht alle Felder und ignoriert Fremdfelder',async()=>{
 await withStub({role:'trainer',coached:[teamA],playerOwnerRows:[{id:playerId,created_by:'user-b'}]},async calls=>{
  const response=await scoutingApi(req('/api/scouting/players',{id:playerId,name:'Neu'},{method:'PUT'}));
  assert.equal(response.status,403);
  assert.equal((await response.json()).error,NOT_OWNER);
  assert.equal(writes(calls,'scouting_players').length,0);
 });
 await withStub({role:'trainer',coached:[teamA],playerOwnerRows:[]},async()=>{
  const response=await scoutingApi(req('/api/scouting/players',{id:playerId,name:'Neu'},{method:'PUT'}));
  assert.equal(response.status,404);
  assert.equal((await response.json()).error,PLAYER_NOT_FOUND);
 });
 await withStub({role:'trainer',coached:[teamA],playerOwnerRows:[{id:playerId,created_by:'user-a'}],playerPatchRows:[player({name:'Neu',shared_team_id:null})]},async calls=>{
  const before=Date.now();
  const response=await scoutingApi(req('/api/scouting/players',{
   id:playerId,name:' Neu ',birthYear:2009,position:' Mittelfeld ',foot:'right',heightCm:175,
   currentClub:' SV Neu ',currentTeam:' U18 ',phone:' 99 ',email:' neu@example.com ',socialMedia:' @neu ',
   status:'contact',rating:5,source:' Empfehlung ',sharedTeamId:null,
   teamId:teamB,createdBy:'fremd',workspace_id:'fremd',created_at:'2000-01-01T00:00:00.000Z',
  },{method:'PUT'}));
  assert.equal(response.status,200);
  const ownerCall=tableCalls(calls,'scouting_players').find(c=>c.method==='GET');
  assert.ok(ownerCall.url.includes('id=eq.'+playerId));
  assert.ok(ownerCall.url.includes('workspace_id=eq.'+ws));
  assert.ok(ownerCall.url.includes('select=id,created_by'));
  const write=writes(calls,'scouting_players').find(c=>c.method==='PATCH');
  assert.ok(write.url.includes('id=eq.'+playerId));
  assert.ok(write.url.includes('workspace_id=eq.'+ws));
  assert.equal(write.body.name,'Neu');
  assert.equal(write.body.birth_year,2009);
  assert.equal(write.body.position,'Mittelfeld');
  assert.equal(write.body.foot,'right');
  assert.equal(write.body.height_cm,175);
  assert.equal(write.body.current_club,'SV Neu');
  assert.equal(write.body.current_team,'U18');
  assert.equal(write.body.phone,'99');
  assert.equal(write.body.email,'neu@example.com');
  assert.equal(write.body.social_media,'@neu');
  assert.equal(write.body.status,'contact');
  assert.equal(write.body.rating,5);
  assert.equal(write.body.source,'Empfehlung');
  assert.equal(write.body.shared_team_id,null);
  assert.equal(Object.hasOwn(write.body,'created_by'),false);
  assert.equal(Object.hasOwn(write.body,'workspace_id'),false);
  assert.equal(Object.hasOwn(write.body,'team_id'),false);
  assert.equal(Object.hasOwn(write.body,'created_at'),false);
  assert.ok(typeof write.body.updated_at==='string');
  assert.ok(Date.parse(write.body.updated_at)>=before-1000);
  const data=await response.json();
  assert.equal(data.player.name,'Neu');
  assert.equal(data.player.isOwner,true);
  assert.equal(Object.hasOwn(data.player,'notes'),false);
 });
 await withStub({role:'trainer',coached:[teamA],playerOwnerRows:[{id:playerId,created_by:'user-a'}]},async calls=>{
  const forbidden=await scoutingApi(req('/api/scouting/players',{id:playerId,name:'Max',sharedTeamId:teamB},{method:'PUT'}));
  assert.equal(forbidden.status,403);
  assert.equal((await forbidden.json()).error,TEAM_FORBIDDEN);
  assert.equal(writes(calls,'scouting_players').length,0);
  const invalidId=await scoutingApi(req('/api/scouting/players',{id:'nope',name:'Max'},{method:'PUT'}));
  assert.equal(invalidId.status,400);
  assert.equal((await invalidId.json()).error,INVALID);
 });
});

test('DELETE /api/scouting/players prueft Ersteller und unbekannte Eintraege',async()=>{
 await withStub({role:'trainer',coached:[teamA],playerOwnerRows:[{id:playerId,created_by:'user-b'}]},async calls=>{
  const response=await scoutingApi(req('/api/scouting/players?id='+playerId,undefined,{method:'DELETE'}));
  assert.equal(response.status,403);
  assert.equal((await response.json()).error,NOT_OWNER);
  assert.equal(writes(calls,'scouting_players').length,0);
 });
 await withStub({role:'trainer',coached:[teamA],playerOwnerRows:[]},async calls=>{
  const response=await scoutingApi(req('/api/scouting/players?id='+playerId,undefined,{method:'DELETE'}));
  assert.equal(response.status,404);
  assert.equal((await response.json()).error,PLAYER_NOT_FOUND);
  assert.equal(writes(calls,'scouting_players').length,0);
 });
 await withStub({role:'trainer',coached:[teamA],playerOwnerRows:[{id:playerId,created_by:'user-a'}]},async calls=>{
  const response=await scoutingApi(req('/api/scouting/players?id='+playerId,undefined,{method:'DELETE'}));
  assert.equal(response.status,200);
  assert.deepEqual(await response.json(),{ok:true});
  const remove=writes(calls,'scouting_players').find(c=>c.method==='DELETE');
  assert.ok(remove.url.includes('id=eq.'+playerId));
  assert.ok(remove.url.includes('workspace_id=eq.'+ws));
 });
 await withStub({role:'trainer',coached:[teamA]},async()=>{
  const response=await scoutingApi(req('/api/scouting/players?id=nope',undefined,{method:'DELETE'}));
  assert.equal(response.status,400);
  assert.equal((await response.json()).error,INVALID);
 });
});

test('POST /api/scouting/notes prueft Spieler-Ersteller und Datum, Antwort mit date',async()=>{
 await withStub({role:'trainer',coached:[teamA],playerOwnerRows:[{id:playerId,created_by:'user-b'}]},async calls=>{
  const response=await scoutingApi(req('/api/scouting/notes',{playerId,opponent:'SV',note:'Text'},{method:'POST'}));
  assert.equal(response.status,403);
  assert.equal((await response.json()).error,NOT_OWNER);
  assert.equal(writes(calls,'scouting_notes').length,0);
 });
 await withStub({role:'trainer',coached:[teamA],playerOwnerRows:[]},async calls=>{
  const response=await scoutingApi(req('/api/scouting/notes',{playerId,opponent:'SV'},{method:'POST'}));
  assert.equal(response.status,404);
  assert.equal((await response.json()).error,PLAYER_NOT_FOUND);
  assert.equal(writes(calls,'scouting_notes').length,0);
 });
 await withStub({role:'trainer',coached:[teamA],playerOwnerRows:[{id:playerId,created_by:'user-a'}],noteInsertRows:[note({observed_on:'2026-12-20'})]},async calls=>{
  const response=await scoutingApi(req('/api/scouting/notes',{playerId,opponent:' SV Musterbach ',note:' Text '},{method:'POST'}));
  assert.equal(response.status,200);
  const playerCall=tableCalls(calls,'scouting_players').find(c=>c.method==='GET');
  assert.ok(playerCall.url.includes('id=eq.'+playerId));
  assert.ok(playerCall.url.includes('workspace_id=eq.'+ws));
  assert.ok(playerCall.url.includes('select=id,created_by'));
  const write=writes(calls,'scouting_notes').find(c=>c.method==='POST');
  assert.deepEqual(write.body,{workspace_id:ws,player_id:playerId,created_by:'user-a',opponent:'SV Musterbach',note:'Text'});
  assert.equal(Object.hasOwn(write.body,'observed_on'),false);
  const data=await response.json();
  assert.equal(data.note.date,'2026-12-20');
  assert.equal(data.note.playerId,playerId);
  assert.equal(data.note.opponent,'SV Musterbach');
  assert.deepEqual(Object.keys(data.note).sort(),['id','playerId','date','opponent','note','createdBy','createdAt','updatedAt'].sort());
 });
 await withStub({role:'trainer',coached:[teamA],playerOwnerRows:[{id:playerId,created_by:'user-a'}],noteInsertRows:[note({observed_on:'2026-12-01'})]},async calls=>{
  const response=await scoutingApi(req('/api/scouting/notes',{playerId,date:'2026-12-01',opponent:'SV',note:'Text'},{method:'POST'}));
  assert.equal(response.status,200);
  const write=writes(calls,'scouting_notes').find(c=>c.method==='POST');
  assert.equal(write.body.observed_on,'2026-12-01');
  assert.equal((await response.json()).note.date,'2026-12-01');
 });
 await withStub({role:'trainer',coached:[teamA],playerOwnerRows:[{id:playerId,created_by:'user-a'}]},async calls=>{
  const invalid=await scoutingApi(req('/api/scouting/notes',{playerId:'nope'},{method:'POST'}));
  assert.equal(invalid.status,400);
  assert.equal((await invalid.json()).error,INVALID);
  const future=await scoutingApi(req('/api/scouting/notes',{playerId,date:addDays(defaultScoutingDate(),1)},{method:'POST'}));
  assert.equal(future.status,400);
  assert.equal((await future.json()).error,'Das Datum darf nicht in der Zukunft liegen.');
  const invalidDate=await scoutingApi(req('/api/scouting/notes',{playerId,date:'2026-02-30'},{method:'POST'}));
  assert.equal(invalidDate.status,400);
  assert.equal((await invalidDate.json()).error,'Bitte ein gültiges Datum angeben (JJJJ-MM-TT).');
  assert.equal(writes(calls,'scouting_notes').length,0);
 });
});

test('PUT /api/scouting/notes prueft Ersteller, patcht nur Notizfelder und verlangt Datum',async()=>{
 await withStub({role:'trainer',coached:[teamA],noteOwnerRows:[{id:noteId,player_id:playerId,created_by:'user-b'}]},async calls=>{
  const response=await scoutingApi(req('/api/scouting/notes',{id:noteId,date:'2026-12-02',note:'Neu'},{method:'PUT'}));
  assert.equal(response.status,403);
  assert.equal((await response.json()).error,NOT_OWNER);
  assert.equal(writes(calls,'scouting_notes').length,0);
 });
 await withStub({role:'trainer',coached:[teamA],noteOwnerRows:[]},async calls=>{
  const response=await scoutingApi(req('/api/scouting/notes',{id:noteId,date:'2026-12-02',note:'Neu'},{method:'PUT'}));
  assert.equal(response.status,404);
  assert.equal((await response.json()).error,NOTE_NOT_FOUND);
  assert.equal(writes(calls,'scouting_notes').length,0);
 });
 await withStub({role:'trainer',coached:[teamA],noteOwnerRows:[{id:noteId,player_id:playerId,created_by:'user-a'}],notePatchRows:[note({observed_on:'2026-12-02',opponent:'SV',note:'Neu'})]},async calls=>{
  const before=Date.now();
  const response=await scoutingApi(req('/api/scouting/notes',{
   id:noteId,date:'2026-12-02',opponent:' SV ',note:' Neu ',playerId:otherPlayerId,created_by:'fremd',workspace_id:'fremd',
  },{method:'PUT'}));
  assert.equal(response.status,200);
  const ownerCall=tableCalls(calls,'scouting_notes').find(c=>c.method==='GET');
  assert.ok(ownerCall.url.includes('id=eq.'+noteId));
  assert.ok(ownerCall.url.includes('workspace_id=eq.'+ws));
  assert.ok(ownerCall.url.includes('select=id,player_id,created_by'));
  const write=writes(calls,'scouting_notes').find(c=>c.method==='PATCH');
  assert.ok(write.url.includes('id=eq.'+noteId));
  assert.ok(write.url.includes('workspace_id=eq.'+ws));
  assert.deepEqual(Object.keys(write.body).sort(),['observed_on','opponent','note','updated_at'].sort());
  assert.equal(write.body.observed_on,'2026-12-02');
  assert.equal(write.body.opponent,'SV');
  assert.equal(write.body.note,'Neu');
  assert.ok(typeof write.body.updated_at==='string');
  assert.ok(Date.parse(write.body.updated_at)>=before-1000);
  const data=await response.json();
  assert.equal(data.note.date,'2026-12-02');
  assert.equal(data.note.note,'Neu');
 });
 await withStub({role:'trainer',coached:[teamA],noteOwnerRows:[{id:noteId,player_id:playerId,created_by:'user-a'}]},async calls=>{
  const missing=await scoutingApi(req('/api/scouting/notes',{id:noteId,note:'Neu'},{method:'PUT'}));
  assert.equal(missing.status,400);
  assert.equal((await missing.json()).error,'Bitte ein gültiges Datum angeben (JJJJ-MM-TT).');
  const invalidId=await scoutingApi(req('/api/scouting/notes',{id:'nope',date:'2026-12-02'},{method:'PUT'}));
  assert.equal(invalidId.status,400);
  assert.equal((await invalidId.json()).error,INVALID);
  assert.equal(writes(calls,'scouting_notes').length,0);
 });
});

test('DELETE /api/scouting/notes prueft Ersteller und loescht nur die eigene Notiz',async()=>{
 await withStub({role:'trainer',coached:[teamA],noteOwnerRows:[{id:noteId,player_id:playerId,created_by:'user-b'}]},async calls=>{
  const response=await scoutingApi(req('/api/scouting/notes?id='+noteId,undefined,{method:'DELETE'}));
  assert.equal(response.status,403);
  assert.equal((await response.json()).error,NOT_OWNER);
  assert.equal(writes(calls,'scouting_notes').length,0);
 });
 await withStub({role:'trainer',coached:[teamA],noteOwnerRows:[]},async calls=>{
  const response=await scoutingApi(req('/api/scouting/notes?id='+noteId,undefined,{method:'DELETE'}));
  assert.equal(response.status,404);
  assert.equal((await response.json()).error,NOTE_NOT_FOUND);
  assert.equal(writes(calls,'scouting_notes').length,0);
 });
 await withStub({role:'trainer',coached:[teamA],noteOwnerRows:[{id:noteId,player_id:playerId,created_by:'user-a'}]},async calls=>{
  const response=await scoutingApi(req('/api/scouting/notes?id='+noteId,undefined,{method:'DELETE'}));
  assert.equal(response.status,200);
  assert.deepEqual(await response.json(),{ok:true});
  const remove=writes(calls,'scouting_notes').find(c=>c.method==='DELETE');
  assert.ok(remove.url.includes('id=eq.'+noteId));
  assert.ok(remove.url.includes('workspace_id=eq.'+ws));
 });
 await withStub({role:'trainer',coached:[teamA]},async()=>{
  const response=await scoutingApi(req('/api/scouting/notes?id=nope',undefined,{method:'DELETE'}));
  assert.equal(response.status,400);
  assert.equal((await response.json()).error,INVALID);
 });
});

test('GET auf Notizen ist nicht erlaubt',async()=>{
 await withStub({role:'trainer',coached:[teamA]},async calls=>{
  const response=await scoutingApi(req('/api/scouting/notes'));
  assert.equal(response.status,405);
  assert.equal((await response.json()).error,'Methode nicht erlaubt.');
  assert.equal(restCalls(calls).length,0);
 });
});

test('fehlendes Schema meldet 503, Rechtefehler 403 und Datenbankfehler 500 ohne interne Codes',async()=>{
 const logged=[];const originalLog=console.error;console.error=(...args)=>logged.push(args.map(String).join(' '));
 try{
  for(const code of ['42P01','PGRST205','PGRST202','42883']){
   await withStub({role:'trainer',coached:[teamA],playerListError:code},async()=>{
    const response=await scoutingApi(req('/api/scouting/players'));
    assert.equal(response.status,503,code);
    const data=await response.json();
    assert.equal(data.error,NOT_RELEASED);
    assert.equal(data.code,'unavailable');
    assert.ok(!JSON.stringify(data).includes(code));
    assert.equal(response.headers.get('cache-control'),'no-store');
   });
  }
  await withStub({role:'trainer',coached:[teamA],noteInsertError:{code:'PGRST205',status:404},playerOwnerRows:[{id:playerId,created_by:'user-a'}]},async()=>{
   const response=await scoutingApi(req('/api/scouting/notes',{playerId,note:'Text'},{method:'POST'}));
   assert.equal(response.status,503);
   const data=await response.json();
   assert.equal(data.error,NOT_RELEASED);
   assert.equal(data.code,'unavailable');
  });
  await withStub({role:'trainer',coached:[teamA],playerInsertError:{code:'42501',status:403}},async()=>{
   const response=await scoutingApi(req('/api/scouting/players',{name:'Max'},{method:'POST'}));
   assert.equal(response.status,403);
   assert.equal((await response.json()).error,TEAM_FORBIDDEN);
   assert.equal(response.headers.get('cache-control'),'no-store');
  });
  await withStub({role:'trainer',coached:[teamA],playerInsertError:{code:'XX000',status:500}},async()=>{
   const response=await scoutingApi(req('/api/scouting/players',{name:'Geheimer Name',extra:'x'},{method:'POST'}));
   assert.equal(response.status,500);
   const data=await response.json();
   assert.equal(data.error,SAVE_FAILED);
   assert.ok(!JSON.stringify(data).includes('XX000'));
   assert.equal(response.headers.get('cache-control'),'no-store');
  });
  assert.ok(logged.length>0);
  const joined=logged.join('\n');
  assert.ok(joined.includes('scouting_api_failed'));
  assert.ok(!joined.includes('Geheimer Name'));
 }finally{console.error=originalLog}
});
