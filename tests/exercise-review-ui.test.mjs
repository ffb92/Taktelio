import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
const dom=new JSDOM('<!doctype html><html><body></body></html>',{url:'https://example.com/'});
for(const name of ['window','document','HTMLElement','HTMLInputElement','Event','CustomEvent','KeyboardEvent','MouseEvent','PointerEvent','Element','Node','NodeFilter','location','history','localStorage','sessionStorage','MutationObserver'])Object.defineProperty(globalThis,name,{value:dom.window[name],configurable:true,writable:true});
Object.defineProperty(globalThis,'navigator',{value:dom.window.navigator,configurable:true});
Object.defineProperty(globalThis,'getComputedStyle',{value:dom.window.getComputedStyle.bind(dom.window),configurable:true,writable:true});
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const React=(await import('react')).default;
const {render,screen,fireEvent,waitFor,cleanup,within}=await import('@testing-library/react');
const {default:Toaster}=await import('../src/components/Toaster.jsx');
const {default:Training}=await import('../src/components/Training.jsx');
const realFetch=globalThis.fetch;
const workspaceId='11111111-1111-4111-8111-111111111111';

const base={topic:'Passen',phase:'Hauptteil',ageMin:9,ageMax:13,playersMin:6,playersMax:12,duration:15,fieldSize:'20 × 20 m',materials:'Bälle, Hütchen',organization:'Dreieck aufbauen',steps:['Passen und freilaufen'],coaching:['Anbieten'],easier:'Mehr Raum',harder:'Weniger Kontakte',version:1,status:'unreviewed',origin:'SC27 KI-Grundstock',notes:'Eigenständiger KI-Entwurf.'};
const reviewed={...base,id:'sc27-001',scope:'global',reviewed:true,reviewedAt:'2026-12-18',reviewedBy:'Trainerteam',status:'reviewed',title:'Geprüfte Passübung'};
const open={...base,id:'sc27-002',scope:'global',reviewed:false,reviewedAt:null,reviewedBy:null,title:'Offene Passübung'};

function backend(catalog){
 return async(path)=>{
  if(path==='/api/status')return Response.json({ready:false,message:'KI-Zugang noch nicht eingerichtet.'});
  if(path==='/api/exercises')return Response.json({exercises:catalog});
  if(path==='/api/teams')return Response.json({role:'trainer',canManage:true,teams:[]});
  if(path==='/api/storage')return Response.json({records:[],nextOffset:null});
  throw Error('Unerwartete Anfrage: '+path);
 };
}

async function openLibrary(){
 render(React.createElement(React.Fragment,null,React.createElement(Toaster),React.createElement(Training,{workspaceId,onBusy:()=>{}})));
 fireEvent.click(screen.getByRole('button',{name:'Übungen'}));
 await screen.findByRole('heading',{name:'Geprüfte Passübung'});
 await screen.findByRole('heading',{name:'Offene Passübung'});
}

const cardFor=title=>screen.getByRole('heading',{name:title}).closest('[data-slot="card"]');

test('a reviewed exercise carries the badge in card and detail view',async()=>{
 try{
  globalThis.fetch=backend([reviewed,open]);
  await openLibrary();
  const reviewedCard=cardFor('Geprüfte Passübung'),openCard=cardFor('Offene Passübung');
  assert.equal(within(reviewedCard).getByText('Fachlich geprüft').tagName,'SPAN');
  assert.equal(within(reviewedCard).queryByText('fachlich ungeprüft'),null);
  assert.match(within(reviewedCard).getByText('Fachlich geprüft').textContent,/Fachlich geprüft/);

  // The unreviewed exercise stays usable and only keeps the subtle notice.
  assert.equal(within(openCard).getByText('fachlich ungeprüft').tagName,'SPAN');
  assert.equal(within(openCard).queryByText('Fachlich geprüft'),null);
  assert.equal(within(openCard).getByRole('button',{name:/Training damit planen/}).disabled,false);

  fireEvent.click(within(reviewedCard).getByRole('button',{name:'Aufbau & Ablauf'}));
  const dialog=await screen.findByRole('dialog');
  assert.ok(within(dialog).getByText('Geprüft von Trainerteam am 18.12.2026'));
  assert.ok(within(dialog).getAllByText('Fachlich geprüft').length>=1);
  assert.equal(within(dialog).queryByText('Übungsentwurf · ungeprüft'),null);
  fireEvent.click(within(dialog).getAllByRole('button',{name:'Schließen'}).at(-1));
  await waitFor(()=>assert.equal(screen.queryByRole('dialog'),null));
 }finally{cleanup();globalThis.fetch=realFetch;localStorage.clear()}
});

test('an unreviewed exercise opens without the badge and without any lock',async()=>{
 try{
  globalThis.fetch=backend([reviewed,open]);
  await openLibrary();
  const openCard=cardFor('Offene Passübung');
  fireEvent.click(within(openCard).getByRole('button',{name:'Aufbau & Ablauf'}));
  const dialog=await screen.findByRole('dialog');
  assert.ok(within(dialog).getByText('Übungsentwurf · ungeprüft'));
  assert.equal(within(dialog).queryByText('Fachlich geprüft'),null);
  assert.equal(within(dialog).queryByText(/Geprüft von/),null);
  assert.equal(within(dialog).getAllByRole('button',{name:/Training damit planen|Schließen/}).every(button=>button.disabled===false),true);
 }finally{cleanup();globalThis.fetch=realFetch;localStorage.clear()}
});

test('the badge names only the date when no reviewer is stored',async()=>{
 try{
  globalThis.fetch=backend([{...reviewed,id:'sc27-003',title:'Nur Datum',reviewedBy:null,reviewedAt:'2026-12-17'}]);
  render(React.createElement(React.Fragment,null,React.createElement(Toaster),React.createElement(Training,{workspaceId,onBusy:()=>{}})));
  fireEvent.click(screen.getByRole('button',{name:'Übungen'}));
  await screen.findByRole('heading',{name:'Nur Datum'});
  fireEvent.click(within(cardFor('Nur Datum')).getByRole('button',{name:'Aufbau & Ablauf'}));
  const dialog=await screen.findByRole('dialog');
  assert.ok(within(dialog).getByText('Geprüft am 17.12.2026'));
 }finally{cleanup();globalThis.fetch=realFetch;localStorage.clear()}
});
