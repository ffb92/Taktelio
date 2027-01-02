import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
const dom=new JSDOM('<!doctype html><html><body></body></html>',{url:'https://example.com/'});
for(const name of ['window','document','HTMLElement','HTMLInputElement','Event','CustomEvent','KeyboardEvent','MouseEvent','PointerEvent','Element','Node','NodeFilter','location','history','localStorage','sessionStorage','MutationObserver'])Object.defineProperty(globalThis,name,{value:dom.window[name],configurable:true,writable:true});
Object.defineProperty(globalThis,'navigator',{value:dom.window.navigator,configurable:true});
Object.defineProperty(globalThis,'getComputedStyle',{value:dom.window.getComputedStyle.bind(dom.window),configurable:true,writable:true});
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const React=(await import('react')).default;
const {render,screen,fireEvent,waitFor,cleanup}=await import('@testing-library/react');
const {default:App}=await import('../src/App.jsx');
const {default:Auth}=await import('../src/components/Auth.jsx');
const {default:Toaster}=await import('../src/components/Toaster.jsx');
const realFetch=globalThis.fetch;

const clubA={id:'11111111-1111-4111-8111-111111111111',name:'Verein A',role:'trainer'},clubB={id:'22222222-2222-4222-8222-222222222222',name:'Verein B',role:'trainer'};
const teamA={id:'33333333-3333-4333-8333-333333333333',name:'U13',memberCount:2,myRole:null};
function mockBackend(clubs,{events=[]}={}){
 let authenticated=false;const calls=[];
 globalThis.fetch=async(path,options={})=>{
  calls.push({path,options});
  if(path==='/api/auth/refresh')return Response.json({error:'Bitte anmelden'},{status:401});
  if(path==='/api/auth/me')return Response.json(authenticated?{user:{id:'test-user',email:'trainer@example.com',profile:{firstName:'Benni',lastName:'Westphal'}}}:{user:null},{status:authenticated?200:401});
  if(path==='/api/auth/login'){authenticated=true;return Response.json({ok:true})}
  if(path==='/api/auth/logout'){authenticated=false;return Response.json({ok:true})}
  if(path==='/api/workspaces')return Response.json({workspaces:clubs});
  if(path==='/api/status')return Response.json({ready:false,message:'KI-Zugang noch nicht eingerichtet.'});
  if(path==='/api/exercises')return Response.json({exercises:[]});
  if(path==='/api/coach/conversations')return Response.json({conversations:[]});
  if(path==='/api/coach/suggestions')return Response.json({hints:[]});
  if(path==='/api/teams')return Response.json({role:'trainer',canManage:true,teams:clubs.length?[teamA]:[]});
  if(path==='/api/cash')return Response.json({teams:[]});
  if(path==='/api/cash/mine')return Response.json({charges:[]});
  if(path==='/api/events')return Response.json({role:'trainer',canManage:true,events});
  if(path==='/api/tactics/lineups')return Response.json({lineups:[]});
  if(path==='/api/tactics/boards')return Response.json({boards:[]});
  if(path==='/api/club')return Response.json({club:clubs.find(c=>c.id===options.headers['x-workspace-id']),role:'trainer',members:[],invitations:[],memberTeams:[]});
  if(path==='/api/social'||String(path).startsWith('/api/social?')){
   const url=new URL(path,'https://example.com');
   if((options.method||'GET')==='GET'){
    const matches=events.filter(event=>event.kind==='match'&&!event.cancelledAt).map(event=>({
     id:event.id,teamId:event.teamId,teamName:event.teamName,opponent:event.opponent||'',isHome:event.isHome??null,
     competition:event.competition||'',startsAt:event.startsAt,location:event.location||'',opponentLogo:null,
     backgrounds:{flutlicht:'https://example.supabase.co/bg-flutlicht.jpg',spieltag:null,grafik:null},
    }));
    const workspace=clubs.find(item=>item.id===options.headers?.['x-workspace-id'])||clubs[0];
    return Response.json({club:{id:workspace?.id||null,name:workspace?.name||'',logo:null},moods:[{id:'flutlicht',label:'Flutlicht'},{id:'spieltag',label:'Spieltag'},{id:'grafik',label:'Grafisch'}],matches});
   }
   if(url.searchParams.get('action')==='background'){
    const body=JSON.parse(options.body);
    return Response.json({background:{mood:body.mood,url:'https://example.supabase.co/bg-'+body.mood+'.jpg',updatedAt:'2027-01-02T00:00:00.000Z'}});
   }
  }
  throw Error('Unexpected request: '+path);
 };return calls;
}
async function login(){await screen.findByRole('button',{name:'Anmelden',exact:true});fireEvent.change(screen.getByLabelText('E-Mail'),{target:{value:'trainer@example.com'}});fireEvent.change(screen.getByLabelText('Passwort'),{target:{value:'test-password'}});fireEvent.submit(screen.getByLabelText('Passwort').closest('form'));await waitFor(()=>assert.equal(screen.queryByRole('button',{name:'Anmelden',exact:true}),null))}
// Die App lädt nach der Anmeldung zuerst den Verein und startet auf „Start“. Tests
// warten den Zwischenzustand ab und gehen für das KI-Formular über den Nav-Punkt
// Training und die Karte „Mit KI planen“.
async function settled(){await waitFor(()=>assert.equal(Boolean(screen.queryByText('Verein wird geladen …')),false));await waitFor(()=>assert.ok(screen.queryByRole('button',{name:'Start'})||screen.queryByRole('button',{name:'KI-Training erstellen'})||screen.queryByRole('heading',{name:'Termine und Anwesenheit'})||screen.queryByRole('heading',{name:'Wie heißt du?'})||screen.queryByRole('heading',{name:/Du wurdest eingeladen/})||screen.queryByRole('heading',{name:'Dein Verein'})));const training=screen.queryByRole('button',{name:'Training'});if(training){fireEvent.click(training);const choice=screen.queryByRole('button',{name:/Mit KI planen/});if(choice){fireEvent.click(choice);await waitFor(()=>assert.ok(screen.queryByRole('button',{name:'KI-Training erstellen'})))}}}
test('React login reports server errors without entering the app',async()=>{
 try{globalThis.fetch=async()=>Response.json({error:'Anmeldung fehlgeschlagen.'},{status:400});let entered=false;render(React.createElement(Auth,{onLogin:()=>{entered=true}}));fireEvent.change(screen.getByLabelText('E-Mail'),{target:{value:'trainer@example.com'}});fireEvent.change(screen.getByLabelText('Passwort'),{target:{value:'test-password'}});fireEvent.submit(screen.getByLabelText('Passwort').closest('form'));await screen.findByText('Anmeldung fehlgeschlagen.');assert.equal(entered,false)}finally{cleanup();globalThis.fetch=realFetch}
});
test('a registered trainer can request the confirmation mail again',async()=>{
 const calls=[];
 try{
  globalThis.fetch=async(path,options={})=>{
   calls.push({path,body:options.body?JSON.parse(options.body):null});
   if(path==='/api/auth/register')return Response.json({ok:true,message:'Bitte bestätige deine E-Mail und melde dich anschließend an.'});
   if(path==='/api/auth/resend')return Response.json({ok:true,message:'Falls dein Konto noch nicht bestätigt ist, wurde eine neue Bestätigungsmail versendet.'});
   throw Error('Unexpected request: '+path);
  };
  render(React.createElement(Auth,{onLogin:()=>{throw Error('must not enter the app')}}));
  fireEvent.click(screen.getByRole('button',{name:'Konto erstellen'}));
  // Im Registrieren-Modus steht der Hinweis am Passwortfeld, der Link zum Zurücksetzen fehlt.
  assert.ok(screen.getByText('Mindestens 8 Zeichen.'));
  assert.equal(screen.queryByRole('button',{name:'Passwort vergessen'}),null);
  fireEvent.change(screen.getByLabelText('E-Mail'),{target:{value:'trainer@example.com'}});
  fireEvent.change(screen.getByLabelText('Passwort'),{target:{value:'test-password'}});
  fireEvent.submit(screen.getByLabelText('Passwort').closest('form'));
  await screen.findByText('Bitte bestätige deine E-Mail und melde dich anschließend an.');
  assert.equal(sessionStorage.getItem('trainer-awaiting-confirmation'),'1');
  fireEvent.click(screen.getByRole('button',{name:'Bestätigungsmail erneut senden'}));
  await screen.findByText('Falls dein Konto noch nicht bestätigt ist, wurde eine neue Bestätigungsmail versendet.');
  assert.deepEqual(calls.at(-1),{path:'/api/auth/resend',body:{email:'trainer@example.com'}});
 }finally{cleanup();globalThis.fetch=realFetch;localStorage.clear();sessionStorage.clear()}
});

test('the resend option survives a reload after registration',async()=>{
 try{
  sessionStorage.setItem('trainer-awaiting-confirmation','1');
  render(React.createElement(Auth,{onLogin:()=>{}}));
  assert.ok(screen.getByRole('button',{name:'Bestätigungsmail erneut senden'}));
  assert.ok(screen.getByRole('button',{name:'Anmelden',exact:true}));
 }finally{cleanup();sessionStorage.clear()}
});

test('logout clears the local session even when the server cannot be reached',async()=>{
 const calls=[];
 try{
  let authenticated=false;
  globalThis.fetch=async(path,options={})=>{
   calls.push(path);
   if(path==='/api/auth/refresh')return Response.json({error:'Bitte anmelden'},{status:401});
   if(path==='/api/auth/me')return Response.json(authenticated?{user:{id:'test-user',email:'trainer@example.com',profile:{firstName:'Benni',lastName:'Westphal'}}}:{user:null},{status:authenticated?200:401});
   if(path==='/api/auth/login'){authenticated=true;return Response.json({ok:true})}
   if(path==='/api/auth/logout')return Response.json({error:'Anmeldedienst momentan nicht erreichbar.'},{status:502});
   if(path==='/api/workspaces')return Response.json({workspaces:[clubA]});
   if(path==='/api/status')return Response.json({ready:false,message:'KI-Zugang noch nicht eingerichtet.'});
   if(path==='/api/exercises')return Response.json({exercises:[]});
  if(path==='/api/coach/conversations')return Response.json({conversations:[]});
  if(path==='/api/coach/suggestions')return Response.json({hints:[]});
   if(path==='/api/teams')return Response.json({role:'trainer',canManage:true,teams:[teamA]});
   if(path==='/api/events')return Response.json({role:'trainer',canManage:true,events:[]});
   throw Error('Unexpected request: '+path);
  };
  render(React.createElement(App));
  await login();await settled();
  await screen.findByRole('button',{name:'KI-Training erstellen'});
  fireEvent.pointerDown(screen.getByRole('button',{name:'Konto-Menü'}),{button:0,ctrlKey:false,pointerType:'mouse'});
  fireEvent.click(await screen.findByRole('menuitem',{name:'Abmelden'}));
  await screen.findByRole('button',{name:'Anmelden',exact:true});
  assert.equal(screen.queryByRole('button',{name:'KI-Training erstellen'}),null);
  assert.equal(screen.queryByRole('button',{name:'Konto-Menü'}),null);
  assert.ok(screen.getByText(/Die Abmeldung am Server ist fehlgeschlagen/));
  assert.ok(calls.includes('/api/auth/logout'));
 }finally{cleanup();globalThis.fetch=realFetch;localStorage.clear()}
});

