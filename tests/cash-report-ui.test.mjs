import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';

const dom=new JSDOM('<!doctype html><html><body></body></html>',{url:'https://example.com/'});
for(const name of ['window','document','HTMLElement','HTMLInputElement','HTMLTextAreaElement','HTMLSelectElement','HTMLDivElement','HTMLButtonElement','HTMLFormElement','HTMLAnchorElement','SVGElement','NodeFilter','NodeList','Text','ShadowRoot','Event','CustomEvent','KeyboardEvent','MouseEvent','PointerEvent','InputEvent','FocusEvent','Element','Node','location','history','localStorage','sessionStorage','MutationObserver','IntersectionObserver','ResizeObserver','getComputedStyle','DOMRect','DOMRectReadOnly','requestAnimationFrame','cancelAnimationFrame','CSS'])Object.defineProperty(globalThis,name,{value:dom.window[name],configurable:true,writable:true});
Object.defineProperty(globalThis,'navigator',{value:dom.window.navigator,configurable:true});
Object.defineProperty(globalThis,'getComputedStyle',{value:dom.window.getComputedStyle.bind(dom.window),configurable:true,writable:true});
globalThis.IS_REACT_ACT_ENVIRONMENT=true;

const React=(await import('react')).default;
const {renderToStaticMarkup}=await import('react-dom/server');
const {render,screen,fireEvent,waitFor,cleanup,act}=await import('@testing-library/react');
const {CashReportMarkup}=await import('../src/components/CashReportPrint.jsx');
const {default:Cash}=await import('../src/components/Cash.jsx');
const {default:Toaster}=await import('../src/components/Toaster.jsx');
const {clearToasts}=await import('../src/lib/toast.js');
const {formatEuro,todayBerlinDate}=await import('../shared/cash.mjs');

const originalFetch=globalThis.fetch;
const workspaceId='11111111-1111-4111-8111-111111111111';
const teamA='22222222-2222-4222-8222-222222222222';
const feeId='44444444-4444-4444-8444-444444444444';
const entryIncomeId='55555555-5555-4555-8555-555555555551';
const entryExpenseId='55555555-5555-4555-8555-555555555552';
const userMax='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const userLena='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

// Intl setzt vor das Eurozeichen ein geschuetztes Leerzeichen.
const rawEuro=cents=>formatEuro(cents);
const plain=html=>String(html).replace(/\u00a0/g,' ');
const euroText=cents=>plain(rawEuro(cents));
const escapeRegex=value=>value.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');

function germanDate(iso){
 const [year,month,day]=iso.split('-');
 return `${day}.${month}.${year}`;
}

function seedReport(){
 return {
  teamId:teamA,teamName:'SC Muster',season:'2026/27',
  stand:{paidCents:2500,penaltyPaidCents:500,incomeCents:1000,expenseCents:400,balanceCents:3600},
  fees:[{
   id:feeId,title:'Jahresbeitrag',season:'2026/27',amountCents:2500,dueOn:'2027-03-01',createdAt:'2027-01-01T10:00:00.000Z',
   counts:{open:1,paid:1,waived:0},paidCents:2500,openCents:2500,
   charges:[
    {userId:userMax,name:'Max Muster',status:'paid',paidOn:'2026-12-20',note:''},
    {userId:userLena,name:'Lena Beispiel',status:'open',paidOn:null,note:''},
   ],
  }],
  entries:[
   {id:entryIncomeId,kind:'income',amountCents:1000,entryDate:'2026-12-15',description:'Spendenlauf',createdAt:'2026-12-15T10:00:00.000Z'},
   {id:entryExpenseId,kind:'expense',amountCents:400,entryDate:'2026-12-18',description:'Neue Bälle',createdAt:'2026-12-18T10:00:00.000Z'},
  ],
  penalties:[
   {id:'66666666-6666-4666-8666-666666666666',title:'Verspätung Training',name:'Max Muster',status:'paid',paidOn:'2027-01-15',amountCents:500},
   {id:'77777777-7777-4777-8777-777777777777',title:'Falscher Ball',name:'Lena Beispiel',status:'open',paidOn:null,amountCents:300},
  ],
 };
}

