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
const {default:Cash}=await import('../src/components/Cash.jsx');
const {default:Toaster}=await import('../src/components/Toaster.jsx');
const {clearToasts}=await import('../src/lib/toast.js');
const {CASH_STATUS_LABELS,formatEuro,todayBerlinDate}=await import('../shared/cash.mjs');
const {formatDateGerman}=await import('../shared/format-date.mjs');
const originalFetch=globalThis.fetch;
const workspaceId='11111111-1111-4111-8111-111111111111';
const teamA='22222222-2222-4222-8222-222222222222';
const teamB='33333333-3333-4333-8333-333333333333';
const feeId='44444444-4444-4444-8444-444444444444';
const feeEditId='44444444-4444-4444-8444-444444444445';
const entryIncomeId='55555555-5555-4555-8555-555555555551';
const entryExpenseId='55555555-5555-4555-8555-555555555552';
const userMax='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const userLena='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const userTom='dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const penaltyId1='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1';
const penaltyId2='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee2';
const penaltyId3='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee3';
const catalogId1='ffffffff-ffff-4fff-8fff-fffffffffff1';
const catalogId2='ffffffff-ffff-4fff-8fff-fffffffffff2';
const today=todayBerlinDate();
const TOUCH=/\b(min-h-11|h-12)\b/;
// Intl setzt vor das Eurozeichen ein geschuetztes Leerzeichen; die Testbibliothek
// normalisiert es zu einem normalen Leerzeichen.
const euro=cents=>new RegExp(formatEuro(cents).replace(/\u00a0/g,' ').replace(/[.*+?^${}()|[\]\\]/g,'\\$&'));
const signed=(kind,cents)=>(kind==='income'?'+':'−')+formatEuro(cents).replace(/\u00a0/g,' ');
const signedRaw=(kind,cents)=>(kind==='income'?'+':'−')+formatEuro(cents);
const AMOUNT_MESSAGE='Betrag in Euro angeben, z. B. 12,50.';
const TITLE_MESSAGE='Titel: 1 bis 120 Zeichen.';
const FEE_PAID_EDIT='Der Beitrag hat schon bezahlte Zahlungen und lässt sich nicht mehr ändern.';

function seedOverview(){
 return {
  teamId:teamA,teamName:'C-Jugend',
  stand:{paidCents:2500,incomeCents:1000,expenseCents:400,balanceCents:3100},
  fees:[{
   id:feeId,title:'Jahresbeitrag',season:'2026/27',amountCents:2500,dueOn:'2027-03-01',createdAt:'2027-01-01T10:00:00.000Z',
   counts:{open:1,paid:1,waived:0},paidCents:2500,openCents:2500,
   charges:[
    {userId:userMax,name:'Max Muster',status:'paid',paidOn:'2026-12-20',note:''},
    {userId:userLena,name:'Lena Beispiel',status:'open',paidOn:null,note:''},
   ],
  }],
  players:[
   {userId:userMax,name:'Max Muster'},
   {userId:userLena,name:'Lena Beispiel'},
  ],
  entries:[
   {id:entryIncomeId,kind:'income',amountCents:1000,entryDate:'2026-12-15',description:'Spendenlauf',createdAt:'2026-12-15T10:00:00.000Z'},
   {id:entryExpenseId,kind:'expense',amountCents:400,entryDate:'2026-12-18',description:'Neue Bälle',createdAt:'2026-12-18T10:00:00.000Z'},
  ],
  penalties:[],
  penaltyCatalog:[],
 };
}

// Strafen-Uebersicht: eine offene, eine bezahlte, eine befreite Strafe und
// zwei Katalogeintraege (alphabetisch).
function seedPenaltyOverview(){
 const overview=seedOverview();
 overview.penalties=[
  {id:penaltyId1,title:'Falscher Ball',amountCents:300,status:'open',paidOn:null,note:'',userId:userMax,name:'Max Muster',catalogId:catalogId1,createdAt:'2027-01-02T10:00:00.000Z'},
  {id:penaltyId2,title:'Zu spät',amountCents:500,status:'paid',paidOn:'2026-12-30',note:'Bar',userId:userLena,name:'Lena Beispiel',catalogId:null,createdAt:'2027-01-01T10:00:00.000Z'},
  {id:penaltyId3,title:'Handy',amountCents:1000,status:'waived',paidOn:null,note:'',userId:userTom,name:'Tom Frei',catalogId:null,createdAt:'2026-12-31T10:00:00.000Z'},
 ];
 overview.penaltyCatalog=[
  {id:catalogId1,title:'Falscher Ball',amountCents:300},
  {id:catalogId2,title:'Zu spät',amountCents:500},
 ];
 return overview;
}

// Eigene Beitraege fuer GET /api/cash/mine: zwei offen, einer bezahlt, einer befreit.
function seedMine(){
 return [
  {feeId:'44444444-4444-4444-8444-444444444451',title:'Saisonbeitrag',teamName:'C-Jugend',season:'2026/27',amountCents:2500,dueOn:'2027-03-01',status:'open',paidOn:null,updatedAt:'2027-01-01T10:00:00.000Z'},
  {feeId:'44444444-4444-4444-8444-444444444452',title:'Turnierkasse',teamName:'C-Jugend',season:'2026/27',amountCents:1500,dueOn:null,status:'open',paidOn:null,updatedAt:'2027-01-01T10:00:00.000Z'},
  {feeId:'44444444-4444-4444-8444-444444444453',title:'Trainingslager',teamName:'C-Jugend',season:'2026/27',amountCents:1000,dueOn:'2026-11-01',status:'paid',paidOn:'2026-12-20',updatedAt:'2026-12-20T10:00:00.000Z'},
  {feeId:'44444444-4444-4444-8444-444444444454',title:'Hallenturnier',teamName:'C-Jugend',season:'2026/27',amountCents:500,dueOn:null,status:'waived',paidOn:null,updatedAt:'2027-01-01T10:00:00.000Z'},
 ];
}

// Intl setzt vor das Eurozeichen ein geschuetztes Leerzeichen; die Testbibliothek
// normalisiert es zu einem normalen Leerzeichen.
const euroOpen=cents=>new RegExp(formatEuro(cents).replace(/\u00a0/g,' ').replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+' offen');

// Simuliert die Kassen-API mit echtem Zustand: Anlegen, Statuswechsel,
// Loeschen und Erinnerung wirken auf denselben Bestand, den ein erneutes Laden sieht.
function backend({teams=[{id:teamA,name:'C-Jugend'},{id:teamB,name:'D-Jugend'}],overview=seedOverview(),overviewB=null,mine=null,remind=null,fail=null,deferPatch=false}={}) {
 const mineData=mine===null||mine===undefined
  ?{charges:seedMine(),penalties:[]}
  :Array.isArray(mine)
   ?{charges:mine,penalties:[]}
   :{charges:Array.isArray(mine.charges)?mine.charges:[],penalties:Array.isArray(mine.penalties)?mine.penalties:[]};
 const state={teams,overview:JSON.parse(JSON.stringify(overview)),overviewB:overviewB?JSON.parse(JSON.stringify(overviewB)):null,mine:JSON.parse(JSON.stringify(mineData.charges)),minePenalties:JSON.parse(JSON.stringify(mineData.penalties)),remind:remind||{teamId:teamA,day:today,sent:2,skipped:[],failed:[],unreachable:[]},fail,deferPatch,releasePatch:null,requests:[],writes:[],feeSeq:1,entrySeq:1,penaltySeq:1,catalogSeq:1};
 const recompute=()=>{
  const fees=state.overview.fees;
  for(const fee of fees){
   const counts={open:0,paid:0,waived:0};
   for(const charge of fee.charges||[])if(charge.status in counts)counts[charge.status]++;
   fee.counts=counts;
   fee.paidCents=counts.paid*fee.amountCents;
   fee.openCents=counts.open*fee.amountCents;
  }
  const paidCents=fees.reduce((sum,fee)=>sum+fee.paidCents,0);
  const penalties=Array.isArray(state.overview.penalties)?state.overview.penalties:[];
  const penaltyPaidCents=penalties.filter(penalty=>penalty.status==='paid').reduce((sum,penalty)=>sum+(penalty.amountCents||0),0);
  const incomeCents=state.overview.entries.filter(entry=>entry.kind==='income').reduce((sum,entry)=>sum+entry.amountCents,0);
  const expenseCents=state.overview.entries.filter(entry=>entry.kind==='expense').reduce((sum,entry)=>sum+entry.amountCents,0);
  state.overview.stand={paidCents,penaltyPaidCents,incomeCents,expenseCents,balanceCents:paidCents+penaltyPaidCents+incomeCents-expenseCents};
 };
 recompute();
 const write=({method,path,id=null,body=null})=>{const entry={method,path,id,body};state.writes.push(entry);return entry};
 globalThis.fetch=async(path,options={})=>{
  const method=options.method||'GET';
  const url=new URL(String(path),'https://example.com');
  const body=options.body?JSON.parse(options.body):null;
  state.requests.push({method,path:url.pathname,params:Object.fromEntries(url.searchParams),body,headers:options.headers||{}});
  if(state.fail&&state.fail.match(method,url.pathname))return Response.json({error:state.fail.error},{status:state.fail.status});
  if(url.pathname==='/api/cash'&&method==='GET'){
   const teamId=url.searchParams.get('teamId');
   if(!teamId)return Response.json({teams:state.teams});
   if(state.overviewB&&teamId===teamB)return Response.json(state.overviewB);
   const team=state.teams.find(entry=>entry.id===teamId);
   state.overview.teamId=teamId;
   state.overview.teamName=team?.name||state.overview.teamName;
   return Response.json(state.overview);
  }
  if(url.pathname==='/api/cash/fees'&&method==='POST'){
   write({method,path:url.pathname,body});
   const id='66666666-6666-4666-8666-'+String(state.feeSeq++).padStart(12,'0');
   state.overview.fees.unshift({id,title:body.title,season:body.season??'',amountCents:body.amountCents,dueOn:body.dueOn??null,createdAt:'2027-01-01T12:00:00.000Z',counts:{open:0,paid:0,waived:0},paidCents:0,openCents:0,charges:[]});
   recompute();
   return Response.json({fee:{id}});
  }
  if(url.pathname==='/api/cash/fees'&&method==='PATCH'){
   if(!body||!body.id||!body.title||!body.amountCents)return Response.json({error:'Ungültige Anfrage.'},{status:400});
   const fee=state.overview.fees.find(item=>item.id===body.id);
   if(!fee)return Response.json({error:'Beitrag nicht gefunden.'},{status:404});
   if((fee.charges||[]).some(charge=>charge.status==='paid'))return Response.json({error:FEE_PAID_EDIT},{status:409});
   write({method,path:url.pathname,id:body.id,body});
   fee.title=body.title;
   fee.amountCents=body.amountCents;
   fee.season=body.season??'';
   fee.dueOn=body.dueOn??null;
   recompute();
   return Response.json({fee});
  }
  if(url.pathname==='/api/cash/charges'&&method==='PATCH'){
   const apply=()=>{
    write({method,path:url.pathname,id:body?.feeId??null,body});
    for(const fee of state.overview.fees){
     if(fee.id!==body.feeId)continue;
     const charge=(fee.charges||[]).find(entry=>entry.userId===body.userId);
     if(charge){
      charge.status=body.status;
      charge.paidOn=body.status==='paid'?body.paidOn:null;
      if(body.note!==undefined)charge.note=body.note;
     }
    }
    recompute();
    return Response.json({charge:{feeId:body.feeId,userId:body.userId,status:body.status,paidOn:body.status==='paid'?body.paidOn:null,note:body.note??''}});
   };
   if(state.deferPatch)return new Promise(resolve=>{state.releasePatch=()=>{state.releasePatch=null;resolve(apply())}});
   return apply();
  }
  if(url.pathname==='/api/cash/entries'&&method==='POST'){
   write({method,path:url.pathname,body});
   const entry={id:'77777777-7777-4777-8777-'+String(state.entrySeq++).padStart(12,'0'),kind:body.kind,amountCents:body.amountCents,entryDate:body.entryDate,description:body.description,createdAt:'2027-01-01T12:00:00.000Z'};
   state.overview.entries.unshift(entry);
   recompute();
   return Response.json({entry});
  }
  if(url.pathname==='/api/cash/entries'&&method==='DELETE'){
   const id=url.searchParams.get('id');
   write({method,path:url.pathname,id});
   state.overview.entries=state.overview.entries.filter(entry=>entry.id!==id);
   recompute();
   return Response.json({ok:true});
  }
  if(url.pathname==='/api/cash/remind'&&method==='POST'){
   write({method,path:url.pathname,body});
   return Response.json(state.remind);
  }
  if(url.pathname==='/api/cash/penalties'&&method==='POST'){
   if(!body||!body.title||!body.userId||!body.amountCents)return Response.json({error:'Ungültige Anfrage.'},{status:400});
   write({method,path:url.pathname,body});
   const id='eeeeeeee-eeee-4eee-8eee-'+String(state.penaltySeq++).padStart(12,'0');
   const roster=new Map();
   for(const player of state.overview.players||[])if(player?.userId&&!roster.has(player.userId))roster.set(player.userId,player.name||'Unbekannt');
   for(const fee of state.overview.fees||[])for(const charge of fee.charges||[])if(charge?.userId&&!roster.has(charge.userId))roster.set(charge.userId,charge.name||'Unbekannt');
   const penalty={id,title:body.title,amountCents:body.amountCents,status:'open',paidOn:null,note:body.note??'',userId:body.userId,name:roster.get(body.userId)||'Unbekannt',catalogId:body.catalogId??null,createdAt:'2027-01-02T12:00:00.000Z'};
   state.overview.penalties=state.overview.penalties||[];
   state.overview.penalties.unshift(penalty);
   recompute();
   return Response.json({penalty});
  }
  if(url.pathname==='/api/cash/penalties'&&method==='PATCH'){
   if(!body||!body.id||!body.status||!('paidOn' in body)||!('note' in body))return Response.json({error:'Ungültige Anfrage.'},{status:400});
   write({method,path:url.pathname,id:body.id,body});
   const penalty=(state.overview.penalties||[]).find(entry=>entry.id===body.id);
   if(!penalty)return Response.json({error:'Strafe nicht gefunden.'},{status:404});
   if('title' in body)penalty.title=body.title;
   if('amountCents' in body)penalty.amountCents=body.amountCents;
   if('userId' in body){
    penalty.userId=body.userId;
    const known=id=>{
     for(const player of state.overview.players||[])if(player?.userId===id)return player.name||'Unbekannt';
     for(const fee of state.overview.fees||[])for(const charge of fee.charges||[])if(charge?.userId===id)return charge.name||'Unbekannt';
     return 'Unbekannt';
    };
    penalty.name=known(body.userId);
   }
   if('catalogId' in body)penalty.catalogId=body.catalogId;
   penalty.status=body.status;
   penalty.paidOn=body.status==='paid'?(body.paidOn||today):null;
   penalty.note=body.note;
   recompute();
   return Response.json({penalty});
  }
  if(url.pathname==='/api/cash/penalties'&&method==='DELETE'){
   const id=url.searchParams.get('id');
   write({method,path:url.pathname,id});
   state.overview.penalties=(state.overview.penalties||[]).filter(entry=>entry.id!==id);
   recompute();
   return Response.json({ok:true});
  }
  if(url.pathname==='/api/cash/penalty-catalog'&&(method==='POST'||method==='PATCH')){
   if(!body||!body.title||!body.amountCents)return Response.json({error:'Ungültige Anfrage.'},{status:400});
   write({method,path:url.pathname,id:method==='PATCH'?body.id:null,body});
   state.overview.penaltyCatalog=state.overview.penaltyCatalog||[];
   if(method==='POST'){
    const entry={id:'ffffffff-ffff-4fff-8fff-'+String(state.catalogSeq++).padStart(12,'0'),title:body.title,amountCents:body.amountCents};
    state.overview.penaltyCatalog.push(entry);
    state.overview.penaltyCatalog.sort((a,b)=>a.title.localeCompare(b.title,'de'));
    return Response.json({catalogEntry:entry});
   }
   const entry=state.overview.penaltyCatalog.find(item=>item.id===body.id);
   if(!entry)return Response.json({error:'Eintrag nicht gefunden.'},{status:404});
   entry.title=body.title;
   entry.amountCents=body.amountCents;
   state.overview.penaltyCatalog.sort((a,b)=>a.title.localeCompare(b.title,'de'));
   return Response.json({catalogEntry:entry});
  }
  if(url.pathname==='/api/cash/penalty-catalog'&&method==='DELETE'){
   const id=url.searchParams.get('id');
   write({method,path:url.pathname,id});
   state.overview.penaltyCatalog=(state.overview.penaltyCatalog||[]).filter(entry=>entry.id!==id);
   return Response.json({ok:true});
  }
  if(url.pathname==='/api/cash/mine'&&method==='GET'){
   return Response.json({charges:state.mine,penalties:state.minePenalties});
  }
  throw Error('Unexpected request: '+method+' '+path);
 };
 return state;
}

