import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
const dom=new JSDOM('<!doctype html><html><body></body></html>',{url:'https://example.com/'});
for(const name of ['window','document','HTMLElement','HTMLInputElement','HTMLTextAreaElement','HTMLSelectElement','HTMLDivElement','HTMLButtonElement','HTMLFormElement','SVGElement','NodeFilter','NodeList','Text','ShadowRoot','Event','CustomEvent','KeyboardEvent','MouseEvent','PointerEvent','InputEvent','FocusEvent','Element','Node','location','history','localStorage','sessionStorage','MutationObserver','IntersectionObserver','confirm','prompt','ResizeObserver','getComputedStyle','DOMRect','DOMRectReadOnly','requestAnimationFrame','cancelAnimationFrame','CSS'])Object.defineProperty(globalThis,name,{value:dom.window[name],configurable:true,writable:true});
Object.defineProperty(globalThis,'navigator',{value:dom.window.navigator,configurable:true});
Object.defineProperty(globalThis,'getComputedStyle',{value:dom.window.getComputedStyle.bind(dom.window),configurable:true,writable:true});
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const React=(await import('react')).default;
const {render,screen,fireEvent,waitFor,cleanup,within,act}=await import('@testing-library/react');
const {default:Events}=await import('../src/components/Events.jsx');
const {default:Toaster}=await import('../src/components/Toaster.jsx');
const originalFetch=globalThis.fetch;
const workspaceId='11111111-1111-4111-8111-111111111111';
const team={id:'22222222-2222-4222-8222-222222222222',name:'U13',memberCount:3,myRole:'coach'};
const eventId='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

function baseEvent(overrides={}){
 return {
  id:eventId,teamId:team.id,teamName:'U13',kind:'match',title:'Spiel Samstag',
  startsAt:new Date(Date.now()+2*86400000).toISOString(),endsAt:null,meetAt:null,location:'Platz',notes:'',responseDeadline:null,cancelledAt:null,canManage:true,myUserId:'coach-1',myTeamRole:'coach',myResponse:null,
  summary:{accepted:1,declined:0,maybe:0,open:2,total:3},
  roster:[{userId:'p1',name:'Anna',teamRole:'player'},{userId:'p2',name:'Bea',teamRole:'player'},{userId:'p3',name:'Cem',teamRole:'player'},{userId:'coach-1',name:'Trainer',teamRole:'coach'}],
  responses:[{userId:'p1',name:'Anna',status:'accepted',note:''}],
  ...overrides,
 };
}

// Simuliert die Events-API. Offene Spieler und die Erinnerungsantwort sind je
// Test einstellbar; mit deferOpen/deferRemind bleiben Anfragen offen, bis der
// Test sie freigibt.
function backend({event=baseEvent(),openPlayers=[{userId:'p2',name:'Bea',email:null},{userId:'p3',name:'Cem',email:null}],openError=null,remind={sent:2,skipped:[]},remindError=null,deferOpen=false,deferRemind=false}={}){
 const state={event,openPlayers:[...openPlayers],openError,remind,remindError,openCalls:0,remindCalls:[],deferOpen,deferRemind,releaseOpen:null,releaseRemind:null};
 globalThis.fetch=async(path,options={})=>{
  const method=options.method||'GET';
  if(path.startsWith('/api/teams'))return Response.json({role:'trainer',canManage:true,teams:[team]});
  if(path.startsWith('/api/storage'))return Response.json({records:[],nextOffset:null});
  if(path.startsWith('/api/events/open')){
   state.openCalls++;
   const answer=()=>state.openError?Response.json({error:state.openError},{status:503}):Response.json({eventId:state.event.id,openPlayers:state.openPlayers});
   if(state.deferOpen)return new Promise(resolve=>{state.releaseOpen=()=>resolve(answer())});
   return answer();
  }
  if(path.startsWith('/api/events/remind')){
   state.remindCalls.push(JSON.parse(options.body));
   const answer=()=>state.remindError?Response.json({error:state.remindError},{status:503}):Response.json(state.remind);
   if(state.deferRemind)return new Promise(resolve=>{state.releaseRemind=()=>resolve(answer())});
   return answer();
  }
  if(path.startsWith('/api/events')){
   if(method==='GET')return Response.json({role:'trainer',canManage:true,events:[state.event]});
   return Response.json({error:'Unerwartete Aktion im Test.'},{status:400});
  }
  throw Error('Unexpected request: '+path);
 };
 return state;
}

