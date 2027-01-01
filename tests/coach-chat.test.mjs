import test from 'node:test';
import assert from 'node:assert/strict';
import {coachApi} from '../worker/coach.mjs';
import {requestFingerprint,LIMIT_MESSAGES} from '../worker/limits.mjs';
import {isCoachUuid,coachConversationTitle} from '../shared/coach.mjs';

const ws='11111111-1111-4111-8111-111111111111';
const otherWs='44444444-4444-4444-8444-444444444444';
const teamA='22222222-2222-4222-8222-222222222222';
const teamForeign='33333333-3333-4333-8333-333333333333';
const requestId='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const convId='99999999-9999-4999-8999-999999999991';
const convOther='99999999-9999-4999-8999-999999999992';
const convForeignUser='99999999-9999-4999-8999-999999999993';
const convForeignWs='99999999-9999-4999-8999-999999999994';
const teamB='55555555-5555-4555-8555-555555555551';
const eventTuesday='66666666-6666-4666-8666-666666666661';
const planId='77777777-7777-4777-8777-777777777771';
// Dienstag, 6. Januar, 17:30 Berliner Zeit; weit genug in der Zukunft, damit der
// Terminfilter der Route unabhängig vom Testtag greift.
const tuesdayEvening='2099-01-06T16:30:00Z';
const env={OPENAI_API_KEY:'key',AI_MODEL:'gpt-6-luna',AI_LIMIT_SECRET:'secret'};

const rosterRows=[
 {team_id:teamA,user_id:'p1',name:'Mia Spieler',team_role:'player',email:'mia@example.com',deleted:false},
 {team_id:teamA,user_id:'p2',name:'Ben Spieler',team_role:'player',email:null,deleted:false},
 {team_id:teamA,user_id:'u2',name:'Tom Gelöscht',team_role:'player',email:null,deleted:true},
 {team_id:teamA,user_id:'c1',name:'Kim Coach',team_role:'coach',email:null,deleted:false},
];

// PostgREST-Filter der Form key=eq.wert, key=gte.wert und key=is.null nachbilden.
function queryFilters(params,keys){
 return row=>keys.every(key=>{
  const raw=params.get(key);
  if(raw===null)return true;
  if(raw.startsWith('eq.'))return String(row[key]??'')===raw.slice(3);
  if(raw.startsWith('gte.'))return String(row[key]??'')>=raw.slice(4);
  if(raw==='is.null')return row[key]===null||row[key]===undefined;
  return true;
 });
}
function pickFields(row,select){
 if(!select||select==='*')return {...row};
 const out={};
 for(const key of select.split(',')){
  const name=key.trim();
  if(Object.hasOwn(row,name))out[name]=row[name];
 }
 return out;
}

