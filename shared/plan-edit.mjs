// Bearbeitung einer Trainingseinheit ohne KI: Ausgleich der Summen, Aufbau
// aus dem Nichts und Prüfung ohne Server.
//
// Die Regeln stammen aus training-plan.mjs und age-rules.mjs, damit Editor und
// Server dieselben Maßstäbe haben.
import {matches,schema,validatePlan,validCriteria} from './training-plan.mjs';
import {ageRule,blockRuleIssues,netPlayTarget} from './age-rules.mjs';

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

function emptyBlock(phase,minutes,players,criteria){
 return {
  sourceExerciseId:'',title:phase,phase,minutes,groups:[players],
  organization:'',materials:criteria.material||'',fieldSize:criteria.space||'',
  steps:[''],coaching:[''],easier:'',harder:'',
  intensity:'mittel',workRest:'',netPlayingMinutes:0,
  diagram:{caption:'',objects:[],arrows:[]},
 };
}

// Leere Einheit mit drei Blöcken. Die Summen stimmen bereits, die Inhalte sind
// leer und müssen im Editor ergänzt werden; Speichern bleibt bis dahin gesperrt.
export function blankPlan(criteria){
 const first=Math.floor(criteria.minutes/3);
 const second=Math.floor(criteria.minutes/3);
 const parts=[first,second,criteria.minutes-first-second];
 return {
  criteria:{...criteria},
  mode:'new',
  mine:true,
  plan:{title:'Neue Einheit',summary:'Selbst geplant.',blocks:['Einstieg','Hauptteil','Abschluss'].map((phase,i)=>emptyBlock(phase,parts[i],criteria.players,criteria))},
 };
}

// Fehlende Pflichtfelder eines Blocks, deutsch benannt.
export function missingBlockFields(block){
 if(!block||typeof block!=='object')return ['Block'];
 const missing=[];
 const text=(value)=>typeof value==='string'&&value.trim().length>0;
 if(!text(block.title))missing.push('Titel');
 if(!text(block.organization))missing.push('Aufbau');
 if(!text(block.materials))missing.push('Material');
 if(!text(block.fieldSize))missing.push('Fläche');
 if(!text(block.easier))missing.push('Leichter');
 if(!text(block.harder))missing.push('Schwerer');
 if(!Array.isArray(block.steps)||!block.steps.length||block.steps.some(step=>!text(step)))missing.push('Ablauf');
 if(!Array.isArray(block.coaching)||!block.coaching.length||block.coaching.some(point=>!text(point)))missing.push('Coaching');
 if(!text(block.diagram?.caption))missing.push('Bildunterschrift');
 return missing;
}

// Struktur blockiert das Speichern, Altersregeln erscheinen nur als Hinweis.
export function planProblems(record){
 const result={structural:[],warnings:[]};
 if(!record||!record.plan||!record.criteria)return result;
 const plan=record.plan,criteria=record.criteria;
 if(!validCriteria(criteria))result.structural.push('criteria');
 if(!matches(plan,schema)){result.structural.push('schema');return result}
 if(plan.blocks.reduce((sum,block)=>sum+block.minutes,0)!==criteria.minutes)result.structural.push('duration');
 plan.blocks.forEach((block,i)=>{if(block.groups.reduce((sum,n)=>sum+n,0)!==criteria.players)result.structural.push(`block_${i+1}:players`)});
 const rule=ageRule(criteria.age);
 plan.blocks.forEach((block,i)=>{
  for(const code of blockRuleIssues(block,rule))result.warnings.push(`block_${i+1}:${code}`);
  if(block.phase!=='Pause'){
   if(!block.intensity)result.warnings.push(`block_${i+1}:intensity`);
   if(typeof block.workRest!=='string'||block.workRest.trim().length<3)result.warnings.push(`block_${i+1}:recovery`);
   if(!Number.isInteger(block.netPlayingMinutes)||block.netPlayingMinutes<0||block.netPlayingMinutes>block.minutes)result.warnings.push(`block_${i+1}:net_play`);
  }
 });
 const totalNet=plan.blocks.reduce((sum,block)=>sum+(Number.isInteger(block.netPlayingMinutes)?block.netPlayingMinutes:0),0);
 if(totalNet<netPlayTarget(criteria.age,criteria.minutes))result.warnings.push('net_play_time');
 if(!plan.blocks.some(block=>block.phase==='Spielform'&&Number.isInteger(block.netPlayingMinutes)&&block.netPlayingMinutes>0))result.warnings.push('game_block');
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