async function openDetail(){
 render(React.createElement(React.Fragment,null,React.createElement(Toaster),React.createElement(Events,{workspaceId})));
 await screen.findByText('Spiel Samstag');
 fireEvent.click(screen.getByText('Spiel Samstag'));
 const dialog=await screen.findByRole('dialog');
 await within(dialog).findByRole('heading',{name:'Noch offen'});
 return dialog;
}

test('trainer sees the open players and reminds exactly them after confirming',async()=>{
 const state=backend();
 try{
  const dialog=await openDetail();
  const list=await within(dialog).findByRole('list',{name:'Offene Spieler'});
  assert.deepEqual(within(list).getAllByRole('listitem').map(item=>item.textContent),['Bea','Cem']);
  assert.ok(within(dialog).getByText('2 offene Spieler'));
  const remind=within(dialog).getByRole('button',{name:'Erinnern'});
  assert.equal(remind.disabled,false);

  // Der Bestätigungsdialog nennt die konkrete Anzahl, bevor etwas gesendet wird.
  fireEvent.click(remind);
  const confirm=await screen.findByRole('dialog',{name:'Erinnerung an 2 offene Spieler senden?'});
  assert.equal(state.remindCalls.length,0);
  fireEvent.click(within(confirm).getByRole('button',{name:'Erinnerung senden'}));
  await waitFor(()=>assert.equal(state.remindCalls.length,1));
  assert.deepEqual(state.remindCalls[0],{eventId});
  await within(dialog).findByText('2 Erinnerungen versendet.');
  assert.equal(screen.queryByRole('dialog',{name:/Erinnerung an/}),null);
 }finally{cleanup();globalThis.fetch=originalFetch}
});

test('cancelling the confirmation dialog sends nothing',async()=>{
 const state=backend();
 try{
  const dialog=await openDetail();
  await within(dialog).findByRole('list',{name:'Offene Spieler'});
  fireEvent.click(within(dialog).getByRole('button',{name:'Erinnern'}));
  const confirm=await screen.findByRole('dialog',{name:'Erinnerung an 2 offene Spieler senden?'});
  fireEvent.click(within(confirm).getByRole('button',{name:'Abbrechen'}));
  await waitFor(()=>assert.equal(screen.queryByRole('dialog',{name:/Erinnerung an/}),null));
  assert.equal(state.remindCalls.length,0);
 }finally{cleanup();globalThis.fetch=originalFetch}
});

test('the button is disabled when nobody is open and the section says so',async()=>{
 backend({openPlayers:[],event:baseEvent({summary:{accepted:3,declined:0,maybe:0,open:0,total:3}})});
 try{
  const dialog=await openDetail();
  await within(dialog).findByText('Alle Spieler haben geantwortet.');
  assert.ok(within(dialog).getByText('0 offene Spieler'));
  assert.equal(within(dialog).getByRole('button',{name:'Erinnern'}).disabled,true);
  assert.equal(within(dialog).queryByRole('list',{name:'Offene Spieler'}),null);
 }finally{cleanup();globalThis.fetch=originalFetch}
});

test('one open player uses the singular wording and reports one reminder',async()=>{
 backend({openPlayers:[{userId:'p3',name:'Cem',email:null}],remind:{sent:1,skipped:[]}});
 try{
  const dialog=await openDetail();
  await within(dialog).findByText('1 offener Spieler');
  fireEvent.click(within(dialog).getByRole('button',{name:'Erinnern'}));
  const confirm=await screen.findByRole('dialog',{name:'Erinnerung an 1 offenen Spieler senden?'});
  fireEvent.click(within(confirm).getByRole('button',{name:'Erinnerung senden'}));
  await within(dialog).findByText('1 Erinnerung versendet.');
 }finally{cleanup();globalThis.fetch=originalFetch}
});

