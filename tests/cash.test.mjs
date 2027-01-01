import {test} from 'node:test';
import assert from 'node:assert/strict';
import {
 CASH_STATUSES,CASH_STATUS_LABELS,CASH_KINDS,CASH_KIND_LABELS,CASH_LIMITS,CASH_TIME_ZONE,
 validCashDate,todayBerlinDate,parseEuroToCents,formatEuro,
 normalizeFeeInput,normalizeFeeEdit,normalizeEntryInput,normalizeEntryEdit,normalizeChargeInput,
 cashBalance,cashReportCsv,
} from '../shared/cash.mjs';

const teamA='22222222-2222-4222-8222-222222222222';
const feeA='33333333-3333-4333-8333-333333333333';
const userA='44444444-4444-4444-8444-444444444444';
const userB='55555555-5555-4555-8555-555555555555';

const TEAM='Ungültige Mannschaft.';
const TITLE='Titel: 1 bis 120 Zeichen.';
const AMOUNT='Betrag in Euro angeben, z. B. 12,50.';
const SEASON='Saison: höchstens 20 Zeichen.';
const DUE='Fällig am: bitte ein gültiges Datum angeben (JJJJ-MM-TT).';
const KIND='Art: Einnahme oder Ausgabe.';
const DESCRIPTION='Beschreibung: 1 bis 200 Zeichen.';
const DATE='Datum: bitte ein gültiges Datum angeben (JJJJ-MM-TT).';
const STATUS='Status: offen, bezahlt oder befreit.';
const PAID_ON='Bezahlt am: bitte ein gültiges Datum angeben (JJJJ-MM-TT).';
const NOTE='Notiz: höchstens 200 Zeichen.';
const REQUEST='Ungültige Anfrage.';

test('Konstanten und Beschriftungen entsprechen dem Datenvertrag',()=>{
 assert.deepEqual(CASH_STATUSES,['open','paid','waived']);
 assert.deepEqual(CASH_STATUS_LABELS,{open:'Offen',paid:'Bezahlt',waived:'Befreit'});
 assert.deepEqual(CASH_KINDS,['income','expense']);
 assert.deepEqual(CASH_KIND_LABELS,{income:'Einnahme',expense:'Ausgabe'});
 assert.deepEqual(CASH_LIMITS,{titleMax:120,seasonMax:20,descriptionMax:200,noteMax:200,amountCentsMax:100000000});
 assert.equal(CASH_TIME_ZONE,'Europe/Berlin');
});

test('todayBerlinDate liefert den Berliner Kalendertag',()=>{
 assert.equal(todayBerlinDate(new Date(Date.parse('2026-12-17T23:30:00Z'))),'2026-12-18');
 assert.equal(todayBerlinDate(new Date(Date.parse('2026-12-17T22:30:00Z'))),'2026-12-17');
 assert.equal(todayBerlinDate(new Date(Date.parse('2026-06-30T22:30:00Z'))),'2026-07-01');
 assert.match(todayBerlinDate(),/^\d{4}-\d{2}-\d{2}$/);
});

test('validCashDate prueft Format, Kalenderdatum und Bereich 2000 bis 2100',()=>{
 for(const value of ['2000-01-01','2024-02-29','2026-12-31','2100-12-31']){
  assert.equal(validCashDate(value),true,String(value));
 }
 for(const value of [
  '2026-02-31','2026-02-30','2025-02-29','1999-12-31','2101-01-01',
  '14.12.2026','2026-2-3','20261231','','2026-13-01',20261231,null,undefined,
 ]){
  assert.equal(validCashDate(value),false,String(value));
 }
});

test('parseEuroToCents liest Eurobetraege und lehnt Ungueltiges ab',()=>{
 const cases=[
  ['12,50',1250],['12.50',1250],['12',1200],['12,5',1250],['0,01',1],
  [' 12,50 ',1250],['1000000',100000000],
  ['0',null],['0,00',null],['0,001',null],['12,345',null],['abc',null],
  ['12345678',null],['',null],['-5',null],[',50',null],['12,',null],['12 50',null],
  [12.5,null],[null,null],[undefined,null],
 ];
 for(const [input,expected] of cases){
  assert.equal(parseEuroToCents(input),expected,String(input));
 }
});

