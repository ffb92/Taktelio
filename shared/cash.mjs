// Gemeinsamer Datenvertrag für die Mannschaftskasse: Beiträge, Zahlungsstände,
// Ein-/Ausgaben, Kassenstand und Kassenbericht-CSV.
// Der Server prüft jede Eingabe erneut; die Oberfläche nutzt dieselben Grenzen
// und Meldungen für sofortige Rückmeldung im Formular.
import {cleanText,localDate} from './events.mjs';

export const CASH_STATUSES=['open','paid','waived'];
export const CASH_STATUS_LABELS={open:'Offen',paid:'Bezahlt',waived:'Befreit'};
export const CASH_KINDS=['income','expense'];
export const CASH_KIND_LABELS={income:'Einnahme',expense:'Ausgabe'};
export const CASH_LIMITS={titleMax:120,seasonMax:20,descriptionMax:200,noteMax:200,amountCentsMax:100000000};
export const CASH_TIME_ZONE='Europe/Berlin';

const TEAM_MESSAGE='Ungültige Mannschaft.';
const TITLE_MESSAGE='Titel: 1 bis 120 Zeichen.';
const AMOUNT_MESSAGE='Betrag in Euro angeben, z. B. 12,50.';
const SEASON_MESSAGE='Saison: höchstens 20 Zeichen.';
const DUE_MESSAGE='Fällig am: bitte ein gültiges Datum angeben (JJJJ-MM-TT).';
const KIND_MESSAGE='Art: Einnahme oder Ausgabe.';
const DESCRIPTION_MESSAGE='Beschreibung: 1 bis 200 Zeichen.';
const DATE_MESSAGE='Datum: bitte ein gültiges Datum angeben (JJJJ-MM-TT).';
const STATUS_MESSAGE='Status: offen, bezahlt oder befreit.';
const PAID_ON_MESSAGE='Bezahlt am: bitte ein gültiges Datum angeben (JJJJ-MM-TT).';
const NOTE_MESSAGE='Notiz: höchstens 200 Zeichen.';
const REQUEST_MESSAGE='Ungültige Anfrage.';

const UUID_FORM=/^[a-f0-9-]{36}$/;
const DATE_ONLY=/^(\d{4})-(\d{2})-(\d{2})$/;
const CASH_MIN_YEAR=2000;
const CASH_MAX_YEAR=2100;

// Echtes Kalenderdatum JJJJ-MM-TT im Bereich 2000 bis 2100.
/**
 * @param {*} value
 * @returns {boolean}
 */
export function validCashDate(value){
 if(typeof value!=='string')return false;
 const match=DATE_ONLY.exec(value);
 if(!match)return false;
 const year=Number(match[1]),month=Number(match[2]),day=Number(match[3]);
 if(year<CASH_MIN_YEAR||year>CASH_MAX_YEAR)return false;
 const check=new Date(Date.UTC(year,month-1,day));
 return check.getUTCFullYear()===year&&check.getUTCMonth()===month-1&&check.getUTCDate()===day;
}

// Heutiger Kalendertag in Berlin als JJJJ-MM-TT.
/**
 * @param {Date|number} [now]
 * @returns {string}
 */
export function todayBerlinDate(now=new Date()){
 const instant=now instanceof Date?now.getTime():Number(now);
 return localDate(instant,CASH_TIME_ZONE);
}

// Liest einen Eurobetrag als Text (Komma oder Punkt als Dezimaltrennzeichen)
// und liefert ganze Cent; ungültige Eingaben und Beträge bis 0 ergeben null.
/**
 * @param {*} text
 * @returns {number|null}
 */
export function parseEuroToCents(text){
 if(typeof text!=='string')return null;
 const match=/^(\d{1,7})(?:[,.](\d{1,2}))?$/.exec(text.trim());
 if(!match)return null;
 const fraction=match[2]?match[2].padEnd(2,'0'):'00';
 const cents=Number(match[1])*100+Number(fraction);
 return cents>0?cents:null;
}

const EURO_FORMAT=new Intl.NumberFormat('de-DE',{style:'currency',currency:'EUR'});

// Cent als deutscher Eurobetrag, z. B. "50,50 €".
/**
 * @param {number} cents
 * @returns {string}
 */
export function formatEuro(cents){
 return EURO_FORMAT.format(cents/100);
}

/**
 * @param {*} value
 * @returns {boolean}
 */
