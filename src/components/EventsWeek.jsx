import {useEffect,useMemo,useState} from 'react';
import {apiFetch} from '../lib/api.js';
import {Badge} from '@/components/ui/badge';
import {Button} from '@/components/ui/button';
import {cn} from '@/lib/utils';
import {DEFAULT_TIME_ZONE,EVENT_KIND_LABELS,addDays,localDate,validTimeZone,weekDays,weekRange} from '../../shared/events.mjs';
import {CalendarPlus,Check,ChevronDown,ChevronLeft,ChevronRight,ChevronUp,Circle,HelpCircle,LoaderCircle,MapPin,Repeat,TriangleAlert,User,Users,X} from 'lucide-react';

// Wochenansicht der Termine: sieben Tage Montag bis Sonntag, kompakte Karten
// mit Rückmeldestand, Wochenwechsel und die Zustände Laden/Fehler/leere Woche.
// Die Daten kommen aus GET /api/events/week; die Terminliste bleibt unberührt.

const weekdayFmt=new Intl.DateTimeFormat('de-DE',{weekday:'short',timeZone:'UTC'});
const dayFmt=new Intl.DateTimeFormat('de-DE',{day:'2-digit',month:'short',timeZone:'UTC'});
const timeFormats=new Map();
function timeFormatter(timeZone){
 let fmt=timeFormats.get(timeZone);
 if(!fmt){fmt=new Intl.DateTimeFormat('de-DE',{hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone});timeFormats.set(timeZone,fmt)}
 return fmt;
}
// Mittagszeit in UTC: der Kalendertag bleibt beim Formatieren unverändert,
// unabhängig von der Zeitzone des Geräts.
const atNoon=date=>new Date(`${date}T12:00:00.000Z`);

export function deviceTimeZone(){
 try{const zone=Intl.DateTimeFormat().resolvedOptions().timeZone;if(validTimeZone(zone))return zone}catch{/* ohne Intl gilt Berlin */}
 return DEFAULT_TIME_ZONE;
}

// Titelbereich in Zahlen, damit die Breite kaum schwankt: 14.–20.12.2026,
// 30.11.–6.12.2026, über den Jahreswechsel 28.12.2026–3.1.2027.
export function formatWeekRange(week){
 const start=atNoon(week.startDate),end=atNoon(week.endDate);
 const startYear=start.getUTCFullYear(),endYear=end.getUTCFullYear();
 const pad=value=>String(value).padStart(2,'0');
 const startMonth=pad(start.getUTCMonth()+1),endMonth=pad(end.getUTCMonth()+1);
 const startDay=pad(start.getUTCDate()),endDay=pad(end.getUTCDate());
 if(startYear===endYear&&startMonth===endMonth)return `${startDay}.–${endDay}.${startMonth}.${startYear}`;
 if(startYear===endYear)return `${startDay}.${startMonth}.–${endDay}.${endMonth}.${startYear}`;
 return `${startDay}.${startMonth}.${startYear}–${endDay}.${endMonth}.${endYear}`;
}

// Ganztägige Termine zuerst (reserviert), danach Beginn, Ende und Titel.
export function byTime(a,b){
 return (Number(b?.allDay===true)-Number(a?.allDay===true))
  ||Date.parse(a.startsAt)-Date.parse(b.startsAt)
  ||Date.parse(a.endsAt||a.startsAt)-Date.parse(b.endsAt||b.startsAt)
  ||String(a.title||'').localeCompare(String(b.title||''),'de');
}

export function timeLabel(event,timeZone){
 if(event?.allDay===true)return 'Ganztägig';
 const start=Date.parse(event?.startsAt);
 if(!Number.isFinite(start))return '';
 const fmt=timeFormatter(timeZone);
 const text=fmt.format(new Date(start));
 const end=event?.endsAt?Date.parse(event.endsAt):NaN;
 return Number.isFinite(end)?`${text}–${fmt.format(new Date(end))}`:text;
}

