// Zeichnung der Matchday-Bilder: Layout in 1080er-Koordinaten und Canvas-2D.
// Die drei Vorlagen poster (A), zeit (B) und grafik (C) sind je Format neu
// gesetzt; Maße aus docs/03-design/social-matchday-notizen.md und den Mocks.
import {MATCHDAY_FORMATS,feedCrop,monogram} from '../../shared/social.mjs';

const LIME='#c6f24e';
const INK='#0b1220';
const WHITE='#ffffff';
const FONT_DISPLAY='"Barlow Condensed", "Barlow", sans-serif';
const FONT_SANS='"Barlow", sans-serif';
const WEEKDAYS=['Sonntag','Montag','Dienstag','Mittwoch','Donnerstag','Freitag','Samstag'];
const ELLIPSIS='…';
const SAFE_LEFT=84;
const SAFE_RIGHT=996;
const SAFE_WIDTH=SAFE_RIGHT-SAFE_LEFT;

const white=alpha=>`rgba(255,255,255,${alpha})`;
const ink=alpha=>`rgba(11,18,32,${alpha})`;
const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));

const defaultMeasure=(text,size)=>String(text).length*size*0.5;

function truncateLine(text,size,maxWidth,measure){
 if(measure(text,size)<=maxWidth)return text;
 if(measure(ELLIPSIS,size)>maxWidth)return ELLIPSIS;
 let low=0;
 let high=text.length;
 while(low<high){
  const mid=Math.ceil((low+high)/2);
  if(measure(`${text.slice(0,mid)}${ELLIPSIS}`,size)<=maxWidth)low=mid;
  else high=mid-1;
 }
 return `${text.slice(0,low).replace(/\s+$/,'')}${ELLIPSIS}`;
}

function wrapText(text,size,maxWidth,maxLines,measure){
 const words=text.split(/\s+/).filter(Boolean);
 const lines=[];
 let index=0;
 while(index<words.length&&lines.length<maxLines){
  if(lines.length===maxLines-1){
   const rest=words.slice(index).join(' ');
   lines.push(truncateLine(rest,size,maxWidth,measure));
   break;
  }
  let line=words[index++];
  if(measure(line,size)>maxWidth){
   lines.push(truncateLine(line,size,maxWidth,measure));
   continue;
  }
  while(index<words.length){
   const candidate=`${line} ${words[index]}`;
   if(measure(candidate,size)<=maxWidth){
    line=candidate;
    index++;
   }else break;
  }
  lines.push(line);
 }
 return lines.length?lines:[ELLIPSIS];
}

/**
 * Kürzt und bricht einen Text auf die verfügbare Breite: erst schrittweise
 * verkleinern bis minSize, dann an Leerzeichen umbrechen (höchstens maxLines),
 * letzte Zeile mit Auslassungspunkt. Ein einzelnes zu langes Wort wird mit
 * Auslassungspunkt gekürzt.
 * @param {{text?: string, maxWidth: number, fontSize: number, minSize?: number, maxLines?: number, measure?: (text: string, fontSize: number) => number}} input
 * @returns {{fontSize: number, lines: string[]}}
 */
export function fitText({text,maxWidth,fontSize,minSize,maxLines=1,measure}={}){
 const source=String(text??'');
 const meter=typeof measure==='function'?measure:defaultMeasure;
 const base=Math.max(1,Number(fontSize)||16);
 const min=Math.min(base,Math.max(1,Number(minSize)||base));
 const linesLimit=Math.max(1,Math.floor(Number(maxLines))||1);
 const max=Number.isFinite(Number(maxWidth))&&Number(maxWidth)>0?Number(maxWidth):Infinity;
 if(!source)return {fontSize:base,lines:['']};
 if(meter(source,base)<=max)return {fontSize:base,lines:[source]};
 for(let size=base-1;size>=min;size--){
  if(meter(source,size)<=max)return {fontSize:size,lines:[source]};
 }
 return {fontSize:min,lines:wrapText(source,min,max,linesLimit,meter)};
}

function pad2(value){return String(value).padStart(2,'0')}

function dateParts(value){
 const match=/^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value??''));
 if(!match)return null;
 const year=Number(match[1]);
 const month=Number(match[2]);
 const day=Number(match[3]);
 const check=new Date(Date.UTC(year,month-1,day));
 if(check.getUTCFullYear()!==year||check.getUTCMonth()!==month-1||check.getUTCDate()!==day)return null;
 const date=`${pad2(day)}.${pad2(month)}.${year}`;
 const weekday=WEEKDAYS[check.getUTCDay()];
 return {weekday,date,combined:`${weekday}, ${date}`};
}

function badgeText(name,fallback){
 const source=String(name??'').trim()||String(fallback??'').trim();
 const letters=monogram(source);
 if(letters)return letters;
 const cleaned=source.replace(/[^A-Za-z0-9]/g,'').slice(0,3).toUpperCase();
 return cleaned||'?';
}

function hasLogo(data,key,alias){
 return Boolean(data?.[key]??data?.[alias]);
}

function styleOf(font,weight,letterSpacing,uppercase){
 return {font,weight,letterSpacing:letterSpacing||0,uppercase:Boolean(uppercase)};
}

function normalizedData(data){
 const d=data&&typeof data==='object'?data:{};
 const team=String(d.team??'').trim();
 const opponent=String(d.opponent??'').trim();
 const clubName=String(d.clubName??'').trim();
 const competition=String(d.competition??'').trim();
 const location=String(d.location??'').trim();
 const isHome=d.isHome===true?true:d.isHome===false?false:null;
 return {
  team,opponent,clubName,competition,location,isHome,
  date:dateParts(d.date),
  time:/^\d{2}:\d{2}$/.test(String(d.time??''))?String(d.time):'',
  hasClubLogo:hasLogo(d,'hasClubLogo','clubLogo'),
  hasOpponentLogo:hasLogo(d,'hasOpponentLogo','opponentLogo'),
 };
}

