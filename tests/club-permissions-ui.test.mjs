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
const {default:App}=await import('../src/App.jsx');
const {clearToasts}=await import('../src/lib/toast.js');
const realFetch=globalThis.fetch;

const clubA={id:'11111111-1111-4111-8111-111111111111',name:'Verein A',role:'owner'};
const teamA={id:'33333333-3333-4333-8333-333333333333',name:'U13',memberCount:2,myRole:null};
const members=[
 {user_id:'owner-1',email:'owner@example.com',role:'owner',teams:[]},
 {user_id:'member-3',email:'admin@example.com',role:'admin',teams:['U13']},
 {user_id:'member-1',email:'coach@example.com',role:'trainer',teams:['U13']},
 {user_id:'member-2',email:'player@example.com',role:'player',teams:['U13']},
];
// Auch der Inhaber steht als Mannschaftsmitglied in der RPC; die Oberfläche
// rendert fuer ihn keine Teamliste (Spec Abschnitt 8).
const memberTeams=[
 {user_id:'owner-1',team_id:teamA.id,team_name:'U13',team_role:'coach',permission:null},
 {user_id:'member-3',team_id:teamA.id,team_name:'U13',team_role:'player',permission:null},
 {user_id:'member-1',team_id:teamA.id,team_name:'U13',team_role:'coach',permission:null},
 {user_id:'member-2',team_id:teamA.id,team_name:'U13',team_role:'player',permission:null},
];

async function login(){await screen.findByRole('button',{name:'Anmelden',exact:true});fireEvent.change(screen.getByLabelText('E-Mail'),{target:{value:'owner@example.com'}});fireEvent.change(screen.getByLabelText('Passwort'),{target:{value:'test-password'}});fireEvent.submit(screen.getByLabelText('Passwort').closest('form'));await waitFor(()=>assert.equal(screen.queryByRole('button',{name:'Anmelden',exact:true}),null));const choice=screen.queryByRole('button',{name:/Genauer planen/});if(choice)fireEvent.click(choice)}
// Die App lädt nach der Anmeldung zuerst den Verein. Tests warten, bis dieser
// Zwischenzustand vorbei ist, damit Elemente nicht an einer Ladeansicht scheitern.
async function settled(){await waitFor(()=>assert.equal(Boolean(screen.queryByText('Verein wird geladen …')),false));await waitFor(()=>assert.ok(screen.queryByRole('button',{name:/Genauer planen/})||screen.queryByRole('button',{name:'KI-Training erstellen'})||screen.queryByRole('heading',{name:'Termine und Anwesenheit'})||screen.queryByRole('heading',{name:'Wie heißt du?'})||screen.queryByRole('heading',{name:/Du wurdest eingeladen/})||screen.queryByRole('heading',{name:'Dein Verein'})));const choice=screen.queryByRole('button',{name:/Genauer planen/});if(choice){fireEvent.click(choice);await waitFor(()=>assert.ok(screen.queryByRole('button',{name:'KI-Training erstellen'})))}}

function backend({onPermission}={}){
 let authenticated=false,cashier=false;
 const calls=[];
 globalThis.fetch=async(path,options={})=>{
  const body=options.body?JSON.parse(options.body):null;
  calls.push({path,body});
  if(path==='/api/auth/refresh')return Response.json({error:'Bitte anmelden'},{status:401});
  if(path==='/api/auth/me')return Response.json(authenticated?{user:{id:'owner-1',email:'owner@example.com',profile:{firstName:'Olaf',lastName:'Owner'}}}:{user:null},{status:authenticated?200:401});
  if(path==='/api/auth/login'){authenticated=true;return Response.json({ok:true})}
  if(path==='/api/workspaces')return Response.json({workspaces:[{...clubA,role:'owner'}]});
  if(path==='/api/status')return Response.json({ready:false,message:'x'});
  if(path==='/api/exercises')return Response.json({exercises:[]});
  if(path==='/api/coach/conversations')return Response.json({conversations:[]});
  if(path==='/api/coach/suggestions')return Response.json({hints:[]});
  if(path==='/api/teams')return Response.json({role:'owner',canManage:true,teams:[teamA]});
  if(path==='/api/events')return Response.json({role:'owner',canManage:true,events:[]});
  if(path==='/api/club/member'){
   if(body?.action==='permission'){
    const failure=onPermission?.(body);
    if(failure)return Response.json({error:failure},{status:400});
    cashier=body.enabled;
   }
   return Response.json({ok:true});
  }
  if(path==='/api/club')return Response.json({
   club:{...clubA},
   role:'owner',
   members,
   invitations:[],
   memberTeams:memberTeams.map(t=>t.user_id==='member-2'&&cashier?{...t,permission:'cash.write'}:t),
  });
  if(path.startsWith('/api/images'))return Response.json({images:{}});
  throw Error('Unexpected request: '+path);
 };
 return calls;
}

// Mitgliederzeile über die E-Mail-Adresse finden, damit gleichnamige Schalter
// je Person eindeutig bleiben. Die Inhaberauswahl führt dieselben Adressen in
// <option>, deshalb zählt nur der Treffer in der Mitgliederliste.
const rowFor=email=>within(screen.getAllByText(email).find(el=>el.closest('div.px-3')).closest('div.px-3'));