function validUuidForm(value){
 return typeof value==='string'&&UUID_FORM.test(value);
}

/**
 * @param {*} value
 * @returns {number|null}
 */
function validAmount(value){
 return typeof value==='number'&&Number.isInteger(value)&&value>=1&&value<=CASH_LIMITS.amountCentsMax?value:null;
}

// null/leer bedeutet "kein Datum"; ungültige Angaben ergeben false.
/**
 * @param {*} value
 * @returns {string|null|false}
 */
function optionalCashDate(value){
 if(value===undefined||value===null||value==='')return null;
 return validCashDate(value)?value:false;
}

/**
 * @typedef {{teamId:string,title:string,amountCents:number,season:string,dueOn:string|null}} FeeInputValue
 * @typedef {{title:string,amountCents:number,season:string,dueOn:string|null}} FeeEditValue
 * @typedef {{teamId:string,kind:string,amountCents:number,entryDate:string,description:string}} EntryInputValue
 * @typedef {{kind:string,amountCents:number,entryDate:string,description:string}} EntryEditValue
 * @typedef {{feeId:string,userId:string,status:string,paidOn:string|null,note:string}} ChargeInputValue
 * @typedef {{teamId:string,userId:string,title:string,amountCents:number,note:string}} PenaltyInputValue
 * @typedef {{id:string,status:string,paidOn:string|null,note:string,title?:string,amountCents?:number,userId?:string,catalogId?:string|null}} PenaltyEditValue
 * @typedef {{teamId:string,title:string,amountCents:number}} CatalogInputValue
 * @typedef {{id:string,title:string,amountCents:number}} CatalogEditValue
 */

// Normalisiert {teamId, title, amountCents, season, dueOn}; Prüfreihenfolge
// teamId -> title -> amountCents -> season -> dueOn.
/**
 * @param {*} input
 * @returns {{ok:true,value:FeeInputValue}|{ok:false,error:string}}
 */
export function normalizeFeeInput(input){
 if(!input||typeof input!=='object'||Array.isArray(input))return {ok:false,error:REQUEST_MESSAGE};
 if(!validUuidForm(input.teamId))return {ok:false,error:TEAM_MESSAGE};
 const title=cleanText(input.title,CASH_LIMITS.titleMax);
 if(!title)return {ok:false,error:TITLE_MESSAGE};
 const amountCents=validAmount(input.amountCents);
 if(amountCents===null)return {ok:false,error:AMOUNT_MESSAGE};
 const season=cleanText(input.season??'',CASH_LIMITS.seasonMax);
 if(season===null)return {ok:false,error:SEASON_MESSAGE};
 const dueOn=optionalCashDate(input.dueOn);
 if(dueOn===false)return {ok:false,error:DUE_MESSAGE};
 return {ok:true,value:{teamId:input.teamId,title,amountCents,season,dueOn}};
}

// Normalisiert {title, amountCents, season, dueOn} beim Bearbeiten.
/**
 * @param {*} input
 * @returns {{ok:true,value:FeeEditValue}|{ok:false,error:string}}
 */
export function normalizeFeeEdit(input){
 if(!input||typeof input!=='object'||Array.isArray(input))return {ok:false,error:REQUEST_MESSAGE};
 const title=cleanText(input.title,CASH_LIMITS.titleMax);
 if(!title)return {ok:false,error:TITLE_MESSAGE};
 const amountCents=validAmount(input.amountCents);
 if(amountCents===null)return {ok:false,error:AMOUNT_MESSAGE};
 const season=cleanText(input.season??'',CASH_LIMITS.seasonMax);
 if(season===null)return {ok:false,error:SEASON_MESSAGE};
 const dueOn=optionalCashDate(input.dueOn);
 if(dueOn===false)return {ok:false,error:DUE_MESSAGE};
 return {ok:true,value:{title,amountCents,season,dueOn}};
}

// Normalisiert {teamId, kind, amountCents, entryDate, description}; ein leeres
// entryDate bedeutet heute (Berlin). Prüfreihenfolge teamId -> kind -> amountCents
// -> entryDate -> description.
/**
 * @param {*} input
 * @returns {{ok:true,value:EntryInputValue}|{ok:false,error:string}}
 */