// Zustands-Backend: Auth, Mitgliedschaft, Rechteprofil, Verein/Mannschaften,
// ai_gate, Chat-Tabellen und OpenAI. Eingefügte oder geänderte Chat-Zeilen
// landen im Zustand, damit Verlauf und Listen wie gegen die Datenbank geprüft
// werden können.
function backend({
 role='trainer',
 reserve='reserved',
 replayResult=null,
 modelReplies=[],
 conversations=[],
 messages=[],
 clubName='SC Muster',
 teams=[{id:teamA,name:'C-Jugend',workspace_id:ws}],
 coachingTeams=[teamA],
 events=[],
 plans=[],
 exercises=[],
}={}){
 let openaiIndex=0;
 let clock=0;
 const stamp=()=>new Date(Date.UTC(2027,0,1,10,0,clock++)).toISOString();
 const state={conversations:conversations.map(row=>({...row})),messages:messages.map(row=>({...row}))};
 const teamRows=teams.map(row=>({...row}));
 const teamMemberRows=[
  ...coachingTeams.map(team=>({team_id:team,user_id:'user-a',role:'coach'})),
  {id:'tm-1',team_id:teamA,user_id:'p1',role:'player'},
  {id:'tm-2',team_id:teamA,user_id:'p2',role:'player'},
 ];
 const eventRows=events.map(row=>({...row}));
 const planRows=plans.map(row=>({...row}));
 const exerciseRows=exercises.map(row=>({...row}));
 const calls=[];
 const original=globalThis.fetch;
 globalThis.fetch=async(input,options={})=>{
  const target=String(input);
  const method=(options.method||'GET').toUpperCase();
  let body=null;
  try{body=options.body?JSON.parse(options.body):null}catch{}
  const path=target.includes('/rest/v1/')?target.slice(target.indexOf('/rest/v1/')+'/rest/v1/'.length):target;
  calls.push({url:target,path,method,body,prefer:options.headers?.Prefer||null});
  if(target.includes('/auth/v1/user'))return Response.json({id:'user-a',email_confirmed_at:'2026-01-01'});
  if(target.startsWith('https://api.openai.com/')){
   const spec=modelReplies[openaiIndex++];
   if(!spec)throw Error('Unerwarteter Modellaufruf');
   if(spec.status)return Response.json({error:'kaputt'},{status:spec.status});
   if(spec.timeout){const error=Error('aborted');error.name='TimeoutError';throw error}
   if(spec.incomplete)return Response.json({status:'incomplete',model:'gpt-6-luna',usage:{input_tokens:100,output_tokens:50},output:[]});
   if(spec.calls)return Response.json({
    status:'completed',model:'gpt-6-luna',usage:{input_tokens:100,output_tokens:50},
    output:spec.calls.map(call=>({type:'function_call',call_id:call.call_id,name:call.name,arguments:call.arguments??'{}'})),
   });
   return Response.json({status:'completed',model:'gpt-6-luna',usage:{input_tokens:100,output_tokens:50},output:[{type:'message',content:[{type:'output_text',text:spec.text}]}]});
  }
  if(!target.includes('/rest/v1/'))throw Error('Unerwartete Abfrage: '+target);
  if(path.startsWith('rpc/ai_gate')){
   if(body?.action==='reserve')return Response.json(reserve==='replay'?{code:'replay',result:replayResult}:{code:reserve});
   return Response.json({code:'settled'});
  }
  if(path.startsWith('rpc/workspace_roster'))return Response.json(rosterRows);
  const [table,query='']=path.split('?');
  const params=new URLSearchParams(query);
  if(table==='memberships')return Response.json([{role}]);
  if(table==='workspaces')return Response.json([{name:clubName}]);
  if(table==='team_permissions')return Response.json([]);
  if(table==='teams'){
   const match=queryFilters(params,['id','workspace_id']);
   return Response.json(teamRows.filter(match).map(row=>pickFields(row,params.get('select'))));
  }
  if(table==='team_members'){
   const match=queryFilters(params,['team_id','user_id','role']);
   return Response.json(teamMemberRows.filter(match).map(row=>pickFields(row,params.get('select'))));
  }
  if(table==='exercises'){
   const match=queryFilters(params,['id']);
   let rows=exerciseRows.filter(match);
   if(params.get('order')==='id')rows=[...rows].sort((a,b)=>String(a.id).localeCompare(String(b.id)));
   const limit=Number(params.get('limit'));
   if(limit)rows=rows.slice(0,limit);
   return Response.json(rows.map(row=>pickFields(row,params.get('select'))));
  }
  if(table==='events'){
   const match=queryFilters(params,['id','workspace_id','team_id','cancelled_at','starts_at']);
   let rows=eventRows.filter(match);
   if(params.get('order')==='starts_at.asc')rows=[...rows].sort((a,b)=>String(a.starts_at).localeCompare(String(b.starts_at)));
   const limit=Number(params.get('limit'));
   if(limit)rows=rows.slice(0,limit);
   return Response.json(rows.map(row=>pickFields(row,params.get('select'))));
  }
  if(table==='training_plans'){
   const match=queryFilters(params,['id','workspace_id','team_id']);
   let rows=planRows.filter(match);
   if(params.get('order')==='updated_at.desc')rows=[...rows].sort((a,b)=>String(b.updated_at).localeCompare(String(a.updated_at)));
   const limit=Number(params.get('limit'));
   if(limit)rows=rows.slice(0,limit);
   return Response.json(rows.map(row=>pickFields(row,params.get('select'))));
  }
  if(table==='coach_conversations'){
   const match=queryFilters(params,['id','workspace_id','user_id','team_id']);
   if(method==='GET'){
    let rows=state.conversations.filter(match);
    if(params.get('order')==='updated_at.desc')rows=[...rows].sort((a,b)=>String(b.updated_at).localeCompare(String(a.updated_at)));
    const limit=Number(params.get('limit'));
    if(limit)rows=rows.slice(0,limit);
    return Response.json(rows.map(row=>pickFields(row,params.get('select'))));
   }
   if(method==='POST'){
    const now=stamp();
    const row={id:crypto.randomUUID(),created_at:now,updated_at:now,team_id:null,...body};
    state.conversations.push(row);
    return Response.json([row]);
   }
   if(method==='PATCH'){
    const rows=state.conversations.filter(match);
    for(const row of rows)Object.assign(row,body);
    return Response.json(rows.map(row=>pickFields(row,params.get('select'))));
   }
   if(method==='DELETE'){
    const removed=state.conversations.filter(match).map(row=>row.id);
    const gone=new Set(removed);
    state.conversations=state.conversations.filter(row=>!gone.has(row.id));
    state.messages=state.messages.filter(row=>!gone.has(row.conversation_id));
    return new Response(null,{status:204});
   }
  }
  if(table==='coach_messages'){
   const match=queryFilters(params,['id','conversation_id']);
   if(method==='POST'){
    const row={id:crypto.randomUUID(),created_at:stamp(),proposal:null,proposal_status:'open',input_tokens:null,output_tokens:null,cost_microusd:null,...body};
    state.messages.push(row);
    return Response.json([row]);
   }
   if(method==='GET'){
    let rows=state.messages.filter(match);
    const order=params.get('order');
    if(order==='created_at.desc')rows=[...rows].sort((a,b)=>String(b.created_at).localeCompare(String(a.created_at)));
    else if(order==='created_at.asc')rows=[...rows].sort((a,b)=>String(a.created_at).localeCompare(String(b.created_at)));
    const limit=Number(params.get('limit'));
    if(limit)rows=rows.slice(0,limit);
    return Response.json(rows.map(row=>pickFields(row,params.get('select'))));
   }
   if(method==='PATCH'){
    const rows=state.messages.filter(match);
    for(const row of rows)Object.assign(row,body);
    return Response.json(rows.map(row=>pickFields(row,params.get('select'))));
   }
  }
  throw Error('Unerwartete Abfrage: '+path);
 };
 return {calls,state,restore:()=>{globalThis.fetch=original}};
}

