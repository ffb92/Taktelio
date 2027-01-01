import {test} from 'node:test';
import assert from 'node:assert/strict';
import {
 COACH_MESSAGE_MAX,COACH_HISTORY_LIMIT,coachConversationTitle,isCoachUuid,validCoachMessage,
 normalizeCoachProposal,normalizeCoachFollowUps,parseCoachAnswer,validPlanChange,coachSuggestions,coachStarters,
} from '../shared/coach.mjs';

const PLAN_ID='11111111-1111-4111-8111-111111111111';
const TUESDAY='2027-01-05T16:30:00Z';

function block(phase,extra={}){
 return {
  sourceExerciseId:'',title:'Block',phase,minutes:30,groups:[12],
  organization:'Aufbau',materials:'Bälle',fieldSize:'Platz',
  steps:['Schritt'],coaching:['Punkt'],easier:'',harder:'',
  diagram:{caption:'',objects:[],arrows:[]},
  ...extra,
 };
}

function record(criteria={age:'U13',players:12,minutes:60,goal:'Pässe',material:'Bälle',space:'Platz',notes:''},blocks){
 return {
  criteria:{...criteria},
  mode:'hybrid',
  plan:{title:'T',summary:'S',blocks:blocks||[
   block('Hauptteil',{minutes:30,bufferMinutes:2,netPlayingMinutes:20}),
   block('Spielform',{minutes:30,bufferMinutes:2,netPlayingMinutes:20}),
  ]},
 };
}

test('Titel wird einzeilig, auf 60 Zeichen gekürzt und bleibt bei leerem Text neutral',()=>{
 assert.equal(COACH_MESSAGE_MAX,4000);
 assert.equal(COACH_HISTORY_LIMIT,20);
 const long='  Hallo   Welt   '+'a'.repeat(80)+'\nZweite Zeile';
 const title=coachConversationTitle(long);
 assert.equal(title.includes('\n'),false);
 assert.equal(title.length,60);
 assert.equal(title.endsWith('…'),true);
 assert.equal(title,'Hallo Welt '+'a'.repeat(48)+'…');
 assert.equal(coachConversationTitle('  Training   planen \nMehr dazu'),'Training planen');
 assert.equal(coachConversationTitle(''),'Neue Unterhaltung');
 assert.equal(coachConversationTitle('   \n\t '),'Neue Unterhaltung');
 assert.equal(coachConversationTitle(null),'Neue Unterhaltung');
});

test('Nachrichtenprüfung: getrimmt 1 bis 4000 Zeichen',()=>{
 assert.equal(validCoachMessage('Hallo'),true);
 assert.equal(validCoachMessage('  Hallo  '),true);
 assert.equal(validCoachMessage(''),false);
 assert.equal(validCoachMessage('   '),false);
 assert.equal(validCoachMessage('a'.repeat(4000)),true);
 assert.equal(validCoachMessage('a'.repeat(4001)),false);
 assert.equal(validCoachMessage(123),false);
 assert.equal(validCoachMessage(null),false);
});

test('UUID-Muster mit Version und Variante',()=>{
 assert.equal(isCoachUuid(crypto.randomUUID()),true);
 assert.equal(isCoachUuid(crypto.randomUUID().toUpperCase()),true);
 assert.equal(isCoachUuid(PLAN_ID),true);
 assert.equal(isCoachUuid('x'),false);
 assert.equal(isCoachUuid('11111111-1111-0111-8111-111111111111'),false);
 assert.equal(isCoachUuid('11111111-1111-4111-c111-111111111111'),false);
 assert.equal(isCoachUuid(null),false);
 assert.equal(isCoachUuid(42),false);
});

