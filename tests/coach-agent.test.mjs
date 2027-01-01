import test from 'node:test';
import assert from 'node:assert/strict';
import {
 runCoachAgent,
 COACH_DEADLINE_MS,
 COACH_MAX_OUTPUT_TOKENS,
 COACH_MAX_TOOL_ROUNDS,
 COACH_RESERVE_MICROUSD,
} from '../worker/coach-agent.mjs';
import {aiModelRule} from '../worker/limits.mjs';

const env={OPENAI_API_KEY:'test-key',AI_MODEL:'gpt-6-luna'};
const modelRule=aiModelRule('gpt-6-luna');
const instructions='Du bist der Co-Trainer eines Fußballvereins.';
const messages=[{role:'user',content:'Wie viele Spieler hat die Mannschaft?'}];
const teamId='11111111-1111-4111-8111-111111111111';
const tools=[{type:'function',name:'get_roster',description:'Kader einer Mannschaft.',parameters:{type:'object',properties:{teamId:{type:'string'}},required:['teamId']}}];

const USAGE_LOW={input_tokens:10,output_tokens:5};

// Antworten der Responses-API: completed mit Nutzung und output.
function textResponse(text,usage=USAGE_LOW,status='completed'){
 return Response.json({status,model:'gpt-6-luna',usage,output:[{type:'message',content:[{type:'output_text',text}]}]});
}

function callResponse(calls,usage=USAGE_LOW){
 return Response.json({
  status:'completed',model:'gpt-6-luna',usage,
  output:calls.map(call=>({type:'function_call',call_id:call.call_id,name:call.name||'get_roster',arguments:call.arguments??'{}'})),
 });
}

// Stubt fetch mit einer Antwortfolge; jeder Eintrag ist eine Funktion, die eine
// Response liefert oder wirft. Die Aufrufe werden mit geparstem Rumpf geloggt.
function stubFetch(responses){
 const requests=[];
 const original=globalThis.fetch;
 globalThis.fetch=async(url,options={})=>{
  const index=requests.length;
  let body=null;
  try{body=options.body?JSON.parse(options.body):null}catch{}
  requests.push({url:String(url),method:options.method||'GET',headers:options.headers,payload:body,signal:options.signal});
  const entry=responses[index];
  if(!entry)throw Error('Unerwarteter Modellaufruf Nummer '+(index+1));
  return entry();
 };
 return {requests,restore:()=>{globalThis.fetch=original}};
}

const agentOptions=overrides=>({
 env,modelRule,instructions,messages,tools,
 runTool:async()=>({ok:true}),
 now:()=>0,
 ...overrides,
});

test('ein Werkzeugaufruf wird ausgeführt und die Textantwort übernommen',async()=>{
 const stub=stubFetch([
  ()=>callResponse([{call_id:'c1',name:'get_roster',arguments:JSON.stringify({teamId})}],{input_tokens:100,output_tokens:20}),
  ()=>textResponse('{"reply":"12 Spieler.","proposal":null}',{input_tokens:200,output_tokens:30}),
 ]);
 const toolCalls=[];
 try{
  const result=await runCoachAgent(agentOptions({
   runTool:async(name,args)=>{toolCalls.push({name,args});return {teamId,members:[{name:'Ada'},{name:'Bo'}]};},
  }));
  assert.equal(result.ok,true);
  assert.equal(result.reply,'12 Spieler.');
  assert.equal(result.proposal,null);
  assert.deepEqual(result.usage,{cost_microusd:55,input_tokens:300,output_tokens:50});
  assert.deepEqual(toolCalls,[{name:'get_roster',args:{teamId}}]);
  assert.equal(stub.requests.length,2);
  assert.equal(stub.requests[0].url,'https://api.openai.com/v1/responses');
  assert.equal(stub.requests[0].method,'POST');
  assert.deepEqual(stub.requests[0].payload.input,messages);
  const second=stub.requests[1].payload;
  assert.deepEqual(second.input[0],messages[0]);
  assert.equal(second.input.length,3);
  assert.equal(second.input[1].type,'function_call');
  assert.equal(second.input[1].call_id,'c1');
  assert.equal(second.input[1].name,'get_roster');
  assert.deepEqual(second.input[2],{
   type:'function_call_output',
   call_id:'c1',
   output:JSON.stringify({teamId,members:[{name:'Ada'},{name:'Bo'}]}),
  });
 }finally{stub.restore()}
});

