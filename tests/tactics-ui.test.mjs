import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
const dom=new JSDOM('<!doctype html><html><body></body></html>',{url:'https://example.com/'});
for(const name of ['window','document','HTMLElement','HTMLInputElement','HTMLTextAreaElement','HTMLSelectElement','HTMLDivElement','HTMLButtonElement','HTMLFormElement','SVGElement','NodeFilter','NodeList','Text','ShadowRoot','Event','CustomEvent','KeyboardEvent','MouseEvent','PointerEvent','InputEvent','FocusEvent','Element','Node','location','history','localStorage','sessionStorage','MutationObserver','IntersectionObserver','ResizeObserver','getComputedStyle','DOMRect','DOMRectReadOnly','requestAnimationFrame','cancelAnimationFrame','CSS'])Object.defineProperty(globalThis,name,{value:dom.window[name],configurable:true,writable:true});
Object.defineProperty(globalThis,'navigator',{value:dom.window.navigator,configurable:true});
Object.defineProperty(globalThis,'getComputedStyle',{value:dom.window.getComputedStyle.bind(dom.window),configurable:true,writable:true});
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const React=(await import('react')).default;
const {render,screen,fireEvent,waitFor,cleanup}=await import('@testing-library/react');
const {default:TacticBoardEditor}=await import('../src/components/TacticBoardEditor.jsx');
const {default:LineupEditor}=await import('../src/components/LineupEditor.jsx');
const {default:Tactics}=await import('../src/components/Tactics.jsx');
const {formationPositions}=await import('../shared/tactics.mjs');
const {default:Toaster}=await import('../src/components/Toaster.jsx');
const {clearToasts}=await import('../src/lib/toast.js');
const originalFetch=globalThis.fetch;
const originalPrint=dom.window.print;
const workspaceId='11111111-1111-4111-8111-111111111111';
const teamA='22222222-2222-4222-8222-222222222222';

// Simuliert die Taktik-API für Bretter: Speichern (POST) und Ändern (PUT)
// antworten mit dem gespeicherten Brett und protokollieren jeden Aufruf.
function backend(members=[{userId:'u1',name:'Anna',response:'accepted'},{userId:'u2',name:'Bastian',response:null}]){
 const state={requests:[],saved:[],roster:[]};
 globalThis.fetch=async(path,options={})=>{
  const method=options.method||'GET';
  if(String(path).startsWith('/api/teams/roster')){
   state.roster.push({path:String(path),method,headers:options.headers||{}});
   return Response.json({eventId:null,members});
  }
  if(!String(path).startsWith('/api/tactics/boards'))throw Error('Unexpected request: '+path);
  const body=options.body?JSON.parse(options.body):{};
  state.requests.push({path:String(path),method,body,headers:options.headers||{}});
  const board={id:body.id||'b1',name:body.name,teamId:body.teamId??null,formation:body.formation,diagram:body.diagram,createdBy:'user-a',updatedAt:'2026-12-27T10:00:00.000Z'};
  state.saved.push(board);
  return Response.json({board});
 };
 return state;
}

function mount(props={}){
 render(React.createElement(React.Fragment,null,
  React.createElement(TacticBoardEditor,{workspaceId,...props}),
  React.createElement(Toaster)));
}

function diagramWithOnePlayer(){
 return {caption:'',objects:[{x:10,y:20,label:'Tor',kind:'player',team:1}],arrows:[]};
}

function diagramWithPlayerBallAndGoal(){
 return {caption:'',objects:[
  {x:10,y:20,label:'',kind:'player',team:1},
  {x:30,y:40,label:'',kind:'ball',team:0},
  {x:80,y:50,label:'',kind:'goal',team:0},
 ],arrows:[]};
}

