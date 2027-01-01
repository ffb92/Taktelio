import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
const dom=new JSDOM('<!doctype html><html><body></body></html>',{url:'https://example.com/'});
for(const name of ['window','document','HTMLElement','HTMLInputElement','HTMLTextAreaElement','Event','CustomEvent','KeyboardEvent','MouseEvent','PointerEvent','Element','Node','NodeFilter','location','history','localStorage','sessionStorage','MutationObserver'])Object.defineProperty(globalThis,name,{value:dom.window[name],configurable:true,writable:true});
Object.defineProperty(globalThis,'navigator',{value:dom.window.navigator,configurable:true});
Object.defineProperty(globalThis,'getComputedStyle',{value:dom.window.getComputedStyle.bind(dom.window),configurable:true,writable:true});
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const React=(await import('react')).default;
const {render,screen,fireEvent,waitFor,cleanup}=await import('@testing-library/react');
const {default:App}=await import('../src/App.jsx');
const {clearToasts}=await import('../src/lib/toast.js');
const realFetch=globalThis.fetch;

const trainerClub={id:'11111111-1111-4111-8111-111111111111',name:'Verein A',role:'trainer'};
const playerClub={id:'22222222-2222-4222-8222-222222222222',name:'Verein B',role:'player'};
const teamU13={id:'t1',name:'U13',myRole:'coach',memberCount:12};
const catalog=[{id:'tk-001',title:'Passdreieck',topic:'Passspiel',duration:15},{id:'tk-002',title:'Dreierkette',topic:'Passspiel',duration:20}];
const criteria={age:'U13',players:12,minutes:60,goal:'Passspiel unter Druck',material:'8 Bälle, 12 Hütchen, Leibchen, 2 Minitore',space:'Halber Platz',notes:''};
const planBlock=(title,phase)=>({sourceExerciseId:'',title,phase,minutes:30,groups:[6,6],organization:'Zwei Felder 20 × 20 m',materials:'Bälle',fieldSize:'20 × 20 m',steps:['Passen und freilaufen'],coaching:['Anbieten'],easier:'Mehr Raum',harder:'Weniger Kontakte',diagram:{caption:'Zwei Felder',objects:[],arrows:[]}});
const planRecord={criteria,mode:'hybrid',plan:{title:'Passspiel unter Druck',summary:'Schwerpunkt Passspiel mit vielen Ballkontakten.',blocks:[planBlock('Passdreieck im Wechsel','Einstieg'),planBlock('4 gegen 2 auf Ballhalten','Spielform')]}};
const hints=[
 {id:'event',kind:'eventWithoutPlan',eventId:'e1',title:'Training U13',startsAt:'2027-01-05T17:30:00Z'},
 {id:'ideas',kind:'exerciseIdeas',topic:'Passspiel',exercises:[{id:'tk-001',title:'Passdreieck',duration:15,topic:'Passspiel'}]},
];