test('Planvorschlag wird normalisiert und nur mit gültigem Record angenommen',()=>{
 const source=record();
 const proposal=normalizeCoachProposal({kind:'plan',record:source,teamId:null,extra:'ignoriert'});
 assert.deepEqual(proposal,{kind:'plan',record:source,teamId:null});
 assert.equal('extra' in proposal,false);
 const withTeam=normalizeCoachProposal({kind:'plan',record:source,teamId:PLAN_ID});
 assert.equal(withTeam.teamId,PLAN_ID);
 assert.equal(normalizeCoachProposal({kind:'plan',record:source,teamId:'kein-uuid'}).teamId,null);
 assert.equal(normalizeCoachProposal({kind:'plan',record:record({age:'U13',players:2,minutes:60,goal:'Pässe',material:'Bälle',space:'Platz',notes:''})}),null);
 const wrongMode={...source,mode:'x'};
 assert.equal(normalizeCoachProposal({kind:'plan',record:wrongMode}),null);
 assert.equal(normalizeCoachProposal(null),null);
 assert.equal(normalizeCoachProposal({kind:'unbekannt'}),null);
});

test('Planänderungsvorschlag prüft Kennung, Änderungen und Record',()=>{
 const changes=[{blockIndex:0,field:'Titel',from:'A',to:'B'}];
 const result=normalizeCoachProposal({kind:'planChange',planId:PLAN_ID,changes,record:record(),extra:'weg'});
 assert.deepEqual(result,{kind:'planChange',planId:PLAN_ID,changes,record:record()});
 assert.equal(normalizeCoachProposal({kind:'planChange',planId:'x',changes,record:record()}),null);
 assert.equal(normalizeCoachProposal({kind:'planChange',planId:PLAN_ID,changes:[],record:record()}),null);
 assert.equal(normalizeCoachProposal({kind:'planChange',planId:PLAN_ID,changes:Array.from({length:13},()=>({blockIndex:0,field:'Titel',from:'A',to:'B'})),record:record()}),null);
 assert.equal(normalizeCoachProposal({kind:'planChange',planId:PLAN_ID,changes:[{blockIndex:-1,field:'Titel',from:'A',to:'B'}],record:record()}),null);
 assert.equal(normalizeCoachProposal({kind:'planChange',planId:PLAN_ID,changes:[{blockIndex:0,field:'x'.repeat(41),from:'A',to:'B'}],record:record()}),null);
 assert.equal(normalizeCoachProposal({kind:'planChange',planId:PLAN_ID,changes:[{blockIndex:0,field:'Titel',from:'x'.repeat(401),to:'B'}],record:record()}),null);
 assert.equal(normalizeCoachProposal({kind:'planChange',planId:PLAN_ID,changes,record:{...record(),mode:'x'}}),null);
});

test('Übungsvorschläge: höchstens fünf Kennungen, Muster geprüft, Duplikate entfernt, Notiz gekürzt',()=>{
 const ids=['tk-001','tk-002','tk-001','ex-abcdefabcdefabcdefabcdef'];
 const result=normalizeCoachProposal({kind:'exerciseSuggestions',exerciseIds:ids,note:'x'.repeat(400),extra:'weg'});
 assert.deepEqual(result,{kind:'exerciseSuggestions',exerciseIds:['tk-001','tk-002','ex-abcdefabcdefabcdefabcdef'],note:'x'.repeat(300)});
 assert.equal(normalizeCoachProposal({kind:'exerciseSuggestions',exerciseIds:['tk-001']}).note,'');
 assert.equal(normalizeCoachProposal({kind:'exerciseSuggestions',exerciseIds:['tk-001','tk-002','tk-003','tk-004','tk-005','tk-006']}),null);
 assert.equal(normalizeCoachProposal({kind:'exerciseSuggestions',exerciseIds:[]}),null);
 assert.equal(normalizeCoachProposal({kind:'exerciseSuggestions',exerciseIds:['abc-001']}),null);
});

