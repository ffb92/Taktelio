import test from 'node:test';
import assert from 'node:assert/strict';
import {blankPlan,blockHasContent,duplicateBlock,missingBlockFields,planProblems,rebalanceGroups,rebalanceMinutes,removeBlock} from '../shared/plan-edit.mjs';
import {bufferForBlock,planQualityMessages} from '../shared/plan-quality.mjs';
import {trainingRecord,criteria} from './fixtures/training-plan.mjs';

const blocks=()=>[{minutes:20},{minutes:25},{minutes:15}];
const sum=list=>list.reduce((n,b)=>n+b.minutes,0);

test('growing one block takes the minutes from the others and keeps the total',()=>{
 const next=rebalanceMinutes(blocks(),0,30);
 assert.equal(sum(next),60);
 assert.equal(next[0].minutes,30);
 assert.ok(next.every(block=>block.minutes>=1));
});

test('shrinking one block gives the minutes back to another block',()=>{
 const next=rebalanceMinutes(blocks(),0,5);
 assert.equal(sum(next),60);
 assert.equal(next[0].minutes,5);
});

test('a block cannot grow past what the others can give up',()=>{
 const next=rebalanceMinutes(blocks(),0,200);
 assert.equal(sum(next),60);
 assert.ok(next.every(block=>block.minutes>=1));
 // Zwei andere Blöcke brauchen je eine Minute, der Rest steht dem Block zu.
 assert.equal(next[0].minutes,58);
});

test('group sizes keep the participant total',()=>{
 const next=rebalanceGroups([6,6],0,9,12);
 assert.deepEqual(next,[9,3]);
 assert.equal(next.reduce((a,b)=>a+b,0),12);
});

test('a group cannot take the last minute of the other group',()=>{
 const next=rebalanceGroups([6,6],0,99,12);
 assert.deepEqual(next,[11,1]);
});

test('the blank plan has four blocks, correct sums and buffers but still needs content',()=>{
 for(const minutes of [30,45,60,75,90,120]){
  const plan=blankPlan({...criteria,minutes});
  const blocks=plan.plan.blocks;
  assert.equal(blocks.length,4);
  assert.deepEqual(blocks.map(block=>block.phase),['Einstieg','Hauptteil','Spielform','Abschluss']);
  assert.equal(blocks.reduce((n,b)=>n+b.minutes,0),minutes);
  assert.ok(blocks.every(block=>block.minutes>=1));
  assert.ok(blocks.every(block=>block.groups.reduce((a,n)=>a+n,0)===criteria.players));
  assert.ok(blocks.every(block=>block.bufferMinutes===bufferForBlock(block.minutes)));
  assert.ok(blocks.every(block=>Number.isInteger(block.bufferMinutes)));
  assert.ok(blocks.every(block=>block.netPlayingMinutes===0));
  assert.ok(blocks.every(block=>block.sourceExerciseId===''));
  assert.ok(blocks.every(block=>!Object.hasOwn(block,'goalkeeperRole')),'Torwartrolle bleibt leer, damit die Regel „Spielform mit Torwart“ greift');
  assert.deepEqual(blocks.map(block=>block.progressionType),['einstieg','isoliert','spielform','abschluss']);
  assert.deepEqual(blocks.map(block=>block.intensity),['niedrig','mittel','hoch','mittel']);
 }
 const plan=blankPlan(criteria);
 assert.equal(plan.mine,true);
 const missing=missingBlockFields(plan.plan.blocks[0]);
 assert.deepEqual(missing,['Aufbau','Ablauf']);
 assert.ok(plan.plan.blocks.every(block=>blockHasContent(block)===false));
 assert.deepEqual(planProblems(plan).structural,[]);
 assert.deepEqual(planProblems(plan).warnings,[]);
});

test('only title, organization and a step are required per block',()=>{
 const block={sourceExerciseId:'',title:'Passen',phase:'Einstieg',minutes:30,groups:[12],organization:'Zwei Felder',materials:'',fieldSize:'',steps:[''],coaching:[''],easier:'',harder:'',diagram:{caption:'',objects:[],arrows:[]}};
 assert.deepEqual(missingBlockFields(block),['Ablauf']);
 assert.ok(blockHasContent(block));
 block.steps=['Passen und freilaufen'];
 assert.deepEqual(missingBlockFields(block),[]);
 assert.deepEqual(missingBlockFields({title:'',organization:'',steps:['']}),['Titel','Aufbau','Ablauf']);
 assert.deepEqual(missingBlockFields({title:'T',organization:'O',steps:['   ']}),['Ablauf']);
});

