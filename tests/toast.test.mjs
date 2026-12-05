import test from 'node:test';
import assert from 'node:assert/strict';
import {clearToasts,dismiss,notify,subscribe,toast} from '../src/lib/toast.js';

test('a toast is published to every listener and can be dismissed',()=>{
 const seen=[];
 const unsubscribe=subscribe(items=>seen.push(items));
 try{
  const id=toast('Gespeichert.',{duration:0});
  const latest=seen.at(-1);
  assert.equal(latest.length,1);
  assert.deepEqual({message:latest[0].message,type:latest[0].type},{message:'Gespeichert.',type:'success'});
  dismiss(id);
  assert.equal(seen.at(-1).length,0);
 }finally{unsubscribe();clearToasts()}
});

test('errors and info carry their own type',()=>{
 const seen=[];
 const unsubscribe=subscribe(items=>seen.push(items));
 try{
  notify.error('Das hat nicht geklappt.',{duration:0});
  notify.info('Hinweis.',{duration:0});
  assert.deepEqual(seen.at(-1).map(item=>item.type),['error','info']);
 }finally{unsubscribe();clearToasts()}
});

test('only the three newest toasts stay visible',()=>{
 const seen=[];
 const unsubscribe=subscribe(items=>seen.push(items));
 try{
  for(const text of ['eins','zwei','drei','vier'])toast(text,{duration:0});
  assert.deepEqual(seen.at(-1).map(item=>item.message),['zwei','drei','vier']);
 }finally{unsubscribe();clearToasts()}
});

test('empty messages are ignored and clearing removes everything',()=>{
 assert.equal(toast('',{duration:0}),null);
 toast('Bleibt nicht.',{duration:0});
 clearToasts();
 const seen=[];
 const unsubscribe=subscribe(items=>seen.push(items));
 try{assert.equal(seen.at(-1).length,0)}finally{unsubscribe();clearToasts()}
});
