// fal-Client für die KI-Hintergründe und das Freistellen von Logos.
// Alle Aufrufe sind synchron mit Zeitlimit; ohne FAL_KEY schlägt der Aufruf
// fehl, die Route prüft den Schlüssel vorher für eine klare Meldung.

const FAL_RUN='https://fal.run';
const BACKGROUND_TIMEOUT=60000;
const DOWNLOAD_TIMEOUT=30000;
const DOWNLOAD_LIMIT=3145728;

function falKey(env){
 return typeof env?.FAL_KEY==='string'?env.FAL_KEY.trim():'';
}

/**
 * Erzeugt einen vertikalen Hintergrund über Flux 3 Klein.
 * @param {{prompt: string, env: Record<string, string|undefined>, fetchImpl?: typeof fetch}} input
 * @returns {Promise<{url: string}>}
 */
export async function generateBackground({prompt,env,fetchImpl=fetch}){
 const key=falKey(env);
 if(!key)throw Error('FAL_KEY fehlt.');
 if(typeof fetchImpl!=='function')throw Error('fetch fehlt.');
 const response=await fetchImpl(FAL_RUN+'/blackforestlabs/flux-3/klein/text-to-image',{
  method:'POST',
  headers:{'Content-Type':'application/json',Authorization:'Key '+key},
  body:JSON.stringify({
   prompt,
   image_size:{width:1080,height:1920},
   num_images:1,
   output_format:'jpeg',
   enable_prompt_expansion:false,
  }),
  signal:AbortSignal.timeout(BACKGROUND_TIMEOUT),
 });
 if(!response.ok)throw Error('fal request failed ('+response.status+')');
 const data=await response.json();
 const url=data?.images?.[0]?.url;
 if(typeof url!=='string'||!url)throw Error('fal response without image url');
 return {url};
}

/**
 * Stellt ein Logo über BiRefNet v2 frei.
 * @param {{imageUrl: string, env: Record<string, string|undefined>, fetchImpl?: typeof fetch}} input
 * @returns {Promise<{url: string}>}
 */
export async function cutoutImage({imageUrl,env,fetchImpl=fetch}){
 const key=falKey(env);
 if(!key)throw Error('FAL_KEY fehlt.');
 if(typeof fetchImpl!=='function')throw Error('fetch fehlt.');
 const response=await fetchImpl(FAL_RUN+'/fal-ai/birefnet/v2',{
  method:'POST',
  headers:{'Content-Type':'application/json',Authorization:'Key '+key},
  body:JSON.stringify({
   image_url:imageUrl,
   model:'General Use (Light)',
   output_format:'png',
   sync_mode:false,
  }),
  signal:AbortSignal.timeout(BACKGROUND_TIMEOUT),
 });
 if(!response.ok)throw Error('fal request failed ('+response.status+')');
 const data=await response.json();
 const url=data?.image?.url;
 if(typeof url!=='string'||!url)throw Error('fal response without image url');
 return {url};
}

/**
 * Lädt eine Bilddatei als Bytes und prüft die Größengrenze.
 * @param {string} url
 * @param {{limit?: number, timeout?: number}} [options]
 * @returns {Promise<{bytes: Uint8Array<ArrayBuffer>, contentType: string}>}
 */
export async function downloadBytes(url,{limit=DOWNLOAD_LIMIT,timeout=DOWNLOAD_TIMEOUT}={}){
 const response=await fetch(url,{signal:AbortSignal.timeout(timeout)});
 if(!response.ok)throw Error('download failed ('+response.status+')');
 const buffer=await response.arrayBuffer();
 if(buffer.byteLength>limit)throw Error('download too large');
 const raw=response.headers.get('content-type')||'';
 return {bytes:new Uint8Array(buffer),contentType:raw.split(';')[0].trim()};
}
