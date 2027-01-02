import test from 'node:test';
import assert from 'node:assert/strict';
import {fitText,matchdayLayoutItems,drawMatchday,renderMatchday} from '../src/lib/matchday-render.js';
import {downloadBlob,shareBlob,sharePng} from '../src/lib/tactic-export.js';

const measure=(text,size)=>String(text).length*size*0.5;
const overlay={
 team:'U15',opponent:'DJK SSV Ommerborn Sand',competition:'Kreispokal A-Klasse',
 location:'Sportplatz Bergisch Gladbach',clubName:'SC 27 Bergisch Gladbach',
 isHome:true,date:'2027-01-23',time:'15:15',
};
const TEMPLATES=['poster','zeit','grafik'];
const FORMATS=['story','feed'];

test('fitText: kurzer Text bleibt, langer Text schrumpft bis minSize',()=>{
 const short=fitText({text:'U15',maxWidth:400,fontSize:100,minSize:40,maxLines:1,measure});
 assert.equal(short.fontSize,100);
 assert.deepEqual(short.lines,['U15']);
 const long=fitText({text:'A'.repeat(10),maxWidth:300,fontSize:100,minSize:40,maxLines:1,measure});
 assert.equal(long.fontSize,60);
 assert.deepEqual(long.lines,['A'.repeat(10)]);
 const bounded=fitText({text:'B'.repeat(20),maxWidth:300,fontSize:100,minSize:40,maxLines:1,measure});
 assert.equal(bounded.fontSize,40);
 assert.equal(bounded.lines.length,1);
 assert.ok(bounded.lines[0].endsWith('…'));
});

test('fitText: Umbruch an Leerzeichen, hoechstens maxLines, letzte Zeile mit Ellipse',()=>{
 const text='eins zwei drei vier fünf sechs sieben acht neun zehn';
 for(const maxLines of [1,2,3]){
  const result=fitText({text,maxWidth:120,fontSize:40,minSize:20,maxLines,measure});
  assert.equal(result.fontSize,20);
  assert.ok(result.lines.length<=maxLines,`maxLines ${maxLines}`);
  assert.ok(result.lines.length>=1);
  for(const line of result.lines){
   assert.ok(measure(line,result.fontSize)<=120.0001,`${line} passt nicht`);
   assert.ok(line.length>0);
  }
  assert.ok(result.lines.at(-1).endsWith('…'));
 }
 const two=fitText({text,maxWidth:120,fontSize:40,minSize:20,maxLines:2,measure});
 assert.equal(two.lines.length,2);
});

test('fitText: Einzelwort laenger als maxWidth wird mit Ellipse gekuerzt',()=>{
 const result=fitText({text:'Donaudampfschifffahrtsgesellschaft',maxWidth:100,fontSize:40,minSize:20,maxLines:2,measure});
 assert.equal(result.fontSize,20);
 assert.equal(result.lines.length,1);
 assert.ok(result.lines[0].endsWith('…'));
 assert.ok(measure(result.lines[0],result.fontSize)<=100);
});