test('formatEuro formatiert Cent als deutschen Eurobetrag',()=>{
 assert.equal(formatEuro(5050),'50,50\u00a0€');
 assert.equal(formatEuro(0),'0,00\u00a0€');
 assert.equal(formatEuro(125),'1,25\u00a0€');
 assert.equal(formatEuro(100000000),'1.000.000,00\u00a0€');
});

test('normalizeFeeInput normalisiert Beitrag und setzt Vorgaben',()=>{
 const full=normalizeFeeInput({
  teamId:teamA,title:'  Jahresbeitrag 2026/27  ',amountCents:5000,season:' 2026/27 ',
  dueOn:'2026-09-01',id:'fremd',createdBy:'fremd',
 });
 assert.deepEqual(full,{ok:true,value:{
  teamId:teamA,title:'Jahresbeitrag 2026/27',amountCents:5000,season:'2026/27',dueOn:'2026-09-01',
 }});
 assert.deepEqual(normalizeFeeInput({teamId:teamA,title:'Beitrag',amountCents:1}),{ok:true,value:{
  teamId:teamA,title:'Beitrag',amountCents:1,season:'',dueOn:null,
 }});
 assert.equal(normalizeFeeInput({teamId:teamA,title:'Beitrag',amountCents:1,dueOn:''}).value.dueOn,null);
 assert.equal(normalizeFeeInput({teamId:teamA,title:'Beitrag',amountCents:1,dueOn:null}).value.dueOn,null);
 assert.equal(normalizeFeeInput({teamId:teamA,title:'x'.repeat(120),amountCents:100000000,season:'s'.repeat(20),dueOn:'2100-12-31'}).ok,true);
});

test('normalizeFeeInput prueft Mannschaft, Titel, Betrag, Saison und Faelligkeit',()=>{
 for(const input of [null,[],'x',5])assert.deepEqual(normalizeFeeInput(input),{ok:false,error:REQUEST});
 for(const teamId of ['x',5,'22222222-2222-4222-8222-22222222222',undefined]){
  assert.deepEqual(normalizeFeeInput({teamId,title:'Beitrag',amountCents:5000}),{ok:false,error:TEAM},String(teamId));
 }
 for(const title of ['','   ',5,'x'.repeat(121),undefined]){
  assert.deepEqual(normalizeFeeInput({teamId:teamA,title,amountCents:5000}),{ok:false,error:TITLE},String(title));
 }
 for(const amountCents of [0,-5,100000001,1.5,'5000',null,undefined]){
  assert.deepEqual(normalizeFeeInput({teamId:teamA,title:'Beitrag',amountCents}),{ok:false,error:AMOUNT},String(amountCents));
 }
 for(const season of ['s'.repeat(21),5]){
  assert.deepEqual(normalizeFeeInput({teamId:teamA,title:'Beitrag',amountCents:5000,season}),{ok:false,error:SEASON},String(season));
 }
 for(const dueOn of ['2026-02-31','14.09.2026',20260901,'1999-12-31']){
  assert.deepEqual(normalizeFeeInput({teamId:teamA,title:'Beitrag',amountCents:5000,dueOn}),{ok:false,error:DUE},String(dueOn));
 }
 // Reihenfolge teamId -> title -> amountCents -> season -> dueOn.
 assert.deepEqual(normalizeFeeInput({teamId:'x',title:'',amountCents:0}),{ok:false,error:TEAM});
 assert.deepEqual(normalizeFeeInput({teamId:teamA,title:'',amountCents:0}),{ok:false,error:TITLE});
 assert.deepEqual(normalizeFeeInput({teamId:teamA,title:'Beitrag',amountCents:0,season:'s'.repeat(21)}),{ok:false,error:AMOUNT});
 assert.deepEqual(normalizeFeeInput({teamId:teamA,title:'Beitrag',amountCents:5000,season:'s'.repeat(21),dueOn:'x'}),{ok:false,error:SEASON});
});