export function normalizeEntryInput(input){
 if(!input||typeof input!=='object'||Array.isArray(input))return {ok:false,error:REQUEST_MESSAGE};
 if(!validUuidForm(input.teamId))return {ok:false,error:TEAM_MESSAGE};
 const kind=input.kind;
 if(typeof kind!=='string'||!CASH_KINDS.includes(kind))return {ok:false,error:KIND_MESSAGE};
 const amountCents=validAmount(input.amountCents);
 if(amountCents===null)return {ok:false,error:AMOUNT_MESSAGE};
 let entryDate=input.entryDate;
 if(entryDate===undefined||entryDate===null||entryDate===''){
  entryDate=todayBerlinDate();
 }else if(!validCashDate(entryDate)){
  return {ok:false,error:DATE_MESSAGE};
 }
 const description=cleanText(input.description,CASH_LIMITS.descriptionMax);
 if(!description)return {ok:false,error:DESCRIPTION_MESSAGE};
 return {ok:true,value:{teamId:input.teamId,kind,amountCents,entryDate,description}};
}

// Normalisiert {kind, amountCents, entryDate, description} beim Bearbeiten;
// entryDate ist hier Pflicht.
/**
 * @param {*} input
 * @returns {{ok:true,value:EntryEditValue}|{ok:false,error:string}}
 */
export function normalizeEntryEdit(input){
 if(!input||typeof input!=='object'||Array.isArray(input))return {ok:false,error:REQUEST_MESSAGE};
 const kind=input.kind;
 if(typeof kind!=='string'||!CASH_KINDS.includes(kind))return {ok:false,error:KIND_MESSAGE};
 const amountCents=validAmount(input.amountCents);
 if(amountCents===null)return {ok:false,error:AMOUNT_MESSAGE};
 if(!validCashDate(input.entryDate))return {ok:false,error:DATE_MESSAGE};
 const description=cleanText(input.description,CASH_LIMITS.descriptionMax);
 if(!description)return {ok:false,error:DESCRIPTION_MESSAGE};
 return {ok:true,value:{kind,amountCents,entryDate:input.entryDate,description}};
}

// Normalisiert {feeId, userId, status, paidOn, note}. "paid" verlangt ein
// gültiges paidOn; "open" und "waived" setzen paidOn immer auf null.
/**
 * @param {*} input
 * @returns {{ok:true,value:ChargeInputValue}|{ok:false,error:string}}
 */
export function normalizeChargeInput(input){
 if(!input||typeof input!=='object'||Array.isArray(input))return {ok:false,error:REQUEST_MESSAGE};
 if(!validUuidForm(input.feeId))return {ok:false,error:REQUEST_MESSAGE};
 if(!validUuidForm(input.userId))return {ok:false,error:REQUEST_MESSAGE};
 const status=input.status;
 if(typeof status!=='string'||!CASH_STATUSES.includes(status))return {ok:false,error:STATUS_MESSAGE};
 let paidOn=null;
 if(status==='paid'){
  if(!validCashDate(input.paidOn))return {ok:false,error:PAID_ON_MESSAGE};
  paidOn=input.paidOn;
 }
 const note=cleanText(input.note??'',CASH_LIMITS.noteMax);
 if(note===null)return {ok:false,error:NOTE_MESSAGE};
 return {ok:true,value:{feeId:input.feeId,userId:input.userId,status,paidOn,note}};
}

// Normalisiert {teamId, userId, title, amountCents, note} für eine neue Strafe;
// Prüfreihenfolge teamId -> userId -> title -> amountCents -> note.
/**
 * @param {*} input
 * @returns {{ok:true,value:PenaltyInputValue}|{ok:false,error:string}}
 */
export function normalizePenaltyInput(input){
 if(!input||typeof input!=='object'||Array.isArray(input))return {ok:false,error:REQUEST_MESSAGE};
 if(!validUuidForm(input.teamId))return {ok:false,error:TEAM_MESSAGE};
 if(!validUuidForm(input.userId))return {ok:false,error:REQUEST_MESSAGE};
 const title=cleanText(input.title,CASH_LIMITS.titleMax);
 if(!title)return {ok:false,error:TITLE_MESSAGE};
 const amountCents=validAmount(input.amountCents);
 if(amountCents===null)return {ok:false,error:AMOUNT_MESSAGE};
 const note=cleanText(input.note??'',CASH_LIMITS.noteMax);
 if(note===null)return {ok:false,error:NOTE_MESSAGE};
 return {ok:true,value:{teamId:input.teamId,userId:input.userId,title,amountCents,note}};
}