function renderMarkup(report){
 return plain(renderToStaticMarkup(React.createElement(CashReportMarkup,{report})));
}

test('der Kassenbericht zeigt Kopf, Beitragstabelle mit Status, Ein-/Ausgaben und Abschluss',()=>{
 const text=renderMarkup(seedReport());
 const today=germanDate(todayBerlinDate());
 assert.match(text,/class="cash-print"/);
 // Kopf: Teamname, Titel, Saison und Datum.
 assert.ok(text.includes('SC Muster'));
 assert.ok(text.includes('Kassenbericht'));
 assert.ok(text.includes('Saison 2026/27'));
 assert.ok(text.includes(today),`Datum ${today} fehlt`);
 // Tabelle der Beitraege mit ihren Spalten.
 assert.match(text,/<th[^>]*>Beitrag<\/th>/);
 assert.match(text,/<th[^>]*>Spieler<\/th>/);
 assert.match(text,/<th[^>]*>Betrag<\/th>/);
 assert.match(text,/<th[^>]*>Status<\/th>/);
 assert.match(text,/<th[^>]*>Bezahlt am<\/th>/);
 assert.ok(text.includes('Jahresbeitrag'));
 assert.ok(text.includes('Max Muster'));
 assert.ok(text.includes('Lena Beispiel'));
 assert.ok(text.includes('Bezahlt'));
 assert.ok(text.includes('Offen'));
 assert.ok(text.includes('20.12.2026'));
 assert.ok(text.includes(euroText(2500)),'Betrag des Beitrags fehlt');
 // Abschnitt Strafen zwischen Beitraegen und Ein-/Ausgaben.
 assert.match(text,/<h2[^>]*>Strafen<\/h2>/);
 assert.match(text,/<th[^>]*>Titel<\/th>/);
 assert.ok(text.includes('Verspätung Training'));
 assert.ok(text.includes('Falscher Ball'));
 assert.ok(text.includes('15.01.2027'));
 assert.ok(text.includes(euroText(500)),'Betrag der Strafe fehlt');
 assert.ok(text.includes(euroText(300)),'Betrag der offenen Strafe fehlt');
 assert.equal(text.includes('Keine Strafen.'),false);
 const feesAt=text.indexOf('<h2 class="cash-print-subtitle">Beiträge</h2>');
 const penaltiesAt=text.indexOf('<h2 class="cash-print-subtitle">Strafen</h2>');
 const entriesAt=text.indexOf('<h2 class="cash-print-subtitle">Ein-/Ausgaben</h2>');
 assert.ok(feesAt>=0&&penaltiesAt>feesAt&&entriesAt>penaltiesAt,'Reihenfolge Beitraege, Strafen, Ein-/Ausgaben');
 // Tabelle der Ein-/Ausgaben.
 assert.match(text,/<th[^>]*>Datum<\/th>/);
 assert.match(text,/<th[^>]*>Art<\/th>/);
 assert.match(text,/<th[^>]*>Beschreibung<\/th>/);
 assert.ok(text.includes('Spendenlauf'));
 assert.ok(text.includes('Neue Bälle'));
 assert.match(text,/<td[^>]*>Einnahme<\/td>/);
 assert.match(text,/<td[^>]*>Ausgabe<\/td>/);
 assert.ok(text.includes('15.12.2026'));
 assert.ok(text.includes('18.12.2026'));
 assert.ok(text.includes(euroText(1000)));
 assert.ok(text.includes(euroText(400)));
 // Abschluss mit allen fuenf Zeilen und Betraegen.
 for(const label of ['Beiträge bezahlt','Strafen bezahlt','Einnahmen','Ausgaben','Kassenstand'])assert.ok(text.includes(label),label);
 assert.match(text,new RegExp(`Strafen bezahlt</th>\\s*<td[^>]*>${escapeRegex(euroText(500))}</td>`));
 assert.match(text,new RegExp(`Kassenstand</th>\\s*<td[^>]*>${escapeRegex(euroText(3600))}</td>`));
 assert.ok(text.includes(euroText(2500)));
 assert.ok(text.includes(euroText(1000)));
 assert.ok(text.includes(euroText(400)));
 assert.ok(text.includes(euroText(3600)));
});

