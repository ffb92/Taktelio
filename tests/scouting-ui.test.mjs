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
const {default:Scouting,PRIVACY_TEXT_LEAD,PRIVACY_TEXT_SUB}=await import('../src/components/Scouting.jsx');
const {clearToasts}=await import('../src/lib/toast.js');
const {defaultObservationDate}=await import('../shared/scouting.mjs');
const {addDays}=await import('../shared/events.mjs');
const originalFetch=globalThis.fetch;
const workspaceId='11111111-1111-4111-8111-111111111111';
const teamA='22222222-2222-4222-8222-222222222222';
const teamB='33333333-3333-4333-8333-333333333333';
const today=defaultObservationDate();
const FORBIDDEN='Scouting ist Trainern der Mannschaft und der Vereinsadministration vorbehalten.';

function seed(){
 const yesterday=addDays(today,-1);
 const stamp=date=>date+'T10:00:00.000Z';
 return [
  {id:'obs-1',teamId:teamA,teamName:'C-Jugend',date:today,opponent:'SV Musterbach',note:'Erste Halbzeit: Die Mannschaft hat hoch gepresst.',createdBy:'user-a',createdAt:today+'T10:00:00.000Z',updatedAt:today+'T10:00:00.000Z',deleteAfter:'2027-12-18T10:00:00.000Z'},
  {id:'obs-2',teamId:teamA,teamName:'C-Jugend',date:today,opponent:'FC Beispiel',note:'',createdBy:'user-a',createdAt:today+'T11:00:00.000Z',updatedAt:today+'T11:00:00.000Z',deleteAfter:'2027-12-18T11:00:00.000Z'},
  {id:'obs-3',teamId:teamA,teamName:'C-Jugend',date:yesterday,opponent:'SV Musterbach',note:'Standards schwach, Kompaktheit fehlte.',createdBy:'user-a',createdAt:stamp(yesterday),updatedAt:stamp(yesterday),deleteAfter:'2027-12-17T10:00:00.000Z'},
 ];
}

// Simuliert die Scouting-API mit echtem Zustand: Anlegen, Bearbeiten und
// Löschen wirken auf denselben Bestand, den auch ein erneutes Laden sieht.
function backend({observations=seed(),teams=[{id:teamA,name:'C-Jugend'}],role='trainer',forbidden=false}={}){
 const state={observations:[...observations],teams,role,forbidden,requests:[],posts:[]};
 globalThis.fetch=async(path,options={})=>{
  const method=options.method||'GET';
  if(!String(path).startsWith('/api/scouting/observations'))throw Error('Unexpected request: '+path);
  if(state.forbidden)return Response.json({error:FORBIDDEN},{status:403});
  if(method==='GET'){
   const url=new URL(path,'https://example.com');
   const q=(url.searchParams.get('q')||'').toLowerCase();
   const gegner=(url.searchParams.get('gegner')||'').toLowerCase();
   const offset=Number(url.searchParams.get('offset')||0);
   state.requests.push({q:url.searchParams.get('q'),gegner:url.searchParams.get('gegner'),offset:url.searchParams.get('offset')});
   const matched=state.observations
    .filter(o=>(!q||o.note.toLowerCase().includes(q))&&(!gegner||o.opponent.toLowerCase().includes(gegner)))
    .sort((a,b)=>b.date.localeCompare(a.date)||b.createdAt.localeCompare(a.createdAt));
   const page=matched.slice(offset,offset+50);
   return Response.json({role:state.role,teams:state.teams,observations:page,limit:50,offset,nextOffset:offset+50<matched.length?offset+50:null});
  }
  const body=JSON.parse(options.body);
  state.posts.push(body);
  if(body.action==='create'){
   const now=new Date().toISOString();
   const created={id:'obs-'+(state.observations.length+1),teamId:body.teamId||state.teams[0]?.id||teamA,teamName:state.teams[0]?.name||'C-Jugend',date:body.date,opponent:(body.opponent||'').trim(),note:(body.note||'').trim(),createdBy:'user-a',createdAt:now,updatedAt:now,deleteAfter:'2027-12-18T00:00:00.000Z'};
   state.observations.push(created);
   return Response.json({observation:created});
  }
  if(body.action==='update'){
   const current=state.observations.find(o=>o.id===body.id);
   const updated={...current,date:body.date,opponent:(body.opponent||'').trim(),note:(body.note||'').trim(),updatedAt:new Date(Date.now()+1000).toISOString()};
   state.observations=state.observations.map(o=>o.id===body.id?updated:o);
   return Response.json({observation:updated});
  }
  if(body.action==='delete'){
   state.observations=state.observations.filter(o=>o.id!==body.id);
   return Response.json({ok:true});
  }
  return Response.json({error:'Unbekannte Aktion.'},{status:400});
 };
 return state;
}