// Normalisiert {id, status, paidOn, note} beim Ändern einer Strafe. "paid" ohne
// Datum setzt heute (Berlin), ein ungültiges Datum wird abgelehnt; "open" und
// "waived" setzen paidOn immer auf null. Optional dürfen title, amountCents,
// userId und catalogId mitgegeben werden; sie werden nur übernommen, wenn sie
// in der Anfrage vorkommen, und wie bei normalizePenaltyInput geprüft
// (catalogId null oder leeres Feld löst die Bindung).
/**
 * @param {*} input
 * @returns {{ok:true,value:PenaltyEditValue}|{ok:false,error:string}}
 */
export function normalizePenaltyEdit(input){
 if(!input||typeof input!=='object'||Array.isArray(input))return {ok:false,error:REQUEST_MESSAGE};
 if(!validUuidForm(input.id))return {ok:false,error:REQUEST_MESSAGE};
 const status=input.status;
 if(typeof status!=='string'||!CASH_STATUSES.includes(status))return {ok:false,error:STATUS_MESSAGE};
 let paidOn=null;
 if(status==='paid'){
  const raw=input.paidOn;
  if(raw===undefined||raw===null||raw==='')paidOn=todayBerlinDate();
  else if(!validCashDate(raw))return {ok:false,error:PAID_ON_MESSAGE};
  else paidOn=raw;
 }
 const note=cleanText(input.note??'',CASH_LIMITS.noteMax);
 if(note===null)return {ok:false,error:NOTE_MESSAGE};
 /** @type {PenaltyEditValue} */
 const value={id:input.id,status,paidOn,note};
 if(input.title!==undefined){
  const title=cleanText(input.title,CASH_LIMITS.titleMax);
  if(!title)return {ok:false,error:TITLE_MESSAGE};
  value.title=title;
 }
 if(input.amountCents!==undefined){
  const amountCents=validAmount(input.amountCents);
  if(amountCents===null)return {ok:false,error:AMOUNT_MESSAGE};
  value.amountCents=amountCents;
 }
 if(input.userId!==undefined){
  if(!validUuidForm(input.userId))return {ok:false,error:REQUEST_MESSAGE};
  value.userId=input.userId;
 }
 if(input.catalogId!==undefined){
  if(input.catalogId===null||input.catalogId===''){
   value.catalogId=null;
  }else if(!validUuidForm(input.catalogId)){
   return {ok:false,error:REQUEST_MESSAGE};
  }else{
   value.catalogId=input.catalogId;
  }
 }
 return {ok:true,value};
}

// Normalisiert einen Katalogeintrag: {teamId, title, amountCents} für einen
// neuen Eintrag, mit Flag edit ({edit:true} oder true) {id, title, amountCents}.
/**
 * @param {*} input
 * @param {{edit?:boolean}|boolean} [options]
 * @returns {{ok:true,value:CatalogInputValue|CatalogEditValue}|{ok:false,error:string}}
 */
export function normalizeCatalogInput(input,options){
 if(!input||typeof input!=='object'||Array.isArray(input))return {ok:false,error:REQUEST_MESSAGE};
 const edit=options===true||(typeof options==='object'&&options!==null&&options.edit===true);
 if(edit&&!validUuidForm(input.id))return {ok:false,error:REQUEST_MESSAGE};
 if(!edit&&!validUuidForm(input.teamId))return {ok:false,error:TEAM_MESSAGE};
 const title=cleanText(input.title,CASH_LIMITS.titleMax);
 if(!title)return {ok:false,error:TITLE_MESSAGE};
 const amountCents=validAmount(input.amountCents);
 if(amountCents===null)return {ok:false,error:AMOUNT_MESSAGE};
 return edit?{ok:true,value:{id:input.id,title,amountCents}}:{ok:true,value:{teamId:input.teamId,title,amountCents}};
}

// Kassenstand: bezahlte Beiträge und bezahlte Strafen plus Einnahmen minus
// Ausgaben.
/**
 * @param {{paidCents?:number,penaltyPaidCents?:number,incomeCents?:number,expenseCents?:number}} [values]
 * @returns {number}
 */
export function cashBalance(values){
 const {paidCents=0,penaltyPaidCents=0,incomeCents=0,expenseCents=0}=values||{};
 const num=value=>typeof value==='number'&&Number.isFinite(value)?value:0;
 return num(paidCents)+num(penaltyPaidCents)+num(incomeCents)-num(expenseCents);
}

