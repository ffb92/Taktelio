import {useCallback,useEffect,useRef,useState} from 'react';
import {apiFetch} from '../lib/api.js';
import {notify} from '../lib/toast.js';
import {Button} from '@/components/ui/button';
import {Card} from '@/components/ui/card';
import {Badge} from '@/components/ui/badge';
import {Input} from '@/components/ui/input';
import {Textarea} from '@/components/ui/textarea';
import {Label} from '@/components/ui/label';
import {NativeSelect} from '@/components/ui/native-select';
import {Switch} from '@/components/ui/switch';
import {Dialog,DialogContent,DialogDescription,DialogFooter,DialogHeader,DialogTitle} from '@/components/ui/dialog';
import {
 CASH_STATUSES,CASH_STATUS_LABELS,CASH_KINDS,CASH_KIND_LABELS,CASH_LIMITS,
 parseEuroToCents,formatEuro,todayBerlinDate,cashReportCsv,cashStandDate,
 cashFeeSummary,penaltySummary,draftFromCharges,changedChargePatches,validCashDate,
 normalizeFeeInput,normalizeFeeEdit,normalizeEntryInput,normalizeChargeInput,
 normalizePenaltyInput,normalizePenaltyEdit,normalizeCatalogInput,
 groupEntriesByDate,filterCashEntries,
} from '../../shared/cash.mjs';
import CashReportPrint from './CashReportPrint.jsx';
import {formatDateGerman as formatDate} from '../../shared/format-date.mjs';
import {AlertCircle,Bell,Check,Download,LoaderCircle,Pencil,Plus,Printer,Trash2,Wallet} from 'lucide-react';

// Dateiname der Kassenbericht-CSV: kasse-<teamname-klein-mit-bindestrichen>-
// <JJJJ-MM-TT>.csv, z. B. kasse-sc-muster-2027-01-01.csv.
function teamSlug(name){
 return String(name??'')
  .toLowerCase()
  .replace(/ä/g,'ae')
  .replace(/ö/g,'oe')
  .replace(/ü/g,'ue')
  .replace(/ß/g,'ss')
  .replace(/[^a-z0-9]+/g,'-')
  .replace(/^-+|-+$/g,'')
  .slice(0,40)
  .replace(/-+$/g,'');
}

function reportFilename(teamName){
 return `kasse-${teamSlug(teamName)||'mannschaft'}-${todayBerlinDate()}.csv`;
}

// Die Meldungen kommen aus den gemeinsamen Normalisierern in shared/cash.mjs.
// Einmal ermittelt, damit die Oberfläche dieselben Texte zeigt, ohne sie zu
// wiederholen.
function probeMessages(normalize,base,probes){
 const messages={};
 for(const [field,patch] of Object.entries(probes)){
  const checked=normalize({...base,...patch});
  messages[field]=checked.ok?'':checked.error;
 }
 return messages;
}

const FEE_MESSAGES=probeMessages(normalizeFeeInput,
 {teamId:'00000000-0000-4000-8000-000000000000',title:'Titel',amountCents:100,season:'',dueOn:null},
 {title:{title:''},amount:{amountCents:null},season:{season:'x'.repeat(CASH_LIMITS.seasonMax+1)},dueOn:{dueOn:'kaputt'}});
const FEE_EDIT_MESSAGES=probeMessages(normalizeFeeEdit,
 {title:'Titel',amountCents:100,season:'',dueOn:null},
 {title:{title:''},amount:{amountCents:null},season:{season:'x'.repeat(CASH_LIMITS.seasonMax+1)},dueOn:{dueOn:'kaputt'}});
const ENTRY_MESSAGES=probeMessages(normalizeEntryInput,
 {teamId:'00000000-0000-4000-8000-000000000000',kind:'income',amountCents:100,entryDate:'2027-01-01',description:'Beschreibung'},
 {kind:{kind:'kaputt'},amount:{amountCents:null},entryDate:{entryDate:'kaputt'},description:{description:''}});
const PENALTY_MESSAGES=probeMessages(normalizePenaltyInput,
 {teamId:'00000000-0000-4000-8000-000000000000',userId:'00000000-0000-4000-8000-000000000000',title:'Titel',amountCents:100,note:''},
 {userId:{userId:''},title:{title:''},amount:{amountCents:null}});
const CATALOG_MESSAGES=probeMessages(normalizeCatalogInput,
 {teamId:'00000000-0000-4000-8000-000000000000',title:'Titel',amountCents:100},
 {title:{title:''},amount:{amountCents:null}});

function fieldFor(messages,error){
 const hits=Object.entries(messages).filter(([,message])=>message&&message===error);
 return hits.length===1?hits[0][0]:null;
}

function FieldError({id,message}){
 if(!message)return null;
 return <p id={id} role="alert" className="mt-1.5 flex items-start gap-1.5 text-[13px] font-semibold text-destructive">
  <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true"/>{message}
 </p>;
}

// Notiz einer Zahlung oder Strafe: eigene kleine Dialogoeffnung, damit die
// Zeile kompakt bleibt. Gespeichert wird weiterhin derselbe PATCH wie beim
// Statuswechsel, mit unveraendertem Status und Zahldatum.
function NoteDialog({name,title,initial,busy,onSave,onClose}){
 const [text,setText]=useState(initial||'');
 const [saving,setSaving]=useState(false);
 const blocked=busy||saving;
 async function submit(event){
  event.preventDefault();
  if(blocked)return;
  setSaving(true);
  try{
   const saved=await onSave(text.trim());
   if(saved!==false)onClose();
  }finally{setSaving(false)}
 }
 return <Dialog open onOpenChange={open=>{if(!open&&!blocked)onClose()}}>
  <DialogContent className="max-h-[92dvh] overflow-y-auto bg-card sm:max-w-md">
   <DialogHeader>
    <DialogTitle>Notiz</DialogTitle>
    <DialogDescription>{`Notiz für ${name} bei ${title}.`}</DialogDescription>
   </DialogHeader>
   <form className="space-y-4" onSubmit={submit} noValidate>
    <div>
     <Label htmlFor="cash-note-text" className="mb-1.5">Notiz</Label>
     <Textarea id="cash-note-text" maxLength={CASH_LIMITS.noteMax} className="min-h-11"
      value={text} disabled={blocked} onChange={event=>setText(event.target.value)}/>
    </div>
    <DialogFooter>
     <Button type="button" variant="outline" className="min-h-11" disabled={blocked} onClick={onClose}>Abbrechen</Button>
     <Button type="submit" className="min-h-11" disabled={blocked}>
      {saving?<LoaderCircle className="animate-spin" aria-hidden="true"/>:<Check aria-hidden="true"/>}Speichern
     </Button>
    </DialogFooter>
   </form>
  </DialogContent>
 </Dialog>;
}

function NoteButton({name,title,note,busy,onSave}){
 const [open,setOpen]=useState(false);
 const hasNote=typeof note==='string'&&note.trim()!=='';
 return <>
  <Button type="button" variant="ghost" className="min-h-11 shrink-0" disabled={busy}
   aria-label={`Notiz für ${name} bei ${title} bearbeiten`} onClick={()=>setOpen(true)}>
   {hasNote&&<span aria-hidden="true" className="size-2 rounded-full bg-primary"/>}
   <Pencil aria-hidden="true"/>Notiz
  </Button>
  {open&&<NoteDialog name={name} title={title} initial={note||''} busy={busy}
   onSave={onSave} onClose={()=>setOpen(false)}/>}
 </>;
}