test('ein Report ohne Strafen zeigt den Leerzustand Keine Strafen und Strafen bezahlt mit 0,00',()=>{
 const report={...seedReport(),penalties:[],stand:{...seedReport().stand,penaltyPaidCents:0,balanceCents:3100}};
 const text=renderMarkup(report);
 assert.ok(text.includes('Keine Strafen.'));
 assert.equal(text.includes('Verspätung Training'),false);
 assert.match(text,new RegExp(`Strafen bezahlt</th>\\s*<td[^>]*>${escapeRegex(euroText(0))}</td>`));
 assert.match(text,new RegExp(`Kassenstand</th>\\s*<td[^>]*>${escapeRegex(euroText(3100))}</td>`));
});

test('ein Report ohne Stand-Werte fuer Strafen leitet Strafen bezahlt und Kassenstand aus den Strafen ab',()=>{
 const report={...seedReport(),stand:{paidCents:2500,incomeCents:1000,expenseCents:400},penalties:[
  {id:'1',title:'Verspätung',name:'Max',status:'paid',paidOn:'2027-01-15',amountCents:500},
  {id:'2',title:'Handy',name:'Lena',status:'open',paidOn:null,amountCents:1000},
  {id:'3',title:'Bälle',name:'Tom',status:'waived',paidOn:null,amountCents:300},
 ]};
 const text=renderMarkup(report);
 assert.match(text,new RegExp(`Strafen bezahlt</th>\\s*<td[^>]*>${escapeRegex(euroText(500))}</td>`));
 assert.match(text,new RegExp(`Kassenstand</th>\\s*<td[^>]*>${escapeRegex(euroText(3600))}</td>`));
});

test('ein Report ohne Eintraege rendert den Hinweis auf fehlende Ein-/Ausgaben',()=>{
 const report={...seedReport(),entries:[]};
 const text=renderMarkup(report);
 assert.ok(text.includes('Keine Ein-/Ausgaben.'));
 assert.equal(text.includes('Spendenlauf'),false);
 assert.ok(text.includes('Jahresbeitrag'),'Beitraege bleiben sichtbar');
});

// Kassen-API mit echtem Zustand, nur die fuer den Bericht noetigen Routen.
function backend(){
 const report=seedReport();
 const overview=JSON.parse(JSON.stringify(report));
 // Die Uebersicht fuehrt keine Saison-Auswahl; saison ist nur im Report gesetzt.
 delete overview.season;
 const state={requests:[],reportRequests:[],teams:[{id:teamA,name:'SC Muster'}],overview,report};
 globalThis.fetch=async(path,options={})=>{
  const method=options.method||'GET';
  const url=new URL(String(path),'https://example.com');
  state.requests.push({method,path:url.pathname,params:Object.fromEntries(url.searchParams),headers:options.headers||{}});
  if(method==='GET'&&url.pathname==='/api/cash'){
   const teamId=url.searchParams.get('teamId');
   if(!teamId)return Response.json({teams:state.teams});
   return Response.json(state.overview);
  }
  if(method==='GET'&&url.pathname==='/api/cash/report'){
   const params=Object.fromEntries(url.searchParams);
   state.reportRequests.push(params);
   return Response.json({...state.report,season:params.season||''});
  }
  throw Error('Unexpected request: '+method+' '+path);
 };
 return state;
}

