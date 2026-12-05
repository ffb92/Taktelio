import test from 'node:test';
import assert from 'node:assert/strict';
import {blankPlan,duplicateBlock,missingBlockFields,planProblems,rebalanceGroups,rebalanceMinutes,removeBlock} from '../shared/plan-edit.mjs';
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

test('the blank plan has correct sums but still needs content',()=>{
 const plan=blankPlan(criteria);
 assert.equal(plan.plan.blocks.length,3);
 assert.equal(plan.plan.blocks.reduce((n,b)=>n+b.minutes,0),criteria.minutes);
 assert.ok(plan.plan.blocks.every(block=>block.groups.reduce((a,n)=>a+n,0)===criteria.players));
 assert.equal(plan.mine,true);
 const missing=missingBlockFields(plan.plan.blocks[0]);
 assert.ok(missing.includes('Aufbau'));
 assert.ok(missing.includes('Ablauf'));
 assert.ok(!missing.includes('Material'),'Material kommt aus den Vorgaben');
 assert.ok(planProblems(plan).structural.includes('schema'));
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