test('a second attempt on the same day reports that some were already reminded',async()=>{
 backend({remind:{sent:0,skipped:[{userId:'p2',name:'Bea'},{userId:'p3',name:'Cem'}]}});
 try{
  const dialog=await openDetail();
  await within(dialog).findByRole('list',{name:'Offene Spieler'});
  fireEvent.click(within(dialog).getByRole('button',{name:'Erinnern'}));
  const confirm=await screen.findByRole('dialog',{name:'Erinnerung an 2 offene Spieler senden?'});
  fireEvent.click(within(confirm).getByRole('button',{name:'Erinnerung senden'}));
  await within(dialog).findByText('0 Erinnerungen versendet. 2 Spieler wurden heute bereits erinnert.');
  // Die offenen Spieler bleiben sichtbar, der Knopf bleibt bedienbar.
  assert.equal(within(dialog).getByRole('button',{name:'Erinnern'}).disabled,false);
 }finally{cleanup();globalThis.fetch=originalFetch}
});

test('a mixed result shows both sent and skipped counts',async()=>{
 backend({remind:{sent:2,skipped:[{userId:'p3',name:'Cem'}]}});
 try{
  const dialog=await openDetail();
  await within(dialog).findByRole('list',{name:'Offene Spieler'});
  fireEvent.click(within(dialog).getByRole('button',{name:'Erinnern'}));
  const confirm=await screen.findByRole('dialog',{name:'Erinnerung an 2 offene Spieler senden?'});
  fireEvent.click(within(confirm).getByRole('button',{name:'Erinnerung senden'}));
  await within(dialog).findByText('2 Erinnerungen versendet. 1 Spieler wurde heute bereits erinnert.');
 }finally{cleanup();globalThis.fetch=originalFetch}
});

test('failed and unreachable recipients are named in the feedback',async()=>{
 backend({remind:{ok:true,sent:1,skipped:[],failed:[{userId:'p2',name:'Bea',reason:'failed'}],unreachable:[{userId:'p3',name:'Cem',reason:'no_email'}]}});
 try{
  const dialog=await openDetail();
  await within(dialog).findByRole('list',{name:'Offene Spieler'});
  fireEvent.click(within(dialog).getByRole('button',{name:'Erinnern'}));
  const confirm=await screen.findByRole('dialog',{name:'Erinnerung an 2 offene Spieler senden?'});
  fireEvent.click(within(confirm).getByRole('button',{name:'Erinnerung senden'}));
  await within(dialog).findByText('1 Erinnerung versendet. 1 Erinnerung konnte nicht versendet werden. 1 Spieler nicht erreichbar (keine E-Mail-Adresse oder Benachrichtigungen ausgeschaltet).');
 }finally{cleanup();globalThis.fetch=originalFetch}
});

test('a reminder without any recipient explains that everyone probably answered',async()=>{
 backend({remind:{ok:true,sent:0,skipped:[],failed:[],unreachable:[]}});
 try{
  const dialog=await openDetail();
  await within(dialog).findByRole('list',{name:'Offene Spieler'});
  fireEvent.click(within(dialog).getByRole('button',{name:'Erinnern'}));
  const confirm=await screen.findByRole('dialog',{name:'Erinnerung an 2 offene Spieler senden?'});
  fireEvent.click(within(confirm).getByRole('button',{name:'Erinnerung senden'}));
  await within(dialog).findByText('0 Erinnerungen versendet. Inzwischen haben vermutlich alle geantwortet.');
 }finally{cleanup();globalThis.fetch=originalFetch}
});

test('repeated clicks while the request runs trigger exactly one reminder',async()=>{
 const state=backend({deferRemind:true});
 try{
  const dialog=await openDetail();
  await within(dialog).findByRole('list',{name:'Offene Spieler'});
  fireEvent.click(within(dialog).getByRole('button',{name:'Erinnern'}));
  const confirm=await screen.findByRole('dialog',{name:'Erinnerung an 2 offene Spieler senden?'});
  const send=within(confirm).getByRole('button',{name:'Erinnerung senden'});
  fireEvent.click(send);
  await waitFor(()=>assert.equal(state.remindCalls.length,1));
  assert.equal(send.disabled,true);
  assert.equal(within(confirm).getByRole('button',{name:'Abbrechen'}).disabled,true);
  fireEvent.click(send);fireEvent.click(send);
  assert.equal(state.remindCalls.length,1);
  await act(async()=>{state.releaseRemind()});
  await within(dialog).findByText('2 Erinnerungen versendet.');
  assert.equal(state.remindCalls.length,1);
 }finally{cleanup();globalThis.fetch=originalFetch}
});

