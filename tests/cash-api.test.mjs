import {test} from 'node:test';
import assert from 'node:assert/strict';
import {cashApi} from '../worker/cash.mjs';
import {api} from '../worker/api.mjs';
import {supabaseConfig} from '../worker/config.mjs';
import {todayBerlinDate} from '../shared/cash.mjs';

const ws='11111111-1111-4111-8111-111111111111';
const teamA='22222222-2222-4222-8222-222222222222';
const teamB='33333333-3333-4333-8333-333333333333';
const foreignTeam='99999999-9999-4999-8999-999999999999';
const feeId='66666666-6666-4666-8666-666666666666';
const otherFeeId='66666666-6666-4666-8666-777777777777';
const entryId='77777777-7777-4777-8777-777777777777';
const otherEntryId='77777777-7777-4777-8777-888888888888';
const thirdEntryId='77777777-7777-4777-8777-999999999999';
const penaltyId='88888888-8888-4888-8888-888888888888';
const otherPenaltyId='88888888-8888-4888-8888-999999999999';
const catalogId='55555555-5555-4555-8555-555555555555';
const otherCatalogId='55555555-5555-4555-8555-666666666666';
const uA='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const uB='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const uC='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const ORIGIN='https://example.com';

const TEAM_FORBIDDEN='Keine Berechtigung für diese Mannschaft.';
const NOT_FOUND='Eintrag nicht gefunden.';
const FEE_PAID_EDIT='Der Beitrag hat schon bezahlte Zahlungen und lässt sich nicht mehr ändern.';
const FEE_PAID_DELETE='Der Beitrag hat schon bezahlte Zahlungen und lässt sich nicht löschen.';
const NOT_RELEASED='Die Mannschaftskasse ist noch nicht freigeschaltet.';
const SAVE_FAILED='Die Mannschaftskasse konnte nicht geladen oder gespeichert werden. Bitte erneut versuchen.';
const INVALID='Ungültige Anfrage.';

const feeRow=(over={})=>({
 id:feeId,workspace_id:ws,team_id:teamA,title:'Saisonbeitrag',amount_cents:5000,
 season:'2026/27',due_on:'2026-09-01',created_at:'2026-12-27T10:00:00.000Z',...over,
});
const entryRow=(over={})=>({
 id:entryId,workspace_id:ws,team_id:teamA,kind:'income',amount_cents:2000,
 entry_date:'2026-10-01',description:'Spende',created_at:'2026-10-01T09:00:00.000Z',...over,
});
const chargeRow=(over={})=>({fee_id:feeId,user_id:uA,status:'open',paid_on:null,note:'',...over});
const penaltyRow=(over={})=>({
 id:penaltyId,workspace_id:ws,team_id:teamA,catalog_id:null,user_id:uA,
 title:'Verspätung Training',amount_cents:500,status:'open',paid_on:null,note:'',
 created_at:'2027-01-01T10:00:00.000Z',...over,
});
const catalogRow=(over={})=>({id:catalogId,workspace_id:ws,team_id:teamA,title:'Verspätung Training',amount_cents:500,...over});

const req=(path,body,{method='GET',from=ORIGIN,cookie='__Host-trainer-access=token'}={})=>new Request(ORIGIN+path,{
 method,
 headers:{origin:from,cookie,'x-workspace-id':ws,'Content-Type':'application/json'},
 ...(method!=='GET'&&body!==undefined?{body:typeof body==='string'?body:JSON.stringify(body)}:{}),
});

