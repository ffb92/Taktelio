// Profilbilder im Browser: Auswahl verkleinern, als WebP senden.
//
// Personen-, Vereins- und Mannschaftsbild gehen über den Worker an den
// Speicher; dort wird die Berechtigung geprüft. Angezeigt werden nur Adressen
// aus unserem Bucket.

export const MAX_SOURCE_BYTES=8*1024*1024;

// Cacht die angezeigten Bilder je Bildart, damit alle Ansichten dieselbe Adresse
// verwenden. Die Adresse enthält die Version und ändert sich nach jedem Upload.
let cache={};
export function cachedImages(){return cache}
export function setCachedImages(next){cache={...cache,...next};try{window.dispatchEvent(new Event('taktelio:images'))}catch{}}
export function clearLocalAvatar(userId){
 // Alte lokale Bilder aus der ersten Fassung werden nicht mehr verwendet.
 try{if(userId)localStorage.removeItem('taktelio-avatar-'+userId)}catch{}
}

// Schneidet mittig quadratisch zu und skaliert auf die gewünschte Kantenlänge.
// Ohne Canvas-Unterstützung (Tests) wird das Original zurückgegeben; der Server
// prüft dann die Größe.
export async function compressToWebp(file,size=384){
 if(!file||!file.type?.startsWith('image/'))throw Error('Bitte ein Bild wählen.');
 if(file.size>MAX_SOURCE_BYTES)throw Error('Das Bild ist größer als 8 MB. Bitte ein kleineres wählen.');
 const dataUrl=await new Promise((resolve,reject)=>{
  const reader=new FileReader();
  reader.onload=()=>resolve(String(reader.result||''));
  reader.onerror=()=>reject(Error('Das Bild konnte nicht gelesen werden.'));
  reader.readAsDataURL(file);
 });
 const image=await new Promise((resolve,reject)=>{
  const img=new Image();
  img.onload=()=>resolve(img);
  img.onerror=()=>reject(Error('Das Bild konnte nicht geöffnet werden.'));
  img.src=dataUrl;
 });
 const canvas=document.createElement('canvas');
 canvas.width=size;canvas.height=size;
 const context=canvas.getContext?.('2d');
 if(!context)throw Error('Das Bild kann in diesem Browser nicht verkleinert werden.');
 const side=Math.min(image.width,image.height);
 context.drawImage(image,(image.width-side)/2,(image.height-side)/2,side,side,0,0,size,size);
 const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',0.82));
 if(!blob)throw Error('Das Bild konnte nicht verarbeitet werden.');
 return blob;
}

export async function uploadImage(scope,id,blob){
 const body=new FormData();
 body.append('image',blob,'bild.webp');
 const response=await fetch('/api/images?scope='+encodeURIComponent(scope)+'&id='+encodeURIComponent(id),{method:'POST',credentials:'same-origin',body});
 const data=await response.json().catch(()=>({}));
 if(!response.ok)throw Error(data.error||'Das Bild konnte nicht gespeichert werden.');
 setCachedImages({[scope]:data.image});
 return data.image;
}

export async function removeImage(scope,id){
 const response=await fetch('/api/images?action=delete',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({scope,id})});
 const data=await response.json().catch(()=>({}));
 if(!response.ok)throw Error(data.error||'Das Bild konnte nicht entfernt werden.');
 setCachedImages({[scope]:null});
 return null;
}

// Mehrere Bilder in einem Aufruf abfragen: {user, workspace, team}.
// Schreiben in den gemeinsamen Cache, damit Konto-Menü, Profil und Listen
// dieselbe Bildadresse zeigen.
export async function loadImages(refs){
 const params=new URLSearchParams();
 for(const [scope,id] of Object.entries(refs||{}))if(id)params.set(scope,id);
 if(![...params].length)return {};
 try{
  const response=await fetch('/api/images?'+params.toString(),{credentials:'same-origin'});
  if(!response.ok)return {};
  const images=(await response.json()).images||{};
  setCachedImages(images);
  return images;
 }catch{return {}}
}