function WeekNav({week,isCurrent,onPrev,onNext,onToday}){
 const arrow='size-11 shrink-0';
 return <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
  <div className="grid grid-cols-[44px_minmax(0,1fr)_44px] items-center gap-2 sm:flex sm:items-center sm:gap-3">
   <Button type="button" variant="outline" size="icon" className={arrow} aria-label="Vorherige Woche" onClick={onPrev}><ChevronLeft/></Button>
   <div className="min-w-0 text-center sm:w-[21.5rem] sm:shrink-0 sm:text-left">
    <p id="week-title" className="flex items-center justify-center gap-1.5 text-[11px] font-semibold uppercase leading-4 tracking-[.09em] text-muted-foreground sm:justify-start">
     <span className="whitespace-nowrap">{`KW ${week.isoWeek}`}</span>
     {isCurrent&&<span className="flex items-center gap-1.5 whitespace-nowrap"><span aria-hidden="true" className="size-1.5 rounded-full bg-primary"/>Diese Woche</span>}
    </p>
    <h3 className="weeknav__range mt-0.5 truncate whitespace-nowrap font-display text-[1.35rem] font-semibold leading-[1.05] tabular-nums sm:text-[1.6rem]">{formatWeekRange(week)}</h3>
   </div>
   <Button type="button" variant="outline" size="icon" className={arrow} aria-label="Nächste Woche" onClick={onNext}><ChevronRight/></Button>
  </div>
  <span aria-hidden="true" className="hidden sm:block sm:flex-1"/>
  <Button type="button" variant="outline" size="sm" className="min-h-11 self-end sm:ml-auto sm:min-h-9 sm:self-auto" disabled={isCurrent} onClick={onToday}>Diese Woche</Button>
 </div>;
}

function WeekSkeleton(){
 return <div className="space-y-3">
  <p role="status" className="flex min-h-5 items-center gap-2 text-sm text-muted-foreground"><LoaderCircle className="size-4 shrink-0 motion-safe:animate-spin" aria-hidden="true"/>Wochenansicht wird geladen …</p>
  <ol className="week-grid" aria-hidden="true">
   {Array.from({length:7},(_,index)=><li key={index} className="week-day flex min-h-[132px] flex-col overflow-hidden rounded-[14px] border border-border bg-[#f8faf6]">
    <span className="week-day__head flex flex-col gap-1.5 border-b border-border bg-[#f4f7f1] px-[11px] pb-[9px] pt-2.5">
     <span className="block h-3 w-8 rounded bg-secondary motion-safe:animate-pulse"/>
     <span className="block h-6 w-20 rounded bg-secondary motion-safe:animate-pulse"/>
    </span>
    <span className="week-day__body flex flex-1 flex-col gap-2 p-[9px]">
     <span className="block h-[76px] rounded-[10px] bg-secondary/60 motion-safe:animate-pulse"/>
     <span className="block h-[76px] rounded-[10px] bg-secondary/60 motion-safe:animate-pulse"/>
    </span>
   </li>)}
  </ol>
 </div>;
}

function WeekError({message,onRetry,onShowList}){
 return <div role="alert" className="flex flex-col gap-3 rounded-xl border border-destructive/25 border-l-[3px] border-l-destructive bg-card px-4 py-4 sm:flex-row sm:items-start">
  <TriangleAlert className="mt-0.5 hidden size-4 shrink-0 text-destructive sm:block" aria-hidden="true"/>
  <div className="min-w-0 flex-1 space-y-1">
   <p className="flex items-center gap-2 text-sm font-semibold"><TriangleAlert className="size-4 shrink-0 text-destructive sm:hidden" aria-hidden="true"/>Die Woche konnte nicht geladen werden.</p>
   <p className="text-xs leading-relaxed text-muted-foreground">{message||'Die Termine dieser Woche sind gerade nicht abrufbar. Prüfe die Verbindung und versuche es erneut.'}</p>
  </div>
  <div className="flex flex-wrap gap-2 sm:shrink-0">
   <Button type="button" variant="outline" className="min-h-11 sm:min-h-9" onClick={onRetry}>Erneut versuchen</Button>
   <Button type="button" variant="ghost" className="min-h-11 sm:min-h-9" onClick={onShowList}>Zur Liste wechseln</Button>
  </div>
 </div>;
}

function WeekEmptyHint({canManage,onCreate}){
 return <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3">
  <p className="min-w-0 text-sm leading-relaxed text-muted-foreground">{canManage?'Diese Woche sind keine Termine eingetragen. Andere Woche wählen oder einen Termin anlegen.':'Diese Woche sind keine Termine eingetragen. Wechsle die Woche, um andere Termine zu sehen.'}</p>
  {canManage&&onCreate&&<Button type="button" variant="outline" className="min-h-11 shrink-0" onClick={onCreate}><CalendarPlus/>Termin anlegen</Button>}
 </div>;
}

