// Gemeinsamer Datenvertrag für Termine und Rückmeldungen.
// Der Server prüft jede Eingabe erneut; der Client nutzt dieselben Grenzen für
// sofortige Rückmeldung im Formular.

export const EVENT_KINDS=['training','match','other'];
export const RESPONSE_STATUSES=['accepted','declined','maybe'];
export const TEAM_ROLES=['coach','player'];
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
// eslint-disable-next-line no-control-regex -- prüft absichtlich Steuerzeichen in Eingaben.
const CONTROL=/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;

export function isUuid(value){return typeof value==='string'&&UUID.test(value)}

export function cleanText(value,max){
 if(typeof value!=='string'||value.length>max||CONTROL.test(value))return null;
 return value.trim();
}

// Akzeptiert ISO-Zeitstempel und gibt sie normalisiert zurück. Die Grenzen
// verhindern Tippfehler wie "20266" und extrem große Werte.
export function isoInstant(value){
 if(typeof value!=='string'||value.length>40)return null;
 const time=Date.parse(value);
 if(!Number.isFinite(time))return null;
 if(time<Date.parse('2000-01-01T00:00:00Z')||time>Date.parse('2100-01-01T00:00:00Z'))return null;
 return new Date(time).toISOString();
}

export function validTeamName(value){
 const name=cleanText(value,80);
 return name&&name.length>=2?name:null;
}

// Liefert die normalisierten Termindaten oder null. Optionale Felder werden
// bewusst auf null gesetzt, damit der Aufrufer keine gemischten Typen speichert.
export function validEventInput(input){
 if(!input||typeof input!=='object'||Array.isArray(input))return null;
 if(!isUuid(input.teamId))return null;
 const kind=input.kind===undefined?'training':input.kind;
 if(!EVENT_KINDS.includes(kind))return null;
 const title=cleanText(input.title,120);
 if(!title)return null;
 const startsAt=isoInstant(input.startsAt);
 if(!startsAt)return null;
 const endsAt=input.endsAt?isoInstant(input.endsAt):null;
 if(input.endsAt&&!endsAt)return null;
 if(endsAt&&Date.parse(endsAt)<=Date.parse(startsAt))return null;
 const meetAt=input.meetAt?isoInstant(input.meetAt):null;
 if(input.meetAt&&!meetAt)return null;
 if(meetAt&&Date.parse(meetAt)>Date.parse(startsAt))return null;
 const responseDeadline=input.responseDeadline?isoInstant(input.responseDeadline):null;
 if(input.responseDeadline&&!responseDeadline)return null;
 if(responseDeadline&&Date.parse(responseDeadline)>Date.parse(startsAt))return null;
 const location=cleanText(input.location??'',200);
 if(location===null)return null;
 const notes=cleanText(input.notes??'',2000);
 if(notes===null)return null;
 return {teamId:input.teamId,kind,title,startsAt,endsAt,meetAt,responseDeadline,location,notes};
}

export function validResponse(input){
 if(!input||typeof input!=='object'||Array.isArray(input))return null;
 if(!isUuid(input.eventId))return null;
 if(!RESPONSE_STATUSES.includes(input.status))return null;
 const note=cleanText(input.note??'',500);
 if(note===null)return null;
 return {eventId:input.eventId,status:input.status,note};
}

export const EVENT_KIND_LABELS={training:'Training',match:'Spiel',other:'Termin'};
export const RESPONSE_LABELS={accepted:'Zugesagt',declined:'Abgesagt',maybe:'Vielleicht'};

// Wochenansicht. Gespeichert und übertragen wird weiterhin UTC; die Woche und
// die Tageszuordnung werden in einer IANA-Zeitzone gerechnet (Standard Berlin).
export const DEFAULT_TIME_ZONE='Europe/Berlin';
const WEEK_DAY=86400000;
const DATE_ONLY=/^(\d{4})-(\d{2})-(\d{2})$/;
const ISO_WEEK=/^(\d{4})-W(\d{1,2})$/i;

export function validTimeZone(value){
 if(typeof value!=='string'||!value.trim()||value.length>64)return false;
 try{new Intl.DateTimeFormat('en-US',{timeZone:value}).format(0);return true}catch{return false}
}

const pad2=value=>String(value).padStart(2,'0');

