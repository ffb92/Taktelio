// Export der Taktikseite: eigenständige SVGs für Brett und Aufstellung,
// PNG-Teilen mit Download-Fallback und eine Druckansicht. Das Feld steht
// hochkant (280 × 440, Paddings 20): eigenes Tor unten, Angriff nach oben.
import {normalizeDiagram} from '../../shared/diagram-edit.mjs';
import {normalizeSlots} from '../../shared/tactics.mjs';

const VIEW_WIDTH=640;
const OUTPUT_WIDTH=1280;
const FIELD_WIDTH=280;
const FIELD_HEIGHT=440;
// Feld im Export: 280 × 440 mal 1.2, mittig unter Titel und Untertitel.
const FIELD_SCALE=1.2;
const FIELD_X=Math.round((VIEW_WIDTH-FIELD_WIDTH*FIELD_SCALE)/2);
const FIELD_Y=100;
const FIELD_BOTTOM=FIELD_Y+FIELD_HEIGHT*FIELD_SCALE;
const LEGEND_TOP_GAP=26;
const LEGEND_ROW=26;
const LEGEND_COL=292;
const LEGEND_TEXT_SIZE=14;
const TITLE_SIZE=26;
const SUBTITLE_SIZE=15;
const FONT='Arial, Helvetica, sans-serif';
const GRASS='#0b2f1f';
const LIME='#c6f24e';
const ARROW_MARKER='tactic-arrow';
const SLOT_RADIUS=11;
const SLOT_NUMBER_SIZE=11;
const PLAYER_NUMBER_SIZE=10;

