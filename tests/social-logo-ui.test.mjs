import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
const dom=new JSDOM('<!doctype html><html><body></body></html>',{url:'https://example.com/'});
for(const name of ['window','document','HTMLElement','HTMLInputElement','HTMLTextAreaElement','HTMLSelectElement','HTMLDivElement','HTMLButtonElement','HTMLFormElement','SVGElement','NodeFilter','NodeList','Text','ShadowRoot','Event','CustomEvent','KeyboardEvent','MouseEvent','PointerEvent','InputEvent','FocusEvent','Element','Node','location','history','localStorage','sessionStorage','MutationObserver','IntersectionObserver','ResizeObserver','getComputedStyle','DOMRect','DOMRectReadOnly','requestAnimationFrame','cancelAnimationFrame','CSS'])Object.defineProperty(globalThis,name,{value:dom.window[name],configurable:true,writable:true});
Object.defineProperty(globalThis,'navigator',{value:dom.window.navigator,configurable:true});
Object.defineProperty(globalThis,'getComputedStyle',{value:dom.window.getComputedStyle.bind(dom.window),configurable:true,writable:true});
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const React=(await import('react')).default;
const {render,screen,fireEvent,waitFor,cleanup}=await import('@testing-library/react');
const {default:Club}=await import('../src/components/Club.jsx');
const {default:Toaster}=await import('../src/components/Toaster.jsx');
const {clearToasts}=await import('../src/lib/toast.js');
const originalFetch=globalThis.fetch;
const workspaceId='11111111-1111-4111-8111-111111111111';
const teamA='22222222-2222-4222-8222-222222222222';
const existingLogo='https://example.supabase.co/storage/v1/object/public/social/ws/logo/1.png?v=1';
const uploadedLogo='https://example.supabase.co/storage/v1/object/public/social/ws/logo/2.png?v=2';
const TOUCH=/\b(min-h-11|h-11)\b/;
const HINT='PNG oder WebP mit Transparenz, bis 2 MB; Freistellen auch aus JPG.';

// Simuliert die Endpunkte, die Club beim Laden braucht, plus den Logo-Upload.
// `logo` kommt wie im Worker als eigenes Feld neben `club` aus /api/club.
function backend({role='admin',logo=null}={}){
 const state={requests:[]};
 globalThis.fetch=async(path,options={})=>{
  const method=options.method||'GET';
  const url=new URL(String(path),'https://example.com');
  const entry={method,path:url.pathname,params:Object.fromEntries(url.searchParams),headers:options.headers||{},body:options.body??null,credentials:options.credentials};
  state.requests.push(entry);
  if(url.pathname==='/api/club')return Response.json({club:{id:workspaceId,name:'Verein A'},role,members:[],invitations:[],memberTeams:[],logo});
  if(url.pathname==='/api/teams')return Response.json({role,canManage:['owner','admin'].includes(role),teams:[{id:teamA,name:'C-Jugend',memberCount:1,myRole:null}]});
  if(url.pathname==='/api/cash')return Response.json({}); // keine Kassenmannschaften: keine Reiterleiste
  if(url.pathname==='/api/images')return Response.json({images:{}});
  if(url.pathname==='/api/social'&&url.searchParams.get('action')==='club-logo'){
   if(method==='POST')return Response.json({logo:uploadedLogo});
   if(method==='DELETE')return Response.json({ok:true});
  }
  throw Error('Unexpected request: '+method+' '+path);
 };
 return state;
}

function mount(props={}){
 return render(React.createElement(React.Fragment,null,
  React.createElement(Club,{workspaceId,user:{id:'user-self'},onRename:()=>{},...props}),
  React.createElement(Toaster)));
}

function chooseFile(label,file){
 const input=screen.getByLabelText(label);
 Object.defineProperty(input,'files',{value:[file],configurable:true});
 fireEvent.change(input);
}