function backend({role='trainer',workspaces}={}){
 let authenticated=false;
 const workspace=role==='player'?{...playerClub,role:'player'}:{...trainerClub,role:'trainer'};
 const list=workspaces||[workspace];
 globalThis.fetch=async(path,options={})=>{
  const method=options.method||'GET';
  if(path==='/api/auth/refresh')return Response.json({error:'Bitte anmelden'},{status:401});
  if(path==='/api/auth/me')return Response.json(authenticated?{user:{id:'u1',email:role==='player'?'player@example.com':'trainer@example.com',profile:{firstName:role==='player'?'Pia':'Benni',lastName:'Test'}}}:{user:null},{status:authenticated?200:401});
  if(path==='/api/auth/login'){authenticated=true;return Response.json({ok:true})}
  if(path==='/api/auth/profile')return Response.json({user:{id:'u1',email:role==='player'?'player@example.com':'trainer@example.com',profile:JSON.parse(options.body).profile}});
  if(path==='/api/auth/logout'){authenticated=false;return Response.json({ok:true})}
  if(path==='/api/workspaces')return Response.json({workspaces:list});
  if(path==='/api/teams')return Response.json({role,canManage:role!=='player',teams:[role==='player'?{...teamU13,myRole:'player'}:teamU13]});
  if(path==='/api/exercises')return Response.json({exercises:catalog});
  if(path==='/api/status')return Response.json({ready:false,message:'KI-Zugang wird geprüft …'});
  if(path==='/api/coach/conversations'&&method==='GET')return Response.json({conversations:[]});
  if(path.startsWith('/api/coach/conversations?id=')&&method==='DELETE')return Response.json({ok:true});
  if(path.startsWith('/api/coach/suggestions'))return Response.json({hints});
  if(path==='/api/coach/chat'&&method==='POST')return Response.json({conversationId:'c9',messageId:'m1',reply:'Hier ist dein Plan.',proposal:{kind:'plan',record:planRecord,teamId:null}});
  if(path.startsWith('/api/coach/messages?'))return Response.json({messages:[]});
  if(path==='/api/coach/apply'&&method==='POST')return Response.json({ok:true,kind:'plan',record:{id:'p9',payload:planRecord,teamId:null,mine:true}});
  if(path.startsWith('/api/storage?id='))return Response.json({records:[{id:'p9',payload:planRecord,team_id:null,mine:true}]});
  if(path==='/api/storage'&&method==='GET')return Response.json({records:[],nextOffset:null});
  if(path==='/api/events')return Response.json({role,canManage:role!=='player',events:[]});
  if(path==='/api/tactics/boards')return Response.json({boards:[]});
  if(path==='/api/tactics/lineups')return Response.json({lineups:[]});
  throw Error('Unexpected request: '+path);
 };
}

async function login(email='trainer@example.com'){
 await screen.findByRole('button',{name:'Anmelden',exact:true});
 fireEvent.change(screen.getByLabelText('E-Mail'),{target:{value:email}});
 fireEvent.change(screen.getByLabelText('Passwort'),{target:{value:'test-password'}});
 fireEvent.submit(screen.getByLabelText('Passwort').closest('form'));
 await waitFor(()=>assert.equal(screen.queryByRole('button',{name:'Anmelden',exact:true}),null));
}

// Genau die AppShell-Fläche prüfen, nicht die Klasse der Start-Komponente selbst.
function shellParts(){
 const header=document.querySelector('header');
 assert.ok(header,'AppShell-Kopfzeile vorhanden');
 const content=header.parentElement;
 assert.ok(content,'AppShell-Inhaltsfläche vorhanden');
 const overlay=[...content.children].find(element=>element.getAttribute('aria-hidden')==='true'&&element.style.backgroundSize==='44px 44px');
 return {header,content,overlay};
}

