// Bilder: Anzeige-URLs und Hochladen für Person, Verein und Mannschaft.
//
// Der Server liefert für jede Bildart eine URL mit Version. Ändert jemand ein
// Bild, wächst die Version und alle sehen das neue Bild nach dem nächsten Laden.
// Hochgeladen wird über den Worker (multipart), der die Berechtigung prüft und
// die Datei in Supabase Storage legt.
const scopeKeys={user:'user',workspace:'workspace',team:'team'};
export const IMAGE_SCOPES=Object.keys(scopeKeys);
export const MAX_IMAGE_BYTES=400000;

export function imageUrl(origin,scope,id,version){
 if(!IMAGE_SCOPES.includes(scope)||!id)return null;
 const base=origin.replace(/\/$/,'');
 return `${base}/storage/v1/object/public/avatars/${scope}/${id}.webp${version?'?v='+encodeURIComponent(version):''}`;
}

// Prüft, ob eine Adresse in unserem Bucket liegt. Nur solche Adressen werden
// angezeigt; fremde Quellen würden sonst beliebige Bilder laden.
export function isManagedImageUrl(url){
 if(typeof url!=='string')return false;
 try{
  const parsed=new URL(url);
  return /^\/storage\/v1\/object\/public\/avatars\/(user|workspace|team)\/[a-f0-9-]{36}\.webp$/.test(parsed.pathname);
 }catch{return false}
}