test('der Modellaufruf nutzt Modellregel, Werkzeuge und feste Obergrenzen',async()=>{
 assert.equal(COACH_MAX_TOOL_ROUNDS,3);
 assert.equal(COACH_DEADLINE_MS,60000);
 assert.equal(COACH_MAX_OUTPUT_TOKENS,8000);
 assert.equal(COACH_RESERVE_MICROUSD,100000);
 const stub=stubFetch([()=>textResponse('12 Spieler sind im Kader.')]);
 try{
  const result=await runCoachAgent(agentOptions());
  assert.equal(result.ok,true);
  assert.equal(result.reply,'12 Spieler sind im Kader.');
  assert.equal(result.proposal,null);
  assert.deepEqual(result.usage,{cost_microusd:4,input_tokens:10,output_tokens:5});
  const request=stub.requests[0];
  assert.equal(request.headers.Authorization,'Bearer test-key');
  assert.equal(request.headers['Content-Type'],'application/json');
  assert.ok(request.signal,'Zeitlimit-Signal fehlt');
  assert.equal(request.payload.model,'gpt-6-luna');
  assert.equal(request.payload.service_tier,'default');
  assert.equal(request.payload.store,false);
  assert.deepEqual(request.payload.reasoning,{effort:'low'});
  assert.equal(request.payload.max_output_tokens,COACH_MAX_OUTPUT_TOKENS);
  assert.deepEqual(request.payload.tools,tools);
  assert.equal(request.payload.tool_choice,'auto');
  assert.equal(request.payload.instructions,instructions);
  assert.deepEqual(request.payload.input,messages);
 }finally{stub.restore()}
});

test('ohne reasoningEffort enthält der Request kein reasoning-Feld',async()=>{
 const stub=stubFetch([()=>textResponse('Hallo.')]);
 try{
  const result=await runCoachAgent(agentOptions({env:{OPENAI_API_KEY:'test-key',AI_MODEL:'gpt-4.1-mini'},modelRule:aiModelRule('gpt-4.1-mini')}));
  assert.equal(result.ok,true);
  const payload=stub.requests[0].payload;
  assert.equal(payload.model,'gpt-4.1-mini');
  assert.equal('reasoning' in payload,false);
  assert.equal(payload.store,false);
  assert.equal(payload.max_output_tokens,8000);
 }finally{stub.restore()}
});

test('ein gültiger Vorschlag wird normalisiert zurückgegeben',async()=>{
 const stub=stubFetch([
  ()=>textResponse(JSON.stringify({
   reply:'Vorschlag: zwei Passübungen.',
   proposal:{kind:'exerciseSuggestions',exerciseIds:['tk-pass-1','ex-2','tk-pass-1'],note:'Für das Aufwärmen'},
  })),
 ]);
 try{
  const result=await runCoachAgent(agentOptions());
  assert.equal(result.ok,true);
  assert.equal(result.reply,'Vorschlag: zwei Passübungen.');
  assert.deepEqual(result.proposal,{kind:'exerciseSuggestions',exerciseIds:['tk-pass-1','ex-2'],note:'Für das Aufwärmen'});
 }finally{stub.restore()}
});

