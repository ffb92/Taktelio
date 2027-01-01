import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
const dom=new JSDOM('<!doctype html><html><body></body></html>',{url:'https://example.com/'});
for(const name of ['window','document','HTMLElement','HTMLInputElement','Event','CustomEvent','KeyboardEvent','MouseEvent','PointerEvent','Element','Node','NodeFilter','location','history','localStorage','sessionStorage','MutationObserver'])Object.defineProperty(globalThis,name,{value:dom.window[name],configurable:true,writable:true});
Object.defineProperty(globalThis,'navigator',{value:dom.window.navigator,configurable:true});
Object.defineProperty(globalThis,'getComputedStyle',{value:dom.window.getComputedStyle.bind(dom.window),configurable:true,writable:true});
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const React=(await import('react')).default;
const {render,screen,cleanup,waitFor}=await import('@testing-library/react');
const {default:Profile}=await import('../src/components/Profile.jsx');
const {clearToasts,subscribe}=await import('../src/lib/toast.js');
const {formatEuro}=await import('../shared/cash.mjs');
const realFetch=globalThis.fetch;

const user={id:'user-1',email:'benni@example.com',profile:{firstName:'Benni',lastName:'Westphal'},visibility:{phone:'coaches'}};
const workspaceId='workspace-1';
// Intl setzt vor das Eurozeichen ein geschuetztes Leerzeichen.
const plain=text=>String(text).replace(/\u00a0/g,' ');
const euro=cents=>plain(formatEuro(cents));

function mount({charges=[],status=200}={}){
 const calls=[];
 globalThis.fetch=async(path,options={})=>{
  calls.push({path,options,body:options.body?JSON.parse(options.body):null});
  if(path==='/api/teams')return Response.json({teams:[]});
  if(path.startsWith('/api/images'))return Response.json({images:{}});
  if(path==='/api/cash/mine')return Response.json(status===200?{charges}:{error:'Die Mannschaftskasse konnte nicht geladen oder gespeichert werden. Bitte erneut versuchen.'},{status});
  throw Error('Unexpected request: '+path);
 };
 render(React.createElement(Profile,{user,workspaceId,workspaces:[{id:workspaceId,name:'SC 27',role:'player'}],onSwitch:()=>{},onUserUpdate:()=>{},onLogout:()=>{},busy:false}));
 return calls;
}

const openCharge={feeId:'44444444-4444-4444-8444-444444444444',title:'Saisonbeitrag',teamName:'C-Jugend',season:'2026/27',amountCents:5000,dueOn:'2026-09-01',status:'open',paidOn:null};
const paidCharge={feeId:'55555555-5555-4555-8555-555555555555',title:'Trainingslager',teamName:'D-Jugend',season:'',amountCents:2500,dueOn:null,status:'paid',paidOn:'2026-05-02'};

test('eine offene Charge zeigt die Karte Meine Beitraege mit Titel, Mannschaft, Saison, Betrag, Status und Faelligkeit',async()=>{
 try{
  const calls=mount({charges:[openCharge]});
  await screen.findByRole('heading',{name:'Meine Beiträge'});
  const request=calls.find(c=>c.path==='/api/cash/mine');
  assert.ok(request,'Profil laedt /api/cash/mine');
  assert.equal(request.options.headers['x-workspace-id'],workspaceId);
  assert.equal(request.options.method,'GET');
  await screen.findByText('Saisonbeitrag');
  assert.ok(screen.getByText('C-Jugend'));
  assert.ok(screen.getByText('2026/27'));
  assert.ok(screen.getByText('Offen'));
  assert.ok(plain(document.body.textContent).includes(euro(5000)));
  assert.ok(plain(document.body.textContent).includes('Fällig am 01.09.2026'));
  assert.equal(plain(document.body.textContent).includes('Bezahlt am'),false,'offene Charge zeigt kein Zahlungsdatum');
 }finally{cleanup();globalThis.fetch=realFetch;clearToasts()}
});

test('bezahlte und befreite Chargen zeigen ihren Status, bezahlte zusaetzlich das Datum',async()=>{
 try{
  mount({charges:[paidCharge,{...openCharge,feeId:'66666666-6666-4666-8666-666666666666',title:'Hallenturnier',teamName:'E-Jugend',season:'2025/26',amountCents:1000,dueOn:null,status:'waived',paidOn:null}]});
  await screen.findByRole('heading',{name:'Meine Beiträge'});
  assert.ok(screen.getByText('Trainingslager'));
  assert.ok(screen.getByText('Bezahlt'));
  assert.ok(plain(document.body.textContent).includes('Bezahlt am 02.05.2026'));
  assert.ok(plain(document.body.textContent).includes(euro(2500)));
  assert.ok(screen.getByText('Hallenturnier'));
  assert.ok(screen.getByText('Befreit'));
  assert.ok(plain(document.body.textContent).includes(euro(1000)));
  // Leere Saison und fehlendes Faelligkeitsdatum erzeugen keine leeren Zeilen.
  assert.equal(plain(document.body.textContent).includes('Fällig am undefined'),false);
 }finally{cleanup();globalThis.fetch=realFetch;clearToasts()}
});

test('ohne eigene Chargen und bei einem Ladefehler entfaellt die Karte still',async()=>{
 const messages=[];const unsubscribe=subscribe(items=>messages.splice(0,messages.length,...items));
 try{
  const calls=mount({charges:[]});
  await waitFor(()=>assert.ok(calls.some(c=>c.path==='/api/cash/mine')));
  assert.equal(screen.queryByRole('heading',{name:'Meine Beiträge'}),null);
  cleanup();
  const failed=[];globalThis.fetch=async(path,options={})=>{
   failed.push(path);
   if(path==='/api/teams')return Response.json({teams:[]});
   if(path.startsWith('/api/images'))return Response.json({images:{}});
   if(path==='/api/cash/mine')return Response.json({error:'Die Mannschaftskasse konnte nicht geladen oder gespeichert werden. Bitte erneut versuchen.'},{status:503});
   throw Error('Unexpected request: '+path);
  };
  render(React.createElement(Profile,{user,workspaceId,workspaces:[{id:workspaceId,name:'SC 27',role:'player'}],onSwitch:()=>{},onUserUpdate:()=>{},onLogout:()=>{},busy:false}));
  await waitFor(()=>assert.ok(failed.includes('/api/cash/mine')));
  assert.equal(screen.queryByRole('heading',{name:'Meine Beiträge'}),null);
  assert.equal(messages.length,0,'Ladefehler bleiben stumm');
 }finally{unsubscribe();cleanup();globalThis.fetch=realFetch;clearToasts()}
});
