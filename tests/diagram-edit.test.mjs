import test from 'node:test';
import assert from 'node:assert/strict';
import {addArrow,addObject,clearDrawing,MAX_ARROWS,normalizeDiagram,removeArrow,removeObject,updateObject} from '../shared/diagram-edit.mjs';

test('drawing coordinates stay whole and inside the field',()=>{
 const diagram=normalizeDiagram({caption:'x',objects:[{x:120,y:-5,kind:'player',team:9,label:'A'.repeat(30)}],arrows:[{x1:-1,y1:50,x2:101,y2:50,kind:'wrong'}]});
 assert.deepEqual(diagram.objects[0],{x:100,y:0,kind:'player',team:0,label:'A'.repeat(20)});
 assert.deepEqual(diagram.arrows[0],{x1:0,y1:50,x2:100,y2:50,kind:'pass'});
});

test('new players are numbered per team and can be edited',()=>{
 let diagram=addObject(normalizeDiagram(null),{x:10,y:10,kind:'player',team:1});
 diagram=addObject(diagram,{x:20,y:20,kind:'player',team:1});
 diagram=addObject(diagram,{x:30,y:30,kind:'player',team:2});
 assert.deepEqual(diagram.objects.map(object=>object.label),['1','2','1']);
 const updated=updateObject(diagram,0,{label:'TW',team:2});
 assert.equal(updated.objects[0].label,'TW');
 assert.equal(updated.objects[0].team,2);
});

test('objects can be removed and the list is bounded',()=>{
 let diagram=normalizeDiagram(null);
 for(let i=0;i<65;i++)diagram=addObject(diagram,{x:i,y:i,kind:'cone'});
 assert.equal(diagram.objects.length,60);
 const shorter=removeObject(diagram,0);
 assert.equal(shorter.objects.length,59);
 assert.equal(removeObject(shorter,999).objects.length,59);
});

test('arrows keep direction and are bounded',()=>{
 let diagram=normalizeDiagram(null);
 diagram=addArrow(diagram,{x:10,y:10},{x:90,y:10},'run');
 assert.deepEqual(diagram.arrows[0],{x1:10,y1:10,x2:90,y2:10,kind:'run'});
 for(let i=0;i<25;i++)diagram=addArrow(diagram,{x:0,y:0},{x:i,y:i},'pass');
 assert.equal(diagram.arrows.length,MAX_ARROWS);
 assert.equal(removeArrow(diagram,0).arrows.length,MAX_ARROWS-1);
});

test('clearing keeps the caption but removes the drawing',()=>{
 const diagram=clearDrawing({caption:'6 gegen 2',objects:[{x:1,y:1,kind:'ball',team:0,label:''}],arrows:[]});
 assert.equal(diagram.caption,'6 gegen 2');
 assert.equal(diagram.objects.length,0);
});