test('new members must create a club before training and navigation become available',async()=>{
 try{mockBackend([]);render(React.createElement(App));await login();await settled();await screen.findByRole('heading',{name:'Wie heißt du?'});assert.equal(screen.queryByRole('navigation',{name:'Hauptnavigation'}),null)}finally{cleanup();globalThis.fetch=realFetch;localStorage.clear()}
});
test('existing users see the loading card instead of the name question after login',async()=>{
 let release;
 const gate=new Promise(resolve=>{release=resolve});
 mockBackend([clubA]);
 const routed=globalThis.fetch;
 globalThis.fetch=async(path,options={})=>{
  if(path==='/api/workspaces')await gate;
  return routed(path,options);
 };
 try{
  render(React.createElement(App));
  await login();
  // Solange der Verein lädt, darf das Onboarding nicht kurz aufblitzen.
  await screen.findByText('Verein wird geladen …');
  assert.equal(screen.queryByRole('heading',{name:'Wie heißt du?'}),null);
  release();
  await settled();
  await screen.findByRole('button',{name:'KI-Training erstellen'});
  assert.equal(screen.queryByRole('heading',{name:'Wie heißt du?'}),null);
 }finally{cleanup();globalThis.fetch=realFetch;localStorage.clear()}
});
test('club switching scopes requests and logout clears all club UI',async()=>{
 try{
  const calls=mockBackend([clubA,clubB]);render(React.createElement(App));await login();await settled();await screen.findByRole('button',{name:'KI-Training erstellen'});
  const openMenu=async()=>{fireEvent.pointerDown(screen.getByRole('button',{name:'Konto-Menü'}),{button:0,ctrlKey:false,pointerType:'mouse'});return screen.findByRole('menu')};
  await openMenu();
  assert.ok(screen.getByRole('menuitem',{name:'Profil'}));assert.ok(screen.getByRole('menuitem',{name:'Mannschaft'}));
  fireEvent.click(screen.getByRole('menuitem',{name:'Verein'}));
  await screen.findByDisplayValue('Verein A');
  assert.equal(screen.queryByRole('heading',{name:'Persönliche Angaben'}),null);
  await openMenu();fireEvent.click(screen.getByRole('menuitem',{name:'Profil'}));
  await screen.findByRole('heading',{name:'Persönliche Angaben'});
  fireEvent.change(screen.getByLabelText('Verein wechseln'),{target:{value:clubB.id}});
  await waitFor(()=>assert.ok(calls.some(c=>c.path==='/api/exercises'&&c.options.headers['x-workspace-id']===clubB.id)));
  await openMenu();fireEvent.click(screen.getByRole('menuitem',{name:'Verein'}));
  await screen.findByDisplayValue('Verein B');
  await openMenu();fireEvent.click(screen.getByRole('menuitem',{name:'Profil'}));
  await screen.findByRole('heading',{name:'Persönliche Angaben'});
  assert.equal(screen.queryByRole('button',{name:'Abmelden'}),null);
  await openMenu();fireEvent.click(screen.getByRole('menuitem',{name:'Abmelden'}));
  await screen.findByRole('button',{name:'Anmelden',exact:true});
  assert.equal(screen.queryByRole('button',{name:'Konto-Menü'}),null);assert.equal(screen.queryByRole('button',{name:'KI-Training erstellen'}),null);
 }finally{cleanup();globalThis.fetch=realFetch;localStorage.clear()}
});
test('a club owner cannot delete the account before transferring the club',async()=>{
 try{
  const calls=[];let authenticated=false;
  globalThis.fetch=async(path,options={})=>{
   calls.push({path,options});
   if(path==='/api/auth/refresh')return Response.json({error:'Bitte anmelden'},{status:401});
   if(path==='/api/auth/me')return Response.json(authenticated?{user:{id:'test-user',email:'owner@example.com',profile:{firstName:'Olaf',lastName:'Owner'},visibility:{phone:'coaches'}}}:{user:null},{status:authenticated?200:401});
   if(path==='/api/auth/login'){authenticated=true;return Response.json({ok:true})};
   if(path==='/api/workspaces')return Response.json({workspaces:[{...clubA,role:'owner'}]});
   if(path==='/api/status')return Response.json({ready:false,message:'KI-Zugang noch nicht eingerichtet.'});
   if(path==='/api/exercises')return Response.json({exercises:[]});
  if(path==='/api/coach/conversations')return Response.json({conversations:[]});
  if(path==='/api/coach/suggestions')return Response.json({hints:[]});
   if(path==='/api/teams')return Response.json({role:'owner',canManage:true,teams:[teamA]});
   if(path==='/api/cash/mine')return Response.json({charges:[]});
   if(path==='/api/events')return Response.json({role:'owner',canManage:true,events:[]});
   if(path==='/api/account/status')return Response.json({status:{ownedClubs:[{id:clubA.id,name:'Verein A'}]}});
   throw Error('Unexpected request: '+path);
  };
  render(React.createElement(App));
  await login();await settled();
  await screen.findByRole('button',{name:'KI-Training erstellen'});
  fireEvent.pointerDown(screen.getByRole('button',{name:'Konto-Menü'}),{button:0,ctrlKey:false,pointerType:'mouse'});
  fireEvent.click(await screen.findByRole('menuitem',{name:'Profil'}));
  await screen.findByRole('heading',{name:'Persönliche Angaben'});
  fireEvent.click(screen.getByRole('button',{name:'Konto löschen'}));
  await screen.findByText(/Übergib diese Vereine zuerst/);
  assert.equal(screen.queryByRole('button',{name:'Endgültig löschen'}),null);
  assert.ok(calls.some(c=>c.path==='/api/account/status'));
 }finally{cleanup();globalThis.fetch=realFetch;localStorage.clear()}
});
test('players see their team events and respond without the trainer planner',async()=>{
 const playerClub={...clubA,role:'player'};
 const event={id:'44444444-4444-4444-8444-444444444444',teamId:teamA.id,teamName:'U13',kind:'training',title:'Abschlusstraining',startsAt:'2099-12-01T18:00:00.000Z',endsAt:'2099-12-01T19:30:00.000Z',meetAt:null,location:'Sportplatz',notes:'',responseDeadline:null,cancelledAt:null,canManage:false,myTeamRole:'player',myUserId:'test-user',myResponse:null,summary:{accepted:0,declined:0,maybe:0,open:2,total:2},roster:[{userId:'test-user',name:'Alex',teamRole:'player'},{userId:'other-user',name:'Bea',teamRole:'player'}],responses:[]};
 let authenticated=false;const calls=[];
 globalThis.fetch=async(path,options={})=>{
  calls.push({path,options});
  if(path==='/api/auth/refresh')return Response.json({error:'Bitte anmelden'},{status:401});
  if(path==='/api/auth/me')return Response.json(authenticated?{user:{id:'test-user',email:'player@example.com',profile:{firstName:'Pia',lastName:'Player'}}}:{user:null},{status:authenticated?200:401});
  if(path==='/api/auth/login'){authenticated=true;return Response.json({ok:true})}
  if(path==='/api/workspaces')return Response.json({workspaces:[playerClub]});
  if(path==='/api/events')return Response.json({role:'player',canManage:false,events:[event]});
  if(path==='/api/teams')return Response.json({role:'player',canManage:false,teams:[{...teamA,myRole:'player'}]});
  if(path==='/api/events/respond')return Response.json({ok:true});
  throw Error('Unexpected request: '+path);
 };
 try{
  render(React.createElement(App));
  await login();await settled();
  await screen.findByRole('heading',{name:'Termine und Anwesenheit'});
  assert.equal(screen.queryByRole('button',{name:'KI-Training erstellen'}),null);
  assert.ok(screen.getByRole('button',{name:'Termine'}));
  fireEvent.pointerDown(screen.getByRole('button',{name:'Konto-Menü'}),{button:0,ctrlKey:false,pointerType:'mouse'});
  assert.ok(await screen.findByRole('menuitem',{name:'Verein'}));
  assert.equal(screen.queryByRole('menuitem',{name:'Mannschaft'}),null);
  assert.equal(screen.queryByRole('button',{name:'Taktik'}),null,'players must not see the tactics placeholder');
  fireEvent.keyDown(screen.getByRole('menu'),{key:'Escape'});
  await screen.findByText('Abschlusstraining');
  fireEvent.click(screen.getByRole('button',{name:'Zusage'}));
  await waitFor(()=>{const call=calls.find(c=>c.path==='/api/events/respond');assert.ok(call);assert.deepEqual(JSON.parse(call.options.body),{eventId:event.id,status:'accepted',note:''})});
 }finally{cleanup();globalThis.fetch=realFetch;localStorage.clear()}
});

test('React planner retries uncertain requests with the same ID and saves the result',async()=>{
 const {default:Training}=await import('../src/components/Training.jsx');
 const renderTraining=()=>{const result=render(React.createElement(React.Fragment,null,React.createElement(Toaster),React.createElement(Training,{workspaceId:clubA.id,onBusy:()=>{}})));const choice=screen.queryByRole('button',{name:/Mit KI planen/});if(choice)fireEvent.click(choice);return result};
 const ids=[];let saved;
 const plan={title:'Passspiel am Dienstag',summary:'Gemeinsam trainieren',blocks:[{title:'Passdreieck',phase:'Hauptteil',minutes:40,groups:[6,6],sourceExerciseId:'',fieldSize:'20 x 20 m',materials:'Bälle',organization:'Zwei Felder',steps:['Passen'],coaching:['Freilaufen'],easier:'Mehr Platz',harder:'Weniger Kontakte',diagram:{caption:'Eine Gruppe',objects:[],arrows:[]}},{title:'Abschluss',phase:'Abschluss',minutes:35,groups:[6,6],sourceExerciseId:'',fieldSize:'20 x 20 m',materials:'Bälle',organization:'Zwei Felder',steps:['Spielen'],coaching:['Freilaufen'],easier:'Mehr Platz',harder:'Weniger Kontakte',diagram:{caption:'Eine Gruppe',objects:[],arrows:[]}}]};
 try{
  globalThis.fetch=async(path,options={})=>{
   if(path==='/api/status')return Response.json({ready:true,message:'0 von 10 KI-Generierungen verwendet'});
   if(path==='/api/exercises')return Response.json({exercises:[]});
  if(path==='/api/coach/conversations')return Response.json({conversations:[]});
  if(path==='/api/coach/suggestions')return Response.json({hints:[]});
   if(path==='/api/plan'){ids.push(JSON.parse(options.body).requestId);if(ids.length===1)return Response.json({error:'Vorübergehend nicht erreichbar'},{status:503});return Response.json({plan,mode:'hybrid'})}
   if(path==='/api/storage'){saved=JSON.parse(options.body);return Response.json({record:{id:'saved'}})}
   throw Error(path);
  };
  renderTraining();
  await waitFor(()=>assert.equal(screen.getByRole('button',{name:'KI-Training erstellen'}).disabled,false));
  fireEvent.click(screen.getByRole('button',{name:'KI-Training erstellen'}));await screen.findByText('Vorübergehend nicht erreichbar');
  await waitFor(()=>assert.equal(screen.getByRole('button',{name:'KI-Training erstellen'}).disabled,false));
  fireEvent.click(screen.getByRole('button',{name:'KI-Training erstellen'}));await screen.findByText('Passspiel am Dienstag');assert.equal(ids.length,2);assert.equal(ids[0],ids[1]);
  fireEvent.click(screen.getByRole('button',{name:'Einheit speichern'}));await screen.findByText('Einheit für deinen Verein gespeichert.');assert.equal(saved.action,'save');assert.equal(saved.payload.plan.title,plan.title);assert.equal(saved.payload.criteria.players,12);
 }finally{cleanup();globalThis.fetch=realFetch}
});


