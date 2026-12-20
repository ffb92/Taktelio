// Qualitätsregeln für Trainingspläne: Lernziel, Erfolgskriterium, methodische
// Progression, Torwartrolle und Zeitpuffer (docs/planfelder-spezifikation.md).
// Jede Regel ist eine reine Funktion, damit Server (planIssues, harte Fehler für
// frische KI-Ausgaben) und Editor (planProblems, nur Warnungen für gespeicherte
// Pläne inklusive Altplänen) dieselben Maßstäbe nutzen.
import {progressionTypes,goalkeeperRoles} from './training-plan.mjs';
import {netPlayTarget} from './age-rules.mjs';

export const MIN_LEARNING_GOAL=5;
export const MIN_SUCCESS_CRITERIA=12;
export const MIN_PROGRESSION_NOTE=10;
export const MIN_GOALKEEPER_NOTE=8;
// Puffer ist Teil der Blockzeit `minutes` (kein Zusatz). Toleranz: höchstens ein
// Viertel der Blockzeit je Block, insgesamt 8 bis 25 % der Gesamtzeit
// (auf-/abgerundet auf ganze Minuten); ab 10 Minuten Blockzeit mindestens 1 Minute.
export const BUFFER_BLOCK_RATIO=0.25;
export const BUFFER_SESSION_MIN_RATIO=0.08;
export const BUFFER_SESSION_MAX_RATIO=0.25;
export const BUFFER_MIN_BLOCK_MINUTES=10;
// Kleine, bewusst endliche Floskel-Liste (normalisiert, Kleinschreibung). Ein
// Erfolgskriterium mit einer dieser Phrasen ist kein beobachtbares Kriterium.
export const FLAKOES=[
 'verbesserung der technik',
 'technik verbessern',
 'spielverständnis verbessern',
 'besseres zusammenspiel',
 'besser zusammenspielen',
 'gutes passspiel',
 'richtig passen',
 'sicher stehen',
 'motivation steigern',
];
export const PROGRESSION_RANK=Object.fromEntries(progressionTypes.map((type,index)=>[type,index]));
export const PROGRESSION_LABELS={einstieg:'Einstieg',isoliert:'Isoliert',spielform:'Spielform',spiel:'Spiel',abschluss:'Abschluss'};
export const GOALKEEPER_LABELS={eigene_torwartuebung:'Eigene Torwartübung',integriert_aktiv:'Integriert, aktiv',integriert_passiv:'Integriert, passiv',nicht_beteiligt:'Nicht beteiligt'};

const isWorking=block=>!!block&&typeof block==='object'&&block.phase!=='Pause';
const clean=value=>typeof value==='string'?value.trim().replace(/\s+/g,' '):'';
const workingBlocks=plan=>(Array.isArray(plan?.blocks)?plan.blocks:[]).filter(isWorking);

export function placeholderPhrase(text){
 const normalized=clean(text).toLowerCase();
 return FLAKOES.find(phrase=>normalized.includes(phrase))||null;
}

// --- Regeln je Block (Nicht-Pause-Blöcke) --------------------------------
export function learningGoalIssue(block){
 return isWorking(block)&&clean(block.learningGoal).length<MIN_LEARNING_GOAL?'learning_goal':null;
}

export function successCriteriaProblem(block){
 if(!isWorking(block))return null;
 const value=clean(block.successCriteria);
 if(!value)return 'missing';
 if(value.length<MIN_SUCCESS_CRITERIA)return 'short';
 if(placeholderPhrase(value))return 'placeholder';
 if(!/\d/.test(value))return 'no_digit';
 return null;
}
export function successCriteriaIssue(block){
 return successCriteriaProblem(block)?'success_criteria':null;
}

export function progressionTypeIssue(block){
 return isWorking(block)&&!progressionTypes.includes(block.progressionType)?'progression_type':null;
}
export function progressionNoteIssue(block){
 return isWorking(block)&&clean(block.progressionNote).length<MIN_PROGRESSION_NOTE?'progression_note':null;
}

