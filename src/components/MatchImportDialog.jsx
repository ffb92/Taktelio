import {useMemo,useState} from 'react';
import {apiFetch} from '../lib/api.js';
import {notify} from '../lib/toast.js';
import {Button} from '@/components/ui/button';
import {Badge} from '@/components/ui/badge';
import {Label} from '@/components/ui/label';
import {Textarea} from '@/components/ui/textarea';
import {NativeSelect} from '@/components/ui/native-select';
import {Dialog,DialogContent,DialogDescription,DialogFooter,DialogHeader,DialogTitle} from '@/components/ui/dialog';
import {ClipboardPaste,LoaderCircle} from 'lucide-react';
import {cn} from '@/lib/utils';
import {parseFussballDeMatchplan,sameTeam} from '../../shared/fussball-de.mjs';

const PLACEHOLDER='So, 24.01.27 | 15:15\tKreisfreundschaftsspiele\tFS | 260007374\nSV Blau-Weiß Hand e.V.\t:\tSC 27 Bergisch Gladbach';
const dateLabel=value=>value.split('-').reverse().join('.');
const matchKey=match=>`${match.date}|${match.time}|${match.home}|${match.away}|${match.matchNumber}`;

export default function MatchImportDialog({workspaceId,teams,events=[],onDone,onClose}){
 const [teamId,setTeamId]=useState(teams[0]?.id||'');
 const [text,setText]=useState('');
 const [alias,setAlias]=useState('');
 const [deselected,setDeselected]=useState(()=>new Set());
 const [busy,setBusy]=useState(false);
 const matches=useMemo(()=>parseFussballDeMatchplan(text),[text]);
 const team=teams.find(t=>t.id===teamId)||teams[0]||null;
 // Namen, wie sie im eingefügten Spielplan stehen, häufigster zuerst. Auf
 // fussball.de heißt die Mannschaft oft anders als in Taktelio.
 const names=useMemo(()=>{
  const counts=new Map();
  for(const match of matches)for(const name of [match.home,match.away])counts.set(name,(counts.get(name)||0)+1);
  return [...counts.entries()].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],'de')).map(([name])=>name);
 },[matches]);
 const ownCandidates=useMemo(()=>{
  const candidates=names.filter(name=>team&&sameTeam(name,team.name));
  if(candidates.length)return {name:candidates[0],auto:true};
  if(alias&&names.includes(alias))return {name:alias,auto:false};
  if(names.length===1)return {name:names[0],auto:true};
  return {name:'',auto:false};
 },[names,team,alias]);
 const ownName=ownCandidates.name;
 const isOwn=match=>!!ownName&&(sameTeam(match.home,ownName)||sameTeam(match.away,ownName));
 // Spielnummern, die bei der gewählten Mannschaft schon als Termin stehen.
 const existing=useMemo(()=>new Set(events.filter(event=>event.teamId===teamId&&event.matchNumber).map(event=>event.matchNumber)),[events,teamId]);
 const isExisting=match=>!!match.matchNumber&&existing.has(match.matchNumber);
 const isChecked=match=>isOwn(match)&&!isExisting(match)&&!deselected.has(matchKey(match));
 const chosen=matches.filter(isChecked);
 function toggle(match){
  const key=matchKey(match);
  setDeselected(old=>{
   const next=new Set(old);
   if(next.has(key))next.delete(key);else next.add(key);
   return next;
  });
 }
 async function submit(){
  setBusy(true);
  try{
   const data=await apiFetch('/api/events/import',{workspaceId,body:{teamId,teamName:ownName,items:matches.filter(isChecked)}});
   const created=Array.isArray(data?.created)?data.created.length:0;
   const skipped=Array.isArray(data?.skipped)?data.skipped.length:0;
   notify.success(`${created===1?'1 Spiel':`${created} Spiele`} importiert.${skipped?` ${skipped} schon vorhanden.`:''}`);
   onDone();
  }catch(error){notify.error(error.message)}finally{setBusy(false)}
 }
 return <Dialog open onOpenChange={open=>{if(!open&&!busy)onClose()}}>
  <DialogContent className="max-h-[92dvh] overflow-y-auto bg-card sm:max-w-xl">
   <DialogHeader>
    <DialogTitle>Spielplan einfügen</DialogTitle>
    <DialogDescription>Auf fussball.de die Spielplan-Tabelle markieren und kopieren, hier einfügen. Die Spiele werden als Termine mit Heim- und Auswärtsspiel angelegt.</DialogDescription>
   </DialogHeader>
   <div className="space-y-4">
    <div>
     <Label htmlFor="match-import-team" className="mb-1.5">Mannschaft</Label>
     <NativeSelect id="match-import-team" className="min-h-11" value={teamId} onChange={e=>setTeamId(e.target.value)}>{teams.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</NativeSelect>
    </div>
    <div>
     <Label htmlFor="match-import-text" className="mb-1.5">Spielplan</Label>
     <Textarea id="match-import-text" rows={6} className="min-h-24" maxLength={100000} placeholder={PLACEHOLDER} value={text} onChange={e=>setText(e.target.value)}/>
    </div>
    {text.trim()&&!matches.length&&<p role="alert" className="text-sm text-destructive">Kein Spielplan erkannt. Bitte die Tabelle auf fussball.de markieren und kopieren.</p>}
    {matches.length>0&&!ownCandidates.auto&&<div>
     <Label htmlFor="match-import-own" className="mb-1.5">Eigene Mannschaft im Spielplan</Label>
     <NativeSelect id="match-import-own" className="min-h-11" value={ownName} onChange={e=>{setAlias(e.target.value);setDeselected(new Set())}}>
      <option value="">Bitte wählen</option>
      {names.map(name=><option key={name} value={name}>{name}</option>)}
     </NativeSelect>
     <p className="mt-1.5 text-xs text-muted-foreground">Auf fussball.de heißt {team?team.name:'die Mannschaft'} anders. Wähle den Namen, unter dem sie im Spielplan steht.</p>
    </div>}
    {matches.length>0&&<div>
     <p className="text-sm font-medium">{matches.length===1?'1 Spiel erkannt':`${matches.length} Spiele erkannt`}</p>
     <ul className="mt-2 max-h-72 divide-y divide-border overflow-y-auto rounded-lg border border-border">
      {matches.map(match=>{
       const key=matchKey(match),blocked=isExisting(match),own=isOwn(match);
       return <li key={key}>
        <label className={cn('flex min-h-11 items-start gap-3 px-3 py-2.5',blocked||!own?'cursor-default':'cursor-pointer')}>
        <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-primary" aria-label={`${match.home} – ${match.away}`} checked={isChecked(match)} disabled={blocked||!own} onChange={()=>toggle(match)}/>
        <span className="min-w-0 text-sm">
         <span className="block font-medium">{match.home} – {match.away}</span>
         <span className="block text-xs text-muted-foreground">{dateLabel(match.date)} · {match.time}{match.competition?` · ${match.competition}`:''}</span>
         {match.venue&&<span className="block text-xs text-muted-foreground">{match.venue}</span>}
         {blocked&&<Badge variant="secondary" className="mt-1">schon vorhanden</Badge>}
         {!blocked&&ownName&&!own&&<Badge variant="outline" className="mt-1">andere Mannschaft</Badge>}
        </span>
       </label>
       </li>;
      })}
     </ul>
    </div>}
   </div>
   <DialogFooter>
    <Button type="button" variant="outline" className="min-h-11" disabled={busy} onClick={onClose}>Abbrechen</Button>
    <Button type="button" className="min-h-11" disabled={busy||!chosen.length} onClick={submit}>{busy?<LoaderCircle className="animate-spin"/>:<ClipboardPaste/>}{chosen.length===1?'1 Spiel importieren':`${chosen.length} Spiele importieren`}</Button>
   </DialogFooter>
  </DialogContent>
 </Dialog>;
}
