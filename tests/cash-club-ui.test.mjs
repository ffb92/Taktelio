import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
const dom=new JSDOM('<!doctype html><html><body></body></html>',{url:'https://example.com/'});
for(const name of ['window','document','HTMLElement','HTMLInputElement','HTMLTextAreaElement','HTMLSelectElement','HTMLDivElement','HTMLButtonElement','HTMLFormElement','SVGElement','NodeFilter','NodeList','Text','ShadowRoot','Event','CustomEvent','KeyboardEvent','MouseEvent','PointerEvent','InputEvent','FocusEvent','Element','Node','location','history','localStorage','sessionStorage','MutationObserver','IntersectionObserver','ResizeObserver','getComputedStyle','DOMRect','DOMRectReadOnly','requestAnimationFrame','cancelAnimationFrame','CSS'])Object.defineProperty(globalThis,name,{value:dom.window[name],configurable:true,writable:true});
Object.defineProperty(globalThis,'navigator',{value:dom.window.navigator,configurable:true});
Object.defineProperty(globalThis,'getComputedStyle',{value:dom.window.getComputedStyle.bind(dom.window),configurable:true,writable:true});
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const React=(await import('react')).default;
const {render,screen,fireEvent,waitFor,cleanup,within}=await import('@testing-library/react');
const {default:Club}=await import('../src/components/Club.jsx');
const {default:Toaster}=await import('../src/components/Toaster.jsx');
const {clearToasts}=await import('../src/lib/toast.js');
const originalFetch=globalThis.fetch;
const workspaceId='11111111-1111-4111-8111-111111111111';
const teamA='22222222-2222-4222-8222-222222222222';

function overview(){
 return {
  teamId:teamA,teamName:'C-Jugend',
  stand:{paidCents:0,incomeCents:0,expenseCents:0,balanceCents:0},
  fees:[],entries:[],
 };
}

// Simuliert die Endpunkte, die Club und Cash beim Laden brauchen.
function clubBackend({role='admin',cashTeams=[{id:teamA,name:'C-Jugend'}],cashError=false}={}){
 const state={requests:[]};
 globalThis.fetch=async(path,options={})=>{
  const method=options.method||'GET';
  const url=new URL(String(path),'https://example.com');
  state.requests.push({method,path:url.pathname,params:Object.fromEntries(url.searchParams),headers:options.headers||{}});
  if(url.pathname==='/api/club')return Response.json({club:{id:workspaceId,name:'Verein A'},role,members:[],invitations:[]});
  if(url.pathname==='/api/teams')return Response.json({role,canManage:['owner','admin'].includes(role),teams:[{id:teamA,name:'C-Jugend',memberCount:1,myRole:null}]});
  if(url.pathname==='/api/cash'){
   if(cashError)return Response.json({error:'Die Mannschaftskasse konnte nicht geladen werden.'},{status:500});
   if(!url.searchParams.get('teamId'))return Response.json({teams:cashTeams});
   return Response.json(overview());
  }
  if(url.pathname==='/api/images')return Response.json({images:{}});
  throw Error('Unexpected request: '+method+' '+path);
 };
 return state;
}

function mount(element){
 return render(React.createElement(React.Fragment,null,element,React.createElement(Toaster)));
}

function clubProps(props={}){
 return {workspaceId,user:{id:'user-self'},onRename:()=>{},...props};
}

test('Club zeigt den Kasse-Reiter, blendet die Verein-Karten aus und laedt /api/cash nur einmal beim Mount',async()=>{
 const state=clubBackend({role:'admin'});
 try{
  mount(React.createElement(Club,clubProps()));
  await screen.findByDisplayValue('Verein A');
  const tablist=await screen.findByRole('tablist');
  const vereinTab=within(tablist).getByRole('tab',{name:'Verein'});
  const kasseTab=within(tablist).getByRole('tab',{name:'Kasse'});
  assert.equal(vereinTab.getAttribute('aria-selected'),'true');
  assert.equal(kasseTab.getAttribute('aria-selected'),'false');
  assert.ok(/\bmin-h-11\b/.test(vereinTab.className));
  assert.ok(/\bmin-h-11\b/.test(kasseTab.className));
  assert.equal(state.requests.filter(request=>request.path==='/api/cash'&&!request.params.teamId).length,1);

  fireEvent.click(kasseTab);
  await screen.findByText('Kassenstand');
  assert.equal(screen.queryByText('Vereinsname'),null);
  assert.equal(screen.getByRole('tab',{name:'Kasse'}).getAttribute('aria-selected'),'true');
  assert.equal(screen.getByRole('tab',{name:'Verein'}).getAttribute('aria-selected'),'false');

  fireEvent.click(screen.getByRole('tab',{name:'Verein'}));
  await screen.findByDisplayValue('Verein A');
  assert.equal(screen.queryByText('Kassenstand'),null);
  assert.equal(screen.getByRole('tab',{name:'Verein'}).getAttribute('aria-selected'),'true');
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('Club zeigt ohne Kassenmannschaften keine Reiterleiste',async()=>{
 const state=clubBackend({role:'trainer',cashTeams:[]});
 try{
  mount(React.createElement(Club,clubProps()));
  await screen.findByDisplayValue('Verein A');
  await waitFor(()=>assert.equal(state.requests.filter(request=>request.path==='/api/cash').length,1));
  await waitFor(()=>assert.equal(screen.queryByRole('tablist'),null));
  assert.equal(screen.queryByRole('tab',{name:'Kasse'}),null);
  assert.ok(screen.getByText('Vereinsname'));
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('Club blendet die Reiter bei stummem Fehler von GET /api/cash aus und zeigt keine Fehlermeldung',async()=>{
 const state=clubBackend({role:'trainer',cashError:true});
 try{
  mount(React.createElement(Club,clubProps()));
  await screen.findByDisplayValue('Verein A');
  await waitFor(()=>assert.equal(state.requests.filter(request=>request.path==='/api/cash').length,1));
  await waitFor(()=>assert.equal(screen.queryByRole('tablist'),null));
  assert.equal(screen.queryByRole('tab',{name:'Kasse'}),null);
  assert.equal(screen.queryByRole('alert'),null);
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('Club-Reiter sind per Pfeiltaste bedienbar und mit ihren Panels verbunden',async()=>{
 clubBackend({role:'admin'});
 try{
  mount(React.createElement(Club,clubProps()));
  await screen.findByDisplayValue('Verein A');
  const tablist=await screen.findByRole('tablist');
  const vereinTab=within(tablist).getByRole('tab',{name:'Verein'});
  const kasseTab=within(tablist).getByRole('tab',{name:'Kasse'});
  assert.equal(vereinTab.getAttribute('aria-controls'),'club-panel-verein');
  assert.equal(kasseTab.getAttribute('aria-controls'),'club-panel-kasse');
  assert.equal(vereinTab.getAttribute('tabindex'),'0');
  assert.equal(kasseTab.getAttribute('tabindex'),'-1');
  fireEvent.keyDown(vereinTab,{key:'ArrowRight'});
  await screen.findByText('Kassenstand');
  const panel=screen.getByRole('tabpanel',{name:'Kasse'});
  assert.equal(panel.getAttribute('id'),'club-panel-kasse');
  assert.equal(panel.getAttribute('aria-labelledby'),'club-tab-kasse');
  fireEvent.keyDown(screen.getByRole('tab',{name:'Kasse'}),{key:'ArrowLeft'});
  await screen.findByDisplayValue('Verein A');
  assert.equal(screen.getByRole('tabpanel').getAttribute('id'),'club-panel-verein');
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});
