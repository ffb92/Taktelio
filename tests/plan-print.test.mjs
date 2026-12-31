import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {printPages} from '../src/lib/plan-print.js';

const dom=new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>',{url:'https://example.com/'});
for(const name of ['window','document','HTMLElement','HTMLInputElement','HTMLTextAreaElement','Event','CustomEvent','KeyboardEvent','MouseEvent','PointerEvent','Element','Node','location','history','localStorage','sessionStorage','MutationObserver','confirm','prompt'])Object.defineProperty(globalThis,name,{value:dom.window[name],configurable:true,writable:true});
Object.defineProperty(globalThis,'navigator',{value:dom.window.navigator,configurable:true});
Object.defineProperty(globalThis,'getComputedStyle',{value:dom.window.getComputedStyle.bind(dom.window),configurable:true,writable:true});
globalThis.IS_REACT_ACT_ENVIRONMENT=true;

test('vier Bloecke je Seite, letzte Seite gefuellt, leer bleibt leer',()=>{
 assert.deepEqual(printPages([1,2,3,4,5]).map(p=>p.length),[4,1]);
 assert.deepEqual(printPages([1,2,3]).map(p=>p.length),[3]);
 assert.deepEqual(printPages([1,2,3,4]).map(p=>p.length),[4]);
 assert.equal(printPages([]).length,0);
 assert.equal(printPages(Array.from({length:12},(_,i)=>i)).length,3);
});

test('keine Uebung geht verloren oder doppelt, auch bei einem einzelnen Block',()=>{
 for(const count of [0,1,3,4,5,12]){
  const blocks=Array.from({length:count},(_,i)=>({id:`block-${i}`,title:`Titel ${i}`}));
  const pages=printPages(blocks);
  const flat=pages.flat();
  assert.equal(flat.length,count,`Blockzahl ${count}`);
  assert.deepEqual(flat,blocks,`Reihenfolge und Inhalt bei ${count}`);
  assert.equal(new Set(flat.map(block=>block.id)).size,count,`Doppelung bei ${count}`);
  for(const page of pages)assert.ok(page.length>=1&&page.length<=4,`Seitengroesse bei ${count}`);
  if(count>0)assert.deepEqual(pages.flat(),blocks);
 }
 assert.deepEqual(printPages(['nur einer']).map(p=>p.length),[1]);
 assert.deepEqual(printPages(['nur einer']).flat(),['nur einer']);
});

test('Kompaktansicht haengt per Portal an body und traegt vier Bloecke je Seite',async()=>{
 const React=(await import('react')).default;
 const {render,cleanup}=await import('@testing-library/react');
 const {default:PlanPrint}=await import('../src/components/PlanPrint.jsx');
 const longText=`${'Feld und Hütchen in zwei Reihen, '.repeat(80)}Ende`;
 const block=i=>({title:`Block ${i}`,minutes:20,organization:`ORG-GEHEIM ${longText}`,steps:[`S1-GEHEIM ${longText}`,`S2-GEHEIM ${longText}`,`S3-GEHEIM ${longText}`,`S4-GEHEIM ${longText}`],diagram:{caption:`CAPTION-GEHEIM ${longText}`,objects:[{kind:'ball',x:10,y:10,label:''}],arrows:[]}});
 const record={plan:{title:'Plan Druck',summary:'',blocks:[1,2,3,4,5].map(block)},criteria:{age:'U11',players:12,minutes:75}};
 try{
  render(React.createElement(PlanPrint,{record}));
  const root=document.getElementById('root');
  const print=document.querySelector('.plan-print');
  assert.ok(print,'PlanPrint rendert');
  assert.equal(print.parentElement,document.body);
  assert.equal(root.contains(print),false);
  const pages=print.querySelectorAll('.plan-print-page');
  assert.equal(pages.length,2);
  assert.equal(pages[0].querySelectorAll('.plan-print-block').length,4);
  assert.equal(pages[1].querySelectorAll('.plan-print-block').length,1);
  assert.equal(print.querySelectorAll('.plan-print-diagram svg').length,5);
  // Ohne Aufbau und Bildunterschrift; drei Schritte je Block auf je einer Zeile.
  const text=print.textContent;
  assert.equal(text.includes('Aufbau'),false);
  assert.equal(text.includes('ORG-GEHEIM'),false);
  assert.equal(text.includes('CAPTION-GEHEIM'),false);
  assert.equal(text.includes('Gestrichelt'),false);
  assert.equal(print.querySelectorAll('.line-clamp-1.min-w-0.flex-1').length,15);
  assert.equal(text.includes('S4-GEHEIM'),false);
  assert.ok(text.includes('S3-GEHEIM'));
 }finally{cleanup()}
});