// Anfrage an /api/coach mit Sitzungscookie und Verein; Nicht-GET trägt standardmäßig
// den passenden Origin.
function coachRequest(body,{method='POST',path='/api/coach/chat',origin='https://example.com',cookie='__Host-trainer-access=token'}={}){
 const headers={'x-workspace-id':ws};
 if(cookie)headers.cookie=cookie;
 if(method!=='GET'&&origin!==null)headers.origin=origin;
 const payload=body===undefined||body===null?undefined:(typeof body==='string'?body:JSON.stringify(body));
 if(payload!==undefined)headers['content-type']='application/json';
 return new Request('https://example.com'+path,{method,headers,body:payload});
}

test('Chat ohne Werkzeug speichert den Verlauf und verbucht die Anfrage',async()=>{
 const message='Wie viele Spieler sind aktuell im Kader der C-Jugend und wer fehlt beim nächsten Training?';
 const b=backend({modelReplies:[{text:JSON.stringify({reply:'Hallo zurück.',proposal:null})}]});
 try{
  const response=await coachApi(coachRequest({requestId,message}),env);
  assert.equal(response.status,200);
  const data=await response.json();
  assert.equal(data.reply,'Hallo zurück.');
  assert.equal(data.proposal,null);
  assert.ok(isCoachUuid(data.conversationId));
  assert.ok(isCoachUuid(data.messageId));
  const reserves=b.calls.filter(call=>call.path==='rpc/ai_gate'&&call.body.action==='reserve');
  assert.equal(reserves.length,1);
  assert.equal(reserves[0].body.rid,requestId);
  assert.equal(reserves[0].body.fingerprint,await requestFingerprint({conversationId:null,message,teamId:null}));
  const finishes=b.calls.filter(call=>call.path==='rpc/ai_gate'&&call.body.action==='finish');
  assert.equal(finishes.length,1);
  assert.equal(finishes[0].body.details.outcome,'succeeded');
  assert.equal(finishes[0].body.details.result.reply,'Hallo zurück.');
  assert.equal(finishes[0].body.details.result.conversationId,data.conversationId);
  assert.equal(finishes[0].body.details.result.messageId,data.messageId);
  assert.equal(b.state.conversations.length,1);
  const conversation=b.state.conversations[0];
  assert.equal(conversation.title,coachConversationTitle(message));
  assert.ok(conversation.title.length<=60);
  assert.equal(conversation.workspace_id,ws);
  assert.equal(conversation.user_id,'user-a');
  assert.equal(conversation.team_id,null);
  assert.equal(b.state.messages.length,2);
  const [userRow,assistantRow]=b.state.messages;
  assert.equal(userRow.role,'user');
  assert.equal(userRow.content,message);
  assert.equal(userRow.conversation_id,data.conversationId);
  assert.equal(assistantRow.id,data.messageId);
  assert.equal(assistantRow.role,'assistant');
  assert.equal(assistantRow.content,'Hallo zurück.');
  assert.equal(assistantRow.proposal,null);
  assert.equal(assistantRow.proposal_status,'open');
  assert.equal(assistantRow.input_tokens,100);
  assert.equal(assistantRow.output_tokens,50);
  assert.equal(assistantRow.cost_microusd,35);
  const patch=b.calls.find(call=>call.method==='PATCH'&&call.path.startsWith('coach_conversations?id=eq.'+data.conversationId));
  assert.ok(patch,'Unterhaltung wurde nicht aktualisiert');
  assert.equal(typeof patch.body.updated_at,'string');
 }finally{b.restore()}
});

test('eine Werkzeugrunde reicht die Kaderdaten an das Modell weiter',async()=>{
 const b=backend({modelReplies:[
  {calls:[{call_id:'c1',name:'get_roster',arguments:JSON.stringify({teamId:teamA})}]},
  {text:JSON.stringify({reply:'Zwei Spieler im Kader.',proposal:null})},
 ]});
 try{
  const response=await coachApi(coachRequest({requestId,message:'Wer ist im Kader?',teamId:teamA}),env);
  assert.equal(response.status,200);
  assert.equal((await response.json()).reply,'Zwei Spieler im Kader.');
  const rosterCall=b.calls.find(call=>call.path==='rpc/workspace_roster');
  assert.ok(rosterCall,'Kaderabfrage fehlt');
  assert.deepEqual(rosterCall.body,{wid:ws});
  const models=b.calls.filter(call=>call.url.startsWith('https://api.openai.com/'));
  assert.equal(models.length,2);
  assert.equal(models[0].body.model,'gpt-6-luna');
  assert.equal(models[0].body.max_output_tokens,2500);
  assert.ok(models[0].body.tools.some(tool=>tool.name==='get_roster'));
  assert.match(models[0].body.instructions,/Kadergröße: 2/);
  assert.match(models[0].body.instructions,/Telefon, E-Mail und Social Media aus dem Scouting/);
  assert.match(models[0].body.instructions,/ausdrücklich danach fragt/);
  assert.equal(b.calls.some(call=>call.path.startsWith('team_members?')&&/role=eq\.player/.test(call.path)&&/select=id$/.test(call.path)),false);
  assert.ok(b.calls.some(call=>call.path==='rpc/workspace_roster'));
  const output=models[1].body.input.find(item=>item.type==='function_call_output');
  assert.ok(output,'Werkzeugausgabe fehlt im zweiten Aufruf');
  assert.equal(output.call_id,'c1');
  assert.match(output.output,/Mia Spieler/);
  assert.equal(b.state.conversations[0].team_id,teamA);
 }finally{b.restore()}
});

