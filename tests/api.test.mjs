import {test} from 'node:test';import assert from 'node:assert/strict';import {api,planIssues,validatePlan} from '../worker/api.mjs';import {catalog} from '../worker/catalog.mjs';import {netPlayBounds} from '../shared/plan-quality.mjs';
const c={age:'U11',players:12,minutes:60,goal:'Passen',material:'Bälle',space:'Platz',notes:''};
const block={sourceExerciseId:'',title:'Spiel',phase:'Hauptteil',minutes:30,groups:[6,6],organization:'Zwei Felder',materials:'Bälle',fieldSize:'20 x 20',steps:['Spielen'],coaching:['Anbieten'],easier:'Mehr Raum',harder:'Weniger Raum',intensity:'mittel',workRest:'3 × 4 Min., 90 Sek. Pause',netPlayingMinutes:12,learningGoal:'Passspiel unter Gegnerdruck sicher ausführen',successCriteria:'8 von 10 Pässen kommen in 4 Minuten zum Mitspieler',progressionType:'isoliert',progressionNote:'Steigert das Passspiel gegenüber dem Einstieg durch Gegnerdruck.',goalkeeperRole:'eigene_torwartuebung',goalkeeperNote:'Torwart übt parallel Fangtechnik mit dem Co-Trainer.',bufferMinutes:2,diagram:{caption:'Gruppe',objects:[],arrows:[]}};
const game={...block,phase:'Spielform',title:'Abschlussspiel',progressionType:'spielform',progressionNote:'Überträgt das Passspiel in die Spielform 4 gegen 4 plus Torwart.',goalkeeperRole:'integriert_aktiv',goalkeeperNote:'Torwart spielt aktiv mit und wird angespielt.',bufferMinutes:3};
const stages=[['Einstieg','einstieg','eigene_torwartuebung'],['Hauptteil','isoliert','eigene_torwartuebung'],['Spielform','spielform','integriert_aktiv'],['Hauptteil','spiel','integriert_passiv']];
// Qualitätsfelder je Slot: aufsteigende Progression, Puffer ≤ Viertel, netto + Puffer ≤ minutes.
const slotBlock=(slot,index,allocationId)=>{
 const minutes=slot.properties.minutes.enum[0];
 const [phase,progressionType,goalkeeperRole]=stages[index%stages.length];
 const buffer=Math.min(3,Math.floor(minutes/4));
 const {groups:_groups,sourceExerciseId:_sourceExerciseId,...rest}=game;
 return {...rest,phase,progressionType,goalkeeperRole,minutes,netPlayingMinutes:minutes-buffer,bufferMinutes:buffer,...(allocationId?{allocationId}:{})};
};
const plan={title:'Training',summary:'Passspiel',blocks:[block,game]};
// Verteilt die Nettospielzeit auf höchstens die Obergrenze des Altersziels; die
// Fixtures dürfen die Qualitätsregel nicht durch pauschales Maximum verletzen.
const fitNet=(keyed,criteria)=>{
 const entries=Object.entries(keyed),cap=netPlayBounds(criteria).max;
 const caps=entries.map(([,b])=>b.minutes-b.bufferMinutes),total=caps.reduce((a,b)=>a+b,0);
 return Object.fromEntries(entries.map(([key,block],index)=>[key,{...block,netPlayingMinutes:Math.min(caps[index],Math.floor(cap*caps[index]/total))}]));
};
const req=(body,extra={})=>new Request('https://example.com/api/plan',{method:'POST',headers:{origin:'https://example.com',cookie:'__Host-trainer-access=token','x-workspace-id':'11111111-1111-4111-8111-111111111111',...extra},body:JSON.stringify({requestId:crypto.randomUUID(),...body})});
test('validates duration and group totals',()=>{assert.ok(validatePlan(plan,c));assert.ok(!validatePlan(plan,{...c,minutes:75}));assert.ok(!validatePlan(plan,{...c,players:13}))});
test('requires real account even with platform header',async()=>assert.equal((await api(new Request('https://example.com/api/exercises',{headers:{'oai-authenticated-user-id':'test'}}),{})).status,401));
test('API checks origin, arguments, tenant and provider output without live calls',async()=>{const old=globalThis.fetch;let providerCalls=0,forged=false;try{globalThis.fetch=async(url,init)=>{if(url.includes('/auth/v1/user'))return Response.json({id:'user-a',email_confirmed_at:'2026-01-01'});if(url.includes('/memberships'))return Response.json([{role:'owner'}]);if(url.includes('/exercises'))return Response.json(catalog.map(e=>({id:e.id,payload:e,workspace_id:null})));if(url.includes('/rpc/ai_gate'))return Response.json({code:JSON.parse(init.body).action==='reserve'?'reserved':'settled'});assert.equal(url,'https://api.openai.com/v1/responses');providerCalls++;const prompt=JSON.parse(JSON.parse(init.body).input);assert.ok(prompt.catalog.length);return Response.json({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify(forged?{...plan,blocks:[{...block,sourceExerciseId:'invented'},block]}:plan)}]}]})};assert.equal((await api(req({criteria:c,change:''},{origin:'https://evil.example'}),{})).status,403);assert.equal((await api(req({criteria:{...c,players:100},change:''}),{})).status,400);assert.equal(providerCalls,0);const env={OPENAI_API_KEY:'mock',AI_MODEL:'gpt-6-luna',AI_LIMIT_SECRET:'mock'};assert.equal((await api(req({criteria:c,change:''}),env)).status,200);forged=true;assert.equal((await api(req({criteria:c,change:'',mode:'library'}),env)).status,422)}finally{globalThis.fetch=old}});

