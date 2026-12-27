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
const {default:Toaster}=await import('../src/components/Toaster.jsx');
const {clearToasts}=await import('../src/lib/toast.js');
const originalFetch=globalThis.fetch;
const originalPrint=dom.window.print;
const workspaceId='11111111-1111-4111-8111-111111111111';
const teamA='22222222-2222-4222-8222-222222222222';

// Simuliert die Taktik-API für Bretter: Speichern (POST) und Ändern (PUT)
// antworten mit dem gespeicherten Brett und protokollieren jeden Aufruf.
function backend(){
 const state={requests:[],saved:[]};
 globalThis.fetch=async(path,options={})=>{
  const method=options.method||'GET';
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

test('a new board saves name, formation and no team via POST and reports the saved board',async()=>{
 const state=backend();
 const saved=[];
 try{
  mount({teams:[{id:teamA,name:'C-Jugend'}],onSaved:entry=>saved.push(entry)});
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
  assert.equal(screen.getByLabelText('Formation').value,'4-3-3');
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

test('changing the formation on an empty drawing fills eleven players without asking and broken input falls back to 4-4-2',async()=>{
 const state=backend();
 const previous=globalThis.confirm;
 let asks=0;
 globalThis.confirm=()=>{asks++;return false};
 try{
  mount({initial:{id:'b1',name:'Kaputt',teamId:null,formation:'unbekannt',diagram:{objects:'kaputt',arrows:null}}});
  assert.equal(screen.getByLabelText('Formation').value,'4-4-2');
  assert.ok(screen.getByText(/0\/60/));
  fireEvent.change(screen.getByLabelText('Formation'),{target:{value:'4-3-3'}});
  assert.equal(screen.getByLabelText('Formation').value,'4-3-3');
  assert.ok(screen.getByText(/11\/60/));
  assert.equal(asks,0);
  assert.equal(state.requests.length,0);
 }finally{cleanup();globalThis.confirm=previous;globalThis.fetch=originalFetch;clearToasts()}
});

test('changing the formation with a drawing asks first and keeps the selection on cancel',async()=>{
 backend();
 try{
  let answer=false;
  const asks=[];
  const previous=globalThis.confirm;
  globalThis.confirm=message=>{asks.push(message);return answer};
  try{
   mount({initial:{id:'b1',name:'Spielzug',teamId:null,formation:'4-4-2',diagram:diagramWithOnePlayer()}});
   fireEvent.change(screen.getByLabelText('Formation'),{target:{value:'4-3-3'}});
   assert.deepEqual(asks,['Zeichnung durch die Formation ersetzen?']);
   assert.equal(screen.getByLabelText('Formation').value,'4-4-2');
   assert.ok(screen.getByText(/1\/60/));
   answer=true;
   fireEvent.change(screen.getByLabelText('Formation'),{target:{value:'4-3-3'}});
   assert.equal(asks.length,2);
   assert.equal(screen.getByLabelText('Formation').value,'4-3-3');
   assert.ok(screen.getByText(/11\/60/));
  }finally{globalThis.confirm=previous}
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
