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

test('Kompaktansicht kuerzt Aufbau und Schritte und traegt vier Bloecke je Seite',async()=>{
 const React=(await import('react')).default;
 const {renderToStaticMarkup}=await import('react-dom/server');
 const {default:PlanPrint}=await import('../src/components/PlanPrint.jsx');
 const longText=`${'Feld und Hütchen in zwei Reihen, '.repeat(80)}Ende`;
 const block=i=>({title:`Block ${i}`,minutes:20,organization:longText,steps:[longText,longText,'Dritter Schritt'],diagram:{caption:`Skizze ${i}`,objects:[{kind:'ball',x:10,y:10,label:''}],arrows:[]}});
 const record={plan:{title:'Plan Druck',summary:'',blocks:[1,2,3,4,5].map(block)},criteria:{age:'U11',players:12,minutes:75}};
 const html=renderToStaticMarkup(React.createElement(PlanPrint,{record}));
 assert.equal((html.match(/class="plan-print-page"/g)||[]).length,2);
 const firstPage=html.split('class="plan-print-page"')[1];
 assert.equal((firstPage.match(/class="plan-print-block"/g)||[]).length,4);
 // Aufbau hoechstens zwei Zeilen, die ersten zwei Schritte je eine Zeile.
 assert.equal((html.match(/class="line-clamp-2"/g)||[]).length,5);
 assert.equal((html.match(/class="line-clamp-1 min-w-0 flex-1"/g)||[]).length,10);
 assert.equal(html.includes('Dritter Schritt'),false);
});
