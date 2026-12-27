// Export der Taktikseite: eigenständige SVGs für Brett und Aufstellung,
// PNG-Teilen mit Download-Fallback und eine Druckansicht. Die Feldgeometrie
// ist dieselbe wie im DiagramEditor (440 × 280, Paddings 20, x*4, y*2.4).
import {normalizeDiagram} from '../../shared/diagram-edit.mjs';
import {normalizeSlots} from '../../shared/tactics.mjs';

const VIEW_WIDTH=640;
const VIEW_HEIGHT=480;
const OUTPUT_WIDTH=1280;
const OUTPUT_HEIGHT=960;
// Feld im Export: 440 × 280 mal 1.2, mittig unter Titel und Untertitel.
const FIELD_SCALE=1.2;
const FIELD_X=Math.round((VIEW_WIDTH-440*FIELD_SCALE)/2);
const FIELD_Y=100;
const TITLE_SIZE=26;
const SUBTITLE_SIZE=15;
const FONT='Arial, Helvetica, sans-serif';
const GRASS='#0b2f1f';
const LIME='#c6f24e';
const ARROW_MARKER='tactic-arrow';
const SLOT_RADIUS=11;
const SLOT_LABEL_SIZE=9;

const escapeXml=value=>String(value??'')
 .replace(/&/g,'&amp;')
 .replace(/</g,'&lt;')
 .replace(/>/g,'&gt;')
 .replace(/"/g,'&quot;')
 .replace(/'/g,'&apos;');

const textOf=value=>typeof value==='string'?value:'';
const trimNumber=value=>Number(value.toFixed(2));
const px=x=>trimNumber(20+(Number(x)||0)*4);
const py=y=>trimNumber(20+(Number(y)||0)*2.4);

// Das Spielfeld in Editor-Koordinaten (0–440 × 0–280).
function pitchMarkup(){
 return [
  `<rect width="440" height="280" rx="10" fill="${GRASS}"/>`,
  `<rect x="20" y="20" width="400" height="240" fill="none" stroke="${LIME}" stroke-opacity="0.7"/>`,
  `<line x1="220" y1="20" x2="220" y2="260" stroke="${LIME}" stroke-opacity="0.55" stroke-width="1.5"/>`,
  `<circle cx="220" cy="140" r="34" fill="none" stroke="${LIME}" stroke-opacity="0.55"/>`,
 ].join('');
}

function arrowMarkup(){
 return `<marker id="${ARROW_MARKER}" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto" markerUnits="strokeWidth"><path d="M0 0 L7 3.5 L0 7" fill="#ffffff"/></marker>`;
}

function headerMarkup(title,subtitle){
 const lines=[];
 const heading=textOf(title);
 const sub=textOf(subtitle);
 if(heading)lines.push(`<text x="56" y="46" fill="#ffffff" font-family="${FONT}" font-size="${TITLE_SIZE}" font-weight="700">${escapeXml(heading)}</text>`);
 if(sub)lines.push(`<text x="56" y="76" fill="${LIME}" font-family="${FONT}" font-size="${SUBTITLE_SIZE}">${escapeXml(sub)}</text>`);
 return lines.join('');
}

function frameMarkup({label,defs,title,subtitle,body}){
 return [
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}" width="${OUTPUT_WIDTH}" height="${OUTPUT_HEIGHT}" role="img" aria-label="${escapeXml(label)}">`,
  `<defs>${defs}</defs>`,
  `<rect width="${VIEW_WIDTH}" height="${VIEW_HEIGHT}" fill="#08261a"/>`,
  headerMarkup(title,subtitle),
  `<g transform="translate(${FIELD_X} ${FIELD_Y}) scale(${FIELD_SCALE})">`,
  pitchMarkup(),
  body,
  '</g>',
  '</svg>',
 ].join('');
}

function objectMarkup(object){
 const x=px(object.x);
 const y=py(object.y);
 const shape=object.kind==='cone'
  ?`<path d="M${x} ${trimNumber(y-7)}l7 14h-14z" fill="${LIME}"/>`
  :object.kind==='goal'
   ?`<rect x="${trimNumber(x-10)}" y="${trimNumber(y-5)}" width="20" height="10" fill="none" stroke="#ffffff"/>`
   :`<circle cx="${x}" cy="${y}" r="${object.kind==='ball'?4:10}" fill="${object.team===2?LIME:'#ffffff'}"/>`;
 const label=object.label
  ?`<text x="${x}" y="${trimNumber(y-13)}" fill="#ffffff" font-family="${FONT}" font-size="10" text-anchor="middle">${escapeXml(object.label)}</text>`
  :'';
 return shape+label;
}

function arrowMarkupForArrow(arrow){
 const dashed=arrow.kind==='pass'?' stroke-dasharray="6 4"':'';
 return `<line x1="${px(arrow.x1)}" y1="${py(arrow.y1)}" x2="${px(arrow.x2)}" y2="${py(arrow.y2)}" stroke="#ffffff" stroke-width="2"${dashed} marker-end="url(#${ARROW_MARKER})"/>`;
}

// Brett als statische Zeichnung: Titel, Untertitel, Feld, Pfeile, Objekte.
export function boardSvg({title='',subtitle='',diagram}={}){
 const normalized=normalizeDiagram(diagram);
 const body=[...normalized.arrows.map(arrowMarkupForArrow),...normalized.objects.map(objectMarkup)].join('');
 return frameMarkup({
  label:textOf(title)||'Taktikboard',
  defs:arrowMarkup(),
  title,
  subtitle,
  body,
 });
}

function slotMarkup(slot){
 const x=px(slot.x);
 const y=py(slot.y);
 const label=slot.label
  ?`<text x="${x}" y="${trimNumber(y+3)}" fill="${GRASS}" font-family="${FONT}" font-size="${SLOT_LABEL_SIZE}" font-weight="600" text-anchor="middle">${escapeXml(slot.label)}</text>`
  :'';
 return `<circle cx="${x}" cy="${y}" r="${SLOT_RADIUS}" fill="#ffffff" stroke="${LIME}" stroke-width="1.5"/>${label}`;
}

// Aufstellung als statische Zeichnung: elf Plätze mit Bezeichnung.
export function lineupSvg({title='',subtitle='',slots}={}){
 const normalized=normalizeSlots(slots);
 return frameMarkup({
  label:textOf(title)||'Aufstellung',
  defs:'',
  title,
  subtitle,
  body:normalized.map(slotMarkup).join(''),
 });
}

// Dateiname: taktik-<slug>-JJJJ-MM-TT.png. Umlaute werden zu ae/oe/ue,
// alles andere Nicht-Alphanumerische zu einem Bindestrich.
// iso darf ein ISO-String oder ein Date-Objekt sein; ohne Angabe gilt heute.
export function tacticFilename(name,iso=new Date().toISOString()){
 const isoText=iso instanceof Date?iso.toISOString():typeof iso==='string'?iso:'';
 const slug=String(name??'')
  .toLowerCase()
  .replace(/ä/g,'ae')
  .replace(/ö/g,'oe')
  .replace(/ü/g,'ue')
  .replace(/ß/g,'ss')
  .replace(/[^a-z0-9]+/g,'-')
  .replace(/^-+|-+$/g,'')
  .slice(0,40)
  .replace(/-+$/g,'');
 const dateText=/^\d{4}-\d{2}-\d{2}/.test(isoText)?isoText.slice(0,10):new Date().toISOString().slice(0,10);
 return `${slug?`taktik-${slug}`:'taktik'}-${dateText}.png`;
}

function svgDataUrl(svg){
 return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(String(svg??''))}`;
}

function objectUrlFor(blob){
 if(typeof URL!=='undefined'&&typeof URL.createObjectURL==='function'){
  try{return {url:URL.createObjectURL(blob),revoke:true};}catch{}
 }
 return {url:null,revoke:false};
}

function loadImage(source){
 return new Promise((resolve,reject)=>{
  const image=new Image();
  image.onload=()=>resolve(image);
  image.onerror=()=>reject(new Error('Das Bild konnte nicht geladen werden.'));
  image.src=source;
 });
}

// SVG auf ein Canvas in doppelter Größe zeichnen und als PNG-Blob zurückgeben.
async function svgToPngBlob(svg){
 const canvas=document.createElement('canvas');
 canvas.width=OUTPUT_WIDTH;
 canvas.height=OUTPUT_HEIGHT;
 const objectUrl=objectUrlFor(new Blob([String(svg??'')],{type:'image/svg+xml'}));
 const source=objectUrl.url||svgDataUrl(svg);
 try{
  const image=await loadImage(source);
  const context=canvas.getContext('2d');
  context.drawImage(image,0,0,OUTPUT_WIDTH,OUTPUT_HEIGHT);
 }finally{
  if(objectUrl.revoke)URL.revokeObjectURL?.(objectUrl.url);
 }
 return new Promise((resolve,reject)=>{
  canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('Das PNG konnte nicht erzeugt werden.')),'image/png');
 });
}

function downloadBlob(blob,filename,svg){
 const objectUrl=objectUrlFor(blob);
 const link=document.createElement('a');
 link.href=objectUrl.url||svgDataUrl(svg);
 link.download=filename;
 link.setAttribute('rel','noopener');
 document.body.appendChild?.(link);
 link.click();
 document.body.removeChild?.(link);
 if(objectUrl.revoke){
  // Der Browser zum Download startet teils erst nach click(); die URL deshalb
  // nicht sofort freigeben.
  const timer=setTimeout(()=>URL.revokeObjectURL?.(objectUrl.url),1000);
  timer?.unref?.();
 }
}

// PNG teilen: über die Dateifreigabe des Geräts, sonst als Download.
// Abgebrochene Freigabe meldet 'cancelled' ohne Fehler.
export async function sharePng(svg,filename){
 const blob=await svgToPngBlob(svg);
 const nav=typeof navigator!=='undefined'?navigator:null;
 if(nav&&typeof nav.share==='function'){
  const file=new File([blob],filename,{type:'image/png'});
  const canShare=typeof nav.canShare==='function'?nav.canShare({files:[file]}):true;
  if(canShare){
   try{
    await nav.share({files:[file]});
    return 'shared';
   }catch(error){
    if(error?.name==='AbortError')return 'cancelled';
   }
  }
 }
 downloadBlob(blob,filename,svg);
 return 'downloaded';
}

// Druckbereich anhängen, Druck starten und nach dem Druck wieder entfernen.
export function printSvg(svg){
 const host=document.createElement('div');
 host.className='tactic-print';
 host.setAttribute('aria-hidden','true');
 host.innerHTML=String(svg??'');
 document.body.appendChild(host);
 let done=false;
 let timer=null;
 function cleanup(){
  if(done)return;
  done=true;
  if(timer)clearTimeout(timer);
  window.removeEventListener?.('afterprint',cleanup);
  document.body.removeChild?.(host);
 }
 timer=setTimeout(cleanup,2000);
 window.addEventListener?.('afterprint',cleanup);
 window.print();
}
