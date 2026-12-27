import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
const dom=new JSDOM('<!doctype html><html><body></body></html>',{url:'https://example.com/'});
for(const name of ['window','document','HTMLElement','HTMLInputElement','HTMLTextAreaElement','HTMLSelectElement','HTMLDivElement','HTMLButtonElement','HTMLFormElement','SVGElement','NodeFilter','NodeList','Text','ShadowRoot','Event','CustomEvent','KeyboardEvent','MouseEvent','PointerEvent','InputEvent','FocusEvent','Element','Node','location','history','localStorage','sessionStorage','MutationObserver','IntersectionObserver','ResizeObserver','getComputedStyle','DOMRect','DOMRectReadOnly','requestAnimationFrame','cancelAnimationFrame','CSS'])Object.defineProperty(globalThis,name,{value:dom.window[name],configurable:true,writable:true});
Object.defineProperty(globalThis,'navigator',{value:dom.window.navigator,configurable:true});
Object.defineProperty(globalThis,'getComputedStyle',{value:dom.window.getComputedStyle.bind(dom.window),configurable:true,writable:true});
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const React=(await import('react')).default;
const {render,screen,fireEvent,waitFor,cleanup,within,act}=await import('@testing-library/react');
const {default:Scouting}=await import('../src/components/Scouting.jsx');
const {default:Toaster}=await import('../src/components/Toaster.jsx');
const {clearToasts}=await import('../src/lib/toast.js');
const {defaultScoutingDate,SCOUTING_NOTE_MAX,SCOUTING_QUERY_MAX}=await import('../shared/scouting.mjs');
const {addDays}=await import('../shared/events.mjs');
const originalFetch=globalThis.fetch;
const originalPrint=dom.window.print;
const workspaceId='11111111-1111-4111-8111-111111111111';
const teamA='22222222-2222-4222-8222-222222222222';
const teamB='33333333-3333-4333-8333-333333333333';
const playerOwnId='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const playerSharedId='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const playerForeignId='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const noteIds=['55555555-5555-4555-8555-555555555551','55555555-5555-4555-8555-555555555552','55555555-5555-4555-8555-555555555553'];
const today=defaultScoutingDate();
const yesterday=addDays(today,-1);
const FORBIDDEN='Dieser Bereich ist Trainern vorbehalten.';
const SHARED_HINT='Dieser Spieler ist für deine Mannschaft geteilt. Ändern kann ihn nur der Ersteller.';
const PRIVATE_HINT='Dieser Spieler ist privat. Ändern kann ihn nur der Ersteller.';
const TEAMS=[
 {id:teamA,name:'C-Jugend',memberCount:3,myRole:'coach'},
 {id:teamB,name:'D-Jugend',memberCount:2,myRole:null},
];
const FIELD_LABELS=[/^Name/,'Geburtsjahr','Position','Fuß','Größe in cm','Aktueller Verein','Mannschaft/Altersklasse','Telefon','E-Mail','Social Media','Status','Bewertung','Quelle','Teilen mit'];

function seed(){
 const stamp='2026-12-26T10:00:00.000Z';
 return [
  {
   id:playerOwnId,name:'Max Muster',birthYear:2010,position:'Stürmer',foot:'right',heightCm:165,
   currentClub:'SV Musterbach',currentTeam:'C1',phone:'0160 123456',email:'max@example.org',socialMedia:'instagram.com/max',
   status:'watching',rating:4,source:'Turnier in Musterstadt',sharedTeamId:null,sharedTeamName:null,isOwner:true,
   createdBy:'user-a',createdAt:stamp,updatedAt:stamp,
   notes:[
    {id:noteIds[0],playerId:playerOwnId,date:today,opponent:'TSV Nachbar',note:'Hallenteam, schnell im Umschalten',createdBy:'user-a',createdAt:stamp,updatedAt:stamp},
    {id:noteIds[1],playerId:playerOwnId,date:yesterday,opponent:'',note:'Technisch stark, beidfüßig',createdBy:'user-a',createdAt:'2026-12-25T10:00:00.000Z',updatedAt:'2026-12-25T10:00:00.000Z'},
   ],
  },
  {
   id:playerSharedId,name:'Lena Beispiel',birthYear:2009,position:'Torwart',foot:'both',heightCm:null,
   currentClub:'FC Beispiel',currentTeam:'',phone:'',email:'',socialMedia:'',
   status:'contact',rating:3,source:'',sharedTeamId:teamA,sharedTeamName:'C-Jugend',isOwner:false,
   createdBy:'user-b',createdAt:stamp,updatedAt:stamp,
   notes:[{id:noteIds[2],playerId:playerSharedId,date:today,opponent:'FC Beispiel',note:'Sicher in der Luft',createdBy:'user-b',createdAt:stamp,updatedAt:stamp}],
  },
  {
   id:playerForeignId,name:'Tom Fremd',birthYear:null,position:'',foot:'',heightCm:null,
   currentClub:'',currentTeam:'',phone:'',email:'',socialMedia:'',
   status:'new',rating:null,source:'',sharedTeamId:null,sharedTeamName:null,isOwner:false,
   createdBy:'user-c',createdAt:stamp,updatedAt:stamp,notes:[],
  },
 ];
}

