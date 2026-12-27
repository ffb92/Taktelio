import test from 'node:test';
import assert from 'node:assert/strict';
import {playerSvg,scoutingFilename} from '../src/lib/scouting-export.js';

const decodeXml=value=>String(value??'')
 .replace(/&lt;/g,'<')
 .replace(/&gt;/g,'>')
 .replace(/&quot;/g,'"')
 .replace(/&apos;/g,"'")
 .replace(/&amp;/g,'&');

function noteTextLines(svg){
 const lines=[];
 const pattern=/<text x="56" y="[^"]+" fill="#ffffff" font-family="[^"]+" font-size="13">([^<]*)<\/text>/g;
 for(const match of svg.matchAll(pattern))lines.push(decodeXml(match[1]));
 return lines;
}

test('playerSvg zeigt Name, Untertitel und alle gesetzten Felder mit Beschriftungen',()=>{
 const player={
  name:'Max Muster',birthYear:2010,position:'Stürmer',foot:'right',heightCm:180,
  currentClub:'SV Musterbach',currentTeam:'C1',status:'watching',rating:4,source:'Turnier in Musterstadt',
  phone:'0160 123456',email:'max@example.org',socialMedia:'instagram.com/max',
 };
 const svg=playerSvg({player,notes:[]});
 assert.ok(svg.startsWith('<svg'));
 assert.ok(svg.includes('xmlns="http://www.w3.org/2000/svg"'));
 assert.ok(svg.includes('viewBox="0 0 640 '));
 assert.ok(svg.includes('width="1280"'));
 assert.ok(svg.includes('role="img"'));
 assert.ok(svg.includes('aria-label="Max Muster"'));
 assert.ok(svg.includes('Stürmer · SV Musterbach'));
 for(const text of [
  '>Geburtsjahr<','>2010<','>Position<','>Stürmer<','>Fuß<','>Rechts<','>Größe<','>180 cm<',
  '>Aktueller Verein<','>SV Musterbach<','>Mannschaft<','>C1<','>Status<','>Beobachten<',
  '>Bewertung<','>4 von 5<','>Quelle<','>Turnier in Musterstadt<','>Telefon<','>0160 123456<',
  '>E-Mail<','>max@example.org<','>Social Media<','>instagram.com/max<',
 ])assert.ok(svg.includes(text),text);
 assert.ok(!svg.includes('Notizen'));
});

test('playerSvg laesst leere Felder weg, null-Zahlen und fehlende Angaben inklusive',()=>{
 const empty=playerSvg({player:{name:'Nur Name'}});
 assert.ok(empty.includes('aria-label="Nur Name"'));
 assert.ok(empty.includes('Spielerprofil'));
 for(const label of ['Geburtsjahr','Position','Fuß','Größe','Aktueller Verein','Mannschaft','Status','Bewertung','Quelle','Telefon','E-Mail','Social Media']){
  assert.ok(!empty.includes(`>${label}<`),label);
 }
 assert.ok(!empty.includes('Keine Angabe'));
 const zeros=playerSvg({player:{name:'Null',rating:0,heightCm:0,birthYear:0}});
 assert.ok(!zeros.includes('0 von 5'));
 assert.ok(!zeros.includes('0 cm'));
 assert.ok(!zeros.includes('>Geburtsjahr<'));
 const fallback=playerSvg();
 assert.ok(fallback.includes('>Spieler<'));
 assert.ok(fallback.includes('>Spielerprofil<'));
 assert.ok(fallback.includes('aria-label="Spielerprofil"'));
});