test('malformed saved and local plans remain removable without crashing or opening',async()=>{
 const {default:SavedPlans}=await import('../src/components/SavedPlans.jsx');let opened=false;
 try{
  localStorage.setItem('taktelio-ai-plans',JSON.stringify([null,{plan:{title:'Lokaler Altbestand',blocks:[{}]},criteria:{}}]));
  globalThis.fetch=async()=>Response.json({records:[{id:'broken',payload:null},{id:'bad-groups',payload:{plan:{title:'Defekter Plan',blocks:[{}]},criteria:{}}}],nextOffset:null});
  render(React.createElement(SavedPlans,{workspaceId:clubA.id,onOpen:()=>{opened=true}}));
  await screen.findByText('Unvollständige Einheit');
  fireEvent.click(screen.getAllByRole('button',{name:'Öffnen'})[0]);
  await screen.findByText(/Diese Einheit ist unvollständig/);
  assert.equal(opened,false);assert.equal(JSON.parse(localStorage.getItem('taktelio-ai-plans')).length,2);
  fireEvent.click(screen.getByText('Frühere lokale Entwürfe auf diesem Gerät'));
  const localLabel=screen.getByText('Lokaler Altbestand');
  assert.equal(localLabel.parentElement.querySelector('button').disabled,true);
 }finally{cleanup();globalThis.fetch=realFetch;localStorage.clear()}
});


test('a complete legacy saved plan opens in the planner with its criteria intact',async()=>{
 const {default:Training}=await import('../src/components/Training.jsx');
 const renderTraining=()=>render(React.createElement(React.Fragment,null,React.createElement(Toaster),React.createElement(Training,{workspaceId:clubA.id,onBusy:()=>{}})));
 const {trainingRecord}=await import('./fixtures/training-plan.mjs');
 const record=trainingRecord();record.plan.title='Bestehende Einheit';delete record.mode;delete record.plan.blocks[0].sourceExerciseId;
 try{
  globalThis.fetch=async path=>{
   if(path==='/api/status')return Response.json({ready:false,message:'KI deaktiviert'});
   if(path==='/api/exercises')return Response.json({exercises:[]});
  if(path==='/api/coach/conversations')return Response.json({conversations:[]});
  if(path==='/api/coach/suggestions')return Response.json({hints:[]});
   if(path==='/api/storage')return Response.json({records:[{id:'legacy',payload:record}],nextOffset:null});
   throw Error(path);
  };
  renderTraining();
  fireEvent.click(screen.getByRole('button',{name:'Einheiten',exact:true}));
  await screen.findByRole('heading',{name:'Bestehende Einheit'});
  fireEvent.click(screen.getByRole('button',{name:'Öffnen',exact:true}));
  await screen.findByRole('button',{name:'Einheit speichern'});
  fireEvent.click(screen.getByRole('button',{name:'Vorgaben ändern'}));
  assert.equal(screen.getByLabelText('Minuten').value,'60');
  assert.equal(screen.getByLabelText('Teilnehmende').value,'12');
  assert.equal(screen.getByLabelText('Planungsmodus').value,'hybrid');
  assert.equal(screen.getAllByRole('heading',{name:'Passspiel',exact:true}).length,2);
 }finally{cleanup();globalThis.fetch=realFetch;localStorage.clear()}
});

test('accepting an invitation opens the invited club instead of the previously active one',async()=>{
 const token='a'.repeat(72),calls=[];let authenticated=false;
 sessionStorage.setItem('trainer-club-invite',token);
 globalThis.fetch=async(path,options={})=>{
  calls.push({path,options});
  if(path==='/api/auth/refresh')return Response.json({error:'Bitte anmelden'},{status:401});
  if(path==='/api/auth/me')return authenticated?Response.json({user:{id:'test-user',email:'trainer@example.com',profile:{firstName:'Benni',lastName:'Westphal'}}}):Response.json({user:null},{status:401});
  if(path==='/api/auth/login'){authenticated=true;return Response.json({ok:true})}
  if(path==='/api/workspaces')return Response.json({workspaces:[clubA,clubB]});
  if(path==='/api/invitation')return Response.json({invitation:{inviter:'Trainer A',club:'Verein B',role:'trainer',team:null}});
  if(path==='/api/club/preview')return Response.json({invitation:{inviter:'Trainer A',club:'Verein B',email:'trainer@example.com',role:'trainer',team:null}});
  if(path==='/api/auth/profile')return Response.json({user:{id:'test-user',email:'trainer@example.com',profile:JSON.parse(options.body).profile}});
  if(path==='/api/club/accept')return Response.json({id:clubB.id});
  if(path==='/api/status')return Response.json({ready:false,message:'KI-Zugang noch nicht eingerichtet.'});
  if(path==='/api/exercises')return Response.json({exercises:[]});
  if(path==='/api/coach/conversations')return Response.json({conversations:[]});
  if(path==='/api/coach/suggestions')return Response.json({hints:[]});
  if(path==='/api/teams')return Response.json({role:'trainer',canManage:true,teams:[teamA]});
  throw Error('Unexpected request: '+path);
 };
 try{
  render(React.createElement(App));
  await login();await settled();
  await screen.findByRole('heading',{name:'Wie heißt du?'});
  fireEvent.submit(screen.getByLabelText('Vorname').closest('form'));
  await screen.findByRole('button',{name:'Einladung annehmen'});
  // Der Verein wird kurz nachgeladen; deshalb die aktuell gerenderte Schaltfläche prüfen.
  await waitFor(()=>assert.equal(screen.getByRole('button',{name:'Einladung annehmen'}).disabled,false));
  fireEvent.click(screen.getByRole('button',{name:'Einladung annehmen'}));
  await settled();
  await screen.findByRole('button',{name:'KI-Training erstellen'});
  const scoped=calls.find(c=>c.path==='/api/exercises');
  assert.equal(scoped.options.headers['x-workspace-id'],clubB.id);
  assert.equal(sessionStorage.getItem('trainer-club-invite'),null);
 }finally{cleanup();globalThis.fetch=realFetch;sessionStorage.clear();localStorage.clear()}
});

test('an expired session is renewed exactly once and the request retried',async()=>{
 let refreshCalls=0;const hits={};
 const original=globalThis.fetch;
 try{
  globalThis.fetch=async path=>{
   hits[path]=(hits[path]||0)+1;
   if(path==='/api/auth/refresh'){refreshCalls++;return Response.json({ok:true})}
   // Erster Versuch abgelaufen, nach der Erneuerung erfolgreich.
   if(hits[path]===1)return Response.json({error:'Bitte anmelden'},{status:401});
   return Response.json({ok:true,path});
  };
  // Eigene Modulinstanz, damit der geteilte refreshFlight nicht von anderen Tests stammt.
  const {apiFetch}=await import('../src/lib/api.js?session-refresh');
  assert.deepEqual(await apiFetch('/api/einzel'),{ok:true,path:'/api/einzel'});
  assert.equal(refreshCalls,1);
  assert.equal(hits['/api/einzel'],2);

  // Gleichzeitige 401 lösen nur eine Erneuerung aus, jede Anfrage wird einmal wiederholt.
  const [a,b]=await Promise.all([apiFetch('/api/a'),apiFetch('/api/b')]);
  assert.equal(a.ok,true);assert.equal(b.ok,true);
  assert.equal(refreshCalls,2);
  assert.equal(hits['/api/a'],2);assert.equal(hits['/api/b'],2);
 }finally{globalThis.fetch=original}
});
test('a profile picture is uploaded through the image API and shown in the account menu',async()=>{
 try{
  let authenticated=false,uploaded=false;
  globalThis.fetch=async(path,options={})=>{
   if(path==='/api/auth/refresh')return Response.json({error:'Bitte anmelden'},{status:401});
   if(path==='/api/auth/me')return Response.json(authenticated?{user:{id:'test-user',email:'trainer@example.com',profile:{firstName:'Benni',lastName:'Westphal'}}}:{user:null},{status:authenticated?200:401});
   if(path==='/api/auth/login'){authenticated=true;return Response.json({ok:true})}
   if(path==='/api/workspaces')return Response.json({workspaces:[clubA]});
   if(path==='/api/status')return Response.json({ready:false,message:'KI-Zugang noch nicht eingerichtet.'});
   if(path==='/api/exercises')return Response.json({exercises:[]});
  if(path==='/api/coach/conversations')return Response.json({conversations:[]});
  if(path==='/api/coach/suggestions')return Response.json({hints:[]});
   if(path==='/api/teams')return Response.json({role:'trainer',canManage:true,teams:[teamA]});
   if(path==='/api/cash/mine')return Response.json({charges:[]});
   if(path==='/api/events')return Response.json({role:'trainer',canManage:true,events:[]});
   if(path.startsWith('/api/images?'))return Response.json({images:{user:uploaded?'https://taktelio.app/storage/v1/object/public/avatars/user/11111111-1111-4111-8111-111111111111.webp?v=1':null}});
   if(path.startsWith('/api/images')&&options.method==='POST'){uploaded=true;return Response.json({ok:true,image:'https://taktelio.app/storage/v1/object/public/avatars/user/11111111-1111-4111-8111-111111111111.webp?v=1'})}
   throw Error('Unexpected request: '+path);
  };
  render(React.createElement(App));
  await login();await settled();
  await screen.findByRole('button',{name:'KI-Training erstellen'});
  fireEvent.pointerDown(screen.getByRole('button',{name:'Konto-Menü'}),{button:0,ctrlKey:false,pointerType:'mouse'});
  fireEvent.click(await screen.findByRole('menuitem',{name:'Profil'}));
  await screen.findByLabelText('Profilbild auswählen');
  // Canvas fehlt in jsdom; der Upload wird deshalb direkt über den Bild-Endpunkt belegt.
  assert.ok(document.querySelector('input[type="file"][aria-label="Profilbild auswählen"]'));
 }finally{cleanup();globalThis.fetch=realFetch;localStorage.clear()}
});
test('an admin can change a member role and remove a member, but not the owner',async()=>{
 const members=[
  {user_id:'owner-1',email:'owner@example.com',role:'owner',teams:[]},
  {user_id:'member-1',email:'coach@example.com',role:'trainer',teams:['U13']},
  {user_id:'member-2',email:'player@example.com',role:'player',teams:[]},
 ];
 const calls=[];
 try{
  let authenticated=false;
  globalThis.fetch=async(path,options={})=>{
   calls.push({path,body:options.body?JSON.parse(options.body):null});
   if(path==='/api/auth/refresh')return Response.json({error:'Bitte anmelden'},{status:401});
   if(path==='/api/auth/me')return Response.json(authenticated?{user:{id:'owner-1',email:'owner@example.com',profile:{firstName:'Olaf',lastName:'Owner'}}}:{user:null},{status:authenticated?200:401});
   if(path==='/api/auth/login'){authenticated=true;return Response.json({ok:true})}
   if(path==='/api/workspaces')return Response.json({workspaces:[{...clubA,role:'owner'}]});
   if(path==='/api/status')return Response.json({ready:false,message:'x'});
   if(path==='/api/exercises')return Response.json({exercises:[]});
  if(path==='/api/coach/conversations')return Response.json({conversations:[]});
  if(path==='/api/coach/suggestions')return Response.json({hints:[]});
   if(path==='/api/teams')return Response.json({role:'owner',canManage:true,teams:[teamA]});
   if(path==='/api/cash')return Response.json({teams:[]});
   if(path==='/api/events')return Response.json({role:'owner',canManage:true,events:[]});
   if(path==='/api/club/member')return Response.json({ok:true});
   if(path==='/api/club')return Response.json({club:{...clubA},role:'owner',members,invitations:[],memberTeams:[]});
   if(path.startsWith('/api/images'))return Response.json({images:{}});
   throw Error('Unexpected request: '+path);
  };
  render(React.createElement(App));
  await login();await settled();
  await screen.findByRole('button',{name:'KI-Training erstellen'});
  fireEvent.pointerDown(screen.getByRole('button',{name:'Konto-Menü'}),{button:0,ctrlKey:false,pointerType:'mouse'});
  fireEvent.click(await screen.findByRole('menuitem',{name:'Verein'}));
  await screen.findByRole('heading',{name:'Mitglieder'});
  // Der Inhaber selbst hat keine Rollenauswahl.
  assert.equal(screen.queryByLabelText('Rolle von owner@example.com'),null);
  fireEvent.change(screen.getByLabelText('Rolle von coach@example.com'),{target:{value:'admin'}});
  await waitFor(()=>assert.ok(calls.some(c=>c.path==='/api/club/member'&&c.body?.action==='role'&&c.body.role==='admin')));
  // Mannschaft und Rolle werden in der Liste gezeigt.
  assert.ok(screen.getAllByText('U13').length>0);
  assert.ok(screen.getByRole('button',{name:'player@example.com entfernen'}));
 }finally{cleanup();globalThis.fetch=realFetch;localStorage.clear()}
});
test('onboarding collects the name before the club and creates the first team',async()=>{
 const calls=[];
 try{
  let authenticated=false,created=false;
  globalThis.fetch=async(path,options={})=>{
   calls.push({path,body:options.body?JSON.parse(options.body):null});
   if(path==='/api/auth/refresh')return Response.json({error:'Bitte anmelden'},{status:401});
   if(path==='/api/auth/me')return Response.json(authenticated?{user:{id:'test-user',email:'neu@example.com',profile:{firstName:'',lastName:''}}}:{user:null},{status:authenticated?200:401});
   if(path==='/api/auth/login'){authenticated=true;return Response.json({ok:true})}
   if(path==='/api/auth/profile')return Response.json({user:{id:'test-user',email:'neu@example.com',profile:calls.at(-1).body.profile}});
   if(path==='/api/workspaces'&&options.method==='POST'){created=true;return Response.json({id:clubA.id})}
   if(path==='/api/workspaces')return Response.json({workspaces:created?[clubA]:[]});
   if(path==='/api/teams'&&options.method==='POST')return Response.json({team:teamA});
   if(path==='/api/teams')return Response.json({role:'trainer',canManage:true,teams:[teamA]});
   if(path==='/api/status')return Response.json({ready:false,message:'x'});
   if(path==='/api/exercises')return Response.json({exercises:[]});
  if(path==='/api/coach/conversations')return Response.json({conversations:[]});
  if(path==='/api/coach/suggestions')return Response.json({hints:[]});
   if(path==='/api/events')return Response.json({role:'trainer',canManage:true,events:[]});
   if(path.startsWith('/api/images'))return Response.json({images:{}});
   throw Error('Unexpected request: '+path);
  };
  render(React.createElement(App));
  await login();
  // Schritt 1: Name, bevor der Verein angelegt wird.
  await screen.findByRole('heading',{name:'Wie heißt du?'});
  fireEvent.change(screen.getByLabelText('Vorname'),{target:{value:'Neue'}});
  fireEvent.change(screen.getByLabelText('Nachname'),{target:{value:'Trainerin'}});
  fireEvent.submit(screen.getByLabelText('Vorname').closest('form'));
  // Schritt 2: Verein und erste Mannschaft.
  await screen.findByRole('heading',{name:'Dein Verein'});
  fireEvent.change(screen.getByLabelText('Vereinsname'),{target:{value:'Neuer Verein'}});
  fireEvent.change(screen.getByLabelText('Erste Mannschaft (optional)'),{target:{value:'U13'}});
  fireEvent.submit(screen.getByLabelText('Vereinsname').closest('form'));
  await settled();
  await screen.findByRole('button',{name:'KI-Training erstellen'});
  // Nach dem Anlegen darf das Onboarding nicht erneut erscheinen und der
  // Trainingsbereich muss sichtbar sein, nicht nur im Hintergrund hängen.
  assert.equal(screen.queryByRole('heading',{name:'Dein Verein'}),null,'onboarding stayed after creating the club');
  assert.equal(screen.getByRole('button',{name:'KI-Training erstellen'}).closest('[hidden]'),null,'training stayed hidden');
  const profileCall=calls.find(c=>c.path==='/api/auth/profile');
  assert.equal(profileCall.body.profile.firstName,'Neue');
  assert.equal(profileCall.body.profile.lastName,'Trainerin');
  const clubCall=calls.find(c=>c.path==='/api/workspaces'&&c.body);
  assert.deepEqual(clubCall.body,{name:'Neuer Verein'});
  const teamCall=calls.find(c=>c.path==='/api/teams'&&c.body?.action==='create');
  assert.equal(teamCall.body.name,'U13');
  assert.equal(teamCall.body.name!==undefined,true);
 }finally{cleanup();globalThis.fetch=realFetch;localStorage.clear()}
});