// Simuliert Spieler- und Notiz-API mit echtem Zustand: Anlegen, Bearbeiten und
// Löschen wirken auf denselben Bestand, den auch ein erneutes Laden sieht.
function backend({players=seed(),teams=TEAMS,role='trainer',forbidden=false,listError=false,deferDetail=false}={}){
 const state={players:players.map(player=>({...player,notes:[...(player.notes||[])]})),teams,role,forbidden,listError,deferDetail,releaseDetail:null,requests:[],writes:[],teamsCalls:0,lastNote:null,noteSeq:1};
 globalThis.fetch=async(path,options={})=>{
  const method=options.method||'GET';
  const url=new URL(String(path),'https://example.com');
  if(url.pathname==='/api/teams'){
   state.teamsCalls++;
   return Response.json({role:state.role,canManage:true,teams:state.teams});
  }
  if(state.forbidden)return Response.json({error:FORBIDDEN},{status:403});
  const body=options.body?JSON.parse(options.body):{};
  if(url.pathname==='/api/scouting/players'){
   if(method==='GET'){
    const id=url.searchParams.get('id');
    state.requests.push({method,path:url.pathname,id,q:url.searchParams.get('q'),status:url.searchParams.get('status')});
    if(id){
     const found=state.players.find(player=>player.id===id);
     const answer=()=>{
      if(!found)return Response.json({error:'Spieler nicht gefunden.'},{status:404});
      const notes=[...found.notes].sort((a,b)=>b.date.localeCompare(a.date)||b.createdAt.localeCompare(a.createdAt));
      return Response.json({player:{...found,notes}});
     };
     if(state.deferDetail)return new Promise(resolve=>{state.releaseDetail=()=>{state.releaseDetail=null;resolve(answer())}});
     return answer();
    }
    if(state.listError)throw new TypeError('Failed to fetch');
    const q=(url.searchParams.get('q')||'').toLocaleLowerCase('de-DE');
    const status=url.searchParams.get('status')||'';
    const hits=player=>['name','currentClub','position','currentTeam'].some(key=>typeof player[key]==='string'&&player[key].toLocaleLowerCase('de-DE').includes(q));
    const list=state.players
     .filter(player=>(!q||hits(player))&&(!status||player.status===status))
     .map(player=>({id:player.id,name:player.name,birthYear:player.birthYear,position:player.position,currentClub:player.currentClub,currentTeam:player.currentTeam,status:player.status,rating:player.rating,sharedTeamId:player.sharedTeamId,sharedTeamName:player.sharedTeamName,isOwner:player.isOwner,updatedAt:player.updatedAt}));
    return Response.json({players:list});
   }
   if(method==='POST'||method==='PUT'){
    state.writes.push({method,path:url.pathname,id:method==='PUT'?body.id:null,body});
    const team=state.teams.find(entry=>entry.id===body.sharedTeamId);
    const now=new Date().toISOString();
    if(method==='POST'){
     const created={...body,id:'dddddddd-dddd-4ddd-8ddd-dddddddddddd',sharedTeamName:team?.name??null,isOwner:true,createdBy:'user-a',createdAt:now,updatedAt:now,notes:[]};
     state.players.push(created);
     return Response.json({player:created});
    }
    const current=state.players.find(player=>player.id===body.id);
    const updated={...current,...body,sharedTeamName:team?.name??null,updatedAt:now};
    state.players=state.players.map(player=>player.id===body.id?updated:player);
    return Response.json({player:updated});
   }
   if(method==='DELETE'){
    const id=url.searchParams.get('id');
    state.writes.push({method,path:url.pathname,id,body:null});
    state.players=state.players.filter(player=>player.id!==id);
    return Response.json({ok:true});
   }
  }
  if(url.pathname==='/api/scouting/notes'){
   if(method==='POST'){
    state.writes.push({method,path:url.pathname,id:null,body});
    const player=state.players.find(entry=>entry.id===body.playerId);
    const now=new Date().toISOString();
    const note={id:'eeeeeeee-eeee-4eee-8eee-'+String(state.noteSeq++).padStart(12,'0'),playerId:body.playerId,date:body.date||today,opponent:body.opponent||'',note:body.note||'',createdBy:'user-a',createdAt:now,updatedAt:now};
    if(player)player.notes.push(note);
    state.lastNote=note;
    return Response.json({note});
   }
   if(method==='PUT'){
    state.writes.push({method,path:url.pathname,id:body.id,body});
    let updated=null;
    for(const player of state.players){
     const current=player.notes.find(note=>note.id===body.id);
     if(current){
      updated={...current,...body,updatedAt:new Date().toISOString()};
      player.notes=player.notes.map(note=>note.id===body.id?updated:note);
      state.lastNote=updated;
     }
    }
    if(!updated)return Response.json({error:'Notiz nicht gefunden.'},{status:404});
    return Response.json({note:updated});
   }
   if(method==='DELETE'){
    const id=url.searchParams.get('id');
    state.writes.push({method,path:url.pathname,id,body:null});
    for(const player of state.players)player.notes=player.notes.filter(note=>note.id!==id);
    return Response.json({ok:true});
   }
  }
  throw Error('Unexpected request: '+path);
 };
 return state;
}