function FeeForm({workspaceId,teamId,initial,onSaved,onClose}){
 const editing=!!initial;
 const [values,setValues]=useState(()=>editing
  ?{title:initial.title||'',amount:euroInputValue(initial.amountCents),season:initial.season||'',dueOn:initial.dueOn||''}
  :{title:'',amount:'',season:'',dueOn:''});
 const [errors,setErrors]=useState({});
 const [formError,setFormError]=useState('');
 const [busy,setBusy]=useState(false);

 function field(key,value){
  setValues(old=>({...old,[key]:value}));
  setErrors(old=>{if(!old[key])return old;const next={...old};delete next[key];return next});
 }

 async function submit(event){
  event.preventDefault();
  if(busy)return;
  if(editing){
   const checked=normalizeFeeEdit({
    title:values.title,amountCents:parseEuroToCents(values.amount),
    season:values.season,dueOn:values.dueOn||null,
   });
   if(!checked.ok){
    const key=fieldFor(FEE_EDIT_MESSAGES,checked.error);
    setErrors(key?{[key]:checked.error}:{});
    setFormError(key?'':checked.error);
    return;
   }
   setBusy(true);setFormError('');
   try{
    await apiFetch('/api/cash/fees',{workspaceId,method:'PATCH',body:{id:initial.id,...checked.value}});
    notify.success('Beitrag gespeichert.');
    onSaved();
   }catch(error){
    const message=error?.message||'Der Beitrag konnte nicht gespeichert werden.';
    const key=fieldFor(FEE_EDIT_MESSAGES,message);
    if(key){setErrors({[key]:message});setFormError('')}
    else{setErrors({});setFormError(message)}
   }finally{setBusy(false)}
   return;
  }
  const checked=normalizeFeeInput({
   teamId,title:values.title,amountCents:parseEuroToCents(values.amount),
   season:values.season,dueOn:values.dueOn||null,
  });
  if(!checked.ok){
   const key=fieldFor(FEE_MESSAGES,checked.error);
   setErrors(key?{[key]:checked.error}:{});
   setFormError(key?'':checked.error);
   return;
  }
  setBusy(true);setFormError('');
  try{
   await apiFetch('/api/cash/fees',{workspaceId,body:checked.value});
   notify.success('Beitrag angelegt.');
   onSaved();
  }catch(error){
   const message=error?.message||'Der Beitrag konnte nicht angelegt werden.';
   const key=fieldFor(FEE_MESSAGES,message);
   if(key){setErrors({[key]:message});setFormError('')}
   else{setErrors({});setFormError(message)}
  }finally{setBusy(false)}
 }

 return <Dialog open onOpenChange={open=>{if(!open&&!busy)onClose()}}>
  <DialogContent className="max-h-[92dvh] overflow-y-auto bg-card sm:max-w-lg">
   <DialogHeader>
    <DialogTitle>{editing?'Beitrag bearbeiten':'Beitrag anlegen'}</DialogTitle>
    <DialogDescription>{editing?'Titel, Betrag, Saison und Fälligkeit ändern.':'Der Beitrag wird allen Spielern im Kader der Mannschaft zugeordnet.'}</DialogDescription>
   </DialogHeader>
   <form className="space-y-4" onSubmit={submit} noValidate>
    <div>
     <Label htmlFor="cash-fee-title" className="mb-1.5">Titel</Label>
     <Input id="cash-fee-title" maxLength={CASH_LIMITS.titleMax} autoComplete="off" className="min-h-11"
      value={values.title} onChange={event=>field('title',event.target.value)} disabled={busy}
      aria-invalid={!!errors.title} aria-describedby={errors.title?'cash-fee-title-error':undefined}/>
     <FieldError id="cash-fee-title-error" message={errors.title}/>
    </div>
    <div className="grid gap-4 sm:grid-cols-2">
     <div>
      <Label htmlFor="cash-fee-amount" className="mb-1.5">Betrag in Euro</Label>
      <Input id="cash-fee-amount" type="text" inputMode="decimal" autoComplete="off" placeholder="z. B. 12,50" className="min-h-11"
       value={values.amount} onChange={event=>field('amount',event.target.value)} disabled={busy}
       aria-invalid={!!errors.amount} aria-describedby={errors.amount?'cash-fee-amount-error':undefined}/>
      <FieldError id="cash-fee-amount-error" message={errors.amount}/>
     </div>
     <div>
      <Label htmlFor="cash-fee-season" className="mb-1.5">Saison</Label>
      <Input id="cash-fee-season" maxLength={CASH_LIMITS.seasonMax} autoComplete="off" placeholder="z. B. 2026/27" className="min-h-11"
       value={values.season} onChange={event=>field('season',event.target.value)} disabled={busy}
       aria-invalid={!!errors.season} aria-describedby={errors.season?'cash-fee-season-error':undefined}/>
      <FieldError id="cash-fee-season-error" message={errors.season}/>
     </div>
    </div>
    <div>
     <Label htmlFor="cash-fee-due" className="mb-1.5">Fällig am</Label>
     <Input id="cash-fee-due" type="date" className="min-h-11" value={values.dueOn}
      onChange={event=>field('dueOn',event.target.value)} disabled={busy}
      aria-invalid={!!errors.dueOn} aria-describedby={errors.dueOn?'cash-fee-due-error':undefined}/>
     <FieldError id="cash-fee-due-error" message={errors.dueOn}/>
    </div>
    {formError&&<p role="alert" className="text-sm font-semibold text-destructive">{formError}</p>}
    <DialogFooter>
     <Button type="button" variant="outline" className="min-h-11" disabled={busy} onClick={onClose}>Abbrechen</Button>
     <Button type="submit" className="min-h-11" disabled={busy}>
      {busy?<LoaderCircle className="animate-spin" aria-hidden="true"/>:<Check aria-hidden="true"/>}Speichern
     </Button>
    </DialogFooter>
   </form>
  </DialogContent>
 </Dialog>;
}

function EntryForm({workspaceId,teamId,initialKind='expense',onSaved,onClose}){
 const [values,setValues]=useState({kind:CASH_KINDS.includes(initialKind)?initialKind:'expense',amount:'',entryDate:todayBerlinDate(),description:''});
 const [errors,setErrors]=useState({});
 const [formError,setFormError]=useState('');
 const [busy,setBusy]=useState(false);

 function field(key,value){
  setValues(old=>({...old,[key]:value}));
  setErrors(old=>{if(!old[key])return old;const next={...old};delete next[key];return next});
 }

 async function submit(event){
  event.preventDefault();
  if(busy)return;
  const checked=normalizeEntryInput({
   teamId,kind:values.kind,amountCents:parseEuroToCents(values.amount),
   entryDate:values.entryDate,description:values.description,
  });
  if(!checked.ok){
   const key=fieldFor(ENTRY_MESSAGES,checked.error);
   setErrors(key?{[key]:checked.error}:{});
   setFormError(key?'':checked.error);
   return;
  }
  setBusy(true);setFormError('');
  try{
   await apiFetch('/api/cash/entries',{workspaceId,body:checked.value});
   notify.success('Eintrag gespeichert.');
   onSaved();
  }catch(error){
   const message=error?.message||'Der Eintrag konnte nicht gespeichert werden.';
   const key=fieldFor(ENTRY_MESSAGES,message);
   if(key){setErrors({[key]:message});setFormError('')}
   else{setErrors({});setFormError(message)}
  }finally{setBusy(false)}
 }

 return <Dialog open onOpenChange={open=>{if(!open&&!busy)onClose()}}>
  <DialogContent className="max-h-[92dvh] overflow-y-auto bg-card sm:max-w-lg">
   <DialogHeader>
    <DialogTitle>Einnahme/Ausgabe erfassen</DialogTitle>
    <DialogDescription>Eigenes Geld der Mannschaft, etwa Spenden oder Bälle.</DialogDescription>
   </DialogHeader>
   <form className="space-y-4" onSubmit={submit} noValidate>
    <div className="grid gap-4 sm:grid-cols-2">
     <div>
      <Label htmlFor="cash-entry-kind" className="mb-1.5">Art</Label>
      <NativeSelect id="cash-entry-kind" className="min-h-11 bg-card" value={values.kind}
       onChange={event=>field('kind',event.target.value)} disabled={busy}
       aria-invalid={!!errors.kind} aria-describedby={errors.kind?'cash-entry-kind-error':undefined}>
       {CASH_KINDS.map(kind=><option key={kind} value={kind}>{CASH_KIND_LABELS[kind]}</option>)}
      </NativeSelect>
      <FieldError id="cash-entry-kind-error" message={errors.kind}/>
     </div>
     <div>
      <Label htmlFor="cash-entry-amount" className="mb-1.5">Betrag in Euro</Label>
      <Input id="cash-entry-amount" type="text" inputMode="decimal" autoComplete="off" placeholder="z. B. 12,50" className="min-h-11"
       value={values.amount} onChange={event=>field('amount',event.target.value)} disabled={busy}
       aria-invalid={!!errors.amount} aria-describedby={errors.amount?'cash-entry-amount-error':undefined}/>
      <FieldError id="cash-entry-amount-error" message={errors.amount}/>
     </div>
     <div>
      <Label htmlFor="cash-entry-date" className="mb-1.5">Datum</Label>
      <Input id="cash-entry-date" type="date" className="min-h-11" value={values.entryDate}
       onChange={event=>field('entryDate',event.target.value)} disabled={busy}
       aria-invalid={!!errors.entryDate} aria-describedby={errors.entryDate?'cash-entry-date-error':undefined}/>
      <FieldError id="cash-entry-date-error" message={errors.entryDate}/>
     </div>
     <div>
      <Label htmlFor="cash-entry-description" className="mb-1.5">Beschreibung</Label>
      <Input id="cash-entry-description" maxLength={CASH_LIMITS.descriptionMax} autoComplete="off" className="min-h-11"
       value={values.description} onChange={event=>field('description',event.target.value)} disabled={busy}
       aria-invalid={!!errors.description} aria-describedby={errors.description?'cash-entry-description-error':undefined}/>
      <FieldError id="cash-entry-description-error" message={errors.description}/>
     </div>
    </div>
    {formError&&<p role="alert" className="text-sm font-semibold text-destructive">{formError}</p>}
    <DialogFooter>
     <Button type="button" variant="outline" className="min-h-11" disabled={busy} onClick={onClose}>Abbrechen</Button>
     <Button type="submit" className="min-h-11" disabled={busy}>
      {busy?<LoaderCircle className="animate-spin" aria-hidden="true"/>:<Check aria-hidden="true"/>}Speichern
     </Button>
    </DialogFooter>
   </form>
  </DialogContent>
 </Dialog>;
}

function StatusButtons({value,label,busy,onChange}){
 return <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
  {CASH_STATUSES.map(status=><Button key={status} type="button" variant={value===status?'default':'outline'}
   aria-pressed={value===status} disabled={busy} className="min-h-11"
   onClick={()=>{if(value===status)return;onChange(status)}}>{CASH_STATUS_LABELS[status]}</Button>)}
 </div>;
}

// Betrag in Cent als Eingabetext mit Komma, z. B. 500 -> "5,00".
function euroInputValue(cents){
 const value=typeof cents==='number'&&Number.isFinite(cents)?cents:0;
 return (value/100).toFixed(2).replace('.',',');
}

