import {test} from 'node:test';
import assert from 'node:assert/strict';
import {
 SCOUTING_NAME_MAX,SCOUTING_POSITION_MAX,SCOUTING_CLUB_MAX,SCOUTING_CURRENT_TEAM_MAX,SCOUTING_PHONE_MAX,
 SCOUTING_EMAIL_MAX,SCOUTING_SOCIAL_MAX,SCOUTING_SOURCE_MAX,SCOUTING_OPPONENT_MAX,SCOUTING_NOTE_MAX,
 SCOUTING_QUERY_MAX,SCOUTING_TIME_ZONE,SCOUTING_MIN_DATE,SCOUTING_BIRTH_YEAR_MIN,SCOUTING_BIRTH_YEAR_MAX,
 SCOUTING_HEIGHT_MIN,SCOUTING_HEIGHT_MAX,SCOUTING_RATING_MIN,SCOUTING_RATING_MAX,
 SCOUTING_STATUSES,SCOUTING_STATUS_LABELS,SCOUTING_FEET,SCOUTING_FOOT_LABELS,
 defaultScoutingDate,validScoutingDate,normalizePlayerInput,normalizeNoteInput,
} from '../shared/scouting.mjs';

const teamA='22222222-2222-4222-8222-222222222222';
const NAME='Bitte einen Namen mit höchstens 120 Zeichen angeben.';
const BIRTH='Geburtsjahr: bitte eine Jahreszahl zwischen 1940 und 2100 angeben.';
const HEIGHT='Größe: bitte einen Wert zwischen 100 und 250 cm angeben.';
const RATING='Bewertung: bitte 1 bis 5 Sterne oder keine Angabe.';
const DATE='Bitte ein gültiges Datum angeben (JJJJ-MM-TT).';
const FUTURE='Das Datum darf nicht in der Zukunft liegen.';

test('Konstanten und Beschriftungen entsprechen dem Datenvertrag',()=>{
 assert.equal(SCOUTING_NAME_MAX,120);
 assert.equal(SCOUTING_POSITION_MAX,60);
 assert.equal(SCOUTING_CLUB_MAX,120);
 assert.equal(SCOUTING_CURRENT_TEAM_MAX,80);
 assert.equal(SCOUTING_PHONE_MAX,40);
 assert.equal(SCOUTING_EMAIL_MAX,120);
 assert.equal(SCOUTING_SOCIAL_MAX,300);
 assert.equal(SCOUTING_SOURCE_MAX,120);
 assert.equal(SCOUTING_OPPONENT_MAX,120);
 assert.equal(SCOUTING_NOTE_MAX,1000);
 assert.equal(SCOUTING_QUERY_MAX,100);
 assert.equal(SCOUTING_TIME_ZONE,'Europe/Berlin');
 assert.equal(SCOUTING_MIN_DATE,'2020-01-01');
 assert.equal(SCOUTING_BIRTH_YEAR_MIN,1940);
 assert.equal(SCOUTING_BIRTH_YEAR_MAX,2100);
 assert.equal(SCOUTING_HEIGHT_MIN,100);
 assert.equal(SCOUTING_HEIGHT_MAX,250);
 assert.equal(SCOUTING_RATING_MIN,1);
 assert.equal(SCOUTING_RATING_MAX,5);
 assert.deepEqual(SCOUTING_STATUSES,['new','watching','contact','trial','signed','declined']);
 assert.deepEqual(SCOUTING_STATUS_LABELS,{
  new:'Neu',watching:'Beobachten',contact:'Kontakt',trial:'Probetraining',signed:'Zugesagt',declined:'Abgesagt',
 });
 assert.deepEqual(SCOUTING_FEET,['','left','right','both']);
 assert.deepEqual(SCOUTING_FOOT_LABELS,{'':'Keine Angabe',left:'Links',right:'Rechts',both:'Beidfüßig'});
});

test('defaultScoutingDate liefert den Berliner Kalendertag',()=>{
 assert.equal(defaultScoutingDate(Date.parse('2026-12-17T23:30:00Z')),'2026-12-18');
 assert.equal(defaultScoutingDate(Date.parse('2026-12-17T22:30:00Z')),'2026-12-17');
 assert.equal(defaultScoutingDate(Date.parse('2026-06-30T22:30:00Z')),'2026-07-01');
});

test('validScoutingDate prueft Format, echtes Datum und Bereich',()=>{
 const today='2026-12-18';
 assert.deepEqual(validScoutingDate('2026-12-18',{today}),{ok:true,date:'2026-12-18'});
 assert.deepEqual(validScoutingDate('2020-01-01',{today}),{ok:true,date:'2020-01-01'});
 assert.deepEqual(validScoutingDate('2019-12-31',{today}),{ok:false,error:DATE});
 assert.deepEqual(validScoutingDate('2026-12-19',{today}),{ok:false,error:FUTURE});
 assert.deepEqual(validScoutingDate('2026-02-30',{today}),{ok:false,error:DATE});
 assert.deepEqual(validScoutingDate('14.12.2026',{today}),{ok:false,error:DATE});
 assert.deepEqual(validScoutingDate(20261218,{today}),{ok:false,error:DATE});
 assert.deepEqual(validScoutingDate('',{today}),{ok:false,error:DATE});
 assert.deepEqual(validScoutingDate(undefined,{today}),{ok:false,error:DATE});
});

