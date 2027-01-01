import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
const dom=new JSDOM('<!doctype html><html><body></body></html>',{url:'https://example.com/'});
for(const name of ['window','document','HTMLElement','HTMLInputElement','HTMLTextAreaElement','Event','CustomEvent','KeyboardEvent','MouseEvent','PointerEvent','Element','Node','location','history','localStorage','sessionStorage','MutationObserver','confirm','prompt'])Object.defineProperty(globalThis,name,{value:dom.window[name],configurable:true,writable:true});
Object.defineProperty(globalThis,'navigator',{value:dom.window.navigator,configurable:true});
Object.defineProperty(globalThis,'getComputedStyle',{value:dom.window.getComputedStyle.bind(dom.window),configurable:true,writable:true});
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const React=(await import('react')).default;
const {render,screen,fireEvent,waitFor,cleanup}=await import('@testing-library/react');
const {default:App}=await import('../src/App.jsx');
const {clearToasts}=await import('../src/lib/toast.js');
const realFetch=globalThis.fetch;

const clubA={id:'11111111-1111-4111-8111-111111111111',name:'Verein A',role:'trainer'};
const conversationId='55555555-5555-4555-8555-555555555555';
const eventId='44444444-4444-4444-8444-444444444444';
const criteria={age:'U13',players:12,minutes:60,goal:'Passspiel unter Druck',material:'8 Bälle, 12 Hütchen, Leibchen, 2 Minitore',space:'Halber Platz',notes:''};
const planBlock=(title,phase)=>({sourceExerciseId:'',title,phase,minutes:30,groups:[6,6],organization:'Zwei Felder 20 × 20 m',materials:'Bälle',fieldSize:'20 × 20 m',steps:['Passen und freilaufen'],coaching:['Anbieten'],easier:'Mehr Raum',harder:'Weniger Kontakte',diagram:{caption:'Zwei Felder',objects:[],arrows:[]}});
const planRecord={criteria,mode:'hybrid',plan:{title:'Passspiel unter Druck',summary:'Schwerpunkt Passspiel mit vielen Ballkontakten.',blocks:[planBlock('Passdreieck im Wechsel','Einstieg'),planBlock('4 gegen 2 auf Ballhalten','Spielform')]}};

function backend({conversations=[],messages=[],teams=[]}={}){
 let authenticated=false;
 const calls=[];
 const state={conversations,messages,chatCalls:[],applyCalls:[],deleted:[],suggestionCalls:[]};
 globalThis.fetch=async(path,options={})=>{
  const method=options.method||'GET';
  const body=options.body?JSON.parse(options.body):null;
  calls.push({path,method,body,headers:options.headers||{}});
  if(path==='/api/auth/refresh')return Response.json({error:'Bitte anmelden'},{status:401});
  if(path==='/api/auth/me')return Response.json(authenticated?{user:{id:'test-user',email:'trainer@example.com',profile:{firstName:'Benni',lastName:'Westphal'}}}:{user:null},{status:authenticated?200:401});
  if(path==='/api/auth/login'){authenticated=true;return Response.json({ok:true})}
  if(path==='/api/workspaces')return Response.json({workspaces:[clubA]});
  if(path==='/api/status')return Response.json({ready:false,message:'KI-Zugang noch nicht eingerichtet.'});
  if(path==='/api/exercises')return Response.json({exercises:[]});
  if(path==='/api/teams')return Response.json({role:'trainer',canManage:true,teams});
  if(path==='/api/coach/conversations'&&method==='GET')return Response.json({conversations:state.conversations});
  if(path.startsWith('/api/coach/conversations?id=')&&method==='DELETE'){
   const id=path.slice('/api/coach/conversations?id='.length);
   state.deleted.push(id);
   state.conversations=state.conversations.filter(entry=>entry.id!==id);
   return Response.json({ok:true});
  }
  if(path==='/api/coach/suggestions'||path.startsWith('/api/coach/suggestions?')){
   state.suggestionCalls.push(path);
   return Response.json({hints:[{id:'event',kind:'eventWithoutPlan',eventId,title:'Training U13',startsAt:'2099-12-01T18:00:00.000Z'}]});
  }
  if(path==='/api/coach/chat'&&method==='POST'){
   state.chatCalls.push(body);
   return Response.json({conversationId,messageId:'m1',reply:'Hier ist dein Vorschlag.',proposal:{kind:'plan',record:planRecord,teamId:null}});
  }
  if(path.startsWith('/api/coach/messages?conversationId='))return Response.json({messages:state.messages});
  if(path==='/api/coach/apply'&&method==='POST'){
   state.applyCalls.push(body);
   if(body.action==='discard')return Response.json({ok:true});
   return Response.json({ok:true,kind:'plan',record:{id:'p9',payload:planRecord,teamId:null,mine:true}});
  }
  if(path==='/api/storage')return Response.json({record:{id:'p9',payload:planRecord,teamId:null,mine:true}});
  throw Error('Unexpected request: '+path);
 };
 return {calls,state};
}