function createBuilder(measure){
 const meter=(text,size,style)=>measure(text,size,style);
 const shapes=[];
 const images=[];
 const textItems=[];

 function addText(options){
  const {
   role,text,x=SAFE_LEFT,y=0,fontSize,minSize=fontSize,maxLines=1,maxWidth=SAFE_WIDTH,
   font='sans',weight=400,color=WHITE,letterSpacing=0,lineHeight=1.2,uppercase=false,
   align='left',skewY=0,
  }=options;
  const raw=String(text??'');
  if(!raw.trim())return null;
  const style=styleOf(font,weight,letterSpacing,uppercase);
  const fit=fitText({
   text:raw,maxWidth,fontSize,minSize,maxLines,
   measure:(value,size)=>meter(value,size,style),
  });
  const lineHeightPx=fit.fontSize*lineHeight;
  const items=[];
  let widest=0;
  fit.lines.forEach((line,index)=>{
   const width=meter(line,fit.fontSize,style);
   widest=Math.max(widest,width);
   let left=x;
   if(align==='center')left=x-width/2;
   else if(align==='right')left=x-width;
   items.push({
    kind:'text',role,text:line,x:left,y:y+index*lineHeightPx,width,height:lineHeightPx,
    fontSize:fit.fontSize,font,weight,color,letterSpacing,lineHeight,uppercase,skewY,
   });
  });
  textItems.push(...items);
  return {
   items,width:widest,fontSize:fit.fontSize,lines:fit.lines,
   height:items.length*lineHeightPx,bottom:y+items.length*lineHeightPx,
  };
 }

 function addRect(options){
  const item={kind:'rect',x:0,y:0,width:0,height:0,fill:null,stroke:null,strokeWidth:0,radius:0,cut:0,cutCorner:'bottom-right',rotate:0,opacity:1,...options};
  if(!item.fill&&!item.stroke)return;
  shapes.push(item);
 }

 function addLine({x1,y1,x2,y2,stroke,strokeWidth=1,opacity=1}){
  if(!stroke)return;
  shapes.push({kind:'line',x1,y1,x2,y2,stroke,strokeWidth,opacity});
 }

 function addBand({x=-120,y,width=1320,height,skewY=-6,fill=LIME}){
  shapes.push({kind:'band',x,y,width,height,skewY,fill});
 }

 function addLogo({x,y,width,height,role}){
  images.push({kind:'logo',role,x,y,width,height});
 }

 function addBadge({x,y,width,height,role,text,fontSize,ring=LIME,bg=INK,color=LIME,ringWidth=5}){
  images.push({kind:'badge',role,x,y,width,height,text,fontSize,ring,bg,color,ringWidth});
 }

 function addImageSlot({role,x,y,width,height,hasLogoImage,badge,label}){
  if(hasLogoImage){
   addLogo({role,x,y,width,height});
   return;
  }
  addBadge({
   role,x:badge.x??x,y:badge.y??y,width:badge.width??width,height:badge.height??height,
   text:badgeText(label),fontSize:badge.fontSize,ring:badge.ring||LIME,
   ringWidth:badge.ringWidth||5,
  });
 }

 function addSquareLabel({role,text,x,y,fontSize,squareSize,gap,color,squareColor,letterSpacing=0,uppercase=true,maxWidth=SAFE_WIDTH,weight=600}){
  const raw=String(text??'').trim();
  if(!raw)return null;
  addRect({
   x,y:y+(fontSize*1.2-squareSize)/2,width:squareSize,height:squareSize,
   fill:squareColor,
  });
  const textX=x+squareSize+gap;
  return addText({
   role,text:raw,x:textX,y,fontSize,minSize:Math.min(fontSize,16),maxLines:1,
   maxWidth:Math.min(maxWidth,SAFE_RIGHT-textX),font:'sans',weight,color,
   letterSpacing,uppercase,lineHeight:1.2,
  });
 }

 function addBrandLine({x,y,fontSize,gap=8,align='left',centerX=540,color=white(0.88)}){
  const style=styleOf('sans',600,0.06,false);
  const textWidth=meter('Taktelio',fontSize,style);
  const total=textWidth+gap+9;
  const left=align==='center'?centerX-total/2:x;
  addText({
   role:'brand',text:'Taktelio',x:left,y,fontSize,minSize:Math.min(fontSize,18),maxLines:1,
   maxWidth:SAFE_WIDTH,font:'sans',weight:600,color,letterSpacing:0.06,lineHeight:1.2,
  });
  addRect({
   x:left+textWidth+gap,y:y+(fontSize*1.2-9)/2,width:9,height:9,radius:4.5,fill:LIME,
  });
 }

 function addCompetitionLine({text,y,fontSize,lineWidth,gap,centerX=540,color=LIME,letterSpacing=0.32}){
  const raw=String(text??'').trim();
  if(!raw)return;
  const maxWidth=SAFE_WIDTH-2*(lineWidth+gap);
  const result=addText({
   role:'competition',text:raw,x:centerX,y,fontSize,minSize:Math.min(fontSize,16),maxLines:1,
   maxWidth,font:'sans',weight:600,color,letterSpacing,uppercase:true,lineHeight:1.2,align:'center',
  });
  if(!result)return;
  const left=result.items[0].x;
  const right=left+result.width;
  const lineY=y+fontSize*0.55;
  addLine({x1:left-gap-lineWidth,y1:lineY,x2:left-gap,y2:lineY,stroke:`rgba(198,242,78,0.75)`,strokeWidth:2});
  addLine({x1:right+gap,y1:lineY,x2:right+gap+lineWidth,y2:lineY,stroke:`rgba(198,242,78,0.75)`,strokeWidth:2});
 }

 function addTimeGroup({time,y,bigSize,smallSize,gap=18}){
  if(!time)return;
  const uhrStyle=styleOf('sans',600,0.2,true);
  const uhrWidth=meter('UHR',smallSize,uhrStyle);
  const timeStyle=styleOf('display',700,0,false);
  const maxTime=Math.max(80,SAFE_WIDTH-gap-uhrWidth);
  const fit=fitText({text:time,maxWidth:maxTime,fontSize:bigSize,minSize:Math.min(bigSize,60),maxLines:1,measure:(value,size)=>meter(value,size,timeStyle)});
  const timeWidth=meter(fit.lines[0],fit.fontSize,timeStyle);
  const total=timeWidth+gap+uhrWidth;
  const left=centerXForGroup(total);
  addText({
   role:'time',text:time,x:left,y,fontSize:bigSize,minSize:Math.min(bigSize,60),maxLines:1,
   maxWidth:maxTime,font:'display',weight:700,color:LIME,lineHeight:0.86,
  });
  addText({
   role:'uhr',text:'Uhr',x:left+timeWidth+gap,y:y+(fit.fontSize-smallSize)*0.8,
   fontSize:smallSize,minSize:Math.max(18,Math.floor(smallSize*0.6)),maxLines:1,
   maxWidth:Math.max(20,SAFE_RIGHT-(left+timeWidth+gap)),font:'sans',weight:600,
   color:white(0.72),letterSpacing:0.2,uppercase:true,lineHeight:1,
  });
 }

 function addSubLine({role,text,x,y,fontSize,maxWidth,color,align='left',centerX=540}){
  const raw=String(text??'').trim();
  if(!raw)return null;
  return addText({
   role,text:raw,x:align==='center'?centerX:x,y,fontSize,minSize:Math.max(14,Math.floor(fontSize*0.55)),
   maxLines:1,maxWidth,font:'sans',weight:400,color,lineHeight:1.2,align,
  });
 }

 return {
  meter,addText,addRect,addLine,addBand,addLogo,addBadge,addImageSlot,addSquareLabel,
  addBrandLine,addCompetitionLine,addTimeGroup,addSubLine,
  items(){return [...shapes,...images,...textItems]},
 };
}