test('normalizeFeeEdit normalisiert nur Titel, Betrag, Saison und Faelligkeit',()=>{
 assert.deepEqual(normalizeFeeEdit({
  teamId:'ignoriert',title:'  Beitrag ' ,amountCents:2500,season:' 2026/27 ',dueOn:'2026-10-01',extra:true,
 }),{ok:true,value:{title:'Beitrag',amountCents:2500,season:'2026/27',dueOn:'2026-10-01'}});
 assert.deepEqual(normalizeFeeEdit({title:'Beitrag',amountCents:2500}),{ok:true,value:{
  title:'Beitrag',amountCents:2500,season:'',dueOn:null,
 }});
 assert.equal(normalizeFeeEdit({title:'Beitrag',amountCents:1,dueOn:''}).value.dueOn,null);
 for(const input of [null,[],'x'])assert.deepEqual(normalizeFeeEdit(input),{ok:false,error:REQUEST});
 assert.deepEqual(normalizeFeeEdit({title:'',amountCents:2500}),{ok:false,error:TITLE});
 assert.deepEqual(normalizeFeeEdit({title:'x'.repeat(121),amountCents:2500}),{ok:false,error:TITLE});
 assert.deepEqual(normalizeFeeEdit({title:'Beitrag',amountCents:0}),{ok:false,error:AMOUNT});
 assert.deepEqual(normalizeFeeEdit({title:'Beitrag',amountCents:'2500'}),{ok:false,error:AMOUNT});
 assert.deepEqual(normalizeFeeEdit({title:'Beitrag',amountCents:2500,season:'s'.repeat(21)}),{ok:false,error:SEASON});
 assert.deepEqual(normalizeFeeEdit({title:'Beitrag',amountCents:2500,dueOn:'2026-02-31'}),{ok:false,error:DUE});
 // Reihenfolge title -> amountCents -> season -> dueOn.
 assert.deepEqual(normalizeFeeEdit({title:'',amountCents:0,season:'s'.repeat(21)}),{ok:false,error:TITLE});
 assert.deepEqual(normalizeFeeEdit({title:'Beitrag',amountCents:0,season:'s'.repeat(21)}),{ok:false,error:AMOUNT});
 assert.deepEqual(normalizeFeeEdit({title:'Beitrag',amountCents:2500,season:'s'.repeat(21),dueOn:'x'}),{ok:false,error:SEASON});
});

test('normalizeEntryInput normalisiert Ein- und Ausgaben und setzt das heutige Datum',()=>{
 assert.deepEqual(normalizeEntryInput({
  teamId:teamA,kind:'income',amountCents:1200,entryDate:'2027-01-10',description:' Spende Kasse ',id:'fremd',
 }),{ok:true,value:{
  teamId:teamA,kind:'income',amountCents:1200,entryDate:'2027-01-10',description:'Spende Kasse',
 }});
 assert.deepEqual(normalizeEntryInput({
  teamId:teamA,kind:'expense',amountCents:100000000,entryDate:'2100-12-31',description:'x'.repeat(200),
 }),{ok:true,value:{
  teamId:teamA,kind:'expense',amountCents:100000000,entryDate:'2100-12-31',description:'x'.repeat(200),
 }});
 for(const entryDate of [undefined,null,'']){
  const result=normalizeEntryInput({teamId:teamA,kind:'income',amountCents:1200,entryDate,description:'Spende'});
  assert.equal(result.ok,true,String(entryDate));
  assert.equal(result.value.entryDate,todayBerlinDate(),String(entryDate));
 }
});

