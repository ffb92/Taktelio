import {addDays,DEFAULT_TIME_ZONE,validTimeZone,weekRange,zonedTimeToUtc} from './events.mjs';

export const SERIES_FREQUENCIES=['weekly','biweekly','monthly'];
export const WEEKDAY_LABELS={1:'Mo',2:'Di',3:'Mi',4:'Do',5:'Fr',6:'Sa',7:'So'};

export function validRepeatInput(value){
 if(!SERIES_FREQUENCIES.includes(value?.frequency))return null;
 const {frequency,weekdays=[],dayOfMonth=null,endsOn=null,timeZone=DEFAULT_TIME_ZONE}=value;
 if(!validTimeZone(timeZone)||!Array.isArray(weekdays)||(endsOn!==null&&!addDays(endsOn,0)))return null;
 if(frequency==='monthly'){
  if(weekdays.length||!Number.isInteger(dayOfMonth)||dayOfMonth<1||dayOfMonth>31)return null;
 }else{
  if(dayOfMonth!==null||!weekdays.length||weekdays.length>7||new Set(weekdays).size!==weekdays.length)return null;
  if(!weekdays.every(day=>Number.isInteger(day)&&day>=1&&day<=7))return null;
 }
 return {frequency,weekdays:[...weekdays].sort((a,b)=>a-b),dayOfMonth,endsOn,timeZone};
}

const weekday=date=>new Date(date).getUTCDay()||7;
function monthlyDate(date,dayOfMonth){
 const [year,month]=date.split('-').map(Number);
 const last=new Date(Date.UTC(year,month,0)).getUTCDate();
 return date.slice(0,8)+String(Math.min(dayOfMonth,last)).padStart(2,'0');
}

export function resolveSeriesStart(repeat,startDate){
 const rule=validRepeatInput(repeat);
 if(!rule||!addDays(startDate,0))return null;
 // Der Zweiwochentakt beginnt erst in der Woche des ersten Treffers.
 const frequency=rule.frequency==='biweekly'?'weekly':rule.frequency;
 const [firstDate]=seriesSlots({...rule,frequency,startsOn:startDate},{to:addDays(startDate,31)});
 if(!firstDate||(rule.endsOn&&(rule.endsOn<firstDate||rule.endsOn>addDays(firstDate,730))))return null;
 return {startsOn:firstDate,firstDate};
}

/**
 * @param {{frequency:string,weekdays:number[],dayOfMonth:number|null,startsOn:string,endsOn:string|null}} series
 * @param {{from?:string,to?:string}} [options]
 */
export function seriesSlots({frequency,weekdays,dayOfMonth,startsOn,endsOn},{from=startsOn,to}={}){
 const slots=[];
 const until=endsOn&&(!to||endsOn<to)?endsOn:to;
 let date=from>startsOn?from:startsOn;
 if(frequency==='monthly'){
  while(slots.length<366&&(!until||date<=until)){
   const slot=monthlyDate(date,dayOfMonth);
   if(slot>=date&&(!until||slot<=until))slots.push(slot);
   date=addDays(monthlyDate(date,31),1);
  }
 }else{
  const monday=Date.parse(addDays(startsOn,1-weekday(startsOn)));
  while(slots.length<366&&(!until||date<=until)){
   const week=Math.floor((Date.parse(date)-monday)/(7*86400000));
   if((frequency==='weekly'||week%2===0)&&weekdays.includes(weekday(date)))slots.push(date);
   date=addDays(date,1);
  }
 }
 return slots;
}

export function seriesHorizon(now,timeZone){
 return addDays(weekRange(null,{timeZone,now}).endDate,84);
}

export function slotInstant(slot,startsTime,timeZone){
 const [year,month,day]=slot.split('-').map(Number);
 const [hour,minute,second]=startsTime.split(':').map(Number);
 return new Date(zonedTimeToUtc({year,month,day,hour,minute,second},timeZone)).toISOString();
}

export function seriesLabel({frequency,weekdays,dayOfMonth,endsOn}){
 let label=`Jeden Monat am ${dayOfMonth}.`;
 if(frequency!=='monthly'){
  const days=weekdays.map(day=>WEEKDAY_LABELS[day]);
  const rhythm=frequency==='weekly'?'Jede Woche':'Alle zwei Wochen';
  label=rhythm+' '+new Intl.ListFormat('de').format(days);
 }
 return label+' · '+(endsOn?'bis '+endsOn.split('-').reverse().join('.'):'unbegrenzt');
}