export function goalkeeperRoleIssue(block){
 return isWorking(block)&&!goalkeeperRoles.includes(block.goalkeeperRole)?'goalkeeper_role':null;
}
export function goalkeeperNoteIssue(block){
 return isWorking(block)&&clean(block.goalkeeperNote).length<MIN_GOALKEEPER_NOTE?'goalkeeper_note':null;
}
export function goalkeeperGameIssue(block){
 if(!isWorking(block))return null;
 const game=block.phase==='Spielform'||block.progressionType==='spiel';
 return game&&!['integriert_aktiv','integriert_passiv'].includes(block.goalkeeperRole)?'goalkeeper_game':null;
}

export function bufferProblem(block){
 if(!block||typeof block!=='object')return null;
 if(block.phase==='Pause'){
  if(block.bufferMinutes===undefined)return null;
  return block.bufferMinutes===0?null:'pause';
 }
 if(block.bufferMinutes===undefined)return 'missing';
 const value=block.bufferMinutes;
 if(!Number.isInteger(value))return 'not_integer';
 if(value<0)return 'negative';
 if(value>block.minutes)return 'over_block';
 if(value>Math.floor(BUFFER_BLOCK_RATIO*block.minutes))return 'over_quarter';
 if(block.minutes>=BUFFER_MIN_BLOCK_MINUTES&&value<1)return 'under_min';
 return null;
}
export function bufferIssue(block){return bufferProblem(block)?'buffer':null}

// Deterministischer Puffer je Block: 15 % gerundet, ab 10 Minuten mindestens 1,
// höchstens ein Viertel der Blockzeit, ganzzahlig. Pausen (0 Minuten) haben 0.
export function bufferForBlock(minutes){
 if(!Number.isInteger(minutes)||minutes<=0)return 0;
 const target=Math.round(0.15*minutes),max=Math.floor(BUFFER_BLOCK_RATIO*minutes);
 return Math.max(minutes>=BUFFER_MIN_BLOCK_MINUTES?1:0,Math.min(max,target));
}

export function netPlayBufferIssue(block){
 if(!isWorking(block))return null;
 const {netPlayingMinutes,minutes,bufferMinutes}=block;
 if(!Number.isInteger(netPlayingMinutes)||netPlayingMinutes<0||!Number.isInteger(bufferMinutes)||bufferMinutes<0)return null;
 return netPlayingMinutes+bufferMinutes>minutes?'net_play':null;
}

// --- Regeln über die ganze Einheit ---------------------------------------
export function progressionVarietyIssue(plan){
 const types=new Set(workingBlocks(plan).map(block=>block.progressionType).filter(type=>progressionTypes.includes(type)));
 return types.size<2?'progression_variety':null;
}

export function progressionOrderViolations(plan){
 const violations=[];
 let previous=null;
 (Array.isArray(plan?.blocks)?plan.blocks:[]).forEach((block,index)=>{
  if(!isWorking(block)||!progressionTypes.includes(block.progressionType))return;
  const rank=PROGRESSION_RANK[block.progressionType];
  if(previous&&rank<previous.rank)violations.push({index,type:block.progressionType,previousIndex:previous.index,previousType:previous.type});
  previous={index,type:block.progressionType,rank};
 });
 return violations;
}
export function progressionOrderIssue(plan){
 return progressionOrderViolations(plan).length?'progression_order':null;
}

export function goalkeeperSessionIssue(plan){
 const involved=workingBlocks(plan).some(block=>goalkeeperRoles.includes(block.goalkeeperRole)&&block.goalkeeperRole!=='nicht_beteiligt');
 return involved?null:'goalkeeper_session';
}