test('nach drei Werkzeugrunden schließt der vierte Aufruf ohne Werkzeuge ab',async()=>{
 const stub=stubFetch([
  ()=>callResponse([{call_id:'c1',arguments:'{"teamId":"' + teamId + '"}'}]),
  ()=>callResponse([{call_id:'c2',arguments:'{"teamId":"' + teamId + '"}'}]),
  ()=>callResponse([{call_id:'c3',arguments:'{"teamId":"' + teamId + '"}'}]),
  ()=>textResponse('{"reply":"Fertig.","proposal":null}'),
 ]);
 const toolNames=[];
 try{
  const result=await runCoachAgent(agentOptions({runTool:async name=>{toolNames.push(name);return {ok:true};}}));
  assert.equal(result.ok,true);
  assert.equal(result.reply,'Fertig.');
  assert.equal(toolNames.length,3);
  assert.deepEqual(toolNames,['get_roster','get_roster','get_roster']);
  assert.equal(stub.requests.length,4);
  for(const request of stub.requests.slice(0,3)){
   assert.deepEqual(request.payload.tools,tools);
   assert.equal(request.payload.tool_choice,'auto');
  }
  const last=stub.requests[3].payload;
  assert.equal('tools' in last,false);
  assert.equal('tool_choice' in last,false);
  const exhausted=last.input.at(-1);
  assert.equal(exhausted.role,'user');
  assert.match(exhausted.content,/Werkzeugrunden erschöpft/);
  // Die Antwort des dritten Werkzeugaufrufs steht mit ihrem Ergebnis im Input.
  assert.ok(last.input.some(item=>item.type==='function_call_output'&&item.call_id==='c3'));
 }finally{stub.restore()}
});

test('ein weiterer Werkzeugaufruf nach erschöpften Runden löst keinen fünften Aufruf aus',async()=>{
 const stub=stubFetch([
  ()=>callResponse([{call_id:'c1'}]),
  ()=>callResponse([{call_id:'c2'}]),
  ()=>callResponse([{call_id:'c3'}]),
  ()=>callResponse([{call_id:'c4'}]),
  ()=>textResponse('darf nicht mehr laufen'),
 ]);
 const toolNames=[];
 try{
  const result=await runCoachAgent(agentOptions({runTool:async name=>{toolNames.push(name);return {ok:true};}}));
  assert.equal(result.ok,true);
  assert.equal(result.reply,'Dazu habe ich gerade keine Antwort.');
  assert.equal(result.proposal,null);
  assert.equal(stub.requests.length,4);
  assert.equal(toolNames.length,3);
  assert.equal(result.usage.input_tokens,40);
 }finally{stub.restore()}
});

test('eine abgelaufene Deadline vor dem ersten Aufruf ergibt timedOut ohne Fetch',async()=>{
 const stub=stubFetch([()=>textResponse('nie')]);
 let reads=0;
 try{
  const result=await runCoachAgent(agentOptions({now:()=>reads++===0?0:60000}));
  assert.deepEqual(result,{ok:true,timedOut:true,usage:null});
  assert.equal(stub.requests.length,0);
 }finally{stub.restore()}
});

test('eine abgelaufene Deadline vor dem zweiten Aufruf ergibt timedOut mit bisheriger Nutzung',async()=>{
 let clock=0;
 const stub=stubFetch([
  ()=>{clock=59500;return callResponse([{call_id:'c1'}],{input_tokens:10,output_tokens:5});},
  ()=>textResponse('darf nicht mehr laufen'),
 ]);
 const toolNames=[];
 try{
  const result=await runCoachAgent(agentOptions({now:()=>clock,runTool:async name=>{toolNames.push(name);return {ok:true};}}));
  assert.deepEqual(result,{ok:true,timedOut:true,usage:{cost_microusd:4,input_tokens:10,output_tokens:5}});
  assert.equal(stub.requests.length,1);
  assert.deepEqual(toolNames,['get_roster']);
 }finally{stub.restore()}
});

test('die Kostengrenze bricht vor dem Folgeaufruf mit einer Antwort ab',async()=>{
 const stub=stubFetch([
  ()=>callResponse([{call_id:'c1'}],{input_tokens:1000000,output_tokens:0}),
  ()=>textResponse('darf nicht mehr laufen'),
 ]);
 const toolNames=[];
 try{
  const result=await runCoachAgent(agentOptions({runTool:async name=>{toolNames.push(name);return {ok:true};}}));
  assert.equal(result.ok,true);
  assert.equal(result.reply,'Die Anfrage war zu umfangreich für eine Antwort. Bitte die Frage kürzen.');
  assert.equal(result.proposal,null);
  assert.deepEqual(result.usage,{cost_microusd:100000,input_tokens:1000000,output_tokens:0});
  assert.equal(stub.requests.length,1);
  assert.equal(toolNames.length,1);
 }finally{stub.restore()}
});

