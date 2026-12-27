import {useCallback,useEffect,useId,useMemo,useRef,useState} from 'react';
import {apiFetch} from '../lib/api.js';
import {notify} from '../lib/toast.js';
import {Button} from '@/components/ui/button';
import {Card} from '@/components/ui/card';
import {Badge} from '@/components/ui/badge';
import {Input} from '@/components/ui/input';
import {Label} from '@/components/ui/label';
import {Textarea} from '@/components/ui/textarea';
import {NativeSelect} from '@/components/ui/native-select';
import {Dialog,DialogContent,DialogDescription,DialogFooter,DialogHeader,DialogTitle} from '@/components/ui/dialog';
import {cn} from '@/lib/utils';
import {
 SCOUTING_NAME_MESSAGE,SCOUTING_POSITION_MESSAGE,SCOUTING_CLUB_MESSAGE,SCOUTING_CURRENT_TEAM_MESSAGE,
 SCOUTING_PHONE_MESSAGE,SCOUTING_EMAIL_MESSAGE,SCOUTING_SOCIAL_MESSAGE,SCOUTING_SOURCE_MESSAGE,
 SCOUTING_OPPONENT_MESSAGE,SCOUTING_NOTE_MAX,SCOUTING_NOTE_MESSAGE,
 SCOUTING_BIRTH_YEAR_MIN,SCOUTING_BIRTH_YEAR_MAX,SCOUTING_BIRTH_YEAR_MESSAGE,
 SCOUTING_HEIGHT_MIN,SCOUTING_HEIGHT_MAX,SCOUTING_HEIGHT_MESSAGE,
 SCOUTING_RATING_MIN,SCOUTING_RATING_MAX,SCOUTING_RATING_MESSAGE,
 SCOUTING_STATUSES,SCOUTING_STATUS_LABELS,SCOUTING_STATUS_MESSAGE,
 SCOUTING_FEET,SCOUTING_FOOT_LABELS,SCOUTING_FOOT_MESSAGE,
 SCOUTING_TEAM_MESSAGE,SCOUTING_DATE_MESSAGE,SCOUTING_FUTURE_MESSAGE,SCOUTING_QUERY_MAX,
 defaultScoutingDate,normalizePlayerInput,normalizeNoteInput,
} from '../../shared/scouting.mjs';
import {addDays} from '../../shared/events.mjs';
import {AlertCircle,Check,ChevronRight,Info,LoaderCircle,Pencil,Plus,Printer,Search,Share2,ShieldCheck,Trash2} from 'lucide-react';
import {playerSvg,scoutingFilename} from '../lib/scouting-export.js';
import {printSvg,sharePng} from '../lib/tactic-export.js';

const PLAYER_FIELD_BY_MESSAGE={
 [SCOUTING_NAME_MESSAGE]:'name',
 [SCOUTING_BIRTH_YEAR_MESSAGE]:'birthYear',
 [SCOUTING_POSITION_MESSAGE]:'position',
 [SCOUTING_FOOT_MESSAGE]:'foot',
 [SCOUTING_HEIGHT_MESSAGE]:'heightCm',
 [SCOUTING_CLUB_MESSAGE]:'currentClub',
 [SCOUTING_CURRENT_TEAM_MESSAGE]:'currentTeam',
 [SCOUTING_PHONE_MESSAGE]:'phone',
 [SCOUTING_EMAIL_MESSAGE]:'email',
 [SCOUTING_SOCIAL_MESSAGE]:'socialMedia',
 [SCOUTING_STATUS_MESSAGE]:'status',
 [SCOUTING_RATING_MESSAGE]:'rating',
 [SCOUTING_SOURCE_MESSAGE]:'source',
 [SCOUTING_TEAM_MESSAGE]:'sharedTeamId',
};
const NOTE_FIELD_BY_MESSAGE={
 [SCOUTING_DATE_MESSAGE]:'date',
 [SCOUTING_FUTURE_MESSAGE]:'date',
 [SCOUTING_OPPONENT_MESSAGE]:'opponent',
 [SCOUTING_NOTE_MESSAGE]:'note',
};

const NOTE_WARN=900;
const numberFormat=new Intl.NumberFormat('de-DE');
const dateLong=new Intl.DateTimeFormat('de-DE',{weekday:'long',day:'numeric',month:'long',year:'numeric'});
const dayDate=value=>new Date(value+'T12:00:00');

function dayHeading(value){
 const today=defaultScoutingDate();
 const date=dayDate(value);
 if(value===today)return `Heute · ${dateLong.format(date)}`;
 if(value===addDays(today,-1))return `Gestern · ${dateLong.format(date)}`;
 return dateLong.format(date);
}

const numberOrNull=value=>value===''||value===null||value===undefined?null:Number(value);
const isAdminRole=role=>role==='owner'||role==='admin';

function ErrorLine({id,message}){
 if(!message)return null;
 return <p id={id} role="alert" className="mt-1.5 flex items-start gap-1.5 text-[13px] font-semibold text-destructive">
  <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true"/>{message}
 </p>;
}

function FormBanner({message}){
 if(!message)return null;
 return <div role="alert" className="rounded-[10px] border border-[#e0b3ac] bg-[#fbece9] px-3 py-2.5">
  <p className="text-[13.5px] font-semibold text-[#7d1c13]">Speichern hat nicht geklappt.</p>
  <p className="mt-0.5 text-[12.5px] leading-relaxed text-[#6e2a22]">{message}</p>
 </div>;
}

function Stars({rating}){
 if(!rating)return null;
 return <span role="img" aria-label={`Bewertung: ${rating} von 5`} className="text-[13px] leading-none tracking-[0.12em] text-[#8a5200]">{'★'.repeat(rating)}</span>;
}

function PlayerCard({player,onOpen}){
 const meta=[player.position,player.currentClub].filter(Boolean).join(' · ');
 return <button type="button" onClick={()=>onOpen(player)}
  className="flex min-h-11 w-full items-start gap-3 rounded-xl border border-border bg-card px-3.5 py-3 text-left transition-colors hover:border-input hover:bg-[#f7f9f5] focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none">
  <span className="min-w-0 flex-1">
   <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
    <span className="min-w-0 truncate text-[15px] font-semibold text-[#1c2f24]">{player.name}</span>
    <Badge variant="secondary">{SCOUTING_STATUS_LABELS[player.status]||player.status}</Badge>
    {player.sharedTeamId!==null&&<Badge className="bg-[#e7f4c4] text-[#1f3810]">Geteilt</Badge>}
   </span>
   {meta&&<span className="mt-1 block truncate text-xs text-muted-foreground">{meta}</span>}
   {player.rating&&<span className="mt-1.5 block"><Stars rating={player.rating}/></span>}
  </span>
  <ChevronRight className="mt-0.5 size-[18px] shrink-0 text-[#6f8172]" aria-hidden="true"/>
 </button>;
}

