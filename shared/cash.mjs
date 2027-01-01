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

// Kassenstand: bezahlte Beiträge plus Einnahmen minus Ausgaben.
/**
 * @param {{paidCents?:number,incomeCents?:number,expenseCents?:number}} [values]
 * @returns {number}
 */
export function cashBalance(values){
 const {paidCents=0,incomeCents=0,expenseCents=0}=values||{};
 const num=value=>typeof value==='number'&&Number.isFinite(value)?value:0;
 return num(paidCents)+num(incomeCents)-num(expenseCents);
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
 * @typedef {{teamName?:string,season?:string,stand?:{paidCents?:number,incomeCents?:number,expenseCents?:number,balanceCents?:number},fees?:CashReportFee[]}} CashReport
 */

// Kassenbericht als CSV (UTF-8 mit BOM, Semikolon, CRLF): eine Zeile je Charge,
// danach vier Summenzeilen (Einnahmen, Ausgaben, Beiträge bezahlt, Stand).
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
 const stand=report?.stand??{};
 const paidCents=stand.paidCents??0;
 const incomeCents=stand.incomeCents??0;
 const expenseCents=stand.expenseCents??0;
 const balanceCents=stand.balanceCents??cashBalance({paidCents,incomeCents,expenseCents});
 const summary=[
  ['Kassenstand','','','Einnahmen',reportAmount(incomeCents)],
  ['Kassenstand','','','Ausgaben',reportAmount(expenseCents)],
  ['Kassenstand','','','Beiträge bezahlt',reportAmount(paidCents)],
  ['Kassenstand','','','Stand',reportAmount(balanceCents)],
 ];
 for(const fields of summary)lines.push(fields.map(csvField).join(';'));
 return `\uFEFF${lines.join('\r\n')}\r\n`;
}