function mount(props={}){
 return render(React.createElement(React.Fragment,null,
  React.createElement(Cash,{workspaceId,...props}),
  React.createElement(Toaster)));
}

const chargeRow=name=>screen.getAllByRole('listitem').find(node=>node.textContent.includes(name));

async function openOverview(){
 const select=await screen.findByLabelText('Mannschaft');
 await screen.findByText('Kassenstand');
 await screen.findByText(euro(3100));
 return select;
}

// Uebersicht mit Strafen: Stand 36,00 (25,00 Beitraege + 5,00 Strafen + 10,00 - 4,00).
async function openPenaltyOverview(){
 await screen.findByLabelText('Mannschaft');
 await screen.findByText('Kassenstand');
 await screen.findByText(euro(3600));
}

test('eine leere Mannschaftsliste rendert nichts und fragt keine Mannschaft ab',async()=>{
 const state=backend({teams:[]});
 const view=mount();
 try{
  await waitFor(()=>assert.equal(state.requests.length,1));
  await new Promise(resolve=>setTimeout(resolve,30));
  assert.equal(state.requests.length,1);
  assert.equal(state.requests[0].path,'/api/cash');
  assert.equal(state.requests[0].params.teamId,undefined);
  assert.equal(view.container.textContent,'');
  assert.equal(screen.queryByRole('combobox'),null);
  assert.equal(screen.queryByText('Kassenstand'),null);
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('die Uebersicht zeigt Kassenstand, Beitraege und Ein-/Ausgaben und laedt die gewaehlte Mannschaft',async()=>{
 const state=backend();
 try{
  mount();
  const select=await openOverview();
  await waitFor(()=>assert.equal(select.value,teamA));
  assert.deepEqual([...select.options].map(option=>option.textContent),['C-Jugend','D-Jugend']);
  assert.equal(screen.getByText(euro(3100)).textContent,formatEuro(3100));
  const standLine=screen.getByText(/Beiträge bezahlt/).textContent;
  assert.ok(standLine.includes(formatEuro(2500)),standLine);
  assert.ok(standLine.includes(formatEuro(1000)),standLine);
  assert.ok(standLine.includes(formatEuro(400)),standLine);
  assert.ok(screen.getByText('Jahresbeitrag'));
  assert.ok(screen.getAllByText(euro(2500)).length>=1);
  assert.ok(screen.getByText('2026/27'));
  assert.ok(screen.getByText('1 von 2 bezahlt'));
  // Ein-/Ausgaben stehen im eigenen Reiter und sind erst nach dem Wechsel sichtbar.
  assert.equal(screen.queryByText('Spendenlauf'),null);
  assert.equal(screen.queryByText('Neue Bälle'),null);
  fireEvent.click(screen.getByRole('tab',{name:'Ein-/Ausgaben'}));
  await screen.findByText('Spendenlauf');
  assert.ok(screen.getByText('Neue Bälle'));
  assert.equal(screen.getByText(signed('income',1000)).textContent,signedRaw('income',1000));
  assert.equal(screen.getByText(signed('expense',400)).textContent,signedRaw('expense',400));
  const load=state.requests.find(request=>request.path==='/api/cash'&&request.params.teamId===teamA);
  assert.ok(load);
  assert.equal(load.headers['x-workspace-id'],workspaceId);
  fireEvent.change(select,{target:{value:teamB}});
  await waitFor(()=>assert.ok(state.requests.some(request=>request.path==='/api/cash'&&request.params.teamId===teamB)));
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('der Kopf zeigt den Kassenstand gross zentriert mit Stand-Datum aus den Daten',async()=>{
 backend();
 try{
  mount();
  await openOverview();
  const block=screen.getByText('Kassenstand').closest('div');
  assert.match(block.className,/\btext-center\b/);
  const amount=screen.getByText(euro(3100));
  assert.equal(amount.textContent,formatEuro(3100));
  assert.match(amount.className,/\bfont-display\b/);
  assert.match(amount.className,/\btabular-nums\b/);
  // Juengstes Datum der Testdaten: paidOn 2026-12-20 vor entryDate 2026-12-18 und 2026-12-15.
  assert.ok(screen.getByText('Stand: 20.12.2026'));
  assert.notEqual(today,'2026-12-20');
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('der Kassenstand zeigt ohne Daten das heutige Datum',async()=>{
 backend({overview:{...seedOverview(),fees:[],entries:[]}});
 try{
  mount();
  await screen.findByText('Noch keine Beiträge.');
  assert.ok(screen.getByText(`Stand: ${formatDateGerman(today)}`));
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('die Reiterleiste zeigt Beitraege, Strafen, Ein-/Ausgaben und Meine Kasse und wechselt die Panels',async()=>{
 backend();
 try{
  mount();
  await openOverview();
  const tablist=screen.getByRole('tablist',{name:'Kassenbereiche'});
  const tabs=within(tablist).getAllByRole('tab');
  assert.deepEqual(tabs.map(tab=>tab.textContent),['Beiträge','Strafen','Ein-/Ausgaben','Meine Kasse']);
  const [feesTab,penaltiesTab,entriesTab,mineTab]=tabs;
  assert.equal(feesTab.getAttribute('aria-selected'),'true');
  assert.equal(penaltiesTab.getAttribute('aria-selected'),'false');
  assert.equal(entriesTab.getAttribute('aria-selected'),'false');
  assert.equal(mineTab.getAttribute('aria-selected'),'false');
  for(const tab of tabs)assert.match(tab.className,TOUCH,tab.textContent);
  assert.ok(screen.getByText('Jahresbeitrag'));
  assert.equal(screen.queryByText('Spendenlauf'),null);
  assert.equal(screen.queryByText('Nur offene anzeigen'),null);

  fireEvent.click(penaltiesTab);
  await screen.findByText('Noch keine Strafen.');
  assert.equal(penaltiesTab.getAttribute('aria-selected'),'true');
  assert.equal(feesTab.getAttribute('aria-selected'),'false');
  assert.equal(screen.queryByText('Jahresbeitrag'),null);
  assert.equal(screen.queryByText('Max Muster'),null);

  fireEvent.click(entriesTab);
  await screen.findByText('Spendenlauf');
  assert.equal(entriesTab.getAttribute('aria-selected'),'true');
  assert.equal(feesTab.getAttribute('aria-selected'),'false');
  assert.equal(screen.queryByText('Jahresbeitrag'),null);
  assert.equal(screen.queryByText('Max Muster'),null);
  assert.equal(screen.queryByText('Noch keine Strafen.'),null);

  fireEvent.click(mineTab);
  await waitFor(()=>assert.equal(mineTab.getAttribute('aria-selected'),'true'));
  await screen.findByText('Nur offene anzeigen');
  assert.ok(screen.getByText('Saisonbeitrag'));
  assert.equal(screen.queryByText('Spendenlauf'),null);
  assert.equal(screen.queryByText('Jahresbeitrag'),null);

  fireEvent.keyDown(mineTab,{key:'ArrowRight'});
  await screen.findByText('Jahresbeitrag');
  assert.equal(feesTab.getAttribute('aria-selected'),'true');
  assert.equal(screen.queryByText('Spendenlauf'),null);

  fireEvent.keyDown(feesTab,{key:'ArrowRight'});
  await screen.findByText('Noch keine Strafen.');
  assert.equal(penaltiesTab.getAttribute('aria-selected'),'true');

  fireEvent.keyDown(penaltiesTab,{key:'ArrowRight'});
  await screen.findByText('Spendenlauf');
  assert.equal(entriesTab.getAttribute('aria-selected'),'true');

  fireEvent.keyDown(entriesTab,{key:'ArrowLeft'});
  await waitFor(()=>assert.equal(penaltiesTab.getAttribute('aria-selected'),'true'));
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('der Umschalter Nach Beitrag/Nach Spieler gruppiert Zahlungen nach Spieler und sendet PATCH aus der Spieleransicht',async()=>{
 const state=backend();
 try{
  mount();
  await openOverview();
  const tablist=screen.getByRole('tablist',{name:'Beiträge anzeigen'});
  const byFee=within(tablist).getByRole('tab',{name:'Nach Beitrag'});
  const byPlayer=within(tablist).getByRole('tab',{name:'Nach Spieler'});
  assert.equal(byFee.getAttribute('aria-selected'),'true');
  assert.equal(byPlayer.getAttribute('aria-selected'),'false');
  assert.match(byFee.className,TOUCH);
  assert.match(byPlayer.className,TOUCH);
  assert.ok(screen.getByText('Max Muster'));

  fireEvent.click(byPlayer);
  await waitFor(()=>assert.equal(byPlayer.getAttribute('aria-selected'),'true'));
  assert.equal(byFee.getAttribute('aria-selected'),'false');
  assert.deepEqual(screen.getAllByRole('heading',{level:4}).map(node=>node.textContent),['Lena Beispiel','Max Muster']);
  const lenaCard=screen.getAllByRole('listitem').find(node=>node.querySelector('h4')?.textContent==='Lena Beispiel');
  const maxCard=screen.getAllByRole('listitem').find(node=>node.querySelector('h4')?.textContent==='Max Muster');
  assert.ok(lenaCard&&maxCard);
  assert.ok(within(lenaCard).getByText(euro(2500)),'Lena offen');
  assert.ok(within(lenaCard).getByText(euro(0)),'Lena bezahlt');
  assert.ok(within(maxCard).getByText(euro(0)),'Max offen');
  assert.ok(within(maxCard).getByText(euro(2500)),'Max bezahlt');
  assert.ok(within(lenaCard).getAllByText('Offen').length>=1,'Status-Label Lena');
  assert.ok(within(maxCard).getAllByText('Bezahlt').length>=1,'Status-Label Max');

  const lenaGroup=within(lenaCard).getByRole('group',{name:'Status für Lena Beispiel bei Jahresbeitrag'});
  assert.deepEqual(within(lenaGroup).getAllByRole('button').map(button=>button.textContent),['Offen','Bezahlt','Befreit']);
  assert.equal(within(lenaGroup).getByRole('button',{name:'Offen'}).getAttribute('aria-pressed'),'true');
  assert.equal(within(lenaGroup).getByRole('button',{name:'Bezahlt'}).getAttribute('aria-pressed'),'false');
  fireEvent.click(within(lenaGroup).getByRole('button',{name:'Bezahlt'}));
  await waitFor(()=>assert.equal(state.writes.length,1));
  assert.equal(state.writes[0].method,'PATCH');
  assert.equal(state.writes[0].path,'/api/cash/charges');
  assert.deepEqual(state.writes[0].body,{feeId,userId:userLena,status:'paid',paidOn:today,note:''});
  await waitFor(()=>assert.equal(state.requests.filter(request=>request.path==='/api/cash'&&request.params.teamId===teamA).length>=2,true));
  await waitFor(()=>{
   const group=within(screen.getAllByRole('listitem').find(node=>node.querySelector('h4')?.textContent==='Lena Beispiel')).getByRole('group',{name:'Status für Lena Beispiel bei Jahresbeitrag'});
   assert.equal(within(group).getByRole('button',{name:'Bezahlt'}).getAttribute('aria-pressed'),'true');
  });
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('ein Statuswechsel sendet PATCH mit Offen, Bezahlt am heutigen Tag und Befreit und blendet das Zahldatum ein',async()=>{
 const state=backend();
 try{
  mount();
  await openOverview();
  assert.equal(chargeRow('Lena Beispiel').querySelector('input[aria-label="Bezahlt am"]'),null);
  const maxDate=within(chargeRow('Max Muster')).getByLabelText('Bezahlt am');
  assert.equal(maxDate.value,'2026-12-20');
  const lenaStatus=()=>within(chargeRow('Lena Beispiel')).getByRole('group',{name:'Status für Lena Beispiel'});
  assert.deepEqual(within(lenaStatus()).getAllByRole('button').map(button=>button.textContent),['Offen','Bezahlt','Befreit']);
  assert.equal(within(lenaStatus()).getByRole('button',{name:'Offen'}).getAttribute('aria-pressed'),'true');
  assert.equal(within(lenaStatus()).getByRole('button',{name:'Bezahlt'}).getAttribute('aria-pressed'),'false');
  assert.equal(within(lenaStatus()).getByRole('button',{name:'Befreit'}).getAttribute('aria-pressed'),'false');

  fireEvent.click(within(lenaStatus()).getByRole('button',{name:'Bezahlt'}));
  await waitFor(()=>assert.equal(state.writes.length,1));
  assert.equal(state.writes[0].method,'PATCH');
  assert.equal(state.writes[0].path,'/api/cash/charges');
  assert.deepEqual(state.writes[0].body,{feeId,userId:userLena,status:'paid',paidOn:today,note:''});
  await waitFor(()=>assert.equal(within(chargeRow('Lena Beispiel')).getByLabelText('Bezahlt am').value,today));

  fireEvent.change(within(chargeRow('Lena Beispiel')).getByLabelText('Bezahlt am'),{target:{value:'2026-12-30'}});
  await waitFor(()=>assert.equal(state.writes.length,2));
  assert.deepEqual(state.writes[1].body,{feeId,userId:userLena,status:'paid',paidOn:'2026-12-30',note:''});
  await waitFor(()=>assert.equal(within(chargeRow('Lena Beispiel')).getByLabelText('Bezahlt am').value,'2026-12-30'));

  fireEvent.click(within(lenaStatus()).getByRole('button',{name:'Befreit'}));
  await waitFor(()=>assert.equal(state.writes.length,3));
  assert.deepEqual(state.writes[2].body,{feeId,userId:userLena,status:'waived',paidOn:null,note:''});
  await waitFor(()=>assert.equal(within(chargeRow('Lena Beispiel')).queryByLabelText('Bezahlt am'),null));
  assert.equal(within(lenaStatus()).getByRole('button',{name:'Befreit'}).getAttribute('aria-pressed'),'true');
  assert.equal(within(lenaStatus()).getByRole('button',{name:'Bezahlt'}).getAttribute('aria-pressed'),'false');

  // Zurueck auf offen.
  fireEvent.click(within(lenaStatus()).getByRole('button',{name:'Offen'}));
  await waitFor(()=>assert.equal(state.writes.length,4));
  assert.deepEqual(state.writes[3].body,{feeId,userId:userLena,status:'open',paidOn:null,note:''});
  await waitFor(()=>assert.equal(within(lenaStatus()).getByRole('button',{name:'Offen'}).getAttribute('aria-pressed'),'true'));
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('ein Klick auf den aktiven Status sendet keinen PATCH',async()=>{
 const state=backend();
 try{
  mount();
  await openOverview();
  const lenaGroup=within(chargeRow('Lena Beispiel')).getByRole('group',{name:'Status für Lena Beispiel'});
  const active=within(lenaGroup).getByRole('button',{name:'Offen'});
  assert.equal(active.getAttribute('aria-pressed'),'true');
  fireEvent.click(active);
  await new Promise(resolve=>setTimeout(resolve,40));
  assert.equal(state.requests.filter(request=>request.method==='PATCH').length,0);
  assert.equal(state.writes.length,0);
  assert.equal(within(lenaGroup).getByRole('button',{name:'Offen'}).getAttribute('aria-pressed'),'true');
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('Notiz oeffnet einen Dialog, zeigt die vorhandene Notiz und speichert getrimmt per PATCH',async()=>{
 const overview=seedOverview();
 overview.fees[0].charges[0].note='Barzahlung';
 const state=backend({overview});
 try{
  mount();
  await openOverview();
  const noteButton=()=>within(chargeRow('Max Muster')).getByRole('button',{name:'Notiz für Max Muster bei Jahresbeitrag bearbeiten'});
  assert.match(noteButton().className,TOUCH);
  assert.ok(noteButton().querySelector('span[aria-hidden="true"]'),'vorhandene Notiz ist markiert');
  fireEvent.click(noteButton());
  const dialog=await screen.findByRole('dialog',{name:'Notiz'});
  const field=within(dialog).getByLabelText('Notiz');
  assert.equal(field.tagName,'TEXTAREA');
  assert.equal(field.value,'Barzahlung');
  assert.equal(field.getAttribute('maxlength'),'200');
  assert.match(field.className,TOUCH);

  // Abbrechen verwirft die Eingabe und sendet nichts.
  fireEvent.change(field,{target:{value:'Zwischenstand'}});
  fireEvent.click(within(dialog).getByRole('button',{name:'Abbrechen'}));
  await waitFor(()=>assert.equal(screen.queryByRole('dialog',{name:'Notiz'}),null));
  await new Promise(resolve=>setTimeout(resolve,30));
  assert.equal(state.writes.length,0);

  fireEvent.click(noteButton());
  const editDialog=await screen.findByRole('dialog',{name:'Notiz'});
  assert.equal(within(editDialog).getByLabelText('Notiz').value,'Barzahlung');
  fireEvent.change(within(editDialog).getByLabelText('Notiz'),{target:{value:'  Kasse offen  '}});
  fireEvent.click(within(editDialog).getByRole('button',{name:'Speichern'}));
  await waitFor(()=>assert.equal(state.writes.length,1));
  assert.equal(state.writes[0].method,'PATCH');
  assert.equal(state.writes[0].path,'/api/cash/charges');
  assert.deepEqual(state.writes[0].body,{feeId,userId:userMax,status:'paid',paidOn:'2026-12-20',note:'Kasse offen'});
  await waitFor(()=>assert.equal(screen.queryByRole('dialog',{name:'Notiz'}),null));
  await waitFor(()=>assert.equal(state.overview.fees[0].charges[0].note,'Kasse offen'));

  // Erneut geoeffnet steht die gespeicherte Notiz im Feld, ohne weiteren PATCH.
  fireEvent.click(noteButton());
  const reopened=await screen.findByRole('dialog',{name:'Notiz'});
  assert.equal(within(reopened).getByLabelText('Notiz').value,'Kasse offen');
  fireEvent.click(within(reopened).getByRole('button',{name:'Abbrechen'}));
  await waitFor(()=>assert.equal(screen.queryByRole('dialog',{name:'Notiz'}),null));
  assert.equal(state.writes.length,1);
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('Beitrag anlegen oeffnet den Dialog, prueft Betrag und Titel und sendet den Cent-Betrag',async()=>{
 const state=backend();
 try{
  mount();
  await openOverview();
  fireEvent.click(screen.getByRole('button',{name:'Beitrag anlegen'}));
  const dialog=await screen.findByRole('dialog',{name:'Beitrag anlegen'});
  for(const label of ['Titel','Betrag in Euro','Saison','Fällig am'])assert.ok(within(dialog).getByLabelText(label),label);
  assert.equal(within(dialog).getByLabelText('Betrag in Euro').getAttribute('inputmode'),'decimal');

  // Ungueltiger Betrag: Meldung unter dem Feld, kein Aufruf.
  fireEvent.change(within(dialog).getByLabelText('Titel'),{target:{value:'Turnierkasse'}});
  fireEvent.change(within(dialog).getByLabelText('Betrag in Euro'),{target:{value:'zwölf'}});
  fireEvent.click(within(dialog).getByRole('button',{name:'Speichern'}));
  await within(dialog).findByText(AMOUNT_MESSAGE);
  assert.equal(state.writes.length,0);

  // Leerer Titel: Meldung vom gemeinsamen Normalisierer.
  fireEvent.change(within(dialog).getByLabelText('Titel'),{target:{value:'   '}});
  fireEvent.change(within(dialog).getByLabelText('Betrag in Euro'),{target:{value:'12,50'}});
  fireEvent.click(within(dialog).getByRole('button',{name:'Speichern'}));
  await within(dialog).findByText(TITLE_MESSAGE);
  assert.equal(state.writes.length,0);
  assert.equal(within(dialog).queryByText(AMOUNT_MESSAGE),null);

  fireEvent.change(within(dialog).getByLabelText('Titel'),{target:{value:'Turnierkasse'}});
  fireEvent.change(within(dialog).getByLabelText('Saison'),{target:{value:'2027'}});
  fireEvent.change(within(dialog).getByLabelText('Fällig am'),{target:{value:'2027-05-01'}});
  fireEvent.click(within(dialog).getByRole('button',{name:'Speichern'}));
  await waitFor(()=>assert.equal(state.writes.length,1));
  assert.equal(state.writes[0].method,'POST');
  assert.equal(state.writes[0].path,'/api/cash/fees');
  assert.deepEqual(state.writes[0].body,{teamId:teamA,title:'Turnierkasse',amountCents:1250,season:'2027',dueOn:'2027-05-01'});
  await screen.findByText('Beitrag angelegt.');
  await waitFor(()=>assert.equal(screen.queryByRole('dialog',{name:'Beitrag anlegen'}),null));
  await screen.findByText('Turnierkasse');
  await waitFor(()=>assert.ok(state.requests.filter(request=>request.path==='/api/cash'&&request.params.teamId===teamA).length>=2));
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('Beitrag bearbeiten oeffnet den vorbelegten Dialog, prueft die Eingaben und sendet PATCH',async()=>{
 const overview=seedOverview();
 overview.fees.push({
  id:feeEditId,title:'Turnierkasse',season:'2026/27',amountCents:1500,dueOn:null,createdAt:'2027-01-02T10:00:00.000Z',
  counts:{open:1,paid:0,waived:0},paidCents:0,openCents:1500,
  charges:[{userId:userLena,name:'Lena Beispiel',status:'open',paidOn:null,note:''}],
 });
 const state=backend({overview});
 try{
  mount();
  await openOverview();
  const editButton=screen.getByRole('button',{name:'Beitrag Turnierkasse bearbeiten'});
  assert.match(editButton.className,TOUCH);
  assert.equal(editButton.getAttribute('type'),'button');
  fireEvent.click(editButton);
  const dialog=await screen.findByRole('dialog',{name:'Beitrag bearbeiten'});
  assert.ok(within(dialog).getByText('Titel, Betrag, Saison und Fälligkeit ändern.'));
  assert.equal(within(dialog).getByLabelText('Titel').value,'Turnierkasse');
  assert.equal(within(dialog).getByLabelText('Betrag in Euro').value,'15,00');
  assert.equal(within(dialog).getByLabelText('Saison').value,'2026/27');
  assert.equal(within(dialog).getByLabelText('Fällig am').value,'');
  for(const label of ['Titel','Betrag in Euro','Saison','Fällig am'])assert.match(within(dialog).getByLabelText(label).className,TOUCH,label);
  assert.equal(state.writes.length,0,'Oeffnen sendet keinen Request');

  // Validierung ueber normalizeFeeEdit: leerer Titel und ungueltiger Betrag.
  fireEvent.change(within(dialog).getByLabelText('Titel'),{target:{value:'   '}});
  fireEvent.click(within(dialog).getByRole('button',{name:'Speichern'}));
  await within(dialog).findByText(TITLE_MESSAGE);
  assert.equal(state.writes.length,0);
  fireEvent.change(within(dialog).getByLabelText('Titel'),{target:{value:'Turnierkasse 2027'}});
  fireEvent.change(within(dialog).getByLabelText('Betrag in Euro'),{target:{value:'zwölf'}});
  fireEvent.click(within(dialog).getByRole('button',{name:'Speichern'}));
  await within(dialog).findByText(AMOUNT_MESSAGE);
  assert.equal(state.writes.length,0);

  fireEvent.change(within(dialog).getByLabelText('Betrag in Euro'),{target:{value:'16,50'}});
  fireEvent.change(within(dialog).getByLabelText('Saison'),{target:{value:'2027'}});
  fireEvent.change(within(dialog).getByLabelText('Fällig am'),{target:{value:'2027-06-01'}});
  fireEvent.click(within(dialog).getByRole('button',{name:'Speichern'}));
  await waitFor(()=>assert.equal(state.writes.length,1));
  assert.equal(state.writes[0].method,'PATCH');
  assert.equal(state.writes[0].path,'/api/cash/fees');
  assert.equal(state.writes[0].id,feeEditId);
  assert.deepEqual(state.writes[0].body,{id:feeEditId,title:'Turnierkasse 2027',amountCents:1650,season:'2027',dueOn:'2027-06-01'});
  await screen.findByText('Beitrag gespeichert.');
  await waitFor(()=>assert.equal(screen.queryByRole('dialog',{name:'Beitrag bearbeiten'}),null));
  await screen.findByText('Turnierkasse 2027');
  await screen.findByText('Fällig am 01.06.2027');
  assert.ok(screen.getByText('2027'));
  assert.ok(screen.getByText('Jahresbeitrag'));
  await waitFor(()=>assert.ok(state.requests.filter(request=>request.path==='/api/cash'&&request.params.teamId===teamA).length>=2));
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('Beitrag bearbeiten ist in der Nach-Spieler-Ansicht erreichbar und Abbrechen verwirft die Eingaben',async()=>{
 const state=backend();
 try{
  mount();
  await openOverview();
  fireEvent.click(screen.getByRole('tab',{name:'Nach Spieler'}));
  await waitFor(()=>assert.equal(screen.getByRole('tab',{name:'Nach Spieler'}).getAttribute('aria-selected'),'true'));
  const lenaCard=screen.getAllByRole('listitem').find(node=>node.querySelector('h4')?.textContent==='Lena Beispiel');
  assert.ok(lenaCard);
  const editButton=within(lenaCard).getByRole('button',{name:'Beitrag Jahresbeitrag bearbeiten'});
  assert.match(editButton.className,TOUCH);
  fireEvent.click(editButton);
  const dialog=await screen.findByRole('dialog',{name:'Beitrag bearbeiten'});
  assert.equal(within(dialog).getByLabelText('Titel').value,'Jahresbeitrag');
  assert.equal(within(dialog).getByLabelText('Betrag in Euro').value,'25,00');
  assert.equal(within(dialog).getByLabelText('Saison').value,'2026/27');
  assert.equal(within(dialog).getByLabelText('Fällig am').value,'2027-03-01');
  fireEvent.change(within(dialog).getByLabelText('Titel'),{target:{value:'Jahresbeitrag neu'}});
  fireEvent.click(within(dialog).getByRole('button',{name:'Abbrechen'}));
  await waitFor(()=>assert.equal(screen.queryByRole('dialog',{name:'Beitrag bearbeiten'}),null));
  await new Promise(resolve=>setTimeout(resolve,40));
  assert.equal(state.writes.length,0);
  assert.equal(state.overview.fees[0].title,'Jahresbeitrag');
  const updatedCard=screen.getAllByRole('listitem').find(node=>node.querySelector('h4')?.textContent==='Lena Beispiel');
  assert.ok(within(updatedCard).getByText('Jahresbeitrag'));
  assert.equal(within(updatedCard).queryByText('Jahresbeitrag neu'),null);
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('der Knopf Ausgabe oeffnet das Formular mit Ausgabe und sendet Art, Cent-Betrag, Datum und Beschreibung',async()=>{
 const state=backend();
 try{
  mount();
  await openOverview();
  fireEvent.click(screen.getByRole('tab',{name:'Ein-/Ausgaben'}));
  fireEvent.click(screen.getByRole('button',{name:'− Ausgabe'}));
  const dialog=await screen.findByRole('dialog',{name:'Einnahme/Ausgabe erfassen'});
  for(const label of ['Art','Betrag in Euro','Datum','Beschreibung'])assert.ok(within(dialog).getByLabelText(label),label);
  assert.deepEqual([...within(dialog).getByLabelText('Art').options].map(option=>option.textContent),['Einnahme','Ausgabe']);
  assert.equal(within(dialog).getByLabelText('Art').value,'expense');
  assert.equal(within(dialog).getByLabelText('Datum').value,today);

  fireEvent.change(within(dialog).getByLabelText('Beschreibung'),{target:{value:'Turnierbälle'}});
  fireEvent.change(within(dialog).getByLabelText('Betrag in Euro'),{target:{value:'0'}});
  fireEvent.click(within(dialog).getByRole('button',{name:'Speichern'}));
  await within(dialog).findByText(AMOUNT_MESSAGE);
  assert.equal(state.writes.length,0);

  fireEvent.change(within(dialog).getByLabelText('Betrag in Euro'),{target:{value:'25'}});
  fireEvent.change(within(dialog).getByLabelText('Datum'),{target:{value:'2027-01-01'}});
  fireEvent.click(within(dialog).getByRole('button',{name:'Speichern'}));
  await waitFor(()=>assert.equal(state.writes.length,1));
  assert.equal(state.writes[0].method,'POST');
  assert.equal(state.writes[0].path,'/api/cash/entries');
  assert.deepEqual(state.writes[0].body,{teamId:teamA,kind:'expense',amountCents:2500,entryDate:'2027-01-01',description:'Turnierbälle'});
  await screen.findByText('Eintrag gespeichert.');
  await waitFor(()=>assert.equal(screen.queryByRole('dialog',{name:'Einnahme/Ausgabe erfassen'}),null));
  await screen.findByText('Turnierbälle');
  // Neuer Stand: 3.100,00 minus 2.500,00 = 600,00.
  await screen.findByText(euro(600));
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('der Knopf Einnahme oeffnet das Formular mit Einnahme und sendet income',async()=>{
 const state=backend();
 try{
  mount();
  await openOverview();
  fireEvent.click(screen.getByRole('tab',{name:'Ein-/Ausgaben'}));
  const incomeButton=screen.getByRole('button',{name:'+ Einnahme'});
  const expenseButton=screen.getByRole('button',{name:'− Ausgabe'});
  assert.match(incomeButton.className,/\bbg-emerald-700\b/);
  assert.match(expenseButton.className,/\bbg-destructive\b/);
  fireEvent.click(incomeButton);
  const dialog=await screen.findByRole('dialog',{name:'Einnahme/Ausgabe erfassen'});
  assert.equal(within(dialog).getByLabelText('Art').value,'income');
  assert.equal(within(dialog).getByLabelText('Datum').value,today);
  fireEvent.change(within(dialog).getByLabelText('Beschreibung'),{target:{value:'Spende vom Förderverein'}});
  fireEvent.change(within(dialog).getByLabelText('Betrag in Euro'),{target:{value:'12,50'}});
  fireEvent.click(within(dialog).getByRole('button',{name:'Speichern'}));
  await waitFor(()=>assert.equal(state.writes.length,1));
  assert.equal(state.writes[0].method,'POST');
  assert.equal(state.writes[0].path,'/api/cash/entries');
  assert.deepEqual(state.writes[0].body,{teamId:teamA,kind:'income',amountCents:1250,entryDate:today,description:'Spende vom Förderverein'});
  await screen.findByText('Eintrag gespeichert.');
  await waitFor(()=>assert.equal(screen.queryByRole('dialog',{name:'Einnahme/Ausgabe erfassen'}),null));
  await screen.findByText('Spende vom Förderverein');
  assert.equal(screen.getByText(signed('income',1250)).textContent,signedRaw('income',1250));
  // Neuer Stand: 3.100,00 plus 1.250,00 = 4.350,00.
  await screen.findByText(euro(4350));
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('Ein-/Ausgaben stehen nach Datum absteigend gruppiert mit Tagesueberschrift und farbigen Betraegen',async()=>{
 const overview=seedOverview();
 overview.entries=[
  {id:'55555555-5555-4555-8555-555555555561',kind:'expense',amountCents:400,entryDate:'2026-12-18',description:'Neue Bälle',createdAt:'2026-12-18T10:00:00.000Z'},
  {id:'55555555-5555-4555-8555-555555555562',kind:'income',amountCents:1000,entryDate:'2026-12-15',description:'Spendenlauf',createdAt:'2026-12-15T10:00:00.000Z'},
  {id:'55555555-5555-4555-8555-555555555563',kind:'expense',amountCents:250,entryDate:'2026-12-18',description:'Trikots',createdAt:'2026-12-18T11:00:00.000Z'},
 ];
 backend({overview});
 try{
  mount();
  await screen.findByText('Kassenstand');
  fireEvent.click(screen.getByRole('tab',{name:'Ein-/Ausgaben'}));
  await screen.findByText('Neue Bälle');
  const headings=screen.getAllByRole('heading',{level:4}).map(node=>node.textContent);
  assert.deepEqual(headings,['18.12.2026','15.12.2026']);
  const list18=screen.getByRole('list',{name:'Umsätze 18.12.2026'});
  const items18=within(list18).getAllByRole('listitem');
  assert.equal(items18.length,2);
  assert.ok(within(items18[0]).getByText('Neue Bälle'));
  assert.ok(within(items18[1]).getByText('Trikots'));
  const incomeAmount=screen.getByText(signed('income',1000));
  assert.match(incomeAmount.className,/\btext-emerald-700\b/);
  const expenseAmount=within(list18).getByText(signed('expense',400));
  assert.match(expenseAmount.className,/\btext-destructive\b/);
  const list15=screen.getByRole('list',{name:'Umsätze 15.12.2026'});
  assert.ok(within(list15).getByText('Spendenlauf'));
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('Eintraege ohne gueltiges Datum stehen am Ende in der Gruppe Ohne Datum',async()=>{
 const overview=seedOverview();
 overview.entries=[
  {id:'55555555-5555-4555-8555-555555555571',kind:'expense',amountCents:400,entryDate:'2026-12-18',description:'Neue Bälle',createdAt:'2026-12-18T10:00:00.000Z'},
  {id:'55555555-5555-4555-8555-555555555572',kind:'income',amountCents:1000,entryDate:'kaputt',description:'Spendenlauf',createdAt:'2026-12-15T10:00:00.000Z'},
  {id:'55555555-5555-4555-8555-555555555573',kind:'expense',amountCents:250,description:'Trikots',createdAt:'2026-12-18T11:00:00.000Z'},
 ];
 backend({overview});
 try{
  mount();
  await screen.findByText('Kassenstand');
  fireEvent.click(screen.getByRole('tab',{name:'Ein-/Ausgaben'}));
  await screen.findByText('Neue Bälle');
  const headings=screen.getAllByRole('heading',{level:4}).map(node=>node.textContent);
  assert.deepEqual(headings,['18.12.2026','Ohne Datum']);
  const list18=screen.getByRole('list',{name:'Umsätze 18.12.2026'});
  assert.ok(within(list18).getByText('Neue Bälle'));
  const listUndated=screen.getByRole('list',{name:'Umsätze Ohne Datum'});
  const undatedItems=within(listUndated).getAllByRole('listitem');
  assert.equal(undatedItems.length,2);
  assert.ok(within(listUndated).getByText('Spendenlauf'));
  assert.ok(within(listUndated).getByText('Trikots'));
  assert.ok(list18.compareDocumentPosition(listUndated)&Node.DOCUMENT_POSITION_FOLLOWING,'Ohne Datum steht am Ende');
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('die Ein-/Ausgaben lassen sich nach Art und Suchbegriff filtern und zeigen den Leerzustand',async()=>{
 const overview=seedOverview();
 overview.entries=[
  {id:'55555555-5555-4555-8555-555555555561',kind:'income',amountCents:1000,entryDate:'2026-12-15',description:'Spendenlauf',createdAt:'2026-12-15T10:00:00.000Z'},
  {id:'55555555-5555-4555-8555-555555555562',kind:'expense',amountCents:400,entryDate:'2026-12-18',description:'Neue Bälle',createdAt:'2026-12-18T10:00:00.000Z'},
  {id:'55555555-5555-4555-8555-555555555563',kind:'income',amountCents:1500,entryDate:'2026-12-18',description:'Kostenzuschuss Trainer',userName:'Max Muster',createdAt:'2026-12-18T11:00:00.000Z'},
 ];
 backend({overview});
 try{
  mount();
  await screen.findByText('Kassenstand');
  fireEvent.click(screen.getByRole('tab',{name:'Ein-/Ausgaben'}));
  await screen.findByText('Spendenlauf');
  const search=screen.getByLabelText('Suche in Beschreibung');
  assert.equal(search.getAttribute('placeholder'),'Suche in Beschreibung');
  const kind=screen.getByLabelText('Art filtern');
  assert.deepEqual([...kind.options].map(option=>option.textContent),['Alle','Einnahmen','Ausgaben']);
  assert.equal(kind.value,'all');
  assert.ok(screen.getByText('Neue Bälle'));
  assert.ok(screen.getByText('Kostenzuschuss Trainer'));

  fireEvent.change(kind,{target:{value:'income'}});
  await waitFor(()=>assert.equal(screen.queryByText('Neue Bälle'),null));
  assert.ok(screen.getByText('Spendenlauf'));
  assert.ok(screen.getByText('Kostenzuschuss Trainer'));

  fireEvent.change(kind,{target:{value:'expense'}});
  await waitFor(()=>assert.equal(screen.queryByText('Spendenlauf'),null));
  assert.equal(screen.queryByText('Kostenzuschuss Trainer'),null);
  assert.ok(screen.getByText('Neue Bälle'));

  fireEvent.change(kind,{target:{value:'all'}});
  fireEvent.change(search,{target:{value:'BÄLLE'}});
  await waitFor(()=>assert.equal(screen.queryByText('Spendenlauf'),null));
  assert.equal(screen.queryByText('Kostenzuschuss Trainer'),null);
  assert.ok(screen.getByText('Neue Bälle'));

  fireEvent.change(search,{target:{value:'max'}});
  await waitFor(()=>assert.equal(screen.queryByText('Neue Bälle'),null));
  assert.equal(screen.queryByText('Spendenlauf'),null);
  assert.ok(screen.getByText('Kostenzuschuss Trainer'));

  fireEvent.change(search,{target:{value:'xyz'}});
  await screen.findByText('Keine Umsätze für diesen Filter.');
  assert.equal(screen.queryByText('Neue Bälle'),null);
  assert.equal(screen.queryByText('Spendenlauf'),null);
  assert.equal(screen.queryByText('Kostenzuschuss Trainer'),null);
  assert.equal(screen.queryAllByRole('heading',{level:4}).length,0);

  fireEvent.change(search,{target:{value:''}});
  await screen.findByText('Neue Bälle');
  assert.equal(screen.queryByText('Keine Umsätze für diesen Filter.'),null);
  assert.ok(screen.getByText('Spendenlauf'));
  assert.ok(screen.getByText('Kostenzuschuss Trainer'));
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('ohne Ein-/Ausgaben erscheint der bisherige Leerzustand und die Farbknoepfe bleiben bedienbar',async()=>{
 backend({overview:{...seedOverview(),entries:[]}});
 try{
  mount();
  await screen.findByText('Kassenstand');
  fireEvent.click(screen.getByRole('tab',{name:'Ein-/Ausgaben'}));
  await screen.findByText('Noch keine Ein-/Ausgaben.');
  assert.ok(screen.getByRole('button',{name:'+ Einnahme'}));
  assert.ok(screen.getByRole('button',{name:'− Ausgabe'}));
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('das Loeschen einer Ausgabe fragt nach und sendet DELETE mit der Kennung',async()=>{
 const state=backend();
 const previous=globalThis.confirm;
 const asks=[];
 let answer=true;
 globalThis.confirm=message=>{asks.push(message);return answer};
 try{
  mount();
  await openOverview();
  fireEvent.click(screen.getByRole('tab',{name:'Ein-/Ausgaben'}));
  await screen.findByText('Neue Bälle');
  fireEvent.click(screen.getByRole('button',{name:'Neue Bälle löschen'}));
  await waitFor(()=>assert.deepEqual(asks,['Eintrag löschen?']));
  await waitFor(()=>assert.equal(state.writes.length,1));
  assert.equal(state.writes[0].method,'DELETE');
  assert.equal(state.writes[0].path,'/api/cash/entries');
  assert.equal(state.writes[0].id,entryExpenseId);
  await screen.findByText('Eintrag gelöscht.');
  await waitFor(()=>assert.equal(screen.queryByText('Neue Bälle'),null));
  assert.ok(screen.getByText('Spendenlauf'));

  // Abgebrochene Rueckfrage sendet nichts.
  answer=false;
  fireEvent.click(screen.getByRole('button',{name:'Spendenlauf löschen'}));
  assert.deepEqual(asks,['Eintrag löschen?','Eintrag löschen?']);
  await new Promise(resolve=>setTimeout(resolve,30));
  assert.equal(state.writes.length,1);
  assert.ok(screen.getByText('Spendenlauf'));
 }finally{globalThis.confirm=previous;cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('Erinnerung an Offene sendet die Mannschaft und zeigt die Zahl der gesendeten Erinnerungen',async()=>{
 const state=backend();
 try{
  mount();
  await openOverview();
  const button=await screen.findByRole('button',{name:'Erinnerung an Offene'});
  fireEvent.click(button);
  await waitFor(()=>assert.equal(state.writes.length,1));
  assert.equal(state.writes[0].method,'POST');
  assert.equal(state.writes[0].path,'/api/cash/remind');
  assert.deepEqual(state.writes[0].body,{teamId:teamA});
  await screen.findByText('Erinnerung gesendet: 2');
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('ohne Versand zeigt die Erinnerung einen Hinweis und ohne offene Zahlungen fehlt der Knopf',async()=>{
 backend({remind:{teamId:teamA,day:today,sent:0,skipped:[{userId:userLena,name:'Lena Beispiel'}],failed:[],unreachable:[{userId:'cccccccc-cccc-4ccc-8ccc-cccccccccccc',name:'Tom',reason:'no_email'}]}});
 try{
  mount();
  await openOverview();
  fireEvent.click(screen.getByRole('button',{name:'Erinnerung an Offene'}));
  await screen.findByText('Keine Erinnerung gesendet: 1 heute bereits erinnert, 1 nicht erreichbar.');
  assert.equal(screen.queryByText('Erinnerung gesendet: 2'),null);
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}

 const paid=seedOverview();
 paid.fees[0].charges[1]={userId:userLena,name:'Lena Beispiel',status:'paid',paidOn:'2026-12-28',note:''};
 const paidState=backend({overview:paid});
 try{
  mount();
  await screen.findByText('Jahresbeitrag');
  await waitFor(()=>assert.ok(screen.getByText(euro(5600))));
  assert.equal(screen.queryByRole('button',{name:'Erinnerung an Offene'}),null);
  assert.equal(paidState.writes.length,0);
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('eine 409-Antwort erscheint als Servermeldung im Toast und laesst den Status unveraendert',async()=>{
 const state=backend({fail:{status:409,error:FEE_PAID_EDIT,match:(method,path)=>method==='PATCH'&&path==='/api/cash/charges'}});
 try{
  mount();
  await openOverview();
  fireEvent.click(within(chargeRow('Lena Beispiel')).getByRole('button',{name:'Bezahlt'}));
  await screen.findByText(FEE_PAID_EDIT);
  const lenaStatus=within(chargeRow('Lena Beispiel')).getByRole('group',{name:'Status für Lena Beispiel'});
  assert.equal(within(lenaStatus).getByRole('button',{name:'Offen'}).getAttribute('aria-pressed'),'true');
  assert.equal(within(lenaStatus).getByRole('button',{name:'Bezahlt'}).getAttribute('aria-pressed'),'false');
  assert.equal(state.writes.length,0);
  assert.equal(state.requests.filter(request=>request.method==='PATCH').length,1);
  assert.equal(state.requests.filter(request=>request.path==='/api/cash'&&request.params.teamId===teamA).length,1);
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('ein Mannschaftswechsel waehrend einer laufenden Status-Aenderung behaelt die neue Mannschaft',async()=>{
 const overviewB={
  teamId:teamB,teamName:'D-Jugend',
  stand:{paidCents:0,incomeCents:900,expenseCents:0,balanceCents:900},
  fees:[{
   id:'88888888-8888-4888-8888-888888888888',title:'Sommerbeitrag',season:'2027',amountCents:1000,dueOn:null,createdAt:'2027-01-01T10:00:00.000Z',
   counts:{open:1,paid:0,waived:0},paidCents:0,openCents:1000,
   charges:[{userId:userMax,name:'Max Muster',status:'open',paidOn:null,note:''}],
  }],
  entries:[{id:'99999999-9999-4999-8999-999999999999',kind:'income',amountCents:900,entryDate:'2026-12-20',description:'Sommerfest',createdAt:'2026-12-20T10:00:00.000Z'}],
 };
 const state=backend({overviewB,deferPatch:true});
 try{
  mount();
  const select=await openOverview();
  fireEvent.click(within(chargeRow('Lena Beispiel')).getByRole('button',{name:'Bezahlt'}));
  await waitFor(()=>assert.equal(typeof state.releasePatch,'function'));
  assert.equal(state.writes.length,0);

  // Mannschaft wechseln, waehrend die Aenderung der alten Mannschaft noch laeuft.
  fireEvent.change(select,{target:{value:teamB}});
  await screen.findByText('Sommerbeitrag');
  assert.equal(select.value,teamB);
  assert.equal(screen.queryByText('Jahresbeitrag'),null);
  assert.ok(screen.getByText('0 von 1 bezahlt'));
  fireEvent.click(screen.getByRole('tab',{name:'Ein-/Ausgaben'}));
  await screen.findByText('Sommerfest');
  assert.equal(screen.queryByText('Spendenlauf'),null);

  // Die spaete Antwort der alten Mannschaft darf die neue Ansicht nicht ueberschreiben.
  await act(async()=>{state.releasePatch()});
  await new Promise(resolve=>setTimeout(resolve,60));
  assert.equal(state.writes.length,1);
  assert.equal(state.overview.fees[0].charges[1].status,'paid');
  assert.equal(select.value,teamB);
  assert.ok(screen.getByText('Sommerfest'));
  assert.equal(screen.queryByText('Spendenlauf'),null);
  fireEvent.click(screen.getByRole('tab',{name:'Beiträge'}));
  await screen.findByText('Sommerbeitrag');
  assert.equal(screen.queryByText('Jahresbeitrag'),null);
  assert.equal(screen.queryByText('Sommerfest'),null);
  // Der neue Stand der alten Mannschaft (56,00) erscheint nicht.
  assert.equal(screen.queryByText(euro(5600)),null);
  // Nach dem Wechsel wurde die alte Mannschaft nicht mehr geladen.
  assert.equal(state.requests.filter(request=>request.path==='/api/cash'&&request.params.teamId===teamA).length,1);
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('die Betragsmeldung verschwindet beim Tippen im Betragsfeld',async()=>{
 backend();
 try{
  mount();
  await openOverview();
  fireEvent.click(screen.getByRole('button',{name:'Beitrag anlegen'}));
  const feeDialog=await screen.findByRole('dialog',{name:'Beitrag anlegen'});
  fireEvent.change(within(feeDialog).getByLabelText('Titel'),{target:{value:'Turnierkasse'}});
  fireEvent.change(within(feeDialog).getByLabelText('Betrag in Euro'),{target:{value:'zwölf'}});
  fireEvent.click(within(feeDialog).getByRole('button',{name:'Speichern'}));
  await within(feeDialog).findByText(AMOUNT_MESSAGE);
  assert.equal(within(feeDialog).getByLabelText('Betrag in Euro').getAttribute('aria-invalid'),'true');
  fireEvent.change(within(feeDialog).getByLabelText('Betrag in Euro'),{target:{value:'12,50'}});
  assert.equal(within(feeDialog).queryByText(AMOUNT_MESSAGE),null);
  assert.equal(within(feeDialog).getByLabelText('Betrag in Euro').getAttribute('aria-invalid'),'false');
  fireEvent.click(within(feeDialog).getByRole('button',{name:'Abbrechen'}));
  await waitFor(()=>assert.equal(screen.queryByRole('dialog',{name:'Beitrag anlegen'}),null));

  fireEvent.click(screen.getByRole('tab',{name:'Ein-/Ausgaben'}));
  fireEvent.click(screen.getByRole('button',{name:'− Ausgabe'}));
  const entryDialog=await screen.findByRole('dialog',{name:'Einnahme/Ausgabe erfassen'});
  fireEvent.change(within(entryDialog).getByLabelText('Beschreibung'),{target:{value:'Turnierbälle'}});
  fireEvent.change(within(entryDialog).getByLabelText('Betrag in Euro'),{target:{value:'0'}});
  fireEvent.click(within(entryDialog).getByRole('button',{name:'Speichern'}));
  await within(entryDialog).findByText(AMOUNT_MESSAGE);
  assert.equal(within(entryDialog).getByLabelText('Betrag in Euro').getAttribute('aria-invalid'),'true');
  fireEvent.change(within(entryDialog).getByLabelText('Betrag in Euro'),{target:{value:'25'}});
  assert.equal(within(entryDialog).queryByText(AMOUNT_MESSAGE),null);
  assert.equal(within(entryDialog).getByLabelText('Betrag in Euro').getAttribute('aria-invalid'),'false');
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('alle Bedienelemente tragen die 44-Pixel-Klasse',async()=>{
 backend();
 try{
  mount();
  await openOverview();
  assert.match(screen.getByLabelText('Mannschaft').className,TOUCH);
  assert.match(screen.getByRole('button',{name:'Beitrag anlegen'}).className,TOUCH);
  assert.match(screen.getByRole('button',{name:'Erinnerung an Offene'}).className,TOUCH);
  assert.match(screen.getByRole('button',{name:'Beitrag Jahresbeitrag bearbeiten'}).className,TOUCH);
  const lenaStatus=within(chargeRow('Lena Beispiel')).getByRole('group',{name:'Status für Lena Beispiel'});
  for(const status of ['Offen','Bezahlt','Befreit'])assert.match(within(lenaStatus).getByRole('button',{name:status}).className,TOUCH,status);
  assert.match(screen.getByRole('button',{name:'Notiz für Lena Beispiel bei Jahresbeitrag bearbeiten'}).className,TOUCH);
  assert.match(within(chargeRow('Max Muster')).getByLabelText('Bezahlt am').className,TOUCH);

  fireEvent.click(screen.getByRole('button',{name:'Beitrag anlegen'}));
  const feeDialog=await screen.findByRole('dialog',{name:'Beitrag anlegen'});
  for(const label of ['Titel','Betrag in Euro','Saison','Fällig am'])assert.match(within(feeDialog).getByLabelText(label).className,TOUCH,label);
  assert.match(within(feeDialog).getByRole('button',{name:'Speichern'}).className,TOUCH);
  assert.match(within(feeDialog).getByRole('button',{name:'Abbrechen'}).className,TOUCH);
  fireEvent.click(within(feeDialog).getByRole('button',{name:'Abbrechen'}));
  await waitFor(()=>assert.equal(screen.queryByRole('dialog',{name:'Beitrag anlegen'}),null));

  fireEvent.click(screen.getByRole('tab',{name:'Ein-/Ausgaben'}));
  assert.match(screen.getByRole('button',{name:'+ Einnahme'}).className,TOUCH);
  assert.match(screen.getByRole('button',{name:'− Ausgabe'}).className,TOUCH);
  assert.match(screen.getByRole('button',{name:'Neue Bälle löschen'}).className,TOUCH);
  assert.match(screen.getByLabelText('Suche in Beschreibung').className,TOUCH);
  assert.match(screen.getByLabelText('Art filtern').className,TOUCH);
  fireEvent.click(screen.getByRole('button',{name:'− Ausgabe'}));
  const entryDialog=await screen.findByRole('dialog',{name:'Einnahme/Ausgabe erfassen'});
  for(const label of ['Art','Betrag in Euro','Datum','Beschreibung'])assert.match(within(entryDialog).getByLabelText(label).className,TOUCH,label);
  assert.match(within(entryDialog).getByRole('button',{name:'Speichern'}).className,TOUCH);
  assert.match(within(entryDialog).getByRole('button',{name:'Abbrechen'}).className,TOUCH);
  assert.equal(CASH_STATUS_LABELS.paid,'Bezahlt');
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('leere Beitragsliste und Ladefehler zeigen die vorgesehenen Zustaende',async()=>{
 backend({overview:{...seedOverview(),fees:[]}});
 try{
  mount();
  await screen.findByText('Kassenstand');
  await screen.findByText('Noch keine Beiträge.');
  assert.equal(screen.queryByText(/Jahresbeitrag/),null);
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
 backend({fail:{match:(method,path)=>method==='GET'&&path==='/api/cash',status:500,error:'Die Mannschaftskasse konnte nicht geladen werden.'}});
 try{
  mount();
  await screen.findByText('Die Mannschaftskasse konnte nicht geladen werden.');
  assert.ok(screen.getByRole('button',{name:'Erneut versuchen'}));
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('Fehler beim Anlegen eines Beitrags bleibt im Dialog sichtbar',async()=>{
 const state=backend({fail:{match:(method,path)=>method==='POST'&&path==='/api/cash/fees',status:500,error:'Der Beitrag konnte nicht gespeichert werden.'}});
 try{
  mount();
  await openOverview();
  fireEvent.click(screen.getByRole('button',{name:'Beitrag anlegen'}));
  const dialog=await screen.findByRole('dialog',{name:'Beitrag anlegen'});
  fireEvent.change(within(dialog).getByLabelText('Titel'),{target:{value:'Turnierkasse'}});
  fireEvent.change(within(dialog).getByLabelText('Betrag in Euro'),{target:{value:'12,50'}});
  fireEvent.click(within(dialog).getByRole('button',{name:'Speichern'}));
  const alert=await within(dialog).findByRole('alert');
  assert.equal(alert.textContent,'Der Beitrag konnte nicht gespeichert werden.');
  assert.ok(screen.getByRole('dialog',{name:'Beitrag anlegen'}));
  assert.equal(state.writes.length,0);
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('Notiz in der Nach-Spieler-Ansicht oeffnet den Dialog und sendet PATCH',async()=>{
 const state=backend();
 try{
  mount();
  await openOverview();
  fireEvent.click(screen.getByRole('tab',{name:'Nach Spieler'}));
  await waitFor(()=>assert.equal(screen.getByRole('tab',{name:'Nach Spieler'}).getAttribute('aria-selected'),'true'));
  const lenaCard=screen.getAllByRole('listitem').find(node=>node.querySelector('h4')?.textContent==='Lena Beispiel');
  assert.ok(lenaCard);
  const noteButton=within(lenaCard).getByRole('button',{name:'Notiz für Lena Beispiel bei Jahresbeitrag bearbeiten'});
  assert.match(noteButton.className,TOUCH);
  assert.equal(noteButton.querySelector('span[aria-hidden="true"]'),null,'ohne Notiz kein Punkt');
  fireEvent.click(noteButton);
  const dialog=await screen.findByRole('dialog',{name:'Notiz'});
  assert.equal(within(dialog).getByLabelText('Notiz').value,'');
  fireEvent.change(within(dialog).getByLabelText('Notiz'),{target:{value:'Zahlt in zwei Raten'}});
  fireEvent.click(within(dialog).getByRole('button',{name:'Speichern'}));
  await waitFor(()=>assert.equal(state.writes.length,1));
  assert.equal(state.writes[0].method,'PATCH');
  assert.equal(state.writes[0].path,'/api/cash/charges');
  assert.deepEqual(state.writes[0].body,{feeId,userId:userLena,status:'open',paidOn:null,note:'Zahlt in zwei Raten'});
  await waitFor(()=>assert.equal(screen.queryByRole('dialog',{name:'Notiz'}),null));
  await waitFor(()=>assert.equal(state.overview.fees[0].charges[1].note,'Zahlt in zwei Raten'));
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('die Beitragsansicht zeigt Offene Beitraege und Bezahlt als Kennzahlen ueber der Liste',async()=>{
 backend();
 try{
  mount();
  await openOverview();
  const metrics=screen.getByRole('group',{name:'Kennzahlen Beiträge'});
  assert.ok(within(metrics).getByText('Offene Beiträge'));
  assert.equal(within(metrics).getByText(euro(2500)).textContent,formatEuro(2500));
  assert.ok(within(metrics).getByText('Bezahlt'));
  assert.equal(within(metrics).getByText('1/2').textContent,'1/2');
  const title=screen.getByText('Jahresbeitrag');
  assert.ok(metrics.compareDocumentPosition(title)&Node.DOCUMENT_POSITION_FOLLOWING,'Kennzahlen stehen vor der Liste');
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('ein Klick auf den Beitrag oeffnet den Detail-Dialog mit Bezahldatum und Spieler-Checkboxen',async()=>{
 const state=backend();
 try{
  mount();
  await openOverview();
  fireEvent.click(screen.getByRole('button',{name:/^Jahresbeitrag/}));
  const dialog=await screen.findByRole('dialog',{name:'Jahresbeitrag'});
  const date=within(dialog).getByLabelText('Bezahldatum');
  assert.equal(date.getAttribute('type'),'date');
  // Juengstes vorhandenes paidOn des Beitrags: Max am 20.12.2026.
  assert.equal(date.value,'2026-12-20');
  assert.ok(within(dialog).getByText('Änderungen werden mit diesem Bezahldatum übernommen.'));
  const max=within(dialog).getByRole('checkbox',{name:'Max Muster bezahlt'});
  const lena=within(dialog).getByRole('checkbox',{name:'Lena Beispiel bezahlt'});
  assert.equal(max.checked,true);
  assert.equal(lena.checked,false);
  assert.ok(within(within(dialog).getByText('Max Muster').closest('li')).getByText('Bezahlt'));
  assert.ok(within(within(dialog).getByText('Lena Beispiel').closest('li')).getByText('Offen'));
  const save=within(dialog).getByRole('button',{name:'Speichern'});
  assert.equal(save.disabled,true,'ohne Aenderung ist Speichern gesperrt');

  // Abbrechen verwirft die Aenderung.
  fireEvent.click(lena);
  assert.equal(save.disabled,false);
  fireEvent.click(within(dialog).getByRole('button',{name:'Abbrechen'}));
  await waitFor(()=>assert.equal(screen.queryByRole('dialog',{name:'Jahresbeitrag'}),null));
  assert.equal(state.writes.length,0);

  fireEvent.click(screen.getByRole('button',{name:/^Jahresbeitrag/}));
  const reopened=await screen.findByRole('dialog',{name:'Jahresbeitrag'});
  assert.equal(within(reopened).getByRole('checkbox',{name:'Lena Beispiel bezahlt'}).checked,false);
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('Speichern sendet PATCH nur fuer geaenderte Spieler mit dem Bezahldatum',async()=>{
 const state=backend({deferPatch:true});
 try{
  mount();
  await openOverview();
  fireEvent.click(screen.getByRole('button',{name:/^Jahresbeitrag/}));
  const dialog=await screen.findByRole('dialog',{name:'Jahresbeitrag'});
  fireEvent.change(within(dialog).getByLabelText('Bezahldatum'),{target:{value:'2027-01-10'}});
  fireEvent.click(within(dialog).getByRole('checkbox',{name:'Lena Beispiel bezahlt'}));
  fireEvent.click(within(dialog).getByRole('button',{name:'Speichern'}));
  await waitFor(()=>assert.equal(typeof state.releasePatch,'function'));
  assert.equal(within(dialog).getByRole('button',{name:'Speichern'}).disabled,true,'waehrend des Speicherns gesperrt');
  await act(async()=>{state.releasePatch()});
  await waitFor(()=>assert.equal(state.writes.length,1));
  assert.equal(state.writes[0].method,'PATCH');
  assert.equal(state.writes[0].path,'/api/cash/charges');
  assert.deepEqual(state.writes[0].body,{feeId,userId:userLena,status:'paid',paidOn:'2027-01-10',note:''});
  assert.equal(state.writes.filter(write=>write.body?.userId===userMax).length,0,'kein PATCH fuer unveraenderten Spieler');
  await waitFor(()=>assert.equal(screen.queryByRole('dialog',{name:'Jahresbeitrag'}),null));
  await waitFor(()=>assert.ok(screen.getByText('2/2')));
  assert.ok(state.requests.filter(request=>request.path==='/api/cash'&&request.params.teamId===teamA).length>=2);
  await waitFor(()=>assert.equal(within(chargeRow('Lena Beispiel')).getByLabelText('Bezahlt am').value,'2027-01-10'));
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('Abwaehlen eines bezahlten Spielers sendet open ohne Zahldatum',async()=>{
 const state=backend();
 try{
  mount();
  await openOverview();
  fireEvent.click(screen.getByRole('button',{name:/^Jahresbeitrag/}));
  const dialog=await screen.findByRole('dialog',{name:'Jahresbeitrag'});
  const max=within(dialog).getByRole('checkbox',{name:'Max Muster bezahlt'});
  assert.equal(max.checked,true);
  fireEvent.click(max);
  fireEvent.click(within(dialog).getByRole('button',{name:'Speichern'}));
  await waitFor(()=>assert.equal(state.writes.length,1));
  assert.equal(state.writes[0].method,'PATCH');
  assert.equal(state.writes[0].path,'/api/cash/charges');
  assert.deepEqual(state.writes[0].body,{feeId,userId:userMax,status:'open',paidOn:null,note:''});
  await waitFor(()=>assert.equal(screen.queryByRole('dialog',{name:'Jahresbeitrag'}),null));
  await waitFor(()=>assert.equal(screen.queryByText('2/2'),null));
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('Befreite Spieler erscheinen ohne Checkbox und erhalten keinen PATCH',async()=>{
 const overview=seedOverview();
 overview.fees[0].charges.push({userId:userTom,name:'Tom Frei',status:'waived',paidOn:null,note:''});
 const state=backend({overview});
 try{
  mount();
  await openOverview();
  const metrics=screen.getByRole('group',{name:'Kennzahlen Beiträge'});
  assert.equal(within(metrics).getByText('2/3').textContent,'2/3');
  fireEvent.click(screen.getByRole('button',{name:/^Jahresbeitrag/}));
  const dialog=await screen.findByRole('dialog',{name:'Jahresbeitrag'});
  assert.equal(within(dialog).queryByRole('checkbox',{name:'Tom Frei bezahlt'}),null);
  const tomRow=within(dialog).getByText('Tom Frei').closest('li');
  assert.ok(within(tomRow).getByText('Befreit'));
  fireEvent.click(within(dialog).getByRole('checkbox',{name:'Lena Beispiel bezahlt'}));
  fireEvent.click(within(dialog).getByRole('button',{name:'Speichern'}));
  await waitFor(()=>assert.equal(state.writes.length,1));
  assert.equal(state.writes[0].body.userId,userLena);
  assert.equal(state.writes.some(write=>write.body?.userId===userTom),false);
  await waitFor(()=>assert.equal(screen.queryByRole('dialog',{name:'Jahresbeitrag'}),null));
  await waitFor(()=>assert.ok(screen.getByText('3/3')));
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('ein Fehler beim Speichern bricht ab, zeigt die Meldung und haelt den Dialog offen',async()=>{
 let attempts=0;
 const state=backend({fail:{status:500,error:'Zahlung konnte nicht gespeichert werden.',match:(method,path)=>{
  if(method!=='PATCH'||path!=='/api/cash/charges')return false;
  attempts+=1;
  return attempts===1;
 }}});
 try{
  mount();
  await openOverview();
  fireEvent.click(screen.getByRole('button',{name:/^Jahresbeitrag/}));
  const dialog=await screen.findByRole('dialog',{name:'Jahresbeitrag'});
  fireEvent.click(within(dialog).getByRole('checkbox',{name:'Max Muster bezahlt'}));
  fireEvent.click(within(dialog).getByRole('checkbox',{name:'Lena Beispiel bezahlt'}));
  fireEvent.click(within(dialog).getByRole('button',{name:'Speichern'}));
  await screen.findByText('Zahlung konnte nicht gespeichert werden.');
  assert.equal(state.requests.filter(request=>request.method==='PATCH'&&request.path==='/api/cash/charges').length,1,'zweiter PATCH wird nicht gesendet');
  assert.equal(state.writes.length,0);
  assert.ok(screen.getByRole('dialog',{name:'Jahresbeitrag'}));
  assert.equal(within(dialog).getByRole('checkbox',{name:'Max Muster bezahlt'}).checked,false);
  assert.equal(within(dialog).getByRole('checkbox',{name:'Lena Beispiel bezahlt'}).checked,true);
  await waitFor(()=>assert.equal(within(dialog).getByRole('button',{name:'Speichern'}).disabled,false));
  assert.equal(state.requests.filter(request=>request.path==='/api/cash'&&request.params.teamId===teamA).length,1,'kein Neuladen nach Fehler');
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('ein zweiter Statuswechsel waehrend laufendem PATCH wird ignoriert und entsperrt erst nach Abschluss',async()=>{
 const state=backend({deferPatch:true});
 try{
  mount();
  await openOverview();
  const status=()=>within(chargeRow('Lena Beispiel')).getByRole('group',{name:'Status für Lena Beispiel'});
  fireEvent.click(within(status()).getByRole('button',{name:'Befreit'}));
  await waitFor(()=>assert.ok(state.releasePatch));
  assert.equal(within(status()).getByRole('button',{name:'Bezahlt'}).disabled,true);
  fireEvent.click(within(status()).getByRole('button',{name:'Bezahlt'}));
  await new Promise(resolve=>setTimeout(resolve,20));
  assert.equal(state.releasePatch!==null,true);
  await act(async()=>{state.releasePatch()});
  await waitFor(()=>assert.equal(state.writes.length,1));
  assert.equal(state.writes[0].body.status,'waived');
  await waitFor(()=>assert.equal(within(status()).getByRole('button',{name:'Befreit'}).getAttribute('aria-pressed'),'true'));
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

async function openMine(){
 fireEvent.click(screen.getByRole('tab',{name:'Meine Kasse'}));
 await screen.findByText('Nur offene anzeigen');
 await waitFor(()=>assert.ok(document.getElementById('cash-panel-mine')));
 return document.getElementById('cash-panel-mine');
}

test('Meine Kasse laedt die eigenen Beitraege erst beim Oeffnen und zeigt Name, offenen Betrag und nur offene Posten',async()=>{
 const state=backend();
 try{
  mount({user:{name:'Max Muster'}});
  await openOverview();
  assert.equal(state.requests.filter(request=>request.path==='/api/cash/mine').length,0,'kein Abruf beim Mount');
  assert.equal(screen.queryByText('Nur offene anzeigen'),null);

  const panel=await openMine();
  await waitFor(()=>assert.equal(state.requests.filter(request=>request.path==='/api/cash/mine').length,1));
  const mineRequest=state.requests.find(request=>request.path==='/api/cash/mine');
  assert.equal(mineRequest.method,'GET');
  assert.equal(mineRequest.headers['x-workspace-id'],workspaceId);

  // Kopf mit Name und Summe der offenen Chargen: 25,00 + 15,00 = 40,00.
  assert.ok(within(panel).getByRole('heading',{name:'Max Muster'}));
  await within(panel).findByText(euroOpen(4000));
  const toggle=within(panel).getByRole('switch',{name:'Nur offene anzeigen'});
  assert.equal(toggle.getAttribute('aria-checked'),'true');
  assert.match(toggle.className,/\b(min-h-11|h-11)\b/);

  const list=await within(panel).findByRole('list',{name:'Meine Beiträge'});
  const openRows=within(list).getAllByRole('listitem');
  assert.equal(openRows.length,2);
  const saisonRow=within(list).getByText('Saisonbeitrag').closest('li');
  assert.ok(within(saisonRow).getByText('Offen'));
  assert.ok(within(saisonRow).getByText('01.03.2027'));
  assert.ok(within(saisonRow).getByText(euro(2500)));
  const turnierRow=within(list).getByText('Turnierkasse').closest('li');
  assert.ok(within(turnierRow).getByText('Offen'));
  assert.ok(within(turnierRow).getByText(euro(1500)));
  assert.equal(within(turnierRow).queryByText(/2027/),null,'ohne Faelligkeit bleibt die Zeile ohne Datum');
  assert.equal(within(list).queryByText('Trainingslager'),null,'bezahlte Charge ist ausgeblendet');
  assert.equal(within(list).queryByText('Hallenturnier'),null,'befreite Charge ist ausgeblendet');

  // Kein Bezahl-Knopf und kein Schuldenbegleichen.
  assert.equal(within(panel).queryByRole('button',{name:/bezahl|begleich/i}),null);
  assert.equal(screen.queryByText('Schulden begleichen'),null);
  assert.equal(screen.queryByText(/Bezahlen/i),null);

  // Ein erneutes Oeffnen nutzt die geladenen Daten und fragt nicht noch einmal ab.
  fireEvent.click(screen.getByRole('tab',{name:'Beiträge'}));
  await screen.findByText('Jahresbeitrag');
  fireEvent.click(screen.getByRole('tab',{name:'Meine Kasse'}));
  await within(document.getElementById('cash-panel-mine')).findByText('Saisonbeitrag');
  await new Promise(resolve=>setTimeout(resolve,30));
  assert.equal(state.requests.filter(request=>request.path==='/api/cash/mine').length,1);
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('der Schalter Nur offene anzeigen blendet bezahlte und befreite Posten ein und aus',async()=>{
 backend();
 try{
  mount({user:{name:'Max Muster'}});
  await openOverview();
  const panel=await openMine();
  const toggle=within(panel).getByRole('switch',{name:'Nur offene anzeigen'});
  await within(panel).findByText('Saisonbeitrag');
  assert.equal(within(panel).queryByText('Trainingslager'),null);
  assert.equal(within(panel).queryByText('Hallenturnier'),null);

  fireEvent.click(toggle);
  await waitFor(()=>assert.equal(toggle.getAttribute('aria-checked'),'false'));
  const paidRow=await within(panel).findByText('Trainingslager');
  const paidItem=paidRow.closest('li');
  assert.ok(within(paidItem).getByText('Bezahlt'));
  assert.ok(within(paidItem).getByText('20.12.2026'),'bezahlte Charge zeigt das Bezahldatum');
  assert.equal(within(paidItem).queryByText('01.11.2026'),null,'Faelligkeit wird bei bezahlter Charge nicht gezeigt');
  assert.ok(within(paidItem).getByText(euro(1000)));
  const waivedItem=within(panel).getByText('Hallenturnier').closest('li');
  assert.ok(within(waivedItem).getByText('Befreit'));
  assert.ok(within(waivedItem).getByText(euro(500)));
  assert.ok(within(panel).getByText('Saisonbeitrag'));
  assert.ok(within(panel).getByText('Turnierkasse'));

  fireEvent.click(toggle);
  await waitFor(()=>assert.equal(toggle.getAttribute('aria-checked'),'true'));
  await waitFor(()=>assert.equal(within(panel).queryByText('Trainingslager'),null));
  await waitFor(()=>assert.equal(within(panel).queryByText('Hallenturnier'),null));
  assert.ok(within(panel).getByText('Saisonbeitrag'));
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('ohne offene Posten zeigt Meine Kasse Keine offenen Posten und der Schalter blendet bezahlte ein',async()=>{
 backend({mine:[{feeId:'44444444-4444-4444-8444-444444444453',title:'Trainingslager',teamName:'C-Jugend',season:'2026/27',amountCents:1000,dueOn:'2026-11-01',status:'paid',paidOn:'2026-12-20',updatedAt:'2026-12-20T10:00:00.000Z'}]});
 try{
  mount({user:{name:'Max Muster'}});
  await openOverview();
  const panel=await openMine();
  await within(panel).findByText('Keine offenen Posten.');
  assert.ok(within(panel).getByText(euroOpen(0)));
  assert.equal(within(panel).queryByText('Trainingslager'),null);

  fireEvent.click(within(panel).getByRole('switch',{name:'Nur offene anzeigen'}));
  await within(panel).findByText('Trainingslager');
  assert.equal(within(panel).queryByText('Keine offenen Posten.'),null);
  assert.equal(within(panel).queryByText('Keine Beiträge oder Strafen.'),null);
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('ohne Namen und ohne eigene Posten zeigt Meine Kasse den Namen Meine Kasse und Keine Beitraege oder Strafen',async()=>{
 backend({mine:[]});
 try{
  mount();
  await openOverview();
  const panel=await openMine();
  await within(panel).findByText('Keine offenen Posten.');
  assert.ok(within(panel).getByRole('heading',{name:'Meine Kasse'}));
  assert.ok(within(panel).getByText(euroOpen(0)));

  fireEvent.click(within(panel).getByRole('switch',{name:'Nur offene anzeigen'}));
  await within(panel).findByText('Keine Beiträge oder Strafen.');
  assert.equal(within(panel).queryByText('Keine offenen Posten.'),null);
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('Meine Kasse zeigt eigene Strafen mit Kennzeichnung Strafe und rechnet offene Strafen in den offenen Betrag ein',async()=>{
 const penalties=[
  {id:penaltyId1,title:'Falscher Ball',teamName:'C-Jugend',amountCents:300,status:'open',paidOn:null,createdAt:'2027-01-02T10:00:00.000Z'},
  {id:penaltyId2,title:'Zu spät',teamName:'C-Jugend',amountCents:500,status:'paid',paidOn:'2027-01-03',createdAt:'2027-01-01T10:00:00.000Z'},
  {id:penaltyId3,title:'Handy',teamName:'C-Jugend',amountCents:1000,status:'waived',paidOn:null,createdAt:'2026-12-30T10:00:00.000Z'},
 ];
 backend({mine:{charges:seedMine(),penalties}});
 try{
  mount({user:{name:'Max Muster'}});
  await openOverview();
  const panel=await openMine();
  // Offen: 25,00 + 15,00 Beitraege plus 3,00 Strafe = 43,00.
  await within(panel).findByText(euroOpen(4300));
  const list=await within(panel).findByRole('list',{name:'Meine Beiträge'});
  const openRows=within(list).getAllByRole('listitem');
  assert.equal(openRows.length,3);
  const penaltyRow=within(list).getByText('Falscher Ball').closest('li');
  assert.ok(within(penaltyRow).getByText('Strafe'));
  assert.ok(penaltyRow.textContent.indexOf('Strafe')<penaltyRow.textContent.indexOf('Falscher Ball'),'Kennzeichnung steht vor dem Titel');
  assert.ok(within(penaltyRow).getByText('Offen'));
  assert.ok(within(penaltyRow).getByText(euro(300)));
  assert.ok(within(penaltyRow).getByText('02.01.2027'));
  assert.equal(within(list).queryByText('Zu spät'),null,'bezahlte Strafe ist ausgeblendet');
  assert.equal(within(list).queryByText('Handy'),null,'befreite Strafe ist ausgeblendet');

  fireEvent.click(within(panel).getByRole('switch',{name:'Nur offene anzeigen'}));
  await waitFor(()=>assert.equal(within(panel).getByRole('switch',{name:'Nur offene anzeigen'}).getAttribute('aria-checked'),'false'));
  const paidRow=within(list).getByText('Zu spät').closest('li');
  assert.ok(within(paidRow).getByText('Strafe'));
  assert.ok(within(paidRow).getByText('Bezahlt'));
  assert.ok(within(paidRow).getByText('03.01.2027'));
  assert.ok(within(paidRow).getByText(euro(500)));
  const waivedRow=within(list).getByText('Handy').closest('li');
  assert.ok(within(waivedRow).getByText('Strafe'));
  assert.ok(within(waivedRow).getByText('Befreit'));
  assert.ok(within(waivedRow).getByText(euro(1000)));
  assert.ok(within(list).getByText('Saisonbeitrag'));
  assert.ok(within(list).getByText('Trainingslager'));
  assert.ok(within(list).getByText('Hallenturnier'));
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('Meine Kasse zeigt den Leerzustand auch mit Strafen und blendet offene Strafen beim Schalter aus',async()=>{
 const penalties=[
  {id:penaltyId2,title:'Zu spät',teamName:'C-Jugend',amountCents:500,status:'paid',paidOn:'2027-01-03',createdAt:'2027-01-01T10:00:00.000Z'},
 ];
 backend({mine:{charges:[],penalties}});
 try{
  mount({user:{name:'Max Muster'}});
  await openOverview();
  const panel=await openMine();
  await within(panel).findByText('Keine offenen Posten.');
  assert.ok(within(panel).getByText(euroOpen(0)));
  assert.equal(within(panel).queryByText('Zu spät'),null);
  fireEvent.click(within(panel).getByRole('switch',{name:'Nur offene anzeigen'}));
  await within(panel).findByText('Zu spät');
  assert.equal(within(panel).queryByText('Keine offenen Posten.'),null);
  assert.equal(within(panel).queryByText('Keine Beiträge oder Strafen.'),null);
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('das Stand-Datum beruecksichtigt bezahlte Strafen',async()=>{
 const overview=seedPenaltyOverview();
 overview.penalties[1]={...overview.penalties[1],paidOn:'2027-01-05'};
 backend({overview});
 try{
  mount();
  await screen.findByText('Kassenstand');
  await screen.findByText(euro(3600));
  assert.ok(screen.getByText('Stand: 05.01.2027'));
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('ein Ladefehler von Meine Kasse zeigt die Meldung und laedt per Knopf erneut',async()=>{
 let attempts=0;
 const state=backend({fail:{status:500,error:'Die eigenen Beiträge konnten nicht geladen werden.',match:(method,path)=>{
  if(method!=='GET'||path!=='/api/cash/mine')return false;
  attempts+=1;
  return attempts===1;
 }}});
 try{
  mount({user:{name:'Max Muster'}});
  await openOverview();
  const panel=await openMine();
  const alert=await within(panel).findByRole('alert');
  assert.equal(alert.textContent,'Die eigenen Beiträge konnten nicht geladen werden.');
  fireEvent.click(within(panel).getByRole('button',{name:'Erneut versuchen'}));
  await within(panel).findByText('Saisonbeitrag');
  assert.equal(state.requests.filter(request=>request.path==='/api/cash/mine').length,2);
  assert.equal(within(panel).queryByRole('alert'),null);
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

async function openPenalties(){
 fireEvent.click(screen.getByRole('tab',{name:'Strafen'}));
 await screen.findByRole('tabpanel');
 const panel=document.getElementById('cash-panel-strafen');
 assert.ok(panel,'Panel Strafen vorhanden');
 return panel;
}

test('der Reiter Strafen steht zwischen Beitraegen und Ein-/Ausgaben und zeigt Kennzahlen, Knoepfe und Leerzustand',async()=>{
 backend();
 try{
  mount();
  await openOverview();
  const panel=await openPenalties();
  assert.equal(panel.getAttribute('role'),'tabpanel');
  assert.equal(panel.getAttribute('aria-labelledby'),'cash-tab-strafen');
  assert.ok(within(panel).getByRole('heading',{name:'Strafen'}));
  const metrics=within(panel).getByRole('group',{name:'Kennzahlen Strafen'});
  assert.ok(within(metrics).getByText('Offene Strafen'));
  assert.equal(within(metrics).getByText(euro(0)).textContent,formatEuro(0));
  assert.ok(within(metrics).getByText('Bezahlt'));
  assert.equal(within(metrics).getByText('0/0').textContent,'0/0');
  assert.ok(within(panel).getByRole('button',{name:'Strafe vergeben'}));
  assert.ok(within(panel).getByRole('button',{name:'Strafenkatalog'}));
  await within(panel).findByText('Noch keine Strafen.');
  // Die Kassenstand-Zeile nennt Strafen bezahlt auch ohne bezahlte Strafen.
  const standLine=screen.getByText(/Strafen bezahlt/).textContent;
  assert.ok(standLine.startsWith('Strafen bezahlt '+formatEuro(0)),standLine);
  assert.match(standLine,/· Beiträge bezahlt/);
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('der Reiter Strafen zeigt Kennzahlen, Strafen mit Spieler, Titel, Betrag, Status und Notiz und rechnet bezahlte Strafen ein',async()=>{
 backend({overview:seedPenaltyOverview()});
 try{
  mount();
  // Stand: 25,00 Beitraege + 5,00 Strafen + 10,00 Einnahmen - 4,00 Ausgaben = 36,00.
  await screen.findByText(euro(3600));
  const standLine=screen.getByText(/Strafen bezahlt/).textContent;
  assert.ok(standLine.includes('Strafen bezahlt '+formatEuro(500)),standLine);
  const panel=await openPenalties();
  const metrics=within(panel).getByRole('group',{name:'Kennzahlen Strafen'});
  assert.equal(within(metrics).getByText(euro(300)).textContent,formatEuro(300));
  assert.equal(within(metrics).getByText('2/3').textContent,'2/3');
  const list=within(panel).getByRole('list',{name:'Strafen'});
  const items=within(list).getAllByRole('listitem');
  assert.equal(items.length,3);
  const first=items[0];
  assert.ok(within(first).getByText('Max Muster'));
  assert.ok(within(first).getByText('Falscher Ball'));
  assert.ok(within(first).getByText(euro(300)));
  const select=within(first).getByRole('group',{name:'Status für Max Muster bei Falscher Ball'});
  assert.deepEqual(within(select).getAllByRole('button').map(button=>button.textContent),['Offen','Bezahlt','Befreit']);
  assert.equal(within(select).getByRole('button',{name:'Offen'}).getAttribute('aria-pressed'),'true');
  assert.ok(within(first).getByRole('button',{name:'Notiz für Max Muster bei Falscher Ball bearbeiten'}));
  assert.ok(within(first).getByRole('button',{name:'Falscher Ball für Max Muster löschen'}));
  const second=items[1];
  assert.ok(within(second).getByText('Lena Beispiel'));
  assert.equal(within(within(second).getByRole('group',{name:'Status für Lena Beispiel bei Zu spät'})).getByRole('button',{name:'Bezahlt'}).getAttribute('aria-pressed'),'true');
  assert.ok(within(second).getByRole('button',{name:'Notiz für Lena Beispiel bei Zu spät bearbeiten'}));
  assert.ok(within(second).getByText('Bezahlt am 30.12.2026'));
  assert.ok(within(second).getByText(euro(500)));
  const third=items[2];
  assert.ok(within(third).getByText('Tom Frei'));
  assert.equal(within(within(third).getByRole('group',{name:'Status für Tom Frei bei Handy'})).getByRole('button',{name:'Befreit'}).getAttribute('aria-pressed'),'true');
  assert.ok(within(third).getByText(euro(1000)));
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('ein Statuswechsel einer Strafe sendet PATCH mit Kennung, Status, Zahldatum und Notiz',async()=>{
 const state=backend({overview:seedPenaltyOverview()});
 try{
  mount();
  await openPenaltyOverview();
  const panel=await openPenalties();
  const row=()=>within(panel).getByRole('list',{name:'Strafen'}).querySelectorAll('li')[0];
  const status=()=>within(row()).getByRole('group',{name:'Status für Max Muster bei Falscher Ball'});
  fireEvent.click(within(status()).getByRole('button',{name:'Bezahlt'}));
  await waitFor(()=>assert.equal(state.writes.length,1));
  assert.equal(state.writes[0].method,'PATCH');
  assert.equal(state.writes[0].path,'/api/cash/penalties');
  assert.deepEqual(state.writes[0].body,{id:penaltyId1,status:'paid',paidOn:today,note:''});
  await waitFor(()=>assert.equal(within(status()).getByRole('button',{name:'Bezahlt'}).getAttribute('aria-pressed'),'true'));
  await waitFor(()=>assert.ok(within(row()).getByText('Bezahlt am '+formatDateGerman(today))));
  // Kennzahlen: keine offene Strafe mehr, alle drei erledigt.
  await waitFor(()=>assert.equal(within(within(panel).getByRole('group',{name:'Kennzahlen Strafen'})).getByText('3/3').textContent,'3/3'));

  fireEvent.click(within(status()).getByRole('button',{name:'Befreit'}));
  await waitFor(()=>assert.equal(state.writes.length,2));
  assert.deepEqual(state.writes[1].body,{id:penaltyId1,status:'waived',paidOn:null,note:''});
  await waitFor(()=>assert.equal(within(status()).getByRole('button',{name:'Befreit'}).getAttribute('aria-pressed'),'true'));

  fireEvent.click(within(status()).getByRole('button',{name:'Offen'}));
  await waitFor(()=>assert.equal(state.writes.length,3));
  assert.deepEqual(state.writes[2].body,{id:penaltyId1,status:'open',paidOn:null,note:''});
  await waitFor(()=>assert.equal(within(status()).getByRole('button',{name:'Offen'}).getAttribute('aria-pressed'),'true'));
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('die Notiz einer Strafe oeffnet einen Dialog und speichert per PATCH mit Status und Zahldatum',async()=>{
 const state=backend({overview:seedPenaltyOverview()});
 try{
  mount();
  await openPenaltyOverview();
  const panel=await openPenalties();
  const findRow=title=>[...within(panel).getByRole('list',{name:'Strafen'}).querySelectorAll('li')].find(item=>item.textContent.includes(title));
  const rowAt=title=>findRow(title);
  const openNote=title=>{
   const row=rowAt(title);
   const label=title==='Falscher Ball'?'Notiz für Max Muster bei Falscher Ball bearbeiten':'Notiz für Lena Beispiel bei Zu spät bearbeiten';
   const button=within(row).getByRole('button',{name:label});
   assert.match(button.className,TOUCH);
   fireEvent.click(button);
  };

  openNote('Falscher Ball');
  const dialog=await screen.findByRole('dialog',{name:'Notiz'});
  const field=within(dialog).getByLabelText('Notiz');
  assert.equal(field.value,'');
  fireEvent.change(field,{target:{value:'  Klärt sich morgen  '}});
  fireEvent.click(within(dialog).getByRole('button',{name:'Speichern'}));
  await waitFor(()=>assert.equal(state.writes.length,1));
  assert.equal(state.writes[0].method,'PATCH');
  assert.equal(state.writes[0].path,'/api/cash/penalties');
  assert.deepEqual(state.writes[0].body,{id:penaltyId1,status:'open',paidOn:null,note:'Klärt sich morgen'});
  await waitFor(()=>assert.equal(screen.queryByRole('dialog',{name:'Notiz'}),null));
  await waitFor(()=>assert.equal(state.overview.penalties.find(penalty=>penalty.id===penaltyId1).note,'Klärt sich morgen'));
  assert.ok(within(rowAt('Falscher Ball')).getByRole('button',{name:'Notiz für Max Muster bei Falscher Ball bearbeiten'}).querySelector('span[aria-hidden="true"]'));

  // Bezahlte Strafe: Dialog zeigt die Notiz, Abbrechen sendet nichts, Speichern behaelt Status und Zahldatum.
  openNote('Zu spät');
  const paidDialog=await screen.findByRole('dialog',{name:'Notiz'});
  assert.equal(within(paidDialog).getByLabelText('Notiz').value,'Bar');
  fireEvent.change(within(paidDialog).getByLabelText('Notiz'),{target:{value:'Zwischenstand'}});
  fireEvent.click(within(paidDialog).getByRole('button',{name:'Abbrechen'}));
  await waitFor(()=>assert.equal(screen.queryByRole('dialog',{name:'Notiz'}),null));
  await new Promise(resolve=>setTimeout(resolve,30));
  assert.equal(state.writes.length,1);

  openNote('Zu spät');
  const paidEdit=await screen.findByRole('dialog',{name:'Notiz'});
  assert.equal(within(paidEdit).getByLabelText('Notiz').value,'Bar');
  fireEvent.change(within(paidEdit).getByLabelText('Notiz'),{target:{value:'Quittung da'}});
  fireEvent.click(within(paidEdit).getByRole('button',{name:'Speichern'}));
  await waitFor(()=>assert.equal(state.writes.length,2));
  assert.deepEqual(state.writes[1].body,{id:penaltyId2,status:'paid',paidOn:'2026-12-30',note:'Quittung da'});
  await waitFor(()=>assert.equal(screen.queryByRole('dialog',{name:'Notiz'}),null));
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('das Loeschen einer Strafe fragt nach und sendet DELETE mit der Kennung',async()=>{
 const state=backend({overview:seedPenaltyOverview()});
 const previous=globalThis.confirm;
 const asks=[];
 let answer=true;
 globalThis.confirm=message=>{asks.push(message);return answer};
 try{
  mount();
  await openPenaltyOverview();
  const panel=await openPenalties();
  fireEvent.click(within(panel).getByRole('button',{name:'Falscher Ball für Max Muster löschen'}));
  await waitFor(()=>assert.deepEqual(asks,['Strafe löschen?']));
  await waitFor(()=>assert.equal(state.writes.length,1));
  assert.equal(state.writes[0].method,'DELETE');
  assert.equal(state.writes[0].path,'/api/cash/penalties');
  assert.equal(state.writes[0].id,penaltyId1);
  await screen.findByText('Strafe gelöscht.');
  await waitFor(()=>assert.equal(within(panel).queryByText('Falscher Ball'),null));
  assert.ok(within(panel).getByText('Zu spät'));
  const metrics=within(panel).getByRole('group',{name:'Kennzahlen Strafen'});
  await waitFor(()=>assert.equal(within(metrics).getByText('2/2').textContent,'2/2'));

  answer=false;
  fireEvent.click(within(panel).getByRole('button',{name:'Zu spät für Lena Beispiel löschen'}));
  await waitFor(()=>assert.deepEqual(asks,['Strafe löschen?','Strafe löschen?']));
  await new Promise(resolve=>setTimeout(resolve,30));
  assert.equal(state.writes.length,1);
  assert.ok(within(panel).getByText('Zu spät'));
 }finally{globalThis.confirm=previous;cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('Strafe vergeben legt ohne Katalog eine freie Strafe fuer den gewaehlten Spieler an',async()=>{
 const state=backend({overview:seedPenaltyOverview()});
 try{
  mount();
  await openPenaltyOverview();
  const panel=await openPenalties();
  fireEvent.click(within(panel).getByRole('button',{name:'Strafe vergeben'}));
  const dialog=await screen.findByRole('dialog',{name:'Strafe vergeben'});
  const catalogSelect=within(dialog).getByLabelText('Katalog');
  assert.deepEqual([...catalogSelect.options].map(option=>option.textContent),
   ['Ohne Katalog',`Falscher Ball (${formatEuro(300)})`,`Zu spät (${formatEuro(500)})`]);
  assert.equal(catalogSelect.value,'');
  const players=within(dialog).getByLabelText('Spieler');
  assert.deepEqual([...players.options].map(option=>option.textContent),['Lena Beispiel','Max Muster']);
  assert.equal(players.value,userLena);

  fireEvent.click(within(dialog).getByRole('button',{name:'Speichern'}));
  await within(dialog).findByText(TITLE_MESSAGE);
  assert.equal(state.writes.length,0);
  fireEvent.change(within(dialog).getByLabelText('Titel'),{target:{value:'Handy vergessen'}});
  fireEvent.change(within(dialog).getByLabelText('Betrag in Euro'),{target:{value:'zwölf'}});
  fireEvent.click(within(dialog).getByRole('button',{name:'Speichern'}));
  await within(dialog).findByText(AMOUNT_MESSAGE);
  assert.equal(state.writes.length,0);

  fireEvent.change(within(dialog).getByLabelText('Betrag in Euro'),{target:{value:'12,50'}});
  fireEvent.change(within(dialog).getByLabelText('Spieler'),{target:{value:userMax}});
  fireEvent.click(within(dialog).getByRole('button',{name:'Speichern'}));
  await waitFor(()=>assert.equal(state.writes.length,1));
  assert.equal(state.writes[0].method,'POST');
  assert.equal(state.writes[0].path,'/api/cash/penalties');
  assert.deepEqual(state.writes[0].body,{teamId:teamA,userId:userMax,title:'Handy vergessen',amountCents:1250});
  assert.equal('catalogId' in state.writes[0].body,false);
  await screen.findByText('Strafe vergeben.');
  await waitFor(()=>assert.equal(screen.queryByRole('dialog',{name:'Strafe vergeben'}),null));
  await waitFor(()=>assert.ok(within(panel).getByText('Handy vergessen')));
  const newRow=within(panel).getByRole('list',{name:'Strafen'}).querySelectorAll('li')[0];
  assert.ok(within(newRow).getByText('Max Muster'));
  assert.ok(within(newRow).getByText(euro(1250)));
  const metrics=within(panel).getByRole('group',{name:'Kennzahlen Strafen'});
  await waitFor(()=>assert.equal(within(metrics).getByText(euro(1550)).textContent,formatEuro(1550)));
  assert.equal(within(metrics).getByText('2/4').textContent,'2/4');
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('Strafe vergeben uebernimmt Katalogeintraege in Titel und Betrag und sendet die Katalog-Kennung mit',async()=>{
 const state=backend({overview:seedPenaltyOverview()});
 try{
  mount();
  await openPenaltyOverview();
  const panel=await openPenalties();
  fireEvent.click(within(panel).getByRole('button',{name:'Strafe vergeben'}));
  const dialog=await screen.findByRole('dialog',{name:'Strafe vergeben'});
  fireEvent.change(within(dialog).getByLabelText('Katalog'),{target:{value:catalogId2}});
  await waitFor(()=>assert.equal(within(dialog).getByLabelText('Titel').value,'Zu spät'));
  assert.equal(within(dialog).getByLabelText('Betrag in Euro').value,'5,00');
  // Eigener Titel hat Vorrang vor dem Katalogeintrag.
  fireEvent.change(within(dialog).getByLabelText('Titel'),{target:{value:'Zu spät zur Abfahrt'}});
  fireEvent.change(within(dialog).getByLabelText('Spieler'),{target:{value:userMax}});
  fireEvent.click(within(dialog).getByRole('button',{name:'Speichern'}));
  await waitFor(()=>assert.equal(state.writes.length,1));
  assert.equal(state.writes[0].method,'POST');
  assert.equal(state.writes[0].path,'/api/cash/penalties');
  assert.deepEqual(state.writes[0].body,{teamId:teamA,userId:userMax,title:'Zu spät zur Abfahrt',amountCents:500,catalogId:catalogId2});
  await waitFor(()=>assert.equal(screen.queryByRole('dialog',{name:'Strafe vergeben'}),null));
  await waitFor(()=>assert.ok(within(panel).getByText('Zu spät zur Abfahrt')));
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('eine Mannschaft ohne Beitraege kann eine Strafe vergeben und der Spieler-Select zeigt die Kaderliste',async()=>{
 const overview={
  ...seedOverview(),
  fees:[],entries:[],
  players:[
   {userId:userTom,name:'Tom Frei'},
   {userId:userMax,name:'Max Muster'},
   {userId:userLena,name:'Lena Beispiel'},
  ],
 };
 const state=backend({overview});
 try{
  mount();
  await screen.findByLabelText('Mannschaft');
  await screen.findByText('Noch keine Beiträge.');
  const panel=await openPenalties();
  fireEvent.click(within(panel).getByRole('button',{name:'Strafe vergeben'}));
  const dialog=await screen.findByRole('dialog',{name:'Strafe vergeben'});
  const players=within(dialog).getByLabelText('Spieler');
  assert.deepEqual([...players.options].map(option=>option.textContent),['Lena Beispiel','Max Muster','Tom Frei']);
  assert.equal(players.value,userLena);
  fireEvent.change(within(dialog).getByLabelText('Titel'),{target:{value:'Handy vergessen'}});
  fireEvent.change(within(dialog).getByLabelText('Betrag in Euro'),{target:{value:'12,50'}});
  fireEvent.change(within(dialog).getByLabelText('Spieler'),{target:{value:userTom}});
  fireEvent.click(within(dialog).getByRole('button',{name:'Speichern'}));
  await waitFor(()=>assert.equal(state.writes.length,1));
  assert.equal(state.writes[0].method,'POST');
  assert.equal(state.writes[0].path,'/api/cash/penalties');
  assert.deepEqual(state.writes[0].body,{teamId:teamA,userId:userTom,title:'Handy vergessen',amountCents:1250});
  await waitFor(()=>assert.equal(screen.queryByRole('dialog',{name:'Strafe vergeben'}),null));
  await waitFor(()=>assert.ok(within(panel).getByText('Handy vergessen')));
  const newRow=within(panel).getByRole('list',{name:'Strafen'}).querySelectorAll('li')[0];
  assert.ok(within(newRow).getByText('Tom Frei'));
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('ein Fehler beim Vergeben einer Strafe bleibt im Dialog sichtbar',async()=>{
 const state=backend({overview:seedPenaltyOverview(),fail:{match:(method,path)=>method==='POST'&&path==='/api/cash/penalties',status:500,error:'Strafe konnte nicht gespeichert werden.'}});
 try{
  mount();
  await openPenaltyOverview();
  const panel=await openPenalties();
  fireEvent.click(within(panel).getByRole('button',{name:'Strafe vergeben'}));
  const dialog=await screen.findByRole('dialog',{name:'Strafe vergeben'});
  fireEvent.change(within(dialog).getByLabelText('Titel'),{target:{value:'Handy vergessen'}});
  fireEvent.change(within(dialog).getByLabelText('Betrag in Euro'),{target:{value:'12,50'}});
  fireEvent.click(within(dialog).getByRole('button',{name:'Speichern'}));
  const alert=await within(dialog).findByRole('alert');
  assert.equal(alert.textContent,'Strafe konnte nicht gespeichert werden.');
  assert.ok(screen.getByRole('dialog',{name:'Strafe vergeben'}));
  assert.equal(state.writes.length,0);
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('der Strafenkatalog zeigt den Leerzustand und legt einen neuen Eintrag an',async()=>{
 const state=backend();
 try{
  mount();
  await openOverview();
  const panel=await openPenalties();
  fireEvent.click(within(panel).getByRole('button',{name:'Strafenkatalog'}));
  const dialog=await screen.findByRole('dialog',{name:'Strafenkatalog'});
  await within(dialog).findByText('Der Strafenkatalog ist leer.');
  assert.ok(within(dialog).getByText('Neuer Eintrag'));
  fireEvent.click(within(dialog).getByRole('button',{name:'Speichern'}));
  await within(dialog).findByText(TITLE_MESSAGE);
  assert.equal(state.writes.length,0);
  fireEvent.change(within(dialog).getByLabelText('Titel'),{target:{value:'Zu spät'}});
  fireEvent.change(within(dialog).getByLabelText('Betrag in Euro'),{target:{value:'0'}});
  fireEvent.click(within(dialog).getByRole('button',{name:'Speichern'}));
  await within(dialog).findByText(AMOUNT_MESSAGE);
  assert.equal(state.writes.length,0);
  fireEvent.change(within(dialog).getByLabelText('Betrag in Euro'),{target:{value:'5'}});
  fireEvent.click(within(dialog).getByRole('button',{name:'Speichern'}));
  await waitFor(()=>assert.equal(state.writes.length,1));
  assert.equal(state.writes[0].method,'POST');
  assert.equal(state.writes[0].path,'/api/cash/penalty-catalog');
  assert.deepEqual(state.writes[0].body,{teamId:teamA,title:'Zu spät',amountCents:500});
  await screen.findByText('Katalogeintrag angelegt.');
  const list=await within(dialog).findByRole('list',{name:'Strafenkatalog'});
  assert.ok(within(list).getByText('Zu spät'));
  assert.ok(within(list).getByText(euro(500)));
  assert.equal(within(dialog).queryByText('Der Strafenkatalog ist leer.'),null);
  assert.equal(within(dialog).getByLabelText('Titel').value,'');
  assert.equal(within(dialog).getByLabelText('Betrag in Euro').value,'');
  fireEvent.click(within(dialog).getByRole('button',{name:'Fertig'}));
  await waitFor(()=>assert.equal(screen.queryByRole('dialog',{name:'Strafenkatalog'}),null));
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('Katalogeintraege lassen sich bearbeiten und nach Rueckfrage loeschen',async()=>{
 const state=backend({overview:seedPenaltyOverview()});
 const previous=globalThis.confirm;
 const asks=[];
 let answer=true;
 globalThis.confirm=message=>{asks.push(message);return answer};
 try{
  mount();
  await openPenaltyOverview();
  const panel=await openPenalties();
  fireEvent.click(within(panel).getByRole('button',{name:'Strafenkatalog'}));
  const dialog=await screen.findByRole('dialog',{name:'Strafenkatalog'});
  const listName='Strafenkatalog';
  const rows=()=>within(within(dialog).getByRole('list',{name:listName})).getAllByRole('listitem');
  assert.deepEqual(rows().map(item=>within(item).getByText(/Falscher Ball|Zu spät/).textContent),['Falscher Ball','Zu spät']);
  assert.ok(within(rows()[0]).getByText(euro(300)));
  assert.ok(within(rows()[1]).getByText(euro(500)));
  assert.ok(within(dialog).getByRole('button',{name:'Zu spät bearbeiten'}));
  assert.ok(within(dialog).getByRole('button',{name:'Zu spät löschen'}));

  fireEvent.click(within(dialog).getByRole('button',{name:'Zu spät bearbeiten'}));
  await within(dialog).findByText('Eintrag bearbeiten');
  assert.equal(within(dialog).getByLabelText('Titel').value,'Zu spät');
  assert.equal(within(dialog).getByLabelText('Betrag in Euro').value,'5,00');
  fireEvent.change(within(dialog).getByLabelText('Titel'),{target:{value:'Zu spät zum Training'}});
  fireEvent.change(within(dialog).getByLabelText('Betrag in Euro'),{target:{value:'6,50'}});
  fireEvent.click(within(dialog).getByRole('button',{name:'Speichern'}));
  await waitFor(()=>assert.equal(state.writes.length,1));
  assert.equal(state.writes[0].method,'PATCH');
  assert.equal(state.writes[0].path,'/api/cash/penalty-catalog');
  assert.deepEqual(state.writes[0].body,{id:catalogId2,title:'Zu spät zum Training',amountCents:650});
  await screen.findByText('Katalogeintrag gespeichert.');
  await waitFor(()=>assert.ok(within(within(dialog).getByRole('list',{name:listName})).getByText('Zu spät zum Training')));
  assert.ok(within(dialog).getByText('Neuer Eintrag'));
  assert.equal(within(dialog).getByLabelText('Titel').value,'');

  // Bearbeiten abbrechen verwirft die Eingaben.
  fireEvent.click(within(dialog).getByRole('button',{name:'Falscher Ball bearbeiten'}));
  await within(dialog).findByText('Eintrag bearbeiten');
  assert.equal(within(dialog).getByLabelText('Titel').value,'Falscher Ball');
  fireEvent.click(within(dialog).getByRole('button',{name:'Abbrechen'}));
  await within(dialog).findByText('Neuer Eintrag');
  assert.equal(within(dialog).getByLabelText('Titel').value,'');
  assert.equal(within(dialog).getByLabelText('Betrag in Euro').value,'');

  fireEvent.click(within(dialog).getByRole('button',{name:'Falscher Ball löschen'}));
  await waitFor(()=>assert.deepEqual(asks,['Katalogeintrag löschen?']));
  await waitFor(()=>assert.equal(state.writes.length,2));
  assert.equal(state.writes[1].method,'DELETE');
  assert.equal(state.writes[1].path,'/api/cash/penalty-catalog');
  assert.equal(state.writes[1].id,catalogId1);
  await screen.findByText('Katalogeintrag gelöscht.');
  await waitFor(()=>assert.equal(within(dialog).queryByText('Falscher Ball'),null));

  answer=false;
  fireEvent.click(within(dialog).getByRole('button',{name:'Zu spät zum Training löschen'}));
  await waitFor(()=>assert.deepEqual(asks,['Katalogeintrag löschen?','Katalogeintrag löschen?']));
  await new Promise(resolve=>setTimeout(resolve,30));
  assert.equal(state.writes.length,2);
  assert.ok(within(within(dialog).getByRole('list',{name:listName})).getByText('Zu spät zum Training'));
 }finally{globalThis.confirm=previous;cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('eine Strafe laesst sich bearbeiten, sendet PATCH mit Spieler, Titel und Betrag und laedt die Liste neu',async()=>{
 const state=backend({overview:seedPenaltyOverview()});
 try{
  mount();
  await openPenaltyOverview();
  const panel=await openPenalties();
  const rows=()=>within(panel).getByRole('list',{name:'Strafen'}).querySelectorAll('li');
  assert.ok(within(rows()[0]).getByRole('button',{name:'Strafe für Max Muster bearbeiten'}));
  fireEvent.click(within(rows()[0]).getByRole('button',{name:'Strafe für Max Muster bearbeiten'}));
  const dialog=await screen.findByRole('dialog',{name:'Strafe bearbeiten'});
  assert.equal(within(dialog).queryByLabelText('Katalog'),null,'Bearbeiten zeigt keinen Katalog-Select');
  const players=within(dialog).getByLabelText('Spieler');
  assert.deepEqual([...players.options].map(option=>option.textContent),['Lena Beispiel','Max Muster']);
  assert.equal(players.value,userMax);
  assert.equal(within(dialog).getByLabelText('Titel').value,'Falscher Ball');
  assert.equal(within(dialog).getByLabelText('Betrag in Euro').value,'3,00');

  fireEvent.change(players,{target:{value:userLena}});
  fireEvent.change(within(dialog).getByLabelText('Titel'),{target:{value:'Falscher Ball am Abend'}});
  fireEvent.change(within(dialog).getByLabelText('Betrag in Euro'),{target:{value:'4,50'}});
  fireEvent.click(within(dialog).getByRole('button',{name:'Speichern'}));
  await waitFor(()=>assert.equal(state.writes.length,1));
  assert.equal(state.writes[0].method,'PATCH');
  assert.equal(state.writes[0].path,'/api/cash/penalties');
  assert.deepEqual(state.writes[0].body,{
   id:penaltyId1,userId:userLena,title:'Falscher Ball am Abend',amountCents:450,note:'',status:'open',paidOn:null,
  });
  assert.equal('catalogId' in state.writes[0].body,false,'Katalogbindung bleibt erhalten');
  await waitFor(()=>assert.equal(screen.queryByRole('dialog',{name:'Strafe bearbeiten'}),null));
  await waitFor(()=>{
   const first=rows()[0];
   assert.ok(within(first).getByText('Lena Beispiel'));
   assert.ok(within(first).getByText('Falscher Ball am Abend'));
   assert.ok(within(first).getByText(euro(450)));
  });
  assert.equal(state.overview.penalties.find(penalty=>penalty.id===penaltyId1).catalogId,catalogId1);
  const metrics=within(panel).getByRole('group',{name:'Kennzahlen Strafen'});
  await waitFor(()=>assert.equal(within(metrics).getByText(euro(450)).textContent,formatEuro(450)));

  // Bezahlte Strafe behaelt Status und Zahldatum beim Bearbeiten.
  const paidRow=()=>[...rows()].find(item=>item.textContent.includes('Lena Beispiel')&&item.textContent.includes('Zu spät'));
  fireEvent.click(within(paidRow()).getByRole('button',{name:'Strafe für Lena Beispiel bearbeiten'}));
  const paidDialog=await screen.findByRole('dialog',{name:'Strafe bearbeiten'});
  assert.equal(within(paidDialog).getByLabelText('Titel').value,'Zu spät');
  assert.equal(within(paidDialog).getByLabelText('Betrag in Euro').value,'5,00');
  fireEvent.change(within(paidDialog).getByLabelText('Titel'),{target:{value:'Zu spät zum Training'}});
  fireEvent.click(within(paidDialog).getByRole('button',{name:'Speichern'}));
  await waitFor(()=>assert.equal(state.writes.length,2));
  assert.deepEqual(state.writes[1].body,{
   id:penaltyId2,userId:userLena,title:'Zu spät zum Training',amountCents:500,note:'Bar',status:'paid',paidOn:'2026-12-30',
  });
  await waitFor(()=>assert.equal(screen.queryByRole('dialog',{name:'Strafe bearbeiten'}),null));
  await waitFor(()=>{
   const row=paidRow();
   assert.ok(row);
   assert.ok(within(row).getByText('Zu spät zum Training'));
   assert.ok(within(row).getByText('Bezahlt am 30.12.2026'));
   assert.equal(within(within(row).getByRole('group',{name:'Status für Lena Beispiel bei Zu spät zum Training'})).getByRole('button',{name:'Bezahlt'}).getAttribute('aria-pressed'),'true');
  });
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('der Bearbeiten-Dialog enthaelt den aktuellen Spieler auch ohne Kaderliste und Abbrechen verwirft Eingaben',async()=>{
 const state=backend({overview:seedPenaltyOverview()});
 try{
  mount();
  await openPenaltyOverview();
  const panel=await openPenalties();
  const list=within(panel).getByRole('list',{name:'Strafen'});
  const row=[...list.querySelectorAll('li')].find(item=>item.textContent.includes('Handy'));
  assert.ok(row);
  fireEvent.click(within(row).getByRole('button',{name:'Strafe für Tom Frei bearbeiten'}));
  const dialog=await screen.findByRole('dialog',{name:'Strafe bearbeiten'});
  const players=within(dialog).getByLabelText('Spieler');
  assert.deepEqual([...players.options].map(option=>option.textContent),['Lena Beispiel','Max Muster','Tom Frei']);
  assert.equal(players.value,userTom);
  assert.equal(within(dialog).getByLabelText('Titel').value,'Handy');
  assert.equal(within(dialog).getByLabelText('Betrag in Euro').value,'10,00');
  fireEvent.change(within(dialog).getByLabelText('Titel'),{target:{value:'Handy neu'}});
  fireEvent.click(within(dialog).getByRole('button',{name:'Abbrechen'}));
  await waitFor(()=>assert.equal(screen.queryByRole('dialog',{name:'Strafe bearbeiten'}),null));
  await new Promise(resolve=>setTimeout(resolve,30));
  assert.equal(state.writes.length,0);
  assert.ok(within(panel).getByText('Handy'));
  assert.equal(within(panel).queryByText('Handy neu'),null);
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('die Statuswahl ist je Zeile eine Knopfgruppe aus Offen, Bezahlt und Befreit',async()=>{
 backend({overview:seedPenaltyOverview()});
 try{
  mount();
  await openPenaltyOverview();
  const chargeGroup=within(chargeRow('Lena Beispiel')).getByRole('group',{name:'Status für Lena Beispiel'});
  assert.match(chargeGroup.className,/\bflex-wrap\b/);
  assert.match(chargeGroup.className,/\bgap-1\.5\b/);
  assert.deepEqual(within(chargeGroup).getAllByRole('button').map(button=>button.textContent),['Offen','Bezahlt','Befreit']);
  for(const button of within(chargeGroup).getAllByRole('button')){
   assert.equal(button.getAttribute('type'),'button');
   assert.match(button.className,TOUCH,button.textContent);
  }
  assert.equal(within(chargeGroup).getByRole('button',{name:'Offen'}).getAttribute('aria-pressed'),'true');
  assert.equal(within(chargeGroup).getByRole('button',{name:'Offen'}).getAttribute('data-variant'),'default');
  assert.equal(within(chargeGroup).getByRole('button',{name:'Bezahlt'}).getAttribute('aria-pressed'),'false');
  assert.equal(within(chargeGroup).getByRole('button',{name:'Bezahlt'}).getAttribute('data-variant'),'outline');
  assert.equal(within(chargeGroup).getByRole('button',{name:'Befreit'}).getAttribute('data-variant'),'outline');
  const panel=await openPenalties();
  const row=within(panel).getByRole('list',{name:'Strafen'}).querySelectorAll('li')[0];
  const penaltyGroup=within(row).getByRole('group',{name:'Status für Max Muster bei Falscher Ball'});
  assert.match(penaltyGroup.className,/\bflex-wrap\b/);
  assert.deepEqual(within(penaltyGroup).getAllByRole('button').map(button=>button.textContent),['Offen','Bezahlt','Befreit']);
  assert.equal(within(penaltyGroup).getByRole('button',{name:'Offen'}).getAttribute('data-variant'),'default');
  assert.equal(within(penaltyGroup).getByRole('button',{name:'Befreit'}).getAttribute('data-variant'),'outline');
  for(const button of within(penaltyGroup).getAllByRole('button'))assert.match(button.className,TOUCH,button.textContent);
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});

test('Strafen-Reiter und Dialoge tragen die 44-Pixel-Klasse',async()=>{
 backend({overview:seedPenaltyOverview()});
 try{
  mount();
  await openPenaltyOverview();
  const tab=screen.getByRole('tab',{name:'Strafen'});
  assert.match(tab.className,TOUCH);
  const panel=await openPenalties();
  assert.match(within(panel).getByRole('button',{name:'Strafe vergeben'}).className,TOUCH);
  assert.match(within(panel).getByRole('button',{name:'Strafenkatalog'}).className,TOUCH);
  const row=within(panel).getByRole('list',{name:'Strafen'}).querySelectorAll('li')[0];
  const penaltyStatus=within(row).getByRole('group',{name:'Status für Max Muster bei Falscher Ball'});
  for(const status of ['Offen','Bezahlt','Befreit'])assert.match(within(penaltyStatus).getByRole('button',{name:status}).className,TOUCH,status);
  assert.match(within(row).getByRole('button',{name:'Notiz für Max Muster bei Falscher Ball bearbeiten'}).className,TOUCH);
  assert.match(within(row).getByRole('button',{name:'Falscher Ball für Max Muster löschen'}).className,TOUCH);
  assert.match(within(row).getByRole('button',{name:'Strafe für Max Muster bearbeiten'}).className,TOUCH);

  fireEvent.click(within(panel).getByRole('button',{name:'Strafe vergeben'}));
  const dialog=await screen.findByRole('dialog',{name:'Strafe vergeben'});
  for(const label of ['Katalog','Titel','Betrag in Euro','Spieler'])assert.match(within(dialog).getByLabelText(label).className,TOUCH,label);
  assert.match(within(dialog).getByRole('button',{name:'Speichern'}).className,TOUCH);
  assert.match(within(dialog).getByRole('button',{name:'Abbrechen'}).className,TOUCH);
  fireEvent.click(within(dialog).getByRole('button',{name:'Abbrechen'}));
  await waitFor(()=>assert.equal(screen.queryByRole('dialog',{name:'Strafe vergeben'}),null));

  fireEvent.click(within(panel).getByRole('button',{name:'Strafe für Max Muster bearbeiten'}));
  const editDialog=await screen.findByRole('dialog',{name:'Strafe bearbeiten'});
  for(const label of ['Spieler','Titel','Betrag in Euro'])assert.match(within(editDialog).getByLabelText(label).className,TOUCH,label);
  assert.match(within(editDialog).getByRole('button',{name:'Speichern'}).className,TOUCH);
  assert.match(within(editDialog).getByRole('button',{name:'Abbrechen'}).className,TOUCH);
  fireEvent.click(within(editDialog).getByRole('button',{name:'Abbrechen'}));
  await waitFor(()=>assert.equal(screen.queryByRole('dialog',{name:'Strafe bearbeiten'}),null));

  fireEvent.click(within(panel).getByRole('button',{name:'Strafenkatalog'}));
  const catalogDialog=await screen.findByRole('dialog',{name:'Strafenkatalog'});
  for(const label of ['Titel','Betrag in Euro'])assert.match(within(catalogDialog).getByLabelText(label).className,TOUCH,label);
  assert.match(within(catalogDialog).getByRole('button',{name:'Speichern'}).className,TOUCH);
  assert.match(within(catalogDialog).getByRole('button',{name:'Fertig'}).className,TOUCH);
  assert.match(within(catalogDialog).getByRole('button',{name:'Falscher Ball bearbeiten'}).className,TOUCH);
  assert.match(within(catalogDialog).getByRole('button',{name:'Falscher Ball löschen'}).className,TOUCH);
 }finally{cleanup();globalThis.fetch=originalFetch;clearToasts()}
});