function DetailGroup({title,rows}){
 const filled=rows.filter(row=>row&&row.value!==null&&row.value!==undefined&&row.value!=='');
 if(!filled.length)return null;
 return <section>
  <h3 className="text-[11px] font-semibold tracking-[0.12em] text-[#2f5a45] uppercase">{title}</h3>
  <dl className="mt-1.5 grid gap-x-4 gap-y-2 text-sm sm:grid-cols-2">
   {filled.map(row=><div key={row.label} className="min-w-0">
    <dt className="text-xs text-muted-foreground">{row.label}</dt>
    <dd className="mt-0.5 break-words whitespace-pre-wrap text-[#1c2f24]">{row.value}</dd>
   </div>)}
  </dl>
 </section>;
}

function NoteEntry({note,owner,onEdit,onDelete}){
 return <article className="rounded-lg border border-border bg-background/40 px-3.5 py-3">
  <div className="flex flex-wrap items-start justify-between gap-2">
   <div className="min-w-0">
    <p className="text-[12.5px] font-semibold text-[#2f5a45]">{dayHeading(note.date)}</p>
    {note.opponent&&<p className="mt-0.5 text-sm font-semibold">{note.opponent}</p>}
   </div>
   {owner&&<div className="flex shrink-0 gap-1">
    <Button type="button" variant="ghost" size="icon-lg" className="min-h-11 text-muted-foreground" aria-label="Notiz bearbeiten" onClick={()=>onEdit(note)}><Pencil aria-hidden="true"/></Button>
    <Button type="button" variant="ghost" size="icon-lg" className="min-h-11 text-destructive hover:text-destructive" aria-label="Notiz löschen" onClick={()=>onDelete(note)}><Trash2 aria-hidden="true"/></Button>
   </div>}
  </div>
  {note.note
   ?<p className="mt-2 text-[15px] leading-[1.6] whitespace-pre-wrap text-[#1c2f24]">{note.note}</p>
   :<p className="mt-2 text-sm text-muted-foreground italic">Kein Freitext</p>}
 </article>;
}

function PlayerDetail({player,onEdit,onDelete,onAddNote,onEditNote,onDeleteNote,onClose}){
 const owner=player.isOwner===true;
 const shared=player.sharedTeamId!==null&&player.sharedTeamId!==undefined;
 const notes=Array.isArray(player.notes)?player.notes:[];
 const [sharing,setSharing]=useState(false);
 const statusLabel=SCOUTING_STATUS_LABELS[player.status]||player.status;
 const exportSvg=()=>playerSvg({player,notes});

 async function share(){
  if(sharing)return;
  setSharing(true);
  try{
   const result=await sharePng(exportSvg(),scoutingFilename(player.name));
   if(result==='cancelled')return;
   notify.success('Bild erstellt.');
  }catch(error){
   notify.error(error?.message||'Das Bild konnte nicht erstellt werden.');
  }finally{setSharing(false)}
 }

 function printPlayer(){
  printSvg(exportSvg());
 }

 return <Dialog open onOpenChange={open=>{if(!open)onClose()}}>
  <DialogContent className="max-h-[92dvh] overflow-y-auto bg-card sm:max-w-[640px]">
   <DialogHeader>
    <p className="text-[11px] font-semibold tracking-[0.12em] text-[#2f5a45] uppercase">Spieler</p>
    <DialogTitle className="text-[1.7rem] leading-tight">{player.name}</DialogTitle>
    <div className="flex flex-wrap items-center gap-2">
     <Badge variant="secondary">{statusLabel}</Badge>
     {shared&&<Badge className="bg-[#e7f4c4] text-[#1f3810]">Geteilt</Badge>}
     {shared&&player.sharedTeamName&&<span className="text-xs text-muted-foreground">{player.sharedTeamName}</span>}
    </div>
    {!owner&&<p className="flex items-start gap-2 rounded-lg border border-border bg-background/55 px-3.5 py-3 text-xs leading-relaxed text-foreground/80">
     <Info className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true"/>
     <span>{shared?'Dieser Spieler ist für deine Mannschaft geteilt. Ändern kann ihn nur der Ersteller.':'Dieser Spieler ist privat. Ändern kann ihn nur der Ersteller.'}</span>
    </p>}
   </DialogHeader>

   <div className="space-y-4">
    <DetailGroup title="Person" rows={[
     {label:'Name',value:player.name},
     {label:'Geburtsjahr',value:player.birthYear!=null?String(player.birthYear):''},
     {label:'Position',value:player.position},
     {label:'Fuß',value:player.foot?SCOUTING_FOOT_LABELS[player.foot]:''},
     {label:'Größe',value:player.heightCm!=null?`${player.heightCm} cm`:''},
    ]}/>
    <DetailGroup title="Verein" rows={[
     {label:'Aktueller Verein',value:player.currentClub},
     {label:'Mannschaft/Altersklasse',value:player.currentTeam},
    ]}/>
    <DetailGroup title="Kontakt" rows={[
     {label:'Telefon',value:player.phone},
     {label:'E-Mail',value:player.email},
     {label:'Social Media',value:player.socialMedia},
    ]}/>
    <DetailGroup title="Scouting" rows={[
     {label:'Status',value:statusLabel},
     {label:'Bewertung',value:player.rating?<Stars rating={player.rating}/>:''},
     {label:'Quelle',value:player.source},
    ]}/>

    <section>
     <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="text-[11px] font-semibold tracking-[0.12em] text-[#2f5a45] uppercase">Notizen</h3>
      {owner&&<Button type="button" variant="outline" className="min-h-11" onClick={onAddNote}><Plus aria-hidden="true"/>Notiz hinzufügen</Button>}
     </div>
     {notes.length===0
      ?<p className="mt-2 text-sm text-muted-foreground">Noch keine Notizen.</p>
      :<div className="mt-2 space-y-2.5">
       {notes.map(note=><NoteEntry key={note.id} note={note} owner={owner} onEdit={onEditNote} onDelete={onDeleteNote}/>)}
      </div>}
    </section>
   </div>

   <DialogFooter className="flex-wrap gap-2">
    <Button type="button" className="min-h-11" disabled={sharing} onClick={share}><Share2 aria-hidden="true"/>Teilen</Button>
    <Button type="button" variant="outline" className="min-h-11" onClick={printPlayer}><Printer aria-hidden="true"/>Drucken</Button>
    {owner&&<>
     <Button type="button" variant="outline" className="min-h-11 text-destructive hover:text-destructive" onClick={onDelete}><Trash2 aria-hidden="true"/>Löschen</Button>
     <Button type="button" className="min-h-12 flex-1" onClick={onEdit}><Pencil aria-hidden="true"/>Bearbeiten</Button>
    </>}
   </DialogFooter>
  </DialogContent>
 </Dialog>;
}