function mount(props={}){
 render(React.createElement(Scouting,{workspaceId,...props}));
}

test('list shows observations grouped by day and a new observation with only a date is saved and survives a reload',async()=>{
 const state=backend();
 try{
  mount();
  await screen.findByText('3 Beobachtungen');
  await screen.findByText('Erste Halbzeit: Die Mannschaft hat hoch gepresst.');
  assert.ok(screen.getByText('Kein Freitext'));
  assert.ok(screen.getByText(/Heute · /));
  // Der neueste Eintrag desselben Tages steht oben (zuletzt erfasst).
  const cards=screen.getAllByText(/Halbzeit|Kein Freitext|Kompaktheit/);
  assert.match(cards[0].textContent,/Kein Freitext/);
  fireEvent.click(screen.getByRole('button',{name:'Beobachtung erfassen'}));
  const form=await screen.findByRole('dialog',{name:'Beobachtung erfassen'});
  assert.equal(within(form).getByLabelText(/Datum/).value,today);
  assert.ok(within(form).getByText(PRIVACY_TEXT_LEAD));
  assert.ok(within(form).getByText(PRIVACY_TEXT_SUB));
  assert.ok(within(form).getByText('0 / 1.000 Zeichen'));
  fireEvent.click(within(form).getByRole('button',{name:'Speichern'}));
  await waitFor(()=>assert.equal(state.posts.length,1));
  assert.deepEqual(state.posts[0],{action:'create',date:today,opponent:'',note:''});
  await screen.findByText('Beobachtung gespeichert.');
  await screen.findByText('4 Beobachtungen');
  // Erneutes Laden (Reload) zeigt den gespeicherten Eintrag weiterhin.
  cleanup();
  const reloaded=backend({observations:state.observations});
  mount();
  await screen.findByText('4 Beobachtungen');
  assert.equal(reloaded.posts.length,0);
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('form validates date, note length and opponent length on the client and keeps the privacy hint visible',async()=>{
 const state=backend();
 try{
  mount();
  await screen.findByText('3 Beobachtungen');
  fireEvent.click(screen.getByRole('button',{name:'Beobachtung erfassen'}));
  const form=await screen.findByRole('dialog',{name:'Beobachtung erfassen'});
  const dateInput=within(form).getByLabelText(/Datum/);
  const opponentInput=within(form).getByLabelText(/Gegner/);
  const noteInput=within(form).getByLabelText(/Freitext/);

  fireEvent.change(dateInput,{target:{value:''}});
  fireEvent.click(within(form).getByRole('button',{name:'Speichern'}));
  await within(form).findByText('Bitte ein gültiges Datum angeben (JJJJ-MM-TT).');
  assert.equal(state.posts.length,0);
  assert.ok(within(form).getByText(PRIVACY_TEXT_SUB));

  fireEvent.change(dateInput,{target:{value:today}});
  fireEvent.change(noteInput,{target:{value:'x'.repeat(1001)}});
  assert.ok(within(form).getByText('1.001 / 1.000 Zeichen'));
  fireEvent.click(within(form).getByRole('button',{name:'Speichern'}));
  await within(form).findByText('Freitext: höchstens 1.000 Zeichen.');
  assert.equal(state.posts.length,0);

  fireEvent.change(noteInput,{target:{value:'Kurz'}});
  fireEvent.change(opponentInput,{target:{value:'o'.repeat(121)}});
  fireEvent.click(within(form).getByRole('button',{name:'Speichern'}));
  await within(form).findByText('Gegner: höchstens 120 Zeichen.');
  assert.equal(state.posts.length,0);
  assert.ok(within(form).getByText(PRIVACY_TEXT_LEAD));
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('search debounces from two characters, highlights hits and works together with the opponent filter',async()=>{
 const state=backend();
 try{
  mount();
  await screen.findByText('3 Beobachtungen');
  const search=screen.getByLabelText('Freitext durchsuchen');
  fireEvent.change(search,{target:{value:'E'}});
  await screen.findByText('Suche beginnt ab 2 Zeichen. Noch 1 Zeichen.');
  await waitFor(()=>assert.ok(state.requests.length>=1));
  assert.equal(state.requests.at(-1).q,null);

  fireEvent.change(search,{target:{value:'hoch gepresst'}});
  await waitFor(()=>assert.equal(state.requests.at(-1).q,'hoch gepresst'));
  await waitFor(()=>assert.equal(screen.queryByText('Kein Freitext'),null));
  const mark=await screen.findByText('hoch gepresst',{selector:'mark'});
  assert.ok(mark);
  assert.ok(screen.getByText('1 Treffer'));

  fireEvent.click(screen.getByRole('button',{name:'Suche leeren'}));
  await screen.findByText('3 Beobachtungen');

  fireEvent.change(screen.getByLabelText('Nach Gegner filtern'),{target:{value:'SV Musterbach'}});
  await waitFor(()=>assert.equal(state.requests.at(-1).gegner,'SV Musterbach'));
  await waitFor(()=>assert.ok(screen.getByText('2 Treffer')));
  // Gefiltert nach Gegner bleiben die beiden Beobachtungen mit diesem Gegner,
  // die Beobachtung mit leerem Freitext und anderem Gegner fällt heraus.
  assert.ok(screen.getByText('Erste Halbzeit: Die Mannschaft hat hoch gepresst.'));
  assert.equal(screen.queryByText('Kein Freitext'),null);
  fireEvent.click(screen.getByRole('button',{name:'Filter zurücksetzen'}));
  await screen.findByText('3 Beobachtungen');
  assert.equal(screen.getByLabelText('Nach Gegner filtern').value,'');
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('detail shows full text, edit is prefilled and saves, delete asks for confirmation',async()=>{
 const state=backend();
 try{
  mount();
  await screen.findByText('3 Beobachtungen');
  fireEvent.click(screen.getByText('Erste Halbzeit: Die Mannschaft hat hoch gepresst.'));
  const detail=await screen.findByRole('dialog',{name:/Dezember/});
  assert.ok(within(detail).getByText('SV Musterbach'));
  assert.ok(within(detail).getByText(/Erfasst am /));
  fireEvent.click(within(detail).getByRole('button',{name:'Bearbeiten'}));
  const form=await screen.findByRole('dialog',{name:'Beobachtung bearbeiten'});
  assert.equal(within(form).getByLabelText(/Gegner/).value,'SV Musterbach');
  assert.ok(within(form).getByText(PRIVACY_TEXT_SUB));
  fireEvent.change(within(form).getByLabelText(/Freitext/),{target:{value:'Zweite Halbzeit: Kompaktheit ging verloren.'}});
  fireEvent.click(within(form).getByRole('button',{name:'Änderungen speichern'}));
  await waitFor(()=>assert.equal(state.posts.length,1));
  assert.equal(state.posts[0].action,'update');
  assert.equal(state.posts[0].id,'obs-1');
  assert.equal(state.posts[0].note,'Zweite Halbzeit: Kompaktheit ging verloren.');
  assert.ok(!('teamId' in state.posts[0]));
  const saved=await screen.findByRole('dialog',{name:/Dezember/});
  assert.ok(within(saved).getByText('Zweite Halbzeit: Kompaktheit ging verloren.'));
  assert.ok(screen.getByText('Änderungen gespeichert.'));

  fireEvent.click(within(saved).getByRole('button',{name:'Beobachtung löschen'}));
  const confirm=await screen.findByRole('alertdialog',{name:'Beobachtung löschen?'});
  assert.match(confirm.textContent,/SV Musterbach/);
  assert.equal(state.posts.length,1);
  fireEvent.click(within(confirm).getByRole('button',{name:'Beobachtung löschen'}));
  await waitFor(()=>assert.equal(state.posts.length,2));
  assert.deepEqual(state.posts[1],{action:'delete',id:'obs-1'});
  await screen.findByText('Beobachtung gelöscht.');
  await screen.findByText('2 Beobachtungen');
  assert.equal(screen.queryByText('Zweite Halbzeit: Kompaktheit ging verloren.'),null);
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('cancelling a changed form asks before discarding and keeps the input otherwise',async()=>{
 const state=backend();
 try{
  mount();
  await screen.findByText('3 Beobachtungen');
  fireEvent.click(screen.getByRole('button',{name:'Beobachtung erfassen'}));
  const form=await screen.findByRole('dialog',{name:'Beobachtung erfassen'});
  fireEvent.change(within(form).getByLabelText(/Freitext/),{target:{value:'Angefangen zu tippen'}});
  fireEvent.click(within(form).getByRole('button',{name:'Abbrechen'}));
  const discard=await screen.findByRole('alertdialog',{name:'Eingaben verwerfen?'});
  fireEvent.click(within(discard).getByRole('button',{name:'Weiter bearbeiten'}));
  await waitFor(()=>assert.equal(screen.queryByRole('alertdialog',{name:'Eingaben verwerfen?'}),null));
  assert.equal(within(form).getByLabelText(/Freitext/).value,'Angefangen zu tippen');
  fireEvent.click(within(form).getByRole('button',{name:'Abbrechen'}));
  const again=await screen.findByRole('alertdialog',{name:'Eingaben verwerfen?'});
  fireEvent.click(within(again).getByRole('button',{name:'Eingaben verwerfen'}));
  await waitFor(()=>assert.equal(screen.queryByRole('dialog',{name:'Beobachtung erfassen'}),null));
  assert.equal(state.posts.length,0);
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('a missing scouting right shows the reason instead of an empty list with a create button',async()=>{
 backend({forbidden:true});
 try{
  mount();
  await screen.findByText(FORBIDDEN);
  assert.equal(screen.queryByRole('button',{name:/Beobachtung erfassen/}),null);
  assert.equal(screen.queryByLabelText('Freitext durchsuchen'),null);
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('more than one team adds a team select only in the form and sends the chosen team',async()=>{
 const state=backend({teams:[{id:teamA,name:'C-Jugend'},{id:teamB,name:'D-Jugend'}]});
 try{
  mount();
  await screen.findByText('3 Beobachtungen');
  fireEvent.click(screen.getByRole('button',{name:'Beobachtung erfassen'}));
  const form=await screen.findByRole('dialog',{name:'Beobachtung erfassen'});
  const select=within(form).getByLabelText('Mannschaft');
  fireEvent.click(within(form).getByRole('button',{name:'Speichern'}));
  await within(form).findByText('Bitte eine Mannschaft wählen.');
  assert.equal(state.posts.length,0);
  fireEvent.change(select,{target:{value:teamB}});
  fireEvent.click(within(form).getByRole('button',{name:'Speichern'}));
  await waitFor(()=>assert.equal(state.posts.length,1));
  assert.equal(state.posts[0].teamId,teamB);
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('an unreleased scouting module shows a calm notice instead of database codes',async()=>{
 try{
  globalThis.fetch=async()=>Response.json({error:'Scouting ist noch nicht freigeschaltet.',code:'unavailable'},{status:503});
  mount();
  await screen.findByText('Scouting ist noch nicht freigeschaltet.');
  assert.ok(screen.getByText('Sobald das Modul freigegeben ist, erscheinen hier die Beobachtungen.'));
  assert.equal(screen.queryByRole('button',{name:'Erneut versuchen'}),null);
  assert.equal(screen.queryByText(/Die Beobachtungen konnten nicht geladen werden/),null);
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});