function centerXForGroup(width){return 540-width/2}

function homeAwayTags(isHome){
 const own=isHome===true?'Heim':isHome===false?'Gast':'';
 const away=isHome===true?'Gast':isHome===false?'Heim':'';
 return {own,away};
}

function layoutPoster(b,format,d){
 const story=format==='story';
 const comp={y:story?176:74,fontSize:story?32:30,lineWidth:story?52:40};
 b.addCompetitionLine({text:d.competition,y:comp.y,fontSize:comp.fontSize,lineWidth:comp.lineWidth,gap:22});
 b.addImageSlot({
  role:'header',x:story?474:490,y:story?250:128,width:story?132:100,height:story?145:110,
  hasLogoImage:d.hasClubLogo,label:d.clubName||d.team,
  badge:{width:story?132:100,height:story?132:100,fontSize:story?50:38},
 });
 b.addText({
  role:'club',text:d.clubName,x:540,y:story?420:254,fontSize:story?30:26,minSize:16,maxLines:1,
  maxWidth:SAFE_WIDTH,font:'sans',weight:600,color:white(0.86),letterSpacing:0.05,lineHeight:1.2,align:'center',
 });
 b.addRect({x:story?480:492,y:story?508:312,width:story?120:96,height:story?6:5,radius:3,fill:LIME});
 b.addText({
  role:'matchday',text:'Matchday',x:540,y:story?536:332,fontSize:story?236:178,minSize:120,maxLines:1,
  maxWidth:SAFE_WIDTH,font:'display',weight:700,color:WHITE,letterSpacing:0.012,lineHeight:0.94,
  uppercase:true,align:'center',
 });
 const pillText=d.isHome===true?'Heimspiel':d.isHome===false?'Auswärtsspiel':'';
 if(pillText){
  const pillY=story?800:528;
  const pillFont=story?30:26;
  const padV=story?12:10;
  const padH=story?30:24;
  const textResult=b.addText({
   role:'pill',text:pillText,x:540,y:0,fontSize:pillFont,minSize:16,maxLines:1,
   maxWidth:SAFE_WIDTH-2*padH,font:'sans',weight:700,color:INK,letterSpacing:0.22,
   uppercase:true,lineHeight:1.2,align:'center',
  });
  if(textResult){
   const pillWidth=textResult.width+2*padH;
   const pillHeight=textResult.fontSize*1.2+2*padV;
   const pillX=540-pillWidth/2;
   b.addRect({x:pillX,y:pillY,width:pillWidth,height:pillHeight,radius:4,fill:LIME});
   for(const item of textResult.items){
    item.x=540-item.width/2;
    item.y=pillY+padV;
   }
  }
 }
 const duelY=story?900:604;
 const ownNameSize=story?124:96;
 const oppNameSize=story?58:46;
 const homeLogo={x:story?206:229,y:duelY,width:story?196:150,height:story?216:165};
 const awayLogo={x:story?683:706,y:duelY+(story?12:12),width:story?186:140,height:story?186:140};
 const homeBadgeSize=story?186:140;
 const awayBadgeSize=story?186:140;
 const homeBadgeFont=story?68:52;
 const awayBadgeFont=story?62:48;
 const homeBoxHeight=d.hasClubLogo?(story?216:165):(story?186:140);
 const awayBoxHeight=story?186:140;
 b.addImageSlot({
  role:'home',x:homeLogo.x,y:homeLogo.y,width:homeLogo.width,height:homeLogo.height,
  hasLogoImage:d.hasClubLogo,label:d.clubName||d.team,
  badge:{x:94+(420-homeBadgeSize)/2,y:homeLogo.y,width:homeBadgeSize,height:homeBadgeSize,fontSize:homeBadgeFont},
 });
 b.addImageSlot({
  role:'away',x:awayLogo.x,y:awayLogo.y,width:awayLogo.width,height:awayLogo.height,
  hasLogoImage:d.hasOpponentLogo,label:d.opponent,
  badge:{y:awayLogo.y,width:awayBadgeSize,height:awayBadgeSize,fontSize:awayBadgeFont},
 });
 const vsY=story?974:644;
 const vsFont=story?92:72;
 b.addRect({
  x:540-vsFont*0.625,y:vsY+vsFont*0.5-vsFont*0.625,width:vsFont*1.25,height:vsFont*1.25,
  radius:vsFont*0.625,fill:null,stroke:white(0.24),strokeWidth:2,
 });
 b.addText({
  role:'vs',text:'VS',x:540,y:vsY,fontSize:vsFont,minSize:48,maxLines:1,maxWidth:200,
  font:'display',weight:700,color:LIME,lineHeight:1,uppercase:true,align:'center',
 });
 const homeName=b.addText({
  role:'team',text:d.team,x:304,y:homeLogo.y+homeBoxHeight+(story?22:16),
  fontSize:ownNameSize,minSize:story?48:38,maxLines:2,maxWidth:420,
  font:'display',weight:700,color:WHITE,lineHeight:0.9,uppercase:true,align:'center',
 });
 if(homeName){
  b.addSubLine({
   role:'teamSub',text:d.clubName,x:304,y:homeName.bottom+(story?10:8),
   fontSize:story?26:22,maxWidth:420,color:white(0.68),align:'center',
  });
 }
 const tags=homeAwayTags(d.isHome);
 const awayName=b.addText({
  role:'opponent',text:d.opponent,x:776,y:awayLogo.y+awayBoxHeight+(story?34:26),
  fontSize:oppNameSize,minSize:story?30:24,maxLines:2,maxWidth:420,
  font:'display',weight:600,color:WHITE,lineHeight:0.94,uppercase:true,align:'center',
 });
 if(awayName){
  b.addSubLine({
   role:'opponentSub',text:tags.away,x:776,y:awayName.bottom+(story?10:8),
   fontSize:story?26:22,maxWidth:420,color:white(0.68),align:'center',
  });
 }
 if(d.date){
  b.addText({
   role:'date',text:d.date.combined,x:540,y:story?1390:974,fontSize:story?40:34,
   minSize:20,maxLines:1,maxWidth:SAFE_WIDTH,font:'sans',weight:600,color:WHITE,
   letterSpacing:0.14,lineHeight:1.2,uppercase:true,align:'center',
  });
 }
 b.addTimeGroup({time:d.time,y:story?1444:1024,bigSize:story?176:132,smallSize:story?46:34});
 b.addSubLine({
  role:'place',text:d.location,x:540,y:story?1622:1160,fontSize:story?34:28,
  maxWidth:SAFE_WIDTH,color:white(0.82),align:'center',
 });
 b.addLine({x1:SAFE_LEFT,y1:story?1698:1224,x2:SAFE_RIGHT,y2:story?1698:1224,stroke:white(0.2),strokeWidth:1});
 b.addBrandLine({x:540,y:story?1728:1244,fontSize:story?32:28,align:'center',color:white(0.86)});
}

