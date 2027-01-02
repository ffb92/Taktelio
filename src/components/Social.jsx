import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {AlertCircle,Check,Download,Image as ImageIcon,LoaderCircle,RefreshCw,Scissors,Share2,Trash2,Upload} from 'lucide-react';
import {apiFetch} from '../lib/api.js';
import {notify} from '../lib/toast.js';
import {Button} from '@/components/ui/button';
import {Card} from '@/components/ui/card';
import {Input} from '@/components/ui/input';
import {Label} from '@/components/ui/label';
import {NativeSelect} from '@/components/ui/native-select';
import {cn} from '@/lib/utils';
import {renderMatchday as renderMatchdayDefault} from '../lib/matchday-render.js';
import {downloadBlob,shareBlob} from '../lib/tactic-export.js';
import {
 SOCIAL_MOODS,SOCIAL_TEMPLATES,SOCIAL_TEXT_LIMITS,
 SOCIAL_LOGO_MAX_BYTES,SOCIAL_CUTOUT_MAX_BYTES,
 opponentKey,monogram,matchdayFilename,
} from '../../shared/social.mjs';
import {DEFAULT_TIME_ZONE,zonedParts} from '../../shared/events.mjs';

const DEFAULT_MOOD='flutlicht';
const DEFAULT_TEMPLATE='poster';
// fal 60 s + Download 30 s + Upload 20 s: der Client muss laenger warten als
// der Standard-Timeout von 25 s, sonst bricht ein laufender Lauf ab und ein
// erneuter Versuch kann einen zweiten bezahlten fal-Aufruf ausloesen.
export const SOCIAL_BACKGROUND_TIMEOUT_MS=110000;
const BACKGROUND_FAILED='Der Hintergrund konnte nicht erzeugt werden. Bitte später erneut versuchen.';
const EMPTY_TEXT='Keine kommenden Spiele gefunden. Termine unter Termine anlegen oder importieren.';
const FALLBACK_MOODS=SOCIAL_MOODS.map(({id,label})=>({id,label}));
const dateFmt=new Intl.DateTimeFormat('de-DE',{weekday:'long',day:'2-digit',month:'2-digit',year:'numeric',timeZone:DEFAULT_TIME_ZONE});
const dayFmt=new Intl.DateTimeFormat('de-DE',{day:'2-digit',timeZone:DEFAULT_TIME_ZONE});
const monthFmt=new Intl.DateTimeFormat('de-DE',{month:'short',timeZone:DEFAULT_TIME_ZONE});
const timeFmt=new Intl.DateTimeFormat('de-DE',{hour:'2-digit',minute:'2-digit',timeZone:DEFAULT_TIME_ZONE});

const pad2=value=>String(value).padStart(2,'0');
const emptyForm={team:'',opponent:'',isHome:'',date:'',time:'',competition:'',location:''};

function dateTimeInputs(startsAt){
 const ms=Date.parse(startsAt);
 if(!Number.isFinite(ms))return {date:'',time:''};
 const parts=zonedParts(ms,DEFAULT_TIME_ZONE);
 return {
  date:`${parts.year}-${pad2(parts.month)}-${pad2(parts.day)}`,
  time:`${pad2(parts.hour)}:${pad2(parts.minute)}`,
 };
}

function formFromMatch(match){
 const {date,time}=dateTimeInputs(match?.startsAt);
 return {
  team:match?.teamName||'',
  opponent:match?.opponent||'',
  isHome:match?.isHome===true?'home':match?.isHome===false?'away':'',
  date,
  time,
  competition:match?.competition||'',
  location:match?.location||'',
 };
}

function matchMeta(match){
 const ms=Date.parse(match?.startsAt);
 const day=Number.isFinite(ms)?dayFmt.format(new Date(ms)):'';
 const month=Number.isFinite(ms)?monthFmt.format(new Date(ms)):'';
 const date=Number.isFinite(ms)?dateFmt.format(new Date(ms)):'';
 const time=Number.isFinite(ms)?timeFmt.format(new Date(ms)):'';
 const home=match?.isHome===true?'Heimspiel':match?.isHome===false?'Auswärtsspiel':'';
 return {day,month,date,time,home};
}