test('normalizePlayerInput normalisiert ein vollstaendiges Beispiel und setzt Vorgaben',()=>{
 const full=normalizePlayerInput({
  name:'  Max Mustermann  ',birthYear:2008,position:'  Sturm  ',foot:'left',heightCm:180,
  currentClub:' FC Muster ',currentTeam:' U17 ',phone:' 0123 456 ',email:' max@example.com ',
  socialMedia:' @maxmustermann ',status:'watching',rating:4,source:' Turnier Nord ',
  sharedTeamId:teamA,unbekannt:'ignoriert',id:'fremd',createdBy:'fremd',
 });
 assert.deepEqual(full,{ok:true,value:{
  name:'Max Mustermann',birthYear:2008,position:'Sturm',foot:'left',heightCm:180,
  currentClub:'FC Muster',currentTeam:'U17',phone:'0123 456',email:'max@example.com',
  socialMedia:'@maxmustermann',status:'watching',rating:4,source:'Turnier Nord',sharedTeamId:teamA,
 }});
 assert.deepEqual(normalizePlayerInput({name:'Max'}),{ok:true,value:{
  name:'Max',birthYear:null,position:'',foot:'',heightCm:null,currentClub:'',currentTeam:'',
  phone:'',email:'',socialMedia:'',status:'new',rating:null,source:'',sharedTeamId:null,
 }});
 const empty=normalizePlayerInput({
  name:' Max ',birthYear:null,position:null,foot:null,heightCm:null,currentClub:null,currentTeam:null,
  phone:null,email:null,socialMedia:null,status:'',rating:null,source:null,sharedTeamId:'',
 });
 assert.deepEqual(empty,{ok:true,value:{
  name:'Max',birthYear:null,position:'',foot:'',heightCm:null,currentClub:'',currentTeam:'',
  phone:'',email:'',socialMedia:'',status:'new',rating:null,source:'',sharedTeamId:null,
 }});
 assert.equal(normalizePlayerInput({name:'x'.repeat(120)}).value.name.length,120);
});

test('normalizePlayerInput prueft Name zuerst und laesst Grenzen exakt zu',()=>{
 for(const input of [{},{name:''},{name:'   '},{name:'x'.repeat(121)},{name:5},{name:['Max']},null,[],'x']){
  assert.deepEqual(normalizePlayerInput(input),{ok:false,error:NAME},JSON.stringify(input));
 }
 // Name vor Geburtsjahr.
 assert.deepEqual(normalizePlayerInput({name:'',birthYear:1800}),{ok:false,error:NAME});
});

test('normalizePlayerInput prueft Geburtsjahr, Position, Fuss und Groesse',()=>{
 for(const birthYear of [1940,2100])assert.equal(normalizePlayerInput({name:'Max',birthYear}).value.birthYear,birthYear);
 for(const birthYear of [1900,2101,1899,'2008',2008.5,true]){
  assert.deepEqual(normalizePlayerInput({name:'Max',birthYear}),{ok:false,error:BIRTH},String(birthYear));
 }
 assert.equal(normalizePlayerInput({name:'Max',position:'p'.repeat(60)}).value.position.length,60);
 assert.deepEqual(normalizePlayerInput({name:'Max',position:'p'.repeat(61)}),{ok:false,error:'Position: höchstens 60 Zeichen.'});
 assert.deepEqual(normalizePlayerInput({name:'Max',position:7}),{ok:false,error:'Position: höchstens 60 Zeichen.'});
 for(const foot of ['','left','right','both'])assert.equal(normalizePlayerInput({name:'Max',foot}).value.foot,foot);
 for(const foot of ['x','LEFT',9,[]])assert.deepEqual(normalizePlayerInput({name:'Max',foot}),{ok:false,error:'Bitte einen gültigen Fuß angeben.'},String(foot));
 for(const heightCm of [100,250])assert.equal(normalizePlayerInput({name:'Max',heightCm}).value.heightCm,heightCm);
 for(const heightCm of [99,251,'180',180.5]){
  assert.deepEqual(normalizePlayerInput({name:'Max',heightCm}),{ok:false,error:HEIGHT},String(heightCm));
 }
});