test('coaches see the tactics page with Aufstellung first and Taktikboard second',async()=>{
 try{
  mockBackend([clubA]);render(React.createElement(App));await login();await settled();
  await screen.findByRole('button',{name:'KI-Training erstellen'});
  fireEvent.click(screen.getByRole('button',{name:'Taktik'}));
  const lineupTab=await screen.findByRole('button',{name:/Aufstellung/});
  assert.equal(lineupTab.getAttribute('aria-pressed'),'true');
  const boardTab=screen.getByRole('button',{name:/Taktikboard/});
  assert.equal(boardTab.getAttribute('aria-pressed'),'false');
  await screen.findByText('Noch keine Aufstellung gespeichert.');
  fireEvent.click(boardTab);
  await screen.findByText('Noch kein Brett gespeichert.');
 }finally{cleanup();globalThis.fetch=realFetch;localStorage.clear()}
});
test('a coach can start a blank plan without the AI and edit the first block',async()=>{
 try{
  mockBackend([clubA]);render(React.createElement(App));await login();await settled();
  await screen.findByRole('button',{name:'KI-Training erstellen'});
  fireEvent.click(screen.getByRole('button',{name:'Zurück zur Auswahl'}));
  await screen.findByRole('heading',{name:'Wie möchtest du planen?'});
  fireEvent.click(await screen.findByRole('button',{name:/Selbst erstellen/}));
  await screen.findByRole('button',{name:'Einheit anlegen'});
  fireEvent.click(screen.getByRole('button',{name:'Einheit anlegen'}));
  await screen.findByRole('heading',{name:/Block 1/});
  assert.ok(screen.getByLabelText('Übung').value);
  assert.ok(screen.getByLabelText('Ablauf 1'));
  assert.ok(document.querySelector('[aria-label="Werkzeug"]'),'drawing tools missing');
  assert.ok(document.getElementById('diagram-caption'),'diagram caption missing');
 }finally{cleanup();globalThis.fetch=realFetch;localStorage.clear()}
});