function assertDarkShell(){
 const {header,content,overlay}=shellParts();
 assert.match(content.className,/bg-gradient-to-b/,'dunkle Fläche der AppShell-Inhalts-Spalte');
 assert.match(content.className,/from-\[#0b2a1c\]/,'Farbverlauf der AppShell-Inhalts-Spalte');
 assert.ok(overlay,'Raster-Overlay mit 44 px in der AppShell-Fläche');
 assert.match(header.className,/bg-transparent/,'durchsichtige Kopfzeile auf dunkel');
 assert.doesNotMatch(header.className,/bg-background\/88/);
 // Wie in Entwurf D steht die dunkle Kopfzeile im Fluss: kein sticky, kein
 // top-0, damit beim Scrollen nichts unter Titel und Vereinsname durchläuft.
 assert.doesNotMatch(header.className,/(^|\s)sticky(\s|$)/,'dunkle Kopfzeile klebt nicht');
 assert.doesNotMatch(header.className,/(^|\s)top-0(\s|$)/,'dunkle Kopfzeile hat kein top-0');
 const title=[...header.querySelectorAll('h1')].find(element=>element.className.includes('font-display'));
 assert.ok(title,'Titel in der Kopfzeile');
 assert.equal(title.textContent,'Start');
 assert.match(title.className,/text-\[#eff4ec\]/,'heller Titel auf dunkel');
}

function assertLightShell(){
 const {header,content,overlay}=shellParts();
 assert.doesNotMatch(content.className,/bg-gradient-to-b/,'keine dunkle Fläche in der AppShell-Inhalts-Spalte');
 assert.doesNotMatch(content.className,/from-\[#0b2a1c\]/,'kein Startseiten-Farbverlauf');
 assert.equal(overlay,undefined,'kein Raster-Overlay');
 assert.match(header.className,/bg-background\/88/,'helle Kopfzeile');
 assert.doesNotMatch(header.className,/bg-transparent/);
 assert.match(header.className,/(^|\s)sticky(\s|$)/,'helle Kopfzeile bleibt sticky');
 assert.match(header.className,/(^|\s)top-0(\s|$)/,'helle Kopfzeile bleibt oben fixiert');
}

test('Trainer landen nach dem Login auf Start, mit Start als erstem Nav-Eintrag und sechs Punkten unten',async()=>{
 backend();
 try{
  render(React.createElement(App));
  await login();
  await screen.findByText('Guten Tag, Benni');
  assert.equal(screen.getByRole('button',{name:'Start'}).getAttribute('aria-current'),'page');

  const nav=screen.getByRole('navigation',{name:'Hauptnavigation'});
  const labels=[...nav.querySelectorAll('button')].map(button=>button.getAttribute('aria-label'));
  assert.deepEqual(labels,['Start','Training','Termine','Social Media','Scouting','Taktik']);
  assert.ok(nav.classList.contains('grid-cols-6'),'die untere Leiste hat sechs Spalten');
 }finally{cleanup();globalThis.fetch=realFetch;clearToasts();localStorage.clear();sessionStorage.clear()}
});

test('Training-Tab zeigt die Zwei-Karten-Auswahl und öffnet das KI-Formular',async()=>{
 backend();
 try{
  render(React.createElement(App));
  await login();
  await screen.findByText('Guten Tag, Benni');
  fireEvent.click(screen.getByRole('button',{name:'Training'}));
  await screen.findByRole('heading',{name:'Wie möchtest du planen?'});
  assert.equal(screen.getByRole('button',{name:'Training'}).getAttribute('aria-current'),'page');
  assert.ok(screen.getByRole('button',{name:/Mit KI planen/}));
  assert.ok(screen.getByRole('button',{name:/Selbst erstellen/}));
  assert.equal(screen.queryByLabelText('Nachricht an den Co-Trainer'),null,'kein Chat-Eingabefeld im Training-Tab');

  fireEvent.click(screen.getByRole('button',{name:/Mit KI planen/}));
  await screen.findByRole('button',{name:'KI-Training erstellen'});
 }finally{cleanup();globalThis.fetch=realFetch;clearToasts();localStorage.clear();sessionStorage.clear()}
});

test('Spieler sehen Start nicht und landen auf Termine',async()=>{
 backend({role:'player'});
 try{
  render(React.createElement(App));
  await login('player@example.com');
  await screen.findByRole('heading',{name:'Termine und Anwesenheit'});
  assert.equal(screen.queryByRole('button',{name:'Start'}),null);
  const nav=screen.getByRole('navigation',{name:'Hauptnavigation'});
  assert.deepEqual([...nav.querySelectorAll('button')].map(button=>button.getAttribute('aria-label')),['Termine']);
 }finally{cleanup();globalThis.fetch=realFetch;clearToasts();localStorage.clear();sessionStorage.clear()}
});

test('Hinweis-Aktion „Plan erstellen“ öffnet im Training-Tab das KI-Formular',async()=>{
 backend();
 try{
  render(React.createElement(App));
  await login();
  await screen.findByText('Guten Tag, Benni');
  await screen.findByText('Training U13');
  fireEvent.click(screen.getByRole('button',{name:'Plan erstellen'}));
  await screen.findByRole('button',{name:'KI-Training erstellen'});
  assert.equal(screen.getByRole('button',{name:'Training'}).getAttribute('aria-current'),'page');
  assert.equal(screen.queryByText('Guten Tag, Benni'),null);
 }finally{cleanup();globalThis.fetch=realFetch;clearToasts();localStorage.clear();sessionStorage.clear()}
});

test('Bibliotheks-Link öffnet den Übungen-Tab mit dem Suchbegriff',async()=>{
 backend();
 try{
  render(React.createElement(App));
  await login();
  await screen.findByText('Guten Tag, Benni');
  await screen.findByText('Letzter Schwerpunkt: Passspiel');
  fireEvent.click(screen.getByRole('button',{name:'Übungsideen ansehen'}));
  await screen.findByLabelText('Übung suchen');
  await waitFor(()=>assert.equal(screen.getByLabelText('Übung suchen').value,'Passspiel'));
  assert.equal(screen.getByRole('button',{name:'Übungen',exact:true}).getAttribute('aria-current'),'page');
  assert.equal(screen.getByRole('button',{name:'Training'}).getAttribute('aria-current'),'page');
 }finally{cleanup();globalThis.fetch=realFetch;clearToasts();localStorage.clear();sessionStorage.clear()}
});

test('„Übernehmen“ eines Planvorschlags öffnet die gespeicherte Einheit im Training-Tab',async()=>{
 backend();
 try{
  render(React.createElement(App));
  await login();
  await screen.findByText('Guten Tag, Benni');
  await screen.findByText('U13');
  fireEvent.change(screen.getByLabelText('Nachricht an den Co-Trainer'),{target:{value:'Plan für Dienstag, 60 Minuten, 12 Spieler'}});
  fireEvent.click(screen.getByRole('button',{name:'Senden'}));
  await screen.findByRole('button',{name:'Übernehmen'});
  fireEvent.click(screen.getByRole('button',{name:'Übernehmen'}));
  await screen.findByRole('heading',{name:'Passspiel unter Druck'});
  assert.equal(screen.queryByText('Guten Tag, Benni'),null,'die Startseite ist nicht mehr sichtbar');
  assert.equal(screen.getByRole('button',{name:'Training'}).getAttribute('aria-current'),'page');
 }finally{cleanup();globalThis.fetch=realFetch;clearToasts();localStorage.clear();sessionStorage.clear()}
});

test('Startseite ist dunkel, Termine bleibt hell',async()=>{
 backend();
 try{
  render(React.createElement(App));
  await login();
  await screen.findByText('Guten Tag, Benni');
  assertDarkShell();

  fireEvent.click(screen.getByRole('button',{name:'Termine'}));
  await screen.findByRole('heading',{name:'Termine und Anwesenheit'});
  await waitFor(assertLightShell);
 }finally{cleanup();globalThis.fetch=realFetch;clearToasts();localStorage.clear();sessionStorage.clear()}
});

test('Laden und Onboarding bleiben hell, erst die Startseite ist dunkel',async()=>{
 backend();
 const routed=globalThis.fetch;
 let release;
 const gate=new Promise(resolve=>{release=resolve});
 globalThis.fetch=async(path,options={})=>{
  if(path==='/api/workspaces')await gate;
  return routed(path,options);
 };
 try{
  render(React.createElement(App));
  await login();
  await screen.findByText('Verein wird geladen …');
  assertLightShell();

  release();
  await screen.findByText('Guten Tag, Benni');
  assertDarkShell();
 }finally{cleanup();globalThis.fetch=realFetch;clearToasts();localStorage.clear();sessionStorage.clear()}
});

test('Onboarding zeigt keine dunkle Fläche der Startseite',async()=>{
 backend({workspaces:[]});
 try{
  render(React.createElement(App));
  await login();
  await screen.findByRole('heading',{name:'Wie heißt du?'});
  assertLightShell();
  fireEvent.click(screen.getByRole('button',{name:'Weiter'}));
  await screen.findByRole('heading',{name:'Dein Verein'});
  assertLightShell();
 }finally{cleanup();globalThis.fetch=realFetch;clearToasts();localStorage.clear();sessionStorage.clear()}
});

test('Vereinswechsel im Profil führt Trainer auf Start und Spieler auf Termine',async()=>{
 const secondId='33333333-3333-4333-8333-333333333333';
 backend({workspaces:[{...trainerClub,role:'trainer'},{id:secondId,name:'Verein B',role:'trainer'}]});
 try{
  render(React.createElement(App));
  await login();
  await screen.findByText('Guten Tag, Benni');
  fireEvent.pointerDown(screen.getByRole('button',{name:'Konto-Menü'}),{button:0,ctrlKey:false,pointerType:'mouse'});
  fireEvent.click(await screen.findByRole('menuitem',{name:'Profil'}));
  await screen.findByRole('heading',{name:'Persönliche Angaben'});
  fireEvent.change(screen.getByLabelText('Verein wechseln'),{target:{value:secondId}});
  await waitFor(()=>assert.equal(screen.getByRole('button',{name:'Start'}).getAttribute('aria-current'),'page'));
  await screen.findByText('Guten Tag, Benni');
  assert.equal(screen.queryByRole('heading',{name:'Persönliche Angaben'}),null);
 }finally{cleanup();globalThis.fetch=realFetch;clearToasts();localStorage.clear();sessionStorage.clear()}

 backend({role:'player',workspaces:[{...playerClub,role:'player'},{id:secondId,name:'Verein C',role:'player'}]});
 try{
  render(React.createElement(App));
  await login('player@example.com');
  await screen.findByRole('heading',{name:'Termine und Anwesenheit'});
  fireEvent.pointerDown(screen.getByRole('button',{name:'Konto-Menü'}),{button:0,ctrlKey:false,pointerType:'mouse'});
  fireEvent.click(await screen.findByRole('menuitem',{name:'Profil'}));
  await screen.findByRole('heading',{name:'Persönliche Angaben'});
  fireEvent.change(screen.getByLabelText('Verein wechseln'),{target:{value:secondId}});
  await screen.findByRole('heading',{name:'Termine und Anwesenheit'});
  assert.equal(screen.getByRole('button',{name:'Termine'}).getAttribute('aria-current'),'page');
  assert.equal(screen.queryByRole('button',{name:'Start'}),null);
 }finally{cleanup();globalThis.fetch=realFetch;clearToasts();localStorage.clear();sessionStorage.clear()}
});

test('Leerzustand der Startseite erzwingt keine Scrollhöhe',async()=>{
 backend();
 try{
  render(React.createElement(App));
  await login();
  await screen.findByText('Guten Tag, Benni');
  const main=document.querySelector('main');
  assert.ok(main,'AppShell-main vorhanden');
  assert.match(main.className,/(^|\s)flex-1(\s|$)/,'main füllt die Höhe unter der Kopfzeile');
  const startRoot=main.firstElementChild;
  assert.ok(startRoot,'Start-Fläche unter main');
  // Die Start-Fläche trägt keine eigene Mindesthöhe auf Viewporthöhe mehr;
  // sonst addierte sie sich zur main-Polsterung und erzeugte Scrollen.
  const rootClasses=startRoot.getAttribute('class')||'';
  assert.doesNotMatch(rootClasses,/(^|\s)min-h-\[calc\(100dvh/,'keine Mindesthöhe auf Viewporthöhe');
  assert.doesNotMatch(rootClasses,/(^|\s)(min-h-dvh|min-h-screen|h-dvh|h-screen)(\s|$)/,'keine volle Viewporthöhe');
  const forced=[...startRoot.querySelectorAll('[class]')].filter(element=>/(^|\s)(min-h-\[calc\(100dvh[^\]]*\)\]|min-h-dvh|min-h-screen|h-dvh|h-screen)(\s|$)/.test(element.getAttribute('class')||''));
  assert.deepEqual(forced.map(element=>element.tagName),[],'kein Element im Leerzustand erzwingt Viewporthöhe');
  // Die dunkle Kopfzeile steht im Fluss, damit ihre Höhe nicht doppelt zählt.
  const header=document.querySelector('header');
  assert.ok(header);
  assert.doesNotMatch(header.className,/(^|\s)sticky(\s|$)/,'dunkle Kopfzeile ist nicht sticky');
 }finally{cleanup();globalThis.fetch=realFetch;clearToasts();localStorage.clear();sessionStorage.clear()}
});