function layoutZeit(b,format,d){
 const story=format==='story';
 const compY=story?170:64;
 b.addSquareLabel({
  role:'competition',text:d.competition,x:84,y:compY,fontSize:story?30:28,squareSize:12,gap:16,
  color:LIME,squareColor:LIME,letterSpacing:0.3,weight:600,maxWidth:story?750:776,
 });
 b.addText({
  role:'club',text:d.clubName,x:84,y:story?216:106,fontSize:story?26:24,minSize:16,maxLines:1,
  maxWidth:story?778:804,font:'sans',weight:400,color:white(0.55),lineHeight:1.2,
 });
 b.addImageSlot({
  role:'header',x:story?886:912,y:story?150:56,width:story?110:84,height:story?121:92,
  hasLogoImage:d.hasClubLogo,label:d.clubName||d.team,
  badge:{width:story?110:84,height:story?110:84,fontSize:story?44:34},
 });
 b.addText({
  role:'label',text:'Anstoß',x:84,y:story?516:366,fontSize:story?28:26,minSize:16,maxLines:1,
  maxWidth:SAFE_WIDTH-84,font:'sans',weight:600,color:white(0.55),letterSpacing:0.34,
  lineHeight:1.2,uppercase:true,
 });
 if(d.date){
  b.addText({
   role:'date',text:d.date.combined,x:84,y:story?558:402,fontSize:story?84:66,minSize:36,
   maxLines:1,maxWidth:SAFE_WIDTH,font:'display',weight:600,color:WHITE,letterSpacing:0.012,
   lineHeight:1.05,uppercase:true,
  });
 }
 if(d.time){
  b.addText({
   role:'time',text:d.time,x:84,y:story?648:468,fontSize:story?430:330,minSize:180,maxLines:1,
   maxWidth:SAFE_WIDTH,font:'display',weight:700,color:LIME,letterSpacing:-0.005,lineHeight:0.8,
  });
  b.addText({
   role:'uhr',text:'Uhr',x:88,y:story?1012:746,fontSize:story?40:32,minSize:22,maxLines:1,
   maxWidth:SAFE_RIGHT-88,font:'sans',weight:600,color:white(0.58),letterSpacing:0.3,
   lineHeight:1.2,uppercase:true,
  });
 }
 const ruleY=story?1110:818;
 b.addLine({x1:SAFE_LEFT,y1:ruleY,x2:SAFE_RIGHT,y2:ruleY,stroke:white(0.22),strokeWidth:1});
 b.addRect({x:84,y:ruleY-2,width:132,height:4,fill:LIME});
 const vsY=story?1310:1014;
 const vsFont=story?34:28;
 b.addLine({x1:SAFE_LEFT,y1:vsY,x2:SAFE_RIGHT,y2:vsY,stroke:white(0.14),strokeWidth:1});
 b.addText({
  role:'vs',text:'VS',x:540,y:vsY-vsFont/2,fontSize:vsFont,minSize:18,maxLines:1,maxWidth:200,
  font:'display',weight:700,color:LIME,letterSpacing:0.06,lineHeight:1,uppercase:true,align:'center',
 });
 const tags=homeAwayTags(d.isHome);
 const rowLogoWidth=story?118:100;
 const rowHomeLogoHeight=story?130:112;
 const homeY=story?1158:880;
 const awayY=story?1346:1048;
 const nameX=84+rowLogoWidth+30;
 const maxNameWidth=SAFE_RIGHT-nameX;
 b.addImageSlot({
  role:'home',x:84,y:homeY,width:rowLogoWidth,height:rowHomeLogoHeight,
  hasLogoImage:d.hasClubLogo,label:d.clubName||d.team,
  badge:{width:story?118:100,height:story?118:100,fontSize:story?42:36},
 });
 const homeName=b.addText({
  role:'team',text:d.team,x:nameX,y:homeY,fontSize:story?86:74,minSize:story?44:38,maxLines:2,
  maxWidth:maxNameWidth,font:'display',weight:700,color:WHITE,lineHeight:0.92,uppercase:true,
 });
 const homeSub=[d.clubName,tags.own].filter(Boolean).join(' · ');
 if(homeName){
  b.addSubLine({
   role:'teamSub',text:homeSub,x:nameX,y:homeName.bottom+(story?10:8),fontSize:story?28:24,
   maxWidth:maxNameWidth,color:white(0.62),
  });
 }
 b.addImageSlot({
  role:'away',x:84,y:awayY,width:story?118:100,height:story?118:100,
  hasLogoImage:d.hasOpponentLogo,label:d.opponent,
  badge:{width:story?118:100,height:story?118:100,fontSize:story?42:36},
 });
 const awayName=b.addText({
  role:'opponent',text:d.opponent,x:nameX,y:awayY,fontSize:story?62:52,minSize:story?30:28,maxLines:2,
  maxWidth:maxNameWidth,font:'display',weight:600,color:WHITE,lineHeight:0.94,uppercase:true,
 });
 if(awayName){
  b.addSubLine({
   role:'opponentSub',text:tags.away,x:nameX,y:awayName.bottom+(story?10:8),fontSize:story?28:24,
   maxWidth:maxNameWidth,color:white(0.62),
  });
 }
 b.addSquareLabel({
  role:'place',text:d.location,x:84,y:story?1602:1206,fontSize:story?34:28,squareSize:10,gap:14,
  color:white(0.82),squareColor:LIME,letterSpacing:0,uppercase:false,weight:400,
 });
 b.addBrandLine({x:84,y:story?1730:1282,fontSize:story?32:28});
}