test('Antwortparser liefert Text und nur gültigen Vorschlag',()=>{
 assert.deepEqual(parseCoachAnswer('{"reply":"Text","proposal":null}'),{reply:'Text',proposal:null,followUps:[]});
 const invalid='{"reply":"Text","proposal":'+JSON.stringify({kind:'plan',record:record({age:'U13',players:2,minutes:60,goal:'Pässe',material:'Bälle',space:'Platz',notes:''})})+' }';
 assert.deepEqual(parseCoachAnswer(invalid),{reply:'Text',proposal:null,followUps:[]});
 assert.deepEqual(parseCoachAnswer('Hallo'),{reply:'Hallo',proposal:null,followUps:[]});
 const valid='{"reply":"Hier ist ein Plan","proposal":'+JSON.stringify({kind:'plan',record:record(),teamId:null})+' }';
 const parsed=parseCoachAnswer(valid);
 assert.equal(parsed.reply,'Hier ist ein Plan');
 assert.equal(parsed.proposal.kind,'plan');
 assert.deepEqual(parsed.followUps,[]);
 assert.deepEqual(parseCoachAnswer('```json\n{"reply":"Text","proposal":null}\n```'),{reply:'Text',proposal:null,followUps:[]});
 assert.deepEqual(parseCoachAnswer(''),{reply:'',proposal:null,followUps:[]});
 const truncated='{"reply":"Hier ist der Plan","proposal":{"kind":"plan","record":{"criteria":{"age":"U17"';
 assert.deepEqual(parseCoachAnswer(truncated),{reply:'',proposal:null,followUps:[],broken:true});
 assert.deepEqual(parseCoachAnswer('```json\n'+truncated),{reply:'',proposal:null,followUps:[],broken:true});
 assert.deepEqual(parseCoachAnswer('{"reply":123}'),{reply:'',proposal:null,followUps:[],broken:true});
 assert.deepEqual(parseCoachAnswer('[kaputt'),{reply:'',proposal:null,followUps:[],broken:true});
 assert.deepEqual(parseCoachAnswer('Hallo {Welt'),{reply:'Hallo {Welt',proposal:null,followUps:[]});
});

test('Folge-Chips werden streng normalisiert',()=>{
 assert.deepEqual(normalizeCoachFollowUps(null),[]);
 assert.deepEqual(normalizeCoachFollowUps('Wer hat zugesagt?'),[]);
 assert.deepEqual(normalizeCoachFollowUps({0:'Wer hat zugesagt?'}),[]);
 assert.deepEqual(normalizeCoachFollowUps([]),[]);
 assert.deepEqual(normalizeCoachFollowUps(['  Wer hat zugesagt?  ','',123,null,'x'.repeat(81),'Wer hat zugesagt?']),['Wer hat zugesagt?']);
 assert.deepEqual(normalizeCoachFollowUps(['a','a','b']),['a','b']);
 assert.deepEqual(normalizeCoachFollowUps(['a','b','c','d']),['a','b','c']);
 assert.deepEqual(normalizeCoachFollowUps(['x'.repeat(80)]),['x'.repeat(80)]);
 assert.deepEqual(normalizeCoachFollowUps(['x'.repeat(81)]),[]);
});

test('Antwortparser liefert normalisierte Folge-Chips',()=>{
 const parsed=parseCoachAnswer(JSON.stringify({
  reply:'Ok',proposal:null,
  followUps:[' Wer hat zugesagt? ','',123,'x'.repeat(81),'Wer hat zugesagt?'],
 }));
 assert.deepEqual(parsed,{reply:'Ok',proposal:null,followUps:['Wer hat zugesagt?']});
 assert.deepEqual(parseCoachAnswer(JSON.stringify({reply:'Ok',proposal:null,followUps:['a','b','c','d']})).followUps,['a','b','c']);
 assert.deepEqual(parseCoachAnswer(JSON.stringify({reply:'Ok',proposal:null,followUps:'x'})).followUps,[]);
 assert.deepEqual(parseCoachAnswer(JSON.stringify({reply:'Ok',proposal:null})).followUps,[]);
 assert.deepEqual(parseCoachAnswer('Hallo').followUps,[]);
 assert.deepEqual(parseCoachAnswer('').followUps,[]);
});

