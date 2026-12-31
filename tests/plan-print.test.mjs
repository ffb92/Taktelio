import test from 'node:test';
import assert from 'node:assert/strict';
import {printPages} from '../src/lib/plan-print.js';

test('vier Bloecke je Seite, letzte Seite gefuellt, leer bleibt leer',()=>{
 assert.deepEqual(printPages([1,2,3,4,5]).map(p=>p.length),[4,1]);
 assert.deepEqual(printPages([1,2,3]).map(p=>p.length),[3]);
 assert.deepEqual(printPages([1,2,3,4]).map(p=>p.length),[4]);
 assert.equal(printPages([]).length,0);
 assert.equal(printPages(Array.from({length:12},(_,i)=>i)).length,3);
});