test('Spieler erhalten 403 ohne Reservierung und ohne Modellaufruf',async()=>{
 const b=backend({role:'player',modelReplies:[{text:'nie'}]});
 try{
  const response=await coachApi(coachRequest({requestId,message:'Hallo'}),env);
  assert.equal(response.status,403);
  assert.equal((await response.json()).error,'Dieser Bereich ist Trainern vorbehalten.');
  assert.equal(b.calls.some(call=>call.path==='rpc/ai_gate'),false);
  assert.equal(b.calls.some(call=>call.url.includes('api.openai.com')),false);
  const list=await coachApi(coachRequest(null,{method:'GET',path:'/api/coach/conversations'}),env);
  assert.equal(list.status,403);
 }finally{b.restore()}
});

test('ungültige Anfragen werden mit den festen Meldungen abgewiesen',async()=>{
 const b=backend();
 try{
  let response=await coachApi(coachRequest({requestId:'keine-uuid',message:'Hallo'}),env);
  assert.equal(response.status,400);
  assert.equal((await response.json()).error,'Gültige Anfragekennung erforderlich.');
  response=await coachApi(coachRequest({requestId,message:'   '}),env);
  assert.equal(response.status,400);
  assert.equal((await response.json()).error,'Bitte eine Nachricht eingeben.');
  response=await coachApi(coachRequest({requestId,message:'x'.repeat(20001)}),env);
  assert.equal(response.status,413);
  assert.equal((await response.json()).error,'Anfrage zu groß.');
  response=await coachApi(coachRequest('kein json'),env);
  assert.equal(response.status,400);
  assert.equal((await response.json()).error,'Ungültige Anfrage.');
  response=await coachApi(coachRequest({requestId,message:'Hallo',teamId:'keine-uuid'}),env);
  assert.equal(response.status,400);
  assert.equal((await response.json()).error,'Ungültige Anfrage.');
  response=await coachApi(coachRequest({requestId,message:'Hallo',teamId:teamForeign}),env);
  assert.equal(response.status,400);
  assert.equal((await response.json()).error,'Ungültige Anfrage.');
  response=await coachApi(coachRequest({requestId,message:'Hallo',conversationId:'keine-uuid'}),env);
  assert.equal(response.status,400);
  assert.equal((await response.json()).error,'Ungültige Anfrage.');
  assert.equal(b.calls.some(call=>call.path==='rpc/ai_gate'||call.url.includes('api.openai.com')),false);
 }finally{b.restore()}
});

test('ohne Modellzugang antwortet die Route 503 ohne Reservierung',async()=>{
 const b=backend();
 try{
  let response=await coachApi(coachRequest({requestId,message:'Hallo'}),{OPENAI_API_KEY:'key',AI_LIMIT_SECRET:'secret'});
  assert.equal(response.status,503);
  assert.equal((await response.json()).error,'Der Modellzugang ist noch nicht eingerichtet. Es wurde keine KI-Anfrage ausgeführt.');
  response=await coachApi(coachRequest({requestId,message:'Hallo'}),{OPENAI_API_KEY:'key',AI_MODEL:'unbekannt',AI_LIMIT_SECRET:'secret'});
  assert.equal(response.status,503);
  assert.equal((await response.json()).error,'Für dieses Modell ist keine Kostenregel freigegeben.');
  assert.equal(b.calls.some(call=>call.path==='rpc/ai_gate'||call.url.includes('api.openai.com')),false);
 }finally{b.restore()}
});