const escapeXml=value=>String(value??'')
 .replace(/&/g,'&amp;')
 .replace(/</g,'&lt;')
 .replace(/>/g,'&gt;')
 .replace(/"/g,'&quot;')
 .replace(/'/g,'&apos;');

const textOf=value=>typeof value==='string'?value:'';
const trimNumber=value=>Number(value.toFixed(2));
// Modellkoordinaten: x = Länge (0 eigenes Tor, 100 gegnerisches Tor),
// y = Breite (0 bis 100). Hochkant: x läuft nach oben, y nach rechts.
const px=y=>trimNumber(20+(Number(y)||0)*2.4);
const py=x=>trimNumber(420-(Number(x)||0)*4);

// Das Spielfeld in Editor-Koordinaten (0–280 × 0–440).
function pitchMarkup(){
 return [
  `<rect width="280" height="440" rx="10" fill="${GRASS}"/>`,
  `<rect x="20" y="20" width="240" height="400" fill="none" stroke="${LIME}" stroke-opacity="0.7"/>`,
  `<line x1="20" y1="220" x2="260" y2="220" stroke="${LIME}" stroke-opacity="0.55" stroke-width="1.5"/>`,
  `<circle cx="140" cy="220" r="34" fill="none" stroke="${LIME}" stroke-opacity="0.55"/>`,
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

// Namensliste unter dem Feld in zwei Spalten; erscheint nur, wenn es Einträge gibt.
function legendMarkup(entries){
 if(!entries.length)return {markup:'',rows:0};
 const rows=Math.ceil(entries.length/2);
 const top=FIELD_BOTTOM+LEGEND_TOP_GAP;
 const lines=entries.map((entry,index)=>{
  const col=index<rows?0:1;
  const row=index%rows;
  const x=56+col*LEGEND_COL;
  const y=top+row*LEGEND_ROW;
  return `<text x="${x}" y="${y}" fill="#ffffff" font-family="${FONT}" font-size="${LEGEND_TEXT_SIZE}"><tspan fill="${LIME}" font-weight="700">${entry.n}</tspan><tspan dx="8">${escapeXml(entry.name)}</tspan></text>`;
 });
 return {markup:lines.join(''),rows};
}

function frameMarkup({label,defs,title,subtitle,body,legend=[]}){
 const legendPart=legendMarkup(legend);
 const height=Math.round(FIELD_BOTTOM+(legendPart.rows?LEGEND_TOP_GAP+legendPart.rows*LEGEND_ROW+18:24));
 return [
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${VIEW_WIDTH} ${height}" width="${OUTPUT_WIDTH}" height="${height*2}" role="img" aria-label="${escapeXml(label)}">`,
  `<defs>${defs}</defs>`,
  `<rect width="${VIEW_WIDTH}" height="${height}" fill="#08261a"/>`,
  headerMarkup(title,subtitle),
  `<g transform="translate(${FIELD_X} ${FIELD_Y}) scale(${FIELD_SCALE})">`,
  pitchMarkup(),
  body,
  '</g>',
  legendPart.markup,
  '</svg>',
 ].join('');
}

// Objekte auf dem Brett: Spieler tragen eine Nummer im Kreis, die Namen
// stehen in der Namensliste unter dem Feld.
function objectMarkup(object,number){
 const x=px(object.y);
 const y=py(object.x);
 const isPlayer=object.kind==='player';
 const shape=object.kind==='cone'
  ?`<path d="M${x} ${trimNumber(y-7)}l7 14h-14z" fill="${LIME}"/>`
  :object.kind==='goal'
   ?`<rect x="${trimNumber(x-10)}" y="${trimNumber(y-5)}" width="20" height="10" fill="none" stroke="#0b1220" stroke-width="1.8"/>`
   :`<circle cx="${x}" cy="${y}" r="${object.kind==='ball'?4:10}" fill="${object.team===2?LIME:'#ffffff'}"${object.kind==='ball'?' stroke="#0b1220" stroke-width="1.8"':''}/>`;
 const numberText=isPlayer&&number?`<text x="${x}" y="${trimNumber(y+3.5)}" fill="${GRASS}" font-family="${FONT}" font-size="${PLAYER_NUMBER_SIZE}" font-weight="700" text-anchor="middle">${number}</text>`:'';
 const label=!isPlayer&&object.label
  ?`<text x="${x}" y="${trimNumber(y-13)}" fill="#ffffff" font-family="${FONT}" font-size="10" text-anchor="middle">${escapeXml(object.label)}</text>`
  :'';
 return shape+numberText+label;
}

function arrowMarkupForArrow(arrow){
 const dashed=arrow.kind==='pass'?' stroke-dasharray="6 4"':'';
 return `<line x1="${px(arrow.y1)}" y1="${py(arrow.x1)}" x2="${px(arrow.y2)}" y2="${py(arrow.x2)}" stroke="#ffffff" stroke-width="2"${dashed} marker-end="url(#${ARROW_MARKER})"/>`;
}

// Brett als statische Zeichnung: Titel, Untertitel, Feld, Pfeile, Objekte
// und die Namensliste der Spieler.
export function boardSvg({title='',subtitle='',diagram}={}){
 const normalized=normalizeDiagram(diagram);
 const legend=[];
 const objects=normalized.objects.map(object=>{
  if(object.kind!=='player')return objectMarkup(object);
  const number=legend.length+1;
  const name=textOf(object.label).trim();
  const suffix=object.team===2?' (B)':object.team===1?' (A)':'';
  if(name)legend.push({n:number,name:name+suffix});
  return objectMarkup(object,String(number));
 }).join('');
 const body=[...normalized.arrows.map(arrowMarkupForArrow),objects].join('');
 return frameMarkup({
  label:textOf(title)||'Taktikboard',
  defs:arrowMarkup(),
  title,
  subtitle,
  body,
  legend,
 });
}

function slotMarkup(slot,index){
 const x=px(slot.y);
 const y=py(slot.x);
 return `<circle cx="${x}" cy="${y}" r="${SLOT_RADIUS}" fill="#ffffff" stroke="${LIME}" stroke-width="1.5"/>`+
  `<text x="${x}" y="${trimNumber(y+4)}" fill="${GRASS}" font-family="${FONT}" font-size="${SLOT_NUMBER_SIZE}" font-weight="700" text-anchor="middle">${index+1}</text>`;
}

// Aufstellung als statische Zeichnung: elf nummerierte Plätze, Namen darunter.
export function lineupSvg({title='',subtitle='',slots}={}){
 const normalized=normalizeSlots(slots);
 const legend=normalized
  .map((slot,index)=>({n:index+1,name:textOf(slot.label).trim()}))
  .filter(entry=>entry.name);
 return frameMarkup({
  label:textOf(title)||'Aufstellung',
  defs:'',
  title,
  subtitle,
  body:normalized.map(slotMarkup).join(''),
  legend,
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

// Aus dem viewBox die doppelte Exporthöhe ableiten (unbekannt: Standard).
function outputHeightOf(svg){
 const match=/viewBox="0 0 640 ([\d.]+)"/.exec(String(svg??''));
 const viewHeight=match?Number(match[1]):0;
 return Number.isFinite(viewHeight)&&viewHeight>0?Math.round(viewHeight*2):1920;
}

// SVG auf ein Canvas in doppelter Größe zeichnen und als PNG-Blob zurückgeben.
async function svgToPngBlob(svg){
 const canvas=document.createElement('canvas');
 canvas.width=OUTPUT_WIDTH;
 canvas.height=outputHeightOf(svg);
 const objectUrl=objectUrlFor(new Blob([String(svg??'')],{type:'image/svg+xml'}));
 const source=objectUrl.url||svgDataUrl(svg);
 try{
  const image=await loadImage(source);
  const context=canvas.getContext('2d');
  context.drawImage(image,0,0,OUTPUT_WIDTH,canvas.height);
 }finally{
  if(objectUrl.revoke)URL.revokeObjectURL?.(objectUrl.url);
 }
 return new Promise((resolve,reject)=>{
  canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('Das PNG konnte nicht erzeugt werden.')),'image/png');
 });
}

export async function downloadBlob(blob,filename,svg){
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

// Datei teilen: über die Dateifreigabe des Geräts, sonst als Download.
// Abgebrochene Freigabe meldet 'cancelled' ohne Fehler. svg dient nur als
// Rückfall für downloadBlob, wenn keine Objekt-URL verfügbar ist.
export async function shareBlob(blob,filename,svg){
 const nav=typeof navigator!=='undefined'?navigator:null;
 if(nav&&typeof nav.share==='function'){
  const file=new File([blob],filename,{type:blob?.type||'image/png'});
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

// PNG teilen: über die Dateifreigabe des Geräts, sonst als Download.
// Abgebrochene Freigabe meldet 'cancelled' ohne Fehler.
export async function sharePng(svg,filename){
 const blob=await svgToPngBlob(svg);
 return shareBlob(blob,filename,svg);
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