function addCardTag(b,{text,centerX,y,fontSize,color}){
 const raw=String(text??'').trim();
 if(!raw)return null;
 const style=styleOf('sans',700,0.24,true);
 const fit=fitText({text:raw,maxWidth:300,fontSize,minSize:16,maxLines:1,measure:(value,size)=>b.meter(value,size,style)});
 const width=b.meter(fit.lines[0],fit.fontSize,style);
 const total=10+10+width;
 const left=centerX-total/2;
 b.addRect({x:left,y:y+(fontSize*1.2-10)/2,width:10,height:10,fill:color});
 return b.addText({
  role:'tag',text:raw,x:left+20,y,fontSize,minSize:16,maxLines:1,maxWidth:300,
  font:'sans',weight:700,color,letterSpacing:0.24,uppercase:true,lineHeight:1.2,
 });
}

function layoutGrafik(b,format,d){
 const story=format==='story';
 b.addSquareLabel({
  role:'competition',text:d.competition,x:84,y:story?156:60,fontSize:story?30:28,squareSize:14,gap:14,
  color:WHITE,squareColor:LIME,letterSpacing:0.28,weight:600,maxWidth:story?748:780,
 });
 b.addText({
  role:'club',text:d.clubName,x:84,y:story?204:104,fontSize:story?26:24,minSize:16,maxLines:1,
  maxWidth:story?776:808,font:'sans',weight:400,color:white(0.6),lineHeight:1.2,
 });
 b.addImageSlot({
  role:'header',x:story?880:912,y:story?140:52,width:story?116:84,height:story?128:92,
  hasLogoImage:d.hasClubLogo,label:d.clubName||d.team,
  badge:{width:story?116:84,height:story?116:84,fontSize:story?46:34},
 });
 const bandY=story?540:258;
 const bandHeight=story?320:228;
 b.addBand({y:bandY,height:bandHeight});
 const matchdaySize=story?230:156;
 const matchdayLineHeight=0.9;
 const matchdayFit=fitText({
  text:'Matchday',maxWidth:SAFE_WIDTH,fontSize:matchdaySize,minSize:100,maxLines:1,
  measure:(value,size)=>b.meter(value,size,styleOf('display',700,0.012,true)),
 });
 const matchdayY=bandY+(bandHeight-matchdayFit.fontSize*matchdayLineHeight)/2;
 b.addText({
  role:'matchday',text:'Matchday',x:540,y:matchdayY,fontSize:matchdaySize,minSize:100,maxLines:1,
  maxWidth:SAFE_WIDTH,font:'display',weight:700,color:INK,letterSpacing:0.012,
  lineHeight:matchdayLineHeight,uppercase:true,align:'center',skewY:-6,
 });
 const cardY=story?940:566;
 const cardHeight=story?400:366;
 const cardWidth=440;
 const cut=44;
 const homeCardX=84;
 const awayCardX=556;
 b.addRect({x:homeCardX,y:cardY,width:cardWidth,height:cardHeight,fill:LIME,cut,cutCorner:'bottom-right'});
 b.addRect({x:awayCardX,y:cardY,width:cardWidth,height:cardHeight,fill:ink(0.84),stroke:LIME,strokeWidth:3,cut,cutCorner:'top-left'});
 const cardCenterOwn=homeCardX+cardWidth/2;
 const cardCenterAway=awayCardX+cardWidth/2;
 const cardPadTop=story?30:26;
 const logoWidth=story?150:120;
 const homeLogoHeight=d.hasClubLogo?(story?165:132):logoWidth;
 const awayLogoHeight=story?150:120;
 const homeLogoX=cardCenterOwn-logoWidth/2;
 const awayLogoX=cardCenterAway-logoWidth/2;
 const logoY=cardY+cardPadTop;
 b.addImageSlot({
  role:'home',x:homeLogoX,y:logoY,width:logoWidth,height:homeLogoHeight,
  hasLogoImage:d.hasClubLogo,label:d.clubName||d.team,
  badge:{width:logoWidth,height:logoWidth,fontSize:story?56:44,ring:INK},
 });
 b.addImageSlot({
  role:'away',x:awayLogoX,y:logoY,width:logoWidth,height:awayLogoHeight,
  hasLogoImage:d.hasOpponentLogo,label:d.opponent,
  badge:{width:logoWidth,height:logoWidth,fontSize:story?52:42},
 });
 const homeName=b.addText({
  role:'team',text:d.team,x:cardCenterOwn,y:logoY+homeLogoHeight+(story?14:12),
  fontSize:story?110:84,minSize:story?44:36,maxLines:2,maxWidth:400,
  font:'display',weight:700,color:INK,lineHeight:0.9,uppercase:true,align:'center',
 });
 const awayName=b.addText({
  role:'opponent',text:d.opponent,x:cardCenterAway,y:logoY+awayLogoHeight+(story?20:16),
  fontSize:story?58:46,minSize:story?28:26,maxLines:2,maxWidth:story?390:380,
  font:'display',weight:600,color:WHITE,lineHeight:0.9,uppercase:true,align:'center',
 });
 const tags=homeAwayTags(d.isHome);
 if(homeName){
  addCardTag(b,{text:tags.own,centerX:cardCenterOwn,y:homeName.bottom+(story?16:14),fontSize:story?28:24,color:INK});
 }
 if(awayName){
  addCardTag(b,{text:tags.away,centerX:cardCenterAway,y:awayName.bottom+(story?16:14),fontSize:story?28:24,color:LIME});
 }
 const diamondCenterY=story?1140:746;
 const diamondSize=story?112:88;
 b.addRect({
  x:540-diamondSize/2,y:diamondCenterY-diamondSize/2,width:diamondSize,height:diamondSize,
  fill:INK,stroke:LIME,strokeWidth:3,rotate:45,
 });
 b.addText({
  role:'vs',text:'VS',x:540,y:diamondCenterY-(story?54:42)/2,fontSize:story?54:42,minSize:28,
  maxLines:1,maxWidth:200,font:'display',weight:700,color:LIME,letterSpacing:0.04,
  lineHeight:1,uppercase:true,align:'center',
 });
 if(d.date){
  b.addText({
   role:'weekday',text:d.date.weekday,x:84,y:story?1400:968,fontSize:story?34:28,minSize:18,
   maxLines:1,maxWidth:SAFE_WIDTH-84,font:'sans',weight:600,color:LIME,letterSpacing:0.3,
   lineHeight:1.2,uppercase:true,
  });
  b.addText({
   role:'date',text:d.date.date,x:84,y:story?1444:1004,fontSize:story?92:72,minSize:40,
   maxLines:1,maxWidth:460,font:'display',weight:600,color:WHITE,letterSpacing:0.01,
   lineHeight:1.05,uppercase:true,
  });
 }
 if(d.time){
  b.addText({
   role:'time',text:d.time,x:SAFE_RIGHT,y:story?1438:996,fontSize:story?190:150,minSize:90,
   maxLines:1,maxWidth:SAFE_WIDTH,font:'display',weight:700,color:LIME,letterSpacing:-0.005,
   lineHeight:0.8,align:'right',
  });
  b.addText({
   role:'uhr',text:'Uhr',x:SAFE_RIGHT,y:story?1618:1132,fontSize:story?26:24,minSize:16,maxLines:1,
   maxWidth:SAFE_WIDTH,font:'sans',weight:600,color:white(0.6),letterSpacing:0.3,
   lineHeight:1.2,uppercase:true,align:'right',
  });
 }
 b.addSquareLabel({
  role:'place',text:d.location,x:84,y:story?1652:1182,fontSize:story?30:26,squareSize:10,gap:12,
  color:white(0.82),squareColor:LIME,letterSpacing:0,uppercase:false,weight:400,
 });
 b.addLine({x1:SAFE_LEFT,y1:story?1704:1244,x2:SAFE_RIGHT,y2:story?1704:1244,stroke:white(0.2),strokeWidth:1});
 b.addBrandLine({x:84,y:story?1730:1262,fontSize:story?30:26,gap:9});
}