test('normalizeEntryInput prueft Mannschaft, Art, Betrag, Datum und Beschreibung',()=>{
 for(const input of [null,[],'x'])assert.deepEqual(normalizeEntryInput(input),{ok:false,error:REQUEST});
 for(const teamId of ['x',5,undefined]){
  assert.deepEqual(normalizeEntryInput({teamId,kind:'income',amountCents:1200,description:'Spende'}),{ok:false,error:TEAM},String(teamId));
 }
 for(const kind of ['','foo',5,undefined]){
  assert.deepEqual(normalizeEntryInput({teamId:teamA,kind,amountCents:1200,description:'Spende'}),{ok:false,error:KIND},String(kind));
 }
 for(const amountCents of [0,-1,100000001,1.5,'1200',undefined]){
  assert.deepEqual(normalizeEntryInput({teamId:teamA,kind:'income',amountCents,description:'Spende'}),{ok:false,error:AMOUNT},String(amountCents));
 }
 for(const entryDate of ['2026-02-31','14.01.2027',20270110,'1999-12-31']){
  assert.deepEqual(normalizeEntryInput({teamId:teamA,kind:'income',amountCents:1200,entryDate,description:'Spende'}),{ok:false,error:DATE},String(entryDate));
 }
 for(const description of ['','   ',5,'x'.repeat(201),undefined]){
  assert.deepEqual(normalizeEntryInput({teamId:teamA,kind:'income',amountCents:1200,description}),{ok:false,error:DESCRIPTION},String(description));
 }
 // Reihenfolge teamId -> kind -> amountCents -> entryDate -> description.
 assert.deepEqual(normalizeEntryInput({teamId:'x',kind:'foo',amountCents:0}),{ok:false,error:TEAM});
 assert.deepEqual(normalizeEntryInput({teamId:teamA,kind:'foo',amountCents:0}),{ok:false,error:KIND});
 assert.deepEqual(normalizeEntryInput({teamId:teamA,kind:'income',amountCents:0,entryDate:'x'}),{ok:false,error:AMOUNT});
 assert.deepEqual(normalizeEntryInput({teamId:teamA,kind:'income',amountCents:1200,entryDate:'x',description:''}),{ok:false,error:DATE});
});

test('normalizeEntryEdit normalisiert ohne Mannschaft und verlangt ein Datum',()=>{
 assert.deepEqual(normalizeEntryEdit({
  teamId:'ignoriert',kind:'expense',amountCents:700,entryDate:'2027-01-12',description:' Bälle ',extra:true,
 }),{ok:true,value:{kind:'expense',amountCents:700,entryDate:'2027-01-12',description:'Bälle'}});
 for(const input of [null,[],'x'])assert.deepEqual(normalizeEntryEdit(input),{ok:false,error:REQUEST});
 assert.deepEqual(normalizeEntryEdit({kind:'foo',amountCents:700,entryDate:'2027-01-12',description:'Bälle'}),{ok:false,error:KIND});
 assert.deepEqual(normalizeEntryEdit({kind:'expense',amountCents:0,entryDate:'2027-01-12',description:'Bälle'}),{ok:false,error:AMOUNT});
 for(const entryDate of ['',undefined,'2026-02-31','14.01.2027']){
  assert.deepEqual(normalizeEntryEdit({kind:'expense',amountCents:700,entryDate,description:'Bälle'}),{ok:false,error:DATE},String(entryDate));
 }
 assert.deepEqual(normalizeEntryEdit({kind:'expense',amountCents:700,entryDate:'2027-01-12',description:' '}),{ok:false,error:DESCRIPTION});
 assert.deepEqual(normalizeEntryEdit({kind:'expense',amountCents:700,entryDate:'2027-01-12',description:'x'.repeat(201)}),{ok:false,error:DESCRIPTION});
 assert.deepEqual(normalizeEntryEdit({kind:'expense',amountCents:700,entryDate:'2027-01-12',description:5}),{ok:false,error:DESCRIPTION});
});

