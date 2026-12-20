// Bearbeitung einer Trainingseinheit ohne KI: Ausgleich der Summen, Aufbau
// aus dem Nichts und Prüfung ohne Server.
//
// Die Regeln stammen aus training-plan.mjs und age-rules.mjs, damit Editor und
// Server dieselben Maßstäbe haben.
import {matches,schema,validCriteria} from './training-plan.mjs';
import {ageRule,blockRuleIssues,netPlayTarget} from './age-rules.mjs';
import {bufferForBlock,planQualityIssues} from './plan-quality.mjs';

export const MAX_BLOCK_MINUTES=120;

// Ändert die Dauer eines Blocks und verteilt die Differenz auf die übrigen.
// Der geänderte Block behält den gewünschten Wert, alle anderen mindestens
// eine Minute. Reicht die Gesamtdauer nicht, wird der Wunsch begrenzt.
export function rebalanceMinutes(blocks,index,value){
 if(!Array.isArray(blocks)||index<0||index>=blocks.length)return blocks;
 const next=blocks.map(block=>({...block}));
 const othersCount=next.length-1;
 const total=next.reduce((sum,block)=>sum+block.minutes,0);
 const ceiling=othersCount?total-othersCount:MAX_BLOCK_MINUTES;
 const wanted=Math.max(1,Math.min(MAX_BLOCK_MINUTES,ceiling,Math.round(Number(value)||1)));
 let delta=wanted-next[index].minutes;
 next[index].minutes=wanted;
 while(delta>0){
  // Am größten Block zuerst abbauen, damit kleine Blöcke nicht auf 1 fallen.
  let donor=null;
  for(let i=0;i<next.length;i++){
   if(i===index||next[i].minutes<=1)continue;
   if(!donor||next[i].minutes>next[donor].minutes)donor=i;
  }
  if(donor===null)break;
  const take=Math.min(delta,next[donor].minutes-1);
  next[donor].minutes-=take;
  delta-=take;
 }
 if(delta<0){
  let receiver=null;
  for(let i=0;i<next.length;i++){
   if(i===index)continue;
   if(!receiver||next[i].minutes>next[receiver].minutes)receiver=i;
  }
  if(receiver!==null)next[receiver].minutes+=-delta;
 }
 return next;
}

// Gleiches Prinzip für die Gruppengrößen eines Blocks. Die Summe bleibt exakt
// die Teilnehmerzahl.
export function rebalanceGroups(groups,index,value,total){
 const list=(groups||[]).map(Number);
 if(index<0||index>=list.length)return groups;
 const othersCount=list.length-1;
 const ceiling=Math.max(1,total-othersCount);
 const wanted=Math.max(1,Math.min(ceiling,Math.round(Number(value)||1)));
 let delta=wanted-list[index];
 list[index]=wanted;
 while(delta>0){
  let donor=null;
  for(let i=0;i<list.length;i++){
   if(i===index||list[i]<=1)continue;
   if(!donor||list[i]>list[donor])donor=i;
  }
  if(donor===null)break;
  const take=Math.min(delta,list[donor]-1);
  list[donor]-=take;
  delta-=take;
 }
 if(delta<0){
  let receiver=null;
  for(let i=0;i<list.length;i++){
   if(i===index)continue;
   if(!receiver||list[i]>list[receiver])receiver=i;
  }
  if(receiver!==null)list[receiver]+=-delta;
 }
 return list;
}

function emptyBlock(phase,minutes,players,criteria,progressionType,intensity){
 return {
  sourceExerciseId:'',title:phase,phase,minutes,groups:[players],
  organization:'',materials:criteria.material||'',fieldSize:criteria.space||'',
  steps:[''],coaching:[''],easier:'',harder:'',
  intensity:intensity,workRest:'',netPlayingMinutes:0,
  progressionType,bufferMinutes:bufferForBlock(minutes),
  diagram:{caption:'',objects:[],arrows:[]},
 };
}

