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
const {default:Social,SOCIAL_BACKGROUND_TIMEOUT_MS}=await import('../src/components/Social.jsx');
const {default:Events}=await import('../src/components/Events.jsx');
const {default:Toaster}=await import('../src/components/Toaster.jsx');
const {clearToasts}=await import('../src/lib/toast.js');
const {opponentKey}=await import('../shared/social.mjs');
const originalFetch=globalThis.fetch;
const TOUCH=/\b(min-h-11|h-11)\b/;
const workspaceId='11111111-1111-4111-8111-111111111111';
const teamA='22222222-2222-4222-8222-222222222222';
const teamB='33333333-3333-4333-8333-333333333333';
const uploadedOpponentLogo='https://example.supabase.co/storage/v1/object/public/social/ws/opponent/2.png?v=2';
const MOODS=[{id:'flutlicht',label:'Flutlicht'},{id:'spieltag',label:'Spieltag'},{id:'grafik',label:'Grafisch'}];

function makeMatch(overrides={}){
 return {
  id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  teamId:teamA,
  teamName:'U15',
  opponent:'DJK SSV Ommerborn Sand',
  isHome:true,
  competition:'Kreispokal A-Klasse',
  startsAt:'2027-01-24T14:15:00.000Z',
  location:'Sportplatz Bergisch Gladbach',
  opponentLogo:null,
  backgrounds:{flutlicht:'https://example.supabase.co/bg-flutlicht.jpg',spieltag:null,grafik:null},
  ...overrides,
 };
}
const match2=()=>makeMatch({
 id:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',teamId:teamB,teamName:'Herren',opponent:'TuS Moitzfeld',isHome:false,
 startsAt:'2027-01-31T10:00:00.000Z',location:'Sportplatz Altenberg',
 backgrounds:{flutlicht:'https://example.supabase.co/bg-herren-flutlicht.jpg',spieltag:null,grafik:null},
});

// Fetch-Stub fuer /api/social: GET formgemaess aus Task 4, Hintergrund-POST
// zaehlt Aufrufe und kann offen bleiben oder fehlschlagen, Logo-Upload/DELETE
// antworten wie der Worker.
function socialBackend({matches=[makeMatch()],clubLogo=null}={}){
 const state={matches:matches.map(m=>({...m,backgrounds:{...m.backgrounds}})),requests:[],backgroundCalls:[],backgroundError:null,logoError:null,holdBackground:false,releaseBackground:null};
 globalThis.fetch=async(path,options={})=>{
  const method=options.method||'GET';
  const url=new URL(String(path),'https://example.com');
  const entry={method,path:url.pathname,params:Object.fromEntries(url.searchParams),headers:options.headers||{},body:options.body??null,credentials:options.credentials};
  state.requests.push(entry);
  if(url.pathname==='/api/social'&&method==='GET'){
   return Response.json({
    club:{id:workspaceId,name:'SC 27 Bergisch Gladbach',logo:clubLogo},
    moods:MOODS,
    matches:state.matches,
   });
  }
  if(url.pathname==='/api/social'&&url.searchParams.get('action')==='background'&&method==='POST'){
   const body=JSON.parse(options.body);
   state.backgroundCalls.push(body);
   const answer=()=>{
    if(state.backgroundError)return Response.json({error:state.backgroundError},{status:502});
    const url='https://example.supabase.co/bg-'+body.teamId+'-'+body.mood+(body.fresh?'-fresh':'-v1')+'.jpg';
    return Response.json({background:{mood:body.mood,url,updatedAt:'2027-01-02T00:00:00.000Z'}});
   };
   if(state.holdBackground)return new Promise(resolve=>{state.releaseBackground=()=>resolve(answer())});
   return answer();
  }
  if(url.pathname==='/api/social'&&url.searchParams.get('action')==='opponent-logo'){
   if(method==='POST'){
    if(state.logoError)return Response.json({error:state.logoError},{status:415});
    const opponent=options.body.get('opponent');
    return Response.json({opponent,opponentKey:opponentKey(opponent),logo:uploadedOpponentLogo});
   }
   if(method==='DELETE')return Response.json({ok:true});
  }
  throw Error('Unexpected request: '+method+' '+path);
 };
 return state;
}