function workspaceHeaders(workspaceId){
 return workspaceId?{'x-workspace-id':workspaceId}:{};
}

function Section({title,subtitle,children}){
 return <Card className="min-w-0 gap-3 p-4 sm:p-5">
  <div className="min-w-0">
   <h3 className="text-sm font-semibold">{title}</h3>
   {subtitle&&<p className="mt-0.5 text-xs text-muted-foreground">{subtitle}</p>}
  </div>
  {children}
 </Card>;
}

export default function Social({workspaceId,user,initialEventId=null,onEventHandled,renderMatchday:renderDay=renderMatchdayDefault}){
 const [overview,setOverview]=useState({status:'loading',club:null,moods:FALLBACK_MOODS,matches:[],error:''});
 const [loadKey,setLoadKey]=useState(0);
 const [selectedId,setSelectedId]=useState(null);
 const [form,setForm]=useState(emptyForm);
 const [template,setTemplate]=useState(DEFAULT_TEMPLATE);
 const [mood,setMood]=useState(DEFAULT_MOOD);
 const [bgState,setBgState]=useState({status:'idle',error:'',fresh:false,teamId:'',mood:''});
 const [previews,setPreviews]=useState({status:'idle',feed:null,story:null,error:''});
 const [opponentLogos,setOpponentLogos]=useState(()=>new Map());
 const [exporting,setExporting]=useState('');
 const [logoBusy,setLogoBusy]=useState(false);
 const [logoError,setLogoError]=useState('');
 const initialRef=useRef(initialEventId||null);
 const handledRef=useRef(false);
 const onHandledRef=useRef(onEventHandled);
 onHandledRef.current=onEventHandled;
 const requestTicket=useRef(0);
 const renderTicket=useRef(0);
 const feedCanvasRef=useRef(null);
 const storyCanvasRef=useRef(null);
 const uploadInput=useRef(null);
 const cutoutInput=useRef(null);

 function finishInitial(){
  if(handledRef.current||!initialRef.current)return;
  handledRef.current=true;
  initialRef.current=null;
  onHandledRef.current?.();
 }

 useEffect(()=>{
  const controller=new AbortController(),{signal}=controller;
  setOverview(old=>({...old,status:'loading',error:''}));
  setLogoError('');
  async function load(){
   const wanted=initialRef.current;
   let data=null;
   try{
    if(wanted){
     try{
      data=await apiFetch('/api/social?eventId='+encodeURIComponent(wanted),{workspaceId,signal});
     }catch(error){
      if(error?.name==='AbortError'||signal.aborted)return;
      // Der Termin kann inzwischen geloescht oder unsichtbar sein: die Seite
      // bleibt mit der normalen Terminliste nutzbar.
      data=await apiFetch('/api/social',{workspaceId,signal});
     }
    }else{
     data=await apiFetch('/api/social',{workspaceId,signal});
    }
   }catch(error){
    if(error?.name==='AbortError'||signal.aborted)return;
    finishInitial();
    setOverview(old=>({...old,status:'error',error:error?.message||'Die Matchday-Bilder konnten nicht geladen werden.'}));
    return;
   }
   if(signal.aborted)return;
   const matches=Array.isArray(data?.matches)?data.matches:[];
   const moods=Array.isArray(data?.moods)&&data.moods.length?data.moods:FALLBACK_MOODS;
   const club=data?.club||{id:workspaceId,name:'',logo:null};
   let pick=matches[0]||null;
   if(wanted){
    const found=matches.find(match=>match.id===wanted);
    if(found)pick=found;
    finishInitial();
   }
   setOverview({status:'ready',club,moods,matches,error:''});
   const logos=new Map();
   for(const match of matches){
    const key=opponentKey(match.opponent||'');
    if(key&&match.opponentLogo)logos.set(key,match.opponentLogo);
   }
   setOpponentLogos(logos);
   setSelectedId(pick?.id||null);
   setForm(pick?formFromMatch(pick):emptyForm);
   setBgState({status:'idle',error:'',fresh:false,teamId:'',mood:''});
  }
  load();
  return()=>controller.abort();
 },[workspaceId,loadKey]);

 const matches=overview.matches;
 const moods=overview.moods;
 const club=overview.club;
 const selectedMatch=useMemo(()=>matches.find(match=>match.id===selectedId)||null,[matches,selectedId]);
 const backgroundUrl=selectedMatch?.backgrounds?.[mood]||null;
 const currentOpponentKey=opponentKey(form.opponent||'');
 const opponentLogo=currentOpponentKey?opponentLogos.get(currentOpponentKey)||null:null;

 const requestBackground=useCallback(async({teamId,mood:moodId,fresh=false})=>{
  const ticket=++requestTicket.current;
  setBgState({status:'loading',error:'',fresh,teamId,mood:moodId});
  try{
   const data=await apiFetch('/api/social?action=background',{
    workspaceId,
    body:{teamId,mood:moodId,...(fresh?{fresh:true}:{})},
    timeoutMs:SOCIAL_BACKGROUND_TIMEOUT_MS,
   });
   const background=data?.background;
   if(!background?.url)throw Error(BACKGROUND_FAILED);
   if(ticket!==requestTicket.current)return;
   setOverview(old=>{
    if(old.status!=='ready')return old;
    return {
     ...old,
     matches:old.matches.map(match=>match.teamId===teamId
      ?{...match,backgrounds:{...match.backgrounds,[moodId]:background.url}}
      :match),
    };
   });
   setBgState({status:'idle',error:'',fresh:false,teamId:'',mood:''});
  }catch(error){
   if(ticket!==requestTicket.current)return;
   setBgState({status:'error',error:error?.message||BACKGROUND_FAILED,fresh,teamId,mood:moodId});
  }
 },[workspaceId]);

 useEffect(()=>{
  if(!selectedMatch)return undefined;
  const url=selectedMatch.backgrounds?.[mood];
  if(url){
   requestTicket.current++;
   setBgState(old=>(old.status==='idle'&&!old.error&&!old.fresh?old:{status:'idle',error:'',fresh:false,teamId:'',mood:''}));
   return ()=>{requestTicket.current++};
  }
  requestBackground({teamId:selectedMatch.teamId,mood,fresh:false});
  return ()=>{requestTicket.current++};
 },[selectedMatch?.id,mood,requestBackground]);

 const isHomeValue=form.isHome==='home'?true:form.isHome==='away'?false:null;
 const previewData=useMemo(()=>({
  team:form.team,
  opponent:form.opponent,
  competition:form.competition,
  location:form.location,
  clubName:club?.name||'',
  isHome:isHomeValue,
  date:form.date,
  time:form.time,
 }),[form.team,form.opponent,form.competition,form.location,club?.name,isHomeValue,form.date,form.time]);

 useEffect(()=>{
  if(!selectedMatch||!backgroundUrl||bgState.status!=='idle'){
   renderTicket.current++;
   setPreviews(old=>(old.status==='idle'&&!old.feed&&!old.story&&!old.error?old:{status:'idle',feed:null,story:null,error:''}));
   return undefined;
  }
  const ticket=++renderTicket.current;
  let cancelled=false;
  setPreviews(old=>({...old,status:'rendering',error:''}));
  const urls={
   background:backgroundUrl,
   clubLogo:club?.logo||null,
   opponentLogo,
  };
  Promise.all([
   renderDay({template,format:'feed',data:previewData,urls,createCanvas:()=>feedCanvasRef.current}),
   renderDay({template,format:'story',data:previewData,urls,createCanvas:()=>storyCanvasRef.current}),
  ]).then(([feed,story])=>{
   if(cancelled||ticket!==renderTicket.current)return;
   setPreviews({status:'ready',feed,story,error:''});
  }).catch(error=>{
   if(cancelled||ticket!==renderTicket.current)return;
   setPreviews({status:'error',feed:null,story:null,error:error?.message||'Das Bild konnte nicht gezeichnet werden.'});
  });
  return()=>{cancelled=true};
 },[renderDay,selectedMatch?.id,opponentLogo,backgroundUrl,bgState.status,template,previewData,club?.logo]);

 const canShare=typeof navigator!=='undefined'&&typeof navigator.share==='function';
 const teamOptions=useMemo(()=>{
  const names=[];
  for(const match of matches){
   if(match.teamName&&!names.includes(match.teamName))names.push(match.teamName);
  }
  if(form.team&&!names.includes(form.team))names.push(form.team);
  return names;
 },[matches,form.team]);

 function setField(key,value){
  setForm(old=>({...old,[key]:value}));
 }

 function selectMatch(id){
  if(id===selectedId)return;
  const match=matches.find(entry=>entry.id===id);
  if(!match)return;
  setSelectedId(id);
  setForm(formFromMatch(match));
  setLogoError('');
 }

 function retryBackground(){
  if(!selectedMatch)return;
  requestBackground({
   teamId:bgState.teamId||selectedMatch.teamId,
   mood:bgState.mood||mood,
   fresh:bgState.fresh===true,
  });
 }

 function applyOpponentLogo(key,logo){
  if(!key)return;
  setOpponentLogos(old=>{
   const next=new Map(old);
   if(logo)next.set(key,logo);
   else next.delete(key);
   return next;
  });
 }

 async function chooseOpponentLogo(event,cutout){
  const file=event.target.files?.[0];
  event.target.value='';
  if(!file)return;
  const opponentName=(form.opponent||'').trim();
  if(opponentName.length<2){setLogoError('Bitte zuerst einen Gegner angeben.');return;}
  const limit=cutout?SOCIAL_CUTOUT_MAX_BYTES:SOCIAL_LOGO_MAX_BYTES;
  if(file.size>limit){
   setLogoError(`Das Bild ist größer als ${cutout?'3':'2'} MB. Bitte ein kleineres wählen.`);
   return;
  }
  setLogoBusy(true);
  setLogoError('');
  try{
   const body=new FormData();
   body.append('image',file,file.name||'logo');
   body.append('opponent',opponentName);
   if(cutout)body.append('cutout','1');
   const response=await fetch('/api/social?action=opponent-logo',{
    method:'POST',credentials:'same-origin',headers:workspaceHeaders(workspaceId),body,
   });
   const data=await response.json().catch(()=>({}));
   if(!response.ok)throw Error(data.error||'Das Bild konnte nicht gespeichert werden.');
   applyOpponentLogo(data.opponentKey||opponentKey(opponentName),data.logo??null);
  }catch(error){
   setLogoError(error?.message||'Das Bild konnte nicht gespeichert werden.');
  }finally{
   setLogoBusy(false);
  }
 }

 async function removeOpponentLogo(){
  const opponentName=(form.opponent||selectedMatch?.opponent||'').trim();
  if(opponentName.length<2){setLogoError('Bitte zuerst einen Gegner angeben.');return;}
  setLogoBusy(true);
  setLogoError('');
  try{
   const response=await fetch('/api/social?action=opponent-logo&name='+encodeURIComponent(opponentName),{
    method:'DELETE',credentials:'same-origin',headers:workspaceHeaders(workspaceId),
   });
   const data=await response.json().catch(()=>({}));
   if(!response.ok)throw Error(data.error||'Das Bild konnte nicht entfernt werden.');
   applyOpponentLogo(opponentKey(opponentName),null);
  }catch(error){
   setLogoError(error?.message||'Das Bild konnte nicht entfernt werden.');
  }finally{
   setLogoBusy(false);
  }
 }

 function filenameFor(format){
  return matchdayFilename({team:form.team,opponent:form.opponent,date:form.date,format});
 }

 function blobFor(format){
  const canvas=previews[format];
  if(!canvas||typeof canvas.toBlob!=='function')return Promise.reject(Error('Das Bild ist noch nicht fertig.'));
  return new Promise((resolve,reject)=>{
   canvas.toBlob(blob=>blob?resolve(blob):reject(Error('Das PNG konnte nicht erzeugt werden.')),'image/png');
  });
 }

 async function downloadFormat(format){
  if(exporting)return;
  setExporting(format);
  try{
   const blob=await blobFor(format);
   await downloadBlob(blob,filenameFor(format));
  }catch(error){
   notify.error(error?.message||'Das Bild konnte nicht heruntergeladen werden.');
  }finally{
   setExporting('');
  }
 }

 async function shareFormat(format){
  if(exporting)return;
  setExporting(format);
  try{
   const blob=await blobFor(format);
   await shareBlob(blob,filenameFor(format));
  }catch(error){
   notify.error(error?.message||'Das Bild konnte nicht geteilt werden.');
  }finally{
   setExporting('');
  }
 }

 function renderPreview(format,label,size,canvasRef){
  const ready=previews.status==='ready';
  return <div className="min-w-0 space-y-2">
   <p className="flex flex-wrap items-baseline justify-between gap-2 text-sm font-semibold">
    {label}<span className="text-xs font-normal text-muted-foreground">{size}</span>
   </p>
   <div className="overflow-hidden rounded-xl border border-border bg-sidebar">
    <canvas ref={canvasRef} width={1080} height={format==='feed'?1350:1920} role="img" aria-label={`Vorschau ${label} ${size.replace('×','mal')}`} className={cn('block h-auto w-full',ready?'':'opacity-60')}/>
   </div>
   <div className="flex flex-col gap-2">
    <Button type="button" className="min-h-11 w-full" disabled={!ready||!!exporting} onClick={()=>downloadFormat(format)}>
     {exporting===format?<LoaderCircle className="animate-spin" aria-hidden="true"/>:<Download aria-hidden="true"/>}Herunterladen
    </Button>
    {canShare&&<Button type="button" variant="outline" className="min-h-11 w-full" disabled={!ready||!!exporting} onClick={()=>shareFormat(format)}>
     {exporting===format?<LoaderCircle className="animate-spin" aria-hidden="true"/>:<Share2 aria-hidden="true"/>}Teilen
    </Button>}
   </div>
  </div>;
 }

 return <section className="min-w-0 space-y-5">
  <div className="min-w-0">
   <h2 className="font-display text-[2.15rem] font-semibold leading-[0.95] tracking-[0.005em] sm:text-[2.55rem]">Matchday-Bilder</h2>
   <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">Die KI erzeugt nur den Hintergrund. Texte und Logos setzt Taktelio sauber darüber – Änderungen an den Angaben erscheinen sofort in der Vorschau.</p>
  </div>

  {overview.status==='loading'&&<p role="status" className="flex min-h-5 items-center gap-2 text-sm text-muted-foreground"><LoaderCircle className="size-4 animate-spin" aria-hidden="true"/>Matchday-Bilder werden geladen …</p>}

  {overview.status==='error'&&<Card className="min-w-0 gap-3 border-destructive/30 p-4 sm:p-5">
   <p role="alert" className="flex items-start gap-2 text-sm text-destructive"><AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true"/>{overview.error}</p>
   <div><Button type="button" variant="outline" className="min-h-11" onClick={()=>setLoadKey(value=>value+1)}>Erneut versuchen</Button></div>
  </Card>}

  {overview.status==='ready'&&!matches.length&&<Card className="min-w-0 items-center border-dashed border-input bg-card/60 px-6 py-10 text-center">
   <p className="text-sm text-muted-foreground">{EMPTY_TEXT}</p>
  </Card>}

  {overview.status==='ready'&&matches.length>0&&<div className="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(380px,440px)] lg:items-start">
   <div className="min-w-0 space-y-5">
    <Section title="Kommende Spiele" subtitle="Termin wählen, Angaben sind vorbelegt">
     <div role="group" aria-label="Kommende Spiele" className="flex min-w-0 flex-col gap-2">
      {matches.map(match=>{
       const active=selectedId===match.id;
       const meta=matchMeta(match);
       return <button key={match.id} type="button" aria-pressed={active} onClick={()=>selectMatch(match.id)}
        className={cn('flex min-h-11 w-full min-w-0 items-center gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50',active?'border-primary bg-accent':'border-border bg-card hover:border-primary/35')}>
        <span className="flex size-11 shrink-0 flex-col items-center justify-center rounded-lg bg-sidebar leading-none text-white" aria-hidden="true">
         <span className="font-display text-base font-semibold tabular-nums">{meta.day}</span>
         <span className="mt-0.5 text-[10px] font-semibold text-brand-lime">{meta.month}</span>
        </span>
        <span className="min-w-0 flex-1">
         <span className="block truncate text-sm font-semibold">{match.teamName} – {match.opponent}</span>
         <span className="mt-0.5 block truncate text-xs text-muted-foreground">{meta.date} · {meta.time}{meta.home?` · ${meta.home}`:''}</span>
        </span>
        {active&&<Check className="size-4 shrink-0 text-primary" aria-hidden="true"/>}
       </button>;
      })}
     </div>
    </Section>

    <Section title="Angaben zum Bild" subtitle="Vorbelegt aus dem Termin">
     <div className="grid min-w-0 gap-3 sm:grid-cols-2">
      <div className="min-w-0">
       <Label htmlFor="social-team" className="mb-1.5">Mannschaft</Label>
       <NativeSelect id="social-team" className="min-h-11 bg-card" value={form.team} maxLength={SOCIAL_TEXT_LIMITS.team} onChange={event=>setField('team',event.target.value)}>
        {teamOptions.map(name=><option key={name} value={name}>{name}</option>)}
       </NativeSelect>
      </div>
      <div className="min-w-0">
       <Label htmlFor="social-home" className="mb-1.5">Heim / Auswärts</Label>
       <NativeSelect id="social-home" className="min-h-11 bg-card" value={form.isHome} onChange={event=>setField('isHome',event.target.value)}>
        <option value="">Ohne Angabe</option>
        <option value="home">Heimspiel</option>
        <option value="away">Auswärtsspiel</option>
       </NativeSelect>
      </div>
      <div className="min-w-0 sm:col-span-2">
       <Label htmlFor="social-opponent" className="mb-1.5">Gegner</Label>
       <Input id="social-opponent" type="text" maxLength={SOCIAL_TEXT_LIMITS.opponent} autoComplete="off" className="min-h-11" value={form.opponent} onChange={event=>setField('opponent',event.target.value)}/>
      </div>
      <div className="min-w-0">
       <Label htmlFor="social-date" className="mb-1.5">Datum</Label>
       <Input id="social-date" type="date" className="min-h-11" value={form.date} onChange={event=>setField('date',event.target.value)}/>
      </div>
      <div className="min-w-0">
       <Label htmlFor="social-time" className="mb-1.5">Uhrzeit</Label>
       <Input id="social-time" type="time" className="min-h-11" value={form.time} onChange={event=>setField('time',event.target.value)}/>
      </div>
      <div className="min-w-0">
       <Label htmlFor="social-competition" className="mb-1.5">Wettbewerb</Label>
       <Input id="social-competition" type="text" maxLength={SOCIAL_TEXT_LIMITS.competition} autoComplete="off" className="min-h-11" value={form.competition} onChange={event=>setField('competition',event.target.value)}/>
      </div>
      <div className="min-w-0">
       <Label htmlFor="social-location" className="mb-1.5">Ort</Label>
       <Input id="social-location" type="text" maxLength={SOCIAL_TEXT_LIMITS.location} autoComplete="off" className="min-h-11" value={form.location} onChange={event=>setField('location',event.target.value)}/>
      </div>
     </div>
    </Section>

    <Section title="Vorlage" subtitle="Aufbau des Bildes">
     <div role="group" aria-label="Vorlage" className="flex flex-wrap gap-2">
      {SOCIAL_TEMPLATES.map(entry=><Button key={entry.id} type="button" variant={template===entry.id?'default':'outline'} aria-pressed={template===entry.id} className="min-h-11" onClick={()=>setTemplate(entry.id)}>{entry.label}</Button>)}
     </div>
    </Section>

    <Section title="Stimmung" subtitle="Hintergrundbild je Mannschaft">
     <div role="group" aria-label="Stimmung" className="flex flex-wrap gap-2">
      {moods.map(entry=><Button key={entry.id} type="button" variant={mood===entry.id?'default':'outline'} aria-pressed={mood===entry.id} className="min-h-11" disabled={!selectedMatch} onClick={()=>setMood(entry.id)}>{entry.label}</Button>)}
     </div>
     <div className="flex min-w-0 flex-wrap items-center gap-2">
      <Button type="button" variant="outline" className="min-h-11" disabled={!selectedMatch||bgState.status==='loading'} onClick={()=>{if(selectedMatch)requestBackground({teamId:selectedMatch.teamId,mood,fresh:true})}}>
       {bgState.status==='loading'&&bgState.fresh?<LoaderCircle className="animate-spin" aria-hidden="true"/>:<RefreshCw aria-hidden="true"/>}Neues Motiv
      </Button>
      <span className="text-xs text-muted-foreground">erzeugt ein neues KI-Bild</span>
     </div>
     <p className="text-xs leading-relaxed text-muted-foreground">Gleiche Mannschaft und Stimmung nutzen den gespeicherten Hintergrund wieder. „Neues Motiv“ erzeugt ihn neu.</p>
    </Section>

    <Section title="Logos" subtitle="Echtes Bild statt Lücke">
     <div role="group" aria-label="Vereinslogo" className="min-w-0 space-y-1.5">
      <p className="text-sm font-semibold">Vereinslogo</p>
      <div className="flex min-w-0 flex-wrap items-center gap-3">
       <span className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-xl border border-border bg-background">
        {club?.logo?<img src={club.logo} alt="Vereinslogo" className="size-16 object-contain"/>:<ImageIcon className="size-6 text-muted-foreground" aria-hidden="true"/>}
       </span>
       <div className="min-w-0">
        <p className="truncate text-sm font-semibold">{club?.name||''}</p>
        <p className="text-xs text-muted-foreground">In der Verein-Seite änderbar</p>
       </div>
      </div>
     </div>
     <div role="group" aria-label="Gegnerlogo" className="min-w-0 space-y-2">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
       <p className="text-sm font-semibold">Gegnerlogo</p>
       <span className="text-xs text-muted-foreground">PNG oder WebP, max. 2 MB</span>
      </div>
      <div className="flex min-w-0 flex-wrap items-center gap-3">
       <span className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-xl border border-border bg-background">
        {opponentLogo?<img src={opponentLogo} alt="Gegnerlogo" className="size-16 object-contain"/>:<ImageIcon className="size-6 text-muted-foreground" aria-hidden="true"/>}
       </span>
       <div className="min-w-0">
        <p className="truncate text-sm font-semibold">{form.opponent||'Gegner'}</p>
        <p className="text-xs text-muted-foreground">{opponentLogo?'Für diesen Gegner gemerkt':'Noch kein Logo'}</p>
       </div>
      </div>
      <div className="flex flex-wrap gap-2">
       <Button type="button" variant="outline" className="min-h-11" disabled={logoBusy} onClick={()=>uploadInput.current?.click()}>
        {logoBusy?<LoaderCircle className="animate-spin" aria-hidden="true"/>:<Upload aria-hidden="true"/>}Hochladen
       </Button>
       <Button type="button" variant="outline" className="min-h-11" disabled={logoBusy} onClick={()=>cutoutInput.current?.click()}>
        {logoBusy?<LoaderCircle className="animate-spin" aria-hidden="true"/>:<Scissors aria-hidden="true"/>}Freistellen
       </Button>
       {opponentLogo&&<Button type="button" variant="ghost" className="min-h-11 text-destructive hover:text-destructive" disabled={logoBusy} onClick={removeOpponentLogo}>
        <Trash2 aria-hidden="true"/>Entfernen
       </Button>}
      </div>
      {logoError&&<p role="alert" className="text-sm text-destructive">{logoError}</p>}
      <input ref={uploadInput} type="file" accept="image/png,image/webp" className="sr-only" aria-label="Gegnerlogo auswählen" disabled={logoBusy} onChange={event=>chooseOpponentLogo(event,false)}/>
      <input ref={cutoutInput} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" aria-label="Gegnerlogo zum Freistellen auswählen" disabled={logoBusy} onChange={event=>chooseOpponentLogo(event,true)}/>
     </div>
     <div className="flex min-w-0 flex-wrap items-center gap-3 rounded-lg border border-border bg-background/35 px-3 py-2.5">
      <span className="grid size-11 shrink-0 place-items-center rounded-full border-2 border-brand-lime bg-sidebar font-display text-sm font-bold text-brand-lime" aria-hidden="true">{monogram(form.opponent)||'?'}</span>
      <div className="min-w-0">
       <p className="text-sm font-semibold">Ohne Logo wird ein Initialen-Badge verwendet</p>
       <p className="text-xs text-muted-foreground">Limette auf dunklem Kreis, Initialen aus dem Namen</p>
      </div>
     </div>
    </Section>
   </div>

   <div className="min-w-0 lg:sticky lg:top-20">
    <Card className="min-w-0 gap-4 p-4 sm:p-5">
     <div className="min-w-0">
      <h3 className="text-sm font-semibold">Vorschau</h3>
      <p className="mt-0.5 text-xs text-muted-foreground">Fertig zum Herunterladen</p>
     </div>

     {bgState.status==='loading'&&<p role="status" className="flex min-h-11 items-center gap-2 rounded-lg border border-border bg-background/40 px-4 py-3 text-sm text-muted-foreground">
      <LoaderCircle className="size-4 shrink-0 animate-spin" aria-hidden="true"/>Hintergrund wird erzeugt …
     </p>}

     {bgState.status==='error'&&<div role="alert" className="space-y-2 rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3">
      <p className="flex items-start gap-2 text-sm text-destructive"><AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true"/>{bgState.error||BACKGROUND_FAILED}</p>
      <Button type="button" variant="outline" className="min-h-11" onClick={retryBackground}>Erneut versuchen</Button>
     </div>}

     {previews.status==='error'&&<p role="alert" className="text-sm text-destructive">{previews.error}</p>}

     {selectedMatch&&backgroundUrl&&bgState.status==='idle'&&<div className="grid min-w-0 gap-4 sm:grid-cols-2">
      {renderPreview('feed','Feed','1080 × 1350',feedCanvasRef)}
      {renderPreview('story','Story','1080 × 1920',storyCanvasRef)}
     </div>}

     <p className="text-xs leading-relaxed text-muted-foreground">Die Vorschau zeigt deine Angaben und die Logos. Heruntergeladen wird als PNG mit 1080 px Breite; die Vorschau selbst ist nur verkleinert.</p>
    </Card>
   </div>
  </div>}
 </section>;
}