function PlayerForm({workspaceId,shareTeams,player,onSaved,onClose}){
 const editing=!!player;
 const baseId=useId();
 const ids={
  name:baseId+'-name',birthYear:baseId+'-birth-year',position:baseId+'-position',foot:baseId+'-foot',
  heightCm:baseId+'-height',currentClub:baseId+'-club',currentTeam:baseId+'-team',phone:baseId+'-phone',
  email:baseId+'-email',socialMedia:baseId+'-social',status:baseId+'-status',rating:baseId+'-rating',
  source:baseId+'-source',sharedTeamId:baseId+'-share',
 };
 const initial=useMemo(()=>({
  name:player?.name||'',
  birthYear:player?.birthYear!=null?String(player.birthYear):'',
  position:player?.position||'',
  foot:player?.foot||'',
  heightCm:player?.heightCm!=null?String(player.heightCm):'',
  currentClub:player?.currentClub||'',
  currentTeam:player?.currentTeam||'',
  phone:player?.phone||'',
  email:player?.email||'',
  socialMedia:player?.socialMedia||'',
  status:player?.status||'new',
  rating:player?.rating!=null?String(player.rating):'',
  source:player?.source||'',
  sharedTeamId:player?.sharedTeamId||'',
 }),[player]);
 const [values,setValues]=useState(initial);
 const [errors,setErrors]=useState({});
 const [formError,setFormError]=useState('');
 const [busy,setBusy]=useState(false);
 const [discardOpen,setDiscardOpen]=useState(false);

 function field(key,value){
  setValues(old=>({...old,[key]:value}));
  setErrors(old=>{if(!old[key])return old;const next={...old};delete next[key];return next});
 }

 const changed=Object.keys(initial).some(key=>values[key]!==initial[key]);

 function requestClose(){
  if(busy)return;
  if(changed)setDiscardOpen(true);else onClose();
 }

 async function submit(event){
  event.preventDefault();
  if(busy)return;
  const payload={
   name:values.name,
   birthYear:numberOrNull(values.birthYear),
   position:values.position,
   foot:values.foot,
   heightCm:numberOrNull(values.heightCm),
   currentClub:values.currentClub,
   currentTeam:values.currentTeam,
   phone:values.phone,
   email:values.email,
   socialMedia:values.socialMedia,
   status:values.status,
   rating:numberOrNull(values.rating),
   source:values.source,
   sharedTeamId:values.sharedTeamId||null,
  };
  const checked=normalizePlayerInput(payload);
  if(!checked.ok){
   const key=PLAYER_FIELD_BY_MESSAGE[checked.error];
   setErrors(key?{[key]:checked.error}:{});
   setFormError(key?'':checked.error);
   if(key)setTimeout(()=>document.getElementById(ids[key])?.focus(),0);
   return;
  }
  setBusy(true);setFormError('');
  try{
   const body=editing?{...checked.value,id:player.id}:checked.value;
   const result=await apiFetch('/api/scouting/players',{workspaceId,method:editing?'PUT':'POST',body});
   onSaved(result.player,editing?'edit':'create');
  }catch(failure){
   const message=failure?.message||'Der Spieler wurde nicht gespeichert. Prüfe deine Angaben und versuche es erneut.';
   const key=PLAYER_FIELD_BY_MESSAGE[message];
   if(key){setErrors({[key]:message});setFormError('')}
   else{setErrors({});setFormError(message)}
  }finally{setBusy(false)}
 }

 return <Dialog open onOpenChange={open=>{if(!open)requestClose()}}>
  <DialogContent className="max-h-[92dvh] overflow-y-auto bg-card sm:max-w-[620px]">
   <DialogHeader>
    <DialogTitle>{editing?'Spieler bearbeiten':'Neuer Spieler'}</DialogTitle>
    <DialogDescription>{editing?'Ändere die Angaben und speichere sie.':'Name ist Pflicht. Alle anderen Angaben sind optional.'}</DialogDescription>
   </DialogHeader>
   <form className="space-y-4" onSubmit={submit} noValidate>
    <div>
     <Label htmlFor={ids.name}>Name <span className="text-destructive" aria-hidden="true">*</span></Label>
     <Input id={ids.name} value={values.name} onChange={event=>field('name',event.target.value)} disabled={busy}
      aria-required="true" aria-invalid={!!errors.name} aria-describedby={errors.name?ids.name+'-error':undefined}
      autoComplete="off" className="mt-1.5 h-12 text-base"/>
     <ErrorLine id={ids.name+'-error'} message={errors.name}/>
    </div>

    <div className="grid gap-4 sm:grid-cols-2">
     <div>
      <Label htmlFor={ids.birthYear}>Geburtsjahr</Label>
      <Input id={ids.birthYear} type="number" inputMode="numeric" min={SCOUTING_BIRTH_YEAR_MIN} max={SCOUTING_BIRTH_YEAR_MAX}
       value={values.birthYear} onChange={event=>field('birthYear',event.target.value)} disabled={busy}
       aria-invalid={!!errors.birthYear} aria-describedby={errors.birthYear?ids.birthYear+'-error':undefined}
       className="mt-1.5 h-12 text-base"/>
      <ErrorLine id={ids.birthYear+'-error'} message={errors.birthYear}/>
     </div>
     <div>
      <Label htmlFor={ids.position}>Position</Label>
      <Input id={ids.position} value={values.position} onChange={event=>field('position',event.target.value)} disabled={busy}
       autoComplete="off" aria-invalid={!!errors.position} aria-describedby={errors.position?ids.position+'-error':undefined}
       className="mt-1.5 h-12 text-base"/>
      <ErrorLine id={ids.position+'-error'} message={errors.position}/>
     </div>
     <div>
      <Label htmlFor={ids.foot}>Fuß</Label>
      <NativeSelect id={ids.foot} value={values.foot} onChange={event=>field('foot',event.target.value)} disabled={busy}
       aria-invalid={!!errors.foot} aria-describedby={errors.foot?ids.foot+'-error':undefined}
       className="mt-1.5 h-12 bg-card text-base">
       {SCOUTING_FEET.map(foot=><option key={foot||'none'} value={foot}>{SCOUTING_FOOT_LABELS[foot]}</option>)}
      </NativeSelect>
      <ErrorLine id={ids.foot+'-error'} message={errors.foot}/>
     </div>
     <div>
      <Label htmlFor={ids.heightCm}>Größe in cm</Label>
      <Input id={ids.heightCm} type="number" inputMode="numeric" min={SCOUTING_HEIGHT_MIN} max={SCOUTING_HEIGHT_MAX}
       value={values.heightCm} onChange={event=>field('heightCm',event.target.value)} disabled={busy}
       aria-invalid={!!errors.heightCm} aria-describedby={errors.heightCm?ids.heightCm+'-error':undefined}
       className="mt-1.5 h-12 text-base"/>
      <ErrorLine id={ids.heightCm+'-error'} message={errors.heightCm}/>
     </div>
     <div>
      <Label htmlFor={ids.currentClub}>Aktueller Verein</Label>
      <Input id={ids.currentClub} value={values.currentClub} onChange={event=>field('currentClub',event.target.value)} disabled={busy}
       autoComplete="off" aria-invalid={!!errors.currentClub} aria-describedby={errors.currentClub?ids.currentClub+'-error':undefined}
       className="mt-1.5 h-12 text-base"/>
      <ErrorLine id={ids.currentClub+'-error'} message={errors.currentClub}/>
     </div>
     <div>
      <Label htmlFor={ids.currentTeam}>Mannschaft/Altersklasse</Label>
      <Input id={ids.currentTeam} value={values.currentTeam} onChange={event=>field('currentTeam',event.target.value)} disabled={busy}
       autoComplete="off" aria-invalid={!!errors.currentTeam} aria-describedby={errors.currentTeam?ids.currentTeam+'-error':undefined}
       className="mt-1.5 h-12 text-base"/>
      <ErrorLine id={ids.currentTeam+'-error'} message={errors.currentTeam}/>
     </div>
     <div>
      <Label htmlFor={ids.phone}>Telefon</Label>
      <Input id={ids.phone} type="tel" value={values.phone} onChange={event=>field('phone',event.target.value)} disabled={busy}
       autoComplete="off" aria-invalid={!!errors.phone} aria-describedby={errors.phone?ids.phone+'-error':undefined}
       className="mt-1.5 h-12 text-base"/>
      <ErrorLine id={ids.phone+'-error'} message={errors.phone}/>
     </div>
     <div>
      <Label htmlFor={ids.email}>E-Mail</Label>
      <Input id={ids.email} type="email" value={values.email} onChange={event=>field('email',event.target.value)} disabled={busy}
       autoComplete="off" aria-invalid={!!errors.email} aria-describedby={errors.email?ids.email+'-error':undefined}
       className="mt-1.5 h-12 text-base"/>
      <ErrorLine id={ids.email+'-error'} message={errors.email}/>
     </div>
    </div>

    <div>
     <Label htmlFor={ids.socialMedia}>Social Media</Label>
     <Textarea id={ids.socialMedia} rows={2} value={values.socialMedia} onChange={event=>field('socialMedia',event.target.value)} disabled={busy}
      placeholder="z. B. Profile oder Links, ein Eintrag je Zeile" aria-invalid={!!errors.socialMedia}
      aria-describedby={errors.socialMedia?ids.socialMedia+'-error':undefined} className="mt-1.5 min-h-11 text-base"/>
     <ErrorLine id={ids.socialMedia+'-error'} message={errors.socialMedia}/>
    </div>

    <div className="grid gap-4 sm:grid-cols-2">
     <div>
      <Label htmlFor={ids.status}>Status</Label>
      <NativeSelect id={ids.status} value={values.status} onChange={event=>field('status',event.target.value)} disabled={busy}
       aria-invalid={!!errors.status} aria-describedby={errors.status?ids.status+'-error':undefined}
       className="mt-1.5 h-12 bg-card text-base">
       {SCOUTING_STATUSES.map(status=><option key={status} value={status}>{SCOUTING_STATUS_LABELS[status]}</option>)}
      </NativeSelect>
      <ErrorLine id={ids.status+'-error'} message={errors.status}/>
     </div>
     <div>
      <Label htmlFor={ids.rating}>Bewertung</Label>
      <NativeSelect id={ids.rating} value={values.rating} onChange={event=>field('rating',event.target.value)} disabled={busy}
       aria-invalid={!!errors.rating} aria-describedby={errors.rating?ids.rating+'-error':undefined}
       className="mt-1.5 h-12 bg-card text-base">
       <option value="">Keine Bewertung</option>
       {Array.from({length:SCOUTING_RATING_MAX-SCOUTING_RATING_MIN+1},(_,index)=>SCOUTING_RATING_MIN+index)
        .map(rating=><option key={rating} value={String(rating)}>{String(rating)}</option>)}
      </NativeSelect>
      <ErrorLine id={ids.rating+'-error'} message={errors.rating}/>
     </div>
     <div>
      <Label htmlFor={ids.source}>Quelle</Label>
      <Input id={ids.source} value={values.source} onChange={event=>field('source',event.target.value)} disabled={busy}
       autoComplete="off" aria-invalid={!!errors.source} aria-describedby={errors.source?ids.source+'-error':undefined}
       className="mt-1.5 h-12 text-base"/>
      <ErrorLine id={ids.source+'-error'} message={errors.source}/>
     </div>
     <div>
      <Label htmlFor={ids.sharedTeamId}>Teilen mit</Label>
      <NativeSelect id={ids.sharedTeamId} value={values.sharedTeamId} onChange={event=>field('sharedTeamId',event.target.value)} disabled={busy}
       aria-invalid={!!errors.sharedTeamId} aria-describedby={errors.sharedTeamId?ids.sharedTeamId+'-error':undefined}
       className="mt-1.5 h-12 bg-card text-base">
       <option value="">Nur ich</option>
       {shareTeams.map(team=><option key={team.id} value={team.id}>{team.name}</option>)}
      </NativeSelect>
      <ErrorLine id={ids.sharedTeamId+'-error'} message={errors.sharedTeamId}/>
     </div>
    </div>

    <FormBanner message={formError}/>

    <DialogFooter>
     <Button type="button" variant="outline" className="min-h-12 sm:min-w-24" disabled={busy} onClick={requestClose}>Abbrechen</Button>
     <Button type="submit" className="min-h-12 flex-1" disabled={busy}>
      {busy?<><LoaderCircle className="animate-spin" aria-hidden="true"/>Speichert …</>:editing?'Änderungen speichern':<><Check aria-hidden="true"/>Speichern</>}
     </Button>
    </DialogFooter>
   </form>
  </DialogContent>

  <Dialog open={discardOpen} onOpenChange={open=>{if(!open)setDiscardOpen(false)}}>
   <DialogContent role="alertdialog" showCloseButton={false} className="bg-card sm:max-w-[420px]">
    <DialogHeader>
     <DialogTitle>Eingaben verwerfen?</DialogTitle>
     <DialogDescription>Diese Angaben sind noch nicht gespeichert. Wenn du jetzt zurückgehst, sind sie weg.</DialogDescription>
    </DialogHeader>
    <DialogFooter>
     <Button type="button" variant="ghost" className="min-h-12 text-destructive hover:text-destructive" onClick={onClose}>Eingaben verwerfen</Button>
     <Button type="button" className="min-h-12" onClick={()=>setDiscardOpen(false)}>Weiter bearbeiten</Button>
    </DialogFooter>
   </DialogContent>
  </Dialog>
 </Dialog>;
}

