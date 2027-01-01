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
const {default:Club}=await import('../src/components/Club.jsx');
const {default:Teams}=await import('../src/components/Teams.jsx');
const {default:Toaster}=await import('../src/components/Toaster.jsx');
const {clearToasts}=await import('../src/lib/toast.js');
const originalFetch=globalThis.fetch;
const workspaceId='11111111-1111-4111-8111-111111111111';
const teamA='22222222-2222-4222-8222-222222222222';
const userA='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const userB='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

function overview(){
 return {
  teamId:teamA,teamName:'C-Jugend',
  stand:{paidCents:0,incomeCents:0,expenseCents:0,balanceCents:0},
  fees:[],entries:[],
 };
}

// Simuliert die Endpunkte, die Club und Cash beim Laden brauchen.
function clubBackend({role='admin',cashTeams=[{id:teamA,name:'C-Jugend'}]}={}){
 const state={requests:[]};
 globalThis.fetch=async(path,options={})=>{
  const method=options.method||'GET';
  const url=new URL(String(path),'https://example.com');
  state.requests.push({method,path:url.pathname,params:Object.fromEntries(url.searchParams),headers:options.headers||{}});
  if(url.pathname==='/api/club')return Response.json({club:{id:workspaceId,name:'Verein A'},role,members:[],invitations:[]});
  if(url.pathname==='/api/teams')return Response.json({role,canManage:['owner','admin'].includes(role),teams:[{id:teamA,name:'C-Jugend',memberCount:1,myRole:null,treasurers:[]}]});
  if(url.pathname==='/api/cash'){
   if(!url.searchParams.get('teamId'))return Response.json({teams:cashTeams});
   return Response.json(overview());
  }
  if(url.pathname==='/api/images')return Response.json({images:{}});
  throw Error('Unexpected request: '+method+' '+path);
 };
 return state;
}

// Simuliert die Mannschafts-Endpunkte fuer die Kassenwart-Auswahl mit echtem
// Zustand der Kassenwarte: Entfernen und Hinzufuegen wirken auf denselben
// Bestand, den onReload() danach wieder einliest.
function teamsBackend({role='admin',members=[{user_id:userA,email:'a@example.com'},{user_id:userB,email:'b@example.com'}],treasurers=[]}={}){
 const state={requests:[],writes:[],treasurers:[...treasurers]};
 globalThis.fetch=async(path,options={})=>{
  const method=options.method||'GET';
  const url=new URL(String(path),'https://example.com');
  const body=options.body?JSON.parse(options.body):null;
  state.requests.push({method,path:url.pathname,params:Object.fromEntries(url.searchParams),body,headers:options.headers||{}});
  if(url.pathname==='/api/teams/roster')return Response.json({eventId:null,members:[]});
  if(url.pathname==='/api/teams'&&method==='POST'){
   state.writes.push(body);
   if(body.action==='addTreasurer'&&!state.treasurers.includes(body.userId))state.treasurers.push(body.userId);
   if(body.action==='removeTreasurer')state.treasurers=state.treasurers.filter(id=>id!==body.userId);
   return Response.json({ok:true});
  }
  throw Error('Unexpected request: '+method+' '+path);
 };
 return state;
}

// Haelt die Teams-Liste wie die Seite und uebernimmt nach onReload() den
// Kassenwart-Bestand des Backends in die Props.
function teamsHarness(state,{role='admin',clubRole=role}={}){
 const track={reloads:0};
 function Harness(){
  const [teams,setTeams]=React.useState([{id:teamA,name:'C-Jugend',memberCount:2,myRole:null,treasurers:[...state.treasurers]}]);
  const reload=()=>{
   track.reloads++;
   setTeams(current=>current.map(team=>({...team,treasurers:[...state.treasurers]})));
  };
  return React.createElement(Teams,{
   workspaceId,
   role,
   teams,
   club:{id:workspaceId,name:'Verein A',role:clubRole,members:[{user_id:userA,email:'a@example.com'},{user_id:userB,email:'b@example.com'}]},
   onReload:reload,
  });
 }
 return {track,mount:()=>mount(React.createElement(Harness))};
}

