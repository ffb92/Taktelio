import {useEffect,useRef,useState} from 'react';
import {Image as ImageIcon,LoaderCircle,Scissors,Upload,X} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Label} from '@/components/ui/label';
import {notify} from '../lib/toast.js';
import {SOCIAL_LOGO_MAX_BYTES,SOCIAL_CUTOUT_MAX_BYTES} from '../../shared/social.mjs';

// Eigenes Upload-Feld fuer das Vereinslogo der Social-Media-Bilder.
// Bewusst getrennt von ImageUpload: das Logo behaelt Transparenz und
// Originalgroesse und geht direkt als multipart an /api/social.
const ENDPOINT='/api/social?action=club-logo';
const HINT='PNG oder WebP mit Transparenz, bis 2 MB; Freistellen auch aus JPG.';

function workspaceHeaders(workspaceId){
 return workspaceId?{'x-workspace-id':workspaceId}:{};
}

export default function SocialLogoField({workspaceId,logo,canManage,onChanged}){
 const [current,setCurrent]=useState(logo??null);
 const [busy,setBusy]=useState(false);
 const uploadInput=useRef(null);
 const cutoutInput=useRef(null);
 useEffect(()=>{setCurrent(logo??null)},[logo]);
 if(!canManage)return null;

 async function choose(event,cutout){
  const file=event.target.files?.[0];
  event.target.value='';
  if(!file)return;
  const limit=cutout?SOCIAL_CUTOUT_MAX_BYTES:SOCIAL_LOGO_MAX_BYTES;
  if(file.size>limit){
   notify.error(`Das Bild ist größer als ${cutout?'3':'2'} MB. Bitte ein kleineres wählen.`);
   return;
  }
  setBusy(true);
  try{
   const body=new FormData();
   body.append('image',file,file.name||'logo');
   if(cutout)body.append('cutout','1');
   const response=await fetch(ENDPOINT,{method:'POST',credentials:'same-origin',headers:workspaceHeaders(workspaceId),body});
   const data=await response.json().catch(()=>({}));
   if(!response.ok)throw Error(data.error||'Das Bild konnte nicht gespeichert werden.');
   const next=data.logo??null;
   setCurrent(next);
   onChanged?.(next);
   notify.success(cutout?'Vereinslogo freigestellt.':'Vereinslogo gespeichert.');
  }catch(error){notify.error(error.message)}finally{setBusy(false)}
 }

 async function remove(){
  setBusy(true);
  try{
   const response=await fetch(ENDPOINT,{method:'DELETE',credentials:'same-origin',headers:workspaceHeaders(workspaceId)});
   const data=await response.json().catch(()=>({}));
   if(!response.ok)throw Error(data.error||'Das Bild konnte nicht entfernt werden.');
   setCurrent(null);
   onChanged?.(null);
   notify.success('Vereinslogo entfernt.');
  }catch(error){notify.error(error.message)}finally{setBusy(false)}
 }

 return <div className="space-y-2">
  <Label>Vereinslogo</Label>
  <div className="flex flex-wrap items-center gap-3">
   <span className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-xl border border-border bg-background text-primary">
    {current?<img src={current} alt="Vereinslogo" className="size-16 object-contain"/>:<ImageIcon className="size-6"/>}
   </span>
   <div className="flex flex-wrap items-center gap-2">
    <Button type="button" variant="outline" className="min-h-11" disabled={busy} onClick={()=>uploadInput.current?.click()}>
     {busy?<LoaderCircle className="animate-spin"/>:<Upload/>}Hochladen
    </Button>
    <Button type="button" variant="outline" className="min-h-11" disabled={busy} onClick={()=>cutoutInput.current?.click()}>
     {busy?<LoaderCircle className="animate-spin"/>:<Scissors/>}Freistellen
    </Button>
    {current&&<Button type="button" variant="ghost" className="min-h-11 text-destructive hover:text-destructive" disabled={busy} onClick={remove}>
     <X/>Entfernen
    </Button>}
   </div>
  </div>
  <p className="text-xs leading-relaxed text-muted-foreground">{HINT}</p>
  <input ref={uploadInput} type="file" accept="image/png,image/webp" className="sr-only" aria-label="Vereinslogo auswählen" disabled={busy||!canManage} onChange={event=>choose(event,false)}/>
  <input ref={cutoutInput} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" aria-label="Vereinslogo zum Freistellen auswählen" disabled={busy||!canManage} onChange={event=>choose(event,true)}/>
 </div>;
}