test('repairs invalid duration once and settles both provider costs in one reservation',async()=>{
 const old=globalThis.fetch;let calls=0,reserves=0,details;
 try{
  globalThis.fetch=async(url,init)=>{
   if(url.includes('/auth/v1/user'))return Response.json({id:'user-a',email_confirmed_at:'2026-01-01'});
   if(url.includes('/memberships'))return Response.json([{role:'owner'}]);
   if(url.includes('/exercises'))return Response.json(catalog.map(e=>({id:e.id,payload:e,workspace_id:null})));
   if(url.includes('/rpc/ai_gate')){const b=JSON.parse(init.body);if(b.action==='reserve')reserves++;else details=b.details;return Response.json({code:b.action==='reserve'?'reserved':'settled'})}
   calls++;const payload=JSON.parse(init.body);
   if(calls===2){assert.deepEqual(JSON.parse(payload.input).validationErrors,['duration']);assert.match(payload.instructions,/net_play: netPlayingMinutes \+ bufferMinutes darf minutes nicht überschreiten/);assert.match(payload.instructions,/maxNetPlayingMinutes/);assert.match(payload.instructions,/net_play_max: Senke die Summe der netPlayingMinutes/);assert.equal(JSON.parse(payload.input).slots.length,4)}
   return Response.json({status:'completed',usage:{input_tokens:1000,output_tokens:1000},output:[{content:[{type:'output_text',text:JSON.stringify(calls===1?{...plan,blocks:[{...block,minutes:20},game]}:plan)}]}]});
  };
  const response=await api(req({criteria:c,change:''}),{OPENAI_API_KEY:'mock',AI_MODEL:'gpt-6-luna',AI_LIMIT_SECRET:'mock'});
  assert.equal(response.status,200);assert.equal(calls,2);assert.equal(reserves,1);
  assert.equal(details.outcome,'succeeded');assert.equal(details.cost_microusd,1200);assert.equal(details.output_tokens,2000);
 }finally{globalThis.fetch=old}
});

test('invalid field groups remain rejected after one correction and do not consume success quota',async()=>{
 const old=globalThis.fetch;let calls=0,details;
 try{
  globalThis.fetch=async(url,init)=>{
   if(url.includes('/auth/v1/user'))return Response.json({id:'user-a',email_confirmed_at:'2026-01-01'});
   if(url.includes('/memberships'))return Response.json([{role:'owner'}]);
   if(url.includes('/exercises'))return Response.json([{id:'exercise',workspace_id:null,payload:{...catalog[0],id:'exercise',playersMin:6,playersMax:12}}]);
   if(url.includes('/rpc/ai_gate')){const b=JSON.parse(init.body);details=b.details;return Response.json({code:b.action==='reserve'?'reserved':'settled'})}
   calls++;
   return Response.json({status:'completed',usage:{input_tokens:1000,output_tokens:1000},output:[{content:[{type:'output_text',text:JSON.stringify({...plan,blocks:[{...block,sourceExerciseId:'exercise',groups:[4,4,4]},game]})}]}]});
  };
  const response=await api(req({criteria:c,change:''}),{OPENAI_API_KEY:'mock',AI_MODEL:'gpt-6-luna',AI_LIMIT_SECRET:'mock'});
  assert.equal(response.status,422);assert.equal(calls,2);assert.equal(details.outcome,'failed');assert.equal(details.cost_microusd,1200);
  assert.match((await response.json()).error,/Übungsfelder/);
 }finally{globalThis.fetch=old}
});