export function bufferSessionBounds(totalMinutes){
 if(!Number.isInteger(totalMinutes)||totalMinutes<=0)return {min:0,max:0};
 return {min:Math.ceil(BUFFER_SESSION_MIN_RATIO*totalMinutes),max:Math.floor(BUFFER_SESSION_MAX_RATIO*totalMinutes)};
}
export function bufferTotal(plan){
 return (Array.isArray(plan?.blocks)?plan.blocks:[]).reduce((sum,block)=>sum+(Number.isInteger(block?.bufferMinutes)?block.bufferMinutes:0),0);
}
// Nettospielzeit: mindestens das Altersziel, höchstens das 1,5-Fache des Ziels
// und nie mehr als 70 % der Gesamtdauer. Die übrige Zeit ist für Ansage,
// Demonstration und Umbau gedacht, nicht zum Auffüllen mit Spielzeit.
export const NET_PLAY_UPPER_FACTOR=1.5;
export const NET_PLAY_MAX_RATIO=0.7;
export function netPlayBounds(criteria){
 if(!criteria||typeof criteria!=='object'||!Number.isInteger(criteria.minutes)||criteria.minutes<=0)return null;
 const target=netPlayTarget(criteria.age,criteria.minutes);
 if(!target)return null;
 return {min:target,max:Math.max(target,Math.min(Math.ceil(target*NET_PLAY_UPPER_FACTOR),Math.floor(NET_PLAY_MAX_RATIO*criteria.minutes)))};
}
export function netPlayTotal(plan){
 return (Array.isArray(plan?.blocks)?plan.blocks:[]).reduce((sum,block)=>sum+(Number.isInteger(block?.netPlayingMinutes)?block.netPlayingMinutes:0),0);
}
export function netPlayCeilingIssue(plan,criteria){
 const bounds=netPlayBounds(criteria);
 return bounds&&netPlayTotal(plan)>bounds.max?'net_play_max':null;
}

export function bufferSessionIssue(plan,criteria){
 if(!criteria||!Number.isInteger(criteria.minutes)||criteria.minutes<=0)return null;
 const total=bufferTotal(plan),{min,max}=bufferSessionBounds(criteria.minutes);
 return total<min||total>max?'buffer_session':null;
}

// --- Zusammengesetzte Prüfung --------------------------------------------
export function blockQualityIssues(block){
 if(!block||typeof block!=='object')return [];
 const issues=[];
 if(block.phase==='Pause'){
  if(bufferIssue(block))issues.push('buffer');
  return issues;
 }
 for(const code of [
  learningGoalIssue(block),
  successCriteriaIssue(block),
  progressionTypeIssue(block),
  progressionNoteIssue(block),
  goalkeeperRoleIssue(block),
  goalkeeperNoteIssue(block),
  goalkeeperGameIssue(block),
  bufferIssue(block),
  netPlayBufferIssue(block),
 ])if(code)issues.push(code);
 return issues;
}

export function planQualityIssues(plan,criteria){
 const issues=[];
 if(!plan||!Array.isArray(plan.blocks))return issues;
 plan.blocks.forEach((block,index)=>{
  for(const code of blockQualityIssues(block))issues.push(`block_${index+1}:${code}`);
 });
 for(const code of [
  progressionVarietyIssue(plan),
  progressionOrderIssue(plan),
  goalkeeperSessionIssue(plan),
  bufferSessionIssue(plan,criteria),
  netPlayCeilingIssue(plan,criteria),
 ])if(code)issues.push(code);
 return issues;
}

// --- Verständliche deutsche Meldungen ------------------------------------
function successCriteriaMessage(problem,block,n){
 if(problem==='missing')return `Block ${n} hat kein Erfolgskriterium. Beschreibe beobachtbar, woran du während des Blocks erkennst, dass das Lernziel erreicht ist.`;
 if(problem==='short')return `Block ${n}: Das Erfolgskriterium ist zu kurz und nicht beobachtbar. Nenne eine messbare Angabe mit Zahl, z. B. „8 von 10 Pässen über 15 m in 4 Minuten“.`;
 if(problem==='placeholder')return `Block ${n}: Das Erfolgskriterium ist eine Floskel („${placeholderPhrase(block.successCriteria)}“). Nenne stattdessen eine beobachtbare Angabe mit Zahl, z. B. „6 von 8 Pässen über 8 m“.`;
 return `Block ${n}: Das Erfolgskriterium enthält keine Zahl und ist damit nicht messbar. Ergänze z. B. „8 von 10 Pässen über 15 m in 4 Minuten“.`;
}