function mount(props={}){
 render(React.createElement(React.Fragment,null,
  React.createElement(Toaster),
  React.createElement(Scouting,{workspaceId,...props})));
}

const listRequests=state=>state.requests.filter(entry=>entry.id===null);

test('list loads players and teams, shows cards with status, rating and shared flag, search and status filter send their values',async()=>{
 const state=backend();
 try{
  mount();
  await screen.findByText('3 Spieler');
  assert.equal(state.teamsCalls,1);
  const own=await screen.findByRole('button',{name:/Max Muster/});
  assert.match(own.textContent,/Stürmer · SV Musterbach/);
  assert.match(own.textContent,/Beobachten/);
  assert.equal(within(own).getByLabelText('Bewertung: 4 von 5').textContent,'★★★★');
  assert.equal(within(own).queryByText('Geteilt'),null);
  const shared=await screen.findByRole('button',{name:/Lena Beispiel/});
  assert.match(shared.textContent,/Torwart · FC Beispiel/);
  assert.match(shared.textContent,/Kontakt/);
  assert.equal(within(shared).getByLabelText('Bewertung: 3 von 5').textContent,'★★★');
  assert.equal(within(shared).getByText('Geteilt').textContent,'Geteilt');
  const foreign=screen.getByRole('button',{name:/Tom Fremd/});
  assert.equal(within(foreign).queryByText('Geteilt'),null);
  assert.equal(screen.getAllByText('Geteilt').length,1);

  const search=screen.getByLabelText('Name, Verein, Position durchsuchen');
  assert.equal(search.getAttribute('placeholder'),'Name, Verein, Position durchsuchen');
  fireEvent.change(search,{target:{value:'Beispiel'}});
  await waitFor(()=>assert.equal(listRequests(state).at(-1).q,'Beispiel'));
  await screen.findByText('1 Treffer');
  await waitFor(()=>assert.equal(screen.queryByRole('button',{name:/Max Muster/}),null));
  assert.ok(screen.getByRole('button',{name:/Lena Beispiel/}));
  fireEvent.click(screen.getByRole('button',{name:'Filter zurücksetzen'}));
  await screen.findByText('3 Spieler');
  assert.equal(screen.getByLabelText('Name, Verein, Position durchsuchen').value,'');

  fireEvent.change(screen.getByLabelText('Nach Status filtern'),{target:{value:'contact'}});
  await waitFor(()=>assert.equal(listRequests(state).at(-1).status,'contact'));
  await screen.findByText('1 Treffer');
  assert.ok(screen.getByRole('button',{name:/Lena Beispiel/}));
  assert.equal(screen.queryByRole('button',{name:/Max Muster/}),null);
  fireEvent.click(screen.getByRole('button',{name:'Filter zurücksetzen'}));
  await screen.findByText('3 Spieler');
  assert.equal(screen.getByLabelText('Nach Status filtern').value,'');
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('a shared foreign player can be read but not changed, a foreign private player shows the private hint and no shared flag',async()=>{
 backend();
 try{
  mount();
  await screen.findByText('3 Spieler');
  fireEvent.click(screen.getByRole('button',{name:/Lena Beispiel/}));
  const shared=await screen.findByRole('dialog',{name:'Lena Beispiel'});
  assert.ok(within(shared).getByText(SHARED_HINT));
  assert.ok(within(shared).getByText('Sicher in der Luft'));
  assert.ok(within(shared).getByText('Geteilt'));
  assert.equal(within(shared).queryByRole('button',{name:'Bearbeiten'}),null);
  assert.equal(within(shared).queryByRole('button',{name:'Löschen'}),null);
  assert.equal(within(shared).queryByRole('button',{name:'Notiz hinzufügen'}),null);
  assert.equal(within(shared).queryByRole('button',{name:'Notiz bearbeiten'}),null);
  assert.equal(within(shared).queryByRole('button',{name:'Notiz löschen'}),null);
  fireEvent.click(within(shared).getByRole('button',{name:'Schließen'}));
  await waitFor(()=>assert.equal(screen.queryByRole('dialog',{name:'Lena Beispiel'}),null));

  fireEvent.click(screen.getByRole('button',{name:/Tom Fremd/}));
  const foreign=await screen.findByRole('dialog',{name:'Tom Fremd'});
  assert.ok(within(foreign).getByText(PRIVATE_HINT));
  assert.equal(within(foreign).queryByText('Geteilt'),null);
  assert.equal(within(foreign).queryByRole('button',{name:'Bearbeiten'}),null);
  assert.equal(within(foreign).queryByRole('button',{name:'Löschen'}),null);
  assert.equal(within(foreign).queryByRole('button',{name:'Notiz hinzufügen'}),null);
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('a new player form shows every field, validates the name and posts the full normalized player',async()=>{
 const state=backend();
 try{
  mount();
  await screen.findByText('3 Spieler');
  fireEvent.click(screen.getByRole('button',{name:'Neuer Spieler'}));
  let form=await screen.findByRole('dialog',{name:'Neuer Spieler'});
  for(const label of FIELD_LABELS)assert.ok(within(form).getByLabelText(label),String(label));
  assert.deepEqual([...within(form).getByLabelText('Teilen mit').options].map(option=>option.textContent),['Nur ich','C-Jugend']);
  assert.deepEqual([...within(form).getByLabelText('Status').options].map(option=>option.textContent),['Neu','Beobachten','Kontakt','Probetraining','Zugesagt','Abgesagt']);
  assert.deepEqual([...within(form).getByLabelText('Bewertung').options].map(option=>option.textContent),['Keine Bewertung','1','2','3','4','5']);

  fireEvent.click(within(form).getByRole('button',{name:'Speichern'}));
  await within(form).findByText('Bitte einen Namen mit höchstens 120 Zeichen angeben.');
  assert.equal(state.writes.length,0);

  fireEvent.change(within(form).getByLabelText(/^Name/),{target:{value:'Nele Neu'}});
  fireEvent.change(within(form).getByLabelText('Geburtsjahr'),{target:{value:'2011'}});
  fireEvent.change(within(form).getByLabelText('Position'),{target:{value:'Mittelfeld'}});
  fireEvent.change(within(form).getByLabelText('Fuß'),{target:{value:'left'}});
  fireEvent.change(within(form).getByLabelText('Größe in cm'),{target:{value:'158'}});
  fireEvent.change(within(form).getByLabelText('Aktueller Verein'),{target:{value:'FC Beispiel'}});
  fireEvent.change(within(form).getByLabelText('Mannschaft/Altersklasse'),{target:{value:'B2'}});
  fireEvent.change(within(form).getByLabelText('Telefon'),{target:{value:'0123 456'}});
  fireEvent.change(within(form).getByLabelText('E-Mail'),{target:{value:'nele@example.org'}});
  fireEvent.change(within(form).getByLabelText('Social Media'),{target:{value:'instagram.com/nele'}});
  fireEvent.change(within(form).getByLabelText('Status'),{target:{value:'trial'}});
  fireEvent.change(within(form).getByLabelText('Bewertung'),{target:{value:'4'}});
  fireEvent.change(within(form).getByLabelText('Quelle'),{target:{value:'Turnier'}});
  fireEvent.change(within(form).getByLabelText('Teilen mit'),{target:{value:teamA}});
  fireEvent.click(within(form).getByRole('button',{name:'Speichern'}));
  await waitFor(()=>assert.equal(state.writes.length,1));
  assert.deepEqual(state.writes[0],{method:'POST',path:'/api/scouting/players',id:null,body:{
   name:'Nele Neu',birthYear:2011,position:'Mittelfeld',foot:'left',heightCm:158,currentClub:'FC Beispiel',currentTeam:'B2',
   phone:'0123 456',email:'nele@example.org',socialMedia:'instagram.com/nele',status:'trial',rating:4,source:'Turnier',sharedTeamId:teamA,
  }});
  await screen.findByText('Spieler gespeichert.');
  await screen.findByText('4 Spieler');
  await waitFor(()=>assert.equal(screen.queryByRole('dialog',{name:'Neuer Spieler'}),null));
  assert.ok(screen.getByRole('button',{name:/Nele Neu/}));

  // Ohne Zahlenangaben und ohne Teilung gehen null-Werte hinaus.
  clearToasts();
  fireEvent.click(screen.getByRole('button',{name:'Neuer Spieler'}));
  form=await screen.findByRole('dialog',{name:'Neuer Spieler'});
  fireEvent.change(within(form).getByLabelText(/^Name/),{target:{value:'Ohne Angaben'}});
  fireEvent.click(within(form).getByRole('button',{name:'Speichern'}));
  await waitFor(()=>assert.equal(state.writes.length,2));
  assert.deepEqual(state.writes[1].body,{
   name:'Ohne Angaben',birthYear:null,position:'',foot:'',heightCm:null,currentClub:'',currentTeam:'',
   phone:'',email:'',socialMedia:'',status:'new',rating:null,source:'',sharedTeamId:null,
  });
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('editing sends PUT with id and all fields, deleting asks and removes the player with its notes',async()=>{
 const state=backend();
 try{
  mount();
  await screen.findByText('3 Spieler');
  fireEvent.click(screen.getByRole('button',{name:/Max Muster/}));
  const detail=await screen.findByRole('dialog',{name:'Max Muster'});
  assert.ok(within(detail).getByText('165 cm'));
  assert.ok(within(detail).getByText('Rechts'));
  assert.ok(within(detail).getByText('Turnier in Musterstadt'));
  fireEvent.click(within(detail).getByRole('button',{name:'Bearbeiten'}));
  const form=await screen.findByRole('dialog',{name:'Spieler bearbeiten'});
  assert.equal(within(form).getByLabelText(/^Name/).value,'Max Muster');
  assert.equal(within(form).getByLabelText('Geburtsjahr').value,'2010');
  assert.equal(within(form).getByLabelText('Status').value,'watching');
  assert.equal(within(form).getByLabelText('Bewertung').value,'4');
  assert.equal(within(form).getByLabelText('Teilen mit').value,'');
  fireEvent.change(within(form).getByLabelText(/^Name/),{target:{value:'Max Muster II'}});
  fireEvent.change(within(form).getByLabelText('Bewertung'),{target:{value:'5'}});
  fireEvent.click(within(form).getByRole('button',{name:'Änderungen speichern'}));
  await waitFor(()=>assert.equal(state.writes.length,1));
  assert.deepEqual(state.writes[0],{method:'PUT',path:'/api/scouting/players',id:playerOwnId,body:{
   id:playerOwnId,name:'Max Muster II',birthYear:2010,position:'Stürmer',foot:'right',heightCm:165,currentClub:'SV Musterbach',currentTeam:'C1',
   phone:'0160 123456',email:'max@example.org',socialMedia:'instagram.com/max',status:'watching',rating:5,source:'Turnier in Musterstadt',sharedTeamId:null,
  }});
  await screen.findByText('Änderungen gespeichert.');
  const updated=await screen.findByRole('dialog',{name:'Max Muster II'});
  await waitFor(()=>assert.equal(screen.queryByRole('dialog',{name:'Spieler bearbeiten'}),null));
  assert.equal(within(updated).getAllByText('Max Muster II').length,2);
  assert.ok(within(updated).getByLabelText('Bewertung: 5 von 5'));
  clearToasts();

  fireEvent.click(within(updated).getByRole('button',{name:'Löschen'}));
  const confirm=await screen.findByRole('alertdialog',{name:'Spieler löschen?'});
  assert.match(confirm.textContent,/Notizen/);
  assert.equal(state.writes.length,1);
  fireEvent.click(within(confirm).getByRole('button',{name:'Behalten'}));
  await waitFor(()=>assert.equal(screen.queryByRole('alertdialog',{name:'Spieler löschen?'}),null));
  assert.equal(state.writes.length,1);
  const stillThere=await screen.findByRole('dialog',{name:'Max Muster II'});

  fireEvent.click(within(stillThere).getByRole('button',{name:'Löschen'}));
  const confirmAgain=await screen.findByRole('alertdialog',{name:'Spieler löschen?'});
  fireEvent.click(within(confirmAgain).getByRole('button',{name:'Spieler löschen'}));
  await waitFor(()=>assert.equal(state.writes.length,2));
  assert.deepEqual(state.writes[1],{method:'DELETE',path:'/api/scouting/players',id:playerOwnId,body:null});
  await screen.findByText('Spieler gelöscht.');
  await screen.findByText('2 Spieler');
  await waitFor(()=>assert.equal(screen.queryByRole('dialog',{name:'Max Muster II'}),null));
  assert.equal(screen.queryByRole('button',{name:/Max Muster II/}),null);
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('notes are listed newest first, validated on the client, created, edited and deleted through the API',async()=>{
 const state=backend();
 try{
  mount();
  await screen.findByText('3 Spieler');
  fireEvent.click(screen.getByRole('button',{name:/Max Muster/}));
  let detail=await screen.findByRole('dialog',{name:'Max Muster'});
  const noteTexts=within(detail).getAllByText(/Hallenteam|Technisch stark/).map(node=>node.textContent);
  assert.deepEqual(noteTexts,['Hallenteam, schnell im Umschalten','Technisch stark, beidfüßig']);
  assert.ok(within(detail).getByText(/Heute · /));
  assert.ok(within(detail).getByText(/Gestern · /));
  assert.ok(within(detail).getByText('TSV Nachbar'));

  fireEvent.click(within(detail).getByRole('button',{name:'Notiz hinzufügen'}));
  const noteForm=await screen.findByRole('dialog',{name:'Notiz hinzufügen'});
  assert.equal(within(noteForm).getByLabelText(/Datum/).value,today);
  assert.ok(within(noteForm).getByText('0 / 1.000'));
  fireEvent.change(within(noteForm).getByLabelText(/Freitext/),{target:{value:'x'.repeat(SCOUTING_NOTE_MAX+1)}});
  assert.ok(within(noteForm).getByText('1.001 / 1.000'));
  fireEvent.click(within(noteForm).getByRole('button',{name:'Speichern'}));
  await within(noteForm).findByText('Freitext: höchstens 1.000 Zeichen.');
  assert.equal(state.writes.length,0);

  fireEvent.change(within(noteForm).getByLabelText(/Freitext/),{target:{value:'Kurz'}});
  fireEvent.change(within(noteForm).getByLabelText(/Datum/),{target:{value:addDays(today,1)}});
  fireEvent.click(within(noteForm).getByRole('button',{name:'Speichern'}));
  await within(noteForm).findByText('Das Datum darf nicht in der Zukunft liegen.');
  assert.equal(state.writes.length,0);

  fireEvent.change(within(noteForm).getByLabelText(/Datum/),{target:{value:today}});
  fireEvent.change(within(noteForm).getByLabelText(/Gegner/),{target:{value:'FC Gegner'}});
  fireEvent.change(within(noteForm).getByLabelText(/Freitext/),{target:{value:'Schnell und ballsicher'}});
  fireEvent.click(within(noteForm).getByRole('button',{name:'Speichern'}));
  await waitFor(()=>assert.equal(state.writes.length,1));
  assert.deepEqual(state.writes[0],{method:'POST',path:'/api/scouting/notes',id:null,body:{playerId:playerOwnId,date:today,opponent:'FC Gegner',note:'Schnell und ballsicher'}});
  await screen.findByText('Notiz gespeichert.');
  await waitFor(()=>assert.equal(screen.queryByRole('dialog',{name:'Notiz hinzufügen'}),null));
  clearToasts();
  detail=await screen.findByRole('dialog',{name:'Max Muster'});
  await within(detail).findByText('Schnell und ballsicher');

  // Notiz bearbeiten
  let article=within(detail).getByText('Schnell und ballsicher').closest('article');
  assert.ok(article);
  fireEvent.click(within(article).getByRole('button',{name:'Notiz bearbeiten'}));
  const editForm=await screen.findByRole('dialog',{name:'Notiz bearbeiten'});
  assert.equal(within(editForm).getByLabelText(/Freitext/).value,'Schnell und ballsicher');
  assert.equal(within(editForm).getByLabelText(/Gegner/).value,'FC Gegner');
  assert.equal(within(editForm).getByLabelText(/Datum/).value,today);
  fireEvent.change(within(editForm).getByLabelText(/Freitext/),{target:{value:'Noch schneller'}});
  fireEvent.click(within(editForm).getByRole('button',{name:'Änderungen speichern'}));
  await waitFor(()=>assert.equal(state.writes.length,2));
  assert.deepEqual(state.writes[1],{method:'PUT',path:'/api/scouting/notes',id:state.lastNote.id,body:{id:state.lastNote.id,date:today,opponent:'FC Gegner',note:'Noch schneller'}});
  await screen.findByText('Notiz gespeichert.');
  await waitFor(()=>assert.equal(screen.queryByRole('dialog',{name:'Notiz bearbeiten'}),null));
  clearToasts();
  detail=await screen.findByRole('dialog',{name:'Max Muster'});
  await within(detail).findByText('Noch schneller');

  // Notiz löschen
  article=within(detail).getByText('Noch schneller').closest('article');
  assert.ok(article);
  fireEvent.click(within(article).getByRole('button',{name:'Notiz löschen'}));
  const confirm=await screen.findByRole('alertdialog',{name:'Notiz löschen?'});
  fireEvent.click(within(confirm).getByRole('button',{name:'Notiz löschen'}));
  await waitFor(()=>assert.equal(state.writes.length,3));
  assert.deepEqual(state.writes[2],{method:'DELETE',path:'/api/scouting/notes',id:state.lastNote.id,body:null});
  await screen.findByText('Notiz gelöscht.');
  await waitFor(()=>assert.equal(screen.queryByText('Noch schneller'),null));
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('a 403 answer shows the reason, a network error offers a retry and an empty list says so',async()=>{
 backend({forbidden:true});
 try{
  mount();
  await screen.findByText(FORBIDDEN);
  assert.equal(screen.queryByLabelText('Name, Verein, Position durchsuchen'),null);
  assert.equal(screen.queryByText('Noch keine Spieler'),null);
  assert.equal(screen.queryByRole('button',{name:'Neuer Spieler'}),null);
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}

 const state=backend({listError:true});
 try{
  mount();
  await screen.findByText('Die Spieler konnten nicht geladen werden.');
  const retry=screen.getByRole('button',{name:'Erneut versuchen'});
  state.listError=false;
  fireEvent.click(retry);
  await screen.findByText('3 Spieler');
  assert.ok(screen.getByRole('button',{name:/Max Muster/}));
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}

 backend({players:[]});
 try{
  mount();
  await screen.findByText('Noch keine Spieler');
  assert.ok(screen.getByRole('button',{name:/Spieler anlegen/}));
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('buttons and form fields keep the 44 pixel touch target classes',async()=>{
 backend();
 try{
  mount();
  await screen.findByText('3 Spieler');
  assert.match(screen.getByRole('button',{name:'Neuer Spieler'}).className,/\b(min-h-11|h-12)\b/);
  assert.match(screen.getByLabelText('Name, Verein, Position durchsuchen').className,/\b(min-h-11|h-12)\b/);
  assert.match(screen.getByLabelText('Nach Status filtern').className,/\b(min-h-11|h-12)\b/);
  fireEvent.click(screen.getByRole('button',{name:'Neuer Spieler'}));
  const form=await screen.findByRole('dialog',{name:'Neuer Spieler'});
  for(const label of FIELD_LABELS){
   const field=within(form).getByLabelText(label);
   assert.match(field.className,/\b(min-h-11|h-12)\b/,String(label));
  }
  assert.match(within(form).getByRole('button',{name:'Speichern'}).className,/\b(min-h-11|h-12)\b/);
  assert.match(within(form).getByRole('button',{name:'Abbrechen'}).className,/\b(min-h-11|h-12)\b/);
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('the search field is capped at the query length and a long input never leads to a hidden search bar',async()=>{
 const state=backend();
 try{
  mount();
  await screen.findByText('3 Spieler');
  const search=screen.getByLabelText('Name, Verein, Position durchsuchen');
  assert.equal(SCOUTING_QUERY_MAX,100);
  assert.equal(search.getAttribute('maxlength'),'100');
  fireEvent.change(search,{target:{value:'x'.repeat(150)}});
  await waitFor(()=>assert.equal(listRequests(state).at(-1).q,'x'.repeat(100)));
  assert.equal(listRequests(state).at(-1).q.length,100);
  // Kein Fehlerzustand: Suche, Filter und Zuruecksetzen bleiben bedienbar.
  await screen.findByText('Keine Treffer');
  assert.ok(screen.getByLabelText('Name, Verein, Position durchsuchen'));
  assert.ok(screen.getByLabelText('Nach Status filtern'));
  assert.ok(screen.getAllByRole('button',{name:'Filter zurücksetzen'}).length>=1);
  assert.equal(screen.queryByText('Die Spieler konnten nicht geladen werden.'),null);
  fireEvent.click(screen.getAllByRole('button',{name:'Filter zurücksetzen'})[0]);
  await screen.findByText('3 Spieler');
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('detail shows share and print for the owner and a reader, printing appends the player SVG and afterprint cleans up',async()=>{
 backend();
 let printed=0;
 dom.window.print=()=>{printed++};
 try{
  mount();
  await screen.findByText('3 Spieler');
  fireEvent.click(screen.getByRole('button',{name:/Max Muster/}));
  const detail=await screen.findByRole('dialog',{name:'Max Muster'});
  assert.ok(within(detail).getByRole('button',{name:'Teilen'}));
  assert.ok(within(detail).getByRole('button',{name:'Drucken'}));
  fireEvent.click(within(detail).getByRole('button',{name:'Drucken'}));
  assert.equal(printed,1);
  let block=document.querySelector('.tactic-print');
  assert.ok(block);
  assert.ok(block.innerHTML.includes('<svg'));
  assert.ok(block.innerHTML.includes('Max Muster'));
  assert.ok(block.innerHTML.includes('Hallenteam, schnell im Umschalten'));
  dom.window.dispatchEvent(new dom.window.Event('afterprint'));
  assert.equal(document.querySelector('.tactic-print'),null);
  fireEvent.click(within(detail).getByRole('button',{name:'Schließen'}));
  await waitFor(()=>assert.equal(screen.queryByRole('dialog',{name:'Max Muster'}),null));

  fireEvent.click(screen.getByRole('button',{name:/Lena Beispiel/}));
  const shared=await screen.findByRole('dialog',{name:'Lena Beispiel'});
  assert.ok(within(shared).getByRole('button',{name:'Teilen'}));
  assert.ok(within(shared).getByRole('button',{name:'Drucken'}));
  assert.equal(within(shared).queryByRole('button',{name:'Bearbeiten'}),null);
  assert.equal(within(shared).queryByRole('button',{name:'Löschen'}),null);
  fireEvent.click(within(shared).getByRole('button',{name:'Drucken'}));
  assert.equal(printed,2);
  block=document.querySelector('.tactic-print');
  assert.ok(block.innerHTML.includes('Lena Beispiel'));
  assert.ok(block.innerHTML.includes('Sicher in der Luft'));
  dom.window.dispatchEvent(new dom.window.Event('afterprint'));
  assert.equal(document.querySelector('.tactic-print'),null);
 }finally{cleanup();dom.window.print=originalPrint;globalThis.fetch=originalFetch;clearToasts()}
});

test('closing the detail while it is still loading does not reopen it when the late answer arrives',async()=>{
 const state=backend({deferDetail:true});
 try{
  mount();
  await screen.findByText('3 Spieler');
  fireEvent.click(screen.getByRole('button',{name:/Max Muster/}));
  const loading=await screen.findByRole('dialog',{name:'Spieler'});
  await waitFor(()=>assert.equal(typeof state.releaseDetail,'function'));
  fireEvent.click(within(loading).getByRole('button',{name:'Schließen'}));
  await waitFor(()=>assert.equal(screen.queryByRole('dialog'),null));
  await act(async()=>{state.releaseDetail()});
  assert.equal(screen.queryByRole('dialog'),null);
  // Die Liste bleibt bedienbar und laesst sich weiter oeffnen.
  assert.ok(screen.getByRole('button',{name:/Max Muster/}));
  fireEvent.click(screen.getByRole('button',{name:/Max Muster/}));
  await screen.findByRole('dialog',{name:'Spieler'});
  await waitFor(()=>assert.equal(typeof state.releaseDetail,'function'));
  await act(async()=>{state.releaseDetail()});
  const loaded=await screen.findByRole('dialog',{name:'Max Muster'});
  assert.ok(within(loaded).getByText('165 cm'));
  assert.equal(screen.queryAllByRole('dialog',{name:'Spieler'}).length,0);
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});