test('matchdayLayoutItems: Badge- und Logofall, Inhalte und ein Platz je Logostelle',()=>{
 for(const template of TEMPLATES)for(const format of FORMATS){
  const noLogos=matchdayLayoutItems({template,format,data:{...overlay,clubLogo:false,opponentLogo:false},measure});
  const withLogos=matchdayLayoutItems({template,format,data:{...overlay,clubLogo:true,opponentLogo:true},measure});
  const mixed=matchdayLayoutItems({template,format,data:{...overlay,clubLogo:true,opponentLogo:false},measure});
  const badgesNo=noLogos.filter(item=>item.kind==='badge');
  const logosNo=noLogos.filter(item=>item.kind==='logo');
  assert.ok(badgesNo.length>=3,`${template}/${format}: Badges fehlen`);
  assert.equal(logosNo.length,0,`${template}/${format}: Logo trotz fehlender Bilder`);
  const badgesYes=withLogos.filter(item=>item.kind==='badge');
  const logosYes=withLogos.filter(item=>item.kind==='logo');
  assert.equal(badgesYes.length,0,`${template}/${format}: Badge trotz Logo`);
  assert.ok(logosYes.length>=3,`${template}/${format}: Logos fehlen`);
  for(const roles of [noLogos,withLogos,mixed]){
   for(const role of ['header','home','away']){
    const slots=roles.filter(item=>(item.kind==='logo'||item.kind==='badge')&&item.role===role);
    assert.equal(slots.length,1,`${template}/${format}: genau ein Logo/Badge fuer ${role}`);
   }
  }
  const mixedBadgeRoles=mixed.filter(item=>item.kind==='badge').map(item=>item.role);
  assert.deepEqual(mixedBadgeRoles,['away']);
  const texts=noLogos.filter(item=>item.kind==='text');
  assert.ok(texts.length>=6);
  for(const item of texts)assert.ok(item.text.trim().length>0,`${template}/${format}: leerer Text`);
  const joined=texts.map(item=>item.text).join(' | ');
  assert.ok(joined.includes('U15'),`${template}/${format}: Team fehlt: ${joined}`);
  assert.ok(joined.includes('DJK SSV Ommerborn Sand'),`${template}/${format}: Gegner fehlt: ${joined}`);
  assert.ok(joined.includes('15:15'),`${template}/${format}: Uhrzeit fehlt: ${joined}`);
  assert.ok(joined.includes('23.01.2027'),`${template}/${format}: Datum fehlt: ${joined}`);
  assert.ok(joined.includes('Samstag'),`${template}/${format}: Wochentag fehlt: ${joined}`);
  assert.ok(joined.includes('Taktelio'),`${template}/${format}: Marke fehlt: ${joined}`);
  assert.ok(joined.includes('Sportplatz Bergisch Gladbach'),`${template}/${format}: Ort fehlt: ${joined}`);
 }
});

test('matchdayLayoutItems: Wochentag wird aus dem Datum berechnet',()=>{
 const sunday=matchdayLayoutItems({template:'poster',format:'story',data:{...overlay,date:'2027-01-24'},measure});
 assert.ok(sunday.some(item=>item.kind==='text'&&item.text==='Sonntag, 24.01.2027'));
 const saturday=matchdayLayoutItems({template:'poster',format:'story',data:{...overlay,date:'2027-01-23'},measure});
 assert.ok(saturday.some(item=>item.kind==='text'&&item.text==='Samstag, 23.01.2027'));
});

test('matchdayLayoutItems: 80-Zeichen-Gegner und langer Ort bleiben in x 84-996',()=>{
 const longData={
  ...overlay,
  team:'SV Blau-Weiß Musterstadt 1899 e.V.',
  opponent:'DJK SSV Ommerborn Sand und UmgebungSportvereinigung 1899 e.V. Musterstadt Norden',
  competition:'Kreispokal A-Klasse Bezirk Bergisch Gladbach Rhein-Berg '.repeat(3).slice(0,120),
  location:'Sportplatz Bergisch Gladbach Kunstrasenplatz am Waldheimer Weg 11, 51515 Kürten. '.repeat(2).slice(0,120),
  clubLogo:true,opponentLogo:true,
 };
 assert.equal(longData.opponent.length,80);
 assert.equal(longData.competition.length,120);
 assert.equal(longData.location.length,120);
 for(const template of TEMPLATES)for(const format of FORMATS){
  const items=matchdayLayoutItems({template,format,data:longData,measure});
  const texts=items.filter(item=>item.kind==='text');
  for(const item of texts){
   const width=measure(item.text,item.fontSize);
   assert.ok(item.x>=84-0.001,`${template}/${format}: ${item.role} links ${item.x} < 84 (${item.text})`);
   assert.ok(item.x+width<=996+0.001,`${template}/${format}: ${item.role} rechts ${item.x+width} > 996 (${item.text})`);
   assert.ok(width<=912+0.001,`${template}/${format}: ${item.role} breiter als 912 (${width})`);
  }
  const competition=items.find(item=>item.kind==='text'&&item.role==='competition');
  const header=items.find(item=>(item.kind==='logo'||item.kind==='badge')&&item.role==='header');
  assert.ok(competition,`${template}/${format}: Wettbewerb fehlt`);
  assert.ok(header,`${template}/${format}: Header-Logo fehlt`);
  const compRight=competition.x+measure(competition.text,competition.fontSize);
  const compBottom=competition.y+competition.fontSize*1.2;
  const headerBottom=header.y+header.height;
  const overlaps=competition.x<header.x+header.width&&compRight>header.x&&competition.y<headerBottom&&compBottom>header.y;
  assert.equal(overlaps,false,`${template}/${format}: Wettbewerb ueberlappt Header-Logo (${competition.x}-${compRight} vs ${header.x}-${header.x+header.width})`);
  if(template!=='poster'){
   assert.ok(compRight<=header.x-20+0.001,`${template}/${format}: Wettbewerb endet bei ${compRight}, Logo beginnt bei ${header.x}`);
  }
 }
});