/**
 * Layoutliste eines Matchday-Bildes in 1080er-Koordinaten. Jede Textzeile,
 * jedes Logo und jeder Badge ist ein eigener Eintrag; Logos und Badges gibt es
 * je Logostelle (header, home, away) genau einmal.
 * @param {{template?: string, format?: string, data?: object, measure?: (text: string, fontSize: number, style?: object) => number}} input
 * @returns {Array<object>}
 */
export function matchdayLayoutItems({template='poster',format='story',data={},measure=defaultMeasure}={}){
 const formatKey=MATCHDAY_FORMATS[format]?format:'story';
 const d=normalizedData(data);
 const meter=typeof measure==='function'?measure:defaultMeasure;
 const b=createBuilder(meter);
 if(template==='zeit')layoutZeit(b,formatKey,d);
 else if(template==='grafik')layoutGrafik(b,formatKey,d);
 else layoutPoster(b,formatKey,d);
 return b.items();
}

function fontFor(item){
 return `${item.weight||400} ${item.fontSize}px ${item.font==='display'?FONT_DISPLAY:FONT_SANS}`;
}

function createCtxMeasure(ctx){
 return (text,fontSize,style={})=>{
  ctx.font=`${style.weight||400} ${fontSize}px ${style.font==='display'?FONT_DISPLAY:FONT_SANS}`;
  const spacing=(style.letterSpacing||0)*fontSize;
  try{ctx.letterSpacing=`${spacing}px`;}catch{}
  const value=style.uppercase?String(text).toUpperCase():String(text);
  return ctx.measureText(value).width;
 };
}

const VEILS={
 poster:{
  story:{top:{height:640,stops:[[0,0.90],[0.42,0.62],[1,0]]},bottom:{height:800,stops:[[0,0.94],[0.38,0.72],[1,0]]}},
  feed:{top:{height:440,stops:[[0,0.90],[0.42,0.62],[1,0]]},bottom:{height:560,stops:[[0,0.94],[0.38,0.72],[1,0]]}},
 },
 zeit:{
  story:{top:{height:520,stops:[[0,0.86],[1,0]]},bottom:{height:700,stops:[[0,0.92],[1,0]]}},
  feed:{top:{height:360,stops:[[0,0.86],[1,0]]},bottom:{height:460,stops:[[0,0.92],[1,0]]}},
 },
 grafik:{
  story:{top:{height:480,stops:[[0,0.92],[1,0]]},bottom:{height:640,stops:[[0,0.94],[1,0]]}},
  feed:{top:{height:320,stops:[[0,0.92],[1,0]]},bottom:{height:420,stops:[[0,0.94],[1,0]]}},
 },
};