test('Kassenbericht drucken laedt den Report und druckt, CSV herunterladen laedt kasse-sc-muster-2027-01-01.csv',async()=>{
 const state=backend();
 const originalPrint=dom.window.print;
 let printed=0;
 dom.window.print=()=>{printed++};
 const originalCreateObjectURL=URL.createObjectURL;
 const originalRevokeObjectURL=URL.revokeObjectURL;
 const blobs=[];
 URL.createObjectURL=blob=>{blobs.push(blob);return 'blob:kasse-test'};
 URL.revokeObjectURL=()=>{};
 const originalClick=dom.window.HTMLAnchorElement.prototype.click;
 const downloads=[];
 dom.window.HTMLAnchorElement.prototype.click=function(){downloads.push({download:this.download,href:this.href})};
 const revoked=[];
 URL.revokeObjectURL=url=>{revoked.push(url)};
 const view=render(React.createElement(React.Fragment,null,
  React.createElement(Cash,{workspaceId}),
  React.createElement(Toaster)));
 try{
  await screen.findByText('Jahresbeitrag');
  await screen.findByText('Kassenstand');
  const printButton=screen.getByRole('button',{name:'Kassenbericht drucken'});
  const csvButton=screen.getByRole('button',{name:'CSV herunterladen'});
  assert.match(printButton.className,/\bmin-h-11\b/);
  assert.match(csvButton.className,/\bmin-h-11\b/);
  // Drucken: GET /api/cash/report?teamId=... und window.print.
  fireEvent.click(printButton);
  await waitFor(()=>assert.equal(printed,1));
  assert.equal(state.reportRequests.length,1);
  assert.deepEqual(state.reportRequests[0],{teamId:teamA});
  const request=state.requests.find(entry=>entry.path==='/api/cash/report');
  assert.ok(request);
  assert.equal(request.headers['x-workspace-id'],workspaceId);
  const print=document.querySelector('.cash-print');
  assert.ok(print,'Druckansicht rendert');
  assert.equal(print.parentElement,document.body);
  assert.ok(print.textContent.includes('Kassenbericht'));
  assert.ok(print.textContent.includes('SC Muster'));
  assert.ok(print.textContent.includes('Max Muster'));
  assert.ok(print.textContent.includes('Verspätung Training'),'Druck enthaelt den Abschnitt Strafen');
  assert.ok(print.textContent.includes('Strafen bezahlt'));
  await act(async()=>{dom.window.dispatchEvent(new dom.window.Event('afterprint'))});
  assert.equal(document.querySelector('.cash-print'),null);

  // CSV: derselbe Report mit Strafen, Download als kasse-<teamname>-<datum>.csv.
  fireEvent.click(csvButton);
  await waitFor(()=>assert.equal(downloads.length,1));
  assert.equal(state.reportRequests.length,2);
  assert.deepEqual(state.reportRequests[1],{teamId:teamA});
  assert.equal(printed,1,'CSV loest keinen Druck aus');
  assert.equal(downloads[0].download,`kasse-sc-muster-${todayBerlinDate()}.csv`);
  assert.equal(downloads[0].href,'blob:kasse-test');
  assert.equal(blobs.length,1);
  const bytes=new Uint8Array(await blobs[0].arrayBuffer());
  assert.deepEqual([...bytes.slice(0,3)],[0xEF,0xBB,0xBF],'CSV beginnt mit UTF-8-BOM');
  const csv=await blobs[0].text();
  assert.ok(csv.startsWith('Mannschaft;Saison;Beitrag;Spieler;Betrag (EUR);Status;Bezahlt am;Notiz'));
  assert.ok(csv.includes('SC Muster;2026/27;Jahresbeitrag;Max Muster;25,00;Bezahlt;2026-12-20;'));
  assert.ok(csv.includes('Strafen;;;;;;;'));
  assert.ok(csv.includes('SC Muster;;Verspätung Training;Max Muster;5,00;Bezahlt;2027-01-15;'));
  assert.ok(csv.includes('SC Muster;;Falscher Ball;Lena Beispiel;3,00;Offen;;'));
  assert.ok(csv.includes('Kassenstand;;;Strafen bezahlt;5,00'));
  assert.ok(csv.includes('Kassenstand;;;Stand;36,00'));
  await waitFor(()=>assert.deepEqual(revoked,['blob:kasse-test']),{timeout:2500});
  assert.equal(document.querySelector('.cash-print'),null);
  assert.ok(view.container);
 }finally{
  cleanup();
  globalThis.fetch=originalFetch;
  URL.createObjectURL=originalCreateObjectURL;
  URL.revokeObjectURL=originalRevokeObjectURL;
  dom.window.HTMLAnchorElement.prototype.click=originalClick;
  dom.window.print=originalPrint;
  clearToasts();
 }
});
