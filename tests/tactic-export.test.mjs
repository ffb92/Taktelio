import test from 'node:test';
import assert from 'node:assert/strict';
import {boardSvg,lineupSvg,tacticFilename} from '../src/lib/tactic-export.js';

test('boardSvg enthaelt Titel, Untertitel, Objekte, Pfeile und maskiert Sonderzeichen',()=>{
  const svg=boardSvg({title:'Spielzug <A> & B',subtitle:'U13 · 4-4-2',diagram:{caption:'',objects:[{x:10,y:20,label:'Stürmer',kind:'player',team:1},{x:50,y:50,label:'',kind:'cone',team:0}],arrows:[{x1:10,y1:20,x2:80,y2:40,kind:'pass'},{x1:10,y1:20,x2:60,y2:60,kind:'run'}]}});
  assert.ok(svg.startsWith('<svg'));
  assert.ok(svg.includes('Spielzug &lt;A&gt; &amp; B'));
  assert.ok(svg.includes('U13 · 4-4-2'));
  assert.ok(svg.includes('Stürmer'));
  assert.equal((svg.match(/stroke-dasharray/g)||[]).length,1);
  assert.ok(!svg.includes('<script'));
});

test('lineupSvg zeigt elf nummerierte Plaetze hochkant und die Namen in der Liste darunter',()=>{
 const slots=Array.from({length:11},(_,i)=>({x:10+i*7,y:30+i,label:i===0?'Tor':'P'+(i+1)}));
 const svg=lineupSvg({title:'Startelf',subtitle:'U13',slots});
 assert.ok(svg.includes('Startelf'));
 assert.ok(svg.includes('viewBox="0 0 640 '));
 assert.ok(svg.includes('height="440"')); // Feld hochkant: 280 x 440 im Editor
 assert.ok(svg.includes('>Tor</tspan>'));
 assert.ok(svg.includes('>P11</tspan>'));
 assert.ok(svg.includes('>11</text>')); // Nummer im Kreis
 assert.ok(svg.includes('>1</text>'));
 assert.equal((svg.match(/<circle/g)||[]).length>=11,true);
});

test('tacticFilename macht einen sauberen Dateinamen mit Datum',()=>{
  assert.equal(tacticFilename('Spielzug Übung / A','2026-12-27T10:00:00.000Z'),'taktik-spielzug-uebung-a-2026-12-27.png');
  assert.equal(tacticFilename('   ','2026-12-27T10:00:00.000Z'),'taktik-2026-12-27.png');
  assert.equal(tacticFilename('ß','2026-12-27T10:00:00.000Z'),'taktik-ss-2026-12-27.png');
  assert.equal(tacticFilename('Test',new Date('2026-12-27T10:00:00.000Z')),'taktik-test-2026-12-27.png');
});

test('sharePng faellt ohne navigator.share auf Download zurueck und meldet Abbruch',async()=>{
  let clicked=0;
  const original=Object.getOwnPropertyDescriptor(globalThis,'navigator');
  try{
    globalThis.document={createElement:tag=>tag==='canvas'?{width:0,height:0,getContext:()=>({drawImage(){}}),toBlob:cb=>cb(new Blob(['x'],{type:'image/png'}))}:{click(){clicked++},setAttribute(){}},body:{appendChild(){},removeChild(){}}};
    globalThis.Image=class{set src(v){queueMicrotask(()=>this.onload?.())}};
    Object.defineProperty(globalThis,'navigator',{value:{},configurable:true});
    const {sharePng}=await import('../src/lib/tactic-export.js');
    assert.equal(await sharePng('<svg xmlns="http://www.w3.org/2000/svg"/>','taktik-x.png'),'downloaded');
    assert.equal(clicked,1);
    Object.defineProperty(globalThis,'navigator',{value:{canShare:()=>true,share:()=>Promise.reject(Object.assign(Error('abort'),{name:'AbortError'}))},configurable:true});
    assert.equal(await sharePng('<svg xmlns="http://www.w3.org/2000/svg"/>','taktik-x.png'),'cancelled');
  }finally{
    if(original)Object.defineProperty(globalThis,'navigator',original);
  }
});

test('sharePng teilt ueber navigator.share, wenn Dateien geteilt werden koennen',async()=>{
  let shared=null;
  const original=Object.getOwnPropertyDescriptor(globalThis,'navigator');
  try{
    globalThis.document={createElement:tag=>tag==='canvas'?{width:0,height:0,getContext:()=>({drawImage(){}}),toBlob:cb=>cb(new Blob(['x'],{type:'image/png'}))}:{click(){},setAttribute(){}},body:{appendChild(){},removeChild(){}}};
    globalThis.Image=class{set src(v){queueMicrotask(()=>this.onload?.())}};
    Object.defineProperty(globalThis,'navigator',{value:{canShare:({files})=>files.length===1&&files[0].type==='image/png',share:({files})=>{shared=files[0];return Promise.resolve()}},configurable:true});
    const {sharePng}=await import('../src/lib/tactic-export.js');
    assert.equal(await sharePng('<svg xmlns="http://www.w3.org/2000/svg"/>','taktik-x.png'),'shared');
    assert.equal(shared.name,'taktik-x.png');
    assert.equal(shared.type,'image/png');
  }finally{
    if(original)Object.defineProperty(globalThis,'navigator',original);
  }
});

test('printSvg haengt den Druckbereich an body, druckt und raeumt nach afterprint auf',async()=>{
  let printed=0,removed=0,added=null;
  const listeners={};
  globalThis.document={createElement:()=>({className:'',innerHTML:'',setAttribute(){}}),body:{appendChild(node){added=node},removeChild(){removed++}}};
  globalThis.window={print(){printed++},addEventListener(name,fn){listeners[name]=fn},removeEventListener(name){delete listeners[name]}};
  const {printSvg}=await import('../src/lib/tactic-export.js');
  printSvg('<svg xmlns="http://www.w3.org/2000/svg"/>');
  assert.equal(printed,1);
  assert.equal(added.className,'tactic-print');
  assert.ok(added.innerHTML.includes('<svg'));
  listeners.afterprint?.();
  assert.equal(removed,1);
  globalThis.window=undefined;
  globalThis.document=undefined;
});