test('Tor und Ball tragen eine dunkle Kontur, Spieler bleiben weiss',async()=>{
 backend();
 try{
  mount({initial:{id:'b1',name:'Skizze',teamId:null,formation:'4-4-2',diagram:diagramWithPlayerBallAndGoal()}});
  const svg=document.querySelector('svg[aria-label="Spielfeld zum Zeichnen"]');
  const ball=svg.querySelector('circle[r="4"]');
  const goal=svg.querySelector('rect[stroke="#0b1220"]');
  assert.equal(ball.getAttribute('fill'),'white');
  assert.equal(ball.getAttribute('stroke'),'#0b1220');
  assert.equal(ball.getAttribute('stroke-width'),'1.8');
  assert.ok(goal);
  assert.equal(goal.getAttribute('stroke-width'),'1.8');
  assert.equal(svg.querySelectorAll('circle[fill="#ffffff"]').length,1);
  assert.equal(svg.querySelectorAll('circle[fill="#ffffff"][stroke="#0b1220"]').length,0);
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('a new board saves name and no team via POST, has no formation field and reports the saved board',async()=>{
 const state=backend();
 const saved=[];
 try{
  mount({teams:[{id:teamA,name:'C-Jugend'}],onSaved:entry=>saved.push(entry)});
  assert.equal(screen.queryByLabelText('Formation'),null);
  fireEvent.change(screen.getByLabelText('Name'),{target:{value:'Spielzug'}});
  fireEvent.click(screen.getByRole('button',{name:'Speichern'}));
  await waitFor(()=>assert.equal(state.requests.length,1));
  const [request]=state.requests;
  assert.equal(request.method,'POST');
  assert.ok(request.path.startsWith('/api/tactics/boards'));
  assert.equal(request.headers['x-workspace-id'],workspaceId);
  assert.equal(request.body.name,'Spielzug');
  assert.equal(request.body.formation,'4-4-2');
  assert.equal(request.body.teamId,null);
  assert.ok(Array.isArray(request.body.diagram.objects));
  assert.ok(Array.isArray(request.body.diagram.arrows));
  assert.equal('id' in request.body,false);
  await waitFor(()=>assert.equal(saved.length,1));
  assert.equal(saved[0].id,'b1');
  assert.equal(saved[0].name,'Spielzug');
  await screen.findByText('Taktikboard gespeichert.');
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('an empty name shows the validation message and sends nothing',async()=>{
 const state=backend();
 try{
  mount();
  fireEvent.change(screen.getByLabelText('Name'),{target:{value:'   '}});
  fireEvent.click(screen.getByRole('button',{name:'Speichern'}));
  await screen.findByText('Bitte einen Namen mit höchstens 80 Zeichen angeben.');
  assert.equal(state.requests.length,0);
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('an existing board is prefilled and saves via PUT with its id',async()=>{
 const state=backend();
 const saved=[];
 try{
  mount({
   teams:[{id:teamA,name:'C-Jugend'}],
   initial:{id:'b1',name:'Spielzug',teamId:teamA,formation:'4-3-3',diagram:diagramWithOnePlayer()},
   onSaved:entry=>saved.push(entry),
  });
  assert.equal(screen.getByLabelText('Name').value,'Spielzug');
  assert.equal(screen.getByLabelText('Mannschaft').value,teamA);
  assert.equal(screen.queryByLabelText('Formation'),null);
  assert.ok(screen.getByText(/1\/60/));
  fireEvent.change(screen.getByLabelText('Name'),{target:{value:'Spielzug neu'}});
  fireEvent.click(screen.getByRole('button',{name:'Speichern'}));
  await waitFor(()=>assert.equal(state.requests.length,1));
  const [request]=state.requests;
  assert.equal(request.method,'PUT');
  assert.equal(request.body.id,'b1');
  assert.equal(request.body.name,'Spielzug neu');
  assert.equal(request.body.teamId,teamA);
  assert.equal(request.body.formation,'4-3-3');
  assert.deepEqual(request.body.diagram.objects,[{x:10,y:20,label:'Tor',kind:'player',team:1}]);
  await screen.findByText('Taktikboard gespeichert.');
  assert.equal(saved[0].id,'b1');
  assert.equal(saved[0].name,'Spielzug neu');
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('the board keeps a stored formation on save and broken input falls back to 4-4-2',async()=>{
 const state=backend();
 try{
  mount({initial:{id:'b1',name:'Kaputt',teamId:null,formation:'unbekannt',diagram:{objects:'kaputt',arrows:null}}});
  assert.equal(screen.queryByLabelText('Formation'),null);
  assert.ok(screen.getByText(/0\/60/));
  fireEvent.click(screen.getByRole('button',{name:'Speichern'}));
  await waitFor(()=>assert.equal(state.requests.length,1));
  assert.equal(state.requests[0].body.formation,'4-4-2');
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('a selected player of team A can be labelled from the team roster',async()=>{
 const state=backend([{userId:'u1',name:'Anna',response:'accepted'},{userId:'u2',name:'Bastian',response:null}]);
 try{
  mount({teams:[{id:teamA,name:'C-Jugend'}],initial:{id:'b1',name:'Spielzug',teamId:teamA,formation:'4-4-2',diagram:diagramWithOnePlayer()}});
  await waitFor(()=>assert.equal(state.roster.length,1));
  assert.ok(state.roster[0].path.includes('teamId='+teamA));
  // Solange kein Spieler gewählt ist, gibt es keine Kaderauswahl.
  assert.equal(screen.queryByLabelText('Aus Kader'),null);
  const svg=document.querySelector('svg[aria-label="Spielfeld zum Zeichnen"]');
  svg.getBoundingClientRect=()=>({left:0,top:0,right:280,bottom:440,width:280,height:440,x:0,y:0,toJSON(){}});
  // Spieler bei x=10, y=20 steht hochkant bei (20+20*2.4, 420-10*4) = (68, 380).
  fireEvent.pointerDown(svg,{pointerId:1,button:0,clientX:68,clientY:380});
  fireEvent.pointerUp(svg,{pointerId:1,button:0,clientX:68,clientY:380});
  const picker=screen.getByLabelText('Aus Kader');
  assert.deepEqual(Array.from(picker.options).map(option=>option.textContent),['Aus Kader wählen …','Anna · zugesagt','Bastian']);
  fireEvent.change(picker,{target:{value:'Anna'}});
  assert.equal(screen.getByLabelText('Beschriftung').value,'Anna');
  // Mannschaft B (Gegner) hat keine Kaderauswahl.
  fireEvent.change(document.getElementById('diagram-team'),{target:{value:'2'}});
  assert.equal(screen.queryByLabelText('Aus Kader'),null);
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('der Kaderfilter Zugesagt beschraenkt im Taktikboard auf zugesagte Spieler',async()=>{
 const state=backend([{userId:'u2',name:'Bastian',response:null},{userId:'u3',name:'Clara',response:'declined'},{userId:'u1',name:'Anna',response:'accepted'}]);
 try{
  mount({teams:[{id:teamA,name:'C-Jugend'}],initial:{id:'b1',name:'Spielzug',teamId:teamA,formation:'4-4-2',diagram:diagramWithOnePlayer()}});
  await waitFor(()=>assert.equal(state.roster.length,1));
  const svg=document.querySelector('svg[aria-label="Spielfeld zum Zeichnen"]');
  svg.getBoundingClientRect=()=>({left:0,top:0,right:280,bottom:440,width:280,height:440,x:0,y:0,toJSON(){}});
  fireEvent.pointerDown(svg,{pointerId:1,button:0,clientX:68,clientY:380});
  fireEvent.pointerUp(svg,{pointerId:1,button:0,clientX:68,clientY:380});
  const zugesagt=screen.getByRole('button',{name:'Zugesagt'});
  const alle=screen.getByRole('button',{name:'Alle'});
  assert.equal(zugesagt.getAttribute('type'),'button');
  assert.ok(zugesagt.className.includes('min-h-11'));
  assert.ok(alle.className.includes('min-h-11'));
  assert.equal(alle.getAttribute('aria-pressed'),'true');
  assert.equal(zugesagt.getAttribute('aria-pressed'),'false');
  const options=()=>Array.from(screen.getByLabelText('Aus Kader').options).map(option=>option.textContent);
  // Zugesagte stehen zuerst, der Status steht als Vermerk hinter dem Namen.
  assert.deepEqual(options(),['Aus Kader wählen …','Anna · zugesagt','Bastian','Clara · abgesagt']);
  fireEvent.click(zugesagt);
  assert.equal(zugesagt.getAttribute('aria-pressed'),'true');
  assert.equal(alle.getAttribute('aria-pressed'),'false');
  assert.deepEqual(options(),['Aus Kader wählen …','Anna · zugesagt']);
  // Der Optionswert bleibt der reine Name.
  fireEvent.change(screen.getByLabelText('Aus Kader'),{target:{value:'Anna'}});
  assert.equal(screen.getByLabelText('Beschriftung').value,'Anna');
  fireEvent.click(alle);
  assert.deepEqual(options(),['Aus Kader wählen …','Anna · zugesagt','Bastian','Clara · abgesagt']);
  assert.equal(state.roster.length,1);
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('ohne Zusagen zeigt der Kaderfilter Zugesagt im Taktikboard nur die leere Auswahl mit Hinweis',async()=>{
 const state=backend([{userId:'u1',name:'Anna',response:'declined'},{userId:'u2',name:'Bastian',response:null}]);
 try{
  mount({teams:[{id:teamA,name:'C-Jugend'}],initial:{id:'b1',name:'Spielzug',teamId:teamA,formation:'4-4-2',diagram:diagramWithOnePlayer()}});
  await waitFor(()=>assert.equal(state.roster.length,1));
  const svg=document.querySelector('svg[aria-label="Spielfeld zum Zeichnen"]');
  svg.getBoundingClientRect=()=>({left:0,top:0,right:280,bottom:440,width:280,height:440,x:0,y:0,toJSON(){}});
  fireEvent.pointerDown(svg,{pointerId:1,button:0,clientX:68,clientY:380});
  fireEvent.pointerUp(svg,{pointerId:1,button:0,clientX:68,clientY:380});
  assert.equal(screen.queryByText('Niemand zugesagt'),null);
  fireEvent.click(screen.getByRole('button',{name:'Zugesagt'}));
  assert.deepEqual(Array.from(screen.getByLabelText('Aus Kader').options).map(option=>option.textContent),['Aus Kader wählen …']);
  assert.ok(screen.getByText('Niemand zugesagt'));
  fireEvent.click(screen.getByRole('button',{name:'Alle'}));
  assert.deepEqual(Array.from(screen.getByLabelText('Aus Kader').options).map(option=>option.textContent),['Aus Kader wählen …','Anna · abgesagt','Bastian']);
  assert.equal(screen.queryByText('Niemand zugesagt'),null);
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('printing calls window.print and appends a tactic-print block with the board SVG',async()=>{
 backend();
 let printed=0;
 dom.window.print=()=>{printed++};
 try{
  mount({initial:{id:'b1',name:'Spielzug',teamId:null,formation:'4-4-2',diagram:diagramWithOnePlayer()}});
  fireEvent.click(screen.getByRole('button',{name:'Drucken'}));
  assert.equal(printed,1);
  const block=document.querySelector('.tactic-print');
  assert.ok(block);
  assert.ok(block.innerHTML.includes('<svg'));
  assert.ok(block.innerHTML.includes('Spielzug'));
  dom.window.dispatchEvent(new dom.window.Event('afterprint'));
  assert.equal(document.querySelector('.tactic-print'),null);
 }finally{cleanup();dom.window.print=originalPrint;globalThis.fetch=originalFetch;clearToasts()}
});

test('leaving with unsaved changes asks before discarding and keeps the editor on cancel',async()=>{
 backend();
 let back=0;
 let answer=false;
 const previous=globalThis.confirm;
 globalThis.confirm=()=>answer;
 try{
  mount({onBack:()=>{back++}});
  fireEvent.click(screen.getByRole('button',{name:'Zurück zur Liste'}));
  assert.equal(back,1);
  fireEvent.change(screen.getByLabelText('Name'),{target:{value:'Angefangen'}});
  fireEvent.click(screen.getByRole('button',{name:'Zurück zur Liste'}));
  assert.equal(back,1);
  answer=true;
  fireEvent.click(screen.getByRole('button',{name:'Zurück zur Liste'}));
  assert.equal(back,2);
 }finally{cleanup();globalThis.confirm=previous;globalThis.fetch=originalFetch;clearToasts()}
});

test('unsaved changes are gone after a successful save so back does not ask',async()=>{
 const state=backend();
 let back=0;
 let asks=0;
 const previous=globalThis.confirm;
 globalThis.confirm=()=>{asks++;return false};
 try{
  mount({onBack:()=>{back++}});
  fireEvent.change(screen.getByLabelText('Name'),{target:{value:'Spielzug'}});
  fireEvent.click(screen.getByRole('button',{name:'Speichern'}));
  await waitFor(()=>assert.equal(state.requests.length,1));
  await screen.findByText('Taktikboard gespeichert.');
  fireEvent.click(screen.getByRole('button',{name:'Zurück zur Liste'}));
  assert.equal(back,1);
  assert.equal(asks,0);
 }finally{cleanup();globalThis.confirm=previous;globalThis.fetch=originalFetch;clearToasts()}
});

// Simuliert die Aufstellungs-API und den Kaderabruf: Speichern antwortet mit
// der gespeicherten Aufstellung, der Kader liefert die vorgegebenen Mitglieder.
function lineupBackend(members=[{userId:'u1',name:'Anna',response:'accepted'}]){
 const state={requests:[],saved:[],roster:[]};
 globalThis.fetch=async(path,options={})=>{
  const method=options.method||'GET';
  const url=String(path);
  if(url.startsWith('/api/teams/roster')){
   state.roster.push({path:url,method,headers:options.headers||{}});
   return Response.json({eventId:null,members});
  }
  if(!url.startsWith('/api/tactics/lineups'))throw Error('Unexpected request: '+url);
  const body=options.body?JSON.parse(options.body):{};
  state.requests.push({path:url,method,body,headers:options.headers||{}});
  const lineup={id:body.id||'l1',name:body.name,teamId:body.teamId??null,formation:body.formation,slots:body.slots,createdBy:'user-a',updatedAt:'2026-12-27T10:00:00.000Z'};
  state.saved.push(lineup);
  return Response.json({lineup});
 };
 return state;
}

function mountLineup(props={}){
 render(React.createElement(React.Fragment,null,
  React.createElement(LineupEditor,{workspaceId,...props}),
  React.createElement(Toaster)));
}

function lineupWithLabel(index,label,formation='4-4-2'){
 return formationPositions(formation).map((position,entry)=>({...position,label:entry===index?label:''}));
}

test('a new lineup shows eleven slots in 4-2-3-1, has no formation field and saves via POST',async()=>{
 const state=lineupBackend();
 const saved=[];
 try{
  mountLineup({teams:[{id:teamA,name:'C-Jugend'}],onSaved:entry=>saved.push(entry)});
  const svg=screen.getByRole('img',{name:'Spielfeld Aufstellung'});
  assert.equal(svg.querySelectorAll('circle[fill="#ffffff"]').length,11);
  assert.equal(screen.queryByLabelText('Formation'),null);
  const circles=[...svg.querySelectorAll('circle[fill="#ffffff"]')];
  formationPositions('4-2-3-1').forEach((position,index)=>{
   assert.ok(Math.abs(Number(circles[index].getAttribute('cx'))-(20+position.y*2.4))<0.001,`cx ${index}`);
   assert.ok(Math.abs(Number(circles[index].getAttribute('cy'))-(420-position.x*4))<0.001,`cy ${index}`);
  });
  fireEvent.change(screen.getByLabelText('Name'),{target:{value:'Startelf'}});
  fireEvent.click(screen.getByRole('button',{name:'Speichern'}));
  await waitFor(()=>assert.equal(state.requests.length,1));
  const [request]=state.requests;
  assert.equal(request.method,'POST');
  assert.ok(request.path.startsWith('/api/tactics/lineups'));
  assert.equal(request.headers['x-workspace-id'],workspaceId);
  assert.equal(request.body.name,'Startelf');
  assert.equal(request.body.formation,'4-2-3-1');
  assert.equal(request.body.teamId,null);
  assert.equal(request.body.slots.length,11);
  assert.equal('id' in request.body,false);
  await waitFor(()=>assert.equal(saved.length,1));
  assert.equal(saved[0].id,'l1');
  assert.equal(saved[0].name,'Startelf');
  await screen.findByText('Aufstellung gespeichert.');
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('choosing a team loads the roster and picking a member labels the selected slot',async()=>{
 const state=lineupBackend([{userId:'u1',name:'Anna'},{userId:'u2',name:'Alt',deleted:true}]);
 try{
  mountLineup({teams:[{id:teamA,name:'C-Jugend'}]});
  fireEvent.change(screen.getByLabelText('Mannschaft'),{target:{value:teamA}});
  const svg=screen.getByRole('img',{name:'Spielfeld Aufstellung'});
  fireEvent.pointerDown(svg.querySelectorAll('circle[fill="#ffffff"]')[0],{pointerId:1,button:0});
  fireEvent.pointerUp(svg.querySelectorAll('circle[fill="#ffffff"]')[0],{pointerId:1,button:0});
  const select=await screen.findByLabelText('Aus Kader');
  assert.equal(screen.queryByRole('option',{name:'Alt'}),null);
  fireEvent.change(select,{target:{value:'Anna'}});
  assert.equal(screen.getByLabelText('Bezeichnung').value,'Anna');
  assert.ok(svg.textContent.includes('Anna'));
  assert.equal(state.roster.length,1);
  assert.ok(state.roster[0].path.includes('teamId='+teamA));
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('der Kaderfilter Zugesagt beschraenkt in der Aufstellung auf zugesagte Spieler',async()=>{
 const state=lineupBackend([{userId:'u2',name:'Bastian',response:null},{userId:'u3',name:'Clara',response:'declined'},{userId:'u1',name:'Anna',response:'accepted'}]);
 try{
  mountLineup({teams:[{id:teamA,name:'C-Jugend'}]});
  fireEvent.change(screen.getByLabelText('Mannschaft'),{target:{value:teamA}});
  await waitFor(()=>assert.equal(state.roster.length,1));
  const svg=screen.getByRole('img',{name:'Spielfeld Aufstellung'});
  fireEvent.pointerDown(svg.querySelectorAll('circle[fill="#ffffff"]')[0],{pointerId:1,button:0});
  fireEvent.pointerUp(svg.querySelectorAll('circle[fill="#ffffff"]')[0],{pointerId:1,button:0});
  await screen.findByLabelText('Aus Kader');
  const zugesagt=screen.getByRole('button',{name:'Zugesagt'});
  const alle=screen.getByRole('button',{name:'Alle'});
  assert.equal(zugesagt.getAttribute('type'),'button');
  assert.ok(zugesagt.className.includes('min-h-11'));
  assert.ok(alle.className.includes('min-h-11'));
  assert.equal(alle.getAttribute('aria-pressed'),'true');
  assert.equal(zugesagt.getAttribute('aria-pressed'),'false');
  const options=()=>Array.from(screen.getByLabelText('Aus Kader').options).map(option=>option.textContent);
  // Zugesagte stehen zuerst, der Status steht als Vermerk hinter dem Namen.
  assert.deepEqual(options(),['Aus Kader wählen …','Anna · zugesagt','Bastian','Clara · abgesagt']);
  fireEvent.click(zugesagt);
  assert.equal(zugesagt.getAttribute('aria-pressed'),'true');
  assert.equal(alle.getAttribute('aria-pressed'),'false');
  assert.deepEqual(options(),['Aus Kader wählen …','Anna · zugesagt']);
  // Der Optionswert bleibt der reine Name.
  fireEvent.change(screen.getByLabelText('Aus Kader'),{target:{value:'Anna'}});
  assert.equal(screen.getByLabelText('Bezeichnung').value,'Anna');
  fireEvent.click(alle);
  assert.deepEqual(options(),['Aus Kader wählen …','Anna · zugesagt','Bastian','Clara · abgesagt']);
  assert.equal(state.roster.length,1);
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('ohne Zusagen zeigt der Kaderfilter Zugesagt in der Aufstellung nur die leere Auswahl mit Hinweis',async()=>{
 const state=lineupBackend([{userId:'u1',name:'Anna',response:'declined'},{userId:'u2',name:'Bastian',response:null}]);
 try{
  mountLineup({teams:[{id:teamA,name:'C-Jugend'}]});
  fireEvent.change(screen.getByLabelText('Mannschaft'),{target:{value:teamA}});
  await waitFor(()=>assert.equal(state.roster.length,1));
  const svg=screen.getByRole('img',{name:'Spielfeld Aufstellung'});
  fireEvent.pointerDown(svg.querySelectorAll('circle[fill="#ffffff"]')[0],{pointerId:1,button:0});
  fireEvent.pointerUp(svg.querySelectorAll('circle[fill="#ffffff"]')[0],{pointerId:1,button:0});
  await screen.findByLabelText('Aus Kader');
  assert.equal(screen.queryByText('Niemand zugesagt'),null);
  fireEvent.click(screen.getByRole('button',{name:'Zugesagt'}));
  assert.deepEqual(Array.from(screen.getByLabelText('Aus Kader').options).map(option=>option.textContent),['Aus Kader wählen …']);
  assert.ok(screen.getByText('Niemand zugesagt'));
  fireEvent.click(screen.getByRole('button',{name:'Alle'}));
  assert.deepEqual(Array.from(screen.getByLabelText('Aus Kader').options).map(option=>option.textContent),['Aus Kader wählen …','Anna · abgesagt','Bastian']);
  assert.equal(screen.queryByText('Niemand zugesagt'),null);
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('dragging a slot moves it by the pointer delta and opens no label field',()=>{
 lineupBackend();
 try{
  mountLineup();
  const svg=screen.getByRole('img',{name:'Spielfeld Aufstellung'});
  svg.getBoundingClientRect=()=>({left:0,top:0,right:280,bottom:440,width:280,height:440,x:0,y:0,toJSON(){}});
  const hits=[...svg.querySelectorAll('circle[data-slot-hit]')];
  assert.equal(hits.length,11);
  hits.forEach(circle=>assert.ok(Number(circle.getAttribute('r'))>=16));
  // Platz 1 liegt bei x=8, y=50: hochkant (140, 388).
  const slot=svg.querySelectorAll('circle[fill="#ffffff"]')[0];
  assert.equal(slot.getAttribute('cx'),'140');
  assert.equal(slot.getAttribute('cy'),'388');
  fireEvent.pointerDown(slot,{pointerId:1,button:0,clientX:140,clientY:388});
  fireEvent.pointerMove(slot,{pointerId:1,clientX:143,clientY:388});
  assert.equal(svg.querySelectorAll('circle[fill="#ffffff"]')[0].getAttribute('cx'),'140');
  assert.equal(screen.queryByLabelText('Bezeichnung'),null);
  // 40 px nach rechts sind 40/2,4 = 16,7 Breitenpunkte, gerundet 17: y 67, x bleibt 8.
  fireEvent.pointerMove(slot,{pointerId:1,clientX:180,clientY:388});
  fireEvent.pointerUp(slot,{pointerId:1,clientX:180,clientY:388});
  const moved=svg.querySelectorAll('circle[fill="#ffffff"]')[0];
  assert.ok(Math.abs(Number(moved.getAttribute('cx'))-(20+67*2.4))<0.001);
  assert.equal(moved.getAttribute('cy'),'388');
  assert.equal(screen.queryByLabelText('Bezeichnung'),null);
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('tapping a slot without movement opens the label field and keeps its position',()=>{
 lineupBackend();
 try{
  mountLineup();
  const svg=screen.getByRole('img',{name:'Spielfeld Aufstellung'});
  const slot=svg.querySelectorAll('circle[fill="#ffffff"]')[0];
  assert.equal(slot.getAttribute('cx'),'140');
  assert.equal(slot.getAttribute('cy'),'388');
  fireEvent.pointerDown(slot,{pointerId:1,button:0,clientX:140,clientY:388});
  assert.equal(screen.queryByLabelText('Bezeichnung'),null);
  fireEvent.pointerUp(slot,{pointerId:1,button:0,clientX:140,clientY:388});
  assert.equal(screen.getByLabelText('Bezeichnung').value,'');
  const after=svg.querySelectorAll('circle[fill="#ffffff"]')[0];
  assert.equal(after.getAttribute('cx'),'140');
  assert.equal(after.getAttribute('cy'),'388');
  assert.equal(svg.querySelectorAll('circle[data-slot-hit]')[0].getAttribute('r'),'17');
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('broken starting slots are normalised to eleven slots without crashing',async()=>{
 const state=lineupBackend();
 try{
  mountLineup({initial:{id:'l1',name:'Kaputt',teamId:null,formation:'unbekannt',slots:[{x:10,y:10,label:'A'},{x:20,y:20,label:'B'},'kaputt']}});
  const svg=screen.getByRole('img',{name:'Spielfeld Aufstellung'});
  assert.equal(svg.querySelectorAll('circle[fill="#ffffff"]').length,11);
  assert.ok(svg.textContent.includes('A'));
  assert.ok(svg.textContent.includes('B'));
  assert.equal(screen.queryByLabelText('Formation'),null);
  fireEvent.click(screen.getByRole('button',{name:'Speichern'}));
  await waitFor(()=>assert.equal(state.requests.length,1));
  assert.equal(state.requests[0].body.slots.length,11);
  assert.equal(state.requests[0].body.formation,'4-2-3-1');
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('an empty lineup name shows the validation message and sends nothing',async()=>{
 const state=lineupBackend();
 try{
  mountLineup();
  fireEvent.change(screen.getByLabelText('Name'),{target:{value:'   '}});
  fireEvent.click(screen.getByRole('button',{name:'Speichern'}));
  await screen.findByText('Bitte einen Namen mit höchstens 80 Zeichen angeben.');
  assert.equal(state.requests.length,0);
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('slot labels are cut to twenty characters and empty labels are saved as empty',async()=>{
 const state=lineupBackend();
 try{
  mountLineup();
  fireEvent.change(screen.getByLabelText('Name'),{target:{value:'Startelf'}});
  const svg=screen.getByRole('img',{name:'Spielfeld Aufstellung'});
  fireEvent.pointerDown(svg.querySelectorAll('circle[fill="#ffffff"]')[0],{pointerId:1,button:0,clientX:60,clientY:140});
  fireEvent.pointerUp(svg.querySelectorAll('circle[fill="#ffffff"]')[0],{pointerId:1,button:0,clientX:60,clientY:140});
  fireEvent.change(screen.getByLabelText('Bezeichnung'),{target:{value:'x'.repeat(25)}});
  assert.equal(screen.getByLabelText('Bezeichnung').value,'x'.repeat(20));
  fireEvent.click(screen.getByRole('button',{name:'Speichern'}));
  await waitFor(()=>assert.equal(state.requests.length,1));
  assert.equal(state.requests[0].body.slots[0].label,'x'.repeat(20));
  fireEvent.change(screen.getByLabelText('Bezeichnung'),{target:{value:''}});
  fireEvent.click(screen.getByRole('button',{name:'Speichern'}));
  await waitFor(()=>assert.equal(state.requests.length,2));
  assert.equal(state.requests[1].body.slots[0].label,'');
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('printing a lineup calls window.print and appends the lineup SVG with title and labels',()=>{
 lineupBackend();
 let printed=0;
 dom.window.print=()=>{printed++};
 try{
  mountLineup({initial:{id:'l1',name:'Startelf',teamId:null,formation:'4-4-2',slots:lineupWithLabel(0,'Tor')}});
  fireEvent.click(screen.getByRole('button',{name:'Drucken'}));
  assert.equal(printed,1);
  const block=document.querySelector('.tactic-print');
  assert.ok(block);
  assert.ok(block.innerHTML.includes('<svg'));
  assert.ok(block.innerHTML.includes('Startelf'));
  assert.ok(block.innerHTML.includes('Tor'));
  dom.window.dispatchEvent(new dom.window.Event('afterprint'));
  assert.equal(document.querySelector('.tactic-print'),null);
 }finally{cleanup();dom.window.print=originalPrint;globalThis.fetch=originalFetch;clearToasts()}
});

test('leaving a changed lineup asks before discarding and keeps the editor on cancel',()=>{
 lineupBackend();
 let back=0;
 let answer=false;
 const previous=globalThis.confirm;
 globalThis.confirm=()=>answer;
 try{
  mountLineup({onBack:()=>{back++}});
  fireEvent.click(screen.getByRole('button',{name:'Zurück zur Liste'}));
  assert.equal(back,1);
  fireEvent.change(screen.getByLabelText('Name'),{target:{value:'Angefangen'}});
  fireEvent.click(screen.getByRole('button',{name:'Zurück zur Liste'}));
  assert.equal(back,1);
  answer=true;
  fireEvent.click(screen.getByRole('button',{name:'Zurück zur Liste'}));
  assert.equal(back,2);
 }finally{cleanup();globalThis.confirm=previous;globalThis.fetch=originalFetch;clearToasts()}
});

// Simuliert die Taktikseite: Liste, Detail-GET, PUT, DELETE und Mannschaften.
// Fehler lassen sich über failBoards/failLineups schalten.
function pageBackend({boards=[],lineups=[],details={}}={}){
 const state={requests:[],boards:[...boards],lineups:[...lineups],details:{...details},failBoards:false,failLineups:false};
 globalThis.fetch=async(path,options={})=>{
  const url=String(path),method=options.method||'GET';
  const body=options.body?JSON.parse(options.body):{};
  state.requests.push({path:url,method,body,headers:options.headers||{}});
  if(url==='/api/teams')return Response.json({role:'trainer',canManage:true,teams:[{id:teamA,name:'C-Jugend'}]});
  const kind=url.startsWith('/api/tactics/boards')?'board':url.startsWith('/api/tactics/lineups')?'lineup':null;
  if(!kind)throw Error('Unexpected request: '+url);
  if(kind==='board'&&state.failBoards)return Response.json({error:'Server nicht erreichbar.'},{status:503});
  if(kind==='lineup'&&state.failLineups)return Response.json({error:'Server nicht erreichbar.'},{status:503});
  const base=kind==='board'?'/api/tactics/boards':'/api/tactics/lineups';
  const key=kind==='board'?'boards':'lineups';
  if(method==='GET'&&url.includes('?id=')){
   const id=decodeURIComponent(url.slice(base.length+4));
   const full=state.details[id]||state[key].find(entry=>entry.id===id);
   if(!full)return Response.json({error:'Eintrag nicht gefunden.'},{status:404});
   return Response.json(kind==='board'?{board:full}:{lineup:full});
  }
  if(method==='GET')return Response.json(kind==='board'?{boards:state.boards}:{lineups:state.lineups});
  if(method==='PUT'){
   const list=state[key];
   const next={...(list.find(entry=>entry.id===body.id)||{createdBy:'user-a',updatedAt:'2026-12-27T10:00:00.000Z',isOwner:true}),...body};
   state[key]=list.map(entry=>entry.id===body.id?next:entry);
   return Response.json(kind==='board'?{board:next}:{lineup:next});
  }
  if(method==='PATCH'){
   const id=decodeURIComponent(url.slice(base.length+4));
   const list=state[key];
   const next={...(list.find(entry=>entry.id===id)||{}),pinned:!!body.pinned};
   state[key]=list.map(entry=>entry.id===id?next:entry);
   return Response.json(kind==='board'?{board:next}:{lineup:next});
  }
  if(method==='DELETE'){
   const id=decodeURIComponent(url.slice(base.length+4));
   state[key]=state[key].filter(entry=>entry.id!==id);
   return Response.json({ok:true});
  }
  throw Error('Unexpected request: '+method+' '+url);
 };
 return state;
}

function mountTactics(props={}){
 render(React.createElement(React.Fragment,null,
  React.createElement(Tactics,{workspaceId,...props}),
  React.createElement(Toaster)));
}

const ownBoardRow={id:'board-own',name:'Außenbahn überladen',teamId:teamA,teamName:'C-Jugend',formation:'4-3-3',updatedAt:'2026-12-26T10:00:00.000Z',createdBy:'user-a',isOwner:true};
const sharedBoardRow={id:'board-shared',name:'Standard Ecke links',teamId:null,teamName:null,formation:'3-5-2',updatedAt:'2026-12-19T10:00:00.000Z',createdBy:'user-b',isOwner:false};
const ownBoardDetail={...ownBoardRow,diagram:{caption:'',objects:[{x:10,y:20,label:'Tor',kind:'player',team:1}],arrows:[]}};
const sharedBoardDetail={...sharedBoardRow,diagram:{caption:'',objects:[{x:20,y:30,label:'IV',kind:'player',team:1}],arrows:[]}};
const ownLineupRow={id:'lineup-own',name:'Startelf Spieltag 12',teamId:teamA,teamName:'C-Jugend',formation:'4-4-2',updatedAt:'2026-12-25T10:00:00.000Z',createdBy:'user-a',isOwner:true};
const ownLineupDetail={...ownLineupRow,slots:formationPositions('4-4-2').map(position=>({...position,label:''}))};

test('the tactics page shows Aufstellung first, then Taktikboard, and lists own and shared boards with actions only on own',async()=>{
 const state=pageBackend({boards:[ownBoardRow,sharedBoardRow],details:{[ownBoardRow.id]:ownBoardDetail,[sharedBoardRow.id]:sharedBoardDetail}});
 try{
  mountTactics();
  const lineupTab=await screen.findByRole('button',{name:/Aufstellung/});
  assert.equal(lineupTab.getAttribute('aria-pressed'),'true');
  const boardTab=screen.getByRole('button',{name:/Taktikboard/});
  assert.equal(boardTab.getAttribute('aria-pressed'),'false');
  assert.equal(lineupTab.compareDocumentPosition(boardTab)&dom.window.Node.DOCUMENT_POSITION_FOLLOWING?true:false,true);
  fireEvent.click(boardTab);
  await screen.findByText('Außenbahn überladen');
  await screen.findByText('Standard Ecke links');
  assert.ok(screen.getByText('C-Jugend'));
  assert.ok(screen.getAllByText('Privat').length>=1);
  assert.equal(screen.getAllByText('Geteilt').length,1);
  assert.ok(screen.getByText(/Geändert am 26\.12\.2026/));
  assert.equal(screen.getAllByRole('button',{name:'Öffnen'}).length,2);
  assert.equal(screen.getAllByRole('button',{name:'Umbenennen'}).length,1);
  assert.equal(screen.getAllByRole('button',{name:'Löschen'}).length,1);
  const listCall=state.requests.find(request=>request.path==='/api/tactics/boards'&&request.method==='GET');
  assert.ok(listCall);
  assert.equal(listCall.headers['x-workspace-id'],workspaceId);
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('eigene Eintraege lassen sich anheften und stehen danach oben',async()=>{
 const newer={...ownBoardRow,id:'board-new',name:'Neuer Entwurf',updatedAt:'2026-12-27T10:00:00.000Z'};
 const state=pageBackend({boards:[newer,ownBoardRow,sharedBoardRow],details:{[ownBoardRow.id]:ownBoardDetail},lineups:[ownLineupRow]});
 try{
  mountTactics();
  fireEvent.click(await screen.findByRole('button',{name:/Taktikboard/}));
  await screen.findByText('Außenbahn überladen');
  assert.equal(screen.getAllByRole('button',{name:'Anpinnen'}).length,2);
  assert.equal(screen.queryByRole('button',{name:'Anpinnen lösen'}),null);
  fireEvent.click(screen.getAllByRole('button',{name:'Anpinnen'})[1]);
  await screen.findByText('Eintrag angeheftet.');
  const patch=state.requests.find(request=>request.method==='PATCH');
  assert.equal(patch.path,'/api/tactics/boards?id='+ownBoardRow.id);
  assert.deepEqual(patch.body,{pinned:true});
  await screen.findByText('Angeheftet');
  const headings=screen.getAllByRole('heading',{level:4}).map(node=>node.textContent);
  assert.equal(headings[0],'Außenbahn überladen');
  assert.equal(screen.getAllByText('Geteilt').length,1);

  fireEvent.click(screen.getByRole('button',{name:'Anpinnen lösen'}));
  await screen.findByText('Eintrag gelöst.');
  const patches=state.requests.filter(request=>request.method==='PATCH');
  assert.equal(patches.length,2);
  assert.deepEqual(patches[1].body,{pinned:false});
  await new Promise(resolve=>setTimeout(resolve,100));
  assert.equal(screen.queryByText('Angeheftet'),null);
  const after=screen.getAllByRole('heading',{level:4}).map(node=>node.textContent);
  assert.equal(after[0],'Neuer Entwurf');
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('das Anheften einer Aufstellung nutzt den Lineup-Endpunkt',async()=>{
 const state=pageBackend({boards:[],lineups:[ownLineupRow],details:{[ownLineupRow.id]:ownLineupDetail}});
 try{
  mountTactics();
  await screen.findByRole('button',{name:/Taktikboard/});
  fireEvent.click(screen.getByRole('button',{name:/Aufstellung/}));
  await screen.findByText('Startelf Spieltag 12');
  fireEvent.click(screen.getByRole('button',{name:'Anpinnen'}));
  await waitFor(()=>assert.ok(state.requests.some(request=>request.method==='PATCH')));
  const patch=state.requests.find(request=>request.method==='PATCH');
  assert.equal(patch.path,'/api/tactics/lineups?id='+ownLineupRow.id);
  assert.deepEqual(patch.body,{pinned:true});
  await screen.findByText('Angeheftet');
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('the tactics page shows an empty board list and Neu opens a new board',async()=>{
 pageBackend({boards:[]});
 try{
  mountTactics();
  fireEvent.click(await screen.findByRole('button',{name:/Taktikboard/}));
  await screen.findByText('Noch kein Brett gespeichert.');
  assert.ok(screen.getByRole('img',{name:'Taktikbrett mit Spielzug'}));
  fireEvent.click(screen.getByRole('button',{name:'Neu'}));
  await screen.findByRole('heading',{name:'Neues Brett'});
  assert.equal(screen.getByLabelText('Name').value,'');
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('deleting a board asks first, sends DELETE with its id and reloads the list',async()=>{
 const state=pageBackend({boards:[ownBoardRow],details:{[ownBoardRow.id]:ownBoardDetail}});
 const previous=globalThis.confirm;
 const asks=[];
 globalThis.confirm=message=>{asks.push(message);return true};
 try{
  mountTactics();
  fireEvent.click(await screen.findByRole('button',{name:/Taktikboard/}));
  await screen.findByText('Außenbahn überladen');
  fireEvent.click(screen.getByRole('button',{name:'Löschen'}));
  await waitFor(()=>assert.deepEqual(asks,['Eintrag wirklich löschen?']));
  await waitFor(()=>assert.ok(state.requests.some(request=>request.method==='DELETE')));
  const request=state.requests.find(entry=>entry.method==='DELETE');
  assert.equal(request.path,'/api/tactics/boards?id='+ownBoardRow.id);
  await screen.findByText('Eintrag gelöscht.');
  await screen.findByText('Noch kein Brett gespeichert.');
  assert.equal(state.requests.filter(entry=>entry.path==='/api/tactics/boards'&&entry.method==='GET').length>=2,true);
  assert.equal(state.boards.length,0);
 }finally{globalThis.confirm=previous;cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('renaming an own board loads the full entry first and sends PUT with all fields',async()=>{
 const state=pageBackend({boards:[ownBoardRow],details:{[ownBoardRow.id]:ownBoardDetail}});
 try{
  mountTactics();
  fireEvent.click(await screen.findByRole('button',{name:/Taktikboard/}));
  await screen.findByText('Außenbahn überladen');
  fireEvent.click(screen.getByRole('button',{name:'Umbenennen'}));
  const input=await screen.findByLabelText('Neuer Name');
  assert.equal(input.value,'Außenbahn überladen');
  fireEvent.change(input,{target:{value:'Außenbahn neu'}});
  fireEvent.click(screen.getByRole('button',{name:'Speichern'}));
  await waitFor(()=>assert.ok(state.requests.some(request=>request.method==='PUT')));
  const detailIndex=state.requests.findIndex(request=>request.method==='GET'&&request.path==='/api/tactics/boards?id='+ownBoardRow.id);
  const putIndex=state.requests.findIndex(request=>request.method==='PUT');
  assert.ok(detailIndex>=0);
  assert.ok(detailIndex<putIndex);
  const put=state.requests[putIndex];
  assert.equal(put.path,'/api/tactics/boards');
  assert.deepEqual(put.body,{id:ownBoardRow.id,name:'Außenbahn neu',teamId:teamA,formation:'4-3-3',diagram:ownBoardDetail.diagram});
  await screen.findByText('Eintrag umbenannt.');
  await screen.findByText('Außenbahn neu');
  assert.equal(screen.queryByLabelText('Neuer Name'),null);
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('opening a shared board shows a read-only static drawing with share and print',async()=>{
 const state=pageBackend({boards:[sharedBoardRow],details:{[sharedBoardRow.id]:sharedBoardDetail}});
 try{
  mountTactics();
  fireEvent.click(await screen.findByRole('button',{name:/Taktikboard/}));
  await screen.findByText('Standard Ecke links');
  fireEvent.click(screen.getByRole('button',{name:'Öffnen'}));
  await waitFor(()=>assert.ok(state.requests.some(request=>request.path==='/api/tactics/boards?id='+sharedBoardRow.id)));
  await screen.findByText(/gehört einer anderen Trainerin oder einem anderen Trainer/);
  assert.equal(screen.queryByRole('button',{name:'Speichern'}),null);
  assert.equal(screen.queryByRole('button',{name:'Umbenennen'}),null);
  assert.ok(screen.getByRole('img',{name:'Standard Ecke links'}));
  assert.ok(screen.getByText('Geteilt'));
  assert.ok(screen.getByRole('button',{name:'Teilen'}));
  assert.ok(screen.getByRole('button',{name:'Drucken'}));
  assert.ok(screen.getByRole('button',{name:'Zurück zur Liste'}));
  fireEvent.click(screen.getByRole('button',{name:'Zurück zur Liste'}));
  await screen.findByRole('button',{name:/Taktikboard/});
  await screen.findByText('Standard Ecke links');
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('a failing list request shows an error with a retry button',async()=>{
 const state=pageBackend({boards:[]});
 state.failBoards=true;
 try{
  mountTactics();
  fireEvent.click(await screen.findByRole('button',{name:/Taktikboard/}));
  await screen.findByText('Bretter konnten nicht geladen werden.');
  assert.ok(screen.getByRole('alert'));
  assert.ok(screen.getByText('Server nicht erreichbar.'));
  assert.equal(screen.queryByRole('button',{name:'Neu'}),null);
  state.failBoards=false;
  fireEvent.click(screen.getByRole('button',{name:'Erneut'}));
  await screen.findByText('Noch kein Brett gespeichert.');
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('the Aufstellung tab is the default, loads the lineup list and opens an own lineup in the editor',async()=>{
 const state=pageBackend({boards:[ownBoardRow],lineups:[ownLineupRow],details:{[ownLineupRow.id]:ownLineupDetail}});
 try{
  mountTactics();
  await screen.findByRole('button',{name:/Aufstellung/});
  await screen.findByText('Startelf Spieltag 12');
  assert.ok(state.requests.some(request=>request.path==='/api/tactics/lineups'&&request.method==='GET'));
  assert.equal(screen.queryByText('Außenbahn überladen'),null);
  assert.ok(screen.getByText(/Geändert am 25\.12\.2026/));
  fireEvent.click(screen.getByRole('button',{name:'Öffnen'}));
  await screen.findByRole('heading',{name:'Aufstellung bearbeiten'});
  assert.equal(screen.getByLabelText('Name').value,'Startelf Spieltag 12');
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('ein Eintrag aus einem Termin oeffnet sich in der Taktikseite direkt',async()=>{
 const state=pageBackend({boards:[ownBoardRow],lineups:[ownLineupRow],details:{[ownLineupRow.id]:ownLineupDetail,[ownBoardRow.id]:ownBoardDetail}});
 let opened=0;
 try{
  mountTactics({initialOpen:{kind:'lineup',id:ownLineupRow.id},onOpened:()=>{opened+=1}});
  await screen.findByRole('heading',{name:'Aufstellung bearbeiten'});
  assert.equal(screen.getByLabelText('Name').value,'Startelf Spieltag 12');
  assert.ok(state.requests.some(request=>request.path==='/api/tactics/lineups?id='+ownLineupRow.id));
  await waitFor(()=>assert.equal(opened,1));
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});
