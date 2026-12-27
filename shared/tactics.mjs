// Gemeinsame Regeln für Taktikbretter und Aufstellungen.
// Formationen, Feldpositionen und Eingabeprüfung liegen hier an einer Stelle;
// Client und Server nutzen dieselben Grenzen.
import {normalizeDiagram} from './diagram-edit.mjs';
import {isUuid} from './events.mjs';

export const TACTIC_FORMATIONS=['4-4-2','4-3-3','3-5-2','4-2-3-1'];
export const TACTIC_NAME_MAX=80;
export const LINEUP_SLOTS=11;
export const SLOT_LABEL_MAX=20;

export const TACTIC_MESSAGES={
 name:'Bitte einen Namen mit höchstens 80 Zeichen angeben.',
 formation:'Bitte eine Formation wählen.',
 team:'Ungültige Mannschaft.',
 diagram:'Die Zeichnung fehlt.',
 slots:'Die Aufstellung braucht genau 11 Plätze.',
};

// Je Formation elf Positionen in 0–100: erst Torwart links, dann Abwehr,
// Mittelfeld und Angriff nach rechts. Koordinaten frei gewählt, aber je
// Formation elf verschiedene ganzzahlige Punkte.
const FORMATIONS={
 '4-4-2':[
  {x:8,y:50},
  {x:24,y:20},{x:24,y:38},{x:24,y:62},{x:24,y:80},
  {x:48,y:16},{x:48,y:38},{x:48,y:62},{x:48,y:84},
  {x:74,y:35},{x:74,y:65},
 ],
 '4-3-3':[
  {x:8,y:50},
  {x:24,y:20},{x:24,y:38},{x:24,y:62},{x:24,y:80},
  {x:48,y:28},{x:48,y:50},{x:48,y:72},
  {x:74,y:20},{x:74,y:50},{x:74,y:80},
 ],
 '3-5-2':[
  {x:8,y:50},
  {x:24,y:28},{x:24,y:50},{x:24,y:72},
  {x:48,y:16},{x:48,y:34},{x:48,y:50},{x:48,y:66},{x:48,y:84},
  {x:74,y:38},{x:74,y:62},
 ],
 '4-2-3-1':[
  {x:8,y:50},
  {x:24,y:20},{x:24,y:38},{x:24,y:62},{x:24,y:80},
  {x:44,y:38},{x:44,y:62},
  {x:64,y:22},{x:64,y:50},{x:64,y:78},
  {x:82,y:50},
 ],
};
const FALLBACK_FORMATION='4-4-2';

const clamp=value=>Math.max(0,Math.min(100,Math.round(Number(value)||0)));
const labelOf=value=>typeof value==='string'?value.slice(0,SLOT_LABEL_MAX):'';

// Nur eigene Schlüssel zählen: Namen wie 'toString' oder 'constructor' liegen
// auf dem Prototyp und dürfen nicht als Formation durchrutschen.
const hasFormation=value=>Object.hasOwn(FORMATIONS,value);

// Unbekannte Formationen fallen auf 4-4-2 zurück, damit kaputte Daten aus der
// Datenbank die Oberfläche nicht stürzen.
export function formationPositions(formation){
 const source=hasFormation(formation)?FORMATIONS[formation]:FORMATIONS[FALLBACK_FORMATION];
 return source.map(position=>({x:position.x,y:position.y}));
}

// Bretter starten mit der gewählten Formation als Zeichnung: elf Spieler in
// Team 1, Nummern 1 bis 11, keine Pfeile.
export function formationDiagram(formation){
 const key=hasFormation(formation)?formation:FALLBACK_FORMATION;
 const objects=formationPositions(key).map((position,index)=>({
  x:position.x,y:position.y,label:String(index+1),kind:'player',team:1,
 }));
 return normalizeDiagram({caption:`Formation ${key}`,objects,arrows:[]});
}

// Formationswechsel: Plätze bekommen neue Koordinaten, Bezeichnungen bleiben
// an ihrem Platz und werden nur gekürzt, wenn sie länger als 20 Zeichen sind.
export function withFormation(formation,slots){
 const positions=formationPositions(formation);
 const source=Array.isArray(slots)?slots:[];
 return positions.map((position,index)=>({
  x:position.x,y:position.y,label:labelOf(source[index]?.label),
 }));
}

// Immer elf gültige Plätze; fehlende oder kaputte Plätze kommen aus 4-4-2.
export function normalizeSlots(slots){
 const fallback=formationPositions(FALLBACK_FORMATION);
 const source=Array.isArray(slots)?slots:[];
 return Array.from({length:LINEUP_SLOTS},(_,index)=>{
  const slot=source[index];
  if(slot&&typeof slot==='object'&&!Array.isArray(slot)){
   return {x:clamp(slot.x),y:clamp(slot.y),label:labelOf(slot.label)};
  }
  return {x:fallback[index].x,y:fallback[index].y,label:''};
 });
}

function validName(value){
 if(typeof value!=='string')return null;
 const name=value.trim();
 return name.length>=1&&name.length<=TACTIC_NAME_MAX?name:null;
}

function validFormation(value){
 return TACTIC_FORMATIONS.includes(value)?value:null;
}

function validTeamId(value){
 if(value===null||value===undefined||value==='')return {ok:true,teamId:null};
 if(isUuid(value))return {ok:true,teamId:value};
 return {ok:false};
}

// Prüfreihenfolge: Name, Formation, Mannschaft, Zeichnung.
export function normalizeBoardInput(value){
 if(!value||typeof value!=='object'||Array.isArray(value))return {ok:false,error:TACTIC_MESSAGES.name};
 const name=validName(value.name);
 if(!name)return {ok:false,error:TACTIC_MESSAGES.name};
 const formation=validFormation(value.formation);
 if(!formation)return {ok:false,error:TACTIC_MESSAGES.formation};
 const team=validTeamId(value.teamId);
 if(!team.ok)return {ok:false,error:TACTIC_MESSAGES.team};
 if(!value.diagram||typeof value.diagram!=='object'||Array.isArray(value.diagram))return {ok:false,error:TACTIC_MESSAGES.diagram};
 return {ok:true,value:{name,teamId:team.teamId,formation,diagram:normalizeDiagram(value.diagram)}};
}

// Prüfreihenfolge: Name, Formation, Mannschaft, Plätze.
export function normalizeLineupInput(value){
 if(!value||typeof value!=='object'||Array.isArray(value))return {ok:false,error:TACTIC_MESSAGES.name};
 const name=validName(value.name);
 if(!name)return {ok:false,error:TACTIC_MESSAGES.name};
 const formation=validFormation(value.formation);
 if(!formation)return {ok:false,error:TACTIC_MESSAGES.formation};
 const team=validTeamId(value.teamId);
 if(!team.ok)return {ok:false,error:TACTIC_MESSAGES.team};
 if(!Array.isArray(value.slots)||value.slots.length!==LINEUP_SLOTS)return {ok:false,error:TACTIC_MESSAGES.slots};
 return {ok:true,value:{name,teamId:team.teamId,formation,slots:normalizeSlots(value.slots)}};
}