test('open players show a loading state and the retry loads them after an error',async()=>{
 const state=backend({deferOpen:true});
 try{
  render(React.createElement(React.Fragment,null,React.createElement(Toaster),React.createElement(Events,{workspaceId})));
  await screen.findByText('Spiel Samstag');
  fireEvent.click(screen.getByText('Spiel Samstag'));
  const dialog=await screen.findByRole('dialog');
  await within(dialog).findByText('Offene Spieler werden geladen …');
  assert.equal(within(dialog).getByRole('button',{name:'Erinnern'}).disabled,true);
  await act(async()=>{state.releaseOpen()});
  await within(dialog).findByRole('list',{name:'Offene Spieler'});
  assert.equal(within(dialog).getByRole('button',{name:'Erinnern'}).disabled,false);
 }finally{cleanup();globalThis.fetch=originalFetch}
});

test('a failed load shows the error and can be retried',async()=>{
 const state=backend({openError:'Die offenen Spieler konnten nicht geladen werden.'});
 try{
  const dialog=await openDetail();
  await within(dialog).findByText('Die offenen Spieler konnten nicht geladen werden.');
  assert.equal(within(dialog).getByRole('button',{name:'Erinnern'}).disabled,true);
  assert.equal(within(dialog).getByRole('button',{name:'Erneut versuchen'}).disabled,false);
  state.openError=null;
  fireEvent.click(within(dialog).getByRole('button',{name:'Erneut versuchen'}));
  const list=await within(dialog).findByRole('list',{name:'Offene Spieler'});
  assert.equal(within(list).getAllByRole('listitem').length,2);
  assert.equal(state.openCalls,2);
  assert.equal(within(dialog).getByRole('button',{name:'Erinnern'}).disabled,false);
 }finally{cleanup();globalThis.fetch=originalFetch}
});

test('a failed reminder keeps the dialog open with the server message and can be retried',async()=>{
 const state=backend({remindError:'Mailversand ist gerade nicht möglich.'});
 try{
  const dialog=await openDetail();
  await within(dialog).findByRole('list',{name:'Offene Spieler'});
  fireEvent.click(within(dialog).getByRole('button',{name:'Erinnern'}));
  const confirm=await screen.findByRole('dialog',{name:'Erinnerung an 2 offene Spieler senden?'});
  fireEvent.click(within(confirm).getByRole('button',{name:'Erinnerung senden'}));
  await within(confirm).findByRole('alert');
  assert.ok(within(confirm).getByText('Mailversand ist gerade nicht möglich.'));
  const send=within(confirm).getByRole('button',{name:'Erinnerung senden'});
  assert.equal(send.disabled,false);
  assert.equal(state.remindCalls.length,1);
  state.remindError=null;
  fireEvent.click(send);
  await within(dialog).findByText('2 Erinnerungen versendet.');
  assert.equal(state.remindCalls.length,2);
  await waitFor(()=>assert.equal(screen.queryByRole('dialog',{name:/Erinnerung an/}),null));
 }finally{cleanup();globalThis.fetch=originalFetch}
});

test('players see the open list but no reminder button, and cancelled events offer none either',async()=>{
 backend({event:baseEvent({canManage:false,myTeamRole:'player',myUserId:'p2'})});
 try{
  const dialog=await openDetail();
  await within(dialog).findByRole('list',{name:'Offene Spieler'});
  assert.equal(within(dialog).queryByRole('button',{name:'Erinnern'}),null);
 }finally{cleanup();globalThis.fetch=originalFetch}
});

test('a cancelled event shows the open list without a reminder button',async()=>{
 backend({event:baseEvent({cancelledAt:new Date().toISOString()})});
 try{
  const dialog=await openDetail();
  await within(dialog).findByRole('list',{name:'Offene Spieler'});
  assert.equal(within(dialog).queryByRole('button',{name:'Erinnern'}),null);
 }finally{cleanup();globalThis.fetch=originalFetch}
});