test('422 names the affected block and the quality problem instead of a generic schema or time error',async t=>{
 let fields;
 t.mock.method(globalThis,'fetch',async (url,init)=>{
  if(url.includes('/auth/v1/user'))return Response.json({id:'user-a',email_confirmed_at:'2026-01-01'});
  if(url.includes('/memberships'))return Response.json([{role:'owner'}]);
  if(url.includes('/exercises'))return Response.json([]);
  if(url.includes('/rpc/ai_gate'))return Response.json({code:JSON.parse(init.body).action==='reserve'?'reserved':'settled'});
  return Response.json({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify({...plan,blocks:[block,{...game,...fields}]})}]}]});
 });
 // Längen- und Enumgrenzen prüft schon strictSchema; diese Fälle erreichen die Qualitätsregeln.
 for(const [patch,message] of [
  [{successCriteria:'Die Pässe kommen sicher beim Mitspieler an'},/Block 2: Das Erfolgskriterium enthält keine Zahl/],
  [{successCriteria:'3 Punkte durch besseres zusammenspiel'},/Block 2: Das Erfolgskriterium ist eine Floskel \(„besseres zusammenspiel“\)/],
  [{goalkeeperRole:'nicht_beteiligt'},/Block 2 ist eine Spielform ohne Torwart/],
  [{progressionType:'isoliert'},/Alle 2 Trainingsblöcke haben denselben Progressionstyp/],
 ]){
  fields=patch;
  const response=await api(req({criteria:c,change:'',mode:'new'}),{OPENAI_API_KEY:'mock',AI_MODEL:'gpt-6-luna',AI_LIMIT_SECRET:'mock'});
  assert.equal(response.status,422);
  assert.match((await response.json()).error,message);
 }
});

test('server fixes exact slot durations for every supported total and preserves adjustment block count',async()=>{
 const {timedPlanSchema,unpackTimedPlan}=await import('../worker/api.mjs');
 for(let minutes=30;minutes<=120;minutes++){
  for(const previous of [null,plan]){
   const timed=timedPlanSchema(minutes,previous);
   const slots=timed.properties.blocks.properties;
   const durations=Object.values(slots).map(s=>s.properties.minutes.enum[0]);
   assert.equal(durations.reduce((a,b)=>a+b,0),minutes);
   assert.ok(durations.every(n=>Number.isInteger(n)&&n>0));
   assert.equal(durations.length,previous?2:minutes<50?3:minutes<80?4:5);
   const wire={title:plan.title,summary:plan.summary,blocks:Object.fromEntries(Object.keys(slots).map((key,i)=>[key,{...block,minutes:durations[i],netPlayingMinutes:durations[i]}]))};
   assert.ok(validatePlan(unpackTimedPlan(wire,timed),{...c,minutes}));
   wire.blocks.block_1.minutes++;
   assert.ok(!validatePlan(unpackTimedPlan(wire,timed),{...c,minutes}));
  }
 }
});