function NoteForm({workspaceId,playerId,note,opponents,onSaved,onClose}){
 const editing=!!note;
 const baseId=useId();
 const ids={date:baseId+'-date',opponent:baseId+'-opponent',note:baseId+'-note',list:baseId+'-list',counter:baseId+'-counter'};
 const initial=useMemo(()=>({
  date:note?.date||defaultScoutingDate(),
  opponent:note?.opponent||'',
  note:note?.note||'',
 }),[note]);
 const [values,setValues]=useState(initial);
 const [errors,setErrors]=useState({});
 const [formError,setFormError]=useState('');
 const [busy,setBusy]=useState(false);
 const [discardOpen,setDiscardOpen]=useState(false);

 function field(key,value){
  setValues(old=>({...old,[key]:value}));
  setErrors(old=>{if(!old[key])return old;const next={...old};delete next[key];return next});
 }

 const changed=values.date!==initial.date||values.opponent.trim()!==initial.opponent.trim()||values.note.trim()!==initial.note.trim();

 function requestClose(){
  if(busy)return;
  if(changed)setDiscardOpen(true);else onClose();
 }

 async function submit(event){
  event.preventDefault();
  if(busy)return;
  const checked=normalizeNoteInput({date:values.date,opponent:values.opponent,note:values.note},{mode:editing?'update':'create',today:defaultScoutingDate()});
  if(!checked.ok){
   const key=NOTE_FIELD_BY_MESSAGE[checked.error];
   setErrors(key?{[key]:checked.error}:{});
   setFormError(key?'':checked.error);
   if(key)setTimeout(()=>document.getElementById(ids[key])?.focus(),0);
   return;
  }
  setBusy(true);setFormError('');
  try{
   const body=editing
    ?{id:note.id,date:checked.value.date,opponent:checked.value.opponent,note:checked.value.note}
    :{playerId,date:checked.value.date,opponent:checked.value.opponent,note:checked.value.note};
   const result=await apiFetch('/api/scouting/notes',{workspaceId,method:editing?'PUT':'POST',body});
   onSaved(result.note,editing?'edit':'create');
  }catch(failure){
   const message=failure?.message||'Die Notiz wurde nicht gespeichert. Prüfe deine Angaben und versuche es erneut.';
   const key=NOTE_FIELD_BY_MESSAGE[message];
   if(key){setErrors({[key]:message});setFormError('')}
   else{setErrors({});setFormError(message)}
  }finally{setBusy(false)}
 }

 const noteLength=values.note.length;
 const noteOver=noteLength>SCOUTING_NOTE_MAX;
 const noteRemaining=SCOUTING_NOTE_MAX-noteLength;
 const noteWarn=!noteOver&&noteLength>=NOTE_WARN;

 return <Dialog open onOpenChange={open=>{if(!open)requestClose()}}>
  <DialogContent className="max-h-[92dvh] overflow-y-auto bg-card sm:max-w-[560px]">
   <DialogHeader>
    <DialogTitle>{editing?'Notiz bearbeiten':'Notiz hinzufügen'}</DialogTitle>
    <DialogDescription>{editing?'Datum ist Pflicht. Gegner und Freitext kannst du leer lassen.':'Datum ist mit heute vorbelegt. Gegner und Freitext sind optional.'}</DialogDescription>
   </DialogHeader>
   <form className="space-y-4" onSubmit={submit} noValidate>
    <div>
     <Label htmlFor={ids.date}>Datum <span className="text-destructive" aria-hidden="true">*</span></Label>
     <Input id={ids.date} type="date" lang="de-DE" aria-required="true" aria-invalid={!!errors.date}
      aria-describedby={errors.date?ids.date+'-error':undefined} value={values.date}
      onChange={event=>field('date',event.target.value)} disabled={busy} className="mt-1.5 h-12 text-base"/>
     <ErrorLine id={ids.date+'-error'} message={errors.date}/>
    </div>
    <div>
     <Label htmlFor={ids.opponent}>Gegner <span className="font-normal text-muted-foreground">(optional)</span></Label>
     <Input id={ids.opponent} list={ids.list} value={values.opponent} onChange={event=>field('opponent',event.target.value)}
      placeholder="z. B. SV Musterbach" autoComplete="off" aria-invalid={!!errors.opponent}
      aria-describedby={errors.opponent?ids.opponent+'-error':undefined} disabled={busy} className="mt-1.5 h-12 text-base"/>
     <datalist id={ids.list}>{opponents.slice(0,20).map(name=><option key={name} value={name}/>)}</datalist>
     <ErrorLine id={ids.opponent+'-error'} message={errors.opponent}/>
    </div>
    <div>
     <Label htmlFor={ids.note}>Freitext <span className="font-normal text-muted-foreground">(optional)</span></Label>
     <Textarea id={ids.note} rows={5} value={values.note} onChange={event=>field('note',event.target.value)}
      placeholder="Was ist dir aufgefallen? z. B. Stärken, Schwächen, Spielsituation."
      aria-invalid={!!errors.note} aria-describedby={errors.note?ids.note+'-error':ids.counter} disabled={busy}
      className="mt-1.5 min-h-11 text-base"/>
     <div className="mt-1.5 flex items-start justify-between gap-3">
      {errors.note
       ?<ErrorLine id={ids.note+'-error'} message={errors.note}/>
       :noteWarn
        ?<p className="text-xs font-semibold text-[#8a5200]">Noch {numberFormat.format(noteRemaining)} Zeichen frei.</p>
        :<span/>}
      <p id={ids.counter} aria-live="polite" className={cn('shrink-0 text-xs tabular-nums',noteOver?'font-semibold text-destructive':noteWarn?'font-semibold text-[#8a5200]':'text-muted-foreground')}>
       {numberFormat.format(noteLength)} / {numberFormat.format(SCOUTING_NOTE_MAX)}
      </p>
     </div>
    </div>
    <FormBanner message={formError}/>
    <DialogFooter>
     <Button type="button" variant="outline" className="min-h-12 sm:min-w-24" disabled={busy} onClick={requestClose}>Abbrechen</Button>
     <Button type="submit" className="min-h-12 flex-1" disabled={busy}>
      {busy?<><LoaderCircle className="animate-spin" aria-hidden="true"/>Speichert …</>:editing?'Änderungen speichern':<><Check aria-hidden="true"/>Speichern</>}
     </Button>
    </DialogFooter>
   </form>
  </DialogContent>

  <Dialog open={discardOpen} onOpenChange={open=>{if(!open)setDiscardOpen(false)}}>
   <DialogContent role="alertdialog" showCloseButton={false} className="bg-card sm:max-w-[420px]">
    <DialogHeader>
     <DialogTitle>Eingaben verwerfen?</DialogTitle>
     <DialogDescription>Diese Notiz ist noch nicht gespeichert. Wenn du jetzt zurückgehst, sind deine Angaben weg.</DialogDescription>
    </DialogHeader>
    <DialogFooter>
     <Button type="button" variant="ghost" className="min-h-12 text-destructive hover:text-destructive" onClick={onClose}>Eingaben verwerfen</Button>
     <Button type="button" className="min-h-12" onClick={()=>setDiscardOpen(false)}>Weiter bearbeiten</Button>
    </DialogFooter>
   </DialogContent>
  </Dialog>
 </Dialog>;
}

