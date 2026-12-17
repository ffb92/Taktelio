import React,{useEffect,useRef,useState} from 'react';
import {Camera,LoaderCircle,X} from 'lucide-react';
import {cachedImage,compressToWebp,loadImages,removeImage,uploadImage,clearLocalAvatar} from '../lib/avatar.js';
import {notify} from '../lib/toast.js';

const LABELS={user:'Profilbild',workspace:'Vereinsbild',team:'Mannschaftsbild'};

// Wiederverwendbarer Bild-Upload für Person, Verein und Mannschaft. Der Server
// prüft die Berechtigung; hier wird nur Größe und Format vorbereitet.
export default function ImageUpload({scope,id,label,fallback=null,shape='rounded',className='size-14',disabled=false,workspaceId,onChanged,compact=false}){
 const [image,setImage]=useState(()=>cachedImage(scope,id));
 const [busy,setBusy]=useState(false);
 const input=useRef(null);
 useEffect(()=>{
  if(!id)return;
  // Alte lokale Bilder der ersten Fassung werden nicht mehr verwendet.
  if(scope==='user')clearLocalAvatar(id);
  loadImages({[scope]:id},workspaceId);
 },[scope,id,workspaceId]);
 useEffect(()=>{
  const sync=()=>setImage(cachedImage(scope,id));
  window.addEventListener('taktelio:images',sync);
  return()=>window.removeEventListener('taktelio:images',sync);
 },[scope]);
 async function choose(event){
  const file=event.target.files?.[0];
  event.target.value='';
  if(!file)return;
  setBusy(true);
  try{
   const blob=await compressToWebp(file);
   const url=await uploadImage(scope,id,blob,workspaceId);
   setImage(url);notify.success('Bild gespeichert.');
   onChanged?.(url);
  }catch(error){notify.error(error.message)}finally{setBusy(false)}
 }
 async function remove(){
  setBusy(true);
  try{await removeImage(scope,id,workspaceId);setImage(null);notify.success('Bild entfernt.');onChanged?.(null)}
  catch(error){notify.error(error.message)}finally{setBusy(false)}
 }
 const rounded=shape==='circle'?'rounded-full':'rounded-xl';
 const name=label||LABELS[scope];
 if(compact)return <div className="flex shrink-0 items-center gap-1">
  <span className={`grid ${className} shrink-0 place-items-center overflow-hidden ${rounded} bg-secondary text-primary`}>
   {image?<img src={image} alt="" className={`${className} ${rounded} object-cover`}/>:fallback}
  </span>
  <button type="button" disabled={disabled||busy} onClick={()=>input.current?.click()} aria-label={`${name} ${image?'ändern':'hochladen'}`} title={`${name} ${image?'ändern':'hochladen'}`} className="grid size-8 place-items-center rounded-md border border-border bg-card text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/25 disabled:opacity-50 max-sm:size-11">
   {busy?<LoaderCircle className="size-3.5 animate-spin"/>:<Camera className="size-3.5"/>}
  </button>
  {image&&<button type="button" disabled={disabled||busy} onClick={remove} aria-label={`${name} entfernen`} title={`${name} entfernen`} className="grid size-8 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/25 disabled:opacity-50 max-sm:size-11"><X className="size-3.5"/></button>}
  <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={choose} aria-label={name+' auswählen'} disabled={disabled||busy}/>
 </div>;
 return <div className="flex items-center gap-3">
  <span className={`grid ${className} shrink-0 place-items-center overflow-hidden ${rounded} bg-secondary text-primary`}>
   {image?<img src={image} alt="" className={`${className} ${rounded} object-cover`}/>:fallback}
  </span>
  <div className="min-w-0 space-y-1">
   <div className="flex flex-wrap items-center gap-2">
    <button type="button" disabled={disabled||busy} onClick={()=>input.current?.click()} className="flex items-center gap-1.5 rounded-md border border-input bg-card px-2.5 py-1.5 text-xs font-semibold transition-colors hover:bg-secondary disabled:opacity-50">
     {busy?<LoaderCircle className="size-3.5 animate-spin"/>:<Camera className="size-3.5"/>}{image?'Ändern':'Bild hochladen'}
    </button>
    {image&&<button type="button" disabled={disabled||busy} onClick={remove} className="flex items-center gap-1 rounded-md px-2 py-1 text-xs text-muted-foreground hover:text-destructive disabled:opacity-50"><X className="size-3.5"/>Entfernen</button>}
   </div>
   <p className="text-[11px] leading-tight text-muted-foreground">{`${name}: JPG, PNG oder WebP; wird automatisch verkleinert.`}</p>
  </div>
  <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={choose} aria-label={name+' auswählen'} disabled={disabled||busy}/>
 </div>;
}