test('normalizeChargeInput normalisiert Zahlungsstand, Zahldatum und Notiz',()=>{
 assert.deepEqual(normalizeChargeInput({
  feeId:feeA,userId:userA,status:'paid',paidOn:'2027-01-15',note:'  BAR ',extra:true,
 }),{ok:true,value:{feeId:feeA,userId:userA,status:'paid',paidOn:'2027-01-15',note:'BAR'}});
 assert.deepEqual(normalizeChargeInput({feeId:feeA,userId:userA,status:'open',paidOn:'2027-01-15',note:'x'}),
  {ok:true,value:{feeId:feeA,userId:userA,status:'open',paidOn:null,note:'x'}});
 assert.deepEqual(normalizeChargeInput({feeId:feeA,userId:userA,status:'waived',paidOn:'ungueltig'}),
  {ok:true,value:{feeId:feeA,userId:userA,status:'waived',paidOn:null,note:''}});
 assert.equal(normalizeChargeInput({feeId:feeA,userId:userA,status:'paid',paidOn:'2027-01-15',note:'n'.repeat(200)}).ok,true);
});

test('normalizeChargeInput prueft Kennungen, Status, Zahldatum und Notiz',()=>{
 for(const input of [null,[],'x'])assert.deepEqual(normalizeChargeInput(input),{ok:false,error:REQUEST});
 for(const feeId of ['x',5,undefined]){
  assert.deepEqual(normalizeChargeInput({feeId,userId:userA,status:'open'}),{ok:false,error:REQUEST},String(feeId));
 }
 for(const userId of ['x',5,undefined]){
  assert.deepEqual(normalizeChargeInput({feeId:feeA,userId,status:'open'}),{ok:false,error:REQUEST},String(userId));
 }
 for(const status of ['','foo',5,undefined]){
  assert.deepEqual(normalizeChargeInput({feeId:feeA,userId:userA,status}),{ok:false,error:STATUS},String(status));
 }
 for(const paidOn of ['',undefined,'2026-02-31','14.01.2027','1999-12-31']){
  assert.deepEqual(normalizeChargeInput({feeId:feeA,userId:userA,status:'paid',paidOn}),{ok:false,error:PAID_ON},String(paidOn));
 }
 for(const note of [5,'n'.repeat(201)]){
  assert.deepEqual(normalizeChargeInput({feeId:feeA,userId:userA,status:'open',note}),{ok:false,error:NOTE},String(note));
 }
 // Reihenfolge feeId -> userId -> status -> paidOn -> note.
 assert.deepEqual(normalizeChargeInput({feeId:'x',userId:'x',status:'foo'}),{ok:false,error:REQUEST});
 assert.deepEqual(normalizeChargeInput({feeId:feeA,userId:'x',status:'foo'}),{ok:false,error:REQUEST});
 assert.deepEqual(normalizeChargeInput({feeId:feeA,userId:userA,status:'foo',paidOn:'x'}),{ok:false,error:STATUS});
 assert.deepEqual(normalizeChargeInput({feeId:feeA,userId:userA,status:'paid',paidOn:'x',note:5}),{ok:false,error:PAID_ON});
});

test('cashBalance rechnet bezahlte Beitraege plus Einnahmen minus Ausgaben',()=>{
 assert.equal(cashBalance({paidCents:5000,incomeCents:1200,expenseCents:700}),5500);
 assert.equal(cashBalance({paidCents:0,incomeCents:0,expenseCents:0}),0);
 assert.equal(cashBalance({paidCents:0,incomeCents:500,expenseCents:0}),500);
 assert.equal(cashBalance({paidCents:0,incomeCents:0,expenseCents:500}),-500);
 assert.equal(cashBalance({paidCents:100}),100);
 assert.equal(cashBalance({}),0);
});