test('playerSvg bricht lange Werte um und trennt harte Woerter',()=>{
 const longText='Ein sehr langer Vereinsname mit vielen Worten und noch einem langen Nachtrag';
 const hardWord='https://example.org/'+ 'a'.repeat(70);
 const svg=playerSvg({player:{name:'Lang',currentClub:longText,socialMedia:hardWord}});
 const valueLines=[...svg.matchAll(/<text x="170" y="[^"]+" fill="#ffffff" font-family="[^"]+" font-size="14">([^<]*)<\/text>/g)]
  .map(match=>decodeXml(match[1]));
 assert.ok(valueLines.length>=3);
 assert.ok(valueLines.every(line=>line.length<=54),JSON.stringify(valueLines));
 assert.equal(valueLines.join('').replace(/\s+/g,''),`${longText} ${hardWord}`.replace(/\s+/g,''));
});

test('playerSvg zeigt Notizen mit Datum, Gegner, Umbruch und waechst mit ihnen',()=>{
 const longNote='Zeile eins des Berichts mit genug Worten fuer einen Umbruch und einem sehr langenWortOhneLeerzeichenDasGetrenntWerdenMussUndNochLaengerWirdBitteJetzt';
 const notes=[
  {date:'2026-12-27',opponent:'TSV Nachbar',note:'Kurz und knapp'},
  {date:'2026-12-26',opponent:'',note:longNote},
 ];
 const withNotes=playerSvg({player:{name:'Max'},notes});
 assert.ok(withNotes.includes('>Notizen<'));
 assert.ok(withNotes.includes('27.12.2026'));
 assert.ok(withNotes.includes('TSV Nachbar'));
 assert.ok(withNotes.includes('26.12.2026'));
 assert.ok(withNotes.includes('Kurz und knapp'));
 const lines=noteTextLines(withNotes);
 assert.ok(lines.length>2,JSON.stringify(lines));
 assert.ok(lines.every(line=>line.length<=74),JSON.stringify(lines));
 assert.ok(lines.join('').replace(/\s+/g,'').includes(longNote.replace(/\s+/g,'')));
 const plain=playerSvg({player:{name:'Max'},notes:[]});
 const heightOf=svg=>Number(/viewBox="0 0 640 ([\d.]+)"/.exec(svg)[1]);
 assert.ok(heightOf(withNotes)>heightOf(plain));
});

test('playerSvg erhaelt Absaetze aus Zeilenumbruechen und laesst ungueltige Daten weg',()=>{
 const notes=[{date:'ungueltig',opponent:'',note:'Erster Absatz\n\nZweiter Absatz'}];
 const svg=playerSvg({player:{name:'Max'},notes});
 assert.ok(!svg.includes('ungueltig'));
 assert.ok(svg.includes('>Erster Absatz<'));
 assert.ok(svg.includes('>Zweiter Absatz<'));
 const ys=[...svg.matchAll(/<text x="56" y="([^"]+)" fill="#ffffff" font-family="[^"]+" font-size="13">([^<]*)<\/text>/g)];
 const first=ys.find(match=>match[2]==='Erster Absatz');
 const second=ys.find(match=>match[2]==='Zweiter Absatz');
 assert.ok(first&&second);
 assert.ok(Number(second[1])-Number(first[1])>=38);
 const emptyNote=playerSvg({player:{name:'Max'},notes:[{date:'2026-12-27',opponent:'Gegner',note:''}]});
 assert.equal(noteTextLines(emptyNote).length,0);
});

test('playerSvg maskiert Sonderzeichen in Name, Werten und Notizen',()=>{
 const svg=playerSvg({
  player:{name:'Max <Muster> & "Freund" \'X\'',currentClub:'A & B <C>',socialMedia:'"Zitat" \'Apostroph\''},
  notes:[{date:'2026-12-27',opponent:'<Gegner> & Co',note:'<script>alert("x") & \'y\'</script>'}],
 });
 assert.ok(svg.includes('Max &lt;Muster&gt; &amp; &quot;Freund&quot; &apos;X&apos;'));
 assert.ok(svg.includes('aria-label="Max &lt;Muster&gt; &amp; &quot;Freund&quot; &apos;X&apos;"'));
 assert.ok(svg.includes('A &amp; B &lt;C&gt;'));
 assert.ok(svg.includes('&lt;Gegner&gt; &amp; Co'));
 assert.ok(svg.includes('&lt;script&gt;alert(&quot;x&quot;) &amp; &apos;y&apos;&lt;/script&gt;'));
 assert.ok(!svg.includes('<script'));
});

test('scoutingFilename liefert sauberen Dateinamen mit Datum und Date-Objekt',()=>{
 assert.equal(scoutingFilename('Spieler Übung / A','2026-12-27T10:00:00.000Z'),'scouting-spieler-uebung-a-2026-12-27.png');
 assert.equal(scoutingFilename('   ','2026-12-27T10:00:00.000Z'),'scouting-2026-12-27.png');
 assert.equal(scoutingFilename('ß','2026-12-27T10:00:00.000Z'),'scouting-ss-2026-12-27.png');
 assert.equal(scoutingFilename('Müller & Söhne',new Date('2026-12-27T10:00:00.000Z')),'scouting-mueller-soehne-2026-12-27.png');
 assert.ok(scoutingFilename('x'.repeat(60),'2026-12-27T10:00:00.000Z').length<='scouting-'.length+40+'-2026-12-27.png'.length);
});
