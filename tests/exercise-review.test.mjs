import test from 'node:test';
import assert from 'node:assert/strict';
import {parseIdText,parseReviewArgs,isCalendarDay,reviewDay,reviewPatch,needsChange,runReview} from '../scripts/exercise-review.mjs';
import {cloudCatalog} from '../worker/storage.mjs';

const OWN_ID='ex-'+'a'.repeat(24);

function fakeRest(rows){
 const calls=[],state=rows.map(row=>({...row}));
 const idsFrom=path=>/id=in\.\(([^)]*)\)/.exec(path)?.[1]?.split(',').map(decodeURIComponent)||[];
 const rest=async(path,method='GET',body)=>{
  calls.push({path,method,body});
  if(method==='GET'&&path.includes('reviewed=eq.true'))return state.filter(row=>row.reviewed).map(row=>({...row}));
  if(method==='GET'){
   const ids=idsFrom(path.slice(path.indexOf('?')));
   return state.filter(row=>ids.includes(row.id)).sort((a,b)=>a.id.localeCompare(b.id)).map(row=>({...row}));
  }
  if(method==='PATCH'){
   const ids=idsFrom(path.slice(path.indexOf('?')));
   const updated=[];
   for(const row of state)if(ids.includes(row.id)){Object.assign(row,body);updated.push({...row})}
   return updated;
  }
  throw Error('Unerwartete Datenbankaktion: '+method+' '+path);
 };
 return {rest,calls,state};
}

const baseRows=()=>[
 {id:'sc27-001',workspace_id:null,reviewed:false,reviewed_at:null,reviewed_by:null},
 {id:'sc27-002',workspace_id:null,reviewed:false,reviewed_at:null,reviewed_by:null},
 {id:'sc27-003',workspace_id:null,reviewed:true,reviewed_at:'2026-12-01',reviewed_by:'Redaktion'},
 {id:OWN_ID,workspace_id:'11111111-1111-4111-8111-111111111111',reviewed:false,reviewed_at:null,reviewed_by:null},
];

test('id lists accept commas, lines and comments and reject invalid ids',()=>{
 assert.deepEqual(parseIdText('sc27-001, sc27-002\n# Kommentar\n\nsc27-001 ex-'+'a'.repeat(24)+'  # zweite Übung'),{ids:['sc27-001','sc27-002',OWN_ID],invalid:[]});
 const bad=parseIdText('sc27-001 Große Übung sc27/004');
 assert.deepEqual(bad.ids,['sc27-001']);
 assert.deepEqual(bad.invalid,['Große','Übung','sc27/004']);
});

test('arguments require reviewer and valid date for marking',()=>{
 const options=parseReviewArgs(['--ids','sc27-001,sc27-002','--by',' Trainerteam ','--at','2026-12-18','--apply']);
 assert.deepEqual(options,{ids:['sc27-001','sc27-002'],file:'',by:'Trainerteam',at:'2026-12-18',undo:false,apply:true,list:false});
 assert.throws(()=>parseReviewArgs(['--ids','sc27-001']),/--by/);
 assert.throws(()=>parseReviewArgs(['--ids','sc27-001','--by','   ']),/--by/);
 assert.throws(()=>parseReviewArgs(['--ids','sc27-001','--by','Team','--at','2026-02-30']),/--at/);
 assert.throws(()=>parseReviewArgs(['--ids','sc27-001','--undo','--by','Team']),/--undo/);
 assert.throws(()=>parseReviewArgs(['--ids','sc27-001','--list']),/--list/);
 assert.throws(()=>parseReviewArgs(['--ids','sc27-001','--unknown']),/Unbekannte Angabe/);
 assert.throws(()=>parseReviewArgs(['--by','Team']),/Mindestens eine/);
 assert.throws(()=>parseReviewArgs(['--ids','Große Übung','--by','Team']),/Ungültige Übungs-IDs/);
 assert.deepEqual(parseReviewArgs(['--ids=sc27-001','--by=Team']).ids,['sc27-001']);
 assert.equal(parseReviewArgs(['--ids','sc27-001','--undo']).undo,true);
});