// Kennzahlen der Strafen: offene Summe (Status open), erledigte Strafen
// (bezahlt oder befreit) und alle Strafen.
/**
 * @param {{status?:string,amountCents?:number}[]|null|undefined} penalties
 * @returns {{openCents:number,doneCount:number,totalCount:number}}
 */
export function penaltySummary(penalties){
 const list=Array.isArray(penalties)?penalties:[];
 let openCents=0,doneCount=0,totalCount=0;
 for(const penalty of list){
  totalCount++;
  const raw=penalty?.amountCents;
  const amount=typeof raw==='number'&&Number.isInteger(raw)?raw:0;
  const status=penalty?.status;
  if(status==='open')openCents+=amount;
  else if(status==='paid'||status==='waived')doneCount++;
 }
 return {openCents,doneCount,totalCount};
}

/**
 * @typedef {{userId?:string,name?:string,status?:string,paidOn?:string|null,note?:string|null}} CashCharge
 * @typedef {{id?:string,title?:string,amountCents?:number,charges?:CashCharge[]}} CashFee
 * @typedef {{id?:string,kind?:string,amountCents?:number,entryDate?:string,description?:string,userName?:string}} CashEntry
 * @typedef {{id?:string,title?:string,amountCents?:number,status?:string,paidOn?:string|null}} CashPenalty
 * @typedef {{fees?:CashFee[],entries?:CashEntry[],penalties?:CashPenalty[]}} CashOverview
 * @typedef {{paid:boolean,status:string,paidOn:string|null}} CashChargeDraft
 */

// Jüngstes Datum der Kasse: paidOn bezahlter Chargen und bezahlter Strafen
// sowie entryDate aller Einträge; ohne gültige Daten der heutige Tag (Berlin).
/**
 * @param {CashOverview|null|undefined} overview
 * @returns {string}
 */
export function cashStandDate(overview){
 const fees=Array.isArray(overview?.fees)?overview.fees:[];
 const entries=Array.isArray(overview?.entries)?overview.entries:[];
 const penalties=Array.isArray(overview?.penalties)?overview.penalties:[];
 let latest='';
 const consider=value=>{
  if(validCashDate(value)&&value>latest)latest=value;
 };
 for(const fee of fees){
  const charges=Array.isArray(fee?.charges)?fee.charges:[];
  for(const charge of charges)if(charge?.status==='paid')consider(charge.paidOn);
 }
 for(const penalty of penalties)if(penalty?.status==='paid')consider(penalty.paidOn);
 for(const entry of entries)consider(entry?.entryDate);
 return latest||todayBerlinDate();
}

// Kennzahlen der Beiträge: offene Summe (je offener Charge der Beitragsbetrag),
// erledigte Chargen (bezahlt oder befreit) und alle Chargen.
/**
 * @param {CashFee[]|null|undefined} fees
 * @returns {{openCents:number,doneCount:number,totalCount:number}}
 */
export function cashFeeSummary(fees){
 const list=Array.isArray(fees)?fees:[];
 let openCents=0,doneCount=0,totalCount=0;
 for(const fee of list){
  const raw=fee?.amountCents;
  const amount=typeof raw==='number'&&Number.isInteger(raw)?raw:0;
  const charges=Array.isArray(fee?.charges)?fee.charges:[];
  for(const charge of charges){
   totalCount++;
   if(charge?.status==='open')openCents+=amount;
   else if(charge?.status==='paid'||charge?.status==='waived')doneCount++;
  }
 }
 return {openCents,doneCount,totalCount};
}

// Ein-/Ausgaben nach entryDate absteigend gruppiert; die Reihenfolge innerhalb
// einer Gruppe bleibt wie geliefert. Ungültige oder fehlende Daten stehen in
// der Gruppe "" am Ende.
/**
 * @param {CashEntry[]|null|undefined} entries
 * @returns {{date:string,entries:CashEntry[]}[]}
 */