test('API accepts schema-bound slots with an odd training duration',async()=>{
 const old=globalThis.fetch;let calls=0;
 try{
  globalThis.fetch=async(url,init)=>{
   if(url.includes('/auth/v1/user'))return Response.json({id:'user-a',email_confirmed_at:'2026-01-01'});
   if(url.includes('/memberships'))return Response.json([{role:'owner'}]);
   if(url.includes('/exercises'))return Response.json([]);
   if(url.includes('/rpc/ai_gate'))return Response.json({code:JSON.parse(init.body).action==='reserve'?'reserved':'settled'});
   calls++;const slots=JSON.parse(init.body).text.format.schema.properties.blocks.properties;
   const wireBlocks=Object.fromEntries(Object.entries(slots).map(([key,s],i)=>[key,slotBlock(s,i,s.properties.allocationId.enum[0])]));
   return Response.json({status:'completed',usage:{input_tokens:1000,output_tokens:1000},output:[{content:[{type:'output_text',text:JSON.stringify({...plan,blocks:fitNet(wireBlocks,{...c,minutes:47})})}]}]});
  };
  const response=await api(req({criteria:{...c,minutes:47},change:'',mode:'new'}),{OPENAI_API_KEY:'mock',AI_MODEL:'gpt-6-luna',AI_LIMIT_SECRET:'mock'});
  assert.equal(response.status,200);assert.equal(calls,1);assert.ok(validatePlan((await response.json()).plan,{...c,minutes:47}));
 }finally{globalThis.fetch=old}
});

test('every offered allocation covers all players and respects its source exercise across ages and modes',async()=>{
 const {planAllocations,planIssues,timedPlanSchema,unpackTimedPlan}=await import('../worker/api.mjs');
 const {selectExercises}=await import('../worker/catalog.mjs');
 for(const age of ['U9','U11','U13','U15','U17 / U19','Senioren'])for(let players=6;players<=24;players++)for(const mode of ['hybrid','library','new']){
  const criteria={...c,age,players,minutes:47};
  const candidates=mode==='new'?[]:selectExercises(criteria);
  const choices=planAllocations(players,candidates,mode);
  assert.ok(choices.length);
  for(const choice of choices){
   assert.equal(choice.groups.reduce((a,b)=>a+b,0),players);
   if(mode==='library')assert.ok(choice.sourceExerciseId);
   if(choice.sourceExerciseId){const e=candidates.find(e=>e.id===choice.sourceExerciseId);assert.ok(e);assert.ok(choice.groups.every(n=>n>=e.playersMin&&n<=e.playersMax))}
   const timed=timedPlanSchema(47,null,choices);
   const wire={title:plan.title,summary:plan.summary,blocks:Object.fromEntries(Object.entries(timed.properties.blocks.properties).map(([key,s],i)=>{
    assert.ok(s.properties.allocationId.enum.includes(choice.id));assert.ok(!s.properties.groups);assert.ok(!s.properties.sourceExerciseId);
    return [key,slotBlock(s,i,choice.id)];
   }))};
   const fitted={...wire,blocks:fitNet(wire.blocks,criteria)};
   const unpacked=unpackTimedPlan(fitted,timed,choices);
   assert.deepEqual(planIssues(unpacked,criteria,candidates,mode),[]);
   wire.blocks.block_1.allocationId='invented';
   assert.ok(!validatePlan(unpackTimedPlan(wire,timed,choices),criteria));
  }
 }
});

test('block count follows the duration and adjustments keep the previous block count',async()=>{
 const {timedPlanSchema}=await import('../worker/api.mjs');
 const count=minutes=>Object.keys(timedPlanSchema(minutes).properties.blocks.properties).length;
 assert.equal(count(30),3);assert.equal(count(45),3);assert.equal(count(49),3);
 assert.equal(count(50),4);assert.equal(count(60),4);assert.equal(count(79),4);
 assert.equal(count(80),5);assert.equal(count(90),5);assert.equal(count(120),5);
 const slots=Object.values(timedPlanSchema(75,plan).properties.blocks.properties);
 assert.equal(slots.length,2);
 assert.deepEqual(slots.map(slot=>slot.properties.minutes.enum[0]),[38,37]);
});