// Kader: bevorzugt die Kaderliste der Uebersicht, sonst die Beitrags-Chargen; je Spieler eine Zeile, alphabetisch nach Name.
function rosterPlayers(players,fees){
 const names=new Map();
 const list=Array.isArray(players)?players:[];
 if(list.length){
  for(const player of list){
   if(!player?.userId)continue;
   if(!names.has(player.userId))names.set(player.userId,player.name||'Unbekannt');
  }
 }else{
  for(const fee of Array.isArray(fees)?fees:[]){
   for(const charge of Array.isArray(fee.charges)?fee.charges:[]){
    if(!charge?.userId)continue;
    if(!names.has(charge.userId))names.set(charge.userId,charge.name||'Unbekannt');
   }
  }
 }
 return [...names.entries()]
  .map(([userId,name])=>({userId,name}))
  .sort((a,b)=>a.name.localeCompare(b.name,'de')||String(a.userId).localeCompare(String(b.userId)));
}

function PenaltyForm({workspaceId,teamId,players:roster,catalog,initial,onSaved,onClose}){
 const editing=!!initial;
 const entries=Array.isArray(catalog)?catalog:[];
 const playerOptions=(()=>{
  const map=new Map();
  for(const player of Array.isArray(roster)?roster:[]){
   if(!player?.userId||map.has(player.userId))continue;
   map.set(player.userId,{userId:player.userId,name:player.name||'Unbekannt'});
  }
  if(editing&&initial?.userId&&!map.has(initial.userId))map.set(initial.userId,{userId:initial.userId,name:initial.name||'Unbekannt'});
  return [...map.values()]
   .sort((a,b)=>a.name.localeCompare(b.name,'de')||String(a.userId).localeCompare(String(b.userId)));
 })();
 const [values,setValues]=useState(()=>editing
  ?{catalogId:'',userId:initial.userId||'',title:initial.title||'',amount:euroInputValue(initial.amountCents)}
  :{catalogId:'',userId:playerOptions[0]?.userId||'',title:'',amount:''});
 const [errors,setErrors]=useState({});
 const [formError,setFormError]=useState('');
 const [busy,setBusy]=useState(false);

 function field(key,value){
  setValues(old=>({...old,[key]:value}));
  setErrors(old=>{if(!old[key])return old;const next={...old};delete next[key];return next});
 }

 function chooseCatalog(id){
  const entry=entries.find(item=>item.id===id);
  setValues(old=>entry?{...old,catalogId:id,title:entry.title,amount:euroInputValue(entry.amountCents)}:{...old,catalogId:''});
  setErrors(old=>{if(!old.title&&!old.amount)return old;const next={...old};delete next.title;delete next.amount;return next});
 }

 function failWith(message){
  const key=fieldFor(PENALTY_MESSAGES,message);
  if(key){setErrors({[key]:message});setFormError('')}
  else{setErrors({});setFormError(message)}
 }

 async function submit(event){
  event.preventDefault();
  if(busy)return;
  if(editing){
   const checked=normalizePenaltyEdit({
    id:initial.id,userId:values.userId,title:values.title,amountCents:parseEuroToCents(values.amount),
    note:initial.note??'',status:initial.status,paidOn:initial.paidOn??null,
   });
   if(!checked.ok){
    const key=fieldFor(PENALTY_MESSAGES,checked.error);
    setErrors(key?{[key]:checked.error}:{});
    setFormError(key?'':checked.error);
    return;
   }
   setBusy(true);setFormError('');
   try{
    await apiFetch('/api/cash/penalties',{workspaceId,method:'PATCH',body:{
     id:initial.id,userId:checked.value.userId,title:checked.value.title,amountCents:checked.value.amountCents,
     note:checked.value.note,status:initial.status,paidOn:initial.paidOn,
    }});
    notify.success('Strafe gespeichert.');
    onSaved();
   }catch(error){
    failWith(error?.message||'Die Strafe konnte nicht gespeichert werden.');
   }finally{setBusy(false)}
   return;
  }
  const checked=normalizePenaltyInput({
   teamId,userId:values.userId,title:values.title,amountCents:parseEuroToCents(values.amount),note:'',
  });
  if(!checked.ok){
   const key=fieldFor(PENALTY_MESSAGES,checked.error);
   setErrors(key?{[key]:checked.error}:{});
   setFormError(key?'':checked.error);
   return;
  }
  const body={teamId:checked.value.teamId,userId:checked.value.userId,title:checked.value.title,amountCents:checked.value.amountCents};
  if(values.catalogId)body.catalogId=values.catalogId;
  setBusy(true);setFormError('');
  try{
   await apiFetch('/api/cash/penalties',{workspaceId,body});
   notify.success('Strafe vergeben.');
   onSaved();
  }catch(error){
   failWith(error?.message||'Die Strafe konnte nicht vergeben werden.');
  }finally{setBusy(false)}
 }

 return <Dialog open onOpenChange={open=>{if(!open&&!busy)onClose()}}>
  <DialogContent className="max-h-[92dvh] overflow-y-auto bg-card sm:max-w-lg">
   <DialogHeader>
    <DialogTitle>{editing?'Strafe bearbeiten':'Strafe vergeben'}</DialogTitle>
    <DialogDescription>{editing?'Spieler, Titel und Betrag der Strafe ändern.':'Strafe für einen Spieler der Mannschaft eintragen.'}</DialogDescription>
   </DialogHeader>
   <form className="space-y-4" onSubmit={submit} noValidate>
    {!editing&&<div>
     <Label htmlFor="cash-penalty-catalog" className="mb-1.5">Katalog</Label>
     <NativeSelect id="cash-penalty-catalog" className="min-h-11 bg-card" value={values.catalogId}
      onChange={event=>chooseCatalog(event.target.value)} disabled={busy}>
      <option value="">Ohne Katalog</option>
      {entries.map(entry=><option key={entry.id} value={entry.id}>{`${entry.title} (${formatEuro(entry.amountCents)})`}</option>)}
     </NativeSelect>
    </div>}
    <div>
     <Label htmlFor="cash-penalty-title" className="mb-1.5">Titel</Label>
     <Input id="cash-penalty-title" maxLength={CASH_LIMITS.titleMax} autoComplete="off" className="min-h-11"
      value={values.title} onChange={event=>field('title',event.target.value)} disabled={busy}
      aria-invalid={!!errors.title} aria-describedby={errors.title?'cash-penalty-title-error':undefined}/>
     <FieldError id="cash-penalty-title-error" message={errors.title}/>
    </div>
    <div>
     <Label htmlFor="cash-penalty-amount" className="mb-1.5">Betrag in Euro</Label>
     <Input id="cash-penalty-amount" type="text" inputMode="decimal" autoComplete="off" placeholder="z. B. 12,50" className="min-h-11"
      value={values.amount} onChange={event=>field('amount',event.target.value)} disabled={busy}
      aria-invalid={!!errors.amount} aria-describedby={errors.amount?'cash-penalty-amount-error':undefined}/>
     <FieldError id="cash-penalty-amount-error" message={errors.amount}/>
    </div>
    <div>
     <Label htmlFor="cash-penalty-player" className="mb-1.5">Spieler</Label>
     {playerOptions.length>0
      ?<NativeSelect id="cash-penalty-player" className="min-h-11 bg-card" value={values.userId}
        onChange={event=>field('userId',event.target.value)} disabled={busy}>
        {playerOptions.map(player=><option key={player.userId} value={player.userId}>{player.name}</option>)}
       </NativeSelect>
      :<p className="text-sm text-muted-foreground">Noch keine Spieler im Kader.</p>}
    </div>
    {formError&&<p role="alert" className="text-sm font-semibold text-destructive">{formError}</p>}
    <DialogFooter>
     <Button type="button" variant="outline" className="min-h-11" disabled={busy} onClick={onClose}>Abbrechen</Button>
     <Button type="submit" className="min-h-11" disabled={busy||playerOptions.length===0}>
      {busy?<LoaderCircle className="animate-spin" aria-hidden="true"/>:<Check aria-hidden="true"/>}Speichern
     </Button>
    </DialogFooter>
   </form>
  </DialogContent>
 </Dialog>;
}