test('Planänderung darf nur Inhalte ändern, nicht Vorgaben, Zeiten, Phasen oder Gruppen',()=>{
 const criteria={age:'U13',players:12,minutes:60,goal:'Passspiel',material:'',space:'',notes:''};
 const base=record(criteria);
 const changed=structuredClone(base);
 changed.plan.blocks[0].title='Neuer Titel';
 changed.plan.blocks[0].easier='Leichter';
 changed.plan.blocks[0].sourceExerciseId='tk-001';
 changed.plan.title='Anderer Titel';
 changed.plan.summary='Andere Zusammenfassung';
 assert.equal(validPlanChange(base,changed),true);
 assert.equal(validPlanChange(base,structuredClone(base)),true);

 const goal=structuredClone(base);
 goal.criteria.goal='Torschuss';
 assert.equal(validPlanChange(base,goal),false);

 const reordered=structuredClone(base);
 reordered.criteria={
  notes:criteria.notes,space:criteria.space,material:criteria.material,
  goal:criteria.goal,minutes:criteria.minutes,players:criteria.players,age:criteria.age,
 };
 assert.deepEqual(Object.keys(reordered.criteria),['notes','space','material','goal','minutes','players','age']);
 assert.equal(validPlanChange(base,reordered),true,'gleiche Vorgaben in anderer Schlüsselreihenfolge bleiben gültig');

 const minutes=structuredClone(base);
 minutes.plan.blocks[0].minutes=25;
 minutes.plan.blocks[1].minutes=35;
 assert.equal(validPlanChange(base,minutes),false);

 const buffer=structuredClone(base);
 buffer.plan.blocks[0].bufferMinutes=5;
 assert.equal(validPlanChange(base,buffer),false);

 const net=structuredClone(base);
 net.plan.blocks[0].netPlayingMinutes=18;
 assert.equal(validPlanChange(base,net),false);

 const third=structuredClone(base);
 third.plan.blocks=[block('Hauptteil',{minutes:20,bufferMinutes:2,netPlayingMinutes:20}),block('Spielform',{minutes:20,bufferMinutes:2,netPlayingMinutes:20}),block('Abschluss',{minutes:20,bufferMinutes:2,netPlayingMinutes:20})];
 assert.equal(normalizeCoachProposal({kind:'plan',record:third})!==null,true);
 assert.equal(validPlanChange(base,third),false);

 const groups=structuredClone(base);
 groups.plan.blocks[0].groups=[6,6];
 assert.equal(validPlanChange(base,groups),false);

 const phase=structuredClone(base);
 phase.plan.blocks[0].phase='Einstieg';
 assert.equal(validPlanChange(base,phase),false);

 assert.equal(validPlanChange(null,base),false);
 assert.equal(validPlanChange(base,{...base,mode:'x'}),false);
});

test('Hinweise: nächster Termin ohne Plan und Ideen zum letzten Schwerpunkt',()=>{
 const now=new Date('2027-01-10T08:00:00Z');
 const events=[
  {id:'past',title:'Vergangen',startsAt:'2027-01-09T17:00:00Z',teamName:'U13',trainingPlanId:null},
  {id:'cancelled',title:'Abgesagt',startsAt:'2027-01-10T09:00:00Z',teamName:'U13',trainingPlanId:null,cancelledAt:'2027-01-09T17:00:00Z'},
  {id:'e2',title:'Training',startsAt:'2027-01-10T17:00:00Z',teamName:'U13',trainingPlanId:'p1'},
  {id:'e1',title:'Training',startsAt:'2027-01-11T17:00:00Z',teamName:'U13',trainingPlanId:null},
 ];
 const plans=[
  {id:'p0',goal:'Dribbling',updatedAt:'2026-12-01T00:00:00Z'},
  {id:'p1',goal:'Passspiel',updatedAt:'2027-01-01T00:00:00Z'},
  {id:'p2',goal:'   ',updatedAt:'2027-01-05T00:00:00Z'},
 ];
 const exercises=[
  {id:'ex-1',title:'Passen im Quadrat',duration:15,topic:'Passspiel'},
  {id:'ex-2',title:'Dribbeln durch Tore',duration:10,topic:'Dribbling'},
  {id:'ex-3',title:'Passspiel 2 gegen 1',duration:20,topic:'Passspiel'},
  {id:'ex-4',title:'Doppelpass',duration:12,topic:'Passspiel'},
 ];
 const hints=coachSuggestions({events,plans,exercises,now});
 assert.equal(hints.length,2);
 assert.deepEqual(hints[0],{id:'event',kind:'eventWithoutPlan',eventId:'e1',startsAt:'2027-01-11T17:00:00Z',title:'Training'});
 assert.deepEqual(hints[1],{
  id:'ideas',kind:'exerciseIdeas',topic:'Passspiel',
  exercises:[
   {id:'ex-1',title:'Passen im Quadrat',duration:15,topic:'Passspiel'},
   {id:'ex-3',title:'Passspiel 2 gegen 1',duration:20,topic:'Passspiel'},
   {id:'ex-4',title:'Doppelpass',duration:12,topic:'Passspiel'},
  ],
 });
});

