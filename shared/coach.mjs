// Gemeinsame Regeln für den Co-Trainer: Titel, Nachrichtenprüfung, Vorschläge
// und feste Hinweise. Worker und Oberfläche nutzen dieselben Maßstäbe.
import {normalizeRecord} from './training-plan.mjs';
import {EXERCISE_TOPICS} from './exercise-schema.mjs';

export const COACH_MESSAGE_MAX=4000;
export const COACH_HISTORY_LIMIT=20;

const UUID_PATTERN=/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const EXERCISE_ID_PATTERN=/^(tk-|ex-)[a-zA-Z0-9-]{1,40}$/;

/** @param {any} value */
function isPlainObject(value){return !!value&&typeof value==='object'&&!Array.isArray(value)}

/**
 * @param {any} value
 * @returns {boolean}
 */
export function isCoachUuid(value){return typeof value==='string'&&UUID_PATTERN.test(value)}

/**
 * Erste Zeile, zusammengezogen; höchstens 60 Zeichen mit Auslassungszeichen am Ende.
 * @param {any} message
 * @returns {string}
 */
export function coachConversationTitle(message){
 const text=typeof message==='string'?message:'';
 const line=text.split(/\r?\n/).map(row=>row.replace(/\s+/g,' ').trim()).find(Boolean);
 if(!line)return 'Neue Unterhaltung';
 return line.length<=60?line:line.slice(0,59).trimEnd()+'…';
}

/**
 * @param {any} value
 * @returns {boolean}
 */
export function validCoachMessage(value){
 if(typeof value!=='string')return false;
 const trimmed=value.trim();
 return trimmed.length>=1&&trimmed.length<=COACH_MESSAGE_MAX;
}

// Nur die festen Record-Felder behalten; normalizeRecord prüft Vorgaben,
// Dauer und Gruppensummen.
/** @param {any} value */
function normalizedRecord(value){
 const normalized=normalizeRecord(value);
 return normalized?{criteria:normalized.criteria,mode:normalized.mode,plan:normalized.plan}:null;
}

/**
 * Prüft einen Vorschlag und gibt nur die erlaubten Felder zurück.
 * @param {any} value
 * @returns {object|null}
 */
export function normalizeCoachProposal(value){
 if(!isPlainObject(value))return null;
 if(value.kind==='plan'){
  const record=normalizedRecord(value.record);
  if(!record)return null;
  return {kind:'plan',record,teamId:isCoachUuid(value.teamId)?value.teamId:null};
 }
 if(value.kind==='planChange'){
  if(!isCoachUuid(value.planId))return null;
  if(!Array.isArray(value.changes)||value.changes.length<1||value.changes.length>12)return null;
  const changes=[];
  for(const change of value.changes){
   if(!isPlainObject(change))return null;
   if(!Number.isInteger(change.blockIndex)||change.blockIndex<0)return null;
   if(typeof change.field!=='string'||change.field.length<1||change.field.length>40)return null;
   if(typeof change.from!=='string'||change.from.length>400)return null;
   if(typeof change.to!=='string'||change.to.length>400)return null;
   changes.push({blockIndex:change.blockIndex,field:change.field,from:change.from,to:change.to});
  }
  const record=normalizedRecord(value.record);
  if(!record)return null;
  return {kind:'planChange',planId:value.planId,changes,record};
 }
 if(value.kind==='exerciseSuggestions'){
  if(!Array.isArray(value.exerciseIds)||value.exerciseIds.length<1||value.exerciseIds.length>5)return null;
  if(!value.exerciseIds.every(id=>typeof id==='string'&&EXERCISE_ID_PATTERN.test(id)))return null;
  const exerciseIds=[...new Set(value.exerciseIds)];
  const note=typeof value.note==='string'?value.note.slice(0,300):'';
  return {kind:'exerciseSuggestions',exerciseIds,note};
 }
 return null;
}

/**
 * Liest die Modellantwort: JSON mit reply/proposal/followUps oder reiner Text.
 * Kaputtes oder abgeschnittenes JSON ergibt nie rohen Text als reply, sondern
 * {reply:'',broken:true}, damit die Oberfläche keine JSON-Fragmente zeigt.
 * @param {any} text
 * @returns {{reply:string,proposal:object|null,followUps:string[],broken?:boolean}}
 */