// Simuliert Auth und PostgREST. Kein Netzwerk, keine echte Datenbank.
function stub({
 role='trainer',coached=[teamA],treasurerTeams=[],
 teams=[{id:teamA,name:'C-Jugend'},{id:teamB,name:'D-Jugend'}],
 roster=[],fees=[],entries=[],charges=[],
 feeDetailRows=[],feePaidRows=[],feePatchRows,chargePatchRows,
 entryDetailRows=[],entryInsertRows,entryPatchRows,
 penalties=[],penaltyCatalog=[],penaltyDetailRows=[],catalogDetailRows=[],
 penaltyInsertRows,penaltyPatchRows,catalogInsertRows,catalogPatchRows,
 rpcFeeResult=feeId,mineRows=[],minePenaltyRows=[],errors=[],
}={}){
 const calls=[];
 globalThis.fetch=async(url,init={})=>{
  const target=String(url),method=init.method||'GET';
  let body=null;try{body=init.body?JSON.parse(init.body):null}catch{}
  calls.push({url:target,method,body,headers:init.headers||{}});
  if(target.includes('/auth/v1/user'))return Response.json({id:'user-a',email:'a@example.com',email_confirmed_at:'2026-01-01'});
  if(target.includes('/rest/v1/')){
   for(const failure of errors){
    if(target.includes(failure.match))return Response.json({code:failure.code,message:'abgelehnt'},{status:failure.status??(failure.code==='PGRST205'?404:500)});
   }
  }
  if(target.includes('/rest/v1/memberships'))return Response.json([{role}]);
  if(target.includes('/rest/v1/team_members'))return Response.json(coached.map(id=>({team_id:id,role:'coach'})));
  if(target.includes('/rest/v1/team_permissions'))return Response.json(treasurerTeams.map(id=>({team_id:id,permission:'cash.write'})));
  if(target.includes('/rest/v1/teams'))return Response.json(teams);
  if(target.includes('/rest/v1/rpc/workspace_roster'))return Response.json(roster);
  if(target.includes('/rest/v1/rpc/create_team_fee'))return Response.json(rpcFeeResult);
  if(target.includes('/rest/v1/rpc/my_cash_charges'))return Response.json(mineRows);
  if(target.includes('/rest/v1/rpc/my_cash_penalties'))return Response.json(minePenaltyRows);
  if(target.includes('/rest/v1/team_fees')){
   if(method==='GET'){
    if(target.includes('select=id,team_id,workspace_id'))return Response.json(feeDetailRows);
    const encoded=/season=eq\.([^&]+)/.exec(target)?.[1];
    if(!encoded)return Response.json(fees);
    const quoted=decodeURIComponent(encoded);
    const season=quoted.startsWith('"')&&quoted.endsWith('"')
     ?quoted.slice(1,-1).replace(/\\(["\\])/g,'$1')
     :quoted;
    return Response.json(fees.filter(fee=>fee.season===season));
   }
   if(method==='PATCH')return Response.json(feePatchRows??[{...feeRow(),...body}]);
   if(method==='DELETE')return new Response(null,{status:204});
  }
  if(target.includes('/rest/v1/team_fee_charges')){
   if(method==='GET'){
    if(target.includes('status=eq.paid'))return Response.json(feePaidRows);
    const many=/fee_id=in\.\(([^)]*)\)/.exec(target);
    if(many){
     const ids=new Set(many[1].split(',').map(decodeURIComponent));
     return Response.json(charges.filter(charge=>ids.has(charge.fee_id)));
    }
    const one=/fee_id=eq\.([^&]+)/.exec(target);
    if(one)return Response.json(charges.filter(charge=>charge.fee_id===one[1]));
    return Response.json(charges);
   }
   if(method==='PATCH'){
    if(chargePatchRows!==undefined)return Response.json(chargePatchRows);
    const feeMatch=/fee_id=eq\.([^&]+)/.exec(target)?.[1];
    const userMatch=/user_id=eq\.([^&]+)/.exec(target)?.[1];
    return Response.json([{fee_id:feeMatch,user_id:userMatch,...body}]);
   }
  }
  if(target.includes('/rest/v1/team_cash_entries')){
   if(method==='GET')return Response.json(target.includes('select=id,team_id,workspace_id')?entryDetailRows:entries);
   if(method==='POST')return Response.json(entryInsertRows??[{...entryRow(),...body}]);
   if(method==='PATCH')return Response.json(entryPatchRows??[{...entryRow(),...body}]);
   if(method==='DELETE')return new Response(null,{status:204});
  }
  if(target.includes('/rest/v1/team_penalty_catalog')){
   if(method==='GET'){
    if(target.includes('select=id,team_id,workspace_id'))return Response.json(catalogDetailRows);
    const one=/[?&]id=eq\.([^&]+)/.exec(target);
    if(one)return Response.json(penaltyCatalog.filter(row=>row.id===decodeURIComponent(one[1])));
    return Response.json(penaltyCatalog);
   }
   if(method==='POST')return Response.json(catalogInsertRows??[{id:catalogId,created_at:'2027-01-02T10:00:00.000Z',...body}]);
   if(method==='PATCH'){
    if(catalogPatchRows!==undefined)return Response.json(catalogPatchRows);
    const one=/[?&]id=eq\.([^&]+)/.exec(target)?.[1];
    const base=penaltyCatalog.find(row=>row.id===one)||{id:one};
    return Response.json([{...base,...body}]);
   }
   if(method==='DELETE')return new Response(null,{status:204});
  }
  if(target.includes('/rest/v1/team_penalties')){
   if(method==='GET'){
    if(target.includes('select=id,team_id,workspace_id'))return Response.json(penaltyDetailRows);
    return Response.json(penalties);
   }
   if(method==='POST'){
    return Response.json(penaltyInsertRows??[{
     id:penaltyId,workspace_id:ws,team_id:teamA,catalog_id:null,user_id:uA,status:'open',paid_on:null,note:'',
     created_at:'2027-01-02T10:00:00.000Z',...body,
    }]);
   }
   if(method==='PATCH'){
    if(penaltyPatchRows!==undefined)return Response.json(penaltyPatchRows);
    const one=/[?&]id=eq\.([^&]+)/.exec(target)?.[1];
    const base=penalties.find(row=>row.id===one)||penaltyRow({id:one});
    return Response.json([{...base,...body}]);
   }
   if(method==='DELETE')return new Response(null,{status:204});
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
  const anonymous=await cashApi(req('/api/cash',undefined,{cookie:''}));
  assert.equal(anonymous.status,401);
  assert.equal((await anonymous.json()).error,'Bitte anmelden.');
  const method=await cashApi(req('/api/cash',undefined,{method:'PUT'}));
  assert.equal(method.status,405);
  assert.equal((await method.json()).error,'Methode nicht erlaubt.');
  assert.equal(method.headers.get('cache-control'),'no-store');
  const unknownMethod=await cashApi(req('/api/cash/feez',undefined,{method:'PUT'}));
  assert.equal(unknownMethod.status,405);
  assert.equal((await unknownMethod.json()).error,'Methode nicht erlaubt.');
  const missing=await cashApi(req('/api/cash/feez'));
  assert.equal(missing.status,404);
  assert.equal((await missing.json()).error,'Nicht gefunden.');
  const foreign=await cashApi(req('/api/cash/entries',{teamId:teamA},{method:'POST',from:'https://evil.example'}));
  assert.equal(foreign.status,403);
  assert.equal((await foreign.json()).error,'Anfrage nicht erlaubt.');
  const foreignDelete=await cashApi(req('/api/cash/fees?id='+feeId,undefined,{method:'DELETE',from:'https://evil.example'}));
  assert.equal(foreignDelete.status,403);
  assert.equal((await foreignDelete.json()).error,'Anfrage nicht erlaubt.');
  assert.equal(restCalls(calls).length,0);
 });
});

test('GET /api/cash liefert die Teams-Liste je Rolle, sortiert nach Name',async()=>{
 await withStub({role:'owner',coached:[],teams:[{id:teamB,name:'D-Jugend'},{id:teamA,name:'C-Jugend'}]},async()=>{
  const response=await cashApi(req('/api/cash'));
  assert.equal(response.status,200);
  assert.equal(response.headers.get('cache-control'),'no-store');
  assert.deepEqual(await response.json(),{teams:[{id:teamA,name:'C-Jugend'},{id:teamB,name:'D-Jugend'}]});
 });
 await withStub({role:'admin',coached:[]},async()=>{
  const response=await cashApi(req('/api/cash'));
  assert.equal((await response.json()).teams.length,2);
 });
 await withStub({role:'trainer',coached:[teamA]},async()=>{
  const response=await cashApi(req('/api/cash'));
  assert.deepEqual(await response.json(),{teams:[{id:teamA,name:'C-Jugend'}]});
 });
 await withStub({role:'player',coached:[],treasurerTeams:[teamB]},async()=>{
  const response=await cashApi(req('/api/cash'));
  assert.deepEqual(await response.json(),{teams:[{id:teamB,name:'D-Jugend'}]});
 });
 await withStub({role:'player',coached:[],treasurerTeams:[]},async()=>{
  const response=await cashApi(req('/api/cash'));
  assert.deepEqual(await response.json(),{teams:[]});
 });
});

test('Fremde Mannschaften und Vereine ergeben 403, unbekannte teamId 400',async()=>{
 await withStub({role:'player',coached:[],treasurerTeams:[]},async calls=>{
  const response=await cashApi(req('/api/cash?teamId='+teamA));
  assert.equal(response.status,403);
  assert.equal((await response.json()).error,TEAM_FORBIDDEN);
  assert.equal(tableCalls(calls,'team_fees').length,0);
  const write=await cashApi(req('/api/cash/entries',{teamId:teamA,kind:'income',amountCents:500,entryDate:'2026-10-01',description:'Test'},{method:'POST'}));
  assert.equal(write.status,403);
  assert.equal((await write.json()).error,TEAM_FORBIDDEN);
  assert.equal(writes(calls,'team_cash_entries').length,0);
 });
 await withStub({role:'trainer',coached:[teamA]},async calls=>{
  for(const id of [teamB,foreignTeam]){
   const response=await cashApi(req('/api/cash?teamId='+id));
   assert.equal(response.status,403,id);
   assert.equal((await response.json()).error,TEAM_FORBIDDEN);
  }
  const bad=await cashApi(req('/api/cash?teamId=nope'));
  assert.equal(bad.status,400);
  assert.equal((await bad.json()).error,INVALID);
  assert.equal(tableCalls(calls,'team_fees').length+tableCalls(calls,'team_cash_entries').length,0);
 });
});

test('Spieler als Kassenwart darf seinen Zahlungsstand und Eintraege seiner Mannschaft pflegen',async()=>{
 await withStub({role:'player',coached:[],treasurerTeams:[teamB]},async calls=>{
  const response=await cashApi(req('/api/cash/entries',{
   teamId:teamB,kind:'income',amountCents:1500,entryDate:'2026-10-03',description:' Kassenwart ',
  },{method:'POST'}));
  assert.equal(response.status,200);
  const write=writes(calls,'team_cash_entries').find(c=>c.method==='POST');
  assert.equal(write.body.team_id,teamB);
  assert.equal(write.body.created_by,'user-a');
  assert.equal(write.body.workspace_id,ws);
  assert.equal(write.body.description,'Kassenwart');
 });
});

test('GET /api/cash?teamId liefert Kassenstand, Beitraege mit Zaehlern und Eintraege',async()=>{
 const first=feeRow({id:feeId,created_at:'2026-12-27T10:00:00.000Z'});
 const second=feeRow({id:otherFeeId,title:'Trainingslager',amount_cents:2500,created_at:'2026-12-20T10:00:00.000Z'});
 const charges=[
  chargeRow({fee_id:feeId,user_id:uA,status:'paid',paid_on:'2026-09-10',note:'Bar'}),
  chargeRow({fee_id:feeId,user_id:uB,status:'open',paid_on:null,note:''}),
  chargeRow({fee_id:feeId,user_id:uC,status:'waived',paid_on:null,note:'Befreit'}),
  chargeRow({fee_id:otherFeeId,user_id:uB,status:'open',paid_on:null,note:''}),
 ];
 const entries=[
  entryRow({id:entryId,kind:'income',amount_cents:2000,entry_date:'2026-10-01',created_at:'2026-10-01T09:00:00.000Z'}),
  entryRow({id:otherEntryId,kind:'expense',amount_cents:500,entry_date:'2026-10-05',created_at:'2026-10-05T09:00:00.000Z'}),
  entryRow({id:thirdEntryId,kind:'income',amount_cents:100,entry_date:'2026-10-05',created_at:'2026-10-05T10:00:00.000Z'}),
 ];
 await withStub({role:'owner',coached:[],fees:[second,first],entries,charges,roster:[
  {team_id:teamA,user_id:uA,name:'Zora'},
  {team_id:teamA,user_id:uB,name:'Anna'},
 ]},async calls=>{
  const response=await cashApi(req('/api/cash?teamId='+teamA));
  assert.equal(response.status,200);
  assert.equal(response.headers.get('content-type'),'application/json');
  assert.equal(response.headers.get('cache-control'),'no-store');
  const data=await response.json();
  assert.equal(data.teamId,teamA);
  assert.equal(data.teamName,'C-Jugend');
  assert.deepEqual(data.stand,{paidCents:5000,penaltyPaidCents:0,incomeCents:2100,expenseCents:500,balanceCents:6600});
  assert.deepEqual(data.fees.map(fee=>fee.id),[feeId,otherFeeId]);
  assert.deepEqual(Object.keys(data.fees[0]).sort(),[
   'id','title','season','amountCents','dueOn','createdAt','counts','paidCents','openCents','charges',
  ].sort());
  assert.equal(data.fees[0].title,'Saisonbeitrag');
  assert.equal(data.fees[0].amountCents,5000);
  assert.equal(data.fees[0].dueOn,'2026-09-01');
  assert.equal(data.fees[0].createdAt,'2026-12-27T10:00:00.000Z');
  assert.deepEqual(data.fees[0].counts,{open:1,paid:1,waived:1});
  assert.equal(data.fees[0].paidCents,5000);
  assert.equal(data.fees[0].openCents,5000);
  assert.deepEqual(data.fees[0].charges.map(charge=>charge.name),['Anna','Unbekannt','Zora']);
  assert.deepEqual(data.fees[0].charges.map(charge=>charge.status),['open','waived','paid']);
  assert.equal(data.fees[0].charges[2].paidOn,'2026-09-10');
  assert.equal(data.fees[0].charges[2].note,'Bar');
  assert.equal(data.fees[0].charges[1].note,'Befreit');
  assert.deepEqual(Object.keys(data.fees[0].charges[0]).sort(),['userId','name','status','paidOn','note'].sort());
  assert.equal(data.fees[1].counts.open,1);
  assert.equal(data.fees[1].paidCents,0);
  assert.equal(data.fees[1].openCents,2500);
  assert.deepEqual(data.entries.map(entry=>entry.id),[thirdEntryId,otherEntryId,entryId]);
  assert.deepEqual(Object.keys(data.entries[0]).sort(),[
   'id','kind','amountCents','entryDate','description','createdAt',
  ].sort());
  assert.equal(data.entries[0].entryDate,'2026-10-05');
  assert.equal(data.entries[0].amountCents,100);
  const feesCall=tableCalls(calls,'team_fees').find(c=>c.method==='GET');
  assert.equal(feesCall.url,restUrl('team_fees?team_id=eq.'+teamA+'&workspace_id=eq.'+ws+'&select=id,title,season,amount_cents,due_on,created_at&order=created_at.desc'));
  const entriesCall=tableCalls(calls,'team_cash_entries').find(c=>c.method==='GET');
  assert.equal(entriesCall.url,restUrl('team_cash_entries?team_id=eq.'+teamA+'&workspace_id=eq.'+ws+'&select=id,kind,amount_cents,entry_date,description,created_at&order=entry_date.desc,created_at.desc'));
  const rosterCall=calls.find(c=>c.url.includes('/rest/v1/rpc/workspace_roster'));
  assert.deepEqual(rosterCall.body,{wid:ws});
  const chargeCall=tableCalls(calls,'team_fee_charges').find(c=>c.method==='GET');
  assert.ok(chargeCall.url.includes('fee_id=in.('));
  assert.ok(chargeCall.url.includes(feeId));
  assert.ok(chargeCall.url.includes(otherFeeId));
  assert.ok(chargeCall.url.includes('workspace_id=eq.'+ws)||!chargeCall.url.includes('workspace_id'));
 });
});

test('GET /api/cash?teamId liefert den Kader der eigenen Mannschaft als players, dedupliziert und sortiert',async()=>{
 const roster=[
  {team_id:teamA,user_id:uA,name:'Zora',team_role:'player'},
  {team_id:teamB,user_id:uB,name:'Benno',team_role:'player'},
  {team_id:teamA,user_id:uC,name:'Anna',team_role:'player'},
  {team_id:teamA,user_id:uA,name:'Zora',team_role:'player'},
  {team_id:teamB,user_id:uA,name:'Mira',team_role:'coach'},
 ];
 await withStub({role:'owner',coached:[],teams:[{id:teamA,name:'C-Jugend'},{id:teamB,name:'D-Jugend'}],roster},async calls=>{
  const response=await cashApi(req('/api/cash?teamId='+teamA));
  assert.equal(response.status,200);
  const data=await response.json();
  assert.deepEqual(data.players,[
   {userId:uC,name:'Anna'},
   {userId:uA,name:'Zora'},
  ]);
  const rosterCall=calls.find(c=>c.url.includes('/rest/v1/rpc/workspace_roster'));
  assert.deepEqual(rosterCall.body,{wid:ws});
 });
 await withStub({role:'owner',coached:[],teams:[{id:teamA,name:'C-Jugend'},{id:teamB,name:'D-Jugend'}],roster},async()=>{
  const response=await cashApi(req('/api/cash?teamId='+teamB));
  const data=await response.json();
  assert.deepEqual(data.players,[
   {userId:uB,name:'Benno'},
   {userId:uA,name:'Mira'},
  ]);
 });
});

test('POST /api/cash/fees ruft create_team_fee mit geprueften Feldern auf',async()=>{
 await withStub({role:'trainer',coached:[teamA]},async calls=>{
  const response=await cashApi(req('/api/cash/fees',{
   teamId:teamA,title:' Saisonbeitrag ',amountCents:5000,season:' 2026/27 ',dueOn:'2026-09-01',
   id:'fremd',workspaceId:'fremd',createdBy:'fremd',extra:true,
  },{method:'POST'}));
  assert.equal(response.status,200);
  assert.equal(response.headers.get('cache-control'),'no-store');
  assert.deepEqual(await response.json(),{fee:{id:feeId}});
  const rpc=calls.find(c=>c.url.includes('/rest/v1/rpc/create_team_fee'));
  assert.equal(rpc.method,'POST');
  assert.deepEqual(rpc.body,{p_team:teamA,p_title:'Saisonbeitrag',p_amount_cents:5000,p_season:'2026/27',p_due_on:'2026-09-01'});
  assert.equal(writes(calls,'team_fees').length,0);
 });
 await withStub({role:'trainer',coached:[teamA]},async calls=>{
  const response=await cashApi(req('/api/cash/fees',{teamId:teamA,title:'Beitrag',amountCents:100},{method:'POST'}));
  assert.equal(response.status,200);
  const rpc=calls.find(c=>c.url.includes('/rest/v1/rpc/create_team_fee'));
  assert.deepEqual(rpc.body,{p_team:teamA,p_title:'Beitrag',p_amount_cents:100,p_season:'',p_due_on:null});
 });
});

test('POST /api/cash/fees validiert Eingaben woertlich und prueft Mannschaftsrechte',async()=>{
 await withStub({role:'trainer',coached:[teamA]},async calls=>{
  const forbidden=await cashApi(req('/api/cash/fees',{teamId:teamB,title:'Beitrag',amountCents:100},{method:'POST'}));
  assert.equal(forbidden.status,403);
  assert.equal((await forbidden.json()).error,TEAM_FORBIDDEN);
  assert.equal(calls.filter(c=>c.url.includes('rpc/create_team_fee')).length,0);
 });
 await withStub({role:'trainer',coached:[teamA]},async calls=>{
  for(const [body,message] of [
   [{teamId:teamA,title:'   ',amountCents:100},'Titel: 1 bis 120 Zeichen.'],
   [{teamId:teamA,title:'Beitrag',amountCents:0},'Betrag in Euro angeben, z. B. 12,50.'],
   [{teamId:teamA,title:'Beitrag',amountCents:100,dueOn:'2026-02-30'},'Fällig am: bitte ein gültiges Datum angeben (JJJJ-MM-TT).'],
   [{teamId:'nope',title:'Beitrag',amountCents:100},'Ungültige Mannschaft.'],
  ]){
   const response=await cashApi(req('/api/cash/fees',body,{method:'POST'}));
   assert.equal(response.status,400,message);
   assert.equal((await response.json()).error,message);
  }
  const broken=await cashApi(req('/api/cash/fees','{kaputt',{method:'POST'}));
  assert.equal(broken.status,400);
  assert.equal((await broken.json()).error,INVALID);
  const array=await cashApi(req('/api/cash/fees','[]',{method:'POST'}));
  assert.equal(array.status,400);
  assert.equal((await array.json()).error,INVALID);
  assert.equal(calls.filter(c=>c.url.includes('rpc/create_team_fee')).length,0);
 });
});

test('PATCH /api/cash/fees verweigert bei bezahlter Charge mit 409 und speichert sonst',async()=>{
 await withStub({role:'trainer',coached:[teamA],feeDetailRows:[{id:feeId,team_id:teamA,workspace_id:ws}],feePaidRows:[{fee_id:feeId}]},async calls=>{
  const response=await cashApi(req('/api/cash/fees',{id:feeId,title:'Neu',amountCents:6000,season:'2026/27',dueOn:'2026-10-01'},{method:'PATCH'}));
  assert.equal(response.status,409);
  assert.equal((await response.json()).error,FEE_PAID_EDIT);
  assert.equal(writes(calls,'team_fees').length,0);
  const paid=tableCalls(calls,'team_fee_charges').find(c=>c.url.includes('status=eq.paid'));
  assert.equal(paid.url,restUrl('team_fee_charges?fee_id=eq.'+feeId+'&status=eq.paid&select=fee_id&limit=1'));
 });
 await withStub({role:'trainer',coached:[teamA]},async()=>{
  const missing=await cashApi(req('/api/cash/fees',{id:feeId,title:'Neu',amountCents:6000},{method:'PATCH'}));
  assert.equal(missing.status,404);
  assert.equal((await missing.json()).error,NOT_FOUND);
  const badId=await cashApi(req('/api/cash/fees',{id:'nope',title:'Neu',amountCents:6000},{method:'PATCH'}));
  assert.equal(badId.status,400);
  assert.equal((await badId.json()).error,INVALID);
  const invalid=await cashApi(req('/api/cash/fees',{id:feeId,title:'',amountCents:6000},{method:'PATCH'}));
  assert.equal(invalid.status,400);
  assert.equal((await invalid.json()).error,'Titel: 1 bis 120 Zeichen.');
 });
 await withStub({role:'trainer',coached:[teamA],feeDetailRows:[{id:feeId,team_id:teamB,workspace_id:ws}]},async calls=>{
  const response=await cashApi(req('/api/cash/fees',{id:feeId,title:'Neu',amountCents:6000},{method:'PATCH'}));
  assert.equal(response.status,403);
  assert.equal((await response.json()).error,TEAM_FORBIDDEN);
  assert.equal(writes(calls,'team_fees').length,0);
 });
 await withStub({role:'trainer',coached:[teamA],
  feeDetailRows:[{id:feeId,team_id:teamA,workspace_id:ws}],feePaidRows:[],
  charges:[chargeRow({fee_id:feeId,user_id:uA,status:'open'})],
 },async calls=>{
  const before=Date.now();
  const response=await cashApi(req('/api/cash/fees',{
   id:feeId,title:' Neu ',amountCents:6000,season:' 2026/27 ',dueOn:'2026-10-01',
   teamId:teamB,workspaceId:'fremd',createdBy:'fremd',
  },{method:'PATCH'}));
  assert.equal(response.status,200);
  const load=tableCalls(calls,'team_fees').find(c=>c.method==='GET');
  assert.equal(load.url,restUrl('team_fees?id=eq.'+feeId+'&workspace_id=eq.'+ws+'&select=id,team_id,workspace_id'));
  const write=writes(calls,'team_fees').find(c=>c.method==='PATCH');
  assert.ok(write.url.includes('id=eq.'+feeId));
  assert.ok(write.url.includes('workspace_id=eq.'+ws));
  assert.deepEqual(Object.keys(write.body).sort(),['amount_cents','due_on','season','title','updated_at'].sort());
  assert.equal(write.body.title,'Neu');
  assert.equal(write.body.amount_cents,6000);
  assert.equal(write.body.season,'2026/27');
  assert.equal(write.body.due_on,'2026-10-01');
  assert.ok(Date.parse(write.body.updated_at)>=before-1000);
  const data=await response.json();
  assert.equal(Object.hasOwn(data.fee,'charges'),false);
  assert.deepEqual(Object.keys(data.fee).sort(),[
   'id','title','season','amountCents','dueOn','createdAt','counts','paidCents','openCents',
  ].sort());
  assert.equal(data.fee.title,'Neu');
  assert.equal(data.fee.amountCents,6000);
  assert.equal(data.fee.dueOn,'2026-10-01');
  assert.deepEqual(data.fee.counts,{open:1,paid:0,waived:0});
  assert.equal(data.fee.paidCents,0);
  assert.equal(data.fee.openCents,6000);
 });
});

test('DELETE /api/cash/fees verweigert bei bezahlter Charge mit 409 und loescht sonst',async()=>{
 await withStub({role:'trainer',coached:[teamA],feeDetailRows:[{id:feeId,team_id:teamA,workspace_id:ws}],feePaidRows:[{fee_id:feeId}]},async calls=>{
  const response=await cashApi(req('/api/cash/fees?id='+feeId,undefined,{method:'DELETE'}));
  assert.equal(response.status,409);
  assert.equal((await response.json()).error,FEE_PAID_DELETE);
  assert.equal(writes(calls,'team_fees').length,0);
 });
 await withStub({role:'trainer',coached:[teamA]},async calls=>{
  const missing=await cashApi(req('/api/cash/fees?id='+feeId,undefined,{method:'DELETE'}));
  assert.equal(missing.status,404);
  assert.equal((await missing.json()).error,NOT_FOUND);
  const badId=await cashApi(req('/api/cash/fees?id=nope',undefined,{method:'DELETE'}));
  assert.equal(badId.status,400);
  assert.equal((await badId.json()).error,INVALID);
  assert.equal(writes(calls,'team_fees').length,0);
 });
 await withStub({role:'trainer',coached:[teamA],feeDetailRows:[{id:feeId,team_id:teamB,workspace_id:ws}]},async calls=>{
  const response=await cashApi(req('/api/cash/fees?id='+feeId,undefined,{method:'DELETE'}));
  assert.equal(response.status,403);
  assert.equal((await response.json()).error,TEAM_FORBIDDEN);
  assert.equal(writes(calls,'team_fees').length,0);
 });
 await withStub({role:'trainer',coached:[teamA],feeDetailRows:[{id:feeId,team_id:teamA,workspace_id:ws}],feePaidRows:[]},async calls=>{
  const response=await cashApi(req('/api/cash/fees?id='+feeId,undefined,{method:'DELETE'}));
  assert.equal(response.status,200);
  assert.deepEqual(await response.json(),{ok:true});
  const remove=writes(calls,'team_fees').find(c=>c.method==='DELETE');
  assert.ok(remove.url.includes('id=eq.'+feeId));
  assert.ok(remove.url.includes('workspace_id=eq.'+ws));
  assert.equal(remove.headers.Prefer,'return=minimal');
 });
});

test('PATCH /api/cash/charges setzt Status, paid_on und Notiz und erzwingt paid_on null',async()=>{
 await withStub({role:'trainer',coached:[teamA],feeDetailRows:[{id:feeId,team_id:teamA,workspace_id:ws}]},async calls=>{
  const before=Date.now();
  const response=await cashApi(req('/api/cash/charges',{
   feeId,userId:uA,status:'paid',paidOn:'2026-09-15',note:' Bar ',extra:'x',
  },{method:'PATCH'}));
  assert.equal(response.status,200);
  assert.equal(response.headers.get('cache-control'),'no-store');
  assert.deepEqual(await response.json(),{charge:{feeId,userId:uA,status:'paid',paidOn:'2026-09-15',note:'Bar'}});
  const load=tableCalls(calls,'team_fees').find(c=>c.method==='GET');
  assert.equal(load.url,restUrl('team_fees?id=eq.'+feeId+'&workspace_id=eq.'+ws+'&select=id,team_id,workspace_id'));
  const write=writes(calls,'team_fee_charges').find(c=>c.method==='PATCH');
  assert.equal(write.url,restUrl('team_fee_charges?fee_id=eq.'+feeId+'&user_id=eq.'+uA));
  assert.deepEqual(Object.keys(write.body).sort(),['status','paid_on','note','updated_at'].sort());
  assert.equal(write.body.status,'paid');
  assert.equal(write.body.paid_on,'2026-09-15');
  assert.equal(write.body.note,'Bar');
  assert.ok(Date.parse(write.body.updated_at)>=before-1000);
  assert.equal(Object.hasOwn(write.body,'workspace_id'),false);
 });
 await withStub({role:'trainer',coached:[teamA],feeDetailRows:[{id:feeId,team_id:teamA,workspace_id:ws}]},async calls=>{
  const response=await cashApi(req('/api/cash/charges',{feeId,userId:uB,status:'open',paidOn:'2026-09-15',note:''},{method:'PATCH'}));
  assert.equal(response.status,200);
  assert.deepEqual(await response.json(),{charge:{feeId,userId:uB,status:'open',paidOn:null,note:''}});
  const write=writes(calls,'team_fee_charges').find(c=>c.method==='PATCH');
  assert.equal(write.body.paid_on,null);
  assert.equal(write.body.status,'open');
 });
});

test('PATCH /api/cash/charges prueft Eingaben, Fee, Rechte und fehlende Charge',async()=>{
 await withStub({role:'trainer',coached:[teamA]},async calls=>{
  for(const [body,message] of [
   [{feeId:'nope',userId:uA,status:'open'},INVALID],
   [{feeId,userId:'nope',status:'open'},INVALID],
   [{feeId,userId:uA,status:'foo'},'Status: offen, bezahlt oder befreit.'],
   [{feeId,userId:uA,status:'paid'},'Bezahlt am: bitte ein gültiges Datum angeben (JJJJ-MM-TT).'],
  ]){
   const response=await cashApi(req('/api/cash/charges',body,{method:'PATCH'}));
   assert.equal(response.status,400,message);
   assert.equal((await response.json()).error,message);
  }
  assert.equal(tableCalls(calls,'team_fees').length,0);
 });
 await withStub({role:'trainer',coached:[teamA]},async calls=>{
  const missing=await cashApi(req('/api/cash/charges',{feeId,userId:uA,status:'open'},{method:'PATCH'}));
  assert.equal(missing.status,404);
  assert.equal((await missing.json()).error,NOT_FOUND);
  assert.equal(writes(calls,'team_fee_charges').length,0);
 });
 await withStub({role:'trainer',coached:[teamA],feeDetailRows:[{id:feeId,team_id:teamB,workspace_id:ws}]},async calls=>{
  const response=await cashApi(req('/api/cash/charges',{feeId,userId:uA,status:'open'},{method:'PATCH'}));
  assert.equal(response.status,403);
  assert.equal((await response.json()).error,TEAM_FORBIDDEN);
  assert.equal(writes(calls,'team_fee_charges').length,0);
 });
 await withStub({role:'trainer',coached:[teamA],feeDetailRows:[{id:feeId,team_id:teamA,workspace_id:ws}],chargePatchRows:[]},async()=>{
  const response=await cashApi(req('/api/cash/charges',{feeId,userId:uA,status:'open'},{method:'PATCH'}));
  assert.equal(response.status,404);
  assert.equal((await response.json()).error,NOT_FOUND);
 });
});

test('POST /api/cash/entries speichert Einnahmen und Ausgaben mit Feldern',async()=>{
 await withStub({role:'trainer',coached:[teamA]},async calls=>{
  const response=await cashApi(req('/api/cash/entries',{
   teamId:teamA,kind:'income',amountCents:2500,entryDate:'2026-10-01',description:' Spende ',
   workspaceId:'fremd',createdBy:'fremd',extra:true,
  },{method:'POST'}));
  assert.equal(response.status,200);
  assert.equal(response.headers.get('cache-control'),'no-store');
  const write=writes(calls,'team_cash_entries').find(c=>c.method==='POST');
  assert.deepEqual(write.body,{
   workspace_id:ws,team_id:teamA,kind:'income',amount_cents:2500,entry_date:'2026-10-01',
   description:'Spende',created_by:'user-a',
  });
  const data=await response.json();
  assert.deepEqual(Object.keys(data.entry).sort(),[
   'id','kind','amountCents','entryDate','description','createdAt',
  ].sort());
  assert.equal(data.entry.id,entryId);
  assert.equal(data.entry.kind,'income');
  assert.equal(data.entry.amountCents,2500);
  assert.equal(data.entry.entryDate,'2026-10-01');
  assert.equal(data.entry.description,'Spende');
 });
 await withStub({role:'trainer',coached:[teamA]},async calls=>{
  const response=await cashApi(req('/api/cash/entries',{teamId:teamA,kind:'expense',amountCents:900,entryDate:'',description:'Bälle'},{method:'POST'}));
  assert.equal(response.status,200);
  const write=writes(calls,'team_cash_entries').find(c=>c.method==='POST');
  assert.equal(write.body.entry_date,todayBerlinDate());
  assert.equal(write.body.kind,'expense');
 });
});

test('POST /api/cash/entries validiert Eingaben und prueft Mannschaftsrechte',async()=>{
 await withStub({role:'trainer',coached:[teamA]},async calls=>{
  const forbidden=await cashApi(req('/api/cash/entries',{teamId:teamB,kind:'income',amountCents:500,entryDate:'2026-10-01',description:'Test'},{method:'POST'}));
  assert.equal(forbidden.status,403);
  assert.equal((await forbidden.json()).error,TEAM_FORBIDDEN);
  assert.equal(writes(calls,'team_cash_entries').length,0);
 });
 await withStub({role:'trainer',coached:[teamA]},async calls=>{
  for(const [body,message] of [
   [{teamId:'nope',kind:'income',amountCents:500,description:'Test'},'Ungültige Mannschaft.'],
   [{teamId:teamA,kind:'foo',amountCents:500,description:'Test'},'Art: Einnahme oder Ausgabe.'],
   [{teamId:teamA,kind:'income',amountCents:0,description:'Test'},'Betrag in Euro angeben, z. B. 12,50.'],
   [{teamId:teamA,kind:'income',amountCents:500,entryDate:'2026-02-30',description:'Test'},'Datum: bitte ein gültiges Datum angeben (JJJJ-MM-TT).'],
   [{teamId:teamA,kind:'income',amountCents:500,description:'   '},'Beschreibung: 1 bis 200 Zeichen.'],
  ]){
   const response=await cashApi(req('/api/cash/entries',body,{method:'POST'}));
   assert.equal(response.status,400,message);
   assert.equal((await response.json()).error,message);
  }
  const broken=await cashApi(req('/api/cash/entries','{kaputt',{method:'POST'}));
  assert.equal(broken.status,400);
  assert.equal((await broken.json()).error,INVALID);
  assert.equal(writes(calls,'team_cash_entries').length,0);
 });
});

test('PATCH /api/cash/entries prueft ID, Eintrag, Rechte und aktualisiert Felder',async()=>{
 await withStub({role:'trainer',coached:[teamA]},async()=>{
  const badId=await cashApi(req('/api/cash/entries',{id:'nope',kind:'expense',amountCents:1200,entryDate:'2026-10-02',description:'Bälle'},{method:'PATCH'}));
  assert.equal(badId.status,400);
  assert.equal((await badId.json()).error,INVALID);
 });
 await withStub({role:'trainer',coached:[teamA]},async calls=>{
  const missing=await cashApi(req('/api/cash/entries',{id:entryId,kind:'expense',amountCents:1200,entryDate:'2026-10-02',description:'Bälle'},{method:'PATCH'}));
  assert.equal(missing.status,404);
  assert.equal((await missing.json()).error,NOT_FOUND);
  assert.equal(writes(calls,'team_cash_entries').length,0);
 });
 await withStub({role:'trainer',coached:[teamA],entryDetailRows:[{id:entryId,team_id:teamB,workspace_id:ws}]},async calls=>{
  const response=await cashApi(req('/api/cash/entries',{id:entryId,kind:'expense',amountCents:1200,entryDate:'2026-10-02',description:'Bälle'},{method:'PATCH'}));
  assert.equal(response.status,403);
  assert.equal((await response.json()).error,TEAM_FORBIDDEN);
  assert.equal(writes(calls,'team_cash_entries').length,0);
 });
 await withStub({role:'trainer',coached:[teamA],entryDetailRows:[{id:entryId,team_id:teamA,workspace_id:ws}]},async calls=>{
  const invalid=await cashApi(req('/api/cash/entries',{id:entryId,kind:'expense',amountCents:1200,description:'Bälle'},{method:'PATCH'}));
  assert.equal(invalid.status,400);
  assert.equal((await invalid.json()).error,'Datum: bitte ein gültiges Datum angeben (JJJJ-MM-TT).');
  assert.equal(writes(calls,'team_cash_entries').length,0);
  const before=Date.now();
  const response=await cashApi(req('/api/cash/entries',{
   id:entryId,kind:'expense',amountCents:1200,entryDate:'2026-10-02',description:' Bälle ',
   teamId:teamB,workspaceId:'fremd',createdBy:'fremd',
  },{method:'PATCH'}));
  assert.equal(response.status,200);
  const load=tableCalls(calls,'team_cash_entries').find(c=>c.method==='GET');
  assert.equal(load.url,restUrl('team_cash_entries?id=eq.'+entryId+'&workspace_id=eq.'+ws+'&select=id,team_id,workspace_id'));
  const write=writes(calls,'team_cash_entries').find(c=>c.method==='PATCH');
  assert.ok(write.url.includes('id=eq.'+entryId));
  assert.ok(write.url.includes('workspace_id=eq.'+ws));
  assert.deepEqual(Object.keys(write.body).sort(),['kind','amount_cents','entry_date','description','updated_at'].sort());
  assert.equal(write.body.kind,'expense');
  assert.equal(write.body.amount_cents,1200);
  assert.equal(write.body.entry_date,'2026-10-02');
  assert.equal(write.body.description,'Bälle');
  assert.ok(Date.parse(write.body.updated_at)>=before-1000);
  const data=await response.json();
  assert.equal(data.entry.id,entryId);
  assert.equal(data.entry.kind,'expense');
  assert.equal(data.entry.amountCents,1200);
  assert.equal(data.entry.entryDate,'2026-10-02');
  assert.equal(data.entry.description,'Bälle');
 });
});

test('DELETE /api/cash/entries prueft ID, Eintrag und Rechte und loescht mit return=minimal',async()=>{
 await withStub({role:'trainer',coached:[teamA]},async()=>{
  const badId=await cashApi(req('/api/cash/entries?id=nope',undefined,{method:'DELETE'}));
  assert.equal(badId.status,400);
  assert.equal((await badId.json()).error,INVALID);
 });
 await withStub({role:'trainer',coached:[teamA]},async calls=>{
  const missing=await cashApi(req('/api/cash/entries?id='+entryId,undefined,{method:'DELETE'}));
  assert.equal(missing.status,404);
  assert.equal((await missing.json()).error,NOT_FOUND);
  assert.equal(writes(calls,'team_cash_entries').length,0);
 });
 await withStub({role:'trainer',coached:[teamA],entryDetailRows:[{id:entryId,team_id:teamB,workspace_id:ws}]},async calls=>{
  const response=await cashApi(req('/api/cash/entries?id='+entryId,undefined,{method:'DELETE'}));
  assert.equal(response.status,403);
  assert.equal((await response.json()).error,TEAM_FORBIDDEN);
  assert.equal(writes(calls,'team_cash_entries').length,0);
 });
 await withStub({role:'trainer',coached:[teamA],entryDetailRows:[{id:entryId,team_id:teamA,workspace_id:ws}]},async calls=>{
  const response=await cashApi(req('/api/cash/entries?id='+entryId,undefined,{method:'DELETE'}));
  assert.equal(response.status,200);
  assert.deepEqual(await response.json(),{ok:true});
  const remove=writes(calls,'team_cash_entries').find(c=>c.method==='DELETE');
  assert.ok(remove.url.includes('id=eq.'+entryId));
  assert.ok(remove.url.includes('workspace_id=eq.'+ws));
  assert.equal(remove.headers.Prefer,'return=minimal');
 });
});

test('GET /api/cash/report filtert Beitraege nach Saison und behaelt alle Eintraege der Mannschaft',async()=>{
 const seasonFee=feeRow({id:feeId,season:'2026/27',amount_cents:5000});
 const otherSeason=feeRow({id:otherFeeId,title:'Trainingslager',season:'2025/26',amount_cents:2500,created_at:'2026-12-20T10:00:00.000Z'});
 const charges=[
  chargeRow({fee_id:feeId,user_id:uA,status:'paid',paid_on:'2026-09-10'}),
  chargeRow({fee_id:feeId,user_id:uB,status:'open'}),
  chargeRow({fee_id:otherFeeId,user_id:uA,status:'paid',paid_on:'2025-09-10'}),
 ];
 const entries=[
  entryRow({id:entryId,kind:'income',amount_cents:2000,entry_date:'2026-10-01'}),
  entryRow({id:otherEntryId,kind:'expense',amount_cents:500,entry_date:'2026-10-05'}),
 ];
 await withStub({role:'trainer',coached:[teamA],fees:[otherSeason,seasonFee],charges,entries,roster:[
  {team_id:teamA,user_id:uA,name:'Anna'},
  {team_id:teamA,user_id:uB,name:'Ben'},
 ]},async calls=>{
  const response=await cashApi(req('/api/cash/report?teamId='+teamA+'&season='+encodeURIComponent('2026/27')));
  assert.equal(response.status,200);
  assert.equal(response.headers.get('cache-control'),'no-store');
  const data=await response.json();
  assert.equal(data.teamId,teamA);
  assert.equal(data.teamName,'C-Jugend');
  assert.equal(data.season,'2026/27');
  assert.deepEqual(data.stand,{paidCents:5000,penaltyPaidCents:0,incomeCents:2000,expenseCents:500,balanceCents:6500});
  assert.deepEqual(data.fees.map(fee=>fee.id),[feeId]);
  assert.deepEqual(Object.keys(data.fees[0]).sort(),[
   'id','title','season','amountCents','dueOn','createdAt','counts','paidCents','openCents','charges',
  ].sort());
  assert.deepEqual(data.fees[0].charges.map(charge=>charge.name),['Anna','Ben']);
  assert.deepEqual(data.entries.map(entry=>entry.id),[otherEntryId,entryId]);
  const feesCall=tableCalls(calls,'team_fees').find(c=>c.method==='GET');
  assert.ok(feesCall.url.includes('team_id=eq.'+teamA));
  assert.ok(feesCall.url.includes('workspace_id=eq.'+ws));
  assert.ok(feesCall.url.includes('season=eq.'+encodeURIComponent('"2026/27"')));
 });
 await withStub({role:'owner',coached:[],fees:[otherSeason,seasonFee],charges,entries},async calls=>{
  const response=await cashApi(req('/api/cash/report?teamId='+teamA));
  assert.equal(response.status,200);
  const data=await response.json();
  assert.equal(data.season,'');
  assert.deepEqual(data.fees.map(fee=>fee.id),[feeId,otherFeeId]);
  assert.deepEqual(data.stand,{paidCents:7500,penaltyPaidCents:0,incomeCents:2000,expenseCents:500,balanceCents:9000});
  const feesCall=tableCalls(calls,'team_fees').find(c=>c.method==='GET');
  assert.equal(feesCall.url.includes('season=eq.'),false);
 });
});

test('GET /api/cash/report quotet die Saison und lehnt zu lange oder ungueltige Werte ab',async()=>{
 await withStub({role:'owner',coached:[],fees:[],charges:[],entries:[]},async calls=>{
  const weird='S"aison\\Test';
  const response=await cashApi(req('/api/cash/report?teamId='+teamA+'&season='+encodeURIComponent(weird)));
  assert.equal(response.status,200);
  const feesCall=tableCalls(calls,'team_fees').find(c=>c.method==='GET');
  const encoded=/season=eq\.([^&]+)/.exec(feesCall.url)?.[1];
  assert.ok(encoded,'season-Filter fehlt');
  assert.equal(decodeURIComponent(encoded),'"S\\"aison\\\\Test"');
  const before=tableCalls(calls,'team_fees').length;
  for(const bad of ['s'.repeat(21),'a\u0001b']){
   const rejected=await cashApi(req('/api/cash/report?teamId='+teamA+'&season='+encodeURIComponent(bad)));
   assert.equal(rejected.status,400,String(bad));
   assert.equal((await rejected.json()).error,INVALID);
  }
  assert.equal(tableCalls(calls,'team_fees').length,before,'ungueltige Saison darf nicht abfragen');
 });
});

test('GET /api/cash/report prueft teamId, Methode und Mannschaftsrechte',async()=>{
 await withStub({role:'player',coached:[],treasurerTeams:[]},async calls=>{
  const response=await cashApi(req('/api/cash/report?teamId='+teamA));
  assert.equal(response.status,403);
  assert.equal((await response.json()).error,TEAM_FORBIDDEN);
  assert.equal(tableCalls(calls,'team_fees').length,0);
 });
 await withStub({role:'player',coached:[],treasurerTeams:[teamB]},async()=>{
  const allowed=await cashApi(req('/api/cash/report?teamId='+teamB));
  assert.equal(allowed.status,200);
  const forbidden=await cashApi(req('/api/cash/report?teamId='+teamA));
  assert.equal(forbidden.status,403);
  assert.equal((await forbidden.json()).error,TEAM_FORBIDDEN);
 });
 await withStub({role:'trainer',coached:[teamA]},async calls=>{
  for(const path of ['/api/cash/report','/api/cash/report?teamId=nope']){
   const response=await cashApi(req(path));
   assert.equal(response.status,400,path);
   assert.equal((await response.json()).error,INVALID);
  }
  const post=await cashApi(req('/api/cash/report?teamId='+teamA,undefined,{method:'POST'}));
  assert.equal(post.status,405);
  assert.equal((await post.json()).error,'Methode nicht erlaubt.');
  assert.equal(tableCalls(calls,'team_fees').length,0);
 });
});

test('GET /api/cash/mine liefert jedem Spieler die eigenen Charges in camelCase',async()=>{
 const mineRows=[
  {fee_id:feeId,title:'Saisonbeitrag',team_name:'C-Jugend',season:'2026/27',amount_cents:5000,due_on:'2026-09-01',status:'open',paid_on:null},
  {fee_id:otherFeeId,title:'Trainingslager',team_name:'D-Jugend',season:'',amount_cents:2500,due_on:null,status:'paid',paid_on:'2026-05-02'},
 ];
 await withStub({role:'player',coached:[],treasurerTeams:[],mineRows},async calls=>{
  const response=await cashApi(req('/api/cash/mine'));
  assert.equal(response.status,200);
  assert.equal(response.headers.get('cache-control'),'no-store');
  assert.deepEqual(await response.json(),{charges:[
   {feeId,title:'Saisonbeitrag',teamName:'C-Jugend',season:'2026/27',amountCents:5000,dueOn:'2026-09-01',status:'open',paidOn:null},
   {feeId:otherFeeId,title:'Trainingslager',teamName:'D-Jugend',season:'',amountCents:2500,dueOn:null,status:'paid',paidOn:'2026-05-02'},
  ],penalties:[]});
  const rpc=calls.find(c=>c.url.includes('/rest/v1/rpc/my_cash_charges'));
  assert.ok(rpc);
  assert.equal(rpc.method,'POST');
  assert.deepEqual(rpc.body,{p_workspace:ws});
  assert.equal(tableCalls(calls,'team_fees').length,0);
 });
 await withStub({role:'player',coached:[],mineRows:[]},async calls=>{
  const post=await cashApi(req('/api/cash/mine',undefined,{method:'POST'}));
  assert.equal(post.status,405);
  assert.equal((await post.json()).error,'Methode nicht erlaubt.');
  assert.equal(calls.some(c=>c.url.includes('rpc/my_cash_charges')),false);
 });
 await withStub({role:'player',coached:[],errors:[{match:'rpc/my_cash_charges',code:'PGRST202',status:404}]},async()=>{
  const response=await cashApi(req('/api/cash/mine'));
  assert.equal(response.status,503);
  const data=await response.json();
  assert.equal(data.error,NOT_RELEASED);
  assert.equal(data.code,'unavailable');
 });
});

test('fehlendes Schema meldet 503, Rechtefehler 403 und Datenbankfehler 500 ohne interne Codes',async()=>{
 const logged=[];const originalLog=console.error;console.error=(...args)=>logged.push(args.map(String).join(' '));
 try{
  for(const code of ['42P01','PGRST205','PGRST202','42883']){
   await withStub({role:'owner',coached:[],errors:[{match:'team_fees',code,status:404}]},async()=>{
    const response=await cashApi(req('/api/cash?teamId='+teamA));
    assert.equal(response.status,503,code);
    const data=await response.json();
    assert.equal(data.error,NOT_RELEASED);
    assert.equal(data.code,'unavailable');
    assert.ok(!JSON.stringify(data).includes(code));
    assert.equal(response.headers.get('cache-control'),'no-store');
   });
  }
  await withStub({role:'trainer',coached:[teamA],errors:[{match:'rpc/create_team_fee',code:'PGRST205',status:404}]},async()=>{
   const response=await cashApi(req('/api/cash/fees',{teamId:teamA,title:'Beitrag',amountCents:100},{method:'POST'}));
   assert.equal(response.status,503);
   const data=await response.json();
   assert.equal(data.error,NOT_RELEASED);
   assert.equal(data.code,'unavailable');
  });
  await withStub({role:'trainer',coached:[teamA],errors:[{match:'team_cash_entries',code:'42501',status:403}]},async()=>{
   const response=await cashApi(req('/api/cash/entries',{teamId:teamA,kind:'income',amountCents:500,entryDate:'2026-10-01',description:'Test'},{method:'POST'}));
   assert.equal(response.status,403);
   assert.equal((await response.json()).error,TEAM_FORBIDDEN);
   assert.equal(response.headers.get('cache-control'),'no-store');
  });
  await withStub({role:'trainer',coached:[teamA],errors:[{match:'team_cash_entries',code:'XX000',status:500}]},async()=>{
   const response=await cashApi(req('/api/cash/entries',{teamId:teamA,kind:'income',amountCents:500,entryDate:'2026-10-01',description:'Geheimer Text'},{method:'POST'}));
   assert.equal(response.status,500);
   const data=await response.json();
   assert.equal(data.error,SAVE_FAILED);
   assert.ok(!JSON.stringify(data).includes('XX000'));
   assert.equal(response.headers.get('cache-control'),'no-store');
  });
  assert.ok(logged.length>0);
  const joined=logged.join('\n');
  assert.ok(joined.includes('cash_api_failed'));
  assert.ok(!joined.includes('Geheimer Text'));
 }finally{console.error=originalLog}
});

test('GET /api/cash?teamId liefert Strafen und Strafenkatalog und rechnet bezahlte Strafen ein',async()=>{
 const penalties=[
  penaltyRow({id:penaltyId,user_id:uA,title:'Verspätung Training',amount_cents:500,status:'paid',paid_on:'2026-10-10',note:'Bar',catalog_id:catalogId,created_at:'2026-10-10T10:00:00.000Z'}),
  penaltyRow({id:otherPenaltyId,user_id:uC,title:'Gelbe Karte',amount_cents:1000,status:'open',paid_on:null,note:'',catalog_id:null,created_at:'2026-10-05T10:00:00.000Z'}),
 ];
 const catalog=[
  catalogRow({id:otherCatalogId,title:'Gelbe Karte',amount_cents:1000}),
  catalogRow({id:catalogId,title:'Verspätung Training',amount_cents:500}),
 ];
 await withStub({
  role:'trainer',coached:[teamA],fees:[feeRow()],
  charges:[chargeRow({fee_id:feeId,user_id:uA,status:'paid',paid_on:'2026-09-10',note:''})],
  entries:[
   entryRow({id:entryId,kind:'income',amount_cents:2000,entry_date:'2026-10-01'}),
   entryRow({id:otherEntryId,kind:'expense',amount_cents:500,entry_date:'2026-10-05'}),
  ],
  roster:[{team_id:teamA,user_id:uA,name:'Anna'}],
  penalties,penaltyCatalog:catalog,
 },async calls=>{
  const response=await cashApi(req('/api/cash?teamId='+teamA));
  assert.equal(response.status,200);
  const data=await response.json();
  assert.deepEqual(data.stand,{paidCents:5000,penaltyPaidCents:500,incomeCents:2000,expenseCents:500,balanceCents:7000});
  assert.deepEqual(data.penalties.map(row=>row.id),[penaltyId,otherPenaltyId]);
  assert.deepEqual(Object.keys(data.penalties[0]).sort(),[
   'id','title','amountCents','status','paidOn','note','userId','name','catalogId','createdAt',
  ].sort());
  assert.equal(data.penalties[0].name,'Anna');
  assert.equal(data.penalties[0].userId,uA);
  assert.equal(data.penalties[0].amountCents,500);
  assert.equal(data.penalties[0].status,'paid');
  assert.equal(data.penalties[0].paidOn,'2026-10-10');
  assert.equal(data.penalties[0].note,'Bar');
  assert.equal(data.penalties[0].catalogId,catalogId);
  assert.equal(data.penalties[0].createdAt,'2026-10-10T10:00:00.000Z');
  assert.equal(data.penalties[1].name,'Unbekannt');
  assert.equal(data.penalties[1].catalogId,null);
  assert.deepEqual(data.penaltyCatalog,[
   {id:otherCatalogId,title:'Gelbe Karte',amountCents:1000},
   {id:catalogId,title:'Verspätung Training',amountCents:500},
  ]);
  const penaltiesCall=tableCalls(calls,'team_penalties').find(c=>c.method==='GET');
  assert.equal(penaltiesCall.url,restUrl('team_penalties?team_id=eq.'+teamA+'&workspace_id=eq.'+ws+'&select=id,title,amount_cents,status,paid_on,note,user_id,catalog_id,created_at&order=created_at.desc'));
  const catalogCall=tableCalls(calls,'team_penalty_catalog').find(c=>c.method==='GET');
  assert.equal(catalogCall.url,restUrl('team_penalty_catalog?team_id=eq.'+teamA+'&workspace_id=eq.'+ws+'&select=id,title,amount_cents&order=title.asc'));
 });
});

test('POST /api/cash/penalties vergibt frei, prueft Rechte je Rolle und validiert Eingaben',async()=>{
 await withStub({role:'trainer',coached:[teamA],roster:[{team_id:teamA,user_id:uA,name:'Anna'}]},async calls=>{
  const response=await cashApi(req('/api/cash/penalties',{
   teamId:teamA,userId:uA,title:' Verspätung ',amountCents:500,note:' Notiz ',
   workspaceId:'fremd',createdBy:'fremd',status:'paid',extra:true,
  },{method:'POST'}));
  assert.equal(response.status,200);
  assert.equal(response.headers.get('cache-control'),'no-store');
  const write=writes(calls,'team_penalties').find(c=>c.method==='POST');
  assert.deepEqual(write.body,{
   workspace_id:ws,team_id:teamA,catalog_id:null,user_id:uA,title:'Verspätung',amount_cents:500,
   status:'open',paid_on:null,note:'Notiz',created_by:'user-a',
  });
  const data=await response.json();
  assert.deepEqual(Object.keys(data.penalty).sort(),[
   'id','title','amountCents','status','paidOn','note','userId','name','catalogId','createdAt',
  ].sort());
  assert.equal(data.penalty.id,penaltyId);
  assert.equal(data.penalty.title,'Verspätung');
  assert.equal(data.penalty.amountCents,500);
  assert.equal(data.penalty.status,'open');
  assert.equal(data.penalty.paidOn,null);
  assert.equal(data.penalty.note,'Notiz');
  assert.equal(data.penalty.userId,uA);
  assert.equal(data.penalty.name,'Anna');
  assert.equal(data.penalty.catalogId,null);
  assert.equal(tableCalls(calls,'team_penalty_catalog').length,0);
 });
 for(const [role,coached,treasurerTeams,teamId] of [
  ['owner',[],[],teamA],
  ['player',[],[teamB],teamB],
 ]){
  await withStub({role,coached,treasurerTeams},async calls=>{
   const response=await cashApi(req('/api/cash/penalties',{teamId,userId:uA,title:'Strafe',amountCents:100},{method:'POST'}));
   assert.equal(response.status,200,role);
   const write=writes(calls,'team_penalties').find(c=>c.method==='POST');
   assert.equal(write.body.team_id,teamId);
   assert.equal(write.body.workspace_id,ws);
  });
 }
 for(const options of [
  {role:'trainer',coached:[teamA]},
  {role:'player',coached:[],treasurerTeams:[teamB]},
 ]){
  await withStub(options,async calls=>{
   const teamId=options.role==='trainer'?teamB:teamA;
   const response=await cashApi(req('/api/cash/penalties',{teamId,userId:uA,title:'Strafe',amountCents:100},{method:'POST'}));
   assert.equal(response.status,403);
   assert.equal((await response.json()).error,TEAM_FORBIDDEN);
   assert.equal(writes(calls,'team_penalties').length,0);
  });
 }
 await withStub({role:'trainer',coached:[teamA]},async calls=>{
  for(const [body,message] of [
   [{teamId:'nope',userId:uA,title:'Strafe',amountCents:100},'Ungültige Mannschaft.'],
   [{teamId:teamA,userId:'nope',title:'Strafe',amountCents:100},INVALID],
   [{teamId:teamA,userId:uA,title:'   ',amountCents:100},'Titel: 1 bis 120 Zeichen.'],
   [{teamId:teamA,userId:uA,title:'Strafe',amountCents:0},'Betrag in Euro angeben, z. B. 12,50.'],
   [{teamId:teamA,userId:uA,title:'Strafe',amountCents:100,note:'n'.repeat(201)},'Notiz: höchstens 200 Zeichen.'],
   [{teamId:teamA,userId:uA,title:'Strafe',amountCents:100,catalogId:'nope'},INVALID],
  ]){
   const response=await cashApi(req('/api/cash/penalties',body,{method:'POST'}));
   assert.equal(response.status,400,message);
   assert.equal((await response.json()).error,message);
  }
  const broken=await cashApi(req('/api/cash/penalties','{kaputt',{method:'POST'}));
  assert.equal(broken.status,400);
  assert.equal((await broken.json()).error,INVALID);
  assert.equal(writes(calls,'team_penalties').length,0);
  assert.equal(tableCalls(calls,'team_penalty_catalog').length,0);
 });
});

test('POST /api/cash/penalties fuellt Titel und Betrag aus dem Katalog der eigenen Mannschaft',async()=>{
 await withStub({role:'trainer',coached:[teamA],penaltyCatalog:[catalogRow()],roster:[{team_id:teamA,user_id:uA,name:'Anna'}]},async calls=>{
  const response=await cashApi(req('/api/cash/penalties',{teamId:teamA,userId:uA,catalogId},{method:'POST'}));
  assert.equal(response.status,200);
  const lookup=tableCalls(calls,'team_penalty_catalog').find(c=>c.method==='GET');
  assert.equal(lookup.url,restUrl('team_penalty_catalog?id=eq.'+catalogId+'&team_id=eq.'+teamA+'&workspace_id=eq.'+ws+'&select=id,title,amount_cents'));
  const write=writes(calls,'team_penalties').find(c=>c.method==='POST');
  assert.equal(write.body.title,'Verspätung Training');
  assert.equal(write.body.amount_cents,500);
  assert.equal(write.body.catalog_id,catalogId);
  const data=await response.json();
  assert.equal(data.penalty.title,'Verspätung Training');
  assert.equal(data.penalty.amountCents,500);
  assert.equal(data.penalty.catalogId,catalogId);
  assert.equal(data.penalty.name,'Anna');
 });
 await withStub({role:'trainer',coached:[teamA],penaltyCatalog:[catalogRow()]},async calls=>{
  const response=await cashApi(req('/api/cash/penalties',{teamId:teamA,userId:uA,title:' Eigene Strafe ',amountCents:700,catalogId},{method:'POST'}));
  assert.equal(response.status,200);
  const write=writes(calls,'team_penalties').find(c=>c.method==='POST');
  assert.equal(write.body.title,'Eigene Strafe');
  assert.equal(write.body.amount_cents,700);
  assert.equal(write.body.catalog_id,catalogId);
 });
 await withStub({role:'trainer',coached:[teamA],penaltyCatalog:[]},async calls=>{
  const response=await cashApi(req('/api/cash/penalties',{teamId:teamA,userId:uA,catalogId},{method:'POST'}));
  assert.equal(response.status,404);
  assert.equal((await response.json()).error,NOT_FOUND);
  assert.equal(writes(calls,'team_penalties').length,0);
 });
});

test('PATCH /api/cash/penalties setzt Status, Zahldatum und Notiz und prueft Rechte',async()=>{
 await withStub({
  role:'trainer',coached:[teamA],penalties:[penaltyRow()],
  penaltyDetailRows:[{id:penaltyId,team_id:teamA,workspace_id:ws,user_id:uA}],
  roster:[{team_id:teamA,user_id:uA,name:'Anna'}],
 },async calls=>{
  const before=Date.now();
  const response=await cashApi(req('/api/cash/penalties',{id:penaltyId,status:'paid',paidOn:'2026-10-10',note:' Bar ',extra:'x'},{method:'PATCH'}));
  assert.equal(response.status,200);
  assert.equal(response.headers.get('cache-control'),'no-store');
  const load=tableCalls(calls,'team_penalties').find(c=>c.method==='GET');
  assert.equal(load.url,restUrl('team_penalties?id=eq.'+penaltyId+'&workspace_id=eq.'+ws+'&select=id,team_id,workspace_id,user_id'));
  const write=writes(calls,'team_penalties').find(c=>c.method==='PATCH');
  assert.equal(write.url,restUrl('team_penalties?id=eq.'+penaltyId+'&workspace_id=eq.'+ws));
  assert.deepEqual(Object.keys(write.body).sort(),['status','paid_on','note','updated_at'].sort());
  assert.equal(write.body.status,'paid');
  assert.equal(write.body.paid_on,'2026-10-10');
  assert.equal(write.body.note,'Bar');
  assert.ok(Date.parse(write.body.updated_at)>=before-1000);
  const data=await response.json();
  assert.equal(data.penalty.id,penaltyId);
  assert.equal(data.penalty.status,'paid');
  assert.equal(data.penalty.paidOn,'2026-10-10');
  assert.equal(data.penalty.note,'Bar');
  assert.equal(data.penalty.name,'Anna');
 });
 await withStub({role:'trainer',coached:[teamA],penaltyDetailRows:[{id:penaltyId,team_id:teamA,workspace_id:ws,user_id:uA}]},async calls=>{
  const response=await cashApi(req('/api/cash/penalties',{id:penaltyId,status:'paid',note:''},{method:'PATCH'}));
  assert.equal(response.status,200);
  const write=writes(calls,'team_penalties').find(c=>c.method==='PATCH');
  assert.equal(write.body.paid_on,todayBerlinDate());
  await cashApi(req('/api/cash/penalties',{id:penaltyId,status:'open',paidOn:'2026-10-10',note:''},{method:'PATCH'}));
  const reopened=writes(calls,'team_penalties').filter(c=>c.method==='PATCH').at(-1);
  assert.equal(reopened.body.paid_on,null);
  assert.equal(reopened.body.status,'open');
  await cashApi(req('/api/cash/penalties',{id:penaltyId,status:'waived',paidOn:'2026-10-10',note:''},{method:'PATCH'}));
  const waived=writes(calls,'team_penalties').filter(c=>c.method==='PATCH').at(-1);
  assert.equal(waived.body.paid_on,null);
  assert.equal(waived.body.status,'waived');
 });
 await withStub({role:'trainer',coached:[teamA]},async calls=>{
  for(const [body,message] of [
   [{id:'nope',status:'open'},INVALID],
   [{id:penaltyId,status:'foo'},'Status: offen, bezahlt oder befreit.'],
   [{id:penaltyId,status:'paid',paidOn:'2026-02-30'},'Bezahlt am: bitte ein gültiges Datum angeben (JJJJ-MM-TT).'],
   [{id:penaltyId,status:'open',note:'n'.repeat(201)},'Notiz: höchstens 200 Zeichen.'],
  ]){
   const response=await cashApi(req('/api/cash/penalties',body,{method:'PATCH'}));
   assert.equal(response.status,400,message);
   assert.equal((await response.json()).error,message);
  }
  assert.equal(tableCalls(calls,'team_penalties').length,0);
  assert.equal(writes(calls,'team_penalties').length,0);
 });
 await withStub({role:'trainer',coached:[teamA]},async calls=>{
  const missing=await cashApi(req('/api/cash/penalties',{id:penaltyId,status:'open'},{method:'PATCH'}));
  assert.equal(missing.status,404);
  assert.equal((await missing.json()).error,NOT_FOUND);
  assert.equal(writes(calls,'team_penalties').length,0);
 });
 await withStub({role:'trainer',coached:[teamA],penaltyDetailRows:[{id:penaltyId,team_id:teamB,workspace_id:ws,user_id:uA}]},async calls=>{
  const response=await cashApi(req('/api/cash/penalties',{id:penaltyId,status:'open'},{method:'PATCH'}));
  assert.equal(response.status,403);
  assert.equal((await response.json()).error,TEAM_FORBIDDEN);
  assert.equal(writes(calls,'team_penalties').length,0);
 });
 await withStub({role:'trainer',coached:[teamA],penaltyDetailRows:[{id:penaltyId,team_id:teamA,workspace_id:ws,user_id:uA}],penaltyPatchRows:[]},async()=>{
  const response=await cashApi(req('/api/cash/penalties',{id:penaltyId,status:'open'},{method:'PATCH'}));
  assert.equal(response.status,404);
  assert.equal((await response.json()).error,NOT_FOUND);
 });
});

test('PATCH /api/cash/penalties aendert Titel, Betrag und Spieler und prueft Rechte',async()=>{
 await withStub({
  role:'trainer',coached:[teamA],penalties:[penaltyRow()],
  penaltyDetailRows:[{id:penaltyId,team_id:teamA,workspace_id:ws,user_id:uA}],
  roster:[{team_id:teamA,user_id:uB,name:'Berta'}],
 },async calls=>{
  const before=Date.now();
  const response=await cashApi(req('/api/cash/penalties',{
   id:penaltyId,status:'open',paidOn:null,note:' Notiz ',
   title:'  Handy vergessen  ',amountCents:750,userId:uB,
  },{method:'PATCH'}));
  assert.equal(response.status,200);
  const write=writes(calls,'team_penalties').find(c=>c.method==='PATCH');
  assert.equal(write.url,restUrl('team_penalties?id=eq.'+penaltyId+'&workspace_id=eq.'+ws));
  assert.deepEqual(Object.keys(write.body).sort(),
   ['status','paid_on','note','updated_at','title','amount_cents','user_id'].sort());
  assert.equal(write.body.title,'Handy vergessen');
  assert.equal(write.body.amount_cents,750);
  assert.equal(write.body.user_id,uB);
  assert.equal(write.body.status,'open');
  assert.equal(write.body.paid_on,null);
  assert.equal(write.body.note,'Notiz');
  assert.equal('catalog_id' in write.body,false);
  assert.ok(Date.parse(write.body.updated_at)>=before-1000);
  const data=await response.json();
  assert.equal(data.penalty.id,penaltyId);
  assert.equal(data.penalty.title,'Handy vergessen');
  assert.equal(data.penalty.amountCents,750);
  assert.equal(data.penalty.userId,uB);
  assert.equal(data.penalty.name,'Berta');
  assert.equal(data.penalty.status,'open');
  assert.equal(data.penalty.paidOn,null);
  assert.equal(data.penalty.note,'Notiz');
  assert.equal(data.penalty.catalogId,null);
 });
 // Ohne catalogId bleibt die Katalogbindung erhalten; null loest sie.
 await withStub({
  role:'trainer',coached:[teamA],penalties:[penaltyRow({catalog_id:catalogId})],
  penaltyDetailRows:[{id:penaltyId,team_id:teamA,workspace_id:ws,user_id:uA}],
  penaltyCatalog:[catalogRow()],roster:[{team_id:teamA,user_id:uA,name:'Anna'}],
 },async calls=>{
  await cashApi(req('/api/cash/penalties',{id:penaltyId,status:'open',paidOn:null,note:'',title:'Neu',amountCents:100,userId:uA},{method:'PATCH'}));
  const kept=writes(calls,'team_penalties').filter(c=>c.method==='PATCH').at(-1);
  assert.equal('catalog_id' in kept.body,false);
  await cashApi(req('/api/cash/penalties',{id:penaltyId,status:'open',paidOn:null,note:'',title:'Neu',amountCents:100,userId:uA,catalogId:null},{method:'PATCH'}));
  const cleared=writes(calls,'team_penalties').filter(c=>c.method==='PATCH').at(-1);
  assert.equal(cleared.body.catalog_id,null);
  await cashApi(req('/api/cash/penalties',{id:penaltyId,status:'open',paidOn:null,note:'',title:'Neu',amountCents:100,userId:uA,catalogId},{method:'PATCH'}));
  const bound=writes(calls,'team_penalties').filter(c=>c.method==='PATCH').at(-1);
  assert.equal(bound.body.catalog_id,catalogId);
 });
 // Ein Katalogeintrag einer fremden oder unbekannten Mannschaft wird abgelehnt.
 await withStub({
  role:'trainer',coached:[teamA],penaltyDetailRows:[{id:penaltyId,team_id:teamA,workspace_id:ws,user_id:uA}],
  penaltyCatalog:[],
 },async calls=>{
  const response=await cashApi(req('/api/cash/penalties',
   {id:penaltyId,status:'open',paidOn:null,note:'',title:'Neu',amountCents:100,userId:uA,catalogId},{method:'PATCH'}));
  assert.equal(response.status,404);
  assert.equal((await response.json()).error,NOT_FOUND);
  assert.equal(writes(calls,'team_penalties').length,0);
 });
 await withStub({role:'trainer',coached:[teamA]},async calls=>{
  for(const [body,message] of [
   [{id:penaltyId,status:'open',title:''},'Titel: 1 bis 120 Zeichen.'],
   [{id:penaltyId,status:'open',title:'x'.repeat(121)},'Titel: 1 bis 120 Zeichen.'],
   [{id:penaltyId,status:'open',amountCents:0},'Betrag in Euro angeben, z. B. 12,50.'],
   [{id:penaltyId,status:'open',amountCents:100000001},'Betrag in Euro angeben, z. B. 12,50.'],
   [{id:penaltyId,status:'open',userId:'nope'},INVALID],
   [{id:penaltyId,status:'open',catalogId:'nope'},INVALID],
  ]){
   const response=await cashApi(req('/api/cash/penalties',body,{method:'PATCH'}));
   assert.equal(response.status,400,message);
   assert.equal((await response.json()).error,message);
  }
  assert.equal(tableCalls(calls,'team_penalties').length,0);
  assert.equal(writes(calls,'team_penalties').length,0);
 });
 await withStub({
  role:'trainer',coached:[teamA],
  penaltyDetailRows:[{id:penaltyId,team_id:teamB,workspace_id:ws,user_id:uA}],
 },async calls=>{
  const response=await cashApi(req('/api/cash/penalties',
   {id:penaltyId,status:'open',paidOn:null,note:'',title:'Neu',amountCents:100,userId:uB},{method:'PATCH'}));
  assert.equal(response.status,403);
  assert.equal((await response.json()).error,TEAM_FORBIDDEN);
  assert.equal(writes(calls,'team_penalties').length,0);
 });
});

test('DELETE /api/cash/penalties prueft ID, Eintrag und Rechte und loescht mit return=minimal',async()=>{
 await withStub({role:'trainer',coached:[teamA]},async()=>{
  const badId=await cashApi(req('/api/cash/penalties?id=nope',undefined,{method:'DELETE'}));
  assert.equal(badId.status,400);
  assert.equal((await badId.json()).error,INVALID);
 });
 await withStub({role:'trainer',coached:[teamA]},async calls=>{
  const missing=await cashApi(req('/api/cash/penalties?id='+penaltyId,undefined,{method:'DELETE'}));
  assert.equal(missing.status,404);
  assert.equal((await missing.json()).error,NOT_FOUND);
  assert.equal(writes(calls,'team_penalties').length,0);
 });
 await withStub({role:'trainer',coached:[teamA],penaltyDetailRows:[{id:penaltyId,team_id:teamB,workspace_id:ws,user_id:uA}]},async calls=>{
  const response=await cashApi(req('/api/cash/penalties?id='+penaltyId,undefined,{method:'DELETE'}));
  assert.equal(response.status,403);
  assert.equal((await response.json()).error,TEAM_FORBIDDEN);
  assert.equal(writes(calls,'team_penalties').length,0);
 });
 await withStub({role:'trainer',coached:[teamA],penaltyDetailRows:[{id:penaltyId,team_id:teamA,workspace_id:ws,user_id:uA}]},async calls=>{
  const response=await cashApi(req('/api/cash/penalties?id='+penaltyId,undefined,{method:'DELETE'}));
  assert.equal(response.status,200);
  assert.deepEqual(await response.json(),{ok:true});
  const remove=writes(calls,'team_penalties').find(c=>c.method==='DELETE');
  assert.equal(remove.url,restUrl('team_penalties?id=eq.'+penaltyId+'&workspace_id=eq.'+ws));
  assert.equal(remove.headers.Prefer,'return=minimal');
 });
});

test('POST /api/cash/penalty-catalog legt Eintraege an, prueft Rechte und validiert Eingaben',async()=>{
 await withStub({role:'trainer',coached:[teamA]},async calls=>{
  const response=await cashApi(req('/api/cash/penalty-catalog',{
   teamId:teamA,title:' Verspätung ',amountCents:500,workspaceId:'fremd',createdBy:'fremd',extra:true,
  },{method:'POST'}));
  assert.equal(response.status,200);
  assert.equal(response.headers.get('cache-control'),'no-store');
  const write=writes(calls,'team_penalty_catalog').find(c=>c.method==='POST');
  assert.deepEqual(write.body,{workspace_id:ws,team_id:teamA,title:'Verspätung',amount_cents:500,created_by:'user-a'});
  const data=await response.json();
  assert.deepEqual(data.catalogEntry,{id:catalogId,title:'Verspätung',amountCents:500});
 });
 await withStub({role:'player',coached:[],treasurerTeams:[teamB]},async calls=>{
  const response=await cashApi(req('/api/cash/penalty-catalog',{teamId:teamB,title:'Strafe',amountCents:100},{method:'POST'}));
  assert.equal(response.status,200);
  assert.equal(writes(calls,'team_penalty_catalog').find(c=>c.method==='POST').body.team_id,teamB);
 });
 for(const options of [{role:'trainer',coached:[teamA]},{role:'player',coached:[],treasurerTeams:[]}]){
  await withStub(options,async calls=>{
   const teamId=options.role==='trainer'?teamB:teamA;
   const response=await cashApi(req('/api/cash/penalty-catalog',{teamId,title:'Strafe',amountCents:100},{method:'POST'}));
   assert.equal(response.status,403);
   assert.equal((await response.json()).error,TEAM_FORBIDDEN);
   assert.equal(writes(calls,'team_penalty_catalog').length,0);
  });
 }
 await withStub({role:'trainer',coached:[teamA]},async calls=>{
  for(const [body,message] of [
   [{teamId:'nope',title:'Strafe',amountCents:100},'Ungültige Mannschaft.'],
   [{teamId:teamA,title:'   ',amountCents:100},'Titel: 1 bis 120 Zeichen.'],
   [{teamId:teamA,title:'Strafe',amountCents:0},'Betrag in Euro angeben, z. B. 12,50.'],
  ]){
   const response=await cashApi(req('/api/cash/penalty-catalog',body,{method:'POST'}));
   assert.equal(response.status,400,message);
   assert.equal((await response.json()).error,message);
  }
  const broken=await cashApi(req('/api/cash/penalty-catalog','{kaputt',{method:'POST'}));
  assert.equal(broken.status,400);
  assert.equal((await broken.json()).error,INVALID);
  assert.equal(writes(calls,'team_penalty_catalog').length,0);
 });
});

test('PATCH und DELETE /api/cash/penalty-catalog pruefen Eintrag, Rechte und aktualisieren Felder',async()=>{
 await withStub({role:'trainer',coached:[teamA],catalogDetailRows:[{id:catalogId,team_id:teamA,workspace_id:ws}],penaltyCatalog:[catalogRow()]},async calls=>{
  const before=Date.now();
  const response=await cashApi(req('/api/cash/penalty-catalog',{
   id:catalogId,title:' Neu ',amountCents:700,teamId:teamB,workspaceId:'fremd',
  },{method:'PATCH'}));
  assert.equal(response.status,200);
  const load=tableCalls(calls,'team_penalty_catalog').find(c=>c.method==='GET');
  assert.equal(load.url,restUrl('team_penalty_catalog?id=eq.'+catalogId+'&workspace_id=eq.'+ws+'&select=id,team_id,workspace_id'));
  const write=writes(calls,'team_penalty_catalog').find(c=>c.method==='PATCH');
  assert.equal(write.url,restUrl('team_penalty_catalog?id=eq.'+catalogId+'&workspace_id=eq.'+ws));
  assert.deepEqual(Object.keys(write.body).sort(),['title','amount_cents','updated_at'].sort());
  assert.equal(write.body.title,'Neu');
  assert.equal(write.body.amount_cents,700);
  assert.ok(Date.parse(write.body.updated_at)>=before-1000);
  const data=await response.json();
  assert.deepEqual(data.catalogEntry,{id:catalogId,title:'Neu',amountCents:700});
 });
 await withStub({role:'trainer',coached:[teamA]},async calls=>{
  const badId=await cashApi(req('/api/cash/penalty-catalog',{id:'nope',title:'Neu',amountCents:700},{method:'PATCH'}));
  assert.equal(badId.status,400);
  assert.equal((await badId.json()).error,INVALID);
  const invalid=await cashApi(req('/api/cash/penalty-catalog',{id:catalogId,title:'',amountCents:700},{method:'PATCH'}));
  assert.equal(invalid.status,400);
  assert.equal((await invalid.json()).error,'Titel: 1 bis 120 Zeichen.');
  const missing=await cashApi(req('/api/cash/penalty-catalog',{id:catalogId,title:'Neu',amountCents:700},{method:'PATCH'}));
  assert.equal(missing.status,404);
  assert.equal((await missing.json()).error,NOT_FOUND);
  assert.equal(writes(calls,'team_penalty_catalog').length,0);
 });
 await withStub({role:'trainer',coached:[teamA],catalogDetailRows:[{id:catalogId,team_id:teamB,workspace_id:ws}]},async calls=>{
  const response=await cashApi(req('/api/cash/penalty-catalog',{id:catalogId,title:'Neu',amountCents:700},{method:'PATCH'}));
  assert.equal(response.status,403);
  assert.equal((await response.json()).error,TEAM_FORBIDDEN);
  assert.equal(writes(calls,'team_penalty_catalog').length,0);
 });
 await withStub({role:'trainer',coached:[teamA],catalogDetailRows:[{id:catalogId,team_id:teamA,workspace_id:ws}],catalogPatchRows:[]},async()=>{
  const response=await cashApi(req('/api/cash/penalty-catalog',{id:catalogId,title:'Neu',amountCents:700},{method:'PATCH'}));
  assert.equal(response.status,404);
  assert.equal((await response.json()).error,NOT_FOUND);
 });
 await withStub({role:'trainer',coached:[teamA]},async()=>{
  const badId=await cashApi(req('/api/cash/penalty-catalog?id=nope',undefined,{method:'DELETE'}));
  assert.equal(badId.status,400);
  assert.equal((await badId.json()).error,INVALID);
 });
 await withStub({role:'trainer',coached:[teamA]},async calls=>{
  const missing=await cashApi(req('/api/cash/penalty-catalog?id='+catalogId,undefined,{method:'DELETE'}));
  assert.equal(missing.status,404);
  assert.equal((await missing.json()).error,NOT_FOUND);
  assert.equal(writes(calls,'team_penalty_catalog').length,0);
 });
 await withStub({role:'trainer',coached:[teamA],catalogDetailRows:[{id:catalogId,team_id:teamB,workspace_id:ws}]},async calls=>{
  const response=await cashApi(req('/api/cash/penalty-catalog?id='+catalogId,undefined,{method:'DELETE'}));
  assert.equal(response.status,403);
  assert.equal((await response.json()).error,TEAM_FORBIDDEN);
  assert.equal(writes(calls,'team_penalty_catalog').length,0);
 });
 await withStub({role:'trainer',coached:[teamA],catalogDetailRows:[{id:catalogId,team_id:teamA,workspace_id:ws}]},async calls=>{
  const response=await cashApi(req('/api/cash/penalty-catalog?id='+catalogId,undefined,{method:'DELETE'}));
  assert.equal(response.status,200);
  assert.deepEqual(await response.json(),{ok:true});
  const remove=writes(calls,'team_penalty_catalog').find(c=>c.method==='DELETE');
  assert.equal(remove.url,restUrl('team_penalty_catalog?id=eq.'+catalogId+'&workspace_id=eq.'+ws));
  assert.equal(remove.headers.Prefer,'return=minimal');
 });
});

test('GET /api/cash/mine liefert zusaetzlich eigene Strafen aus my_cash_penalties',async()=>{
 const minePenaltyRows=[
  {id:penaltyId,title:'Verspätung Training',team_name:'C-Jugend',amount_cents:500,status:'paid',paid_on:'2026-10-10',created_at:'2026-10-10T10:00:00.000Z'},
  {id:otherPenaltyId,title:'Gelbe Karte',team_name:'D-Jugend',amount_cents:1000,status:'open',paid_on:null,created_at:'2026-10-05T10:00:00.000Z'},
 ];
 await withStub({role:'player',coached:[],treasurerTeams:[],mineRows:[],minePenaltyRows},async calls=>{
  const response=await cashApi(req('/api/cash/mine'));
  assert.equal(response.status,200);
  assert.deepEqual(await response.json(),{charges:[],penalties:[
   {id:penaltyId,title:'Verspätung Training',teamName:'C-Jugend',amountCents:500,status:'paid',paidOn:'2026-10-10',createdAt:'2026-10-10T10:00:00.000Z'},
   {id:otherPenaltyId,title:'Gelbe Karte',teamName:'D-Jugend',amountCents:1000,status:'open',paidOn:null,createdAt:'2026-10-05T10:00:00.000Z'},
  ]});
  const rpc=calls.find(c=>c.url.includes('/rest/v1/rpc/my_cash_penalties'));
  assert.ok(rpc);
  assert.equal(rpc.method,'POST');
  assert.deepEqual(rpc.body,{p_workspace:ws});
 });
 await withStub({role:'player',coached:[],errors:[{match:'rpc/my_cash_penalties',code:'PGRST202',status:404}]},async()=>{
  const response=await cashApi(req('/api/cash/mine'));
  assert.equal(response.status,503);
  assert.equal((await response.json()).error,NOT_RELEASED);
 });
});

test('GET /api/cash/report liefert Strafen mit Namen und rechnet bezahlte Strafen ein',async()=>{
 const penalties=[
  penaltyRow({id:penaltyId,user_id:uA,title:'Verspätung Training',amount_cents:500,status:'paid',paid_on:'2026-10-10',note:'',created_at:'2026-10-10T10:00:00.000Z'}),
  penaltyRow({id:otherPenaltyId,user_id:uB,title:'Gelbe Karte',amount_cents:1000,status:'open',paid_on:null,note:'',created_at:'2026-10-05T10:00:00.000Z'}),
 ];
 await withStub({
  role:'trainer',coached:[teamA],fees:[feeRow()],
  charges:[chargeRow({fee_id:feeId,user_id:uA,status:'paid',paid_on:'2026-09-10'})],
  entries:[],
  roster:[{team_id:teamA,user_id:uA,name:'Anna'},{team_id:teamA,user_id:uB,name:'Ben'}],
  penalties,
 },async()=>{
  const response=await cashApi(req('/api/cash/report?teamId='+teamA));
  assert.equal(response.status,200);
  const data=await response.json();
  assert.equal(data.season,'');
  assert.deepEqual(data.stand,{paidCents:5000,penaltyPaidCents:500,incomeCents:0,expenseCents:0,balanceCents:5500});
  assert.deepEqual(data.penalties.map(penalty=>penalty.name),['Anna','Ben']);
  assert.deepEqual(data.penalties.map(penalty=>penalty.status),['paid','open']);
  assert.equal(data.penalties[0].paidOn,'2026-10-10');
  assert.equal(data.penalties[0].amountCents,500);
 });
});

test('Neue Strafen-Routen lehnen falsche Methoden mit 405 ab',async()=>{
 await withStub({role:'trainer',coached:[teamA]},async calls=>{
  for(const path of ['/api/cash/penalties','/api/cash/penalty-catalog']){
   const response=await cashApi(req(path,undefined,{method:'GET'}));
   assert.equal(response.status,405,path);
   assert.equal((await response.json()).error,'Methode nicht erlaubt.');
  }
  assert.equal(restCalls(calls).length,0);
 });
});

test('worker/api.mjs leitet /api/cash vor der Teams-API an cashApi weiter',async()=>{
 await withStub({role:'owner',coached:[],teams:[{id:teamA,name:'C-Jugend'}]},async calls=>{
  const response=await api(req('/api/cash'));
  assert.equal(response.status,200);
  assert.deepEqual(await response.json(),{teams:[{id:teamA,name:'C-Jugend'}]});
  const missing=await api(req('/api/cash/feez'));
  assert.equal(missing.status,404);
  assert.equal(tableCalls(calls,'team_fees').length,0);
 });
});