test('Hinweise: Schwerpunkt ohne Katalogthema nimmt die ersten drei Übungen',()=>{
 const now=new Date('2027-01-10T08:00:00Z');
 const exercises=[
  {id:'ex-1',title:'Passen im Quadrat',duration:15,topic:'Passspiel'},
  {id:'ex-2',title:'Dribbeln durch Tore',duration:10,topic:'Dribbling'},
  {id:'ex-3',title:'Passspiel 2 gegen 1',duration:20,topic:'Passspiel'},
  {id:'ex-4',title:'Doppelpass',duration:12,topic:'Passspiel'},
 ];
 const fallback=coachSuggestions({events:[],plans:[{id:'p9',goal:'Zusammenspiel verbessern',updatedAt:'2027-01-01T00:00:00Z'}],exercises,now});
 assert.equal(fallback.length,1);
 assert.deepEqual(fallback[0],{
  id:'ideas',kind:'exerciseIdeas',topic:'Zusammenspiel verbessern',
  exercises:[
   {id:'ex-1',title:'Passen im Quadrat',duration:15,topic:'Passspiel'},
   {id:'ex-2',title:'Dribbeln durch Tore',duration:10,topic:'Dribbling'},
   {id:'ex-3',title:'Passspiel 2 gegen 1',duration:20,topic:'Passspiel'},
  ],
 });
 const lower=coachSuggestions({events:[],plans:[{id:'p3',goal:'passspiel verbessern',updatedAt:'2027-01-01T00:00:00Z'}],exercises,now});
 assert.equal(lower[0].topic,'Passspiel');
 assert.equal(lower[0].exercises.length,3);
});

test('Hinweise: ohne Termine und Pläne bleibt die Liste leer',()=>{
 const now=new Date('2027-01-10T08:00:00Z');
 const exercises=[{id:'ex-1',title:'Passen',duration:15,topic:'Passspiel'}];
 assert.deepEqual(coachSuggestions({events:[],plans:[],exercises,now}),[]);
 assert.deepEqual(coachSuggestions({events:[],plans:[],now}),[]);
 assert.deepEqual(coachSuggestions(),[]);
});

test('Vorschläge: Texte aus dem nächsten Termin und vom letzten Plan',()=>{
 const starters=coachStarters({
  events:[{id:'e1',title:'Training U13',startsAt:TUESDAY,teamName:'U13',trainingPlanId:null}],
  plans:[{id:'p1',goal:'Passspiel unter Druck',updatedAt:'2027-01-01T10:00:00Z'}],
 });
 assert.deepEqual(starters.map(entry=>entry.id),['next-plan','attendance','ideas','lighter']);
 const [nextPlan,attendance,ideas,lighter]=starters;
 assert.equal(nextPlan.label,'Plan für Training U13 am Dienstag');
 assert.equal(nextPlan.detail,'Dienstag, 5. Januar · 17:30 · U13');
 assert.equal(nextPlan.prompt,'Plan für Training U13 am Dienstag, 5. Januar, 17:30 (U13).');
 assert.equal(attendance.label,'Wer hat für Dienstag zugesagt?');
 assert.equal(attendance.detail,'Zusagen und offene Rückmeldungen zu „Training U13“');
 assert.equal(attendance.prompt,'Wer hat für Training U13 am Dienstag zugesagt und wer fehlt?');
 assert.equal(ideas.label,'Übungsideen für Passspiel unter Druck');
 assert.equal(ideas.detail,'Drei Übungen aus der Bibliothek');
 assert.equal(ideas.prompt,'Drei Übungsideen zum Schwerpunkt Passspiel unter Druck.');
 assert.equal(lighter.label,'Letzte Einheit leichter machen');
 assert.equal(lighter.detail,'Passspiel unter Druck anpassen');
 assert.equal(lighter.prompt,'Mach die letzte Einheit leichter (Passspiel unter Druck).');
 for(const entry of starters){
  assert.deepEqual(Object.keys(entry),['id','label','detail','prompt']);
  assert.ok(entry.label.length<=80&&entry.detail.length<=80&&entry.prompt.length<=300);
 }
});