test('slot buffers are fixed before generation and stay inside the session bounds',async()=>{
 const {timedPlanSchema,unpackTimedPlan}=await import('../worker/api.mjs');
 const {bufferForBlock,bufferSessionBounds}=await import('../shared/plan-quality.mjs');
 for(const minutes of [30,45,60,75,90,120]){
  const slots=Object.values(timedPlanSchema(minutes).properties.blocks.properties);
  const durations=slots.map(slot=>slot.properties.minutes.enum[0]);
  const buffers=slots.map(slot=>slot.properties.bufferMinutes.enum[0]);
  assert.equal(durations.reduce((a,b)=>a+b,0),minutes);
  buffers.forEach((value,index)=>{assert.equal(value,bufferForBlock(durations[index]));assert.ok(value<=Math.floor(0.25*durations[index]))});
  const total=buffers.reduce((a,b)=>a+b,0),{min,max}=bufferSessionBounds(minutes);
  assert.ok(total>=min&&total<=max,`${minutes}: ${total} nicht in ${min}-${max}`);
 }
 // Ein abweichender Modellwert wird durch den festgelegten Puffer ersetzt.
 const timed=timedPlanSchema(60),keys=Object.keys(timed.properties.blocks.properties);
 const durations=keys.map(key=>timed.properties.blocks.properties[key].properties.minutes.enum[0]);
 const buffers=keys.map(key=>timed.properties.blocks.properties[key].properties.bufferMinutes.enum[0]);
 const wire={title:plan.title,summary:plan.summary,blocks:Object.fromEntries(keys.map((key,index)=>[key,{...block,minutes:durations[index],netPlayingMinutes:durations[index]-buffers[index],bufferMinutes:99}]))};
 const unpacked=unpackTimedPlan(wire,timed);
 assert.deepEqual(unpacked.blocks.map(b=>b.bufferMinutes),buffers);
 assert.deepEqual(unpacked.blocks.map(b=>b.minutes),durations);
 // Eine Pause hat keinen Puffer, auch wenn der Slot einen festen Pufferwert vorsieht.
 const paused=unpackTimedPlan({...wire,blocks:{...wire.blocks,block_1:{...wire.blocks.block_1,phase:'Pause',netPlayingMinutes:0}}},timed);
 assert.equal(paused.blocks[0].bufferMinutes,0);
});

test('the input names the maximum net playing time for every slot',async()=>{
 const {timedPlanSchema,planSlots}=await import('../worker/api.mjs');
 const c30={age:'U11',players:12,minutes:30,goal:'Passen',material:'Bälle',space:'Platz',notes:''};
 const slots30=planSlots(timedPlanSchema(30,null,null,c30));
 // Summe der Slots entspricht der Obergrenze (1,5-faches Ziel von 15 = 22,5, gedeckelt auf 70 % von 30 = 21).
 assert.deepEqual(slots30.map(slot=>[slot.minutes,slot.bufferMinutes,slot.maxNetPlayingMinutes]),[[5,1,3],[13,2,9],[12,2,9]]);
 assert.equal(slots30.reduce((sum,slot)=>sum+slot.maxNetPlayingMinutes,0),21);
 for(const minutes of [45,60,75,90,120]){
  const criteria={...c30,minutes},bounds=netPlayBounds(criteria);
  const slots=planSlots(timedPlanSchema(minutes,null,null,criteria));
  const total=slots.reduce((sum,slot)=>sum+slot.maxNetPlayingMinutes,0);
  assert.ok(total<=bounds.max,`${minutes}: Summe ${total} über Obergrenze ${bounds.max}`);
  assert.ok(total>=bounds.min,`${minutes}: Summe ${total} unter Mindestziel ${bounds.min}`);
  assert.ok(slots.every(slot=>slot.maxNetPlayingMinutes<=slot.minutes-slot.bufferMinutes&&slot.maxNetPlayingMinutes>=0),`${minutes}: maxNet über Slotkapazität`);
 }
 assert.equal(planSlots(timedPlanSchema(90,null,null,{...c30,minutes:90})).length,5);
 // Mit Vorlage: ein Pausenblock dort erlaubt gar keine Nettospielzeit.
 const keys=timedPlanSchema(60).properties.blocks.required;
 const prev={blocks:keys.map((_,index)=>({phase:index===0?'Pause':'Hauptteil',minutes:10}))};
 const timed=timedPlanSchema(60,prev,null,{...c30,minutes:60});
 const paused=planSlots(timed,prev);
 assert.equal(paused[0].maxNetPlayingMinutes,0);
 assert.equal(paused[0].pause,true);
 assert.equal(paused[1].pause,false);
 assert.ok(paused[1].maxNetPlayingMinutes>0);
});