test('Wiederholung kommt aus dem gespeicherten Ergebnis, aufgebrauchtes Kontingent ergibt 429',async()=>{
 const stored={conversationId:convId,messageId:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',reply:'Aus dem Zwischenspeicher.',proposal:null};
 let b=backend({reserve:'replay',replayResult:stored});
 try{
  const response=await coachApi(coachRequest({requestId,message:'Hallo'}),env);
  assert.equal(response.status,200);
  assert.deepEqual(await response.json(),stored);
  assert.equal(b.calls.some(call=>call.url.includes('api.openai.com')),false);
  assert.equal(b.state.conversations.length,0);
 }finally{b.restore()}
 b=backend({reserve:'quota'});
 try{
  const response=await coachApi(coachRequest({requestId,message:'Hallo'}),env);
  assert.equal(response.status,429);
  const data=await response.json();
  assert.equal(data.code,'quota');
  assert.equal(data.error,LIMIT_MESSAGES.quota);
  assert.equal(b.calls.some(call=>call.url.includes('api.openai.com')),false);
 }finally{b.restore()}
});

test('Upstream-Fehler ergibt 502 ohne gespeicherte Nachricht',async()=>{
 let b=backend({modelReplies:[{status:500}]});
 try{
  const response=await coachApi(coachRequest({requestId,message:'Hallo'}),env);
  assert.equal(response.status,502);
  assert.equal((await response.json()).error,'Der Co-Trainer antwortet gerade nicht. Bitte erneut versuchen.');
  const finish=b.calls.find(call=>call.path==='rpc/ai_gate'&&call.body.action==='finish');
  assert.equal(finish.body.details.outcome,'unknown');
  assert.equal(b.state.messages.length,0);
 }finally{b.restore()}
 b=backend({modelReplies:[{incomplete:true}]});
 try{
  const response=await coachApi(coachRequest({requestId,message:'Hallo'}),env);
  assert.equal(response.status,502);
  const finish=b.calls.find(call=>call.path==='rpc/ai_gate'&&call.body.action==='finish');
  assert.equal(finish.body.details.outcome,'failed');
  assert.equal(finish.body.details.input_tokens,100);
  assert.equal(finish.body.details.output_tokens,50);
  assert.equal(b.state.messages.length,0);
 }finally{b.restore()}
});

test('Zeitüberschreitung ergibt 504 ohne gespeicherte Nachricht',async()=>{
 const b=backend({modelReplies:[{timeout:true}]});
 try{
  const response=await coachApi(coachRequest({requestId,message:'Hallo'}),env);
  assert.equal(response.status,504);
  assert.equal((await response.json()).error,'Der Co-Trainer braucht gerade zu lange. Bitte erneut versuchen.');
  const finish=b.calls.find(call=>call.path==='rpc/ai_gate'&&call.body.action==='finish');
  assert.equal(finish.body.details.outcome,'unknown');
  assert.equal(b.state.messages.length,0);
 }finally{b.restore()}
});

test('fremde Unterhaltung ergibt 404 und keine Reservierung',async()=>{
 const b=backend({conversations:[
  {id:convForeignUser,workspace_id:ws,user_id:'user-b',team_id:null,title:'Fremd',created_at:'2027-01-01T08:00:00.000Z',updated_at:'2027-01-01T09:00:00.000Z'},
  {id:convForeignWs,workspace_id:otherWs,user_id:'user-a',team_id:null,title:'Anderer Verein',created_at:'2027-01-01T08:00:00.000Z',updated_at:'2027-01-01T09:00:00.000Z'},
 ]});
 try{
  for(const foreign of [convForeignUser,convForeignWs]){
   const response=await coachApi(coachRequest({requestId,message:'Hallo',conversationId:foreign}),env);
   assert.equal(response.status,404);
   assert.equal((await response.json()).error,'Unterhaltung nicht gefunden.');
   const lookup=b.calls.find(call=>call.path.startsWith('coach_conversations?id=eq.'+foreign));
   assert.ok(lookup);
   assert.match(lookup.path,new RegExp('workspace_id=eq\\.'+ws));
   assert.match(lookup.path,/user_id=eq\.user-a/);
   assert.match(lookup.path,/select=id,team_id,title$/);
  }
  assert.equal(b.calls.some(call=>call.path==='rpc/ai_gate'),false);
  assert.equal(b.calls.some(call=>call.url.includes('api.openai.com')),false);
 }finally{b.restore()}
});

test('bestehende Unterhaltung wird fortgesetzt und der Verlauf mitgegeben',async()=>{
 const b=backend({
  conversations:[{id:convId,workspace_id:ws,user_id:'user-a',team_id:null,title:'Bestehend',created_at:'2027-01-01T08:00:00.000Z',updated_at:'2027-01-01T09:00:00.000Z'}],
  messages:[
   {id:'m1',conversation_id:convId,role:'user',content:'Erste Frage',created_at:'2027-01-01T08:01:00.000Z'},
   {id:'m2',conversation_id:convId,role:'assistant',content:'Erste Antwort',created_at:'2027-01-01T08:02:00.000Z'},
  ],
  modelReplies:[{text:JSON.stringify({reply:'Zweite Antwort.',proposal:null})}],
 });
 try{
  const response=await coachApi(coachRequest({requestId,message:'Zweite Frage',conversationId:convId}),env);
  assert.equal(response.status,200);
  const data=await response.json();
  assert.equal(data.conversationId,convId);
  assert.equal(b.state.conversations.length,1);
  const model=b.calls.find(call=>call.url.includes('api.openai.com'));
  assert.deepEqual(model.body.input,[
   {role:'user',content:'Erste Frage'},
   {role:'assistant',content:'Erste Antwort'},
   {role:'user',content:'Zweite Frage'},
  ]);
  const history=b.calls.find(call=>call.path.startsWith('coach_messages?conversation_id=eq.'+convId));
  assert.ok(history);
  assert.match(history.path,/select=role,content&order=created_at\.desc&limit=20$/);
  const patch=b.calls.find(call=>call.method==='PATCH'&&call.path.startsWith('coach_conversations?id=eq.'+convId));
  assert.ok(patch);
  assert.equal(typeof patch.body.updated_at,'string');
  assert.equal(b.state.messages.length,4);
 }finally{b.restore()}
});

test('GET conversations liefert nur eigene Unterhaltungen mit den Antwortfeldern',async()=>{
 const b=backend({conversations:[
  {id:convId,workspace_id:ws,user_id:'user-a',team_id:teamA,title:'Erste',created_at:'2027-01-01T08:00:00.000Z',updated_at:'2027-01-01T09:00:00.000Z'},
  {id:convOther,workspace_id:ws,user_id:'user-a',team_id:null,title:'Zweite',created_at:'2027-01-01T09:00:00.000Z',updated_at:'2027-01-01T10:00:00.000Z'},
  {id:convForeignUser,workspace_id:ws,user_id:'user-b',team_id:teamA,title:'Fremd',created_at:'2027-01-01T07:00:00.000Z',updated_at:'2027-01-01T11:00:00.000Z'},
  {id:convForeignWs,workspace_id:otherWs,user_id:'user-a',team_id:null,title:'Anderer Verein',created_at:'2027-01-01T07:00:00.000Z',updated_at:'2027-01-01T12:00:00.000Z'},
 ]});
 try{
  let response=await coachApi(coachRequest(null,{method:'GET',path:'/api/coach/conversations'}),env);
  assert.equal(response.status,200);
  let data=await response.json();
  assert.deepEqual(data.conversations,[
   {id:convOther,title:'Zweite',teamId:null,createdAt:'2027-01-01T09:00:00.000Z',updatedAt:'2027-01-01T10:00:00.000Z'},
   {id:convId,title:'Erste',teamId:teamA,createdAt:'2027-01-01T08:00:00.000Z',updatedAt:'2027-01-01T09:00:00.000Z'},
  ]);
  const list=b.calls.find(call=>call.path.startsWith('coach_conversations?'));
  assert.match(list.path,new RegExp('^coach_conversations\\?workspace_id=eq\\.'+ws+'&user_id=eq\\.user-a&select=id,title,team_id,created_at,updated_at&order=updated_at\\.desc&limit=50$'));
  response=await coachApi(coachRequest(null,{method:'GET',path:'/api/coach/conversations?teamId='+teamA}),env);
  data=await response.json();
  assert.deepEqual(data.conversations.map(item=>item.id),[convId]);
  const filtered=b.calls.filter(call=>call.path.startsWith('coach_conversations?')).at(-1);
  assert.match(filtered.path,/team_id=eq\.22222222-2222-4222-8222-222222222222/);
  response=await coachApi(coachRequest(null,{method:'GET',path:'/api/coach/conversations?teamId=keine-uuid'}),env);
  assert.equal(response.status,400);
  assert.equal((await response.json()).error,'Ungültige Anfrage.');
 }finally{b.restore()}
});

test('GET messages liefert Verlauf mit Vorschlagsstatus und prüft die Unterhaltung',async()=>{
 const b=backend({
  conversations:[
   {id:convId,workspace_id:ws,user_id:'user-a',team_id:null,title:'Bestehend',created_at:'2027-01-01T08:00:00.000Z',updated_at:'2027-01-01T09:00:00.000Z'},
   {id:convForeignUser,workspace_id:ws,user_id:'user-b',team_id:null,title:'Fremd',created_at:'2027-01-01T08:00:00.000Z',updated_at:'2027-01-01T09:00:00.000Z'},
  ],
  messages:[
   {id:'m1',conversation_id:convId,role:'user',content:'Frage',proposal:null,proposal_status:'open',created_at:'2027-01-01T08:01:00.000Z'},
   {id:'m2',conversation_id:convId,role:'assistant',content:'Antwort',proposal:{kind:'exerciseSuggestions',exerciseIds:['tk-1'],note:''},proposal_status:'applied',created_at:'2027-01-01T08:02:00.000Z'},
   {id:'m3',conversation_id:convForeignUser,role:'user',content:'Fremd',proposal:null,proposal_status:'open',created_at:'2027-01-01T08:03:00.000Z'},
  ],
 });
 try{
  let response=await coachApi(coachRequest(null,{method:'GET',path:'/api/coach/messages?conversationId='+convId}),env);
  assert.equal(response.status,200);
  const data=await response.json();
  assert.deepEqual(data.messages,[
   {id:'m1',role:'user',content:'Frage',proposal:null,proposalStatus:'open',createdAt:'2027-01-01T08:01:00.000Z'},
   {id:'m2',role:'assistant',content:'Antwort',proposal:{kind:'exerciseSuggestions',exerciseIds:['tk-1'],note:''},proposalStatus:'applied',createdAt:'2027-01-01T08:02:00.000Z'},
  ]);
  const list=b.calls.find(call=>call.path.startsWith('coach_messages?'));
  assert.match(list.path,/select=id,role,content,proposal,proposal_status,created_at&order=created_at\.asc&limit=200$/);
  response=await coachApi(coachRequest(null,{method:'GET',path:'/api/coach/messages'}),env);
  assert.equal(response.status,400);
  assert.equal((await response.json()).error,'Ungültige Anfrage.');
  response=await coachApi(coachRequest(null,{method:'GET',path:'/api/coach/messages?conversationId=keine-uuid'}),env);
  assert.equal(response.status,400);
  response=await coachApi(coachRequest(null,{method:'GET',path:'/api/coach/messages?conversationId='+convForeignUser}),env);
  assert.equal(response.status,404);
  assert.equal((await response.json()).error,'Unterhaltung nicht gefunden.');
 }finally{b.restore()}
});

test('DELETE conversations löscht die eigene Unterhaltung samt Nachrichten',async()=>{
 const b=backend({
  conversations:[
   {id:convId,workspace_id:ws,user_id:'user-a',team_id:null,title:'Bestehend',created_at:'2027-01-01T08:00:00.000Z',updated_at:'2027-01-01T09:00:00.000Z'},
   {id:convForeignUser,workspace_id:ws,user_id:'user-b',team_id:null,title:'Fremd',created_at:'2027-01-01T08:00:00.000Z',updated_at:'2027-01-01T09:00:00.000Z'},
  ],
  messages:[{id:'m1',conversation_id:convId,role:'user',content:'Frage',created_at:'2027-01-01T08:01:00.000Z'}],
 });
 try{
  let response=await coachApi(coachRequest(null,{method:'DELETE',path:'/api/coach/conversations?id='+convId}),env);
  assert.equal(response.status,200);
  assert.deepEqual(await response.json(),{ok:true});
  assert.equal(b.state.conversations.length,1);
  assert.equal(b.state.conversations[0].id,convForeignUser);
  assert.equal(b.state.messages.length,0);
  const remover=b.calls.find(call=>call.method==='DELETE');
  assert.ok(remover);
  assert.equal(remover.prefer,'return=minimal');
  assert.match(remover.path,/user_id=eq\.user-a/);
  assert.match(remover.path,new RegExp('workspace_id=eq\\.'+ws));
  response=await coachApi(coachRequest(null,{method:'DELETE',path:'/api/coach/conversations?id='+convForeignUser}),env);
  assert.equal(response.status,404);
  assert.equal((await response.json()).error,'Unterhaltung nicht gefunden.');
  response=await coachApi(coachRequest(null,{method:'DELETE',path:'/api/coach/conversations'}),env);
  assert.equal(response.status,400);
  assert.equal((await response.json()).error,'Ungültige Anfrage.');
 }finally{b.restore()}
});

test('Methoden, unbekannte Pfade und Origin werden geprüft',async()=>{
 const b=backend();
 try{
  let response=await coachApi(coachRequest(null,{method:'GET',path:'/api/coach/chat'}),env);
  assert.equal(response.status,405);
  assert.equal((await response.json()).error,'Methode nicht erlaubt.');
  response=await coachApi(coachRequest(null,{method:'PUT',path:'/api/coach/chat'}),env);
  assert.equal(response.status,405);
  assert.equal((await response.json()).error,'Methode nicht erlaubt.');
  response=await coachApi(coachRequest(null,{method:'GET',path:'/api/coach/unbekannt'}),env);
  assert.equal(response.status,404);
  assert.equal((await response.json()).error,'Nicht gefunden.');
  response=await coachApi(coachRequest({requestId,message:'Hallo'},{origin:'https://boese.example'}),env);
  assert.equal(response.status,403);
  assert.equal((await response.json()).error,'Anfrage nicht erlaubt.');
  response=await coachApi(coachRequest({requestId,message:'Hallo'},{origin:null}),env);
  assert.equal(response.status,403);
  assert.equal((await response.json()).error,'Anfrage nicht erlaubt.');
  assert.equal(b.calls.some(call=>call.path==='rpc/ai_gate'||call.url.includes('api.openai.com')),false);
  response=await coachApi(coachRequest(null,{method:'GET',path:'/api/coach/conversations'}),env);
  assert.equal(response.status,200);
 }finally{b.restore()}
});

test('ohne Anmeldung antwortet die Route 401',async()=>{
 const b=backend();
 try{
  const response=await coachApi(coachRequest({requestId,message:'Hallo'},{cookie:null}),env);
  assert.equal(response.status,401);
  assert.equal((await response.json()).error,'Bitte anmelden.');
  assert.equal(b.calls.length,0);
 }finally{b.restore()}
});

test('Chat gibt normalisierte Folge-Chips mit und legt sie im Anfrageergebnis ab',async()=>{
 const b=backend({modelReplies:[{text:JSON.stringify({
  reply:'Am Dienstag ist Training.',proposal:null,
  followUps:[' Wer hat für Dienstag zugesagt? ','',123,'x'.repeat(81),'Wer hat für Dienstag zugesagt?'],
 })}]});
 try{
  const response=await coachApi(coachRequest({requestId,message:'Wann ist Training?'}),env);
  assert.equal(response.status,200);
  const data=await response.json();
  assert.deepEqual(data.followUps,['Wer hat für Dienstag zugesagt?']);
  const finish=b.calls.find(call=>call.path==='rpc/ai_gate'&&call.body.action==='finish');
  assert.deepEqual(finish.body.details.result.followUps,['Wer hat für Dienstag zugesagt?']);
  assert.deepEqual(finish.body.details.result,{
   conversationId:data.conversationId,messageId:data.messageId,
   reply:'Am Dienstag ist Training.',proposal:null,followUps:['Wer hat für Dienstag zugesagt?'],
  });
  const assistantRow=b.state.messages.find(row=>row.role==='assistant');
  assert.equal(Object.hasOwn(assistantRow,'followUps'),false);
 }finally{b.restore()}
});

test('fehlende Folge-Chips ergeben eine leere Liste in der Chat-Antwort',async()=>{
 const b=backend({modelReplies:[{text:JSON.stringify({reply:'Keine Chips.',proposal:null})}]});
 try{
  const response=await coachApi(coachRequest({requestId,message:'Hallo'}),env);
  assert.equal(response.status,200);
  const data=await response.json();
  assert.deepEqual(data.followUps,[]);
  const finish=b.calls.find(call=>call.path==='rpc/ai_gate'&&call.body.action==='finish');
  assert.deepEqual(finish.body.details.result.followUps,[]);
 }finally{b.restore()}
});

test('Wiederholung liefert dieselben Folge-Chips aus dem gespeicherten Ergebnis',async()=>{
 const stored={
  conversationId:convId,messageId:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  reply:'Aus dem Zwischenspeicher.',proposal:null,followUps:['Wer hat für Dienstag zugesagt?'],
 };
 const b=backend({reserve:'replay',replayResult:stored});
 try{
  const response=await coachApi(coachRequest({requestId,message:'Hallo'}),env);
  assert.equal(response.status,200);
  const data=await response.json();
  assert.deepEqual(data,stored);
  assert.deepEqual(data.followUps,['Wer hat für Dienstag zugesagt?']);
  assert.equal(b.calls.some(call=>call.url.includes('api.openai.com')),false);
 }finally{b.restore()}
});

test('GET suggestions liefert Vorschläge aus nächstem Termin und letztem Plan',async()=>{
 const b=backend({
  events:[{
   id:eventTuesday,workspace_id:ws,team_id:teamA,title:'Training U13',
   starts_at:tuesdayEvening,training_plan_id:null,cancelled_at:null,
  }],
  plans:[{
   id:planId,workspace_id:ws,team_id:teamA,created_by:'user-a',
   payload:{criteria:{goal:'Passspiel unter Druck'}},
   created_at:'2027-01-01T08:00:00.000Z',updated_at:'2027-01-01T10:00:00.000Z',
  }],
 });
 try{
  const response=await coachApi(coachRequest(null,{method:'GET',path:'/api/coach/suggestions'}),env);
  assert.equal(response.status,200);
  const data=await response.json();
  assert.deepEqual(data.starters.map(entry=>entry.id),['next-plan','attendance','ideas','lighter']);
  assert.equal(data.starters[0].label,'Plan für Training U13 am Dienstag');
  assert.equal(data.starters[0].detail,'Dienstag, 6. Januar · 17:30 · C-Jugend');
  assert.equal(data.starters[0].prompt,'Plan für Training U13 am Dienstag, 6. Januar, 17:30 (C-Jugend).');
  assert.equal(data.starters[1].label,'Wer hat für Dienstag zugesagt?');
  assert.equal(data.starters[2].label,'Übungsideen für Passspiel unter Druck');
  assert.equal(data.starters[3].detail,'Passspiel unter Druck anpassen');
  assert.deepEqual(data.hints.map(hint=>hint.id),['event','ideas']);
  assert.equal(data.hints[0].eventId,eventTuesday);
  assert.equal(b.calls.some(call=>call.url.includes('api.openai.com')||call.path==='rpc/ai_gate'),false);
 }finally{b.restore()}
});

test('GET suggestions filtert die Vorschläge mit teamId auf die gewählte Mannschaft',async()=>{
 const b=backend({
  events:[{
   id:eventTuesday,workspace_id:ws,team_id:teamA,title:'Training U13',
   starts_at:tuesdayEvening,training_plan_id:null,cancelled_at:null,
  }],
  plans:[{
   id:planId,workspace_id:ws,team_id:teamA,created_by:'user-a',
   payload:{criteria:{goal:'Passspiel unter Druck'}},
   created_at:'2027-01-01T08:00:00.000Z',updated_at:'2027-01-01T10:00:00.000Z',
  }],
  teams:[{id:teamA,name:'C-Jugend',workspace_id:ws},{id:teamB,name:'D-Jugend',workspace_id:ws}],
  coachingTeams:[teamA,teamB],
 });
 try{
  let response=await coachApi(coachRequest(null,{method:'GET',path:'/api/coach/suggestions?teamId='+teamB}),env);
  assert.equal(response.status,200);
  let data=await response.json();
  assert.deepEqual(data.starters.map(entry=>entry.id),['overview']);
  assert.equal(JSON.stringify(data.starters).includes('Dienstag'),false);
  assert.deepEqual(data.hints,[]);
  response=await coachApi(coachRequest(null,{method:'GET',path:'/api/coach/suggestions?teamId='+teamA}),env);
  assert.equal(response.status,200);
  data=await response.json();
  assert.deepEqual(data.starters.map(entry=>entry.id),['next-plan','attendance','ideas','lighter']);
  const eventCall=b.calls.filter(call=>call.path.startsWith('events?')).at(-1);
  assert.match(eventCall.path,/team_id=eq\.22222222-2222-4222-8222-222222222222/);
 }finally{b.restore()}
});

test('GET suggestions ohne Termine und Pläne liefert nur den Überblick',async()=>{
 const b=backend();
 try{
  const response=await coachApi(coachRequest(null,{method:'GET',path:'/api/coach/suggestions'}),env);
  assert.equal(response.status,200);
  const data=await response.json();
  assert.deepEqual(data.hints,[]);
  assert.deepEqual(data.starters,[{
   id:'overview',label:'Was steht als Nächstes an?',
   detail:'Termine, offene Planungen und letzte Einheit',
   prompt:'Was steht als Nächstes an: nächste Termine, offene Planungen und die letzte Einheit?',
  }]);
 }finally{b.restore()}
});
