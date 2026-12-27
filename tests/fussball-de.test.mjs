import test from 'node:test';
import assert from 'node:assert/strict';
import {matchTitle,parseFussballDeMatchplan,sameTeam} from '../shared/fussball-de.mjs';

const start='So, 24.01.27 | 15:15';
const match={date:'2027-01-24',time:'15:15',home:'SV Blau-Weiß Hand e.V.',away:'SC 27 Bergisch Gladbach',competition:'Kreisfreundschaftsspiele',matchNumber:'260007374',venue:'Kunstrasenplatz, SRG-Sportpark ..., St.-Konrad-Str. 14, 51469 Bergisch Gladbach'};

test('fussball.de: kopierte Tabelle mit Hinweisen, Zwischenüberschrift und Spielorten',()=>{
 const text=`Wichtiger Hinweis zum Spielplan …
Datum | Zeit Wettbewerb Info
So, 24.01.27 | 15:15\tKreisfreundschaftsspiele\tFS | 260007374
SV Blau-Weiß Hand e.V.\t:\tSC 27 Bergisch Gladbach\t:\tZum Spiel
Kunstrasenplatz, SRG-Sportpark ..., St.-Konrad-Str. 14, 51469 Bergisch Gladbach
Sonntag, 31.01.2027 - 15:15 Uhr | Kreisfreundschaftsspiele
So, 31.01.27 | 15:15\tKreisfreundschaftsspiele\tFS | 260007384
SC 27 Bergisch Gladbach\t:\tDJK SSV Ommerborn Sand 1. Herren\t:\tZum Spiel
Kunstrasenplatz, SC 27 Bergisch Gladbach Kunstrasen, Saaler Mühle, 51429 Bergisch Gladbach`;
 assert.deepEqual(parseFussballDeMatchplan(text),[match,{...match,date:'2027-01-31',home:match.away,away:'DJK SSV Ommerborn Sand 1. Herren',matchNumber:'260007384',venue:'Kunstrasenplatz, SC 27 Bergisch Gladbach Kunstrasen, Saaler Mühle, 51429 Bergisch Gladbach'}]);
});

test('fussball.de: Leerzeichen, Ergebnis-Icons, Umbrüche und fehlende optionale Felder',()=>{
 // Je nach Kopierformat stehen die Zellen auch einzeln untereinander.
 const text=`${start}\r\n\r\nSV Refrath/\u200bFrankenforst\u00a0II : ${match.away} \ue000:\uf8ff Zum Spiel
${start} FS | 260007374
${match.home}\n:\n${match.away}\n:\nZum Spiel
${start}\nKreisliga A\nFS | 260007374\n${match.home} : ${match.away}`;
 assert.deepEqual(parseFussballDeMatchplan(text),[
  {...match,home:'SV Refrath/Frankenforst II',competition:'',matchNumber:'',venue:''},
  {...match,competition:'',venue:''},{...match,competition:'Kreisliga A',venue:''},
 ]);
});

test('fussball.de: Wettbewerb ersetzt kein Heimteam, Spielort kann eine eigene Tab-Zelle sein',()=>{
 const text=`${start}\nKreisliga\n: Gast\n${start}\nHeim : Gast Zum Spiel\t51429 Stadt`;
 assert.deepEqual(parseFussballDeMatchplan(text),[{date:match.date,time:match.time,home:'Heim',away:'Gast',competition:'',matchNumber:'',venue:'51429 Stadt'}]);
});

test('fussball.de: leere und unvollständige Blöcke überspringen, höchstens 200 Spiele',()=>{
 for(const text of ['','Kein Spielplan',`${start}\nHeim :\nZum Spiel`,`${start}\n: Gast`, 'So, 24.01.27 |\nHeim : Gast'])assert.deepEqual(parseFussballDeMatchplan(text),[]);
 const games=parseFussballDeMatchplan(Array.from({length:201},(_,i)=>`${start} Kreisliga A FS | 260007374\nHeim : Gast ${i}`).join('\n'));
 assert.equal(games.length,200);
 assert.equal(games[199].away,'Gast 199');
 assert.equal(games[0].competition,'Kreisliga A');
 assert.equal(games[0].matchNumber,'260007374');
});

test('Mannschaftsvergleich normalisiert Schreibweisen, Titel nennt Heim zuerst',()=>{
 assert.ok(sameTeam('  SV\u200b   WEISS\tII ','Sv Weiß II'));
 assert.ok(!sameTeam('SV Weiß II','SV Weiß'));
 assert.equal(matchTitle('A','B',true),'A – B');
 assert.equal(matchTitle('A','B',false),'B – A');
 assert.equal(matchTitle('A','B'.repeat(120),true).length,120);
});
