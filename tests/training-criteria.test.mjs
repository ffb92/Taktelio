import test from 'node:test';
import assert from 'node:assert/strict';
import {loadTrainingCriteria,saveTrainingCriteria} from '../src/lib/training-session.js';

const criteria={age:'U13',players:14,minutes:75,goal:'Passspiel',material:'Bälle',space:'Halber Platz',notes:''};
function storage(entries=[]){
 const data=new Map(entries);
 globalThis.localStorage={getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,value),removeItem:key=>data.delete(key)};
 return data;
}

test('remembered criteria are restored per account and club',()=>{
 storage();
 saveTrainingCriteria('user-a','club-a',criteria);
 assert.deepEqual(loadTrainingCriteria('user-a','club-a'),criteria);
 assert.equal(loadTrainingCriteria('user-b','club-a'),null);
 assert.equal(loadTrainingCriteria('user-a','club-b'),null);
 const other={...criteria,age:'U15',players:18,minutes:90};
 saveTrainingCriteria('user-b','club-a',other);
 assert.deepEqual(loadTrainingCriteria('user-a','club-a'),criteria);
 assert.deepEqual(loadTrainingCriteria('user-b','club-a'),other);
});

test('invalid or unreadable criteria are discarded',()=>{
 storage();
 saveTrainingCriteria('user-a','club-a',{...criteria,players:99});
 assert.equal(loadTrainingCriteria('user-a','club-a'),null);
 saveTrainingCriteria(null,'club-a',criteria);
 saveTrainingCriteria('user-a','',criteria);
 const data=storage([['taktelio-criteria:user-a:club-a','{broken']]);
 assert.equal(loadTrainingCriteria('user-a','club-a'),null);
 data.set('taktelio-criteria:user-a:club-a',JSON.stringify({age:'U13',players:14,minutes:10,goal:'',material:'',space:'',notes:''}));
 assert.equal(loadTrainingCriteria('user-a','club-a'),null);
});