test('die Club-Seite zeigt mit Admin das Feld Vereinslogo mit Vorschau und allen Knoepfen',async()=>{
 backend({role:'admin',logo:existingLogo});
 try{
  mount();
  await screen.findByDisplayValue('Verein A');
  assert.ok(screen.getByText('Vereinslogo'));
  const preview=screen.getByAltText('Vereinslogo');
  assert.equal(preview.getAttribute('src'),existingLogo);
  for(const name of ['Hochladen','Freistellen','Entfernen']){
   const button=screen.getByRole('button',{name});
   assert.match(button.className,TOUCH,name);
  }
  assert.ok(screen.getByText(HINT));
  // Die Dateiauswahl bleibt verborgen und nimmt nur passende Formate an.
  assert.equal(screen.getByLabelText('Vereinslogo auswählen').getAttribute('accept'),'image/png,image/webp');
  assert.equal(screen.getByLabelText('Vereinslogo zum Freistellen auswählen').getAttribute('accept'),'image/jpeg,image/png,image/webp');
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('ohne club.manage (Trainer) erscheint kein Feld Vereinslogo',async()=>{
 const state=backend({role:'trainer',logo:existingLogo});
 try{
  mount();
  await screen.findByDisplayValue('Verein A');
  assert.equal(screen.queryByText('Vereinslogo'),null);
  assert.equal(screen.queryByLabelText('Vereinslogo auswählen'),null);
  assert.equal(screen.queryByLabelText('Vereinslogo zum Freistellen auswählen'),null);
  assert.equal(screen.queryByRole('button',{name:'Hochladen'}),null);
  assert.equal(screen.queryByRole('button',{name:'Freistellen'}),null);
  assert.equal(screen.queryByRole('button',{name:'Entfernen'}),null);
  // Der Social-Endpunkt wird ohne Recht nicht angefasst.
  assert.equal(state.requests.some(request=>request.path==='/api/social'),false);
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('Hochladen sendet die Originaldatei als FormData an /api/social?action=club-logo und nicht an /api/images',async()=>{
 const state=backend({role:'admin'});
 try{
  mount();
  await screen.findByDisplayValue('Verein A');
  assert.equal(screen.queryByRole('button',{name:'Entfernen'}),null,'ohne Logo kein Entfernen');
  const file=new File([new Uint8Array([137,80,78,71,13,10,26,10])],'wappen.png',{type:'image/png'});
  chooseFile('Vereinslogo auswählen',file);
  await waitFor(()=>assert.equal(state.requests.filter(request=>request.path==='/api/social'&&request.method==='POST').length,1));
  const upload=state.requests.find(request=>request.path==='/api/social'&&request.method==='POST');
  assert.equal(upload.params.action,'club-logo');
  assert.equal(upload.headers['x-workspace-id'],workspaceId);
  assert.equal(upload.credentials,'same-origin');
  assert.ok(upload.body instanceof FormData,'Upload ist multipart');
  const sent=upload.body.get('image');
  assert.equal(sent.name,'wappen.png');
  assert.equal(sent.type,'image/png');
  assert.equal(sent.size,file.size,'Originaldatei ohne Verkleinerung');
  assert.equal(upload.body.get('cutout'),null);
  // Das Vereinslogo geht nicht ueber den Avatar-Endpunkt /api/images.
  assert.equal(state.requests.some(request=>request.path==='/api/images'&&request.method!=='GET'),false);
  // Nach dem Upload zeigt die Vorschau die neue Adresse, Entfernen erscheint.
  await waitFor(()=>assert.equal(screen.getByAltText('Vereinslogo').getAttribute('src'),uploadedLogo));
  assert.ok(screen.getByRole('button',{name:'Entfernen'}));
  await screen.findByText('Vereinslogo gespeichert.');
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('Freistellen sendet dieselbe Datei mit cutout=1 an /api/social?action=club-logo',async()=>{
 const state=backend({role:'admin'});
 try{
  mount();
  await screen.findByDisplayValue('Verein A');
  const file=new File([new Uint8Array([255,216,255,224])],'wappen.jpg',{type:'image/jpeg'});
  chooseFile('Vereinslogo zum Freistellen auswählen',file);
  await waitFor(()=>assert.equal(state.requests.filter(request=>request.path==='/api/social'&&request.method==='POST').length,1));
  const upload=state.requests.find(request=>request.path==='/api/social'&&request.method==='POST');
  assert.equal(upload.params.action,'club-logo');
  assert.ok(upload.body instanceof FormData);
  assert.equal(upload.body.get('cutout'),'1');
  const sent=upload.body.get('image');
  assert.equal(sent.name,'wappen.jpg');
  assert.equal(sent.type,'image/jpeg');
  assert.equal(state.requests.some(request=>request.path==='/api/images'&&request.method!=='GET'),false);
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('Entfernen ruft DELETE /api/social?action=club-logo und blendet die Vorschau aus',async()=>{
 const state=backend({role:'admin',logo:existingLogo});
 try{
  mount();
  await screen.findByDisplayValue('Verein A');
  assert.ok(screen.getByAltText('Vereinslogo'));
  fireEvent.click(screen.getByRole('button',{name:'Entfernen'}));
  await waitFor(()=>assert.equal(state.requests.filter(request=>request.path==='/api/social'&&request.method==='DELETE').length,1));
  const removal=state.requests.find(request=>request.path==='/api/social'&&request.method==='DELETE');
  assert.equal(removal.params.action,'club-logo');
  assert.equal(removal.headers['x-workspace-id'],workspaceId);
  assert.equal(removal.credentials,'same-origin');
  await waitFor(()=>assert.equal(screen.queryByAltText('Vereinslogo'),null));
  assert.equal(screen.queryByRole('button',{name:'Entfernen'}),null);
  assert.ok(screen.getByRole('button',{name:'Hochladen'}));
  assert.ok(screen.getByRole('button',{name:'Freistellen'}));
  await screen.findByText('Vereinslogo entfernt.');
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('ein Serverfehler beim Logo-Upload erscheint als Meldung und laesst die Vorschau unveraendert',async()=>{
 globalThis.fetch=async(path,options={})=>{
  const url=new URL(String(path),'https://example.com');
  if(url.pathname==='/api/club')return Response.json({club:{id:workspaceId,name:'Verein A'},role:'admin',members:[],invitations:[],memberTeams:[],logo:existingLogo});
  if(url.pathname==='/api/teams')return Response.json({role:'admin',canManage:true,teams:[]});
  if(url.pathname==='/api/cash')return Response.json({});
  if(url.pathname==='/api/images')return Response.json({images:{}});
  if(url.pathname==='/api/social')return Response.json({error:'Bitte ein PNG- oder WebP-Bild senden.'},{status:415});
  throw Error('Unexpected request: '+(options.method||'GET')+' '+path);
 };
 try{
  mount();
  await screen.findByDisplayValue('Verein A');
  chooseFile('Vereinslogo auswählen',new File([new Uint8Array([1,2,3])],'foto.jpg',{type:'image/jpeg'}));
  await screen.findByText('Bitte ein PNG- oder WebP-Bild senden.');
  assert.equal(screen.getByAltText('Vereinslogo').getAttribute('src'),existingLogo);
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});