function mount(element){
 return render(React.createElement(React.Fragment,null,element,React.createElement(Toaster)));
}

function clubProps(props={}){
 return {workspaceId,user:{id:'user-self'},onRename:()=>{},...props};
}

function teamsProps({role='admin',clubRole=role,treasurers=[],onReload=()=>{}}={}){
 return {
  workspaceId,
  role,
  teams:[{id:teamA,name:'C-Jugend',memberCount:2,myRole:null,treasurers}],
  club:{id:workspaceId,name:'Verein A',role:clubRole,members:[{user_id:userA,email:'a@example.com'},{user_id:userB,email:'b@example.com'}]},
  onReload,
 };
}

async function openTeam(){
 fireEvent.click(await screen.findByRole('button',{name:'Mitglieder'}));
 return screen.findByLabelText('Kassenwart für C-Jugend');
}

test('Club zeigt den Kasse-Reiter, blendet die Verein-Karten aus und laedt /api/cash nur einmal beim Mount',async()=>{
 const state=clubBackend({role:'admin'});
 try{
  mount(React.createElement(Club,clubProps()));
  await screen.findByDisplayValue('Verein A');
  const tablist=await screen.findByRole('tablist');
  const vereinTab=within(tablist).getByRole('tab',{name:'Verein'});
  const kasseTab=within(tablist).getByRole('tab',{name:'Kasse'});
  assert.equal(vereinTab.getAttribute('aria-selected'),'true');
  assert.equal(kasseTab.getAttribute('aria-selected'),'false');
  assert.ok(/\bmin-h-11\b/.test(vereinTab.className));
  assert.ok(/\bmin-h-11\b/.test(kasseTab.className));
  assert.equal(state.requests.filter(request=>request.path==='/api/cash'&&!request.params.teamId).length,1);

  fireEvent.click(kasseTab);
  await screen.findByText('Kassenstand');
  assert.equal(screen.queryByText('Vereinsname'),null);
  assert.equal(screen.getByRole('tab',{name:'Kasse'}).getAttribute('aria-selected'),'true');
  assert.equal(screen.getByRole('tab',{name:'Verein'}).getAttribute('aria-selected'),'false');

  fireEvent.click(screen.getByRole('tab',{name:'Verein'}));
  await screen.findByDisplayValue('Verein A');
  assert.equal(screen.queryByText('Kassenstand'),null);
  assert.equal(screen.getByRole('tab',{name:'Verein'}).getAttribute('aria-selected'),'true');
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('Club zeigt ohne Kassenmannschaften keine Reiterleiste',async()=>{
 const state=clubBackend({role:'trainer',cashTeams:[]});
 try{
  mount(React.createElement(Club,clubProps()));
  await screen.findByDisplayValue('Verein A');
  await waitFor(()=>assert.equal(state.requests.filter(request=>request.path==='/api/cash').length,1));
  await waitFor(()=>assert.equal(screen.queryByRole('tablist'),null));
  assert.equal(screen.queryByRole('tab',{name:'Kasse'}),null);
  assert.ok(screen.getByText('Vereinsname'));
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('Admin sieht den Kassenwart-Select und weist ohne bisherigen Kassenwart eine Person zu',async()=>{
 const state=teamsBackend({role:'admin',treasurers:[]});
 const {track,mount:mountTeams}=teamsHarness(state,{role:'admin',clubRole:'admin'});
 try{
  mountTeams();
  const select=await openTeam();
  assert.ok(/\bmin-h-11\b/.test(select.className));
  assert.equal(select.value,'');
  const options=Array.from(select.options).map(option=>option.textContent);
  assert.deepEqual(options,['Kein Kassenwart','a@example.com','b@example.com']);
  fireEvent.change(select,{target:{value:userA}});
  await waitFor(()=>assert.equal(state.writes.length,1));
  assert.deepEqual(state.writes[0],{action:'addTreasurer',teamId:teamA,userId:userA});
  await waitFor(()=>assert.equal(track.reloads,1));
  await waitFor(()=>assert.equal(screen.getByLabelText('Kassenwart für C-Jugend').value,userA));
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('Wechsel von Kassenwart A auf B entfernt zuerst A und traegt dann B ein',async()=>{
 const state=teamsBackend({role:'admin',treasurers:[userB]});
 const {track,mount:mountTeams}=teamsHarness(state,{role:'admin',clubRole:'admin'});
 try{
  mountTeams();
  const select=await openTeam();
  assert.equal(select.value,userB);
  const options=Array.from(select.options).map(option=>option.textContent);
  assert.deepEqual(options,['Kein Kassenwart','a@example.com','b@example.com']);
  fireEvent.change(select,{target:{value:userA}});
  await waitFor(()=>assert.equal(state.writes.length,2));
  assert.deepEqual(state.writes,[
   {action:'removeTreasurer',teamId:teamA,userId:userB},
   {action:'addTreasurer',teamId:teamA,userId:userA},
  ]);
  await waitFor(()=>assert.equal(track.reloads,1));
  await waitFor(()=>assert.equal(screen.getByLabelText('Kassenwart für C-Jugend').value,userA));
  assert.deepEqual(state.treasurers,[userA]);
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('Die Auswahl Kein Kassenwart entfernt den eingetragenen Kassenwart',async()=>{
 const state=teamsBackend({role:'admin',treasurers:[userB]});
 const {track,mount:mountTeams}=teamsHarness(state,{role:'admin',clubRole:'admin'});
 try{
  mountTeams();
  const select=await openTeam();
  fireEvent.change(select,{target:{value:''}});
  await waitFor(()=>assert.equal(state.writes.length,1));
  assert.deepEqual(state.writes[0],{action:'removeTreasurer',teamId:teamA,userId:userB});
  await waitFor(()=>assert.equal(track.reloads,1));
  await waitFor(()=>assert.equal(screen.getByLabelText('Kassenwart für C-Jugend').value,''));
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('Die Auswahl Kein Kassenwart entfernt auch mehrere vorhandene Eintraege',async()=>{
 const state=teamsBackend({role:'admin',treasurers:[userA,userB]});
 const {track,mount:mountTeams}=teamsHarness(state,{role:'admin',clubRole:'admin'});
 try{
  mountTeams();
  const select=await openTeam();
  fireEvent.change(select,{target:{value:''}});
  await waitFor(()=>assert.equal(state.writes.length,2));
  assert.deepEqual(state.writes,[
   {action:'removeTreasurer',teamId:teamA,userId:userA},
   {action:'removeTreasurer',teamId:teamA,userId:userB},
  ]);
  await waitFor(()=>assert.equal(track.reloads,1));
  await waitFor(()=>assert.equal(screen.getByLabelText('Kassenwart für C-Jugend').value,''));
  assert.deepEqual(state.treasurers,[]);
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('Die Auswahl derselben Person sendet keinen Request',async()=>{
 const state=teamsBackend({role:'admin',treasurers:[userB]});
 const {track,mount:mountTeams}=teamsHarness(state,{role:'admin',clubRole:'admin'});
 try{
  mountTeams();
  const select=await openTeam();
  fireEvent.change(select,{target:{value:userB}});
  await new Promise(resolve=>setTimeout(resolve,25));
  assert.equal(state.writes.length,0);
  assert.equal(track.reloads,0);
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('Trainer sehen keinen Kassenwart-Select',async()=>{
 teamsBackend({role:'trainer',treasurers:[]});
 try{
  mount(React.createElement(Teams,teamsProps({role:'trainer',clubRole:'trainer',treasurers:[]})));
  fireEvent.click(await screen.findByRole('button',{name:'Mitglieder'}));
  await screen.findByText('Noch niemand in dieser Mannschaft.');
  assert.equal(screen.queryByLabelText('Kassenwart für C-Jugend'),null);
  assert.equal(screen.queryByText('Kassenwart'),null);
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});