function CatalogDialog({workspaceId,teamId,catalog,onChanged,onClose}){
 const entries=Array.isArray(catalog)?catalog:[];
 const [editingId,setEditingId]=useState('');
 const [values,setValues]=useState({title:'',amount:''});
 const [errors,setErrors]=useState({});
 const [formError,setFormError]=useState('');
 const [busy,setBusy]=useState(false);
 const [deletingId,setDeletingId]=useState('');

 function field(key,value){
  setValues(old=>({...old,[key]:value}));
  setErrors(old=>{if(!old[key])return old;const next={...old};delete next[key];return next});
 }

 function startEdit(entry){
  setEditingId(entry.id);
  setValues({title:entry.title,amount:euroInputValue(entry.amountCents)});
  setErrors({});setFormError('');
 }

 function resetForm(){
  setEditingId('');
  setValues({title:'',amount:''});
  setErrors({});setFormError('');
 }

 async function submit(event){
  event.preventDefault();
  if(busy)return;
  const editing=!!editingId;
  const input={title:values.title,amountCents:parseEuroToCents(values.amount)};
  const checked=editing
   ?normalizeCatalogInput({id:editingId,...input},{edit:true})
   :normalizeCatalogInput({teamId,...input});
  if(!checked.ok){
   const key=fieldFor(CATALOG_MESSAGES,checked.error);
   setErrors(key?{[key]:checked.error}:{});
   setFormError(key?'':checked.error);
   return;
  }
  setBusy(true);setFormError('');
  try{
   await apiFetch('/api/cash/penalty-catalog',{workspaceId,method:editing?'PATCH':'POST',body:checked.value});
   notify.success(editing?'Katalogeintrag gespeichert.':'Katalogeintrag angelegt.');
   resetForm();
   await onChanged();
  }catch(error){
   const message=error?.message||'Der Katalogeintrag konnte nicht gespeichert werden.';
   const key=fieldFor(CATALOG_MESSAGES,message);
   if(key){setErrors({[key]:message});setFormError('')}
   else{setErrors({});setFormError(message)}
  }finally{setBusy(false)}
 }

 async function remove(entry){
  if(busy||deletingId)return;
  if(!confirm('Katalogeintrag löschen?'))return;
  setDeletingId(entry.id);
  try{
   await apiFetch('/api/cash/penalty-catalog?id='+encodeURIComponent(entry.id),{workspaceId,method:'DELETE'});
   notify.success('Katalogeintrag gelöscht.');
   if(editingId===entry.id)resetForm();
   await onChanged();
  }catch(error){notify.error(error.message)}
  finally{setDeletingId('')}
 }

 return <Dialog open onOpenChange={open=>{if(!open&&!busy&&!deletingId)onClose()}}>
  <DialogContent className="max-h-[92dvh] overflow-y-auto bg-card sm:max-w-lg">
   <DialogHeader>
    <DialogTitle>Strafenkatalog</DialogTitle>
    <DialogDescription>Beträge für wiederkehrende Strafen der Mannschaft festlegen.</DialogDescription>
   </DialogHeader>
   {entries.length===0
    ?<p className="text-sm text-muted-foreground">Der Strafenkatalog ist leer.</p>
    :<ul className="divide-y divide-border overflow-hidden rounded-lg border border-border" aria-label="Strafenkatalog">
      {entries.map(entry=><li key={entry.id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-3 py-2.5">
       <span className="min-w-0 flex-1 truncate text-sm font-medium">{entry.title}</span>
       <span className="shrink-0 text-sm font-semibold tabular-nums">{formatEuro(entry.amountCents)}</span>
       <div className="flex flex-wrap items-center gap-1">
        <Button type="button" variant="ghost" className="min-h-11" disabled={busy||!!deletingId}
         aria-label={`${entry.title} bearbeiten`} onClick={()=>startEdit(entry)}>
         <Pencil aria-hidden="true"/>Bearbeiten
        </Button>
        <Button type="button" variant="ghost" className="min-h-11 text-destructive hover:text-destructive" disabled={busy||!!deletingId}
         aria-label={`${entry.title} löschen`} onClick={()=>remove(entry)}>
         {deletingId===entry.id?<LoaderCircle className="animate-spin" aria-hidden="true"/>:<Trash2 aria-hidden="true"/>}Löschen
        </Button>
       </div>
      </li>)}
     </ul>}
   <form className="space-y-4 border-t border-border pt-4" onSubmit={submit} noValidate>
    <h4 className="text-sm font-semibold">{editingId?'Eintrag bearbeiten':'Neuer Eintrag'}</h4>
    <div>
     <Label htmlFor="cash-catalog-title" className="mb-1.5">Titel</Label>
     <Input id="cash-catalog-title" maxLength={CASH_LIMITS.titleMax} autoComplete="off" className="min-h-11"
      value={values.title} onChange={event=>field('title',event.target.value)} disabled={busy}
      aria-invalid={!!errors.title} aria-describedby={errors.title?'cash-catalog-title-error':undefined}/>
     <FieldError id="cash-catalog-title-error" message={errors.title}/>
    </div>
    <div>
     <Label htmlFor="cash-catalog-amount" className="mb-1.5">Betrag in Euro</Label>
     <Input id="cash-catalog-amount" type="text" inputMode="decimal" autoComplete="off" placeholder="z. B. 5,00" className="min-h-11"
      value={values.amount} onChange={event=>field('amount',event.target.value)} disabled={busy}
      aria-invalid={!!errors.amount} aria-describedby={errors.amount?'cash-catalog-amount-error':undefined}/>
     <FieldError id="cash-catalog-amount-error" message={errors.amount}/>
    </div>
    {formError&&<p role="alert" className="text-sm font-semibold text-destructive">{formError}</p>}
    <DialogFooter>
     {editingId&&<Button type="button" variant="outline" className="min-h-11" disabled={busy} onClick={resetForm}>Abbrechen</Button>}
     <Button type="button" variant="outline" className="min-h-11" disabled={busy} onClick={onClose}>Fertig</Button>
     <Button type="submit" className="min-h-11" disabled={busy||!!deletingId}>
      {busy?<LoaderCircle className="animate-spin" aria-hidden="true"/>:<Check aria-hidden="true"/>}Speichern
     </Button>
    </DialogFooter>
   </form>
  </DialogContent>
 </Dialog>;
}

function playerGroups(fees){
 const groups=new Map();
 for(const fee of fees){
  for(const charge of Array.isArray(fee.charges)?fee.charges:[]){
   if(!groups.has(charge.userId))groups.set(charge.userId,{
    userId:charge.userId,name:charge.name||'Unbekannt',openCents:0,paidCents:0,items:[],
   });
   const group=groups.get(charge.userId);
   const amount=fee.amountCents||0;
   if(charge.status==='open')group.openCents+=amount;
   else if(charge.status==='paid')group.paidCents+=amount;
   group.items.push({fee,charge});
  }
 }
 return [...groups.values()].sort((a,b)=>a.name.localeCompare(b.name,'de')||String(a.userId).localeCompare(String(b.userId)));
}

function PlayerCashView({fees,busyKeys,onChangeCharge,onEditFee}){
 const groups=playerGroups(fees);
 if(!groups.length)return <Card className="border-dashed px-5 py-6 text-center"><p className="text-sm text-muted-foreground">Noch keine Spieler im Kader.</p></Card>;
 return <ul className="space-y-3" aria-label="Beiträge nach Spieler">
  {groups.map(group=><li key={group.userId}>
   <Card className="gap-0 overflow-hidden py-0">
    <div className="px-4 py-4 sm:px-5">
     <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1.5">
      <h4 className="truncate text-base font-semibold">{group.name}</h4>
      <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
       <span>Offen <span className="font-semibold tabular-nums text-foreground">{formatEuro(group.openCents)}</span></span>
       <span>Bezahlt <span className="font-semibold tabular-nums text-foreground">{formatEuro(group.paidCents)}</span></span>
      </p>
     </div>
     <ul className="mt-3 divide-y divide-border overflow-hidden rounded-lg border border-border" aria-label={`Beiträge von ${group.name}`}>
      {group.items.map(({fee,charge})=>{
       const busy=busyKeys?busyKeys.has(fee.id+':'+charge.userId):false;
       return <li key={fee.id} className="px-3 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
         <span className="min-w-0 flex-1 truncate text-sm">{fee.title}</span>
         <Badge variant="secondary" className="shrink-0">{CASH_STATUS_LABELS[charge.status]||charge.status}</Badge>
         <StatusButtons value={charge.status} label={`Status für ${charge.name} bei ${fee.title}`} busy={busy}
          onChange={status=>onChangeCharge(fee,charge,{status,paidOn:status==='paid'?(charge.paidOn||todayBerlinDate()):null,note:charge.note??''})}/>
         <NoteButton name={charge.name} title={fee.title} note={charge.note||''} busy={busy}
          onSave={note=>onChangeCharge(fee,charge,{status:charge.status,paidOn:charge.paidOn,note})}/>
         <Button type="button" variant="ghost" className="min-h-11 shrink-0" disabled={busy}
          aria-label={`Beitrag ${fee.title} bearbeiten`} onClick={()=>onEditFee(fee)}>
          <Pencil aria-hidden="true"/>Bearbeiten
         </Button>
        </div>
       </li>;
      })}
     </ul>
    </div>
   </Card>
  </li>)}
 </ul>;
}

// Juengstes gueltiges paidOn eines Beitrags; ohne solches Datum heute (Berlin).
function feeDetailDate(charges){
 let latest='';
 for(const charge of charges){
  if(charge?.status!=='paid')continue;
  const value=charge.paidOn;
  if(validCashDate(value)&&value>latest)latest=value;
 }
 return latest||todayBerlinDate();
}

function FeeDetailDialog({workspaceId,fee,onClose,onSaved}){
 const charges=Array.isArray(fee.charges)?fee.charges:[];
 const initialDate=feeDetailDate(charges);
 const [original]=useState(()=>draftFromCharges(charges,initialDate));
 const [date,setDate]=useState(initialDate);
 const [draft,setDraft]=useState(()=>draftFromCharges(charges,initialDate));
 const [busy,setBusy]=useState(false);
 const patches=changedChargePatches(original,draft,date);
 const changed=patches.length>0;

 function toggle(userId,paid){
  setDraft(old=>{
   const entry=old[userId];
   if(!entry)return old;
   return {...old,[userId]:{...entry,paid}};
  });
 }

 async function submit(event){
  event.preventDefault();
  if(busy||!changed)return;
  setBusy(true);
  try{
   for(const patch of patches){
    const charge=charges.find(item=>item.userId===patch.userId);
    const checked=normalizeChargeInput({
     feeId:fee.id,userId:patch.userId,status:patch.status,
     paidOn:patch.paidOn,note:charge?.note??'',
    });
    if(!checked.ok){notify.error(checked.error);return}
    await apiFetch('/api/cash/charges',{workspaceId,method:'PATCH',body:checked.value});
   }
   onSaved();
  }catch(error){
   notify.error(error?.message||'Die Änderungen konnten nicht gespeichert werden.');
  }finally{setBusy(false)}
 }

 return <Dialog open onOpenChange={open=>{if(!open&&!busy)onClose()}}>
  <DialogContent className="max-h-[92dvh] overflow-y-auto bg-card sm:max-w-lg">
   <DialogHeader>
    <DialogTitle>{fee.title}</DialogTitle>
    <DialogDescription>Zahlungen der Spieler für diesen Beitrag bearbeiten.</DialogDescription>
   </DialogHeader>
   <form className="space-y-4" onSubmit={submit} noValidate>
    <div>
     <Label htmlFor="cash-detail-date" className="mb-1.5">Bezahldatum</Label>
     <Input id="cash-detail-date" type="date" className="min-h-11" value={date} disabled={busy}
      onChange={event=>setDate(event.target.value)}/>
     <p className="mt-1.5 text-xs text-muted-foreground">Änderungen werden mit diesem Bezahldatum übernommen.</p>
    </div>
    {charges.length>0
     ?<ul className="divide-y divide-border overflow-hidden rounded-lg border border-border" aria-label={`Spieler ${fee.title}`}>
       {charges.map(charge=>{
        const entry=draft[charge.userId];
        const waived=entry?.status==='waived'||charge.status==='waived';
        const paid=entry?.paid===true;
        const statusKey=waived?'waived':paid?'paid':'open';
        return <li key={charge.userId} className="flex flex-wrap items-center gap-2 px-3 py-2.5">
         <span className="min-w-0 flex-1 truncate text-sm">{charge.name}</span>
         <Badge variant="secondary" className="shrink-0">{CASH_STATUS_LABELS[statusKey]}</Badge>
         {!waived&&<label className="flex min-h-11 shrink-0 cursor-pointer items-center px-1">
          <input type="checkbox" aria-label={`${charge.name} bezahlt`} className="size-4 accent-primary"
           checked={paid} disabled={busy} onChange={event=>toggle(charge.userId,event.target.checked)}/>
         </label>}
        </li>;
       })}
      </ul>
     :<p className="text-sm text-muted-foreground">Noch keine Spieler im Kader.</p>}
    <DialogFooter>
     <Button type="button" variant="outline" className="min-h-11" disabled={busy} onClick={onClose}>Abbrechen</Button>
     <Button type="submit" className="min-h-11" disabled={busy||!changed}>
      {busy?<LoaderCircle className="animate-spin" aria-hidden="true"/>:<Check aria-hidden="true"/>}Speichern
     </Button>
    </DialogFooter>
   </form>
  </DialogContent>
 </Dialog>;
}

function FeeCard({fee,busyKeys,onChangeCharge,onOpenDetail,onEditFee}){
 const charges=Array.isArray(fee.charges)?fee.charges:[];
 const total=charges.length;
 const paidCount=fee.counts?.paid??0;
 return <Card className="gap-0 overflow-hidden py-0">
  <div className="px-4 py-4 sm:px-5">
   <div className="flex flex-wrap items-start gap-2">
    <button type="button" className="flex min-h-11 min-w-0 flex-1 flex-wrap items-start justify-between gap-x-3 gap-y-1.5 rounded-lg text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/25"
     onClick={()=>onOpenDetail(fee)}>
     <span className="min-w-0">
      <span className="block truncate text-base font-semibold">{fee.title}</span>
      <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
       <span className="font-semibold tabular-nums text-foreground">{formatEuro(fee.amountCents)}</span>
       {fee.season&&<span>{fee.season}</span>}
       {fee.dueOn&&<span>Fällig am {formatDate(fee.dueOn)}</span>}
      </span>
     </span>
     <Badge variant="secondary" className="shrink-0 tabular-nums">{`${paidCount} von ${total} bezahlt`}</Badge>
    </button>
    <Button type="button" variant="ghost" className="min-h-11 shrink-0" aria-label={`Beitrag ${fee.title} bearbeiten`} onClick={()=>onEditFee(fee)}>
     <Pencil aria-hidden="true"/>Bearbeiten
    </Button>
   </div>
   {charges.length>0
    ?<ul className="mt-3 divide-y divide-border overflow-hidden rounded-lg border border-border" aria-label={`Zahlungen ${fee.title}`}>
      {charges.map(charge=>{
       const busy=busyKeys?busyKeys.has(fee.id+':'+charge.userId):false;
       return <li key={charge.userId} className="px-3 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
         <span className="min-w-0 flex-1 truncate text-sm">{charge.name}</span>
         <StatusButtons value={charge.status} label={`Status für ${charge.name}`} busy={busy}
          onChange={status=>onChangeCharge(fee,charge,{status,paidOn:status==='paid'?(charge.paidOn||todayBerlinDate()):null,note:charge.note??''})}/>
         <NoteButton name={charge.name} title={fee.title} note={charge.note||''} busy={busy}
          onSave={note=>onChangeCharge(fee,charge,{status:charge.status,paidOn:charge.paidOn,note})}/>
        </div>
        {charge.status==='paid'&&<div className="mt-2 grid gap-2 sm:grid-cols-2">
         <Input key="paid-on" type="date" aria-label="Bezahlt am" className="min-h-11" value={charge.paidOn||''} disabled={busy}
          onChange={event=>onChangeCharge(fee,charge,{status:'paid',paidOn:event.target.value,note:charge.note??''})}/>
        </div>}
       </li>;
      })}
     </ul>
    :<p className="mt-3 text-sm text-muted-foreground">Noch keine Spieler im Kader.</p>}
  </div>
 </Card>;
}

// Unterreiter der Kassenseite. Reihenfolge und Beschriftung wie festgelegt.
const CASH_SECTIONS=[
 {id:'fees',label:'Beiträge'},
 {id:'strafen',label:'Strafen'},
 {id:'entries',label:'Ein-/Ausgaben'},
 {id:'mine',label:'Meine Kasse'},
];

function reminderExtras(result){
 const skipped=Array.isArray(result?.skipped)?result.skipped.length:0;
 const failed=Array.isArray(result?.failed)?result.failed.length:0;
 const unreachable=Array.isArray(result?.unreachable)?result.unreachable.length:0;
 const parts=[];
 if(skipped)parts.push(`${skipped} heute bereits erinnert`);
 if(unreachable)parts.push(`${unreachable} nicht erreichbar`);
 if(failed)parts.push(`${failed} fehlgeschlagen`);
 return parts.join(', ');
}

export default function Cash({workspaceId,user}){
 const [teams,setTeams]=useState({status:'loading',items:[],error:''});
 const [teamsKey,setTeamsKey]=useState(0);
 const [teamId,setTeamId]=useState('');
 const [overview,setOverview]=useState({status:'idle',data:null,error:''});
 const [view,setView]=useState('fee');
 const [section,setSection]=useState('fees');
 // Eigene Beitraege und Strafen: erst beim ersten Oeffnen des Reiters geladen.
 const [mine,setMine]=useState({status:'idle',charges:[],penalties:[],error:''});
 const mineStarted=useRef(false);
 const [onlyOpen,setOnlyOpen]=useState(true);
 const [feeOpen,setFeeOpen]=useState(false);
 const [feeEdit,setFeeEdit]=useState(null);
 const [penaltyForm,setPenaltyForm]=useState(null);
 const [catalogOpen,setCatalogOpen]=useState(false);
 const [entryOpen,setEntryOpen]=useState(false);
 const [entryKind,setEntryKind]=useState('expense');
 const [entryQuery,setEntryQuery]=useState('');
 const [entryKindFilter,setEntryKindFilter]=useState('all');
 const [detailFeeId,setDetailFeeId]=useState('');
 // Laufende Schreibvorgaenge je Schluessel (Beitrag:Spieler, Eintrag).
 const [busyKeys,setBusyKeys]=useState(()=>new Set());
 const busyRef=useRef(new Set());
 const markBusy=(key,on)=>{if(on)busyRef.current.add(key);else busyRef.current.delete(key);setBusyKeys(new Set(busyRef.current))};
 const [reminding,setReminding]=useState(false);
 const [reportBusy,setReportBusy]=useState('');
 const [printingReport,setPrintingReport]=useState(false);
 const [report,setReport]=useState(null);
 // Aktuelle Auswahl fuer asynchrone Abschluesse (Mutationen, Nachladen).
 const teamIdRef=useRef(teamId);
 const loadTicket=useRef(0);
 teamIdRef.current=teamId;

 useEffect(()=>{
  const controller=new AbortController(),{signal}=controller;
  setTeams({status:'loading',items:[],error:''});
  apiFetch('/api/cash',{workspaceId,signal})
   .then(data=>{
    if(signal.aborted)return;
    const items=Array.isArray(data?.teams)?data.teams:[];
    setTeams({status:'ready',items,error:''});
    if(items.length)setTeamId(current=>current&&items.some(team=>team.id===current)?current:items[0].id);
   })
   .catch(error=>{
    if(error?.name==='AbortError'||signal.aborted)return;
    setTeams({status:'error',items:[],error:error?.message||'Die Mannschaftskasse konnte nicht geladen werden.'});
   });
  return()=>controller.abort();
 },[workspaceId,teamsKey]);

 // Uebersicht laden; ohne Signal nach Aenderungen, mit Signal beim Wechsel der Mannschaft.
 // teamIdRef und die laufende Nummer verwerfen spaete Antworten: eine Antwort der
 // alten Mannschaft darf die neu gewaehlte nicht ueberschreiben.
 const loadOverview=useCallback(async(signal)=>{
  const requestedTeam=teamIdRef.current;
  if(!requestedTeam)return;
  const ticket=++loadTicket.current;
  const stillCurrent=()=>ticket===loadTicket.current&&teamIdRef.current===requestedTeam;
  try{
   const data=await apiFetch('/api/cash?teamId='+encodeURIComponent(requestedTeam),{workspaceId,signal});
   if(signal?.aborted||!stillCurrent())return;
   if(data?.teamId&&data.teamId!==requestedTeam)return;
   setOverview({status:'ready',data,error:''});
  }catch(error){
   if(error?.name==='AbortError'||signal?.aborted||!stillCurrent())return;
   setOverview({status:'error',data:null,error:error?.message||'Die Mannschaftskasse konnte nicht geladen werden.'});
  }
 },[workspaceId]);

 useEffect(()=>{
  if(!teamId)return undefined;
  const controller=new AbortController();
  setOverview({status:'loading',data:null,error:''});
  loadOverview(controller.signal);
  return()=>controller.abort();
 },[loadOverview,teamId]);

 const reload=useCallback(()=>loadOverview(),[loadOverview]);

 async function loadMine(){
  setMine(old=>({...old,status:'loading',error:''}));
  try{
   const data=await apiFetch('/api/cash/mine',{workspaceId});
   setMine({
    status:'ready',
    charges:Array.isArray(data?.charges)?data.charges:[],
    penalties:Array.isArray(data?.penalties)?data.penalties:[],
    error:'',
   });
  }catch(error){
   setMine({status:'error',charges:[],penalties:[],error:error?.message||'Die eigenen Beiträge konnten nicht geladen werden.'});
  }
 }

 function goToSection(id){
  setSection(id);
  if(id==='mine'&&!mineStarted.current){
   mineStarted.current=true;
   loadMine();
  }
 }

 function openEntryForm(kind){
  setEntryKind(kind);
  setEntryOpen(true);
 }

 async function changeCharge(fee,charge,patch){
  const checked=normalizeChargeInput({
   feeId:fee.id,userId:charge.userId,status:patch.status,
   paidOn:patch.paidOn??null,note:patch.note??charge.note??'',
  });
  if(!checked.ok){notify.error(checked.error);return false}
  const key=fee.id+':'+charge.userId;
  if(busyRef.current.has(key))return false;
  const originTeam=teamIdRef.current;
  markBusy(key,true);
  try{
   await apiFetch('/api/cash/charges',{workspaceId,method:'PATCH',body:checked.value});
   // Nur die noch gewaehlte Mannschaft nachladen; die Anfrage selbst darf enden.
   if(teamIdRef.current===originTeam)await reload();
   return true;
  }catch(error){notify.error(error.message);return false}
  finally{markBusy(key,false)}
 }

 async function deleteEntry(entry){
  if(!confirm('Eintrag löschen?'))return;
  const entryKey='entry:'+entry.id;
  if(busyRef.current.has(entryKey))return;
  const originTeam=teamIdRef.current;
  markBusy(entryKey,true);
  try{
   await apiFetch('/api/cash/entries?id='+encodeURIComponent(entry.id),{workspaceId,method:'DELETE'});
   notify.success('Eintrag gelöscht.');
   if(teamIdRef.current===originTeam)await reload();
  }catch(error){notify.error(error.message)}
  finally{markBusy(entryKey,false)}
 }

 async function changePenalty(penalty,patch){
  const checked=normalizePenaltyEdit({
   id:penalty.id,status:patch.status,
   paidOn:patch.paidOn??null,note:patch.note??penalty.note??'',
  });
  if(!checked.ok){notify.error(checked.error);return false}
  const key='penalty:'+penalty.id;
  if(busyRef.current.has(key))return false;
  const originTeam=teamIdRef.current;
  markBusy(key,true);
  try{
   await apiFetch('/api/cash/penalties',{workspaceId,method:'PATCH',body:checked.value});
   if(teamIdRef.current===originTeam)await reload();
   return true;
  }catch(error){notify.error(error.message);return false}
  finally{markBusy(key,false)}
 }

 async function deletePenalty(penalty){
  if(!confirm('Strafe löschen?'))return;
  const key='penalty:'+penalty.id;
  if(busyRef.current.has(key))return;
  const originTeam=teamIdRef.current;
  markBusy(key,true);
  try{
   await apiFetch('/api/cash/penalties?id='+encodeURIComponent(penalty.id),{workspaceId,method:'DELETE'});
   notify.success('Strafe gelöscht.');
   if(teamIdRef.current===originTeam)await reload();
  }catch(error){notify.error(error.message)}
  finally{markBusy(key,false)}
 }

 async function remind(){
  if(reminding||!teamId)return;
  setReminding(true);
  try{
   const result=await apiFetch('/api/cash/remind',{workspaceId,body:{teamId}});
   const sent=Number.isInteger(result?.sent)?result.sent:0;
   const extras=reminderExtras(result);
   if(sent>0){
    notify.success(`Erinnerung gesendet: ${sent}`);
    if(extras)notify.info(extras+'.');
   }else{
    notify.info(extras?`Keine Erinnerung gesendet: ${extras}.`:'Keine Erinnerung gesendet.');
   }
  }catch(error){notify.error(error.message)}
  finally{setReminding(false)}
 }

 // Kassenbericht laden: alle Beitraege und Ein-/Ausgaben der Mannschaft.
 // Derselbe Report traegt Druck und CSV-Download.
 async function loadReport(requestedTeam){
  const query='teamId='+encodeURIComponent(requestedTeam);
  return apiFetch('/api/cash/report?'+query,{workspaceId});
 }

 async function printReport(){
  const originTeam=teamIdRef.current;
  if(reportBusy||printingReport||!originTeam)return;
  setReportBusy('print');
  try{
   const loaded=await loadReport(originTeam);
   if(!loaded||teamIdRef.current!==originTeam)return;
   setReport(loaded);
   setPrintingReport(true);
  }catch(error){notify.error(error.message)}
  finally{setReportBusy('')}
 }

 async function downloadCsv(){
  const originTeam=teamIdRef.current;
  if(reportBusy||printingReport||!originTeam)return;
  setReportBusy('csv');
  try{
   const loaded=await loadReport(originTeam);
   if(!loaded)return;
   const teamName=loaded.teamName||teams.items.find(team=>team.id===originTeam)?.name||'Mannschaft';
   const filename=reportFilename(teamName);
   const blob=new Blob([cashReportCsv(loaded)],{type:'text/csv;charset=utf-8'});
   const url=URL.createObjectURL(blob);
   const link=document.createElement('a');
   link.href=url;link.download=filename;
   document.body.appendChild(link);link.click();link.remove();
   const timer=setTimeout(()=>URL.revokeObjectURL(url),2000);
   timer?.unref?.();
   notify.success('CSV heruntergeladen: '+filename);
  }catch(error){notify.error(error.message)}
  finally{setReportBusy('')}
 }

 if(teams.status==='error')return <Card className="border-destructive/30 px-5 py-5">
  <p role="alert" className="text-sm font-semibold text-destructive">{teams.error}</p>
  <Button type="button" variant="outline" className="mt-3 min-h-11 w-fit" onClick={()=>setTeamsKey(value=>value+1)}>Erneut versuchen</Button>
 </Card>;

 // Ohne berechtigte Mannschaft (auch ohne Kassenrecht) bleibt der Reiter leer.
 if(!teams.items.length)return null;

 const data=overview.data;
 const fees=Array.isArray(data?.fees)?data.fees:[];
 const players=rosterPlayers(data?.players,fees);
 const entries=Array.isArray(data?.entries)?data.entries:[];
 const penalties=Array.isArray(data?.penalties)?data.penalties:[];
 const penaltyCatalog=Array.isArray(data?.penaltyCatalog)?data.penaltyCatalog:[];
 const stand=data?.stand||{paidCents:0,penaltyPaidCents:0,incomeCents:0,expenseCents:0,balanceCents:0};
 const openCount=fees.reduce((sum,fee)=>sum+(fee.counts?.open||0),0);
 const feeSummary=cashFeeSummary(fees);
 const penaltyStats=penaltySummary(penalties);
 const detailFee=fees.find(fee=>fee.id===detailFeeId)||null;
 const entryGroups=groupEntriesByDate(filterCashEntries(entries,{query:entryQuery,kind:entryKindFilter}));
 const mineRows=[
  ...mine.charges.map((charge,index)=>({kind:'charge',key:`charge-${charge.feeId||index}-${index}`,charge})),
  ...mine.penalties.map((penalty,index)=>({kind:'penalty',key:`penalty-${penalty.id||index}`,penalty})),
 ];
 const mineOpenCents=mine.charges.reduce((sum,item)=>sum+(item.status==='open'?(item.amountCents||0):0),0)
  +mine.penalties.reduce((sum,item)=>sum+(item.status==='open'?(item.amountCents||0):0),0);
 const mineList=onlyOpen?mineRows.filter(row=>(row.kind==='charge'?row.charge.status:row.penalty.status)==='open'):mineRows;

 return <section className="space-y-5">
  <Card className="gap-0 overflow-hidden py-0">
   <div className="flex flex-col gap-4 px-5 py-5 sm:flex-row sm:items-end sm:justify-between">
    <div className="min-w-0">
     <h2 className="flex items-center gap-2 font-display text-[1.9rem] font-semibold leading-none">
      <Wallet className="size-6 text-primary" aria-hidden="true"/>Kasse
     </h2>
     <p className="mt-2 text-sm leading-relaxed text-muted-foreground">Beiträge, Ein- und Ausgaben deiner Mannschaft.</p>
    </div>
    <div className="min-w-0 sm:w-64">
     <Label htmlFor="cash-team" className="mb-1.5">Mannschaft</Label>
     <NativeSelect id="cash-team" aria-label="Mannschaft" className="min-h-11 bg-card" value={teamId} onChange={event=>setTeamId(event.target.value)}>
      {teams.items.map(team=><option key={team.id} value={team.id}>{team.name}</option>)}
     </NativeSelect>
    </div>
   </div>
  </Card>

  {overview.status==='error'&&<Card className="border-destructive/30 px-5 py-5">
   <p role="alert" className="text-sm font-semibold text-destructive">{overview.error}</p>
   <Button type="button" variant="outline" className="mt-3 min-h-11 w-fit" onClick={()=>reload()}>Erneut versuchen</Button>
  </Card>}

  {overview.status==='loading'&&!data&&<p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
   <LoaderCircle className="size-4 animate-spin" aria-hidden="true"/>Kasse wird geladen …
  </p>}

  {data&&<>
   <Card className="gap-0 overflow-hidden py-0">
    <div className="px-5 py-5 text-center">
     <p className="text-[11px] font-semibold tracking-[0.12em] text-muted-foreground uppercase">Kassenstand</p>
     <p className="mt-1.5 font-display text-[2.4rem] font-semibold leading-none tabular-nums">{formatEuro(stand.balanceCents)}</p>
     <p className="mt-2 text-sm text-muted-foreground">Stand: {formatDate(cashStandDate(data))}</p>
     <p className="mt-3 text-sm text-muted-foreground">
      {`Strafen bezahlt ${formatEuro(stand.penaltyPaidCents??0)} · Beiträge bezahlt ${formatEuro(stand.paidCents)} · Einnahmen ${formatEuro(stand.incomeCents)} · Ausgaben ${formatEuro(stand.expenseCents)}`}
     </p>
    </div>
   </Card>

   <div role="tablist" aria-label="Kassenbereiche" className="flex flex-wrap gap-2">
    {CASH_SECTIONS.map((item,index)=><Button key={item.id} id={`cash-tab-${item.id}`} type="button" role="tab"
     aria-selected={section===item.id} aria-controls={`cash-panel-${item.id}`} tabIndex={section===item.id?0:-1}
     variant={section===item.id?'default':'outline'} className="min-h-11"
     onClick={()=>goToSection(item.id)}
     onKeyDown={event=>{
      if(event.key!=='ArrowRight'&&event.key!=='ArrowLeft')return;
      event.preventDefault();
      const next=CASH_SECTIONS[(index+(event.key==='ArrowRight'?1:-1)+CASH_SECTIONS.length)%CASH_SECTIONS.length];
      goToSection(next.id);
      document.getElementById(`cash-tab-${next.id}`)?.focus?.();
     }}>{item.label}</Button>)}
   </div>

   {section==='fees'&&<div id="cash-panel-fees" role="tabpanel" aria-labelledby="cash-tab-fees">
    <section className="space-y-3">
     <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="font-display text-[1.5rem] font-semibold leading-tight">Beiträge</h3>
      <Button type="button" className="min-h-11" onClick={()=>setFeeOpen(true)}><Plus aria-hidden="true"/>Beitrag anlegen</Button>
     </div>
     <div role="tablist" aria-label="Beiträge anzeigen" className="inline-flex w-fit rounded-lg border border-border bg-card p-1">
      <Button type="button" role="tab" aria-selected={view==='fee'} variant={view==='fee'?'secondary':'ghost'} className="min-h-11" onClick={()=>setView('fee')}>Nach Beitrag</Button>
      <Button type="button" role="tab" aria-selected={view==='player'} variant={view==='player'?'secondary':'ghost'} className="min-h-11" onClick={()=>setView('player')}>Nach Spieler</Button>
     </div>
     <div role="group" aria-label="Kennzahlen Beiträge" className="grid grid-cols-2 gap-3">
      <Card className="gap-0 px-4 py-3">
       <p className="text-xs text-muted-foreground">Offene Beiträge</p>
       <p className="mt-1 font-display text-xl font-semibold leading-none tabular-nums">{formatEuro(feeSummary.openCents)}</p>
      </Card>
      <Card className="gap-0 px-4 py-3">
       <p className="text-xs text-muted-foreground">Bezahlt</p>
       <p className="mt-1 font-display text-xl font-semibold leading-none tabular-nums">{`${feeSummary.doneCount}/${feeSummary.totalCount}`}</p>
      </Card>
     </div>
     {fees.length===0
      ?<Card className="border-dashed px-5 py-6 text-center"><p className="text-sm text-muted-foreground">Noch keine Beiträge.</p></Card>
      :view==='player'
       ?<PlayerCashView fees={fees} busyKeys={busyKeys} onChangeCharge={changeCharge} onEditFee={fee=>setFeeEdit(fee)}/>
       :fees.map(fee=><FeeCard key={fee.id} fee={fee} busyKeys={busyKeys} onChangeCharge={changeCharge} onOpenDetail={fee=>setDetailFeeId(fee.id)} onEditFee={fee=>setFeeEdit(fee)}/>)}
    </section>
   </div>}

   {section==='strafen'&&<div id="cash-panel-strafen" role="tabpanel" aria-labelledby="cash-tab-strafen">
    <section className="space-y-3">
     <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="font-display text-[1.5rem] font-semibold leading-tight">Strafen</h3>
      <div className="flex flex-wrap items-center gap-2">
       <Button type="button" className="min-h-11" onClick={()=>setPenaltyForm({initial:null})}><Plus aria-hidden="true"/>Strafe vergeben</Button>
       <Button type="button" variant="outline" className="min-h-11" onClick={()=>setCatalogOpen(true)}>Strafenkatalog</Button>
      </div>
     </div>
     <div role="group" aria-label="Kennzahlen Strafen" className="grid grid-cols-2 gap-3">
      <Card className="gap-0 px-4 py-3">
       <p className="text-xs text-muted-foreground">Offene Strafen</p>
       <p className="mt-1 font-display text-xl font-semibold leading-none tabular-nums">{formatEuro(penaltyStats.openCents)}</p>
      </Card>
      <Card className="gap-0 px-4 py-3">
       <p className="text-xs text-muted-foreground">Bezahlt</p>
       <p className="mt-1 font-display text-xl font-semibold leading-none tabular-nums">{`${penaltyStats.doneCount}/${penaltyStats.totalCount}`}</p>
      </Card>
     </div>
     {penalties.length===0
      ?<Card className="border-dashed px-5 py-6 text-center"><p className="text-sm text-muted-foreground">Noch keine Strafen.</p></Card>
      :<ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card" aria-label="Strafen">
        {penalties.map(penalty=>{
         const busy=busyKeys.has('penalty:'+penalty.id);
         const name=penalty.name||'Unbekannt';
         const title=penalty.title||'Strafe';
         return <li key={penalty.id} className="px-4 py-3">
          <div className="flex flex-wrap items-start gap-x-3 gap-y-1">
           <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{name}</p>
            <p className="truncate text-sm text-muted-foreground">{title}</p>
           </div>
           <span className="shrink-0 text-sm font-semibold tabular-nums">{formatEuro(penalty.amountCents||0)}</span>
          </div>
          {penalty.status==='paid'&&penalty.paidOn&&<p className="mt-1 text-xs text-muted-foreground">{`Bezahlt am ${formatDate(penalty.paidOn)}`}</p>}
          <div className="mt-2 flex flex-wrap items-center gap-2">
           <StatusButtons value={penalty.status} label={`Status für ${name} bei ${title}`} busy={busy}
            onChange={status=>changePenalty(penalty,{status,paidOn:status==='paid'?(penalty.paidOn||todayBerlinDate()):null,note:penalty.note??''})}/>
           <NoteButton name={name} title={title} note={penalty.note||''} busy={busy}
            onSave={note=>changePenalty(penalty,{status:penalty.status,paidOn:penalty.paidOn,note})}/>
           <Button type="button" variant="ghost" className="min-h-11 shrink-0" disabled={busy}
            aria-label={`Strafe für ${name} bearbeiten`} onClick={()=>setPenaltyForm({initial:penalty})}>
            <Pencil aria-hidden="true"/>Bearbeiten
           </Button>
           <Button type="button" variant="ghost" className="min-h-11 shrink-0 text-destructive hover:text-destructive" disabled={busy}
            aria-label={`${title} für ${name} löschen`} onClick={()=>deletePenalty(penalty)}>
            {busy?<LoaderCircle className="animate-spin" aria-hidden="true"/>:<Trash2 aria-hidden="true"/>}Löschen
           </Button>
          </div>
         </li>;
        })}
       </ul>}
    </section>
   </div>}

   {section==='entries'&&<div id="cash-panel-entries" role="tabpanel" aria-labelledby="cash-tab-entries">
    <section className="space-y-3">
     <h3 className="font-display text-[1.5rem] font-semibold leading-tight">Ein-/Ausgaben</h3>
     <div className="grid grid-cols-2 gap-3">
      <Button type="button" className="min-h-11 w-full bg-emerald-700 text-white hover:bg-emerald-800"
       onClick={()=>openEntryForm('income')}>+ Einnahme</Button>
      <Button type="button" variant="destructive" className="min-h-11 w-full"
       onClick={()=>openEntryForm('expense')}>− Ausgabe</Button>
     </div>
     <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
      <div className="min-w-0 flex-1">
       <Label htmlFor="cash-entry-search" className="mb-1.5">Suche</Label>
       <Input id="cash-entry-search" type="search" aria-label="Suche in Beschreibung"
        placeholder="Suche in Beschreibung" autoComplete="off" className="min-h-11"
        value={entryQuery} onChange={event=>setEntryQuery(event.target.value)}/>
      </div>
      <div className="sm:w-44">
       <Label htmlFor="cash-entry-kind-filter" className="mb-1.5">Art</Label>
       <NativeSelect id="cash-entry-kind-filter" aria-label="Art filtern" className="min-h-11 bg-card"
        value={entryKindFilter} onChange={event=>setEntryKindFilter(event.target.value)}>
        <option value="all">Alle</option>
        <option value="income">Einnahmen</option>
        <option value="expense">Ausgaben</option>
       </NativeSelect>
      </div>
     </div>
     {entries.length===0
      ?<Card className="border-dashed px-5 py-6 text-center"><p className="text-sm text-muted-foreground">Noch keine Ein-/Ausgaben.</p></Card>
      :entryGroups.length===0
       ?<Card className="border-dashed px-5 py-6 text-center"><p className="text-sm text-muted-foreground">Keine Umsätze für diesen Filter.</p></Card>
       :<div className="space-y-4">
         {entryGroups.map(group=>{
          const label=group.date?formatDate(group.date):'Ohne Datum';
          return <div key={group.date||'ohne-datum'} className="space-y-1.5">
           <h4 className="text-sm font-semibold text-muted-foreground">{label}</h4>
           <ul aria-label={`Umsätze ${label}`} className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
            {group.entries.map(entry=>{
             const busy=busyKeys.has('entry:'+entry.id);
             const income=entry.kind==='income';
             return <li key={entry.id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-4 py-3">
              <div className="min-w-0 flex-1">
               <p className="truncate text-sm font-medium">{entry.description}</p>
              </div>
              <span className={`shrink-0 text-sm font-semibold tabular-nums ${income?'text-emerald-700':'text-destructive'}`}>
               {`${income?'+':'−'}${formatEuro(entry.amountCents)}`}
              </span>
              <Button type="button" variant="ghost" className="min-h-11 shrink-0 text-destructive hover:text-destructive" disabled={busy}
               aria-label={`${entry.description} löschen`} onClick={()=>deleteEntry(entry)}>
               {busy?<LoaderCircle className="animate-spin" aria-hidden="true"/>:<Trash2 aria-hidden="true"/>}Löschen
              </Button>
             </li>;
            })}
           </ul>
          </div>;
         })}
        </div>}
    </section>
   </div>}

   {section==='mine'&&<div id="cash-panel-mine" role="tabpanel" aria-labelledby="cash-tab-mine">
    <section className="space-y-3">
     <Card className="gap-0 px-5 py-5">
      <div className="flex flex-wrap items-end justify-between gap-x-3 gap-y-2">
       <h3 className="min-w-0 truncate font-display text-[1.5rem] font-semibold leading-tight">{user?.name||'Meine Kasse'}</h3>
       {mine.status==='ready'&&<p className="shrink-0 text-sm text-muted-foreground">{`${formatEuro(mineOpenCents)} offen`}</p>}
      </div>
     </Card>
     <div className="flex items-center justify-between gap-3">
      <Label htmlFor="cash-mine-only-open">Nur offene anzeigen</Label>
      <Switch id="cash-mine-only-open" aria-label="Nur offene anzeigen" className="shrink-0" checked={onlyOpen} onCheckedChange={setOnlyOpen}/>
     </div>
     {mine.status==='loading'&&<p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
      <LoaderCircle className="size-4 animate-spin" aria-hidden="true"/>Meine Beiträge werden geladen …
     </p>}
     {mine.status==='error'&&<Card className="border-destructive/30 px-5 py-5">
      <p role="alert" className="text-sm font-semibold text-destructive">{mine.error}</p>
      <Button type="button" variant="outline" className="mt-3 min-h-11 w-fit" onClick={loadMine}>Erneut versuchen</Button>
     </Card>}
     {mine.status==='ready'&&(mineList.length===0
      ?<Card className="border-dashed px-5 py-6 text-center"><p className="text-sm text-muted-foreground">{onlyOpen?'Keine offenen Posten.':'Keine Beiträge oder Strafen.'}</p></Card>
      :<ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card" aria-label="Meine Beiträge">
        {mineList.map(row=>{
         if(row.kind==='penalty'){
          const penalty=row.penalty;
          const paid=penalty.status==='paid';
          const date=paid?(penalty.paidOn||''):(penalty.createdAt||'');
          return <li key={row.key} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3">
           <div className="min-w-0 flex-1">
            <p className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-sm font-medium">
             <Badge variant="outline" className="shrink-0">Strafe</Badge>
             <span className="min-w-0 truncate">{penalty.title}</span>
            </p>
            {date&&<p className="mt-0.5 text-xs text-muted-foreground">{formatDate(date)}</p>}
           </div>
           <Badge variant="secondary" className="shrink-0">{CASH_STATUS_LABELS[penalty.status]||penalty.status}</Badge>
           <span className="shrink-0 text-sm font-semibold tabular-nums">{formatEuro(penalty.amountCents||0)}</span>
          </li>;
         }
         const charge=row.charge;
         const paid=charge.status==='paid';
         const date=paid?(charge.paidOn||''):(charge.dueOn||'');
         return <li key={row.key} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3">
          <div className="min-w-0 flex-1">
           <p className="truncate text-sm font-medium">{charge.title}</p>
           {date&&<p className="mt-0.5 text-xs text-muted-foreground">{formatDate(date)}</p>}
          </div>
          <Badge variant="secondary" className="shrink-0">{CASH_STATUS_LABELS[charge.status]||charge.status}</Badge>
          <span className="shrink-0 text-sm font-semibold tabular-nums">{formatEuro(charge.amountCents||0)}</span>
         </li>;
        })}
       </ul>)}
    </section>
   </div>}

   <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
    <p className="text-xs text-muted-foreground">
     {openCount===0?'Alle Beiträge sind bezahlt oder befreit.':openCount===1?'1 offene Zahlung':`${openCount} offene Zahlungen`}
    </p>
    <div className="flex flex-wrap items-center gap-2">
     <Button type="button" variant="outline" className="min-h-11" disabled={!!reportBusy||printingReport} onClick={printReport}>
      {reportBusy==='print'?<LoaderCircle className="animate-spin" aria-hidden="true"/>:<Printer aria-hidden="true"/>}Kassenbericht drucken
     </Button>
     <Button type="button" variant="outline" className="min-h-11" disabled={!!reportBusy||printingReport} onClick={downloadCsv}>
      {reportBusy==='csv'?<LoaderCircle className="animate-spin" aria-hidden="true"/>:<Download aria-hidden="true"/>}CSV herunterladen
     </Button>
     {openCount>0&&<Button type="button" variant="outline" className="min-h-11" disabled={reminding} onClick={remind}>
      {reminding?<LoaderCircle className="animate-spin" aria-hidden="true"/>:<Bell aria-hidden="true"/>}Erinnerung an Offene
     </Button>}
    </div>
   </div>
   </>}

  {feeOpen&&<FeeForm workspaceId={workspaceId} teamId={teamId} onSaved={()=>{setFeeOpen(false);reload()}} onClose={()=>setFeeOpen(false)}/>}
  {feeEdit&&<FeeForm workspaceId={workspaceId} teamId={teamId} initial={feeEdit}
   onSaved={()=>{setFeeEdit(null);reload()}} onClose={()=>setFeeEdit(null)}/>}
  {penaltyForm&&<PenaltyForm workspaceId={workspaceId} teamId={teamId} players={players} catalog={penaltyCatalog}
   initial={penaltyForm.initial}
   onSaved={()=>{setPenaltyForm(null);reload()}} onClose={()=>setPenaltyForm(null)}/>}
  {catalogOpen&&<CatalogDialog workspaceId={workspaceId} teamId={teamId} catalog={penaltyCatalog}
   onChanged={()=>reload()} onClose={()=>setCatalogOpen(false)}/>}
  {entryOpen&&<EntryForm workspaceId={workspaceId} teamId={teamId} initialKind={entryKind} onSaved={()=>{setEntryOpen(false);reload()}} onClose={()=>setEntryOpen(false)}/>}
  {detailFee&&<FeeDetailDialog key={detailFee.id} workspaceId={workspaceId} fee={detailFee}
   onSaved={()=>{setDetailFeeId('');reload(true)}} onClose={()=>setDetailFeeId('')}/>}
  {printingReport&&report&&<CashReportPrint report={report} onDone={()=>{setPrintingReport(false);setReport(null)}}/>}
 </section>;
}