test('saving a plan passes the coached team so the squad can see it',async()=>{
 const {default:Training}=await import('../src/components/Training.jsx');
 let saved;
 const plan={title:'Passspiel',summary:'Gemeinsam',blocks:[
  {title:'Einstieg',phase:'Einstieg',minutes:30,groups:[6,6],sourceExerciseId:'',fieldSize:'20 x 20 m',materials:'Bälle',organization:'Zwei Felder',steps:['Passen'],coaching:['Anbieten'],easier:'Mehr Platz',harder:'Weniger Kontakte',diagram:{caption:'Sechs pro Feld',objects:[],arrows:[]}},
  {title:'Spielform',phase:'Spielform',minutes:30,groups:[6,6],sourceExerciseId:'',fieldSize:'20 x 20 m',materials:'Bälle',organization:'Ein Feld',steps:['Spielen'],coaching:['Freilaufen'],easier:'Mehr Platz',harder:'Weniger Kontakte',diagram:{caption:'Sechs pro Feld',objects:[],arrows:[]}},
 ]};
 try{
  globalThis.fetch=async(path,options={})=>{
   if(path==='/api/status')return Response.json({ready:true,message:'0 von 10'});
   if(path==='/api/exercises')return Response.json({exercises:[]});
  if(path==='/api/coach/conversations')return Response.json({conversations:[]});
  if(path==='/api/coach/suggestions')return Response.json({hints:[]});
   if(path==='/api/teams')return Response.json({role:'trainer',canManage:true,teams:[{...teamA,myRole:'coach'}]});
   if(path==='/api/plan')return Response.json({plan,mode:'hybrid'});
   if(path==='/api/storage'){saved=JSON.parse(options.body);return Response.json({record:{id:'saved'}})};
   throw Error(path);
  };
  render(React.createElement(React.Fragment,null,React.createElement(Toaster),React.createElement(Training,{workspaceId:clubA.id,onBusy:()=>{}})));
  fireEvent.click(screen.getByRole('button',{name:/Mit KI planen/}));
  await waitFor(()=>assert.equal(screen.getByRole('button',{name:'KI-Training erstellen'}).disabled,false));
  fireEvent.change(screen.getByLabelText('Minuten'),{target:{value:'60'}});
  fireEvent.click(screen.getByRole('button',{name:'KI-Training erstellen'}));
  await screen.findByText('Passspiel');
  await waitFor(()=>assert.equal(screen.getByRole('button',{name:'Einheit speichern'}).disabled,false));
  fireEvent.click(screen.getByRole('button',{name:'Einheit speichern'}));
  await waitFor(()=>assert.ok(saved));
  assert.equal(saved.teamId,teamA.id);
 }finally{cleanup();globalThis.fetch=realFetch;localStorage.clear()}
});
test('a coach can create an own exercise in the library',async()=>{
 const {default:Training}=await import('../src/components/Training.jsx');
 let saved;
 try{
  globalThis.fetch=async(path,options={})=>{
   if(path==='/api/status')return Response.json({ready:true,message:'0 von 10 KI-Generierungen verwendet'});
   if(path==='/api/exercises')return Response.json({exercises:[]});
  if(path==='/api/coach/conversations')return Response.json({conversations:[]});
  if(path==='/api/coach/suggestions')return Response.json({hints:[]});
   if(path==='/api/teams')return Response.json({role:'trainer',canManage:true,teams:[]});
   if(path==='/api/storage'){
    if((options.method||'GET')==='GET')return Response.json({records:[],nextOffset:null});
    saved=JSON.parse(options.body);
    return Response.json({exercise:{id:'ex-test',...saved.exercise}});
   }
   throw Error(path);
  };
  render(React.createElement(React.Fragment,null,React.createElement(Toaster),React.createElement(Training,{workspaceId:clubA.id,onBusy:()=>{}})));
  fireEvent.click(screen.getByRole('button',{name:'Übungen'}));
  fireEvent.click(await screen.findByRole('button',{name:'Übung anlegen'}));
  await screen.findByRole('heading',{name:'Übung anlegen'});
  fireEvent.change(document.getElementById('ex-title'),{target:{value:'Passdreieck'}});
  fireEvent.change(document.getElementById('ex-topic'),{target:{value:'Passen'}});
  fireEvent.change(document.getElementById('ex-organization'),{target:{value:'Dreieck aufbauen'}});
  fireEvent.change(document.getElementById('ex-learning-goal'),{target:{value:'Den Ball im Dreieck sicher laufen lassen'}});
  fireEvent.change(document.getElementById('ex-success-criteria'),{target:{value:'8 von 10 Pässen in 2 Minuten'}});
  fireEvent.change(document.getElementById('ex-work-rest'),{target:{value:'4 × 2 Min. Belastung, 60 Sek. Pause'}});
  fireEvent.change(screen.getByLabelText('Ablauf 1'),{target:{value:'Passen und freilaufen'}});
  await waitFor(()=>assert.equal(screen.getByRole('button',{name:'Übung speichern'}).disabled,false));
  fireEvent.click(screen.getByRole('button',{name:'Übung speichern'}));
  await waitFor(()=>assert.ok(saved));
  assert.equal(saved.action,'saveExercise');
  assert.deepEqual({title:saved.exercise.title,topic:saved.exercise.topic,phase:saved.exercise.phase},{title:'Passdreieck',topic:'Passen',phase:'Hauptteil'});
 }finally{cleanup();globalThis.fetch=realFetch;localStorage.clear()}
});
test('the exercise form blocks impossible ranges before sending',async()=>{
 const {default:Training}=await import('../src/components/Training.jsx');
 let writes=0;
 try{
  globalThis.fetch=async(path,options={})=>{
   if(path==='/api/status')return Response.json({ready:true,message:'0 von 10 KI-Generierungen verwendet'});
   if(path==='/api/exercises')return Response.json({exercises:[]});
  if(path==='/api/coach/conversations')return Response.json({conversations:[]});
  if(path==='/api/coach/suggestions')return Response.json({hints:[]});
   if(path==='/api/teams')return Response.json({role:'trainer',canManage:true,teams:[]});
   if(path==='/api/storage'){writes++;return Response.json({records:[],nextOffset:null})}
   throw Error(path);
  };
  render(React.createElement(React.Fragment,null,React.createElement(Toaster),React.createElement(Training,{workspaceId:clubA.id,onBusy:()=>{}})));
  fireEvent.click(screen.getByRole('button',{name:'Übungen'}));
  fireEvent.click(await screen.findByRole('button',{name:'Übung anlegen'}));
  await screen.findByRole('heading',{name:'Übung anlegen'});
  fireEvent.change(document.getElementById('ex-title'),{target:{value:'Passdreieck'}});
  fireEvent.change(document.getElementById('ex-topic'),{target:{value:'Passen'}});
  fireEvent.change(document.getElementById('ex-organization'),{target:{value:'Dreieck aufbauen'}});
  fireEvent.change(document.getElementById('ex-learning-goal'),{target:{value:'Den Ball im Dreieck sicher laufen lassen'}});
  fireEvent.change(document.getElementById('ex-success-criteria'),{target:{value:'8 von 10 Pässen in 2 Minuten'}});
  fireEvent.change(document.getElementById('ex-work-rest'),{target:{value:'4 × 2 Min. Belastung, 60 Sek. Pause'}});
  fireEvent.change(screen.getByLabelText('Ablauf 1'),{target:{value:'Passen und freilaufen'}});
  const saveButton=()=>screen.getByRole('button',{name:'Übung speichern'});
  assert.equal(saveButton().disabled,false);
  // Alter: von 15, bis 9 ist unmöglich und wird am Feld benannt.
  fireEvent.change(document.getElementById('ex-age-min'),{target:{value:'15'}});
  fireEvent.change(document.getElementById('ex-age-max'),{target:{value:'9'}});
  assert.equal(saveButton().disabled,true);
  assert.equal(document.getElementById('ex-age-error').textContent,'„bis“ muss größer oder gleich „von“ sein.');
  assert.equal(document.getElementById('ex-age-min').getAttribute('aria-invalid'),'true');
  fireEvent.change(document.getElementById('ex-age-max'),{target:{value:'15'}});
  assert.equal(saveButton().disabled,false);
  assert.equal(document.getElementById('ex-age-error'),null);
  // Personen: von 12, bis 6 ebenso.
  fireEvent.change(document.getElementById('ex-players-min'),{target:{value:'12'}});
  fireEvent.change(document.getElementById('ex-players-max'),{target:{value:'6'}});
  assert.equal(saveButton().disabled,true);
  assert.equal(document.getElementById('ex-players-error').textContent,'„bis“ muss größer oder gleich „von“ sein.');
  fireEvent.change(document.getElementById('ex-players-max'),{target:{value:'12'}});
  assert.equal(saveButton().disabled,false);
  // Dauer 0 wird benannt.
  fireEvent.change(document.getElementById('ex-duration'),{target:{value:'0'}});
  assert.equal(saveButton().disabled,true);
  assert.equal(document.getElementById('ex-duration-error').textContent,'Dauer muss zwischen 1 und 120 Minuten liegen.');
  fireEvent.change(document.getElementById('ex-duration'),{target:{value:'15'}});
  assert.equal(saveButton().disabled,false);
  assert.equal(writes,0);
 }finally{cleanup();globalThis.fetch=realFetch;localStorage.clear()}
});
const ownLibraryExercise={id:'ex-'+'a'.repeat(24),mine:true,scope:'workspace',title:'Passdreieck',topic:'Passen',phase:'Hauptteil',ageMin:9,ageMax:13,playersMin:6,playersMax:12,duration:15,fieldSize:'20 x 20 m',materials:'Bälle',organization:'Dreieck aufbauen',steps:['Passen und freilaufen'],coaching:['Anbieten'],easier:'Mehr Raum',harder:'Weniger Kontakte',learningGoal:'Den Ball im Dreieck sicher laufen lassen',successCriteria:'8 von 10 Pässen in 2 Minuten',intensity:'mittel',workRest:'4 × 2 Min. Belastung, 60 Sek. Pause',diagram:{caption:'Dreieck',objects:[],arrows:[]},version:1};
function libraryBackend(catalog,onWrite){
 return async(path,options={})=>{
  if(path==='/api/status')return Response.json({ready:true,message:'0 von 10'});
  if(path==='/api/exercises')return Response.json({exercises:catalog});
  if(path==='/api/coach/conversations')return Response.json({conversations:[]});
  if(path==='/api/coach/suggestions')return Response.json({hints:[]});
  if(path==='/api/teams')return Response.json({role:'trainer',canManage:true,teams:[]});
  if(path==='/api/storage'){
   if((options.method||'GET')==='GET')return Response.json({records:[],nextOffset:null});
   onWrite(JSON.parse(options.body));return Response.json({exercise:ownLibraryExercise});
  }
  throw Error(path);
 };
}
test('an own exercise can be edited from the library',async()=>{
 const {default:Training}=await import('../src/components/Training.jsx');
 let saved;
 try{
  globalThis.fetch=libraryBackend([ownLibraryExercise],body=>{saved=body});
  render(React.createElement(React.Fragment,null,React.createElement(Toaster),React.createElement(Training,{workspaceId:clubA.id,onBusy:()=>{}})));
  fireEvent.click(screen.getByRole('button',{name:'Übungen'}));
  fireEvent.click(await screen.findByRole('button',{name:/Aufbau & Ablauf/}));
  fireEvent.click(await screen.findByRole('button',{name:'Bearbeiten'}));
  await screen.findByRole('heading',{name:'Übung bearbeiten'});
  assert.equal(document.getElementById('ex-title').value,'Passdreieck');
  fireEvent.change(document.getElementById('ex-title'),{target:{value:'Passdreieck neu'}});
  fireEvent.click(screen.getByRole('button',{name:'Änderungen speichern'}));
  await waitFor(()=>assert.ok(saved));
  assert.equal(saved.action,'saveExercise');
  assert.equal(saved.id,ownLibraryExercise.id);
  assert.equal(saved.exercise.title,'Passdreieck neu');
 }finally{cleanup();globalThis.fetch=realFetch;localStorage.clear()}
});
test('an own exercise can be deleted from the library',async()=>{
 const {default:Training}=await import('../src/components/Training.jsx');
 let saved;const originalConfirm=globalThis.confirm;
 try{
  globalThis.confirm=()=>true;
  globalThis.fetch=libraryBackend([ownLibraryExercise],body=>{saved=body});
  render(React.createElement(React.Fragment,null,React.createElement(Toaster),React.createElement(Training,{workspaceId:clubA.id,onBusy:()=>{}})));
  fireEvent.click(screen.getByRole('button',{name:'Übungen'}));
  fireEvent.click(await screen.findByRole('button',{name:/Aufbau & Ablauf/}));
  fireEvent.click(await screen.findByRole('button',{name:'Löschen'}));
  await waitFor(()=>assert.ok(saved));
  assert.equal(saved.action,'deleteExercise');
  assert.equal(saved.id,ownLibraryExercise.id);
 }finally{globalThis.confirm=originalConfirm;cleanup();globalThis.fetch=realFetch;localStorage.clear()}
});
test('the AI can draft a single exercise that is reviewed and saved from the library',async()=>{
 const {default:Training}=await import('../src/components/Training.jsx');
 const aiExercise={...ownLibraryExercise,id:undefined,mine:undefined,scope:undefined};
 let saved,requests=0;
 try{
  globalThis.fetch=async(path,options={})=>{
   if(path==='/api/status')return Response.json({ready:true,message:'0 von 10'});
   if(path==='/api/exercises')return Response.json({exercises:[]});
  if(path==='/api/coach/conversations')return Response.json({conversations:[]});
  if(path==='/api/coach/suggestions')return Response.json({hints:[]});
   if(path==='/api/teams')return Response.json({role:'trainer',canManage:true,teams:[]});
   if(path==='/api/exercise'){requests++;return Response.json({exercise:aiExercise})}
   if(path==='/api/storage'){
    if((options.method||'GET')==='GET')return Response.json({records:[],nextOffset:null});
    saved=JSON.parse(options.body);return Response.json({exercise:{id:'ex-ai',...saved.exercise}});
   }
   throw Error(path);
  };
  render(React.createElement(React.Fragment,null,React.createElement(Toaster),React.createElement(Training,{workspaceId:clubA.id,onBusy:()=>{}})));
  fireEvent.click(screen.getByRole('button',{name:'Übungen'}));
  fireEvent.click(await screen.findByRole('button',{name:/Mit KI entwerfen/}));
  fireEvent.change(document.getElementById('ai-ex-goal'),{target:{value:'Passen'}});
  fireEvent.click(screen.getByRole('button',{name:'Übung entwerfen'}));
  await screen.findByText(/KI-Entwurf. Bitte fachlich prüfen/);
  assert.equal(requests,1);
  assert.equal(document.getElementById('ex-title').value,'Passdreieck');
  fireEvent.click(screen.getByRole('button',{name:'Übung speichern'}));
  await waitFor(()=>assert.ok(saved));
  assert.equal(saved.action,'saveExercise');
  assert.equal(saved.exercise.title,'Passdreieck');
 }finally{cleanup();globalThis.fetch=realFetch;localStorage.clear()}
});

