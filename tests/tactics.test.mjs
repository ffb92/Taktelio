import test from 'node:test';
import assert from 'node:assert/strict';
import {TACTIC_FORMATIONS,TACTIC_MESSAGES,formationPositions,formationDiagram,withFormation,normalizeSlots,normalizeBoardInput,normalizeLineupInput} from '../shared/tactics.mjs';

test('jede Formation hat elf verschiedene ganzzahlige Positionen im Feld',()=>{
  for(const f of TACTIC_FORMATIONS){
    const p=formationPositions(f);
    assert.equal(p.length,11);
    for(const s of p){assert.ok(Number.isInteger(s.x)&&s.x>=0&&s.x<=100);assert.ok(Number.isInteger(s.y)&&s.y>=0&&s.y<=100);}
    assert.equal(new Set(p.map(s=>s.x+':'+s.y)).size,11);
  }
  assert.deepEqual(formationPositions('4-4-4'),formationPositions('4-4-2'));
});

test('unbekannte Formation mit Prototyp-Namen faellt auf 4-4-2 zurueck',()=>{
  for(const bad of ['toString','constructor','__proto__','hasOwnProperty']){
    assert.deepEqual(formationPositions(bad),formationPositions('4-4-2'));
    const d=formationDiagram(bad);
    assert.equal(d.objects.length,11);
    assert.deepEqual(d.objects.map(o=>({x:o.x,y:o.y})),formationPositions('4-4-2'));
    const next=withFormation(bad,[]);
    assert.deepEqual(next.map(s=>({x:s.x,y:s.y})),formationPositions('4-4-2'));
  }
});

test('formationDiagram liefert elf Spieler mit Nummern 1 bis 11 und keine Pfeile',()=>{
  const d=formationDiagram('4-3-3');
  assert.equal(d.objects.length,11);
  assert.deepEqual(d.objects.map(o=>o.label),['1','2','3','4','5','6','7','8','9','10','11']);
  assert.ok(d.objects.every(o=>o.kind==='player'&&o.team===1));
  assert.equal(d.arrows.length,0);
});

test('withFormation verschiebt Plaetze und behaelt Bezeichnungen',()=>{
  const slots=formationPositions('4-4-2').map((p,i)=>({...p,label:i===0?'Max':''}));
  const next=withFormation('3-5-2',slots);
  assert.equal(next.length,11);
  assert.equal(next[0].label,'Max');
  assert.deepEqual(next.map(s=>({x:s.x,y:s.y})),formationPositions('3-5-2'));
});

test('normalizeSlots liefert auch bei kaputten Daten elf gueltige Plaetze',()=>{
  for(const bad of [null,'x',[],{},{x:1},[{x:999,y:-5,label:123}]]){
    const slots=normalizeSlots(bad);
    assert.equal(slots.length,11);
    assert.ok(slots.every(s=>Number.isInteger(s.x)&&s.x>=0&&s.x<=100&&Number.isInteger(s.y)&&s.y>=0&&s.y<=100));
    assert.ok(slots.every(s=>typeof s.label==='string'&&s.label.length<=20));
  }
});

test('normalizeBoardInput prueft Name, Formation, Mannschaft und Zeichnung',()=>{
  const ok=normalizeBoardInput({name:'  Spielzug A  ',formation:'4-4-2',teamId:null,diagram:{objects:[{x:10,y:20,label:'A',kind:'player',team:1}],arrows:[]}});
  assert.equal(ok.ok,true);
  assert.equal(ok.value.name,'Spielzug A');
  assert.equal(ok.value.teamId,null);
  assert.equal(ok.value.diagram.objects.length,1);
  assert.deepEqual(normalizeBoardInput({name:'   ',formation:'4-4-2',diagram:{}}),{ok:false,error:TACTIC_MESSAGES.name});
  assert.deepEqual(normalizeBoardInput({name:'X'.repeat(81),formation:'4-4-2',diagram:{}}),{ok:false,error:TACTIC_MESSAGES.name});
  assert.deepEqual(normalizeBoardInput({name:'X',formation:'5-5-5',diagram:{}}),{ok:false,error:TACTIC_MESSAGES.formation});
  assert.deepEqual(normalizeBoardInput({name:'X',formation:'4-4-2',diagram:null}),{ok:false,error:TACTIC_MESSAGES.diagram});
  assert.deepEqual(normalizeBoardInput({name:'X',formation:'4-4-2',teamId:'nope',diagram:{}}),{ok:false,error:TACTIC_MESSAGES.team});
  assert.deepEqual(normalizeBoardInput(null),{ok:false,error:TACTIC_MESSAGES.name});
});

test('normalizeLineupInput verlangt genau elf Plaetze und kuerzt Bezeichnungen',()=>{
  const slots=Array.from({length:11},(_,i)=>({x:10+i,y:20,label:'A'.repeat(30)}));
  const ok=normalizeLineupInput({name:'Startelf',formation:'4-4-2',teamId:'',slots});
  assert.equal(ok.ok,true);
  assert.equal(ok.value.teamId,null);
  assert.equal(ok.value.slots.length,11);
  assert.equal(ok.value.slots[0].label.length,20);
  assert.deepEqual(normalizeLineupInput({name:'Startelf',formation:'4-4-2',slots:slots.slice(0,10)}),{ok:false,error:TACTIC_MESSAGES.slots});
  assert.deepEqual(normalizeLineupInput({name:'Startelf',formation:'4-4-2',slots:'x'}),{ok:false,error:TACTIC_MESSAGES.slots});
});