// Verteilt die Minuten nach Gewichten, ganzzahlig, Summe exakt `minutes`,
// jeder Block mindestens eine Minute. Größte Reste bekommen die Extra-Minute.
function shareMinutes(minutes,weights){
 const total=weights.reduce((sum,weight)=>sum+weight,0);
 const remaining=minutes-weights.length;
 const shares=weights.map(weight=>remaining*weight/total);
 const parts=shares.map(share=>1+Math.floor(share));
 const order=shares.map((share,index)=>({index,remainder:share-Math.floor(share)})).sort((a,b)=>b.remainder-a.remainder||a.index-b.index);
 let left=minutes-parts.reduce((sum,part)=>sum+part,0);
 for(let k=0;left>0;k++,left--)parts[order[k%order.length].index]++;
 return parts;
}

const BLANK_BLOCKS=[['Einstieg',15,'einstieg','niedrig'],['Hauptteil',35,'isoliert','mittel'],['Spielform',30,'spielform','hoch'],['Abschluss',10,'abschluss','mittel']];

// Leere Einheit mit vier Blöcken. Die Summen stimmen bereits, die Inhalte sind
// leer und werden im Editor ergänzt.
export function blankPlan(criteria){
 const parts=shareMinutes(criteria.minutes,BLANK_BLOCKS.map(entry=>entry[1]));
 return {
  criteria:{...criteria},
  mode:'new',
  mine:true,
  plan:{title:'Neue Einheit',summary:'Selbst geplant.',blocks:BLANK_BLOCKS.map(([phase,,progressionType,intensity],i)=>emptyBlock(phase,parts[i],criteria.players,criteria,progressionType,intensity))},
 };
}

// Blockierende Pflichtangaben eines Blocks, deutsch benannt. Material, Fläche,
// Coaching, Varianten, Bildunterschrift und Gruppen blockieren nicht.
export function missingBlockFields(block){
 if(!block||typeof block!=='object')return ['Block'];
 const missing=[];
 const text=(value)=>typeof value==='string'&&value.trim().length>0;
 if(!text(block.title))missing.push('Titel');
 if(!text(block.organization))missing.push('Aufbau');
 if(!Array.isArray(block.steps)||!block.steps.some(step=>text(step)))missing.push('Ablauf');
 return missing;
}

// Ein Block gilt als begonnen, sobald einer seiner Inhalte gefüllt ist.
// Pausen zählen wie bisher separat und gelten nicht als Inhaltsblöcke.
export function blockHasContent(block){
 if(!block||typeof block!=='object'||block.phase==='Pause')return false;
 const text=(value)=>typeof value==='string'&&value.trim().length>0;
 return text(block.organization)
  ||(Array.isArray(block.steps)&&block.steps.some(text))
  ||(Array.isArray(block.coaching)&&block.coaching.some(text))
  ||text(block.learningGoal)
  ||text(block.successCriteria)
  ||text(block.diagram?.caption);
}

// Altplan: Kein Arbeitsblock hat eines der später eingeführten Qualitätsfelder
// (Lernziel, Erfolgskriterium, Progression, Torwartrolle, Puffer). Der Editor
// zeigt dann einen Sammelhinweis statt jeder Einzelwarnung; die Einzelcodes
// bleiben in planProblems erhalten, damit der Prüfstatus die Punkte markiert.
export function legacyQualityPlan(plan){
 const blocks=(Array.isArray(plan?.blocks)?plan.blocks:[]).filter(block=>block&&block.phase!=='Pause');
 if(!blocks.length)return false;
 const hasQuality=block=>['learningGoal','successCriteria','progressionType','goalkeeperRole','bufferMinutes'].some(key=>Object.hasOwn(block,key));
 return blocks.every(block=>!hasQuality(block));
}