test('Vorschläge: ohne Ziel bleibt die letzte Einheit allgemein, mit Überblick als Fallback',()=>{
 const starters=coachStarters({events:[],plans:[{id:'p1',goal:'   ',updatedAt:'2027-01-01T10:00:00Z'}]});
 assert.deepEqual(starters.map(entry=>entry.id),['lighter','overview']);
 assert.equal(starters[0].detail,'Letzte Einheit anpassen');
 assert.equal(starters[0].prompt,'Mach die letzte Einheit leichter.');
 assert.equal(starters[1].label,'Was steht als Nächstes an?');
 assert.equal(starters[1].detail,'Termine, offene Planungen und letzte Einheit');
 for(const entry of starters)assert.equal(/\b(Montag|Dienstag|Mittwoch|Donnerstag|Freitag|Samstag|Sonntag)\b/.test(JSON.stringify(entry)),false);
});

test('Vorschläge: ohne Termine und Pläne bleibt nur der Überblick',()=>{
 assert.deepEqual(coachStarters({events:[],plans:[]}),[{
  id:'overview',label:'Was steht als Nächstes an?',
  detail:'Termine, offene Planungen und letzte Einheit',
  prompt:'Was steht als Nächstes an: nächste Termine, offene Planungen und die letzte Einheit?',
 }]);
 assert.deepEqual(coachStarters(),[{
  id:'overview',label:'Was steht als Nächstes an?',
  detail:'Termine, offene Planungen und letzte Einheit',
  prompt:'Was steht als Nächstes an: nächste Termine, offene Planungen und die letzte Einheit?',
 }]);
});

test('Vorschläge: Termin ohne Titel heißt Training und nutzt den echten Wochentag',()=>{
 const starters=coachStarters({events:[{id:'e1',title:'',startsAt:TUESDAY,teamName:'',trainingPlanId:null}],plans:[]});
 assert.deepEqual(starters.map(entry=>entry.id),['next-plan','attendance']);
 assert.equal(starters[0].label,'Plan für Training am Dienstag');
 assert.ok(starters[1].detail.includes('„Training“'));
 for(const entry of starters)assert.equal(JSON.stringify(entry).includes('Donnerstag'),false);
});

test('Vorschläge: lange Titel werden mit Auslassungszeichen gekürzt',()=>{
 const starters=coachStarters({
  events:[{id:'e1',title:'T'.repeat(100),startsAt:TUESDAY,teamName:'U13',trainingPlanId:null}],
  plans:[{id:'p1',goal:'G'.repeat(100),updatedAt:'2027-01-01T10:00:00Z'}],
 });
 for(const entry of starters){
  assert.equal(entry.label.length<=80,true);
  assert.equal(entry.detail.length<=80,true);
  assert.equal(entry.prompt.length<=300,true);
 }
 const nextPlan=starters.find(entry=>entry.id==='next-plan');
 assert.equal(nextPlan.label.length,80);
 assert.equal(nextPlan.label.endsWith('…'),true);
 const ideas=starters.find(entry=>entry.id==='ideas');
 assert.equal(ideas.label.length,80);
 assert.equal(ideas.label.endsWith('…'),true);
});

test('Vorschläge überspringen Termine mit ungültigem Datum und abgesagte Termine',()=>{
 const starters=coachStarters({
  events:[
   {id:'bad',title:'Kaputt',startsAt:'kein-datum',teamName:'U13',trainingPlanId:null},
   {id:'cancelled',title:'Abgesagt',startsAt:'2027-01-04T16:30:00Z',teamName:'U13',trainingPlanId:null,cancelledAt:'2027-01-01T00:00:00Z'},
   {id:'e1',title:'Training U13',startsAt:TUESDAY,teamName:'U13',trainingPlanId:null},
  ],
  plans:[],
 });
 assert.equal(starters[0].label,'Plan für Training U13 am Dienstag');
 assert.equal(starters[0].detail,'Dienstag, 5. Januar · 17:30 · U13');
});