test('matchdayLayoutItems: Poster-Feed-Gastlogo mittig und Grafik-Badge-Heimname in Mock-Hoehe',()=>{
 const posterFeedLogo=matchdayLayoutItems({template:'poster',format:'feed',data:{...overlay,clubLogo:true,opponentLogo:true},measure})
  .find(item=>item.kind==='logo'&&item.role==='away');
 assert.equal(posterFeedLogo.x,706);
 assert.equal(posterFeedLogo.width,140);
 assert.equal(posterFeedLogo.x+posterFeedLogo.width/2,776);
 const posterFeedBadge=matchdayLayoutItems({template:'poster',format:'feed',data:{...overlay,clubLogo:true,opponentLogo:false},measure})
  .find(item=>item.kind==='badge'&&item.role==='away');
 assert.equal(posterFeedBadge.x,706);
 assert.equal(posterFeedBadge.x+posterFeedBadge.width/2,776);
 for(const format of FORMATS){
  const story=format==='story';
  const badgeItems=matchdayLayoutItems({template:'grafik',format,data:{...overlay,clubLogo:false,opponentLogo:false},measure});
  const homeBadge=badgeItems.find(item=>item.kind==='badge'&&item.role==='home');
  const homeName=badgeItems.find(item=>item.kind==='text'&&item.role==='team');
  assert.equal(homeBadge.width,story?150:120);
  assert.equal(homeBadge.height,story?150:120);
  assert.equal(homeName.y,story?970+150+14:592+120+12);
 }
});

test('matchdayLayoutItems: Vorlagen und Formate setzen eigene Groessen und Positionen',()=>{
 const story=matchdayLayoutItems({template:'poster',format:'story',data:{...overlay,clubLogo:true,opponentLogo:true},measure});
 const feed=matchdayLayoutItems({template:'poster',format:'feed',data:{...overlay,clubLogo:true,opponentLogo:true},measure});
 const matchdayStory=story.find(item=>item.kind==='text'&&item.role==='matchday');
 const matchdayFeed=feed.find(item=>item.kind==='text'&&item.role==='matchday');
 assert.ok(matchdayStory.fontSize>200&&matchdayStory.fontSize<=236);
 assert.equal(matchdayFeed.fontSize,178);
 assert.ok(matchdayFeed.y<matchdayStory.y);
 const grafik=matchdayLayoutItems({template:'grafik',format:'story',data:overlay,measure});
 assert.ok(grafik.some(item=>item.kind==='band'));
 assert.ok(grafik.some(item=>item.kind==='rect'&&item.cut));
 const zeit=matchdayLayoutItems({template:'zeit',format:'story',data:overlay,measure});
 const time=zeit.find(item=>item.kind==='text'&&item.role==='time');
 assert.ok(time.fontSize>300&&time.fontSize<=430);
});

function fakeContext(){
 const calls={texts:[],images:[],ops:[]};
 const ctx={
  canvas:null,font:'',fillStyle:'',strokeStyle:'',lineWidth:1,textAlign:'left',textBaseline:'alphabetic',letterSpacing:'0px',
  save(){calls.ops.push('save')},restore(){calls.ops.push('restore')},translate(){},rotate(){},scale(){},transform(){},
  beginPath(){},closePath(){},moveTo(){},lineTo(){},quadraticCurveTo(){},arc(){},
  fill(){calls.ops.push('fill')},stroke(){calls.ops.push('stroke')},
  fillRect(){calls.ops.push('fillRect')},
  createLinearGradient(){return{addColorStop(){}}},
  measureText(text){
   const size=Number(/(\d+(?:\.\d+)?)px/.exec(ctx.font)?.[1]||'16');
   return{width:String(text).length*size*0.5};
  },
  drawImage(...args){calls.images.push(args)},
  fillText(text,x,y){calls.texts.push({text:String(text),x,y,font:ctx.font,fill:ctx.fillStyle})},
 };
 return {ctx,calls};
}