test('normalizePlayerInput prueft Textlaengen, Status, Bewertung und Mannschaft',()=>{
 const cases=[
  [{name:'Max',currentClub:'x'.repeat(121)},'Aktueller Verein: höchstens 120 Zeichen.'],
  [{name:'Max',currentTeam:'x'.repeat(81)},'Mannschaft: höchstens 80 Zeichen.'],
  [{name:'Max',phone:'x'.repeat(41)},'Telefon: höchstens 40 Zeichen.'],
  [{name:'Max',email:'x'.repeat(121)},'E-Mail: höchstens 120 Zeichen.'],
  [{name:'Max',socialMedia:'x'.repeat(301)},'Social Media: höchstens 300 Zeichen.'],
  [{name:'Max',source:'x'.repeat(121)},'Quelle: höchstens 120 Zeichen.'],
  [{name:'Max',status:'foo'},'Ungültiger Status.'],
  [{name:'Max',rating:0},RATING],
  [{name:'Max',rating:6},RATING],
  [{name:'Max',rating:'4'},RATING],
  [{name:'Max',rating:4.5},RATING],
  [{name:'Max',sharedTeamId:'x'},'Ungültige Mannschaft.'],
  [{name:'Max',sharedTeamId:5},'Ungültige Mannschaft.'],
  [{name:'Max',currentClub:5},'Aktueller Verein: höchstens 120 Zeichen.'],
 ];
 for(const [input,message] of cases){
  assert.deepEqual(normalizePlayerInput(input),{ok:false,error:message},JSON.stringify(input).slice(0,80));
 }
 assert.equal(normalizePlayerInput({name:'Max',currentClub:'x'.repeat(120)}).ok,true);
 assert.equal(normalizePlayerInput({name:'Max',currentTeam:'x'.repeat(80)}).ok,true);
 assert.equal(normalizePlayerInput({name:'Max',phone:'x'.repeat(40)}).ok,true);
 assert.equal(normalizePlayerInput({name:'Max',email:'x'.repeat(120)}).ok,true);
 assert.equal(normalizePlayerInput({name:'Max',socialMedia:'x'.repeat(300)}).ok,true);
 assert.equal(normalizePlayerInput({name:'Max',source:'x'.repeat(120)}).ok,true);
 for(const rating of [1,2,3,4,5])assert.equal(normalizePlayerInput({name:'Max',rating}).value.rating,rating);
 assert.equal(normalizePlayerInput({name:'Max',sharedTeamId:teamA}).value.sharedTeamId,teamA);
});

test('normalizeNoteInput behandelt Datum, Gegner und Freitext',()=>{
 const today='2026-12-18';
 assert.deepEqual(normalizeNoteInput({},{today}),{ok:true,value:{date:undefined,opponent:'',note:''}});
 assert.deepEqual(normalizeNoteInput({opponent:null,note:null},{today}),{ok:true,value:{date:undefined,opponent:'',note:''}});
 assert.deepEqual(normalizeNoteInput({date:'2026-12-01',opponent:' SV Musterbach ',note:' Text '},{today}),{
  ok:true,value:{date:'2026-12-01',opponent:'SV Musterbach',note:'Text'},
 });
 assert.deepEqual(normalizeNoteInput({opponent:'SV'},{mode:'update',today}),{ok:false,error:DATE});
 assert.deepEqual(normalizeNoteInput({date:'2026-12-19',opponent:'SV'},{today}),{ok:false,error:FUTURE});
 assert.deepEqual(normalizeNoteInput({date:'2026-02-30'},{today}),{ok:false,error:DATE});
 assert.deepEqual(normalizeNoteInput({date:'14.12.2026'},{today}),{ok:false,error:DATE});
 assert.deepEqual(normalizeNoteInput({date:'2019-12-31'},{today}),{ok:false,error:DATE});
 assert.deepEqual(normalizeNoteInput({opponent:'x'.repeat(121)},{today}),{ok:false,error:'Gegner: höchstens 120 Zeichen.'});
 assert.deepEqual(normalizeNoteInput({opponent:5},{today}),{ok:false,error:'Gegner: höchstens 120 Zeichen.'});
 assert.deepEqual(normalizeNoteInput({note:'x'.repeat(1001)},{today}),{ok:false,error:'Freitext: höchstens 1.000 Zeichen.'});
 assert.deepEqual(normalizeNoteInput({note:['x']},{today}),{ok:false,error:'Freitext: höchstens 1.000 Zeichen.'});
 assert.equal(normalizeNoteInput({note:'x'.repeat(1000),opponent:'o'.repeat(120)},{today}).ok,true);
 // Reihenfolge date -> opponent -> note.
 assert.deepEqual(normalizeNoteInput({date:'2026-12-19',opponent:'x'.repeat(121),note:'x'.repeat(1001)},{today}),{ok:false,error:FUTURE});
 assert.deepEqual(normalizeNoteInput({date:'2026-12-01',opponent:'x'.repeat(121),note:'x'.repeat(1001)},{today}),{ok:false,error:'Gegner: höchstens 120 Zeichen.'});
});