function ResponseCounts({event}){
 if(event.cancelledAt)return <span className="flex flex-wrap items-center gap-1.5"><Badge variant="destructive">Abgesagt</Badge></span>;
 const summary=event.summary||{};
 const accepted=Number(summary.accepted)||0,maybe=Number(summary.maybe)||0,declined=Number(summary.declined)||0,open=Number(summary.open)||0,total=Number(summary.total)||0;
 if(!total)return <span className="flex items-center gap-1 text-[11.5px] leading-4 text-muted-foreground"><Users className="size-3 shrink-0" aria-hidden="true"/>Keine Mannschaft zugeordnet</span>;
 const chip='inline-flex items-center gap-[3px] whitespace-nowrap rounded-[5px] border px-1 py-px text-[11px] font-semibold leading-4 tabular-nums';
 return <span role="group" aria-label={`Rückmeldung: ${accepted} zugesagt, ${maybe} vielleicht, ${declined} abgesagt, ${open} offen von ${total}`} className="flex flex-wrap gap-[3px]">
  <span aria-hidden="true" className={cn(chip,'border-primary/[.14] bg-secondary text-[#0f3b26]')}><Check className="size-3" strokeWidth={2.6}/>{`${accepted} zu`}</span>
  {maybe>0&&<span aria-hidden="true" className={cn(chip,'border-accent-foreground/12 bg-accent text-accent-foreground')}><HelpCircle className="size-3" strokeWidth={2.6}/>{`${maybe} vielleicht`}</span>}
  <span aria-hidden="true" className={cn(chip,'border-destructive/[.16] bg-destructive/10 text-destructive')}><X className="size-3" strokeWidth={2.6}/>{`${declined} ab`}</span>
  {open>0&&<span aria-hidden="true" className={cn(chip,'border-[#c3cec1] bg-transparent text-muted-foreground')}><Circle className="size-3" strokeWidth={2.4}/>{`${open} offen`}</span>}
 </span>;
}

function EventWeekCard({event,timeZone,onOpen}){
 const cancelled=!!event.cancelledAt;
 const kindLabel=EVENT_KIND_LABELS[event.kind]||EVENT_KIND_LABELS.other;
 const trainers=(Array.isArray(event.trainers)?event.trainers:[]).map(trainer=>trainer?.name).filter(Boolean).join(', ');
 const location=typeof event.location==='string'?event.location.trim():'';
 const meta=[location,trainers].filter(Boolean).join(' · ');
 const allDay=event.allDay===true;
 // `relative` hält den visuell verborgenen Text und andere absolute Kinder
 // innerhalb der Karte; sonst ragt er aus dem scrollenden Raster heraus.
 return <button type="button" onClick={()=>onOpen?.(event)} className={cn('event-card relative flex min-h-11 w-full flex-col items-stretch gap-[5px] rounded-[10px] border border-border bg-card px-2.5 pb-2.5 pt-[9px] text-left transition-colors hover:border-primary/45 hover:bg-[#fdfefd] focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50',cancelled&&'border-[#dfe5dc] bg-[#f4f7f1] hover:border-[#dfe5dc] hover:bg-[#f4f7f1]')}>
  <span className="flex flex-wrap items-center justify-between gap-1.5">
   <span className={cn('event-card__time whitespace-nowrap text-xs font-semibold leading-4 tabular-nums',allDay&&'text-primary')}>{timeLabel(event,timeZone)}</span>
   <Badge variant={event.kind==='match'?'default':event.kind==='training'?'secondary':'outline'}>{kindLabel}{event.seriesId&&<Repeat role="img" aria-label="Serientermin"/>}</Badge>
  </span>
  <span className="event-card__title line-clamp-2 font-display text-[1.06rem] font-semibold leading-[1.12] hyphens-auto max-md:text-[1.22rem]">{event.title}</span>
  {meta&&<span className="event-card__meta flex min-w-0 items-center gap-1 text-xs leading-4 text-muted-foreground">
   {location?<MapPin className="size-3 shrink-0" aria-hidden="true"/>:<User className="size-3 shrink-0" aria-hidden="true"/>}
   <span className="truncate">{meta}</span>
  </span>}
  <ResponseCounts event={event}/>
  <span className="sr-only">Details öffnen</span>
 </button>;
}