export function groupEntriesByDate(entries){
 const list=Array.isArray(entries)?entries:[];
 /** @type {Map<string,CashEntry[]>} */
 const groups=new Map();
 for(const entry of list){
  const value=entry?.entryDate;
  /** @type {string} */
  const date=typeof value==='string'&&validCashDate(value)?value:'';
  const bucket=groups.get(date);
  if(bucket)bucket.push(entry);
  else groups.set(date,[entry]);
 }
 const dates=[...groups.keys()].filter(date=>date!=='').sort((a,b)=>a<b?1:a>b?-1:0);
 if(groups.has(''))dates.push('');
 return dates.map(date=>({date,entries:groups.get(date)||[]}));
}

// Filtert Ein-/Ausgaben clientseitig: Art (alle, Einnahmen, Ausgaben) und
// Suchbegriff in Beschreibung und Spielername (Feld userName, falls vorhanden).
/**
 * @param {CashEntry[]|null|undefined} entries
 * @param {{query?:string,kind?:string}} [options]
 * @returns {CashEntry[]}
 */
export function filterCashEntries(entries,options){
 const list=Array.isArray(entries)?entries:[];
 const query=typeof options?.query==='string'?options.query.trim().toLowerCase():'';
 const kind=options?.kind==='income'||options?.kind==='expense'?options.kind:'all';
 return list.filter(entry=>{
  if(!entry||typeof entry!=='object')return false;
  if(kind!=='all'&&entry.kind!==kind)return false;
  if(!query)return true;
  const texts=[entry.description];
  if(typeof entry.userName==='string')texts.push(entry.userName);
  return texts.some(text=>typeof text==='string'&&text.toLowerCase().includes(query));
 });
}

// Anfangszustand des Beitrag-Dialogs je Spieler: Haken (paid), Status und
// Zahldatum. Unbekannte Status gelten als offen; bezahlte Chargen ohne
// gültiges paidOn erhalten das übergebene Bezahldatum.
/**
 * @param {CashCharge[]|null|undefined} charges
 * @param {string} date
 * @returns {Record<string,CashChargeDraft>}
 */
export function draftFromCharges(charges,date){
 const list=Array.isArray(charges)?charges:[];
 /** @type {Record<string,CashChargeDraft>} */
 const draft={};
 for(const charge of list){
  if(!charge||typeof charge.userId!=='string'||!charge.userId)continue;
  const status=typeof charge.status==='string'&&CASH_STATUSES.includes(charge.status)?charge.status:'open';
  const paid=status==='paid';
  /** @type {string|null} */
  let paidOn=null;
  if(paid)paidOn=validCashDate(charge.paidOn)?charge.paidOn:validCashDate(date)?date:null;
  draft[charge.userId]={paid,status,paidOn};
 }
 return draft;
}

// PATCH-Nutzlasten für geänderte Spieler: nur für Spieler, deren Haken sich
// geändert hat und die weder ursprünglich noch im Entwurf befreit sind.
// Abgehakt ergibt paid mit dem Bezahldatum, abgewählt ergibt open ohne Datum.
/**
 * @param {Record<string,CashChargeDraft>|null|undefined} original
 * @param {Record<string,CashChargeDraft>|null|undefined} draft
 * @param {string} date
 * @returns {{userId:string,status:string,paidOn:string|null}[]}
 */
export function changedChargePatches(original,draft,date){
 /** @type {{userId:string,status:string,paidOn:string|null}[]} */
 const patches=[];
 if(!draft||typeof draft!=='object')return patches;
 for(const [userId,entry] of Object.entries(draft)){
  if(!entry||typeof entry!=='object')continue;
  const before=original&&typeof original==='object'&&Object.hasOwn(original,userId)?original[userId]:null;
  if(before?.status==='waived'||entry.status==='waived')continue;
  const wasPaid=before?.paid===true;
  const isPaid=entry.paid===true;
  if(wasPaid===isPaid)continue;
  patches.push(isPaid?{userId,status:'paid',paidOn:date}:{userId,status:'open',paidOn:null});
 }
 return patches;
}

/**
 * @param {*} value
 * @returns {string}
 */