test('review date is the Berlin calendar day',()=>{
 assert.equal(reviewDay(new Date('2026-12-18T10:00:00Z')),'2026-12-18');
 // 23:30 UTC ist in Berlin bereits der Folgetag.
 assert.equal(reviewDay(new Date('2026-12-18T23:30:00Z')),'2026-12-19');
 assert.equal(isCalendarDay('2024-02-29'),true);
 assert.equal(isCalendarDay('2026-02-29'),false);
 assert.equal(isCalendarDay('18.12.2026'),false);
});

test('patch and change detection cover marking, repeating and removing',()=>{
 const patch=reviewPatch({undo:false,by:'Trainerteam',at:'2026-12-18'});
 assert.deepEqual(patch,{reviewed:true,reviewed_at:'2026-12-18',reviewed_by:'Trainerteam'});
 assert.equal(needsChange(baseRows()[0],patch),true);
 assert.equal(needsChange({...baseRows()[0],...patch},patch),false);
 assert.equal(needsChange(baseRows()[2],patch),true);
 const undo=reviewPatch({undo:true});
 assert.deepEqual(undo,{reviewed:false,reviewed_at:null,reviewed_by:null});
 assert.equal(needsChange(baseRows()[2],undo),true);
 assert.equal(needsChange(baseRows()[0],undo),false);
});

test('a run without --apply only reports and writes nothing',async()=>{
 const {rest,calls,state}=fakeRest(baseRows());
 const lines=[];
 const result=await runReview(['--ids','sc27-001,sc27-003,'+OWN_ID,'--by','Redaktion','--at','2026-12-01'],{rest,log:line=>lines.push(line)});
 assert.deepEqual(result,{changed:0,pending:2});
 assert.equal(calls.some(call=>call.method==='PATCH'),false);
 assert.equal(state[0].reviewed,false);
 assert.match(lines.join('\n'),/Probelauf/);
 assert.match(lines.join('\n'),/sc27-003 · Grundstock · bereits so markiert/);
 assert.match(lines.join('\n'),/Vereinsübung/);
});

test('--apply marks shared and own exercises and stores date and reviewer',async()=>{
 const {rest,calls,state}=fakeRest(baseRows());
 const result=await runReview(['--ids','sc27-001,'+OWN_ID,'--by','Trainerteam','--apply'],{rest,now:new Date('2026-12-18T10:00:00Z'),log:()=>{}});
 assert.deepEqual(result,{changed:2});
 const patch=calls.find(call=>call.method==='PATCH');
 assert.deepEqual(patch.body,{reviewed:true,reviewed_at:'2026-12-18',reviewed_by:'Trainerteam'});
 assert.match(patch.path,/id=in\.\(sc27-001,ex-aaaaaaaaaaaaaaaaaaaaaaaa\)/);
 assert.deepEqual({reviewed:state[0].reviewed,reviewed_at:state[0].reviewed_at,reviewed_by:state[0].reviewed_by},{reviewed:true,reviewed_at:'2026-12-18',reviewed_by:'Trainerteam'});
 assert.equal(state[3].reviewed,true);
});

test('repeating the same mark is a no-op; undo removes the mark',async()=>{
 const {rest,calls,state}=fakeRest(baseRows());
 await runReview(['--ids','sc27-003','--by','Redaktion','--at','2026-12-01','--apply'],{rest,log:()=>{}});
 assert.equal(calls.filter(call=>call.method==='PATCH').length,0);
 await runReview(['--ids','sc27-003','--undo','--apply'],{rest,log:()=>{}});
 const patch=calls.find(call=>call.method==='PATCH');
 assert.deepEqual(patch.body,{reviewed:false,reviewed_at:null,reviewed_by:null});
 assert.deepEqual({reviewed:state[2].reviewed,reviewed_at:state[2].reviewed_at,reviewed_by:state[2].reviewed_by},{reviewed:false,reviewed_at:null,reviewed_by:null});
});