function renderStub(){
 const calls=[],blobTypes=[];
 const renderMatchday=async options=>{
  calls.push(options);
  const height=options.format==='feed'?1350:1920;
  return {
   width:1080,
   height,
   toBlob(callback,type){blobTypes.push(type);callback(new Blob(['png'],{type:type||'image/png'}));},
  };
 };
 return {calls,blobTypes,renderMatchday};
}

function mountSocial({renderMatchday,props={}}={}){
 return render(React.createElement(React.Fragment,null,
  React.createElement(Toaster),
  React.createElement(Social,{workspaceId,user:{id:'user-1',profile:{firstName:'Benni'}},renderMatchday,...props})));
}

function chooseFile(label,file){
 const input=screen.getByLabelText(label);
 Object.defineProperty(input,'files',{value:[file],configurable:true});
 fireEvent.change(input);
}

test('Liste zeigt Termine, erster ist vorausgewaehlt und die Angaben sind vorbelegt',async()=>{
 const stub=renderStub();
 socialBackend({matches:[makeMatch(),match2()]});
 try{
  mountSocial({renderMatchday:stub.renderMatchday});
  await screen.findByLabelText('Gegner');
  const list=screen.getByRole('group',{name:'Kommende Spiele'});
  const buttons=within(list).getAllByRole('button');
  assert.equal(buttons.length,2);
  assert.equal(buttons[0].getAttribute('aria-pressed'),'true');
  assert.equal(buttons[1].getAttribute('aria-pressed'),'false');
  assert.match(buttons[0].textContent,/U15 – DJK SSV Ommerborn Sand/);
  assert.match(buttons[0].textContent,/24\.01\.2027/);
  assert.match(buttons[0].textContent,/15:15/);
  assert.equal(screen.getByLabelText('Mannschaft').value,'U15');
  assert.equal(screen.getByLabelText('Heim / Auswärts').value,'home');
  assert.equal(screen.getByLabelText('Gegner').value,'DJK SSV Ommerborn Sand');
  assert.equal(screen.getByLabelText('Datum').value,'2027-01-24');
  assert.equal(screen.getByLabelText('Uhrzeit').value,'15:15');
  assert.equal(screen.getByLabelText('Wettbewerb').value,'Kreispokal A-Klasse');
  assert.equal(screen.getByLabelText('Ort').value,'Sportplatz Bergisch Gladbach');
  fireEvent.click(buttons[1]);
  await waitFor(()=>assert.equal(screen.getByLabelText('Gegner').value,'TuS Moitzfeld'));
  assert.equal(screen.getByLabelText('Datum').value,'2027-01-31');
  assert.equal(screen.getByLabelText('Uhrzeit').value,'11:00');
  assert.equal(screen.getByLabelText('Heim / Auswärts').value,'away');
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('initialEventId waehlt den uebergebenen Termin und ruft onEventHandled genau einmal',async()=>{
 const stub=renderStub();
 const state=socialBackend({matches:[makeMatch(),match2()]});
 let handled=0;
 try{
  mountSocial({renderMatchday:stub.renderMatchday,props:{initialEventId:match2().id,onEventHandled:()=>{handled++}}});
  await screen.findByLabelText('Gegner');
  assert.equal(handled,1);
  assert.equal(screen.getByLabelText('Gegner').value,'TuS Moitzfeld');
  const list=screen.getByRole('group',{name:'Kommende Spiele'});
  const buttons=within(list).getAllByRole('button');
  assert.equal(buttons[1].getAttribute('aria-pressed'),'true');
  assert.equal(buttons[0].getAttribute('aria-pressed'),'false');
  assert.ok(state.requests.some(request=>request.path==='/api/social'&&request.params.eventId===match2().id));
  fireEvent.click(screen.getByRole('button',{name:'Zeit'}));
  await waitFor(()=>assert.ok(stub.calls.some(call=>call.template==='zeit')));
  assert.equal(handled,1);
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('initialEventId ausserhalb der Liste ruft onEventHandled genau einmal und zeigt die Seite',async()=>{
 const stub=renderStub();
 socialBackend({matches:[makeMatch()]});
 let handled=0;
 try{
  mountSocial({renderMatchday:stub.renderMatchday,props:{initialEventId:'cccccccc-cccc-4ccc-8ccc-cccccccccccc',onEventHandled:()=>{handled++}}});
  await screen.findByLabelText('Gegner');
  assert.equal(handled,1);
  assert.equal(screen.getByLabelText('Gegner').value,'DJK SSV Ommerborn Sand');
  assert.ok(screen.getByRole('heading',{name:'Matchday-Bilder'}));
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('Gegner aendern bleibt nach Vorlagenwechsel erhalten und die Vorschau zeichnet neu',async()=>{
 const stub=renderStub();
 socialBackend();
 try{
  mountSocial({renderMatchday:stub.renderMatchday});
  await screen.findByLabelText('Gegner');
  await waitFor(()=>assert.ok(stub.calls.length>=2));
  fireEvent.change(screen.getByLabelText('Gegner'),{target:{value:'TuS Moitzfeld'}});
  await waitFor(()=>assert.ok(stub.calls.some(call=>call.data?.opponent==='TuS Moitzfeld')));
  fireEvent.click(screen.getByRole('button',{name:'Zeit'}));
  assert.equal(screen.getByLabelText('Gegner').value,'TuS Moitzfeld');
  await waitFor(()=>{
   const zeitCalls=stub.calls.filter(call=>call.template==='zeit');
   assert.ok(zeitCalls.some(call=>call.format==='feed'&&call.data?.opponent==='TuS Moitzfeld'));
   assert.ok(zeitCalls.some(call=>call.format==='story'&&call.data?.opponent==='TuS Moitzfeld'));
  });
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('Vorlage: drei Knoepfe, Standard Poster, genau einer gedrueckt, Neuzeichnen beider Formate',async()=>{
 const stub=renderStub();
 socialBackend();
 try{
  mountSocial({renderMatchday:stub.renderMatchday});
  await screen.findByLabelText('Gegner');
  await waitFor(()=>assert.ok(stub.calls.length>=2));
  for(const label of ['Poster','Zeit','Grafik'])assert.ok(screen.getByRole('button',{name:label}));
  assert.equal(screen.getByRole('button',{name:'Poster'}).getAttribute('aria-pressed'),'true');
  assert.equal(screen.getByRole('button',{name:'Zeit'}).getAttribute('aria-pressed'),'false');
  assert.equal(screen.getByRole('button',{name:'Grafik'}).getAttribute('aria-pressed'),'false');
  assert.ok(stub.calls.some(call=>call.template==='poster'&&call.format==='feed'));
  assert.ok(stub.calls.some(call=>call.template==='poster'&&call.format==='story'));
  fireEvent.click(screen.getByRole('button',{name:'Grafik'}));
  assert.equal(screen.getByRole('button',{name:'Poster'}).getAttribute('aria-pressed'),'false');
  assert.equal(screen.getByRole('button',{name:'Zeit'}).getAttribute('aria-pressed'),'false');
  assert.equal(screen.getByRole('button',{name:'Grafik'}).getAttribute('aria-pressed'),'true');
  assert.equal(screen.getAllByRole('button',{pressed:true}).filter(button=>['Poster','Zeit','Grafik'].includes(button.textContent)).length,1);
  await waitFor(()=>{
   const grafik=stub.calls.filter(call=>call.template==='grafik');
   assert.ok(grafik.some(call=>call.format==='feed'));
   assert.ok(grafik.some(call=>call.format==='story'));
  });
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('Stimmung: Standard Flutlicht, Spieltag ruft Hintergrund-POST, Neues Motiv mit fresh',async()=>{
 const stub=renderStub();
 const state=socialBackend();
 try{
  mountSocial({renderMatchday:stub.renderMatchday});
  await screen.findByLabelText('Gegner');
  await waitFor(()=>assert.ok(stub.calls.length>=2));
  const moodGroup=screen.getByRole('group',{name:'Stimmung'});
  assert.equal(within(moodGroup).getByRole('button',{name:'Flutlicht'}).getAttribute('aria-pressed'),'true');
  assert.equal(within(moodGroup).getByRole('button',{name:'Spieltag'}).getAttribute('aria-pressed'),'false');
  assert.equal(within(moodGroup).getByRole('button',{name:'Grafisch'}).getAttribute('aria-pressed'),'false');
  fireEvent.click(within(moodGroup).getByRole('button',{name:'Spieltag'}));
  await waitFor(()=>assert.equal(state.backgroundCalls.length,1));
  assert.deepEqual(state.backgroundCalls[0],{teamId:teamA,mood:'spieltag'});
  assert.equal(within(moodGroup).getByRole('button',{name:'Spieltag'}).getAttribute('aria-pressed'),'true');
  assert.equal(within(moodGroup).getByRole('button',{name:'Flutlicht'}).getAttribute('aria-pressed'),'false');
  await waitFor(()=>assert.ok(stub.calls.some(call=>String(call.urls?.background).includes('-spieltag-v1'))));
  const neue=screen.getByRole('button',{name:'Neues Motiv'});
  await waitFor(()=>assert.equal(neue.disabled,false));
  fireEvent.click(neue);
  await waitFor(()=>assert.equal(state.backgroundCalls.length,2));
  assert.deepEqual(state.backgroundCalls[1],{teamId:teamA,mood:'spieltag',fresh:true});
  await waitFor(()=>assert.ok(stub.calls.some(call=>String(call.urls?.background).includes('-spieltag-fresh'))));
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('fehlende Logos: Hinweis auf Initialen-Badge und Vereinslogo nur Anzeige',async()=>{
 const stub=renderStub();
 socialBackend({clubLogo:null});
 try{
  mountSocial({renderMatchday:stub.renderMatchday});
  await screen.findByLabelText('Gegner');
  assert.ok(screen.getByText('Ohne Logo wird ein Initialen-Badge verwendet'));
  const clubGroup=screen.getByRole('group',{name:'Vereinslogo'});
  assert.ok(within(clubGroup).getByText('In der Verein-Seite änderbar'));
  assert.equal(within(clubGroup).queryByRole('button'),null);
  assert.equal(within(clubGroup).queryByLabelText(/Vereinslogo auswählen/),null);
  assert.equal(screen.queryByAltText('Vereinslogo'),null);
  assert.equal(screen.queryByAltText('Gegnerlogo'),null);
  assert.ok(screen.getByText('DSO'));
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('Gegnerlogo hochladen, freistellen und entfernen laeuft ueber multipart /api/social',async()=>{
 const stub=renderStub();
 const state=socialBackend();
 try{
  mountSocial({renderMatchday:stub.renderMatchday});
  await screen.findByLabelText('Gegner');
  const file=new File([new Uint8Array([137,80,78,71,13,10,26,10])],'wappen.png',{type:'image/png'});
  chooseFile('Gegnerlogo auswählen',file);
  await waitFor(()=>assert.equal(state.requests.filter(request=>request.path==='/api/social'&&request.params.action==='opponent-logo'&&request.method==='POST').length,1));
  const upload=state.requests.find(request=>request.path==='/api/social'&&request.params.action==='opponent-logo'&&request.method==='POST');
  assert.equal(upload.credentials,'same-origin');
  assert.equal(upload.headers['x-workspace-id'],workspaceId);
  assert.ok(upload.body instanceof FormData);
  assert.equal(upload.body.get('opponent'),'DJK SSV Ommerborn Sand');
  assert.equal(upload.body.get('cutout'),null);
  const sent=upload.body.get('image');
  assert.equal(sent.name,'wappen.png');
  assert.equal(sent.type,'image/png');
  assert.equal(sent.size,file.size);
  await waitFor(()=>assert.equal(screen.getByAltText('Gegnerlogo').getAttribute('src'),uploadedOpponentLogo));
  assert.ok(screen.getByRole('button',{name:'Entfernen'}));
  const cutoutFile=new File([new Uint8Array([255,216,255,224])],'wappen.jpg',{type:'image/jpeg'});
  chooseFile('Gegnerlogo zum Freistellen auswählen',cutoutFile);
  await waitFor(()=>assert.equal(state.requests.filter(request=>request.path==='/api/social'&&request.params.action==='opponent-logo'&&request.method==='POST').length,2));
  const cutoutUpload=state.requests.filter(request=>request.path==='/api/social'&&request.params.action==='opponent-logo'&&request.method==='POST')[1];
  assert.equal(cutoutUpload.body.get('cutout'),'1');
  assert.equal(cutoutUpload.body.get('image').type,'image/jpeg');
  fireEvent.click(screen.getByRole('button',{name:'Entfernen'}));
  await waitFor(()=>assert.equal(state.requests.filter(request=>request.path==='/api/social'&&request.params.action==='opponent-logo'&&request.method==='DELETE').length,1));
  const removal=state.requests.find(request=>request.path==='/api/social'&&request.params.action==='opponent-logo'&&request.method==='DELETE');
  assert.equal(removal.params.name,'DJK SSV Ommerborn Sand');
  assert.equal(removal.credentials,'same-origin');
  assert.equal(removal.headers['x-workspace-id'],workspaceId);
  await waitFor(()=>assert.equal(screen.queryByAltText('Gegnerlogo'),null));
  assert.equal(screen.queryByRole('button',{name:'Entfernen'}),null);
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('Gegnerlogo folgt dem editierbaren Gegnernamen: kein altes Wappen, Upload sofort sichtbar, Entfernen am Feldnamen',async()=>{
 const stub=renderStub();
 const oldLogo='https://example.supabase.co/storage/v1/object/public/social/ws/opponent/1.png?v=1';
 const state=socialBackend({matches:[makeMatch({opponentLogo:oldLogo})]});
 try{
  mountSocial({renderMatchday:stub.renderMatchday});
  await screen.findByLabelText('Gegner');
  await waitFor(()=>assert.ok(stub.calls.some(call=>call.urls?.opponentLogo===oldLogo)));
  assert.equal(screen.getByAltText('Gegnerlogo').getAttribute('src'),oldLogo);
  fireEvent.change(screen.getByLabelText('Gegner'),{target:{value:'TuS Moitzfeld'}});
  await waitFor(()=>{
   const renamed=stub.calls.filter(call=>call.data?.opponent==='TuS Moitzfeld');
   assert.ok(renamed.length>=2);
   assert.ok(renamed.every(call=>call.urls?.opponentLogo===null));
  });
  assert.equal(screen.queryByAltText('Gegnerlogo'),null);
  assert.equal(screen.queryByRole('button',{name:'Entfernen'}),null);
  chooseFile('Gegnerlogo auswählen',new File([new Uint8Array([137,80,78,71,13,10,26,10])],'neu.png',{type:'image/png'}));
  await waitFor(()=>assert.equal(state.requests.filter(request=>request.path==='/api/social'&&request.params.action==='opponent-logo'&&request.method==='POST').length,1));
  const upload=state.requests.find(request=>request.path==='/api/social'&&request.params.action==='opponent-logo'&&request.method==='POST');
  assert.equal(upload.body.get('opponent'),'TuS Moitzfeld');
  await waitFor(()=>assert.equal(screen.getByAltText('Gegnerlogo').getAttribute('src'),uploadedOpponentLogo));
  await waitFor(()=>assert.ok(stub.calls.some(call=>call.data?.opponent==='TuS Moitzfeld'&&call.urls?.opponentLogo===uploadedOpponentLogo)));
  assert.ok(screen.getByRole('button',{name:'Entfernen'}));
  fireEvent.click(screen.getByRole('button',{name:'Entfernen'}));
  await waitFor(()=>assert.equal(state.requests.filter(request=>request.path==='/api/social'&&request.params.action==='opponent-logo'&&request.method==='DELETE').length,1));
  const removal=state.requests.find(request=>request.path==='/api/social'&&request.params.action==='opponent-logo'&&request.method==='DELETE');
  assert.equal(removal.params.name,'TuS Moitzfeld');
  await waitFor(()=>assert.equal(screen.queryByAltText('Gegnerlogo'),null));
  await waitFor(()=>{
   const renamed=stub.calls.filter(call=>call.data?.opponent==='TuS Moitzfeld');
   assert.equal(renamed.at(-1)?.urls?.opponentLogo,null);
  });
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('der Hintergrund-POST wartet mit eigenem Timeout laenger als 60 s',async()=>{
 const stub=renderStub();
 const state=socialBackend({matches:[makeMatch({backgrounds:{flutlicht:null,spieltag:null,grafik:null}})]});
 const descriptor=Object.getOwnPropertyDescriptor(AbortSignal,'timeout');
 const recorded=[];
 try{
  assert.ok(SOCIAL_BACKGROUND_TIMEOUT_MS>60000);
  Object.defineProperty(AbortSignal,'timeout',{
   value:function(ms){recorded.push(ms);return descriptor.value.call(AbortSignal,ms)},
   configurable:true,writable:true,
  });
  mountSocial({renderMatchday:stub.renderMatchday});
  await waitFor(()=>assert.equal(state.backgroundCalls.length,1));
  await waitFor(()=>assert.ok(stub.calls.length>=2));
  assert.ok(recorded.includes(SOCIAL_BACKGROUND_TIMEOUT_MS));
  assert.ok(recorded.some(ms=>ms>60000));
 }finally{
  if(descriptor)Object.defineProperty(AbortSignal,'timeout',descriptor);
  cleanup();globalThis.fetch=originalFetch;clearToasts();
 }
});

test('Gegnerlogo-Fehler erscheint als Meldung und laesst die Vorschau unveraendert',async()=>{
 const stub=renderStub();
 const state=socialBackend();
 state.logoError='Bitte ein PNG- oder WebP-Bild senden.';
 try{
  mountSocial({renderMatchday:stub.renderMatchday});
  await screen.findByLabelText('Gegner');
  chooseFile('Gegnerlogo auswählen',new File([new Uint8Array([255,216,255,224])],'foto.jpg',{type:'image/jpeg'}));
  await screen.findByRole('alert');
  assert.ok(screen.getByText('Bitte ein PNG- oder WebP-Bild senden.'));
  assert.equal(screen.queryByAltText('Gegnerlogo'),null);
  assert.equal(screen.queryByRole('button',{name:'Entfernen'}),null);
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('Teilen erscheint nur mit navigator.share und teilt die PNG-Datei mit Dateinamen',async()=>{
 const stub=renderStub();
 socialBackend();
 const originalNav=Object.getOwnPropertyDescriptor(globalThis,'navigator');
 const shared=[];
 try{
  Object.defineProperty(globalThis,'navigator',{value:{
   share:async payload=>{shared.push(payload)},
   canShare:()=>true,
  },configurable:true});
  mountSocial({renderMatchday:stub.renderMatchday});
  await screen.findByLabelText('Gegner');
  const buttons=screen.getAllByRole('button',{name:'Teilen'});
  assert.equal(buttons.length,2);
  await waitFor(()=>assert.equal(buttons[1].disabled,false));
  fireEvent.click(buttons[1]);
  await waitFor(()=>assert.equal(shared.length,1));
  assert.equal(shared[0].files[0].name,'matchday-u15-djk-ssv-ommerborn-sand-2027-01-24-story.png');
  assert.equal(shared[0].files[0].type,'image/png');
 }finally{
  if(originalNav)Object.defineProperty(globalThis,'navigator',originalNav);
  cleanup();globalThis.fetch=originalFetch;clearToasts();
 }
});

test('Herunterladen je Vorschau nutzt canvas.toBlob mit Dateiname aus matchdayFilename',async()=>{
 const stub=renderStub();
 socialBackend();
 const anchorClicks=[];
 const originalClick=dom.window.HTMLAnchorElement.prototype.click;
 dom.window.HTMLAnchorElement.prototype.click=function(){anchorClicks.push({download:this.download,href:this.href})};
 try{
  mountSocial({renderMatchday:stub.renderMatchday});
  await screen.findByLabelText('Gegner');
  const buttons=screen.getAllByRole('button',{name:'Herunterladen'});
  assert.equal(buttons.length,2);
  await waitFor(()=>assert.equal(buttons[0].disabled,false));
  await waitFor(()=>assert.equal(buttons[1].disabled,false));
  fireEvent.click(buttons[0]);
  await waitFor(()=>assert.equal(anchorClicks.length,1));
  assert.equal(anchorClicks[0].download,'matchday-u15-djk-ssv-ommerborn-sand-2027-01-24-feed.png');
  assert.deepEqual(stub.blobTypes,['image/png']);
  await waitFor(()=>assert.equal(buttons[1].disabled,false));
  fireEvent.click(buttons[1]);
  await waitFor(()=>assert.equal(anchorClicks.length,2));
  assert.equal(anchorClicks[1].download,'matchday-u15-djk-ssv-ommerborn-sand-2027-01-24-story.png');
  assert.deepEqual(stub.blobTypes,['image/png','image/png']);
 }finally{
  dom.window.HTMLAnchorElement.prototype.click=originalClick;
  cleanup();globalThis.fetch=originalFetch;clearToasts();
 }
});

test('Leerzustand ohne kommende Spiele zeigt den Hinweistext',async()=>{
 const stub=renderStub();
 socialBackend({matches:[]});
 try{
  mountSocial({renderMatchday:stub.renderMatchday});
  await screen.findByText('Keine kommenden Spiele gefunden. Termine unter Termine anlegen oder importieren.');
  assert.equal(stub.calls.length,0);
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('Fehler beim Hintergrund zeigt Meldung und Erneut versuchen',async()=>{
 const stub=renderStub();
 const state=socialBackend({matches:[makeMatch({backgrounds:{flutlicht:null,spieltag:null,grafik:null}})]});
 state.backgroundError='Der Hintergrund konnte nicht erzeugt werden. Bitte später erneut versuchen.';
 try{
  mountSocial({renderMatchday:stub.renderMatchday});
  await screen.findByText('Der Hintergrund konnte nicht erzeugt werden. Bitte später erneut versuchen.');
  assert.equal(state.backgroundCalls.length,1);
  assert.deepEqual(state.backgroundCalls[0],{teamId:teamA,mood:'flutlicht'});
  assert.equal(stub.calls.length,0);
  const retry=screen.getByRole('button',{name:'Erneut versuchen'});
  assert.match(retry.className,TOUCH);
  state.backgroundError=null;
  fireEvent.click(retry);
  await waitFor(()=>assert.equal(state.backgroundCalls.length,2));
  await waitFor(()=>assert.ok(stub.calls.length>=2));
  await waitFor(()=>assert.equal(screen.queryByRole('button',{name:'Erneut versuchen'}),null));
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('waehrend der Hintergrund erzeugt wird erscheint der Wartehinweis',async()=>{
 const stub=renderStub();
 const state=socialBackend({matches:[makeMatch({backgrounds:{flutlicht:null,spieltag:null,grafik:null}})]});
 state.holdBackground=true;
 try{
  mountSocial({renderMatchday:stub.renderMatchday});
  await screen.findByText('Hintergrund wird erzeugt …');
  assert.equal(state.backgroundCalls.length,1);
  assert.equal(stub.calls.length,0);
  state.holdBackground=false;
  state.releaseBackground?.();
  await waitFor(()=>assert.ok(stub.calls.length>=2));
  await waitFor(()=>assert.equal(screen.queryByText('Hintergrund wird erzeugt …'),null));
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('360 px: Struktur ohne feste Breiten, alle Bedienelemente mit min-h-11',async()=>{
 const stub=renderStub();
 socialBackend({matches:[makeMatch(),match2()]});
 try{
  mountSocial({renderMatchday:stub.renderMatchday});
  await screen.findByLabelText('Gegner');
  await waitFor(()=>assert.equal(screen.getAllByRole('button',{name:'Herunterladen'})[0].disabled,false));
  const root=document.querySelector('section');
  assert.ok(root);
  assert.match(root.className,/\bmin-w-0\b/);
  const layout=root.querySelector('.grid');
  assert.ok(layout);
  assert.match(layout.className,/\bmin-w-0\b/);
  for(const element of root.querySelectorAll('[class]')){
   const tokens=String(element.className).split(/\s+/);
   for(const token of tokens){
    const fixed=/^(?:min-)?w-\[(\d+)px\]$/.exec(token);
    if(fixed)assert.ok(Number(fixed[1])<=320,`feste Breite ${token}`);
    assert.equal(token.includes('w-screen'),false);
   }
  }
  for(const button of screen.getAllByRole('button')){
   assert.match(button.className,TOUCH,`Knopf ${button.textContent}`);
  }
  for(const field of [...root.querySelectorAll('input:not([type=file]),select')]){
   assert.match(field.className,TOUCH,`Feld ${field.getAttribute('id')||field.getAttribute('aria-label')}`);
  }
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

function eventStub(overrides={}){
 return {
  id:'dddddddd-dddd-4ddd-8ddd-dddddddddddd',teamId:teamA,teamName:'U15',kind:'match',title:'Spiel Samstag',
  startsAt:new Date(Date.now()+2*86400000).toISOString(),endsAt:null,meetAt:null,location:'Platz',notes:'',responseDeadline:null,cancelledAt:null,
  canManage:true,canSocial:true,myUserId:'coach-1',myTeamRole:'coach',myResponse:null,
  summary:{accepted:0,declined:0,maybe:0,open:1,total:1},roster:[{userId:'p1',name:'Pia',teamRole:'player'}],responses:[],
  ...overrides,
 };
}

function eventsBackend({events}){
 globalThis.fetch=async(path,options={})=>{
  const method=options.method||'GET';
  if(path.startsWith('/api/teams'))return Response.json({role:'trainer',canManage:true,teams:[{id:teamA,name:'U15',memberCount:1,myRole:'coach'}]});
  if(path.startsWith('/api/storage'))return Response.json({records:[],nextOffset:null});
  if(path.startsWith('/api/tactics/boards'))return Response.json({boards:[]});
  if(path.startsWith('/api/tactics/lineups'))return Response.json({lineups:[]});
  if(path.startsWith('/api/images'))return Response.json({images:{}});
  if(path.startsWith('/api/events/open'))return Response.json({eventId:new URL(path,'https://example.com').searchParams.get('eventId'),openPlayers:[]});
  if(path.startsWith('/api/events')&&method==='GET')return Response.json({role:'trainer',canManage:true,events});
  throw Error('Unexpected request: '+method+' '+path);
 };
}

test('Termin-Detail zeigt Matchday-Bild nur bei canSocial und oeffnet darueber die Social-Seite',async()=>{
 const event=eventStub();
 eventsBackend({events:[event]});
 const opened=[];
 try{
  render(React.createElement(React.Fragment,null,React.createElement(Toaster),React.createElement(Events,{workspaceId,onOpenSocial:id=>opened.push(id)})));
  await screen.findByRole('heading',{name:'Termine und Anwesenheit'});
  await screen.findByText('Spiel Samstag');
  fireEvent.click(screen.getByText('Spiel Samstag'));
  const dialog=await screen.findByRole('dialog');
  const button=await within(dialog).findByRole('button',{name:'Matchday-Bild'});
  assert.match(button.className,TOUCH);
  fireEvent.click(button);
  await waitFor(()=>assert.deepEqual(opened,[event.id]));
  await waitFor(()=>assert.equal(screen.queryByRole('dialog'),null));
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('Termin-Detail ohne canSocial, Training oder abgesagtes Spiel zeigt kein Matchday-Bild',async()=>{
 const events=[
  eventStub({id:'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',title:'Spiel ohne Recht',canSocial:false,startsAt:new Date(Date.now()+3*86400000).toISOString()}),
  eventStub({id:'ffffffff-ffff-4fff-8fff-ffffffffffff',title:'Training mit Recht',kind:'training',startsAt:new Date(Date.now()+4*86400000).toISOString()}),
  eventStub({id:'12121212-1212-4212-8212-121212121212',title:'Abgesagtes Spiel',cancelledAt:new Date().toISOString(),startsAt:new Date(Date.now()+5*86400000).toISOString()}),
 ];
 eventsBackend({events});
 const opened=[];
 try{
  render(React.createElement(React.Fragment,null,React.createElement(Toaster),React.createElement(Events,{workspaceId,onOpenSocial:id=>opened.push(id)})));
  await screen.findByRole('heading',{name:'Termine und Anwesenheit'});
  for(const title of ['Spiel ohne Recht','Training mit Recht','Abgesagtes Spiel']){
   const card=await screen.findByText(title);
   fireEvent.click(card);
   const dialog=await screen.findByRole('dialog');
   assert.equal(within(dialog).queryByRole('button',{name:'Matchday-Bild'}),null,title);
   fireEvent.keyDown(dialog,{key:'Escape'});
   await waitFor(()=>assert.equal(screen.queryByRole('dialog'),null));
  }
  assert.deepEqual(opened,[]);
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});