test('an untouched plan stays free of warnings, plan codes appear only when every block has content',()=>{
 const plan=blankPlan(criteria);
 const empty=planProblems(plan);
 assert.deepEqual(empty.structural,[]);
 assert.deepEqual(empty.warnings,[]);

 // Ein Block mit Inhalt erzeugt nur blockbezogene Warnungen, keine Plancodes.
 const blocks=plan.plan.blocks.map((block,index)=>index===0?{...block,organization:'Ein Feld 20 × 20 m',steps:['Passen über 8 m']}:block);
 const partial=planProblems({...plan,plan:{...plan.plan,blocks}});
 assert.deepEqual(partial.structural,[]);
 assert.ok(partial.warnings.some(code=>code.startsWith('block_1:')),'Blockwarnungen fehlen');
 assert.ok(!partial.warnings.includes('net_play_time'));
 assert.ok(!partial.warnings.includes('game_block'));
 assert.ok(!partial.warnings.includes('progression_variety'));
 assert.ok(!partial.warnings.includes('progression_order'));
 assert.ok(!partial.warnings.includes('goalkeeper_session'));
 assert.ok(!partial.warnings.includes('buffer_session'));
 assert.ok(partial.warnings.every(code=>code.startsWith('block_1:')),'nur der begonnene Block warnen: '+partial.warnings.join(','));

 // Sobald alle Nicht-Pause-Blöcke Inhalt haben, erscheinen auch die Plancodes.
 const filled=plan.plan.blocks.map(block=>({...block,organization:'Ein Feld',steps:['Passen']}));
 const complete=planProblems({...plan,plan:{...plan.plan,blocks:filled}});
 assert.deepEqual(complete.structural,[]);
 for(const code of ['net_play_time','game_block','goalkeeper_session'])assert.ok(complete.warnings.includes(code),code);
 assert.ok(!complete.warnings.includes('buffer_session'),'Puffer der leeren Blöcke liegt bereits im Rahmen');
 for(const code of ['block_2:learning_goal','block_2:success_criteria','block_3:goalkeeper_game'])assert.ok(complete.warnings.includes(code),code);

 // Eine Pause zählt nicht als Inhaltsblock: sie blockiert die Plancodes nicht.
 const {progressionType:_type,...pauseBase}=filled[0];
 const withPause=[{...pauseBase,phase:'Pause',bufferMinutes:0},filled[1],filled[2],filled[3]];
 const pauseResult=planProblems({...plan,plan:{...plan.plan,blocks:withPause}});
 assert.ok(pauseResult.warnings.includes('goalkeeper_session'));
 assert.ok(pauseResult.warnings.includes('net_play_time'));
 assert.ok(planQualityMessages({blocks:withPause},plan.criteria).length>0);
});

test('a complete record has no structural problems',()=>{
 const result=planProblems(trainingRecord());
 assert.deepEqual(result.structural,[]);
});

test('changing minutes can create a structural problem',()=>{
 const record=trainingRecord();
 record.plan.blocks[0].minutes=40;
 assert.ok(planProblems(record).structural.includes('duration'));
});

test('age rules only warn, they do not block',()=>{
 const record=trainingRecord();
 record.plan.blocks.forEach(block=>{block.netPlayingMinutes=0});
 const result=planProblems(record);
 assert.deepEqual(result.structural,[]);
 assert.ok(result.warnings.includes('net_play_time'));
});

test('duplicating a block keeps the total and shortens the copy if needed',()=>{
 const next=duplicateBlock([{minutes:20},{minutes:25},{minutes:15}],1);
 assert.equal(next.length,4);
 assert.equal(sum(next),60);
 assert.ok(next.every(block=>block.minutes>=1));
});

test('removing a block moves its minutes to the longest remaining block',()=>{
 const next=removeBlock([{minutes:20},{minutes:25},{minutes:15}],2);
 assert.equal(next.length,2);
 assert.equal(sum(next),60);
 assert.equal(next[1].minutes,40);
});

test('a plan never drops below two blocks',()=>{
 const next=removeBlock([{minutes:30},{minutes:30}],0);
 assert.equal(next.length,2);
});