test('unknown ids stop the run before anything is written',async()=>{
 const {rest,calls,state}=fakeRest(baseRows());
 await assert.rejects(()=>runReview(['--ids','sc27-001,sc27-999','--by','Trainerteam','--apply'],{rest,log:()=>{}}),/Unbekannte Übungs-IDs: sc27-999/);
 assert.equal(calls.some(call=>call.method==='PATCH'),false);
 assert.equal(state[0].reviewed,false);
});

test('an id file marks several exercises in one batch',async()=>{
 const {rest,calls,state}=fakeRest(baseRows());
 let requestedFile='';
 const readText=async(path)=>{requestedFile=path;return '# Stichprobe\nsc27-001\nsc27-002, '+OWN_ID+' # zweite Übung\n'};
 await runReview(['--file','pruef-ids.txt','--by','Trainerteam','--at','2026-12-18','--apply'],{rest,readText,log:()=>{}});
 assert.equal(requestedFile,'pruef-ids.txt');
 const patch=calls.find(call=>call.method==='PATCH');
 assert.equal(patch.path.split('id=in.(')[1].split(')')[0].split(',').length,3);
 assert.deepEqual(state.filter(row=>row.reviewed).map(row=>row.id).sort(),['sc27-001','sc27-002','sc27-003'].concat(OWN_ID).sort());
});

test('--list names every marked exercise',async()=>{
 const {rest}=fakeRest(baseRows());
 const lines=[];
 const result=await runReview(['--list'],{rest,log:line=>lines.push(line)});
 assert.deepEqual(result,{reviewed:1});
 assert.match(lines.join('\n'),/sc27-003 · Grundstock · 2026-12-01 · Redaktion/);
});

test('catalog read exposes review state instead of the stale payload status',async()=>{
 const original=globalThis.fetch;
 const requests=[];
 const rows=[
  {id:'sc27-001',workspace_id:null,created_by:null,reviewed:true,reviewed_at:'2026-12-18',reviewed_by:'Trainerteam',payload:{status:'unreviewed',title:'Geprüft',steps:['a'],coaching:['b']}},
  {id:'sc27-002',workspace_id:null,created_by:null,reviewed:false,reviewed_at:null,reviewed_by:null,payload:{status:'unreviewed',title:'Offen',steps:['a'],coaching:['b']}},
  {id:OWN_ID,workspace_id:'11111111-1111-4111-8111-111111111111',created_by:'user-a',reviewed:false,reviewed_at:null,reviewed_by:null,payload:{status:'unreviewed',title:'Eigene',steps:['a'],coaching:['b']}},
 ];
 try{
  globalThis.fetch=async(url,options={})=>{
   requests.push({url,method:options.method||'GET'});
   if(url.includes('/auth/v1/user'))return Response.json({id:'user-a',email_confirmed_at:'2026-01-01'});
   if(url.includes('/rest/v1/memberships'))return Response.json([{role:'trainer'}]);
   if(url.includes('/rest/v1/exercises'))return Response.json(rows);
   throw Error(url);
  };
  const headers=new Headers();
  headers.set(['cook','ie'].join(''),'__Host-trainer-access=token');
  headers.set('x-workspace-id','11111111-1111-4111-8111-111111111111');
  const request=new Request('https://example.com/api/exercises',{headers});
  const catalog=await cloudCatalog(request);
  const select=requests.find(entry=>entry.url.includes('/rest/v1/exercises')).url;
  assert.match(select,/select=id,payload,workspace_id,created_by,reviewed,reviewed_at,reviewed_by/);
  assert.deepEqual(catalog.map(e=>({id:e.id,reviewed:e.reviewed,reviewedAt:e.reviewedAt,reviewedBy:e.reviewedBy,status:e.status})),[
   {id:'sc27-001',reviewed:true,reviewedAt:'2026-12-18',reviewedBy:'Trainerteam',status:'reviewed'},
   {id:'sc27-002',reviewed:false,reviewedAt:null,reviewedBy:null,status:'unreviewed'},
   {id:OWN_ID,reviewed:false,reviewedAt:null,reviewedBy:null,status:'unreviewed'},
  ]);
  assert.deepEqual(catalog.map(e=>[e.scope,e.mine]),[['global',false],['global',false],['workspace',true]]);
 }finally{globalThis.fetch=original}
});