function drawBackground(ctx,format,background,width,height){
 if(!background){
  ctx.save();
  ctx.fillStyle=INK;
  ctx.fillRect(0,0,width,height);
  ctx.restore();
  return;
 }
 const sourceWidth=Number(background.width||background.naturalWidth||background.videoWidth)||width;
 const sourceHeight=Number(background.height||background.naturalHeight||background.videoHeight)||height;
 ctx.save();
 if(format==='feed'){
  const crop=feedCrop(sourceWidth,sourceHeight);
  ctx.drawImage(background,crop.x,crop.y,crop.width,crop.height,0,0,width,height);
 }else{
  ctx.drawImage(background,0,0,width,height);
 }
 ctx.restore();
}

function drawVeil(ctx,{height,stops},fromBottom,canvasHeight){
 const yStart=fromBottom?canvasHeight:0;
 const yEnd=fromBottom?canvasHeight-height:height;
 const gradient=ctx.createLinearGradient(0,yStart,0,yEnd);
 for(const [offset,alpha] of stops)gradient.addColorStop(offset,ink(alpha));
 ctx.save();
 ctx.fillStyle=gradient;
 if(fromBottom)ctx.fillRect(0,canvasHeight-height,1080,height);
 else ctx.fillRect(0,0,1080,height);
 ctx.restore();
}

function drawVeils(ctx,template,format,canvasHeight){
 const config=VEILS[template]?.[format]||VEILS.poster.story;
 drawVeil(ctx,config.top,false,canvasHeight);
 drawVeil(ctx,config.bottom,true,canvasHeight);
}

function pathRoundedRect(ctx,x,y,width,height,radius){
 const r=clamp(radius,0,Math.min(width,height)/2);
 ctx.beginPath();
 ctx.moveTo(x+r,y);
 ctx.lineTo(x+width-r,y);
 ctx.quadraticCurveTo(x+width,y,x+width,y+r);
 ctx.lineTo(x+width,y+height-r);
 ctx.quadraticCurveTo(x+width,y+height,x+width-r,y+height);
 ctx.lineTo(x+r,y+height);
 ctx.quadraticCurveTo(x,y+height,x,y+height-r);
 ctx.lineTo(x,y+r);
 ctx.quadraticCurveTo(x,y,x+r,y);
 ctx.closePath();
}

function pathCutRect(ctx,item){
 const {x,y,width,height}=item;
 const c=clamp(item.cut||0,0,Math.min(width,height));
 ctx.beginPath();
 if(item.cutCorner==='top-left'){
  ctx.moveTo(x+c,y);
  ctx.lineTo(x+width,y);
  ctx.lineTo(x+width,y+height);
  ctx.lineTo(x,y+height);
  ctx.lineTo(x,y+c);
 }else{
  ctx.moveTo(x,y);
  ctx.lineTo(x+width,y);
  ctx.lineTo(x+width,y+height-c);
  ctx.lineTo(x+width-c,y+height);
  ctx.lineTo(x,y+height);
 }
 ctx.closePath();
}

function drawRectItem(ctx,item){
 ctx.save();
 if(item.opacity!==undefined&&item.opacity<1)ctx.globalAlpha=item.opacity;
 if(item.rotate){
  ctx.translate(item.x+item.width/2,item.y+item.height/2);
  ctx.rotate(item.rotate*Math.PI/180);
  ctx.translate(-(item.x+item.width/2),-(item.y+item.height/2));
 }
 if(item.cut)pathCutRect(ctx,item);
 else if(item.radius)pathRoundedRect(ctx,item.x,item.y,item.width,item.height,item.radius);
 else{
  ctx.beginPath();
  ctx.rect?.(item.x,item.y,item.width,item.height);
  if(!ctx.rect){
   ctx.moveTo(item.x,item.y);
   ctx.lineTo(item.x+item.width,item.y);
   ctx.lineTo(item.x+item.width,item.y+item.height);
   ctx.lineTo(item.x,item.y+item.height);
   ctx.closePath();
  }
 }
 if(item.fill){
  ctx.fillStyle=item.fill;
  ctx.fill();
 }
 if(item.stroke&&item.strokeWidth>0){
  ctx.strokeStyle=item.stroke;
  ctx.lineWidth=item.strokeWidth;
  ctx.stroke();
 }
 ctx.restore();
}

function drawBandItem(ctx,item){
 const shear=Math.tan((item.skewY||0)*Math.PI/180);
 const shift=x=>shear*(x-540);
 const {x,y,width,height}=item;
 const topLeft=y+shift(x);
 const topRight=y+shift(x+width);
 ctx.save();
 ctx.beginPath();
 ctx.moveTo(x,topLeft);
 ctx.lineTo(x+width,topRight);
 ctx.lineTo(x+width,topRight+height);
 ctx.lineTo(x,topLeft+height);
 ctx.closePath();
 ctx.fillStyle=item.fill||LIME;
 ctx.fill();
 ctx.restore();
}

function drawLineItem(ctx,item){
 ctx.save();
 if(item.opacity!==undefined&&item.opacity<1)ctx.globalAlpha=item.opacity;
 ctx.beginPath();
 ctx.moveTo(item.x1,item.y1);
 ctx.lineTo(item.x2,item.y2);
 ctx.strokeStyle=item.stroke;
 ctx.lineWidth=item.strokeWidth||1;
 ctx.stroke();
 ctx.restore();
}

function drawContained(ctx,image,x,y,width,height){
 const sourceWidth=Number(image.width||image.naturalWidth)||width;
 const sourceHeight=Number(image.height||image.naturalHeight)||height;
 const scale=Math.min(width/sourceWidth,height/sourceHeight);
 const drawWidth=sourceWidth*scale;
 const drawHeight=sourceHeight*scale;
 ctx.drawImage(
  image,
  x+(width-drawWidth)/2,
  y+(height-drawHeight)/2,
  drawWidth,
  drawHeight,
 );
}