// Struktur blockiert das Speichern, Altersregeln und Qualität erscheinen nur als
// Hinweis. Blöcke ohne Inhalt und halb begonnene Einheiten bleiben ohne Warnliste.
export function planProblems(record){
 const result={structural:[],warnings:[]};
 if(!record||!record.plan||!record.criteria)return result;
 const plan=record.plan,criteria=record.criteria;
 if(!validCriteria(criteria))result.structural.push('criteria');
 if(!matches(plan,schema)){result.structural.push('schema');return result}
 if(plan.blocks.reduce((sum,block)=>sum+block.minutes,0)!==criteria.minutes)result.structural.push('duration');
 plan.blocks.forEach((block,i)=>{if(block.groups.reduce((sum,n)=>sum+n,0)!==criteria.players)result.structural.push(`block_${i+1}:players`)});
 const rule=ageRule(criteria.age);
 const checked=block=>block.phase==='Pause'||blockHasContent(block);
 const complete=plan.blocks.filter(block=>block.phase!=='Pause').every(blockHasContent);
 plan.blocks.forEach((block,i)=>{
  if(!checked(block))return;
  for(const code of blockRuleIssues(block,rule))result.warnings.push(`block_${i+1}:${code}`);
  if(block.phase!=='Pause'){
   if(!block.intensity)result.warnings.push(`block_${i+1}:intensity`);
   if(typeof block.workRest!=='string'||block.workRest.trim().length<3)result.warnings.push(`block_${i+1}:recovery`);
   if(!Number.isInteger(block.netPlayingMinutes)||block.netPlayingMinutes<0||block.netPlayingMinutes>block.minutes)result.warnings.push(`block_${i+1}:net_play`);
  }
 });
 if(complete){
  const totalNet=plan.blocks.reduce((sum,block)=>sum+(Number.isInteger(block.netPlayingMinutes)?block.netPlayingMinutes:0),0);
  if(totalNet<netPlayTarget(criteria.age,criteria.minutes))result.warnings.push('net_play_time');
  if(!plan.blocks.some(block=>block.phase==='Spielform'&&Number.isInteger(block.netPlayingMinutes)&&block.netPlayingMinutes>0))result.warnings.push('game_block');
 }
 // Lernziel, Erfolgskriterium, Progression, Torwartrolle und Puffer warnen nur;
 // Altpläne ohne diese Felder bleiben speicherbar und werden nicht hart abgelehnt.
 for(const code of planQualityIssues(plan,criteria)){
  const match=/^block_(\d+):/.exec(code);
  if(match){if(checked(plan.blocks[Number(match[1])-1]))result.warnings.push(code)}
  else if(complete)result.warnings.push(code);
 }
 result.warnings=[...new Set(result.warnings)];
 return result;
}

// Kopiert einen Block direkt dahinter. Die Gesamtdauer bleibt gleich: Die
// Kopie nimmt ihre Minuten von den anderen Blöcken, notfalls wird sie selbst
// kürzer, damit kein Block unter eine Minute fällt.
export function duplicateBlock(blocks,index){
 if(!Array.isArray(blocks)||index<0||index>=blocks.length)return blocks;
 const copy=structuredClone(blocks[index]);
 const next=[...blocks.slice(0,index+1),copy,...blocks.slice(index+1)];
 let need=copy.minutes;
 for(let i=0;i<next.length;i++){
  if(i===index+1)continue;
  if(need<=0)break;
  const take=Math.min(need,next[i].minutes-1);
  if(take>0){next[i].minutes-=take;need-=take}
 }
 if(need>0)copy.minutes=Math.max(1,copy.minutes-need);
 return next;
}

// Entfernt einen Block und überträgt seine Minuten auf den längsten verbleibenden.
export function removeBlock(blocks,index){
 if(!Array.isArray(blocks)||blocks.length<=2||index<0||index>=blocks.length)return blocks;
 const minutes=blocks[index].minutes;
 const next=blocks.filter((_,i)=>i!==index).map(block=>({...block}));
 let receiver=0;
 for(let i=1;i<next.length;i++)if(next[i].minutes>next[receiver].minutes)receiver=i;
 next[receiver].minutes+=minutes;
 return next;
}