test('the schema windows for progressionType make a falling rank and a single type impossible',async()=>{
 const {timedPlanSchema,planSlots}=await import('../worker/api.mjs');
 const {progressionTypes}=await import('../shared/training-plan.mjs');
 const c={age:'U11',players:12,minutes:60,goal:'Passen',material:'Bälle',space:'Platz',notes:''};
 const combos=arrays=>arrays.reduce((acc,values)=>acc.flatMap(prefix=>values.map(value=>[...prefix,value])),[[]]);
 for(const minutes of [30,60,90]){
  const slots=planSlots(timedPlanSchema(minutes,null,null,{...c,minutes}));
  assert.equal(slots.length,minutes===30?3:minutes===60?4:5);
  assert.ok(slots.every(slot=>Array.isArray(slot.progressionTypes)&&slot.progressionTypes.length>0));
  for(const combo of combos(slots.map(slot=>slot.progressionTypes))){
   const ranks=combo.map(type=>progressionTypes.indexOf(type));
   assert.ok(ranks.every((rank,index)=>index===0||rank>=ranks[index-1]),`${minutes}: ${combo.join(' → ')} fällt zurück`);
   assert.ok(new Set(combo).size>=2,`${minutes}: ${combo.join(' → ')} hat nur einen Typ`);
  }
 }
 assert.deepEqual(planSlots(timedPlanSchema(30,null,null,{...c,minutes:30})).map(slot=>slot.progressionTypes),[['einstieg','isoliert'],['isoliert','spielform'],['spielform','spiel','abschluss']]);
});

test('C-Jugend 90 minutes with 18 players passes generation and validation with all quality fields',async t=>{
 // Integrationstest mit festem Fixture-Output statt echtem Modell; der echte KI-Probelauf ist ein separater Lauf und kostet Kontingent.
 const c15={age:'U15',players:18,minutes:90,goal:'Passspiel und Verlagerung',material:'Bälle, Hütchen, 2 Tore',space:'Großfeld',notes:''};
 let calls=0,input=null;
 t.mock.method(globalThis,'fetch',async(url,init)=>{
  if(url.includes('/auth/v1/user'))return Response.json({id:'user-a',email_confirmed_at:'2026-01-01'});
  if(url.includes('/memberships'))return Response.json([{role:'owner'}]);
  if(url.includes('/exercises'))return Response.json([]);
  if(url.includes('/rpc/ai_gate'))return Response.json({code:JSON.parse(init.body).action==='reserve'?'reserved':'settled'});
  calls++;const body=JSON.parse(init.body);input=JSON.parse(body.input);
  const slots=body.text.format.schema.properties.blocks.properties;
  const wire=Object.fromEntries(Object.entries(slots).map(([key,s],i)=>{
   const allocationId=s.properties.allocationId.enum[0];
   return [key,i===4?{...slotBlock(s,3,allocationId),phase:'Abschluss',progressionType:'abschluss'}:slotBlock(s,i,allocationId)];
  }));
  return Response.json({status:'completed',usage:{input_tokens:1000,output_tokens:1000},output:[{content:[{type:'output_text',text:JSON.stringify({...plan,blocks:fitNet(wire,c15)})}]}]});
 });
 const response=await api(req({criteria:c15,change:'',mode:'new'}),{OPENAI_API_KEY:'mock',AI_MODEL:'gpt-6-luna',AI_LIMIT_SECRET:'mock'});
 assert.equal(response.status,200);
 assert.equal(calls,1);
 assert.equal(input.criteria.age,'U15');
 assert.equal(input.slots.length,5);
 const {plan:generated}=await response.json();
 assert.equal(generated.blocks.length,5);
 assert.ok(validatePlan(generated,c15));
 assert.deepEqual(planIssues(generated,c15,[],'new'),[]);
 for(const b of generated.blocks){
  assert.ok(typeof b.learningGoal==='string'&&b.learningGoal.length>=5);
  assert.match(b.successCriteria,/\d/);
  assert.ok(['einstieg','isoliert','spielform','spiel','abschluss'].includes(b.progressionType));
  assert.ok(b.progressionNote.length>=10);
  assert.ok(['eigene_torwartuebung','integriert_aktiv','integriert_passiv','nicht_beteiligt'].includes(b.goalkeeperRole));
  assert.ok(b.goalkeeperNote.length>=8);
  assert.ok(Number.isInteger(b.bufferMinutes));
 }
});
