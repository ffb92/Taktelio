import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
const dom=new JSDOM('<!doctype html><html><body></body></html>',{url:'https://example.com/'});
for(const name of ['window','document','HTMLElement','HTMLInputElement','HTMLTextAreaElement','HTMLSelectElement','HTMLDivElement','HTMLButtonElement','HTMLFormElement','SVGElement','NodeFilter','NodeList','Text','ShadowRoot','Event','CustomEvent','KeyboardEvent','MouseEvent','PointerEvent','InputEvent','FocusEvent','Element','Node','location','history','localStorage','sessionStorage','MutationObserver','IntersectionObserver','confirm','prompt','ResizeObserver','getComputedStyle','DOMRect','DOMRectReadOnly','requestAnimationFrame','cancelAnimationFrame','CSS'])Object.defineProperty(globalThis,name,{value:dom.window[name],configurable:true,writable:true});
Object.defineProperty(globalThis,'navigator',{value:dom.window.navigator,configurable:true});
Object.defineProperty(globalThis,'getComputedStyle',{value:dom.window.getComputedStyle.bind(dom.window),configurable:true,writable:true});
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const React=(await import('react')).default;
const {render,screen,fireEvent,waitFor,cleanup,within}=await import('@testing-library/react');
const {default:Events}=await import('../src/components/Events.jsx');
const {default:App}=await import('../src/App.jsx');
const {default:Toaster}=await import('../src/components/Toaster.jsx');
const {clearToasts}=await import('../src/lib/toast.js');
const realFetch=globalThis.fetch;

const workspaceId='11111111-1111-4111-8111-111111111111';
const team={id:'22222222-2222-4222-8222-222222222222',name:'U13',memberCount:2,myRole:'coach'};
const eventId='44444444-4444-4444-8444-444444444444';
const title='Abschlusstraining';
function makeEvent(overrides={}){
 return {id:eventId,teamId:team.id,teamName:'U13',kind:'training',title,startsAt:new Date(Date.now()+3*86400000).toISOString(),endsAt:null,meetAt:null,location:'Sportplatz',notes:'',responseDeadline:null,cancelledAt:null,canManage:true,myUserId:'trainer-1',myTeamRole:'coach',myResponse:null,summary:{accepted:0,declined:0,maybe:0,open:2,total:2},roster:[{userId:'trainer-1',name:'Trainer',teamRole:'coach'},{userId:'p1',name:'Pia',teamRole:'player'}],responses:[],...overrides};
}
// Simuliert die Termin-API. `attendance` ist die Antwort für /api/events/attendance.
function backend({events=[],attendance=null}={}){
 const state={events,calls:[]};
 globalThis.fetch=async(path,options={})=>{
  const url=new URL(path,'https://example.com'),method=options.method||'GET';
  state.calls.push(url.pathname+url.search);
  if(url.pathname==='/api/teams')return Response.json({role:'trainer',canManage:true,teams:[team]});
  if(url.pathname==='/api/storage')return Response.json({records:[],nextOffset:null});
  if(url.pathname==='/api/tactics/boards'&&method==='GET')return Response.json({boards:[]});
  if(url.pathname==='/api/tactics/lineups'&&method==='GET')return Response.json({lineups:[]});
  if(url.pathname==='/api/events/open')return Response.json({eventId:url.searchParams.get('eventId'),openPlayers:[]});
  if(url.pathname==='/api/events/attendance')return attendance?Response.json({event:attendance}):Response.json({error:'Termin nicht gefunden.'},{status:404});
  if(url.pathname==='/api/events')return Response.json({role:'trainer',canManage:true,events:state.events});
  throw Error('Unerwartete Anfrage: '+path);
 };
 return state;
}
async function mountEvents(props){
 const tree=React.createElement(React.Fragment,null,React.createElement(Toaster),React.createElement(Events,{workspaceId,...props}));
 render(tree);
 await screen.findByRole('heading',{name:'Termine und Anwesenheit'});
}

test('ein Antwortlink auf einen Termin der Liste öffnet den Termin',async()=>{
 const state=backend({events:[makeEvent()]});
 const handled=[];
 try{
  await mountEvents({initialEventId:eventId,onInitialEventHandled:()=>handled.push(1)});
  const dialog=await screen.findByRole('dialog');
  assert.ok(within(dialog).getByText(title));
  // Der Termin steht in der Liste, also kein Einzelabruf.
  assert.equal(state.calls.some(call=>call.startsWith('/api/events/attendance')),false);
  await waitFor(()=>assert.equal(handled.length,1));
 }finally{cleanup();clearToasts();globalThis.fetch=realFetch}
});