export function parseCoachAnswer(text){
 const raw=typeof text==='string'?text.trim():'';
 if(!raw)return {reply:'',proposal:null,followUps:[]};
 const fence=/^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(raw);
 const candidates=fence?[fence[1],raw]:[raw];
 for(const candidate of candidates){
  let parsed;
  try{parsed=JSON.parse(candidate)}catch{continue}
  if(isPlainObject(parsed)&&typeof parsed.reply==='string'){
   return {
    reply:parsed.reply.trim(),
    proposal:normalizeCoachProposal(parsed.proposal),
    followUps:normalizeCoachFollowUps(parsed.followUps),
   };
  }
 }
 const head=(fence?fence[1]:raw).replace(/^```(?:json)?\s*/i,'').trim();
 if(head.startsWith('{')||head.startsWith('[')){
  return {reply:'',proposal:null,followUps:[],broken:true};
 }
 return {reply:raw,proposal:null,followUps:[]};
}

const FOLLOW_UP_MAX=80;
const FOLLOW_UP_LIMIT=3;

/**
 * Folge-Chips aus der Modellantwort: höchstens drei getrimmte Strings bis
 * 80 Zeichen, ohne Leerwerte und Dubletten; alles andere ergibt [].
 * @param {any} value
 * @returns {string[]}
 */
export function normalizeCoachFollowUps(value){
 if(!Array.isArray(value))return [];
 const result=[];
 for(const entry of value){
  if(typeof entry!=='string')continue;
  const text=entry.trim();
  if(!text||text.length>FOLLOW_UP_MAX)continue;
  if(result.includes(text))continue;
  result.push(text);
  if(result.length>=FOLLOW_UP_LIMIT)break;
 }
 return result;
}

// Kanonische Schreibweise für inhaltliche Vergleiche: Objektschlüssel sortiert,
// Listen in ihrer Reihenfolge. jsonb aus Postgres kann Schlüssel umsortieren.
/** @param {any} value */
function canonicalJson(value){
 if(Array.isArray(value))return '['+value.map(canonicalJson).join(',')+']';
 if(isPlainObject(value))return '{'+Object.keys(value).sort().map(key=>JSON.stringify(key)+':'+canonicalJson(value[key])).join(',')+'}';
 return JSON.stringify(value)??'null';
}

/**
 * Eine Planänderung darf nur Blockinhalte und Planüberschriften ändern.
 * @param {any} existingPayload
 * @param {any} nextRecord
 * @returns {boolean}
 */
export function validPlanChange(existingPayload,nextRecord){
 const existing=normalizeRecord(existingPayload);
 const next=normalizeRecord(nextRecord);
 if(!existing||!next)return false;
 if(existing.mode!==next.mode)return false;
 if(canonicalJson(existing.criteria)!==canonicalJson(next.criteria))return false;
 if(existing.plan.blocks.length!==next.plan.blocks.length)return false;
 return existing.plan.blocks.every((block,index)=>{
  const other=next.plan.blocks[index];
  return block.minutes===other.minutes
   &&block.bufferMinutes===other.bufferMinutes
   &&block.netPlayingMinutes===other.netPlayingMinutes
   &&block.phase===other.phase
   &&JSON.stringify(block.groups)===JSON.stringify(other.groups);
 });
}

/**
 * Feste Hinweise ohne KI: nächster Termin ohne Plan und Übungsideen zum
 * letzten Schwerpunkt.
 * @param {{events?: any[], plans?: any[], exercises?: any[], now?: any}} [options]
 * @returns {any[]}
 */
export function coachSuggestions(options){
 const {events=[],plans=[],exercises=[],now=new Date()}=isPlainObject(options)?options:{};
 const nowTime=new Date(now).getTime();
 const reference=Number.isFinite(nowTime)?nowTime:Date.now();
 const hints=[];

 const eventList=Array.isArray(events)?events.filter(isPlainObject):[];
 const nextEvent=eventList
  .filter(event=>!event.cancelled&&!event.cancelledAt&&event.seriesStatus!=='cancelled'&&event.status!=='cancelled')
  .filter(event=>!event.trainingPlanId&&!event.myTrainingPlan?.id)
  .map(event=>({event,time:new Date(event.startsAt).getTime()}))
  .filter(entry=>Number.isFinite(entry.time)&&entry.time>=reference)
  .sort((a,b)=>a.time-b.time)[0];
 if(nextEvent)hints.push({
  id:'event',kind:'eventWithoutPlan',eventId:nextEvent.event.id,
  startsAt:nextEvent.event.startsAt,
  title:typeof nextEvent.event.title==='string'?nextEvent.event.title:'',
 });

 const planList=(Array.isArray(plans)?plans:[]).filter(plan=>isPlainObject(plan)&&typeof plan.goal==='string'&&plan.goal.trim().length>0);
 const planTime=plan=>{const time=new Date(plan.updatedAt).getTime();return Number.isFinite(time)?time:0};
 planList.sort((a,b)=>planTime(b)-planTime(a));
 const plan=planList[0];
 if(plan){
  const goal=plan.goal.trim();
  const goalLower=goal.toLowerCase();
  const topic=EXERCISE_TOPICS.find(item=>goalLower.includes(item.toLowerCase()))||null;
  const catalog=Array.isArray(exercises)?exercises.filter(isPlainObject):[];
  const matching=topic?catalog.filter(entry=>entry.topic===topic):[];
  const chosen=(matching.length?matching:catalog).slice(0,3);
  hints.push({
   id:'ideas',kind:'exerciseIdeas',topic:topic||goal.slice(0,60),
   exercises:chosen.map(entry=>({id:entry.id,title:entry.title,duration:entry.duration,topic:entry.topic})),
  });
 }
 return hints;
}

const STARTER_TEXT_MAX=80;
const STARTER_PROMPT_MAX=300;
const STARTER_LIMIT=4;

/** @param {string} text @param {number} max */
function clipped(text,max){
 return text.length<=max?text:text.slice(0,max-1)+'…';
}

/**
 * Wochentag, Datum und Uhrzeit in Europe/Berlin; null bei ungültigem Datum.
 * @param {any} iso
 * @returns {{weekday:string,date:string,time:string}|null}
 */
function berlinParts(iso){
 if(typeof iso!=='string'||!iso.trim())return null;
 const when=new Date(iso);
 const time=when.getTime();
 if(!Number.isFinite(time))return null;
 const parts=new Intl.DateTimeFormat('de-DE',{
  weekday:'long',day:'numeric',month:'long',hour:'2-digit',minute:'2-digit',hour12:false,timeZone:'Europe/Berlin',
 }).formatToParts(when);
 /** @param {string} type */
 const part=type=>parts.find(entry=>entry.type===type)?.value||'';
 const weekday=part('weekday');
 const day=part('day');
 const month=part('month');
 const hour=part('hour');
 const minute=part('minute');
 if(!weekday||!day||!month||!hour||!minute)return null;
 return {weekday,date:`${day}. ${month}`,time:`${hour}:${minute}`};
}

/**
 * Vorschläge der Startseite aus echten Daten: Plan für den nächsten Termin,
 * Zusagenstand, Übungsideen und leichtere letzte Einheit; ohne Daten bleibt
 * der Überblick. Wochentag und Uhrzeit kommen aus dem Termin in Berliner Zeit.
 * @param {{events?: any[], plans?: any[]}} [options]
 * @returns {Array<{id:string,label:string,detail:string,prompt:string}>}
 */
export function coachStarters(options){
 const {events,plans}=isPlainObject(options)?options:{};
 const eventList=(Array.isArray(events)?events:[]).filter(isPlainObject)
  .filter(event=>!event.cancelled&&!event.cancelledAt&&event.seriesStatus!=='cancelled'&&event.status!=='cancelled')
  .map(event=>({event,parts:berlinParts(event.startsAt),time:new Date(event.startsAt).getTime()}))
  .filter(entry=>entry.parts&&Number.isFinite(entry.time))
  .sort((a,b)=>a.time-b.time);
 const nextEvent=eventList[0]||null;
 const planList=(Array.isArray(plans)?plans:[]).filter(isPlainObject);
 const goalPlan=planList.find(entry=>typeof entry.goal==='string'&&entry.goal.trim().length>0);
 const goal=goalPlan?goalPlan.goal.trim():'';
 /** @type {Array<{id:string,label:string,detail:string,prompt:string}>} */
 const starters=[];

 if(nextEvent&&nextEvent.parts){
  const {weekday,date,time}=nextEvent.parts;
  const rawTitle=typeof nextEvent.event.title==='string'?nextEvent.event.title.trim():'';
  const title=rawTitle||'Training';
  const teamName=typeof nextEvent.event.teamName==='string'?nextEvent.event.teamName.trim():'';
  starters.push({
   id:'next-plan',
   label:clipped(`Plan für ${title} am ${weekday}`,STARTER_TEXT_MAX),
   detail:clipped(`${weekday}, ${date} · ${time}${teamName?` · ${teamName}`:''}`,STARTER_TEXT_MAX),
   prompt:clipped(`Plan für ${title} am ${weekday}, ${date}, ${time}${teamName?` (${teamName})`:''}.`,STARTER_PROMPT_MAX),
  });
  starters.push({
   id:'attendance',
   label:clipped(`Wer hat für ${weekday} zugesagt?`,STARTER_TEXT_MAX),
   detail:clipped(`Zusagen und offene Rückmeldungen zu „${title}“`,STARTER_TEXT_MAX),
   prompt:clipped(`Wer hat für ${title} am ${weekday} zugesagt und wer fehlt?`,STARTER_PROMPT_MAX),
  });
 }
 if(goal){
  starters.push({
   id:'ideas',
   label:clipped(`Übungsideen für ${goal}`,STARTER_TEXT_MAX),
   detail:'Drei Übungen aus der Bibliothek',
   prompt:clipped(`Drei Übungsideen zum Schwerpunkt ${goal}.`,STARTER_PROMPT_MAX),
  });
 }
 if(planList.length){
  starters.push({
   id:'lighter',
   label:'Letzte Einheit leichter machen',
   detail:clipped(goal?`${goal} anpassen`:'Letzte Einheit anpassen',STARTER_TEXT_MAX),
   prompt:clipped(goal?`Mach die letzte Einheit leichter (${goal}).`:'Mach die letzte Einheit leichter.',STARTER_PROMPT_MAX),
  });
 }
 if(starters.length<2){
  starters.push({
   id:'overview',
   label:'Was steht als Nächstes an?',
   detail:'Termine, offene Planungen und letzte Einheit',
   prompt:'Was steht als Nächstes an: nächste Termine, offene Planungen und die letzte Einheit?',
  });
 }
 return starters.slice(0,STARTER_LIMIT);
}