function WeekDayColumn({day,isToday,isPast,expanded,onToggleMore,onOpenEvent,timeZone}){
 const events=day.events;
 const hiddenCount=events.length-3;
 const bodyClass='week-day__body flex flex-1 flex-col gap-2 p-[9px]';
 return <li className={cn('week-day flex min-h-[132px] flex-col overflow-hidden rounded-[14px] border border-border bg-[#f8faf6]',isToday&&'border-primary ring-1 ring-primary',isPast&&!isToday&&'border-[#dfe5dc] bg-[#eef1ea] max-sm:[&_.event-card]:border-[#e0e6dd] max-sm:[&_.event-card]:bg-[#eef1ea]')} data-date={day.date} data-expanded={expanded?'true':'false'}>
  <div className={cn('week-day__head flex items-center justify-between gap-1.5 border-b border-border bg-[#f4f7f1] px-[11px] pb-[9px] pt-2.5',isToday&&'border-sidebar-border bg-sidebar')}>
   <span className="flex min-w-0 flex-col gap-0.5 max-sm:flex-row max-sm:items-baseline max-sm:gap-1.5">
    <span className={cn('week-day__wd flex items-center gap-1.5 text-[11px] font-bold uppercase leading-4 tracking-[.09em] text-muted-foreground',isToday&&'text-brand-lime')}>
     {weekdayFmt.format(atNoon(day.date))}
     {isToday&&<span className="rounded-[4px] bg-accent px-[5px] text-[10px] font-bold leading-4 tracking-normal text-accent-foreground">Heute</span>}
    </span>
    <span className={cn('week-day__date font-display text-[1.5rem] font-semibold leading-[1.05] tabular-nums max-sm:text-[1.3rem]',isToday&&'text-white',isPast&&!isToday&&'text-muted-foreground')}>{dayFmt.format(atNoon(day.date))}</span>
   </span>
   {events.length>0&&<>
    <span className={cn('week-day__count mt-px hidden shrink-0 rounded-full bg-secondary px-[9px] text-[11px] font-semibold leading-4 tabular-nums text-secondary-foreground sm:inline',isToday&&'bg-white/[.13] text-brand-lime')}>{events.length}</span>
    <span className={cn('shrink-0 text-[11px] leading-4 tabular-nums text-muted-foreground sm:hidden',isToday&&'text-brand-lime')}>{events.length===1?'1 Termin':`${events.length} Termine`}</span>
   </>}
  </div>
  <div className={bodyClass}>
   {events.length===0
    ?<p className="week-day__empty flex min-h-16 items-center justify-center rounded-[10px] border border-dashed border-[#c3cec1] bg-white/35 px-2 text-center text-xs text-muted-foreground">Keine Termine</p>
    :events.map(event=><EventWeekCard key={event.id} event={event} timeZone={timeZone} onOpen={onOpenEvent}/>)}
   {hiddenCount>0&&<button type="button" className="week-more flex min-h-[34px] w-full items-center justify-center gap-1 rounded-[9px] border border-dashed border-[#b9c6b7] px-1.5 py-1 text-xs font-semibold text-primary transition-colors hover:border-solid hover:bg-secondary focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50" aria-expanded={expanded} onClick={()=>onToggleMore(day.date)}>
    {expanded?<><ChevronUp className="size-3.5 shrink-0" aria-hidden="true"/>Weniger anzeigen</>:<><ChevronDown className="size-3.5 shrink-0" aria-hidden="true"/>{hiddenCount===1?'1 weiterer Termin':`${hiddenCount} weitere Termine`}</>}
   </button>}
  </div>
 </li>;
}

function WeekGrid({days,today,expanded,onToggleMore,onOpenEvent,timeZone}){
 return <ol className="week-grid rounded-[14px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40" aria-label="Termine der Woche" tabIndex={0}>
  {days.map(day=><WeekDayColumn key={day.date} day={day} isToday={day.date===today} isPast={day.date<today} expanded={expanded.has(day.date)} onToggleMore={onToggleMore} onOpenEvent={onOpenEvent} timeZone={timeZone}/>)}
 </ol>;
}