function bufferMessage(problem,block,n){
 const minutes=block?.minutes,buffer=block?.bufferMinutes;
 if(problem==='missing')return `Block ${n} hat keinen Zeitpuffer. Plane bufferMinutes ein, Richtwert 15 % der Blockzeit (ab 10 Minuten mindestens 1 Minute).`;
 if(problem==='not_integer')return `Block ${n}: Der Zeitpuffer (bufferMinutes) muss eine ganze Zahl in Minuten sein.`;
 if(problem==='negative')return `Block ${n}: Der Zeitpuffer darf nicht negativ sein.`;
 if(problem==='over_block')return `Block ${n}: Der Zeitpuffer (${buffer} Min.) ist länger als der Block (${minutes} Min.).`;
 if(problem==='over_quarter')return `Block ${n}: Der Zeitpuffer (${buffer} Min.) ist zu groß; höchstens ein Viertel der Blockzeit (${Math.floor(BUFFER_BLOCK_RATIO*minutes)} Min. bei ${minutes} Min.).`;
 if(problem==='under_min')return `Block ${n}: Bei ${minutes} Minuten Blockzeit sind mindestens 1 Minute Zeitpuffer vorgesehen (Richtwert 15 %).`;
 if(problem==='pause')return `Block ${n} ist eine Pause. Pausenblöcke haben bufferMinutes 0.`;
 return `Block ${n}: Der Zeitpuffer passt nicht zur Blockzeit.`;
}

export function blockQualityMessages(block,index){
 const n=index+1,messages=[];
 for(const code of blockQualityIssues(block)){
  if(code==='learning_goal')messages.push(`Block ${n} hat kein Lernziel. Beschreibe in einem Satz, was die Spieler nach dem Block können sollen.`);
  else if(code==='success_criteria')messages.push(successCriteriaMessage(successCriteriaProblem(block),block,n));
  else if(code==='progression_type')messages.push(`Block ${n} hat keinen gültigen Progressionstyp. Erlaubt sind: ${progressionTypes.join(', ')}.`);
  else if(code==='progression_note')messages.push(`Block ${n}: Die Progressionsnotiz fehlt oder ist zu kurz (mindestens ${MIN_PROGRESSION_NOTE} Zeichen). Beschreibe, wie sich dieser Block gegenüber dem vorherigen steigert.`);
  else if(code==='goalkeeper_role')messages.push(`Block ${n} hat keine gültige Torwartrolle. Erlaubt sind: ${goalkeeperRoles.join(', ')}.`);
  else if(code==='goalkeeper_note')messages.push(`Block ${n}: Die Torwartaufgabe fehlt oder ist zu kurz (mindestens ${MIN_GOALKEEPER_NOTE} Zeichen). Beschreibe konkret, was der Torwart in diesem Block macht.`);
  else if(code==='goalkeeper_game')messages.push(`Block ${n} ist eine Spielform ohne Torwart. Beteilige den Torwart aktiv oder passiv (integriert_aktiv oder integriert_passiv).`);
  else if(code==='buffer')messages.push(bufferMessage(bufferProblem(block),block,n));
  else if(code==='net_play')messages.push(`Block ${n}: Spielzeit (${block.netPlayingMinutes} Min.) plus Puffer (${block.bufferMinutes} Min.) überschreiten die Blockdauer (${block.minutes} Min.). minutes enthält den Puffer bereits; kürze Spielzeit oder Puffer.`);
 }
 return messages;
}