function ConfirmDialog({title,description,confirmLabel,busyLabel,onCancel,onConfirm}){
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');

 async function run(){
  if(busy)return;
  setBusy(true);setError('');
  try{
   await onConfirm();
  }catch(failure){
   setError(failure?.message||'Die Verbindung zum Server wurde unterbrochen. Versuche es erneut.');
  }finally{setBusy(false)}
 }

 return <Dialog open onOpenChange={open=>{if(!open&&!busy)onCancel()}}>
  <DialogContent role="alertdialog" showCloseButton={false} className="bg-card sm:max-w-[420px]">
   <DialogHeader>
    <DialogTitle>{title}</DialogTitle>
    <DialogDescription>{description}</DialogDescription>
   </DialogHeader>
   {error&&<div role="alert" className="rounded-[10px] border border-[#e0b3ac] bg-[#fbece9] px-3 py-2.5">
    <p className="text-[13.5px] font-semibold text-[#7d1c13]">Löschen hat nicht geklappt.</p>
    <p className="mt-0.5 text-[12.5px] leading-relaxed text-[#6e2a22]">{error}</p>
   </div>}
   <DialogFooter>
    <Button type="button" variant="ghost" className="min-h-12" disabled={busy} onClick={onCancel}>Behalten</Button>
    <Button type="button" variant="destructive" className="min-h-12" disabled={busy} onClick={run}>
     {busy?<><LoaderCircle className="animate-spin" aria-hidden="true"/>{busyLabel}</>:confirmLabel}
    </Button>
   </DialogFooter>
  </DialogContent>
 </Dialog>;
}