test('ein zu großer Request wird ohne Modellaufruf als too_large abgelehnt',async()=>{
 const stub=stubFetch([()=>textResponse('nie')]);
 try{
  const result=await runCoachAgent(agentOptions({instructions:'x'.repeat(120000)}));
  assert.deepEqual(result,{ok:false,failure:'too_large',usage:null});
  assert.equal(stub.requests.length,0);
 }finally{stub.restore()}
});

test('ein Zeitüberschreiten beim Fetch zählt als timedOut, ein Netzfehler als upstream',async()=>{
 let stub=stubFetch([()=>{const error=Error('aborted');error.name='TimeoutError';throw error;}]);
 try{
  assert.deepEqual(await runCoachAgent(agentOptions()),{ok:true,timedOut:true,usage:null});
 }finally{stub.restore()}
 stub=stubFetch([()=>{const error=Error('aborted');error.name='AbortError';throw error;}]);
 try{
  assert.deepEqual(await runCoachAgent(agentOptions()),{ok:true,timedOut:true,usage:null});
 }finally{stub.restore()}
 stub=stubFetch([()=>{throw Error('network down')}]);
 try{
  assert.deepEqual(await runCoachAgent(agentOptions()),{ok:false,failure:'upstream',usage:null});
 }finally{stub.restore()}
});

test('ein Serverfehler ergibt failure upstream',async()=>{
 const stub=stubFetch([()=>Response.json({error:'kaputt'},{status:500})]);
 try{
  const result=await runCoachAgent(agentOptions());
  assert.deepEqual(result,{ok:false,failure:'upstream',usage:null});
 }finally{stub.restore()}
});

test('eine unvollständige Antwort ergibt failure incomplete und verbucht die Nutzung',async()=>{
 const stub=stubFetch([()=>Response.json({
  status:'incomplete',model:'gpt-6-luna',usage:{input_tokens:10,output_tokens:5},
  output:[{type:'message',content:[{type:'output_text',text:'halb'}]}],
 })]);
 try{
  const result=await runCoachAgent(agentOptions());
  assert.deepEqual(result,{ok:false,failure:'incomplete',usage:{cost_microusd:4,input_tokens:10,output_tokens:5}});
 }finally{stub.restore()}
});

test('ungültige Werkzeugargumente werden als leeres Objekt übergeben',async()=>{
 const stub=stubFetch([
  ()=>callResponse([
   {call_id:'c1',arguments:'{ungültig'},
   {call_id:'c2',arguments:''},
   {call_id:'c3',arguments:'null'},
  ]),
  ()=>textResponse('{"reply":"Ohne Angaben.","proposal":null}'),
 ]);
 const toolCalls=[];
 try{
  const result=await runCoachAgent(agentOptions({runTool:async(name,args)=>{toolCalls.push({name,args});return {ok:true};}}));
  assert.equal(result.ok,true);
  assert.equal(result.reply,'Ohne Angaben.');
  assert.deepEqual(toolCalls,[
   {name:'get_roster',args:{}},
   {name:'get_roster',args:{}},
   {name:'get_roster',args:{}},
  ]);
 }finally{stub.restore()}
});

test('ein scheiternder Werkzeugaufruf wird als Fehlerobjekt an das Modell gegeben',async()=>{
 const stub=stubFetch([
  ()=>callResponse([{call_id:'c1'},{call_id:'c2',name:'get_club'}]),
  ()=>textResponse('{"reply":"Daten fehlen.","proposal":null}'),
 ]);
 try{
  const result=await runCoachAgent(agentOptions({
   runTool:async name=>{
    if(name!=='get_roster')throw Error('unbekannt');
    return undefined;
   },
  }));
  assert.equal(result.ok,true);
  assert.equal(result.reply,'Daten fehlen.');
  const outputs=stub.requests[1].payload.input.filter(item=>item.type==='function_call_output');
  assert.equal(outputs.length,2);
  for(const item of outputs){
   const value=JSON.parse(item.output);
   assert.equal(typeof value.error,'string');
  }
  assert.equal(outputs[0].call_id,'c1');
 }finally{stub.restore()}
});