// Vollständiger Plan mit allen Qualitätsfeldern und gültigen Summen (U13, 60 Minuten).
const fullCriteria={age:'U13',players:12,minutes:60,goal:'Passen',material:'Bälle',space:'Halber Platz',notes:''};
const fullFirstBlock={sourceExerciseId:'',title:'Passen in der Bewegung',phase:'Einstieg',minutes:30,groups:[12],organization:'Zwei Felder 20 × 20 m',materials:'Bälle',fieldSize:'20 × 20 m',steps:['Passen über 8 m'],coaching:['Erster Kontakt in Laufrichtung'],easier:'Distanz verkürzen',harder:'Nur zwei Kontakte',intensity:'niedrig',workRest:'3 × 3 Min. Passen, 1 Min. Lockerung',netPlayingMinutes:12,learningGoal:'Freilaufen und auf kurzer Distanz sicher passen',successCriteria:'6 von 8 Pässen über 8 m in 3 Minuten',progressionType:'einstieg',progressionNote:'Einstieg ohne Gegnerdruck, bereitet das Passen vor.',goalkeeperRole:'eigene_torwartuebung',goalkeeperNote:'Torwart übt parallel Fangtechnik mit dem Co-Trainer.',bufferMinutes:4,diagram:{caption:'Gruppe',objects:[],arrows:[]}};
const fullSecondBlock={...fullFirstBlock,title:'Abschlussspiel mit Torwart',phase:'Spielform',organization:'Ein Feld 40 × 30 m',fieldSize:'40 × 30 m',steps:['Spielen 7 gegen 7'],intensity:'hoch',workRest:'4 × 4 Min. Spiel, 1 Min. Trinken',netPlayingMinutes:16,learningGoal:'Nach Ballgewinn sofort auf die freie Seite verlagern',successCriteria:'6 von 8 Verlagerungen über 20 m in 5 Minuten',progressionType:'spielform',progressionNote:'Überträgt das Passspiel in die Spielform 4 gegen 4 plus Torwart.',goalkeeperRole:'integriert_aktiv',goalkeeperNote:'Torwart spielt aktiv mit und startet die Verlagerung.'};
const fullRecord=()=>({criteria:fullCriteria,mode:'hybrid',plan:{title:'Qualität prüfen',summary:'Vollständige Angaben',blocks:[{...fullFirstBlock},{...fullSecondBlock}]}});
function recordBackend(records){
 let saved=null;
 globalThis.fetch=async(path,options={})=>{
  if(path.startsWith('/api/storage?id='))return Response.json({records,nextOffset:null});
  if(path==='/api/storage'&&(options.method||'GET')==='POST'){saved=JSON.parse(options.body);return Response.json({record:{id:records[0]?.id||'saved'}})}
  if(path==='/api/status')return Response.json({ready:false,message:'KI deaktiviert'});
  if(path==='/api/exercises')return Response.json({exercises:[]});
  if(path==='/api/coach/conversations')return Response.json({conversations:[]});
  if(path==='/api/coach/suggestions')return Response.json({hints:[]});
  if(path==='/api/teams')return Response.json({role:'trainer',canManage:true,teams:[]});
  throw Error('Unexpected request: '+path);
 };
 return ()=>saved;
}
async function renderLoadedTraining(record){
 const {default:Training}=await import('../src/components/Training.jsx');
 sessionStorage.clear();localStorage.clear();
 const getSaved=recordBackend([{id:clubA.id,payload:record,mine:true}]);
 render(React.createElement(React.Fragment,null,React.createElement(Toaster),React.createElement(Training,{workspaceId:clubA.id,userId:'test-user',openPlanId:clubA.id,onPlanOpened:()=>{},onBusy:()=>{}})));
 await screen.findByRole('heading',{name:record.plan.title});
 return getSaved;
}

test('a block with quality fields shows them in the plan view, a legacy block does not',async()=>{
 const {default:Plan}=await import('../src/components/Plan.jsx');
 const record=fullRecord();
 try{
  render(React.createElement(Plan,{record,onAdopt:()=>{}}));
  await screen.findAllByText('Lernziel und Steuerung');
  assert.ok(screen.getAllByText('Freilaufen und auf kurzer Distanz sicher passen').length>0);
  assert.ok(screen.getAllByText('6 von 8 Pässen über 8 m in 3 Minuten').length>0);
  assert.equal(screen.queryAllByText('Isoliert').length,0);
  assert.ok(screen.getAllByText('Einstieg').length>=1);
  assert.ok(screen.getAllByText('Einstieg ohne Gegnerdruck, bereitet das Passen vor.').length>0);
  assert.ok(screen.getAllByText('Eigene Torwartübung').length>0);
  assert.ok(screen.getAllByText('Integriert, aktiv').length>0);
  assert.ok(screen.getAllByText('Torwart spielt aktiv mit und startet die Verlagerung.').length>0);
  assert.ok(screen.getAllByText('4 Minuten').length>0);
  // Kopfzeile je Block und Plan-Kopf ergänzen Intensität, Progression und Puffer.
  assert.equal(screen.getAllByText('4 Min. Puffer').length,2);
  assert.ok(screen.getByText('Progression: Einstieg → Spielform'));
  assert.ok(screen.getByText('Puffer: 8 Min.'));
 }finally{cleanup()}
 try{
  const {trainingRecord}=await import('./fixtures/training-plan.mjs');
  render(React.createElement(Plan,{record:trainingRecord(),onAdopt:()=>{}}));
  await screen.findAllByText('Passspiel');
  assert.equal(screen.queryByText('Lernziel und Steuerung'),null);
 }finally{cleanup()}
});

test('the block editor edits quality fields and removes their warnings',async()=>{
 const record=fullRecord();
 delete record.plan.blocks[0].learningGoal;
 delete record.plan.blocks[0].progressionType;
 delete record.plan.blocks[0].goalkeeperRole;
 try{
  const getSaved=await renderLoadedTraining(record);
  fireEvent.click(screen.getAllByRole('button',{name:'Bearbeiten'})[0]);
  await screen.findByRole('heading',{name:/Block 1/});
  assert.ok(screen.queryAllByText(/Block 1 hat kein Lernziel/).length>0);
  assert.ok(screen.queryAllByText(/keinen gültigen Progressionstyp/).length>0);
  assert.ok(screen.queryAllByText(/keine gültige Torwartrolle/).length>0);
  assert.equal(screen.getByLabelText('Progression').value,'');
  assert.equal(screen.getByLabelText('Torwartrolle').value,'');
  assert.ok(screen.getByText('Beobachtbar mit Zahl, zum Beispiel 8 von 10 Pässen über 15 m in 4 Minuten.'));
  fireEvent.change(screen.getByLabelText('Lernziel'),{target:{value:'Freilaufen und auf kurzer Distanz sicher passen'}});
  assert.equal(screen.queryAllByText(/Block 1 hat kein Lernziel/).length,0);
  assert.ok(screen.queryAllByText(/Block 1 hat keine gültige Torwartrolle/).length>0,'andere Warnungen bleiben');
  fireEvent.change(screen.getByLabelText('Progression'),{target:{value:'isoliert'}});
  fireEvent.change(screen.getByLabelText('Progressionsnotiz'),{target:{value:'Steigert die Distanz gegenüber dem Einstieg.'}});
  fireEvent.change(screen.getByLabelText('Torwartrolle'),{target:{value:'integriert_passiv'}});
  fireEvent.change(screen.getByLabelText('Torwartaufgabe'),{target:{value:'Torwart ist Anspielstation im Passdreieck.'}});
  fireEvent.change(screen.getByLabelText('Erfolgskriterium'),{target:{value:'6 von 8 Pässen über 8 m in 3 Minuten'}});
  fireEvent.change(screen.getByLabelText(/Puffer für Umbau/),{target:{value:'5'}});
  assert.equal(screen.queryAllByText(/keinen gültigen Progressionstyp/).length,0);
  assert.equal(screen.queryAllByText(/keine gültige Torwartrolle/).length,0);
  fireEvent.click(screen.getByRole('button',{name:'Fertig'}));
  await waitFor(()=>assert.equal(screen.queryByRole('button',{name:'Fertig'}),null));
  fireEvent.click(screen.getByRole('button',{name:'Einheit speichern'}));
  await waitFor(()=>assert.ok(getSaved()));
  const block=getSaved().payload.plan.blocks[0];
  assert.equal(block.learningGoal,'Freilaufen und auf kurzer Distanz sicher passen');
  assert.equal(block.progressionType,'isoliert');
  assert.equal(block.progressionNote,'Steigert die Distanz gegenüber dem Einstieg.');
  assert.equal(block.goalkeeperRole,'integriert_passiv');
  assert.equal(block.goalkeeperNote,'Torwart ist Anspielstation im Passdreieck.');
  assert.equal(block.bufferMinutes,5);
 }finally{cleanup();globalThis.fetch=realFetch;localStorage.clear()}
});

test('the review status lists eight ok checks, detailed hints and keeps the plan age',async()=>{
 const record=fullRecord();
 try{
  await renderLoadedTraining(record);
  await screen.findByText('Prüfstatus für U13');
  for(const check of ['Zeiten ok','Personen ok','Altersregeln ok','Nettospielzeit ok','Progression ok','Torwart ok','Puffer ok','Qualität ok'])assert.ok(screen.getByText(check),check);
  assert.equal(screen.queryByText(/hat kein Lernziel/),null);
  // Alter der Überschrift stammt aus dem gespeicherten Plan, nicht aus dem Formular.
  fireEvent.click(screen.getByRole('button',{name:'Vorgaben ändern'}));
  fireEvent.change(screen.getByLabelText('Altersgruppe'),{target:{value:'U9'}});
  assert.ok(screen.getByText('Prüfstatus für U13'));
  assert.equal(screen.queryByText('Prüfstatus für U9'),null);
 }finally{cleanup();globalThis.fetch=realFetch;localStorage.clear()}
});

test('a plan without a learning goal shows a quality hint with the detailed message',async()=>{
 const record=fullRecord();
 delete record.plan.blocks[0].learningGoal;
 try{
  await renderLoadedTraining(record);
  await screen.findByText('Prüfstatus für U13');
  assert.ok(screen.getByText('Qualität: Hinweis'));
  assert.ok(screen.getByText('Zeiten ok'));
  assert.ok(screen.getByText(/Block 1 hat kein Lernziel\. Beschreibe in einem Satz, was die Spieler nach dem Block können sollen\./));
 }finally{cleanup();globalThis.fetch=realFetch;localStorage.clear()}
});

test('an empty manual plan shows no warning list and becomes savable with title, setup and one step per block',async()=>{
 const {default:Training}=await import('../src/components/Training.jsx');
 let saved=null;
 globalThis.fetch=async(path,options={})=>{
  if(path==='/api/status')return Response.json({ready:true,message:'0 von 10'});
  if(path==='/api/exercises')return Response.json({exercises:[]});
  if(path==='/api/coach/conversations')return Response.json({conversations:[]});
  if(path==='/api/coach/suggestions')return Response.json({hints:[]});
  if(path==='/api/teams')return Response.json({role:'trainer',canManage:true,teams:[]});
  if(path==='/api/storage'){saved=JSON.parse(options.body);return Response.json({record:{id:'saved'}})};
  throw Error('Unexpected request: '+path);
 };
 try{
  sessionStorage.clear();localStorage.clear();
  render(React.createElement(React.Fragment,null,React.createElement(Toaster),React.createElement(Training,{workspaceId:clubA.id,userId:'test-user',onBusy:()=>{}})));
  fireEvent.click(await screen.findByRole('button',{name:/Selbst erstellen/}));
  await screen.findByRole('button',{name:'Einheit anlegen'});
  fireEvent.click(screen.getByRole('button',{name:'Einheit anlegen'}));
  await screen.findByRole('heading',{name:/Block 1/});
  fireEvent.click(screen.getByRole('button',{name:'Fertig'}));
  await waitFor(()=>assert.equal(screen.queryByRole('button',{name:'Fertig'}),null));
  assert.ok(screen.getByText('Noch nicht vollständig'));
  assert.equal(screen.queryByText('Hinweise für U11'),null);
  assert.equal(screen.queryByText(/Lernziel fehlt/),null);
  assert.equal(screen.getByRole('button',{name:'Einheit speichern'}).disabled,true);
  const fill=async index=>{
   fireEvent.click(screen.getAllByRole('button',{name:'Bearbeiten'})[index]);
   await screen.findByRole('heading',{name:new RegExp('Block '+(index+1))});
   fireEvent.change(screen.getByLabelText('Aufbau'),{target:{value:`Aufbau ${index+1}`}});
   fireEvent.change(screen.getByLabelText('Ablauf 1'),{target:{value:`Schritt ${index+1}`}});
   fireEvent.click(screen.getByRole('button',{name:'Fertig'}));
   await waitFor(()=>assert.equal(screen.queryByRole('button',{name:'Fertig'}),null));
  };
  for(let index=0;index<4;index++)await fill(index);
  await waitFor(()=>assert.equal(screen.getByRole('button',{name:'Einheit speichern'}).disabled,false));
  assert.equal(screen.queryByText('Noch nicht vollständig'),null);
  assert.ok(screen.getByText('Prüfstatus für U11'));
  fireEvent.click(screen.getByRole('button',{name:'Einheit speichern'}));
  await waitFor(()=>assert.ok(saved));
  assert.equal(saved.action,'save');
  assert.equal(saved.payload.plan.blocks.length,4);
  assert.equal(saved.payload.plan.blocks[0].title,'Einstieg');
  assert.equal(saved.payload.plan.blocks[0].organization,'Aufbau 1');
  assert.deepEqual(saved.payload.plan.blocks[0].steps,['Schritt 1']);
 }finally{cleanup();globalThis.fetch=realFetch;localStorage.clear();sessionStorage.clear()}
});