export default function Scouting({workspaceId}){
 const [qInput,setQInput]=useState('');
 const [debouncedQ,setDebouncedQ]=useState('');
 const [statusFilter,setStatusFilter]=useState('');
 const [list,setList]=useState({status:'loading',items:[],error:null,forbidden:''});
 const [teams,setTeams]=useState([]);
 const [role,setRole]=useState(null);
 const [detail,setDetail]=useState(null);
 const [form,setForm]=useState(null);
 const [deleting,setDeleting]=useState(null);
 const [noteForm,setNoteForm]=useState(null);
 const [noteDeleting,setNoteDeleting]=useState(null);
 const [reloadKey,setReloadKey]=useState(0);
 const seq=useRef(0);
 const detailSeq=useRef(0);

 useEffect(()=>{const timer=setTimeout(()=>setDebouncedQ(qInput),250);return()=>clearTimeout(timer)},[qInput]);

 const appliedQ=useMemo(()=>debouncedQ.trim().slice(0,SCOUTING_QUERY_MAX),[debouncedQ]);
 const filtered=!!(appliedQ||statusFilter);
 const reloadList=useCallback(()=>setReloadKey(value=>value+1),[]);

 // Mannschaften fuer das Teilen; ein Fehler laesst die Liste leer.
 useEffect(()=>{
  const controller=new AbortController();
  apiFetch('/api/teams',{workspaceId,signal:controller.signal})
   .then(data=>{
    if(controller.signal.aborted)return;
    setRole(data?.role??null);
    setTeams(Array.isArray(data?.teams)?data.teams:[]);
   })
   .catch(()=>{});
  return()=>controller.abort();
 },[workspaceId]);

 // Suche, Statusfilter und Neuladen; aeltere Antworten werden verworfen.
 useEffect(()=>{
  const controller=new AbortController();
  const ticket=++seq.current;
  setList(old=>({...old,status:'loading',error:null}));
  const params=new URLSearchParams();
  if(appliedQ)params.set('q',appliedQ);
  if(statusFilter)params.set('status',statusFilter);
  const suffix=params.toString();
  apiFetch('/api/scouting/players'+(suffix?'?'+suffix:''),{workspaceId,signal:controller.signal})
   .then(result=>{
    if(ticket!==seq.current)return;
    setList({status:'ready',items:Array.isArray(result?.players)?result.players:[],error:null,forbidden:''});
   })
   .catch(failure=>{
    if(failure?.name==='AbortError'||controller.signal.aborted)return;
    if(ticket!==seq.current)return;
    if(failure?.status===403){
     setList({status:'forbidden',items:[],error:null,forbidden:failure.message||'Dieser Bereich ist Trainern vorbehalten.'});
    }else{
     setList({status:'error',items:[],error:{message:failure?.message||'',unavailable:failure?.code==='unavailable'},forbidden:''});
    }
   });
  return()=>controller.abort();
 },[workspaceId,appliedQ,statusFilter,reloadKey]);

 const resetFilters=()=>{setQInput('');setDebouncedQ('');setStatusFilter('')};

 // Schliessen entwertet jede laufende Detail-Anfrage, damit eine spaete
 // Antwort den Dialog nicht ungefragt wieder oeffnet.
 const closeDetail=useCallback(()=>{detailSeq.current++;setDetail(null)},[]);

 async function openDetail(entry){
  const ticket=++detailSeq.current;
  setDetail({status:'loading',id:entry.id,name:entry.name});
  try{
   const result=await apiFetch('/api/scouting/players?id='+encodeURIComponent(entry.id),{workspaceId});
   if(ticket!==detailSeq.current)return;
   if(!result?.player){closeDetail();notify.error('Spieler nicht gefunden.');return}
   setDetail({status:'ready',player:result.player});
  }catch(failure){
   if(ticket!==detailSeq.current)return;
   setDetail({status:'error',id:entry.id,name:entry.name,error:failure?.message||'Der Spieler konnte nicht geladen werden.'});
  }
 }

 async function refreshDetail(id){
  const ticket=++detailSeq.current;
  try{
   const result=await apiFetch('/api/scouting/players?id='+encodeURIComponent(id),{workspaceId});
   if(ticket!==detailSeq.current)return;
   if(result?.player)setDetail({status:'ready',player:result.player});
  }catch(failure){
   if(ticket!==detailSeq.current)return;
   notify.error(failure?.message||'Der Spieler konnte nicht geladen werden.');
  }
 }

 function onPlayerSaved(saved,mode){
  setForm(null);
  if(mode==='edit'){
   notify.success('Änderungen gespeichert.');
   refreshDetail(saved.id);
   reloadList();
  }else{
   resetFilters();
   notify.success('Spieler gespeichert.');
   reloadList();
  }
 }

 async function deletePlayer(player){
  await apiFetch('/api/scouting/players?id='+encodeURIComponent(player.id),{workspaceId,method:'DELETE'});
  setDeleting(null);
  closeDetail();
  notify.success('Spieler gelöscht.');
  reloadList();
 }

 function onNoteSaved(note){
  setNoteForm(null);
  notify.success('Notiz gespeichert.');
  if(note?.playerId)refreshDetail(note.playerId);
 }

 async function deleteNote(note){
  await apiFetch('/api/scouting/notes?id='+encodeURIComponent(note.id),{workspaceId,method:'DELETE'});
  setNoteDeleting(null);
  notify.success('Notiz gelöscht.');
  if(detail?.player?.id)refreshDetail(detail.player.id);
 }

 const shareTeams=useMemo(()=>isAdminRole(role)?teams:teams.filter(team=>team.myRole==='coach'),[teams,role]);
 const detailPlayer=detail?.status==='ready'?detail.player:null;
 const noteOpponents=useMemo(()=>{
  if(!detailPlayer)return [];
  const names=new Set();
  for(const note of detailPlayer.notes||[])if(note.opponent)names.add(note.opponent);
  return [...names].sort((a,b)=>a.localeCompare(b,'de'));
 },[detailPlayer]);

 const count=list.items.length;
 const countLabel=filtered?(count===1?'1 Treffer':`${numberFormat.format(count)} Treffer`):(count===1?'1 Spieler':`${numberFormat.format(count)} Spieler`);
 const forbidden=list.status==='forbidden';
 const failed=list.status==='error';

 return <section className="space-y-5">
  <div className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
   <div className="min-w-0">
    <p className="text-[11px] font-semibold tracking-[0.14em] text-[#2f5a45] uppercase">Scouting</p>
    <h2 className="mt-1 font-display text-[2.15rem] leading-[0.95] font-semibold tracking-[0.005em] sm:text-[2.55rem]">Spieler</h2>
    <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">Halte fest, welche Spieler dir aufgefallen sind.</p>
   </div>
   {!forbidden&&!failed&&<Button size="lg" className="min-h-11 sm:shrink-0" onClick={()=>setForm({mode:'create',player:null})}><Plus aria-hidden="true"/>Neuer Spieler</Button>}
  </div>

  {forbidden&&<Card className="border-dashed px-6 py-10 text-center">
   <ShieldCheck className="mx-auto size-8 text-primary" aria-hidden="true"/>
   <p className="mt-3 text-sm font-medium">{list.forbidden}</p>
   <p className="mt-1 text-xs text-muted-foreground">Spieler sind nur für Trainer und die Vereinsadministration sichtbar.</p>
  </Card>}

  {failed&&(list.error?.unavailable
   ?<Card className="items-center border-dashed border-input bg-card/60 px-6 py-10 text-center">
     <p className="text-sm font-medium">{list.error?.message||'Scouting ist noch nicht freigeschaltet.'}</p>
     <p className="mt-1 text-xs text-muted-foreground">Sobald das Modul freigegeben ist, erscheinen hier die Spieler.</p>
    </Card>
   :<Card className="border-[#e0b3ac] bg-[#fbece9] px-5 py-5">
     <p className="text-[13.5px] font-semibold text-[#7d1c13]">Die Spieler konnten nicht geladen werden.</p>
     <p className="mt-1 text-[12.5px] leading-relaxed text-[#6e2a22]">{list.error?.message?`${list.error.message} `:''}Prüfe die Verbindung und versuche es erneut. Deine gespeicherten Einträge bleiben erhalten.</p>
     <Button type="button" variant="outline" className="mt-3 min-h-11" onClick={reloadList}>Erneut versuchen</Button>
    </Card>)}

  {!forbidden&&!failed&&<>
   {list.status==='loading'&&list.items.length===0&&<div role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><LoaderCircle className="size-4 animate-spin" aria-hidden="true"/>Spieler werden geladen …</div>}

   {list.status==='ready'&&list.items.length===0&&!filtered&&
    <Card className="items-center border-dashed border-input bg-card/60 px-6 py-10 text-center">
     <span className="grid size-12 place-items-center rounded-full bg-secondary text-primary"><Search className="size-5" aria-hidden="true"/></span>
     <p className="mt-4 text-sm font-medium">Noch keine Spieler</p>
     <p className="mt-1 max-w-sm text-xs leading-relaxed text-muted-foreground">Lege einen Spieler an und halte Stammdaten, Kontakt und Notizen fest.</p>
     <Button type="button" className="mt-4 min-h-11 w-full sm:w-auto" onClick={()=>setForm({mode:'create',player:null})}><Plus aria-hidden="true"/>Ersten Spieler anlegen</Button>
    </Card>}

   {(list.items.length>0||filtered)&&<>
    <div className="space-y-2.5">
     <div className="relative">
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[#4a5d50]" aria-hidden="true"/>
      <Input type="search" value={qInput} onChange={event=>setQInput(event.target.value)} maxLength={SCOUTING_QUERY_MAX}
       placeholder="Name, Verein, Position durchsuchen" aria-label="Name, Verein, Position durchsuchen"
       enterKeyHint="search" autoComplete="off" className="h-12 pr-3 pl-10 text-base"/>
     </div>
     <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
      <Label htmlFor="scouting-status-filter" className="sr-only">Nach Status filtern</Label>
      <NativeSelect id="scouting-status-filter" aria-label="Nach Status filtern" value={statusFilter} onChange={event=>setStatusFilter(event.target.value)}
       className={cn('h-12 bg-card text-base sm:max-w-xs',statusFilter&&'border-primary ring-1 ring-primary')}>
       <option value="">Alle Status</option>
       {SCOUTING_STATUSES.map(status=><option key={status} value={status}>{SCOUTING_STATUS_LABELS[status]}</option>)}
      </NativeSelect>
      <div className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1 sm:ml-auto">
       <span aria-live="polite" className="text-[13px] font-semibold tabular-nums">{countLabel}</span>
       {filtered&&<button type="button" onClick={resetFilters} className="inline-flex min-h-11 items-center text-[13px] font-semibold text-primary underline-offset-4 hover:underline focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none">Filter zurücksetzen</button>}
      </div>
     </div>
    </div>

    {list.items.length===0&&filtered&&list.status==='ready'&&
     <Card className="items-center border-dashed border-input bg-card/60 px-6 py-10 text-center">
      <span className="grid size-12 place-items-center rounded-full bg-secondary text-primary"><Search className="size-5" aria-hidden="true"/></span>
      <p className="mt-4 text-sm font-medium">Keine Treffer</p>
      <p className="mt-1 max-w-sm text-xs leading-relaxed text-muted-foreground">Für diese Suche und Filter gibt es keinen Spieler.</p>
      <Button type="button" variant="outline" className="mt-4 min-h-11 w-full sm:w-auto" onClick={resetFilters}>Filter zurücksetzen</Button>
     </Card>}

    {list.items.length>0&&<div className="grid gap-2 lg:grid-cols-2 lg:gap-x-3.5">
     {list.items.map(player=><PlayerCard key={player.id} player={player} onOpen={openDetail}/>)}
    </div>}
   </>}

   {list.items.length===0&&filtered&&list.status==='loading'&&<div role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><LoaderCircle className="size-4 animate-spin" aria-hidden="true"/>Spieler werden geladen …</div>}
  </>}

  {detail&&!detailPlayer&&<Dialog open onOpenChange={open=>{if(!open)closeDetail()}}>
   <DialogContent className="bg-card sm:max-w-[640px]">
    <DialogHeader>
     <DialogTitle>Spieler</DialogTitle>
    </DialogHeader>
    {detail.status==='error'
     ?<p role="alert" className="text-sm text-destructive">{detail.error}</p>
     :<p role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><LoaderCircle className="size-4 animate-spin" aria-hidden="true"/>Spieler wird geladen …</p>}
   </DialogContent>
  </Dialog>}

  {detailPlayer&&<PlayerDetail player={detailPlayer}
   onEdit={()=>setForm({mode:'edit',player:detailPlayer})}
   onDelete={()=>setDeleting(detailPlayer)}
   onAddNote={()=>setNoteForm({mode:'create',note:null,player:detailPlayer})}
   onEditNote={note=>setNoteForm({mode:'edit',note,player:detailPlayer})}
   onDeleteNote={note=>setNoteDeleting(note)}
   onClose={closeDetail}/>}

  {form&&<PlayerForm workspaceId={workspaceId} shareTeams={shareTeams} player={form.player}
   onSaved={onPlayerSaved} onClose={()=>setForm(null)}/>}

  {deleting&&<ConfirmDialog title="Spieler löschen?" confirmLabel="Spieler löschen" busyLabel="Löscht …"
   description="Der Spieler und alle zugehörigen Notizen werden endgültig gelöscht. Das lässt sich nicht rückgängig machen."
   onCancel={()=>setDeleting(null)} onConfirm={()=>deletePlayer(deleting)}/>}

  {noteForm&&<NoteForm workspaceId={workspaceId} playerId={noteForm.player.id} note={noteForm.note} opponents={noteOpponents}
   onSaved={onNoteSaved} onClose={()=>setNoteForm(null)}/>}

  {noteDeleting&&<ConfirmDialog title="Notiz löschen?" confirmLabel="Notiz löschen" busyLabel="Löscht …"
   description="Die Notiz wird endgültig gelöscht. Das lässt sich nicht rückgängig machen."
   onCancel={()=>setNoteDeleting(null)} onConfirm={()=>deleteNote(noteDeleting)}/>}
 </section>;
}