test('club member tab lists teams, locks admins and team coaches and saves a player cashier switch',async()=>{
 const calls=backend();
 try{
  render(React.createElement(App));
  await login();await settled();
  await screen.findByRole('button',{name:'KI-Training erstellen'});
  fireEvent.pointerDown(screen.getByRole('button',{name:'Konto-Menü'}),{button:0,ctrlKey:false,pointerType:'mouse'});
  fireEvent.click(await screen.findByRole('menuitem',{name:'Verein'}));
  await screen.findByRole('heading',{name:'Mitglieder'});

  // Admin-Mitglied: Schalter zeigt den wirksamen Zustand, gesperrt, Hinweis.
  const adminRow=rowFor('admin@example.com');
  assert.ok(adminRow.getByText('U13 · Spieler'));
  const adminSwitch=adminRow.getByRole('checkbox',{name:'Kassenwart für U13 (admin@example.com)'});
  assert.equal(adminSwitch.checked,true);
  assert.equal(adminSwitch.disabled,true);
  assert.ok(adminRow.getByText('darf als Vereinsadmin'));
  assert.equal(adminRow.queryByText('darf als Trainer'),null);

  // Der Inhaber hat keinen Kassenwart-Schalter und keine Teamliste, auch wenn
  // er als Mannschaftsmitglied in memberTeams steht (Spec Abschnitt 8).
  const ownerRow=rowFor(/owner@example\.com/);
  assert.equal(ownerRow.queryByRole('checkbox',{name:/^Kassenwart für U13/}),null);
  assert.equal(ownerRow.queryByText('U13 · Trainer'),null);

  // Teamliste mit Teamrolle und Schalter für den Team-Coach: wirksam, gesperrt, Hinweis.
  const coachRow=rowFor('coach@example.com');
  assert.ok(coachRow.getByText('U13 · Trainer'));
  const coachSwitch=coachRow.getByRole('checkbox',{name:'Kassenwart für U13 (coach@example.com)'});
  assert.equal(coachSwitch.getAttribute('aria-label'),'Kassenwart für U13 (coach@example.com)');
  assert.equal(coachSwitch.checked,true);
  assert.equal(coachSwitch.disabled,true);
  assert.ok(coachRow.getByText('darf als Trainer'));
  assert.equal(coachRow.queryByText('darf als Vereinsadmin'),null);
  // Trefferfläche des Schalters: Zeile mit min-h-11.
  assert.ok(coachSwitch.closest('label').classList.contains('min-h-11'));

  // Spieler-Schalter: vorhanden, bedienbar, aus.
  const playerRow=rowFor('player@example.com');
  assert.ok(playerRow.getByText('U13 · Spieler'));
  const playerSwitch=playerRow.getByRole('checkbox',{name:'Kassenwart für U13 (player@example.com)'});
  assert.equal(playerSwitch.checked,false);
  assert.equal(playerSwitch.disabled,false);
  assert.ok(playerSwitch.closest('label').classList.contains('min-h-11'));
  assert.equal(playerRow.queryByText(/darf als/),null);

  fireEvent.click(playerSwitch);
  await waitFor(()=>assert.ok(calls.some(c=>c.path==='/api/club/member'&&c.body?.action==='permission')));
  const save=calls.find(c=>c.path==='/api/club/member'&&c.body?.action==='permission');
  assert.deepEqual(save.body,{action:'permission',userId:'member-2',teamId:teamA.id,permission:'cash.write',enabled:true});
  await screen.findByText('Kassenwart gespeichert.');
  // Nach dem Neuladen zeigt der Schalter den gespeicherten Eintrag.
  await waitFor(()=>assert.equal(rowFor('player@example.com').getByRole('checkbox',{name:'Kassenwart für U13 (player@example.com)'}).checked,true));
  // Die Sperre des Team-Coaches bleibt unabhängig davon bestehen.
  assert.equal(rowFor('coach@example.com').getByRole('checkbox',{name:'Kassenwart für U13 (coach@example.com)'}).disabled,true);
 }finally{cleanup();globalThis.fetch=realFetch;clearToasts();localStorage.clear()}
});

test('a failed cashier save keeps the switch off and reports the server error',async()=>{
 const calls=backend({onPermission:()=>'Speichern nicht möglich.'});
 try{
  render(React.createElement(App));
  await login();await settled();
  await screen.findByRole('button',{name:'KI-Training erstellen'});
  fireEvent.pointerDown(screen.getByRole('button',{name:'Konto-Menü'}),{button:0,ctrlKey:false,pointerType:'mouse'});
  fireEvent.click(await screen.findByRole('menuitem',{name:'Verein'}));
  await screen.findByRole('heading',{name:'Mitglieder'});
  const playerSwitch=rowFor('player@example.com').getByRole('checkbox',{name:'Kassenwart für U13 (player@example.com)'});
  fireEvent.click(playerSwitch);
  await screen.findByText('Speichern nicht möglich.');
  await waitFor(()=>assert.equal(rowFor('player@example.com').getByRole('checkbox',{name:'Kassenwart für U13 (player@example.com)'}).checked,false));
  assert.equal(rowFor('player@example.com').getByRole('checkbox',{name:'Kassenwart für U13 (player@example.com)'}).disabled,false);
  assert.equal(screen.queryByText('Kassenwart gespeichert.'),null);
  assert.ok(calls.some(c=>c.path==='/api/club'&&c.body===null));
 }finally{cleanup();globalThis.fetch=realFetch;clearToasts();localStorage.clear()}
});