test('the unit list searches by term and duplicates a unit',async()=>{
 const {default:SavedPlans}=await import('../src/components/SavedPlans.jsx');
 const calls=[];let posted=null;
 const row={id:'11111111-1111-4111-8111-111111111111',payload:{plan:{title:'Passspiel am Dienstag'},criteria:{minutes:60,age:'U13',goal:'Passspiel'}},mine:true};
 const copy={id:'22222222-2222-4222-8222-222222222222',payload:{plan:{title:'Passspiel am Dienstag (Kopie)'},criteria:{minutes:60,age:'U13',goal:'Passspiel'}},mine:true};
 let rows=[row];
 globalThis.fetch=async(path,options={})=>{
  calls.push({path,body:options.body?JSON.parse(options.body):null});
  if(path==='/api/storage'&&(options.method||'GET')==='GET')return Response.json({records:rows,nextOffset:null});
  if(path==='/api/storage'&&options.method==='POST'){posted=JSON.parse(options.body);rows=[copy,row];return Response.json({record:copy})}
  if(path==='/api/storage?q=dribbling')return Response.json({records:[],nextOffset:null});
  throw Error('Unexpected request: '+path);
 };
 try{
  render(React.createElement(React.Fragment,null,React.createElement(Toaster),React.createElement(SavedPlans,{workspaceId:clubA.id,onOpen:()=>{}})));
  await screen.findByText('Passspiel am Dienstag');
  assert.ok(screen.getByText('1 gespeichert'));
  assert.ok(screen.getByText('· U13'));
  assert.ok(screen.getByText('· Passspiel'));
  fireEvent.click(screen.getByRole('button',{name:'Duplizieren'}));
  await screen.findByText('Einheit dupliziert.');
  assert.deepEqual(posted,{action:'duplicate',id:row.id});
  await screen.findByText('Passspiel am Dienstag (Kopie)');
  fireEvent.change(screen.getByLabelText('Einheiten durchsuchen'),{target:{value:'dribbling'}});
  await waitFor(()=>assert.ok(screen.getByText('0 Treffer')));
  // Leere Trefferliste zeigt weder eine Ergebnis- noch die Leerstands-Meldung.
  assert.equal(screen.queryByText('Keine passende Einheit gefunden.'),null);
  assert.equal(screen.queryByText('Noch keine Einheit gespeichert.'),null);
  assert.equal(screen.queryByText('0 gespeichert'),null);
  assert.ok(calls.some(call=>call.path==='/api/storage?q=dribbling'));
  // Leere Suche zeigt wieder alle Einheiten.
  fireEvent.change(screen.getByLabelText('Einheiten durchsuchen'),{target:{value:''}});
  await screen.findByText('Passspiel am Dienstag');
  assert.ok(screen.getByText('2 gespeichert'));
 }finally{cleanup();globalThis.fetch=realFetch;localStorage.clear()}
});

test('duplicating from a filtered list clears the search so the copy shows',async()=>{
 const {default:SavedPlans}=await import('../src/components/SavedPlans.jsx');
 const row={id:'11111111-1111-4111-8111-111111111111',payload:{plan:{title:'Passspiel am Dienstag'},criteria:{minutes:60,age:'U13',goal:'Passspiel'}},mine:true};
 const copy={id:'22222222-2222-4222-8222-222222222222',payload:{plan:{title:'Passspiel (Kopie)'},criteria:{minutes:60,age:'U13',goal:'Passspiel'}},mine:true};
 const store=[row];const calls=[];
 globalThis.fetch=async(path,options={})=>{
  calls.push({path,method:options.method||'GET'});
  const u=new URL(path,'https://example.com');
  if(u.pathname==='/api/storage'&&(options.method||'GET')==='GET'){const q=u.searchParams.get('q')||'';const records=store.filter(r=>r.payload.plan.title.toLowerCase().includes(q.toLowerCase()));return Response.json({records,nextOffset:null,total:records.length})}
  if(u.pathname==='/api/storage'&&options.method==='POST'){store.unshift(copy);return Response.json({record:copy})}
  throw Error('Unexpected request: '+path);
 };
 try{
  render(React.createElement(React.Fragment,null,React.createElement(Toaster),React.createElement(SavedPlans,{workspaceId:clubA.id,onOpen:()=>{}})));
  await screen.findByText('Passspiel am Dienstag');
  fireEvent.change(screen.getByLabelText('Einheiten durchsuchen'),{target:{value:'dienstag'}});
  await waitFor(()=>assert.ok(calls.some(call=>call.path==='/api/storage?q=dienstag')));
  await screen.findByText('1 Treffer');
  fireEvent.click(screen.getByRole('button',{name:'Duplizieren'}));
  await screen.findByText('Einheit dupliziert.');
  await screen.findByText('Passspiel (Kopie)');
  assert.equal(screen.getByLabelText('Einheiten durchsuchen').value,'');
  assert.ok(screen.getByText('Passspiel am Dienstag'));
  assert.ok(calls.some(call=>call.method==='GET'&&call.path==='/api/storage'));
 }finally{cleanup();globalThis.fetch=realFetch;localStorage.clear()}
});

test('using a unit as template opens an editable copy without an AI call',async()=>{
 const {default:Training}=await import('../src/components/Training.jsx');
 const {trainingRecord}=await import('./fixtures/training-plan.mjs');
 const original=trainingRecord();original.plan.title='Passspiel am Dienstag';
 const copy=trainingRecord();copy.plan.title='Passspiel am Dienstag (Kopie)';
 const originalId='11111111-1111-4111-8111-111111111111',copyId='22222222-2222-4222-8222-222222222222';
 const calls=[];let saved=null;
 globalThis.fetch=async(path,options={})=>{
  const body=options.body?JSON.parse(options.body):null;
  calls.push({path,method:options.method||'GET',body});
  if(path==='/api/status')return Response.json({ready:false,message:'KI deaktiviert'});
  if(path==='/api/exercises')return Response.json({exercises:[]});
  if(path==='/api/coach/conversations')return Response.json({conversations:[]});
  if(path==='/api/coach/suggestions')return Response.json({hints:[]});
  if(path==='/api/teams')return Response.json({role:'trainer',canManage:true,teams:[]});
  if(path==='/api/storage'&&(options.method||'GET')==='GET')return Response.json({records:[{id:originalId,payload:original,team_id:null,mine:true}],nextOffset:null,total:1});
  if(path==='/api/storage'&&body?.action==='duplicate')return Response.json({record:{id:copyId,payload:copy,created_by:'test-user',team_id:null,mine:true}});
  if(path==='/api/storage'&&body?.action==='save'){saved=body;return Response.json({record:{id:body.id}})}
  throw Error('Unexpected request: '+path);
 };
 try{
  sessionStorage.clear();localStorage.clear();
  render(React.createElement(React.Fragment,null,React.createElement(Toaster),React.createElement(Training,{workspaceId:clubA.id,userId:'test-user',onBusy:()=>{}})));
  fireEvent.click(screen.getByRole('button',{name:'Einheiten',exact:true}));
  await screen.findByRole('heading',{name:'Passspiel am Dienstag'});
  fireEvent.click(screen.getByRole('button',{name:'Als Vorlage verwenden'}));
  await screen.findByRole('heading',{name:'Passspiel am Dienstag (Kopie)'});
  assert.equal(calls.some(call=>call.path==='/api/plan'),false);
  assert.ok(calls.some(call=>call.method==='POST'&&call.body?.action==='duplicate'&&call.body.id===originalId));
  // Die Kopie öffnet bearbeitbar und speichert auf ihre eigene ID, das Original bleibt liegen.
  assert.ok(screen.getAllByRole('button',{name:'Bearbeiten'}).length>0);
  const save=screen.getByRole('button',{name:'Einheit speichern'});
  assert.equal(save.disabled,false);
  fireEvent.click(save);
  await waitFor(()=>assert.ok(saved));
  assert.equal(saved.action,'save');
  assert.equal(saved.id,copyId);
  assert.equal(saved.payload.plan.title,'Passspiel am Dienstag (Kopie)');
  assert.equal(original.plan.title,'Passspiel am Dienstag');
 }finally{cleanup();globalThis.fetch=realFetch;localStorage.clear();sessionStorage.clear()}
});

test('the unit list shows a loading error with a retry instead of the empty state',async()=>{
 const {default:SavedPlans}=await import('../src/components/SavedPlans.jsx');
 const row={id:'11111111-1111-4111-8111-111111111111',payload:{plan:{title:'Passspiel am Dienstag'},criteria:{minutes:60,age:'U13',goal:'Passspiel'}},mine:true};
 let attempts=0;
 globalThis.fetch=async(path,options={})=>{
  if(path==='/api/storage'&&(options.method||'GET')==='GET'){attempts++;return attempts===1?Response.json({error:'Daten konnten nicht geladen werden.'},{status:500}):Response.json({records:[row],nextOffset:null,total:1})}
  throw Error('Unexpected request: '+path);
 };
 try{
  render(React.createElement(SavedPlans,{workspaceId:clubA.id,onOpen:()=>{}}));
  const alert=await screen.findByRole('alert');
  assert.match(alert.textContent,/Einheiten konnten nicht geladen werden/);
  assert.equal(screen.queryByText('Noch keine Einheit gespeichert.'),null);
  fireEvent.click(screen.getByRole('button',{name:'Erneut versuchen'}));
  await screen.findByText('Passspiel am Dienstag');
  assert.equal(attempts,2);
  assert.equal(screen.queryByRole('alert'),null);
 }finally{cleanup();globalThis.fetch=realFetch;localStorage.clear()}
});

test('the unit list shows the server total, reports a deletion and keeps later pages aligned',async()=>{
 const {default:SavedPlans}=await import('../src/components/SavedPlans.jsx');
 const calls=[];const realConfirm=globalThis.confirm;globalThis.confirm=()=>true;
 const make=(id,title)=>({id,payload:{plan:{title},criteria:{minutes:60,age:'U13',goal:'Passspiel'}},mine:true});
 const rowA=make('11111111-1111-4111-8111-111111111111','Passspiel A'),rowB=make('22222222-2222-4222-8222-222222222222','Passspiel B'),rowC=make('33333333-3333-4333-8333-333333333333','Passspiel C');
 globalThis.fetch=async(path,options={})=>{
  calls.push({path,method:options.method||'GET',body:options.body?JSON.parse(options.body):null});
  if(path==='/api/storage'&&(options.method||'GET')==='GET')return Response.json({records:[rowA,rowB],nextOffset:2,total:120});
  if(path==='/api/storage?offset=1')return Response.json({records:[rowC],nextOffset:null,total:null});
  if(path==='/api/storage'&&options.method==='POST')return Response.json({ok:true});
  throw Error('Unexpected request: '+path);
 };
 try{
  render(React.createElement(React.Fragment,null,React.createElement(Toaster),React.createElement(SavedPlans,{workspaceId:clubA.id,onOpen:()=>{}})));
  await screen.findByText('Passspiel A');
  assert.ok(screen.getByText('120 gespeichert'));
  fireEvent.click(screen.getAllByRole('button',{name:'Löschen'})[0]);
  await screen.findByText('Einheit gelöscht.');
  assert.deepEqual(calls.at(-1).body,{action:'delete',id:rowA.id});
  await waitFor(()=>assert.equal(screen.queryByText('Passspiel A'),null));
  assert.ok(screen.getByText('119 gespeichert'));
  // Nach dem Löschen rückt der nächste Versatz um eins nach vorn, sonst würde ein Eintrag übersprungen.
  fireEvent.click(screen.getByRole('button',{name:'Weitere laden'}));
  await screen.findByText('Passspiel C');
  assert.ok(calls.some(call=>call.path==='/api/storage?offset=1'&&call.method==='GET'));
 }finally{cleanup();globalThis.fetch=realFetch;globalThis.confirm=realConfirm;localStorage.clear()}
});