test('cashReportCsv schreibt BOM, Kopfzeile, Chargen und Kassenstand',()=>{
 const report={
  teamId:teamA,teamName:'SC Muster',season:'2026/27',
  stand:{paidCents:5000,incomeCents:1200,expenseCents:700,balanceCents:5500},
  fees:[{
   id:feeA,title:'Jahresbeitrag 2026/27',season:'2026/27',amountCents:5000,dueOn:'2026-09-01',
   createdAt:'2026-08-01T10:00:00.000Z',counts:{open:1,paid:1,waived:0},paidCents:5000,openCents:5000,
   charges:[
    {userId:userA,name:'Max Mustermann',status:'paid',paidOn:'2026-09-01',note:'Bier; Kasten "kalt"'},
    {userId:userB,name:'Erika Muster',status:'open',paidOn:null,note:''},
   ],
  }],
  entries:[{id:'66666666-6666-4666-8666-666666666666',kind:'income',amountCents:1200,entryDate:'2027-01-05',description:'Spende'}],
 };
 const csv=cashReportCsv(report);
 assert.equal(csv.startsWith('\uFEFF'),true);
 const lines=csv.split('\r\n');
 assert.equal(lines[0],'\uFEFFMannschaft;Saison;Beitrag;Spieler;Betrag (EUR);Status;Bezahlt am;Notiz');
 assert.equal(lines[1],'SC Muster;2026/27;Jahresbeitrag 2026/27;Max Mustermann;50,00;Bezahlt;2026-09-01;"Bier; Kasten ""kalt"""');
 assert.equal(lines[2],'SC Muster;2026/27;Jahresbeitrag 2026/27;Erika Muster;50,00;Offen;;');
 assert.equal(lines[3],'Kassenstand;;;Einnahmen;12,00');
 assert.equal(lines[4],'Kassenstand;;;Ausgaben;7,00');
 assert.equal(lines[5],'Kassenstand;;;Beiträge bezahlt;50,00');
 assert.equal(lines[6],'Kassenstand;;;Stand;55,00');
 assert.equal(lines[7],'');
 assert.equal(lines.length,8);
 assert.equal(csv.endsWith('\r\n'),true);

 // Sonderzeichen in Namen und Zeilenumbrueche in Notizen werden eingefasst.
 const escaped=cashReportCsv({...report,fees:[{...report.fees[0],charges:[
  {userId:userA,name:'A; "B"',status:'waived',paidOn:null,note:'Zeile1\nZeile2'},
 ]}]});
 assert.ok(escaped.includes(';"A; ""B""";50,00;Befreit;;"Zeile1\nZeile2"'),escaped);
 assert.ok(escaped.includes('Kassenstand;;;Beiträge bezahlt;50,00'));

 // Leerer Bericht: Kopfzeile und vier Summenzeilen mit Nullbetraegen.
 const empty=cashReportCsv({
  teamId:teamA,teamName:'SC Muster',season:'',stand:{paidCents:0,incomeCents:0,expenseCents:0,balanceCents:0},fees:[],
 });
 assert.deepEqual(empty.split('\r\n'),[
  '\uFEFFMannschaft;Saison;Beitrag;Spieler;Betrag (EUR);Status;Bezahlt am;Notiz',
  'Kassenstand;;;Einnahmen;0,00',
  'Kassenstand;;;Ausgaben;0,00',
  'Kassenstand;;;Beiträge bezahlt;0,00',
  'Kassenstand;;;Stand;0,00',
  '',
 ]);
});

test('cashBalance vertraegt null und ungueltige Werte',()=>{
 assert.equal(cashBalance(null),0);
 assert.equal(cashBalance(undefined),0);
 assert.equal(cashBalance({paidCents:null,incomeCents:'500',expenseCents:NaN}),0);
 assert.equal(cashBalance({paidCents:100,incomeCents:undefined,expenseCents:undefined}),100);
});

test('cashReportCsv laesst Prototyp-Schluessel als Status stehen und schreibt null als leeres Feld',()=>{
 const csv=cashReportCsv({teamName:'A',season:'2026/27',stand:{paidCents:0,incomeCents:0,expenseCents:0},
  fees:[{title:'B',amountCents:100,charges:[{name:'Max',status:'toString',paidOn:null,note:null},
   {name:'Lena',status:'paid',paidOn:null,note:'x'}]}]});
 const lines=csv.split('\r\n');
 assert.match(lines[1],/;toString;;$/);
 assert.match(lines[2],/;Bezahlt;;x$/);
});