function drawLogoItem(ctx,item,images){
 const image=item.role==='away'?images?.opponentLogo:images?.clubLogo;
 if(!image)return;
 ctx.save();
 drawContained(ctx,image,item.x,item.y,item.width,item.height);
 ctx.restore();
}

function drawBadgeItem(ctx,item){
 const cx=item.x+item.width/2;
 const cy=item.y+item.height/2;
 const radius=Math.min(item.width,item.height)/2;
 const ringWidth=item.ringWidth||5;
 ctx.save();
 ctx.beginPath();
 ctx.arc(cx,cy,radius,0,Math.PI*2);
 ctx.fillStyle=item.bg||INK;
 ctx.fill();
 if(ringWidth>0){
  ctx.beginPath();
  ctx.arc(cx,cy,Math.max(0,radius-ringWidth/2),0,Math.PI*2);
  ctx.strokeStyle=item.ring||LIME;
  ctx.lineWidth=ringWidth;
  ctx.stroke();
 }
 ctx.fillStyle=item.color||LIME;
 ctx.font=`700 ${item.fontSize}px ${FONT_DISPLAY}`;
 try{ctx.letterSpacing=`${item.fontSize*0.02}px`;}catch{}
 ctx.textAlign='center';
 ctx.textBaseline='middle';
 ctx.fillText(item.text,cx,cy+item.fontSize*0.04);
 ctx.restore();
}

function drawTextItem(ctx,item){
 ctx.save();
 ctx.font=fontFor(item);
 ctx.fillStyle=item.color||WHITE;
 ctx.textAlign='left';
 ctx.textBaseline='top';
 try{ctx.letterSpacing=`${(item.letterSpacing||0)*item.fontSize}px`;}catch{}
 if(item.skewY){
  const shear=Math.tan(item.skewY*Math.PI/180);
  ctx.transform(1,shear,0,1,0,-shear*540);
 }
 ctx.fillText(item.uppercase?String(item.text).toUpperCase():String(item.text),item.x,item.y);
 ctx.restore();
}

/**
 * Zeichnet ein Matchday-Bild synchron auf ein vorhandenes Canvas. Hintergrund
 * wird im Story-Format vollflächig und im Feed-Format mittig beschnitten
 * gezeichnet; darauf folgen Schleier, Vorlage, Logos/Badges und Texte.
 * @param {CanvasRenderingContext2D} ctx
 * @param {{template?: string, format?: string, data?: object, images?: {background?: object|null, clubLogo?: object|null, opponentLogo?: object|null}}} input
 */
export function drawMatchday(ctx,{template='poster',format='story',data={},images={}}={}){
 const formatKey=MATCHDAY_FORMATS[format]?format:'story';
 const spec=MATCHDAY_FORMATS[formatKey];
 const layoutData={
  ...data,
  hasClubLogo:Boolean(images?.clubLogo),
  hasOpponentLogo:Boolean(images?.opponentLogo),
 };
 drawBackground(ctx,formatKey,images?.background||null,spec.width,spec.height);
 drawVeils(ctx,template,formatKey,spec.height);
 const measure=createCtxMeasure(ctx);
 const items=matchdayLayoutItems({template,format:formatKey,data:layoutData,measure});
 for(const item of items){
  if(item.kind==='rect')drawRectItem(ctx,item);
  else if(item.kind==='band')drawBandItem(ctx,item);
  else if(item.kind==='line')drawLineItem(ctx,item);
  else if(item.kind==='logo')drawLogoItem(ctx,item,images);
  else if(item.kind==='badge')drawBadgeItem(ctx,item);
  else if(item.kind==='text')drawTextItem(ctx,item);
 }
}

async function blobToImage(blob){
 if(typeof createImageBitmap==='function'){
  return createImageBitmap(blob);
 }
 const objectUrl=URL.createObjectURL(blob);
 try{
  return await new Promise((resolve,reject)=>{
   const image=new Image();
   image.onload=()=>resolve(image);
   image.onerror=()=>reject(new Error('Bild konnte nicht geladen werden.'));
   image.src=objectUrl;
  });
 }finally{
  URL.revokeObjectURL?.(objectUrl);
 }
}

/**
 * Lädt Hintergrund und Logos per fetch→blob (nie als <img> ohne CORS),
 * wartet auf die Schriften, setzt das Canvas auf die Formatmaße und zeichnet.
 * @param {{template?: string, format?: string, data?: object, urls?: {background?: string|null, clubLogo?: string|null, opponentLogo?: string|null}, fetchImpl?: typeof fetch, createCanvas?: () => HTMLCanvasElement}} input
 * @returns {Promise<HTMLCanvasElement>}
 */
export async function renderMatchday({template='poster',format='story',data={},urls={},fetchImpl=fetch,createCanvas}={}){
 const formatKey=MATCHDAY_FORMATS[format]?format:'story';
 const spec=MATCHDAY_FORMATS[formatKey];
 async function load(url){
  if(!url)return null;
  if(typeof fetchImpl!=='function')throw new Error('Bild konnte nicht geladen werden.');
  try{
   const response=await fetchImpl(url);
   if(response&&response.ok===false)throw new Error('Bild konnte nicht geladen werden.');
   const blob=await response.blob();
   return await blobToImage(blob);
  }catch(error){
   throw new Error('Bild konnte nicht geladen werden.');
  }
 }
 const [background,clubLogo,opponentLogo]=await Promise.all([
  load(urls.background),
  load(urls.clubLogo),
  load(urls.opponentLogo),
 ]);
 if(typeof document!=='undefined'&&document?.fonts?.ready&&typeof document.fonts.ready.then==='function'){
  await document.fonts.ready;
 }
 const canvas=typeof createCanvas==='function'?createCanvas():document.createElement('canvas');
 canvas.width=spec.width;
 canvas.height=spec.height;
 const ctx=canvas.getContext('2d');
 drawMatchday(ctx,{template,format:formatKey,data,images:{background,clubLogo,opponentLogo}});
 return canvas;
}