function fakeCanvas(){
 const {ctx,calls}=fakeContext();
 const canvas={width:0,height:0,calls,getContext:()=>ctx};
 ctx.canvas=canvas;
 return canvas;
}

test('drawMatchday zeichnet synchron, schneidet Feed-Hintergrund und setzt Texte',()=>{
 const {ctx,calls}=fakeContext();
 const background={width:1080,height:1920};
 drawMatchday(ctx,{template:'poster',format:'feed',data:overlay,images:{background,clubLogo:null,opponentLogo:null}});
 assert.ok(calls.images.length>=1);
 assert.deepEqual(calls.images[0].slice(1,9),[0,285,1080,1350,0,0,1080,1350]);
 const texts=calls.texts.map(entry=>entry.text);
 assert.ok(texts.includes('15:15'));
 assert.ok(texts.includes('U15'));
 assert.ok(texts.includes('SAMSTAG, 23.01.2027'));
 assert.ok(calls.ops.includes('fill'));
 assert.ok(calls.ops.includes('stroke'));
});

test('drawMatchday zeichnet Story vollflaechig und alle drei Vorlagen ohne Fehler',()=>{
 for(const template of TEMPLATES)for(const format of FORMATS){
  const {ctx,calls}=fakeContext();
  drawMatchday(ctx,{template,format,data:overlay,images:{background:{width:1080,height:1920},clubLogo:{width:200,height:220},opponentLogo:null}});
  assert.ok(calls.texts.length>=5,`${template}/${format}`);
  if(format==='story')assert.deepEqual(calls.images[0].slice(1,5),[0,0,1080,1920]);
 }
});

test('renderMatchday laedt Bilder per fetch, wartet auf Fonts und nutzt Formatmasse',async()=>{
 const descriptors={
  document:Object.getOwnPropertyDescriptor(globalThis,'document'),
  createImageBitmap:Object.getOwnPropertyDescriptor(globalThis,'createImageBitmap'),
 };
 const fetched=[];
 let resolveFonts=null;
 const fontsReady=new Promise(resolve=>{resolveFonts=resolve});
 try{
  Object.defineProperty(globalThis,'document',{value:{fonts:{ready:fontsReady}},configurable:true,writable:true});
  Object.defineProperty(globalThis,'createImageBitmap',{value:async blob=>({width:1080,height:1920,size:blob.size}),configurable:true,writable:true});
  const fetchImpl=async url=>{fetched.push(url);return{ok:true,blob:async()=>new Blob(['x'],{type:'image/png'})}};
  let settled=false;
  const pending=renderMatchday({template:'zeit',format:'story',data:overlay,urls:{background:'https://x/bg.webp',clubLogo:'https://x/club.png',opponentLogo:null},fetchImpl,createCanvas:fakeCanvas});
  pending.then(()=>{settled=true});
  await new Promise(resolve=>setTimeout(resolve,10));
  assert.equal(settled,false);
  resolveFonts();
  const story=await pending;
  assert.equal(story.width,1080);
  assert.equal(story.height,1920);
  assert.deepEqual(fetched.sort(),['https://x/bg.webp','https://x/club.png']);
  assert.ok(story.calls.texts.some(entry=>entry.text==='15:15'));
  const feed=await renderMatchday({template:'grafik',format:'feed',data:overlay,urls:{background:'https://x/bg.webp'},fetchImpl,createCanvas:fakeCanvas});
  assert.equal(feed.width,1080);
  assert.equal(feed.height,1350);
 }finally{
  for(const [name,descriptor] of Object.entries(descriptors)){
   if(descriptor)Object.defineProperty(globalThis,name,descriptor);
   else delete globalThis[name];
  }
 }
});