// Wanduhr-Bestandteile eines Zeitpunkts in einer Zeitzone.
export function zonedParts(instant,timeZone){
 const parts={};
 for(const part of new Intl.DateTimeFormat('en-US',{timeZone,hourCycle:'h23',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit'}).formatToParts(new Date(instant))){
  if(part.type!=='literal')parts[part.type]=Number(part.value);
 }
 return {year:parts.year,month:parts.month,day:parts.day,hour:parts.hour===24?0:parts.hour,minute:parts.minute,second:parts.second};
}

// Wanduhrzeit in einer Zeitzone als UTC-Zeitpunkt (ms). Der Offset hängt von
// Sommer-/Winterzeit ab, deshalb wird die Umrechnung wiederholt, bis sie
// stehen bleibt; das konvergiert in zwei, an Umstellungstagen in drei Schritten.
export function zonedTimeToUtc(parts,timeZone){
 const target=Date.UTC(parts.year,parts.month-1,parts.day,parts.hour||0,parts.minute||0,parts.second||0);
 let instant=target;
 for(let round=0;round<4;round++){
  const local=zonedParts(instant,timeZone);
  const offset=Date.UTC(local.year,local.month-1,local.day,local.hour,local.minute,local.second)-instant;
  const next=target-offset;
  if(next===instant)break;
  instant=next;
 }
 return instant;
}

// Kalendertag eines Zeitpunkts in der Zeitzone als JJJJ-MM-TT.
export function localDate(instant,timeZone){
 const {year,month,day}=zonedParts(instant,timeZone);
 return `${year}-${pad2(month)}-${pad2(day)}`;
}

function dateMs(value){
 const match=typeof value==='string'?DATE_ONLY.exec(value):null;
 if(!match)return null;
 const year=Number(match[1]),month=Number(match[2]),day=Number(match[3]);
 const ms=Date.UTC(year,month-1,day),check=new Date(ms);
 if(check.getUTCFullYear()!==year||check.getUTCMonth()!==month-1||check.getUTCDate()!==day)return null;
 return ms;
}
function dateFromMs(ms){const date=new Date(ms);return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth()+1)}-${pad2(date.getUTCDate())}`}
function dateParts(value){const ms=dateMs(value);if(ms===null)return null;const date=new Date(ms);return {year:date.getUTCFullYear(),month:date.getUTCMonth()+1,day:date.getUTCDate()}}
function isoWeekday(ms){const day=new Date(ms).getUTCDay();return day===0?7:day}
function mondayOf(ms){return ms-(isoWeekday(ms)-1)*WEEK_DAY}

export function addDays(date,days){
 const ms=dateMs(date);
 return ms===null?null:dateFromMs(ms+days*WEEK_DAY);
}

// ISO-Woche eines Kalendertags. Der Donnerstag der Woche bestimmt Jahr und Nummer.
export function isoWeekOfDate(date){
 const ms=dateMs(date);
 if(ms===null)return null;
 const thursday=ms+(4-isoWeekday(ms))*WEEK_DAY;
 const isoYear=new Date(thursday).getUTCFullYear();
 return {isoYear,isoWeek:Math.floor((thursday-Date.UTC(isoYear,0,1))/WEEK_DAY/7)+1};
}

// Woche als Zeitraum: Parameter ist ein Startdatum (JJJJ-MM-TT, beliebiger Tag
// der Woche) oder eine ISO-Woche (JJJJ-Www); ohne Angabe die laufende Woche.
// Grenzen: Montag 00:00:00.000 bis Sonntag 23:59:59.999 der Zeitzone, in UTC.
export function weekRange(value,{timeZone=DEFAULT_TIME_ZONE,now=Date.now()}={}){
 if(!validTimeZone(timeZone))return null;
 const raw=value===null||value===undefined?'':String(value).trim();
 let mondayMs;
 if(!raw){
  mondayMs=mondayOf(dateMs(localDate(now,timeZone)));
 }else if(DATE_ONLY.test(raw)){
  const ms=dateMs(raw);
  if(ms===null)return null;
  mondayMs=mondayOf(ms);
 }else if(ISO_WEEK.test(raw)){
  const [,yearText,weekText]=ISO_WEEK.exec(raw);
  const isoYear=Number(yearText),isoWeek=Number(weekText);
  if(isoWeek<1||isoWeek>53)return null;
  mondayMs=mondayOf(Date.UTC(isoYear,0,4))+(isoWeek-1)*7*WEEK_DAY;
  const check=isoWeekOfDate(dateFromMs(mondayMs));
  // Woche 53 gibt es nur in Jahren mit 53 ISO-Wochen; die Gegenprobe lehnt den Rest ab.
  if(check.isoYear!==isoYear||check.isoWeek!==isoWeek)return null;
 }else return null;
 const startDate=dateFromMs(mondayMs),endDate=dateFromMs(mondayMs+6*WEEK_DAY);
 const from=zonedTimeToUtc({...dateParts(startDate),hour:0,minute:0,second:0},timeZone);
 // Das Ende ist die letzte Millisekunde vor dem Montag der Folgewoche; so
 // stimmen die Grenzen auch in Wochen mit Zeitumstellung.
 const to=zonedTimeToUtc({...dateParts(addDays(endDate,1)),hour:0,minute:0,second:0},timeZone)-1;
 const {isoYear,isoWeek}=isoWeekOfDate(startDate);
 return {isoYear,isoWeek,startDate,endDate,timeZone,from:new Date(from).toISOString(),to:new Date(to).toISOString()};
}

// Sieben Tage Montag bis Sonntag in Reihenfolge, mit leeren Terminlisten.
export function weekDays(week){
 return Array.from({length:7},(_,index)=>({date:addDays(week.startDate,index),weekday:index+1,events:[]}));
}

// Verteilt Termine auf die sieben Tage. Maßgeblich ist der Startzeitpunkt in
// der Zeitzone der Woche; innerhalb eines Tages aufsteigend nach Startzeit.
// Termine außerhalb der Woche werden nicht einsortiert.
export function groupEventsByDay(events,week){
 const days=weekDays(week);
 const byDate=new Map(days.map(day=>[day.date,day]));
 for(const event of Array.isArray(events)?events:[]){
  const start=Date.parse(event?.startsAt);
  if(!Number.isFinite(start))continue;
  const day=byDate.get(localDate(start,week.timeZone));
  if(day)day.events.push(event);
 }
 for(const day of days)day.events.sort((a,b)=>Date.parse(a.startsAt)-Date.parse(b.startsAt));
 return days;
}