export default function EventsWeek({workspaceId,teamFilter='all',canManage=false,reloadKey=0,selectedId=null,weekStart:weekStartProp,onWeekChange,onSelectedEvent,onCountChange,onOpenEvent,onCreate,onShowList}){
 const [timeZone]=useState(deviceTimeZone);
 // Tagesgrenze „heute“ in der Zeitzone der Woche; nach Mitternacht wird sie
 // beim nächsten Rendern neu bestimmt.
 const today=localDate(Date.now(),timeZone);
 const currentWeek=useMemo(()=>weekRange(null,{timeZone}),[timeZone,today]);
 // Ohne Steuerung von außen merkt sich die Ansicht die Woche selbst; Events
 // reicht sie durch, damit der Wechsel Liste ↔ Woche sie behält.
 const [ownWeekStart,setOwnWeekStart]=useState(()=>weekRange(null,{timeZone})?.startDate||null);
 const weekStart=weekStartProp??ownWeekStart;
 const changeWeek=next=>{setOwnWeekStart(next);onWeekChange?.(next)};
 const [state,setState]=useState({status:'loading',data:null,error:''});
 const [attempt,setAttempt]=useState(0);
 const [expanded,setExpanded]=useState(()=>new Set());
 // Titel und Datumsrechnung kommen aus der angeforderten Woche, nicht aus der
 // Antwort: der Wechsel wirkt ohne Textflackern, auch während des Ladens.
 const shownWeek=useMemo(()=>weekRange(weekStart,{timeZone}),[weekStart,timeZone]);

 useEffect(()=>{
  if(!shownWeek)return undefined;
  const controller=new AbortController();
  setState({status:'loading',data:null,error:''});
  apiFetch(`/api/events/week?week=${encodeURIComponent(shownWeek.startDate)}&tz=${encodeURIComponent(timeZone)}`,{workspaceId,signal:controller.signal})
   .then(data=>{
    if(controller.signal.aborted)return;
    if(!data||!Array.isArray(data.days))throw Error('Die Wochenansicht hat eine unerwartete Antwort geliefert.');
    setState({status:'ready',data,error:''});
   })
   .catch(error=>{
    if(controller.signal.aborted||error?.name==='AbortError')return;
    setState({status:'error',data:null,error:error?.message||''});
   });
  return ()=>controller.abort();
 },[workspaceId,shownWeek,timeZone,reloadKey,attempt]);

 // Aufgeklappte Tage gelten nur für die angezeigte Woche und den Filter.
 useEffect(()=>{setExpanded(new Set())},[weekStart,teamFilter]);

 const filteredDays=useMemo(()=>{
  if(state.status!=='ready'||!shownWeek)return [];
  const days=weekDays(shownWeek);
  const byDate=new Map(days.map(day=>[day.date,day]));
  for(const source of state.data.days){
   const target=byDate.get(source?.date);
   if(!target)continue;
   target.events=(Array.isArray(source.events)?source.events:[]).filter(event=>teamFilter==='all'||event.teamId===teamFilter);
  }
  for(const day of days)day.events.sort(byTime);
  return days;
 },[state,shownWeek,teamFilter]);
 const count=useMemo(()=>filteredDays.reduce((sum,day)=>sum+day.events.length,0),[filteredDays]);

 // Der offene Detaildialog bekommt den frisch geladenen Termin, etwa nach
 // einer Rückmeldung, auch wenn er nicht in der Listenantwort liegt.
 useEffect(()=>{
  if(!selectedId||state.status!=='ready')return;
  for(const day of filteredDays){
   const match=day.events.find(event=>event.id===selectedId);
   if(match){onSelectedEvent?.(match);break}
  }
 },[filteredDays,state.status,selectedId,onSelectedEvent]);

 useEffect(()=>{
  onCountChange?.(state.status==='ready'?count:null);
 },[count,state.status,onCountChange]);
 useEffect(()=>()=>{onCountChange?.(null)},[onCountChange]);

 function toggleMore(date){
  setExpanded(current=>{
   const next=new Set(current);
   if(next.has(date))next.delete(date);else next.add(date);
   return next;
  });
 }

 return <section aria-labelledby="week-title" aria-busy={state.status==='loading'} className="space-y-4">
  {shownWeek&&<WeekNav week={shownWeek} isCurrent={shownWeek.startDate===(currentWeek?.startDate||'')} onPrev={()=>changeWeek(addDays(weekStart,-7)||weekStart)} onNext={()=>changeWeek(addDays(weekStart,7)||weekStart)} onToday={()=>changeWeek(currentWeek?.startDate||null)}/>}
  {state.status==='loading'&&<WeekSkeleton/>}
  {state.status==='error'&&<WeekError message={state.error} onRetry={()=>setAttempt(value=>value+1)} onShowList={onShowList}/>}
  {state.status==='ready'&&count===0&&<WeekEmptyHint canManage={canManage} onCreate={onCreate}/>}
  {state.status==='ready'&&<div className="handoff-in"><WeekGrid days={filteredDays} today={today} expanded={expanded} onToggleMore={toggleMore} onOpenEvent={onOpenEvent} timeZone={timeZone}/></div>}
 </section>;
}