async function login(){
 await screen.findByRole('button',{name:'Anmelden',exact:true});
 fireEvent.change(screen.getByLabelText('E-Mail'),{target:{value:'trainer@example.com'}});
 fireEvent.change(screen.getByLabelText('Passwort'),{target:{value:'test-password'}});
 fireEvent.submit(screen.getByLabelText('Passwort').closest('form'));
 await waitFor(()=>assert.equal(screen.queryByRole('button',{name:'Anmelden',exact:true}),null));
 await screen.findByRole('button',{name:'Genauer planen'});
}

test('start page shows the chat, the hint line and applies a plan proposal into the editor',async()=>{
 const {calls,state}=backend();
 try{
  render(React.createElement(App));
  await login();

  // Eingabefeld, bisherige Wege und die feste Hinweiszeile stehen auf der Startseite.
  const textarea=screen.getByLabelText('Nachricht an den Co-Trainer');
  assert.ok(textarea);
  // Der eigene Fokusring des Textareas bleibt sichtbar; der Composer bekommt
  // zusätzlich die grüne 3-px-Marke aus Entwurf A.
  const textareaClasses=textarea.getAttribute('class')||'';
  assert.match(textareaClasses,/focus-visible:ring-3/);
  assert.match(textareaClasses,/focus-visible:ring-ring\/50/);
  assert.doesNotMatch(textareaClasses,/focus-visible:ring-0|focus-visible:border-transparent/);
  assert.match(textarea.closest('form').getAttribute('class')||'',/focus-within:ring-\[3px\]/);
  assert.ok(screen.getByRole('button',{name:'Genauer planen'}));
  assert.ok(screen.getByRole('button',{name:'Manuell'}));
  await screen.findByText('Training U13');
  assert.ok(screen.getByRole('button',{name:'Plan erstellen'}));

  // Alle Knöpfe der Startansicht sind mindestens 44 px hoch.
  const scope=textarea.closest('section');
  const buttons=[...scope.querySelectorAll('button')];
  assert.ok(buttons.length>=4,'Startansicht braucht Chat- und Hinweisknöpfe');
  for(const button of buttons){
   const classes=button.getAttribute('class')||'';
   assert.match(classes,/(^|\s)(min-h-11|min-h-12|size-11)(\s|$)/,`Knopf ohne 44-px-Höhe: ${button.textContent}`);
  }

  // Nachricht senden: User- und Assistenten-Nachricht erscheinen, dazu der Vorschlag.
  fireEvent.change(textarea,{target:{value:'Plan für Donnerstag, 60 Minuten, Schwerpunkt Passspiel unter Druck'}});
  fireEvent.click(screen.getByRole('button',{name:'Senden'}));
  await screen.findByText('Hier ist dein Vorschlag.');
  assert.equal(state.chatCalls.length,1);
  assert.equal(state.chatCalls[0].message,'Plan für Donnerstag, 60 Minuten, Schwerpunkt Passspiel unter Druck');
  assert.match(state.chatCalls[0].requestId,/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i);
  assert.equal(calls.find(call=>call.path==='/api/coach/chat').headers['x-workspace-id'],clubA.id);
  await screen.findByRole('heading',{name:'Passspiel unter Druck'});
  assert.ok(screen.getByText('2 Blöcke · 60 Minuten'));
  assert.ok(screen.getByRole('button',{name:'Übernehmen'}));
  assert.ok(screen.getByRole('button',{name:'Verwerfen'}));

  // Übernehmen speichert über /api/coach/apply und öffnet den Plan im Editor.
  fireEvent.click(screen.getByRole('button',{name:'Übernehmen'}));
  await waitFor(()=>assert.equal(state.applyCalls.length,1));
  assert.deepEqual(state.applyCalls[0],{messageId:'m1',action:'apply'});
  await screen.findByRole('heading',{name:'Passspiel unter Druck'});
  assert.equal(screen.queryByLabelText('Nachricht an den Co-Trainer'),null);
  assert.equal(screen.queryByRole('button',{name:'Genauer planen'}),null);
  assert.ok(screen.getByRole('button',{name:'Einheit speichern'}));
 }finally{cleanup();globalThis.fetch=realFetch;clearToasts();localStorage.clear();sessionStorage.clear()}
});