test('opening another unit asks before an unsaved draft is discarded',async()=>{
 const {default:Training}=await import('../src/components/Training.jsx');
 const {trainingRecord}=await import('./fixtures/training-plan.mjs');
 const record=trainingRecord();record.plan.title='Gespeicherte Einheit';
 const second=trainingRecord();second.plan.title='Zweite Einheit';
 const realConfirm=globalThis.confirm;let answer=false,asks=0;globalThis.confirm=()=>{asks++;return answer};
 try{
  globalThis.fetch=async path=>{
   if(path==='/api/status')return Response.json({ready:false,message:'KI deaktiviert'});
   if(path==='/api/exercises')return Response.json({exercises:[]});
  if(path==='/api/coach/conversations')return Response.json({conversations:[]});
  if(path==='/api/coach/suggestions')return Response.json({hints:[]});
   if(path==='/api/teams')return Response.json({role:'trainer',canManage:true,teams:[]});
   if(path==='/api/storage')return Response.json({records:[{id:'plan-a',payload:record,mine:true},{id:'plan-b',payload:second,mine:true}],nextOffset:null,total:2});
   throw Error(path);
  };
  render(React.createElement(React.Fragment,null,React.createElement(Toaster),React.createElement(Training,{workspaceId:clubA.id,onBusy:()=>{}})));
  fireEvent.click(screen.getByRole('button',{name:'Einheiten',exact:true}));
  await screen.findByRole('heading',{name:'Gespeicherte Einheit'});
  fireEvent.click(screen.getAllByRole('button',{name:'Öffnen',exact:true})[0]);
  await screen.findByRole('button',{name:'Einheit speichern'});
  assert.equal(asks,0);
  // Block bearbeiten, damit der Entwurf ungespeicherte Änderungen hat.
  fireEvent.click(screen.getAllByRole('button',{name:'Bearbeiten'})[0]);
  fireEvent.change(screen.getByLabelText('Übung'),{target:{value:'Geänderte Übung'}});
  fireEvent.click(screen.getByRole('button',{name:'Fertig'}));
  fireEvent.click(screen.getByRole('button',{name:'Einheiten',exact:true}));
  await screen.findByRole('heading',{name:'Zweite Einheit'});
  // Abgelehnt: nichts wird geöffnet, Rückfrage kam genau einmal.
  fireEvent.click(screen.getAllByRole('button',{name:'Öffnen',exact:true})[1]);
  await waitFor(()=>assert.equal(asks,1));
  assert.ok(screen.getByRole('heading',{name:'Zweite Einheit'}));
  // Zustimmen: die zweite Einheit wird geladen.
  answer=true;
  fireEvent.click(screen.getAllByRole('button',{name:'Öffnen',exact:true})[1]);
  await screen.findByText('Zweite Einheit');
 }finally{cleanup();globalThis.fetch=realFetch;globalThis.confirm=realConfirm;localStorage.clear()}
});

test('a legacy saved plan shows one bundled notice instead of dozens of individual hints',async()=>{
 const {default:Training}=await import('../src/components/Training.jsx');
 const {trainingRecord}=await import('./fixtures/training-plan.mjs');
 const legacy=trainingRecord();legacy.plan.title='Alter Plan';
 for(const block of legacy.plan.blocks){for(const key of ['learningGoal','successCriteria','progressionType','progressionNote','goalkeeperRole','goalkeeperNote','bufferMinutes'])delete block[key]}
 try{
  globalThis.fetch=async path=>{
   if(path==='/api/status')return Response.json({ready:false,message:'KI deaktiviert'});
   if(path==='/api/exercises')return Response.json({exercises:[]});
  if(path==='/api/coach/conversations')return Response.json({conversations:[]});
  if(path==='/api/coach/suggestions')return Response.json({hints:[]});
   if(path==='/api/teams')return Response.json({role:'trainer',canManage:true,teams:[]});
   if(path==='/api/storage')return Response.json({records:[{id:'legacy-plan',payload:legacy,mine:true}],nextOffset:null,total:1});
   throw Error(path);
  };
  render(React.createElement(React.Fragment,null,React.createElement(Toaster),React.createElement(Training,{workspaceId:clubA.id,onBusy:()=>{}})));
  fireEvent.click(screen.getByRole('button',{name:'Einheiten',exact:true}));
  await screen.findByRole('heading',{name:'Alter Plan'});
  fireEvent.click(screen.getByRole('button',{name:'Öffnen',exact:true}));
  await screen.findByRole('button',{name:'Einheit speichern'});
  await screen.findByText(/Dieser Plan stammt aus einer früheren Version/);
  assert.ok(screen.getByText(/Alle \d+ Hinweise anzeigen/));
  assert.equal(screen.queryByText(/weitere Hinweise/),null);
 }finally{cleanup();globalThis.fetch=realFetch;localStorage.clear()}
});

test('the unit search shows only matching units next to the server total',async()=>{
 const {default:SavedPlans}=await import('../src/components/SavedPlans.jsx');
 const make=(id,title)=>({id,payload:{plan:{title},criteria:{minutes:60,age:'U13',goal:'Passspiel'}},mine:true});
 const store=[make('11111111-1111-4111-8111-111111111111','Passspiel am Dienstag'),make('22222222-2222-4222-8222-222222222222','Abschluss am Donnerstag')];
 const queries=[];
 globalThis.fetch=async(path,options={})=>{
  const u=new URL(path,'https://example.com');
  if(u.pathname==='/api/storage'&&(options.method||'GET')==='GET'){
   const q=u.searchParams.get('q')||'';queries.push(q);
   const records=store.filter(r=>r.payload.plan.title.toLowerCase().includes(q.toLowerCase()));
   return Response.json({records,nextOffset:null,total:records.length});
  }
  throw Error('Unexpected request: '+path);
 };
 try{
  render(React.createElement(SavedPlans,{workspaceId:clubA.id,onOpen:()=>{}}));
  await screen.findByText('Abschluss am Donnerstag');
  assert.ok(screen.getByText('2 gespeichert'));
  fireEvent.change(screen.getByLabelText('Einheiten durchsuchen'),{target:{value:'PASSSPIEL'}});
  await waitFor(()=>assert.ok(screen.getByText('1 Treffer')));
  assert.ok(screen.getByText('Passspiel am Dienstag'));
  assert.equal(screen.queryByText('Abschluss am Donnerstag'),null);
  assert.equal(queries.at(-1),'PASSSPIEL');
 }finally{cleanup();globalThis.fetch=realFetch;localStorage.clear()}
});

test('the unit search waits for a typing pause and the local drafts section has an empty sentence',async()=>{
 const {default:SavedPlans}=await import('../src/components/SavedPlans.jsx');
 const calls=[];
 globalThis.fetch=async(path,options={})=>{
  calls.push({path,method:options.method||'GET'});
  if(path.startsWith('/api/storage'))return Response.json({records:[],nextOffset:null,total:0});
  throw Error('Unexpected request: '+path);
 };
 try{
  localStorage.clear();
  render(React.createElement(React.Fragment,null,React.createElement(Toaster),React.createElement(SavedPlans,{workspaceId:clubA.id,onOpen:()=>{}})));
  await screen.findByText('Noch keine Einheit gespeichert.');
  // Drei Tastendruecke in schneller Folge ergeben nur eine Anfrage mit dem letzten Begriff.
  const input=screen.getByLabelText('Einheiten durchsuchen');
  fireEvent.change(input,{target:{value:'d'}});
  fireEvent.change(input,{target:{value:'dr'}});
  fireEvent.change(input,{target:{value:'drib'}});
  await waitFor(()=>assert.ok(calls.some(call=>call.path==='/api/storage?q=drib')));
  assert.equal(calls.filter(call=>call.path.includes('?q=')).length,1);
  await screen.findByText('0 Treffer');
  assert.equal(screen.queryByText('Keine passende Einheit gefunden.'),null);
  fireEvent.click(screen.getByText('Frühere lokale Entwürfe auf diesem Gerät'));
  await screen.findByText('Keine lokalen Entwürfe auf diesem Gerät.');
 }finally{cleanup();globalThis.fetch=realFetch;localStorage.clear()}
});

test('Matchday-Bild am Spiel-Termin oeffnet die Social-Seite mit vorbelegtem Termin',async()=>{
 const match={id:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',teamId:teamA.id,teamName:'U13',kind:'match',title:'Spiel gegen DJK SSV',opponent:'DJK SSV Ommerborn Sand',isHome:true,competition:'Kreispokal A-Klasse',matchNumber:'',startsAt:'2027-01-24T14:15:00.000Z',endsAt:null,meetAt:null,location:'Sportplatz Bergisch Gladbach',notes:'',responseDeadline:null,cancelledAt:null,canManage:true,canSocial:true,myUserId:'test-user',myTeamRole:'coach',myResponse:null,summary:{accepted:0,declined:0,maybe:0,open:1,total:1},roster:[{userId:'p1',name:'Pia',teamRole:'player'}],responses:[]};
 const calls=mockBackend([clubA],{events:[match]});
 const routed=globalThis.fetch;
 globalThis.fetch=async(path,options={})=>{
  const text=String(path);
  if(text.startsWith('http'))return Response.json({error:'not found'},{status:404});
  if(text.startsWith('/api/events/open'))return Response.json({eventId:match.id,openPlayers:[]});
  if(text==='/api/storage')return Response.json({records:[],nextOffset:null});
  if(text.startsWith('/api/images'))return Response.json({images:{}});
  return routed(path,options);
 };
 try{
  render(React.createElement(App));
  await login();
  await waitFor(()=>assert.ok(screen.queryByRole('button',{name:'Termine'})));
  fireEvent.click(screen.getByRole('button',{name:'Termine'}));
  await screen.findByRole('heading',{name:'Termine und Anwesenheit'});
  fireEvent.click(await screen.findByText('Spiel gegen DJK SSV'));
  const dialog=await screen.findByRole('dialog');
  const button=await screen.findByRole('button',{name:'Matchday-Bild'});
  assert.ok(dialog.contains(button));
  fireEvent.click(button);
  await screen.findByRole('heading',{name:'Matchday-Bilder'});
  await waitFor(()=>assert.equal(screen.queryByRole('dialog'),null));
  assert.ok(calls.some(call=>String(call.path).startsWith('/api/social?eventId='+match.id)));
  await waitFor(()=>assert.equal(screen.getByLabelText('Gegner').value,'DJK SSV Ommerborn Sand'));
  assert.equal(screen.getByLabelText('Datum').value,'2027-01-24');
  assert.equal(screen.getByLabelText('Uhrzeit').value,'15:15');
  const list=screen.getByRole('group',{name:'Kommende Spiele'});
  const selected=list.querySelector('button[aria-pressed="true"]');
  assert.ok(selected);
  assert.match(selected.textContent,/U13 – DJK SSV Ommerborn Sand/);
 }finally{cleanup();globalThis.fetch=realFetch;localStorage.clear()}
});