test('renderMatchday meldet Fehler beim Bildladen klar und nutzt Object-URL-Fallback',async()=>{
 const descriptors={
  document:Object.getOwnPropertyDescriptor(globalThis,'document'),
  createImageBitmap:Object.getOwnPropertyDescriptor(globalThis,'createImageBitmap'),
  Image:Object.getOwnPropertyDescriptor(globalThis,'Image'),
 };
 try{
  Object.defineProperty(globalThis,'document',{value:{fonts:{ready:Promise.resolve()}},configurable:true,writable:true});
  Object.defineProperty(globalThis,'createImageBitmap',{value:undefined,configurable:true,writable:true});
  const originalCreate=URL.createObjectURL;
  const originalRevoke=URL.revokeObjectURL;
  URL.createObjectURL=()=> 'blob:test';
  URL.revokeObjectURL=()=>{};
  Object.defineProperty(globalThis,'Image',{
   value:class{
    set src(value){this._src=value;queueMicrotask(()=>this.onload?.())}
    get width(){return 1080}
    get height(){return 1920}
   },
   configurable:true,writable:true,
  });
  const fetchImpl=async()=>({ok:true,blob:async()=>new Blob(['x'],{type:'image/png'})});
  try{
   const canvas=await renderMatchday({template:'poster',format:'story',data:overlay,urls:{background:'https://x/bg.webp'},fetchImpl,createCanvas:fakeCanvas});
   assert.equal(canvas.width,1080);
   assert.equal(canvas.height,1920);
  }finally{
   URL.createObjectURL=originalCreate;
   URL.revokeObjectURL=originalRevoke;
  }
  await assert.rejects(
   renderMatchday({template:'poster',format:'story',data:overlay,urls:{background:'https://x/bg.webp'},fetchImpl:async()=>{throw new Error('network')},createCanvas:fakeCanvas}),
   error=>error instanceof Error&&error.message==='Bild konnte nicht geladen werden.',
  );
  await assert.rejects(
   renderMatchday({template:'poster',format:'story',data:overlay,urls:{background:'https://x/bg.webp'},fetchImpl:async()=>({ok:false,blob:async()=>new Blob([])}),createCanvas:fakeCanvas}),
   error=>error instanceof Error&&error.message==='Bild konnte nicht geladen werden.',
  );
 }finally{
  for(const [name,descriptor] of Object.entries(descriptors)){
   if(descriptor)Object.defineProperty(globalThis,name,descriptor);
   else delete globalThis[name];
  }
 }
});

test('tactic-export: shareBlob und downloadBlob sind exportiert, Fallback teilt und meldet Abbruch',async()=>{
 assert.equal(typeof downloadBlob,'function');
 assert.equal(typeof shareBlob,'function');
 assert.equal(typeof sharePng,'function');
 let clicked=0;
 const originalNav=Object.getOwnPropertyDescriptor(globalThis,'navigator');
 const originalDocument=Object.getOwnPropertyDescriptor(globalThis,'document');
 try{
  Object.defineProperty(globalThis,'document',{
   value:{createElement:tag=>tag==='canvas'
    ?{width:0,height:0,getContext:()=>({drawImage(){}}),toBlob:cb=>cb(new Blob(['x'],{type:'image/png'}))}
    :{click(){clicked++},setAttribute(){}},body:{appendChild(){},removeChild(){}}},
   configurable:true,writable:true,
  });
  Object.defineProperty(globalThis,'navigator',{value:{},configurable:true});
  const blob=new Blob(['x'],{type:'image/png'});
  assert.equal(await shareBlob(blob,'matchday-x.png'),'downloaded');
  assert.equal(clicked,1);
  Object.defineProperty(globalThis,'navigator',{value:{canShare:()=>true,share:()=>Promise.resolve()},configurable:true});
  assert.equal(await shareBlob(blob,'matchday-x.png'),'shared');
  Object.defineProperty(globalThis,'navigator',{value:{canShare:()=>true,share:()=>Promise.reject(Object.assign(Error('abort'),{name:'AbortError'}))},configurable:true});
  assert.equal(await shareBlob(blob,'matchday-x.png'),'cancelled');
 }finally{
  if(originalNav)Object.defineProperty(globalThis,'navigator',originalNav);
  if(originalDocument)Object.defineProperty(globalThis,'document',originalDocument);
 }
});