function csvField(value){
 const text=value===undefined||value===null?'':String(value);
 return /[;"\r\n]/.test(text)?`"${text.replace(/"/g,'""')}"`:text;
}

// Cent als Dezimalzahl mit Komma und zwei Nachkommastellen, z. B. "50,00".
/**
 * @param {*} cents
 * @returns {string}
 */
function reportAmount(cents){
 const value=typeof cents==='number'&&Number.isFinite(cents)?cents:0;
 return (value/100).toFixed(2).replace('.',',');
}

/**
 * @typedef {{userId?:string,name?:string,status?:string,paidOn?:string|null,note?:string|null}} CashReportCharge
 * @typedef {{title?:string,season?:string,amountCents?:number,charges?:CashReportCharge[]}} CashReportFee
 * @typedef {{title?:string,name?:string,status?:string,paidOn?:string|null,amountCents?:number}} CashReportPenalty
 * @typedef {{teamName?:string,season?:string,stand?:{paidCents?:number,penaltyPaidCents?:number,incomeCents?:number,expenseCents?:number,balanceCents?:number},fees?:CashReportFee[],penalties?:CashReportPenalty[]}} CashReport
 */

// Summe der bezahlten Strafen, wenn der Stand sie nicht mitliefert.
/**
 * @param {CashReportPenalty[]|null} penalties
 * @returns {number}
 */
function paidPenaltyCents(penalties){
 if(!Array.isArray(penalties))return 0;
 let sum=0;
 for(const penalty of penalties){
  if(penalty?.status!=='paid')continue;
  const raw=penalty?.amountCents;
  if(typeof raw==='number'&&Number.isInteger(raw))sum+=raw;
 }
 return sum;
}

// Kassenbericht als CSV (UTF-8 mit BOM, Semikolon, CRLF): eine Zeile je Charge,
// mit report.penalties danach der Abschnitt Strafen, danach die Summenzeilen
// (Einnahmen, Ausgaben, Beiträge bezahlt, mit Strafen zusätzlich Strafen
// bezahlt, Stand).
/**
 * @param {CashReport} report
 * @returns {string}
 */
export function cashReportCsv(report){
 const teamName=report?.teamName??'';
 const reportSeason=report?.season??'';
 const fees=Array.isArray(report?.fees)?report.fees:[];
 const lines=['Mannschaft;Saison;Beitrag;Spieler;Betrag (EUR);Status;Bezahlt am;Notiz'];
 for(const fee of fees){
  const feeSeason=fee?.season||reportSeason;
  const charges=Array.isArray(fee?.charges)?fee.charges:[];
  for(const charge of charges){
   const status=typeof charge?.status==='string'?charge.status:'';
   const statusLabel=status&&Object.hasOwn(CASH_STATUS_LABELS,status)?CASH_STATUS_LABELS[status]:status;
   lines.push([teamName,feeSeason,fee?.title??'',charge?.name??'',reportAmount(fee?.amountCents),
    statusLabel,charge?.paidOn??'',charge?.note??''].map(csvField).join(';'));
  }
 }
 const penalties=Array.isArray(report?.penalties)?report.penalties:null;
 if(penalties&&penalties.length){
  lines.push(['Strafen','','','','','','',''].map(csvField).join(';'));
  for(const penalty of penalties){
   const status=typeof penalty?.status==='string'?penalty.status:'';
   const statusLabel=status&&Object.hasOwn(CASH_STATUS_LABELS,status)?CASH_STATUS_LABELS[status]:status;
   lines.push([teamName,reportSeason,penalty?.title??'',penalty?.name??'',reportAmount(penalty?.amountCents),
    statusLabel,penalty?.paidOn??'',''].map(csvField).join(';'));
  }
 }
 const stand=report?.stand??{};
 const paidCents=stand.paidCents??0;
 const incomeCents=stand.incomeCents??0;
 const expenseCents=stand.expenseCents??0;
 const reportedPenaltyCents=stand.penaltyPaidCents;
 const penaltyPaidCents=typeof reportedPenaltyCents==='number'&&Number.isFinite(reportedPenaltyCents)?reportedPenaltyCents:paidPenaltyCents(penalties);
 const balanceCents=stand.balanceCents??cashBalance({paidCents,penaltyPaidCents,incomeCents,expenseCents});
 const summary=[
  ['Kassenstand','','','Einnahmen',reportAmount(incomeCents)],
  ['Kassenstand','','','Ausgaben',reportAmount(expenseCents)],
  ['Kassenstand','','','Beiträge bezahlt',reportAmount(paidCents)],
 ];
 if(penalties)summary.push(['Kassenstand','','','Strafen bezahlt',reportAmount(penaltyPaidCents)]);
 summary.push(['Kassenstand','','','Stand',reportAmount(balanceCents)]);
 for(const fields of summary)lines.push(fields.map(csvField).join(';'));
 return `\uFEFF${lines.join('\r\n')}\r\n`;
}
