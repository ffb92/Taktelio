import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
const dom=new JSDOM('<!doctype html><html><body></body></html>',{url:'https://example.com/'});
for(const name of ['window','document','HTMLElement','HTMLInputElement','HTMLTextAreaElement','HTMLSelectElement','HTMLDivElement','HTMLButtonElement','HTMLFormElement','SVGElement','NodeFilter','NodeList','Text','ShadowRoot','Event','CustomEvent','KeyboardEvent','MouseEvent','PointerEvent','InputEvent','FocusEvent','Element','Node','location','history','localStorage','sessionStorage','MutationObserver','IntersectionObserver','confirm','prompt','ResizeObserver','getComputedStyle','DOMRect','DOMRectReadOnly','requestAnimationFrame','cancelAnimationFrame','CSS'])Object.defineProperty(globalThis,name,{value:dom.window[name],configurable:true,writable:true});
Object.defineProperty(globalThis,'navigator',{value:dom.window.navigator,configurable:true});
Object.defineProperty(globalThis,'getComputedStyle',{value:dom.window.getComputedStyle.bind(dom.window),configurable:true,writable:true});
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const React=(await import('react')).default;
const {render,screen,fireEvent,waitFor,cleanup}=await import('@testing-library/react');
const {default:Library}=await import('../src/components/Library.jsx');
const originalFetch=globalThis.fetch;
const workspaceId='11111111-1111-4111-8111-111111111111';
const exercise={
 id:'sc27-001',scope:'global',title:'Ballreise mit Richtungswechsel',topic:'Dribbling',phase:'Einstieg',
 ageMin:7,ageMax:12,playersMin:4,playersMax:8,duration:10,fieldSize:'18 × 18 m',materials:'1 Ball pro Person, 4 Hütchen',
 organization:'Alle bewegen sich gleichzeitig mit Ball im Feld.',steps:['Frei dribbeln und Abstand halten.'],
 coaching:['Vor dem Richtungswechsel aufblicken.'],easier:'Langsam dribbeln.',harder:'Mit Finte dribbeln.',
 version:1,status:'unreviewed',origin:'SC27 KI-Grundstock',createdAt:'2026-11-12',notes:'Eigenständiger KI-Entwurf; fachlich ungeprüft.',
};

function openLibrary(){
 render(React.createElement(Library,{catalog:[exercise],workspaceId,onPlan:()=>{},message:''}));
 fireEvent.click(screen.getByRole('button',{name:'Aufbau & Ablauf'}));
}

test('a trainer reports a problem from the exercise detail view',async()=>{
 const calls=[];
 try{
  globalThis.fetch=async(path,options={})=>{
   calls.push({path,options});
   return Response.json({ok:true,id:'22222222-2222-4222-8222-222222222222'});
  };
  openLibrary();
  await screen.findByRole('button',{name:'Problem melden'});
  fireEvent.click(screen.getByRole('button',{name:'Problem melden'}));
  const message=await screen.findByLabelText(/Was stimmt nicht/);
  const send=screen.getByRole('button',{name:'Meldung senden'});
  assert.equal(send.disabled,true);
  fireEvent.change(message,{target:{value:'Zu kurz'}});
  assert.equal(send.disabled,true);
  fireEvent.change(message,{target:{value:'Die Feldgröße passt nicht zur Altersgruppe.'}});
  assert.equal(send.disabled,false);
  fireEvent.change(screen.getByLabelText(/Kategorie/),{target:{value:'Feldgröße'}});
  fireEvent.change(screen.getByLabelText(/Kontakt/),{target:{value:'pia@example.de'}});
  fireEvent.click(send);
  await screen.findByText(/Danke, die Meldung ist eingegangen/);
  assert.equal(calls.length,1);
  assert.equal(calls[0].path,'/api/exercise-report');
  assert.equal(calls[0].options.method,'POST');
  assert.equal(calls[0].options.headers['x-workspace-id'],workspaceId);
  assert.deepEqual(JSON.parse(calls[0].options.body),{
   exerciseId:'sc27-001',category:'Feldgröße',message:'Die Feldgröße passt nicht zur Altersgruppe.',
   contact:'pia@example.de',website:'',
  });
  assert.equal(screen.queryByRole('button',{name:'Meldung senden'}),null);
 }finally{cleanup();globalThis.fetch=originalFetch;localStorage.clear()}
});

test('a server error is shown in the form and keeps the typed report',async()=>{
 try{
  globalThis.fetch=async()=>Response.json({error:'Zu viele Meldungen in kurzer Zeit. Bitte in einigen Minuten erneut versuchen.'},{status:429});
  openLibrary();
  await screen.findByRole('button',{name:'Problem melden'});
  fireEvent.click(screen.getByRole('button',{name:'Problem melden'}));
  const message=await screen.findByLabelText(/Was stimmt nicht/);
  fireEvent.change(message,{target:{value:'Die Spielerzahl passt nicht zur Übung.'}});
  fireEvent.click(screen.getByRole('button',{name:'Meldung senden'}));
  const alert=await screen.findByRole('alert');
  assert.match(alert.textContent,/Zu viele Meldungen/);
  assert.equal(screen.getByLabelText(/Was stimmt nicht/).value,'Die Spielerzahl passt nicht zur Übung.');
  await waitFor(()=>assert.equal(screen.getByRole('button',{name:'Meldung senden'}).disabled,false));
 }finally{cleanup();globalThis.fetch=originalFetch;localStorage.clear()}
});

test('cancelling returns to the exercise content',async()=>{
 openLibrary();
 await screen.findByRole('button',{name:'Problem melden'});
 fireEvent.click(screen.getByRole('button',{name:'Problem melden'}));
 await screen.findByLabelText(/Was stimmt nicht/);
 fireEvent.click(screen.getByRole('button',{name:'Abbrechen'}));
 await screen.findByRole('button',{name:'Problem melden'});
 assert.equal(screen.queryByLabelText(/Was stimmt nicht/),null);
 assert.ok(screen.getAllByText(/Alle bewegen sich gleichzeitig mit Ball im Feld/).length>=1);
 cleanup();
});