test('ein Antwortlink auf einen Termin außerhalb der Liste lädt den Termin einzeln',async()=>{
 const state=backend({events:[],attendance:makeEvent({id:eventId,title:'Pokalspiel'})});
 const handled=[];
 try{
  await mountEvents({initialEventId:eventId,onInitialEventHandled:()=>handled.push(1)});
  const dialog=await screen.findByRole('dialog');
  assert.ok(within(dialog).getByText('Pokalspiel'));
  assert.deepEqual(state.calls.filter(call=>call.startsWith('/api/events/attendance')),['/api/events/attendance?eventId='+eventId]);
  await waitFor(()=>assert.equal(handled.length,1));
 }finally{cleanup();clearToasts();globalThis.fetch=realFetch}
});

test('ein Antwortlink auf einen gelöschten Termin öffnet nichts und meldet sich',async()=>{
 backend({});
 const handled=[];
 try{
  await mountEvents({initialEventId:eventId,onInitialEventHandled:()=>handled.push(1)});
  await screen.findByText('Der Termin aus dem Link ist nicht mehr verfügbar.');
  assert.equal(screen.queryByRole('dialog'),null);
  await waitFor(()=>assert.equal(handled.length,1));
 }finally{cleanup();clearToasts();globalThis.fetch=realFetch}
});

test('der Link /app?event=<id> öffnet den Termin nach der Anmeldung',async()=>{
 let authenticated=false;
 const calls=[];
 history.replaceState(null,'','/app?event='+eventId);
 sessionStorage.clear();
 try{
  globalThis.fetch=async(path,options={})=>{
   const url=new URL(path,'https://example.com');
   calls.push(url.pathname+url.search);
   if(url.pathname==='/api/auth/refresh')return Response.json({error:'Bitte anmelden'},{status:authenticated?200:401});
   if(url.pathname==='/api/auth/me')return Response.json(authenticated?{user:{id:'trainer-1',email:'trainer@example.com',profile:{firstName:'Benni',lastName:'Westphal'}}}:{user:null},{status:authenticated?200:401});
   if(url.pathname==='/api/auth/login'){authenticated=true;return Response.json({ok:true})}
   if(url.pathname==='/api/workspaces')return Response.json({workspaces:[{id:workspaceId,name:'Verein A',role:'trainer'}]});
   if(url.pathname==='/api/status')return Response.json({ready:false,message:'KI-Zugang noch nicht eingerichtet.'});
   if(url.pathname==='/api/exercises')return Response.json({exercises:[]});
   if(url.pathname.startsWith('/api/plan'))return Response.json({plans:[],entries:[]});
   if(url.pathname==='/api/teams')return Response.json({role:'trainer',canManage:true,teams:[team]});
   if(url.pathname==='/api/storage')return Response.json({records:[],nextOffset:null});
   if(url.pathname==='/api/tactics/boards')return Response.json({boards:[]});
   if(url.pathname==='/api/tactics/lineups')return Response.json({lineups:[]});
   if(url.pathname==='/api/events/open')return Response.json({eventId:url.searchParams.get('eventId'),openPlayers:[]});
   if(url.pathname==='/api/events/attendance')return Response.json({error:'Termin nicht gefunden.'},{status:404});
   if(url.pathname==='/api/events')return Response.json({role:'trainer',canManage:true,events:[makeEvent()]});
   throw Error('Unerwartete Anfrage: '+path);
  };
  render(React.createElement(React.Fragment,null,React.createElement(Toaster),React.createElement(App)));
  await screen.findByRole('button',{name:'Anmelden',exact:true});
  // Der Parameter ist aus der Adresse verschwunden und bleibt nur in der Sitzung.
  assert.equal(location.search,'');
  assert.equal(sessionStorage.getItem('taktelio-open-event'),eventId);
  fireEvent.change(screen.getByLabelText('E-Mail'),{target:{value:'trainer@example.com'}});
  fireEvent.change(screen.getByLabelText('Passwort'),{target:{value:'test-password'}});
  fireEvent.submit(screen.getByLabelText('Passwort').closest('form'));
  await screen.findByRole('heading',{name:'Termine und Anwesenheit'});
  const dialog=await screen.findByRole('dialog');
  assert.ok(within(dialog).getByText(title));
  await waitFor(()=>assert.equal(sessionStorage.getItem('taktelio-open-event'),null));
 }finally{cleanup();clearToasts();globalThis.fetch=realFetch;history.replaceState(null,'','/');sessionStorage.clear()}
});