export function planQualityMessages(plan,criteria){
 const messages=[];
 if(!plan||!Array.isArray(plan.blocks))return messages;
 plan.blocks.forEach((block,index)=>{messages.push(...blockQualityMessages(block,index))});
 if(progressionVarietyIssue(plan)){
  const blocks=workingBlocks(plan);
  const types=[...new Set(blocks.map(block=>block.progressionType).filter(type=>progressionTypes.includes(type)))];
  messages.push(types.length
   ?`Alle ${blocks.length} Trainingsblöcke haben denselben Progressionstyp („${types[0]}“). Plane mindestens zwei verschiedene Stufen, z. B. isoliert → spielform.`
   :`Kein Block hat einen gültigen Progressionstyp. Plane mindestens zwei verschiedene Stufen, z. B. einstieg → isoliert → spielform.`);
 }
 const order=progressionOrderViolations(plan)[0];
 if(order)messages.push(`Block ${order.index+1} (${order.type}) fällt methodisch hinter Block ${order.previousIndex+1} (${order.previousType}) zurück. Die Rangfolge einstieg → isoliert → spielform → spiel → abschluss soll nicht sinken.`);
 if(goalkeeperSessionIssue(plan))messages.push('Kein Block bezieht den Torwart ein. Mindestens ein Block braucht eine Torwartrolle außer „nicht_beteiligt“ (integriert_aktiv, integriert_passiv oder eigene_torwartuebung).');
 if(criteria&&bufferSessionIssue(plan,criteria)){
  const total=bufferTotal(plan),{min,max}=bufferSessionBounds(criteria.minutes);
  messages.push(`Der Zeitpuffer im Plan beträgt ${total} Minuten; vorgesehen sind ${min} bis ${max} Minuten (8–25 % von ${criteria.minutes} Minuten). ${total<min?`Plane mindestens ${min} Minuten Puffer ein (Richtwert 15 %).`:`Plane höchstens ${max} Minuten Puffer ein.`}`);
 }
 if(criteria&&netPlayCeilingIssue(plan,criteria)){
  const bounds=netPlayBounds(criteria),total=netPlayTotal(plan);
  messages.push(`Nettospielzeit im Plan: ${total} Minuten. Vorgesehen sind ${bounds.min} bis ${bounds.max} Minuten (mindestens das Altersziel, höchstens das 1,5-Fache und nie mehr als 70 % der Gesamtdauer). Kürze die netPlayingMinutes; die freie Zeit ist für Ansage, Demonstration und Umbau gedacht.`);
 }
 return messages;
}

// Kurze Beschriftungen für die Warnliste im Editor (planProblems).
export const BLOCK_QUALITY_LABELS={
 learning_goal:'Lernziel fehlt oder ist zu kurz',
 success_criteria:'Erfolgskriterium fehlt oder ist nicht beobachtbar (Zahl nötig, keine Floskel)',
 progression_type:'Progressionstyp fehlt oder ist ungültig',
 progression_note:'Progressionsnotiz fehlt oder ist zu kurz',
 goalkeeper_role:'Torwartrolle fehlt oder ist ungültig',
 goalkeeper_note:'Torwartaufgabe fehlt oder ist zu kurz',
 goalkeeper_game:'Spielform ohne eingebundenen Torwart',
 buffer:'Zeitpuffer fehlt oder ist zu groß',
 net_play:'Spielzeit plus Puffer passt nicht zur Blockdauer',
};
export const PLAN_QUALITY_LABELS={
 progression_variety:'Alle Blöcke haben denselben Progressionstyp',
 progression_order:'Methodische Rangfolge fällt zurück',
 goalkeeper_session:'Kein Block bezieht den Torwart ein',
 buffer_session:'Gesamtpuffer außerhalb von 8–25 % der Trainingszeit',
 net_play_max:'Nettospielzeit zu hoch (mehr als das 1,5-Fache des Ziels)',
};