test('a reloaded open proposal can be discarded and shows its status',async()=>{
 const {state}=backend({
  conversations:[{id:conversationId,title:'Plan für Donnerstag',teamId:null,createdAt:'2027-01-01T10:00:00.000Z',updatedAt:'2027-01-01T10:05:00.000Z'}],
  messages:[{id:'m1',role:'assistant',content:'Hier ist dein Vorschlag.',proposal:{kind:'plan',record:planRecord,teamId:null},proposalStatus:'open',createdAt:'2027-01-01T10:05:00.000Z'}],
 });
 try{
  render(React.createElement(App));
  await login();

  fireEvent.click(screen.getByRole('button',{name:'Verlauf öffnen'}));
  await screen.findByRole('heading',{name:'Unterhaltungen'});
  fireEvent.click(await screen.findByRole('button',{name:/Plan für Donnerstag/}));
  await screen.findByRole('button',{name:'Verwerfen'});
  assert.ok(screen.getByText('Hier ist dein Vorschlag.'));

  fireEvent.click(screen.getByRole('button',{name:'Verwerfen'}));
  await waitFor(()=>assert.equal(state.applyCalls.length,1));
  assert.deepEqual(state.applyCalls[0],{messageId:'m1',action:'discard'});
  await screen.findByText('Verworfen',{exact:true});
  assert.equal(screen.queryByRole('button',{name:'Übernehmen'}),null);
  assert.equal(screen.queryByRole('button',{name:'Verwerfen'}),null);
 }finally{cleanup();globalThis.fetch=realFetch;clearToasts();localStorage.clear();sessionStorage.clear()}
});

test('Genauer planen opens the existing AI form and Manuell the manual form',async()=>{
 backend();
 try{
  render(React.createElement(App));
  await login();
  fireEvent.click(screen.getByRole('button',{name:'Genauer planen'}));
  await screen.findByRole('button',{name:'KI-Training erstellen'});
  assert.equal(screen.queryByLabelText('Nachricht an den Co-Trainer'),null);

  fireEvent.click(screen.getByRole('button',{name:'Zurück zur Auswahl'}));
  fireEvent.click(await screen.findByRole('button',{name:'Manuell'}));
  await screen.findByRole('button',{name:'Einheit anlegen'});
 }finally{cleanup();globalThis.fetch=realFetch;clearToasts();localStorage.clear();sessionStorage.clear()}
});

test('with two teams the chat offers a team choice and sends it to chat and suggestions',async()=>{
 const teamA='22222222-2222-4222-8222-222222222222';
 const teamB='33333333-3333-4333-8333-333333333333';
 const {state}=backend({
  teams:[
   {id:teamA,name:'C-Jugend',myRole:'coach'},
   {id:teamB,name:'D-Jugend',myRole:'coach'},
  ],
 });
 try{
  render(React.createElement(App));
  await login();

  const select=await screen.findByRole('combobox',{name:'Mannschaft wählen'});
  assert.match(select.getAttribute('class')||'',/(^|\s)min-h-11(\s|$)/);
  assert.equal(select.value,teamA);
  assert.deepEqual([...select.querySelectorAll('option')].map(option=>option.textContent),['C-Jugend','D-Jugend']);
  await waitFor(()=>assert.ok(state.suggestionCalls.some(path=>path.includes('?teamId='+teamA))));

  const textarea=screen.getByLabelText('Nachricht an den Co-Trainer');
  fireEvent.change(textarea,{target:{value:'Plan für die C-Jugend'}});
  fireEvent.click(screen.getByRole('button',{name:'Senden'}));
  await screen.findByText('Hier ist dein Vorschlag.');
  await waitFor(()=>assert.equal(screen.getByLabelText('Nachricht an den Co-Trainer').disabled,false));
  assert.equal(state.chatCalls.length,1);
  assert.equal(state.chatCalls[0].teamId,teamA);

  fireEvent.change(select,{target:{value:teamB}});
  await waitFor(()=>assert.ok(state.suggestionCalls.some(path=>path.includes('?teamId='+teamB))));
  fireEvent.change(textarea,{target:{value:'Plan für die D-Jugend'}});
  fireEvent.click(screen.getByRole('button',{name:'Senden'}));
  await waitFor(()=>assert.equal(state.chatCalls.length,2));
  assert.equal(state.chatCalls[1].teamId,teamB);
 }finally{cleanup();globalThis.fetch=realFetch;clearToasts();localStorage.clear();sessionStorage.clear()}
});

test('an exercise ideas hint opens the library with its topic as search term',async()=>{
 const {calls:_unused}=backend();
 const routed=globalThis.fetch;
 globalThis.fetch=async(path,options={})=>{
  if(path==='/api/coach/suggestions')return Response.json({hints:[{id:'ideas',kind:'exerciseIdeas',topic:'Passspiel',exercises:[]}]});
  if(path==='/api/exercises')return Response.json({exercises:[{id:'tk-001',title:'Passdreieck',topic:'Passspiel',ageMin:9,ageMax:13,playersMin:6,playersMax:12,duration:20,organization:'Dreieck bilden',materials:'Bälle',scope:'global',version:1}]});
  return routed(path,options);
 };
 try{
  render(React.createElement(App));
  await login();
  fireEvent.click(await screen.findByRole('button',{name:'Übungsideen ansehen'}));
  await screen.findByRole('heading',{name:'Übungsbibliothek'});
  assert.equal(screen.getByLabelText('Übung suchen').value,'Passspiel');
  assert.ok(screen.getByRole('heading',{name:'Passdreieck'}));
 }finally{cleanup();globalThis.fetch=realFetch;clearToasts();localStorage.clear();sessionStorage.clear()}
});
