import test from 'node:test';
import assert from 'node:assert/strict';
import {exerciseApi} from '../worker/exercise-ai.mjs';

const workspaceId='11111111-1111-4111-8111-111111111111';
const requestId='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const criteria={age:'U11',players:12,minutes:60,goal:'Passen',material:'Bälle',space:'Halber Platz',notes:''};
const exercise={title:'Passdreieck',topic:'Passspiel',phase:'Hauptteil',ageMin:9,ageMax:13,playersMin:6,playersMax:12,duration:20,fieldSize:'20 x 20 m',materials:'Bälle',organization:'Dreieck aufbauen',steps:['Passen und freilaufen'],coaching:['Anbieten'],easier:'Mehr Raum',harder:'Weniger Kontakte',learningGoal:'Den Ball im Dreieck sicher laufen lassen',successCriteria:'8 von 10 Pässen über 8 m in 2 Minuten',intensity:'mittel',workRest:'4 × 2 Min. Belastung, 60 Sek. Pause',diagram:{caption:'Sechs Personen pro Feld',objects:[],arrows:[]}};
const env={OPENAI_API_KEY:'key',AI_MODEL:'gpt-6-luna',AI_LIMIT_SECRET:'secret'};
const req=body=>new Request('https://example.com/api/exercise',{method:'POST',headers:{origin:'https://example.com',cookie:'__Host-trainer-access=token','x-workspace-id':workspaceId,'Content-Type':'application/json'},body:JSON.stringify(body)});

function backend({role='trainer',reserve='reserved',modelExercise=exercise}={}){
 const calls=[];
 const original=globalThis.fetch;
 globalThis.fetch=async(url,options={})=>{
  calls.push({url,options});
  if(url.includes('/auth/v1/user'))return Response.json({id:'user-a',email_confirmed_at:'2026-01-01'});
  if(url.includes('/rest/v1/memberships'))return Response.json([{role}]);
  if(url.includes('/rpc/ai_gate')){const body=JSON.parse(options.body);return Response.json(body.action==='reserve'?{code:reserve,...(reserve==='replay'?{result:{exercise:modelExercise}}:{})}:{code:'settled'})}
  if(url.includes('api.openai.com'))return Response.json({status:'completed',model:'gpt-6-luna',usage:{input_tokens:100,output_tokens:200},output:[{content:[{type:'output_text',text:JSON.stringify(modelExercise)}]}]});
  throw Error(url);
 };
 return {calls,restore:()=>{globalThis.fetch=original}};
}

test('the AI creates a single exercise and settles the reservation',async()=>{
 const backendState=backend();
 try{
  const response=await exerciseApi(req({criteria,requestId}),env);
  assert.equal(response.status,200);
  const data=await response.json();
  assert.equal(data.exercise.title,'Passdreieck');
  const reserve=backendState.calls.find(call=>call.url.includes('/rpc/ai_gate')&&JSON.parse(call.options.body).action==='reserve');
  assert.ok(reserve,'reservation missing');
  const finish=backendState.calls.find(call=>call.url.includes('/rpc/ai_gate')&&JSON.parse(call.options.body).action==='finish');
  assert.equal(JSON.parse(finish.options.body).details.outcome,'succeeded');
  const model=backendState.calls.find(call=>call.url.includes('api.openai.com'));
  assert.equal(JSON.parse(model.options.body).model,'gpt-6-luna');
  assert.deepEqual(JSON.parse(model.options.body).reasoning,{effort:'low'});
 }finally{backendState.restore()}
});

test('a regulation-breaking exercise is rejected without consuming the quota',async()=>{
 const broken={...exercise,ageMin:15,ageMax:17};
 const backendState=backend({modelExercise:broken});
 try{
  const response=await exerciseApi(req({criteria,requestId}),env);
  assert.equal(response.status,422);
  const data=await response.json();
  assert.equal(data.code,'invalid_exercise');
  const finish=backendState.calls.filter(call=>call.url.includes('/rpc/ai_gate')&&JSON.parse(call.options.body).action==='finish').at(-1);
  assert.equal(JSON.parse(finish.options.body).details.outcome,'failed');
  // Eine Korrekturrunde wird versucht, danach abgebrochen.
  assert.equal(backendState.calls.filter(call=>call.url.includes('api.openai.com')).length,2);
 }finally{backendState.restore()}
});

test('a repeated request is answered from the stored result',async()=>{
 const backendState=backend({reserve:'replay'});
 try{
  const response=await exerciseApi(req({criteria,requestId}),env);
  assert.equal(response.status,200);
  assert.equal((await response.json()).exercise.title,'Passdreieck');
  assert.equal(backendState.calls.some(call=>call.url.includes('api.openai.com')),false);
 }finally{backendState.restore()}
});

test('an unreachable auth service answers 502 with the retry message',async()=>{
 const original=globalThis.fetch;
 globalThis.fetch=async()=>{throw Error('network down')};
 try{
  const response=await exerciseApi(req({criteria,requestId}),env);
  assert.equal(response.status,502);
  assert.match((await response.json()).error,/KI-Dienst/);
 }finally{globalThis.fetch=original}
});

test('players and invalid criteria never reach the model',async()=>{
 let backendState=backend({role:'player'});
 try{assert.equal((await exerciseApi(req({criteria,requestId}),env)).status,403)}finally{backendState.restore()}
 backendState=backend();
 try{
  assert.equal((await exerciseApi(req({criteria:{...criteria,players:2},requestId}),env)).status,400);
  assert.equal(backendState.calls.some(call=>call.url.includes('api.openai.com')),false);
 }finally{backendState.restore()}
});