test('ein geworfener Werkzeugfehler bricht den Loop nicht ab',async()=>{
 const stub=stubFetch([
  ()=>callResponse([{call_id:'c1',name:'get_roster',arguments:'{"teamId":"' + teamId + '"}'}]),
  ()=>textResponse('{"reply":"Der Kader ist gerade nicht abrufbar.","proposal":null}'),
 ]);
 try{
  const result=await runCoachAgent(agentOptions({runTool:async()=>{throw Error('kaputt')}}));
  assert.equal(result.ok,true);
  assert.equal(result.reply,'Der Kader ist gerade nicht abrufbar.');
  const output=stub.requests[1].payload.input.find(item=>item.type==='function_call_output');
  assert.deepEqual(JSON.parse(output.output),{error:'Daten konnten nicht geladen werden.'});
 }finally{stub.restore()}
});

test('eine leere Antwort ergibt den festen Ersatztext',async()=>{
 const stub=stubFetch([()=>textResponse('')]);
 try{
  const result=await runCoachAgent(agentOptions());
  assert.equal(result.ok,true);
  assert.equal(result.reply,'Dazu habe ich gerade keine Antwort.');
  assert.equal(result.proposal,null);
  assert.deepEqual(result.followUps,[]);
 }finally{stub.restore()}
});

test('abgeschnittenes JSON ergibt den festen Ersatztext statt rohem JSON',async()=>{
 const truncated='{"reply":"Hier ist der 50-minütige Plan","proposal":{"kind":"plan","record":{"criteria":{"age":"U17"';
 const stub=stubFetch([()=>textResponse(truncated)]);
 try{
  const result=await runCoachAgent(agentOptions());
  assert.equal(result.ok,true);
  assert.equal(result.reply,'Die Antwort war unvollständig und wurde nicht übernommen. Bitte frage noch einmal, zum Beispiel mit einem kürzeren Plan.');
  assert.equal(result.proposal,null);
  assert.deepEqual(result.followUps,[]);
 }finally{stub.restore()}
});

test('Folge-Chips aus der Antwort werden durchgereicht',async()=>{
 const stub=stubFetch([()=>textResponse(JSON.stringify({reply:'Fertig.',proposal:null,followUps:['Wer hat für Dienstag zugesagt?']}))]);
 try{
  const result=await runCoachAgent(agentOptions());
  assert.equal(result.ok,true);
  assert.equal(result.reply,'Fertig.');
  assert.deepEqual(result.followUps,['Wer hat für Dienstag zugesagt?']);
 }finally{stub.restore()}
});

test('ungültige oder fehlende Folge-Chips ergeben eine leere Liste',async()=>{
 let stub=stubFetch([()=>textResponse(JSON.stringify({reply:'Fertig.',proposal:null,followUps:'x'}))]);
 try{
  const result=await runCoachAgent(agentOptions());
  assert.equal(result.ok,true);
  assert.deepEqual(result.followUps,[]);
 }finally{stub.restore()}
 stub=stubFetch([()=>textResponse(JSON.stringify({reply:'Fertig.',proposal:null}))]);
 try{
  const result=await runCoachAgent(agentOptions());
  assert.equal(result.ok,true);
  assert.deepEqual(result.followUps,[]);
 }finally{stub.restore()}
});

test('die Kostengrenze liefert keine Folge-Chips',async()=>{
 const stub=stubFetch([
  ()=>callResponse([{call_id:'c1'}],{input_tokens:1000000,output_tokens:0}),
  ()=>textResponse('darf nicht mehr laufen'),
 ]);
 try{
  const result=await runCoachAgent(agentOptions({runTool:async()=>({ok:true})}));
  assert.equal(result.ok,true);
  assert.equal(result.reply,'Die Anfrage war zu umfangreich für eine Antwort. Bitte die Frage kürzen.');
  assert.deepEqual(result.followUps,[]);
 }finally{stub.restore()}
});
