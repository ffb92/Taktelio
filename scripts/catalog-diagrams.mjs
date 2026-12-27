// Baukasten für Übungsskizzen. Jede Übung nennt im Roh-JSON nur Layout und
// Parameter; beim Prüfen/Bauen entsteht daraus ein vollständiges Diagramm im
// Format des Planblocks (objects: player/cone/goal/ball, arrows: pass/run,
// Koordinaten 0–100). So bleiben Skizzen konsistent und passen zum Text.

const C=(x,y)=>({x,y,kind:'cone',team:0,label:''});
const P=(x,y,team,label)=>({x,y,kind:'player',team,label:String(label)});
const B=(x,y)=>({x,y,kind:'ball',team:0,label:''});
const G=(x,y)=>({x,y,kind:'goal',team:0,label:''});
const pass=(a,b)=>({x1:a[0],y1:a[1],x2:b[0],y2:b[1],kind:'pass'});
const run=(a,b)=>({x1:a[0],y1:a[1],x2:b[0],y2:b[1],kind:'run'});
const rect=(x1,y1,x2,y2)=>[C(x1,y1),C(x2,y1),C(x2,y2),C(x1,y2)];
const round=(v)=>Math.round(v);

function around(n,cx=50,cy=50,r=26,start=-90){
 const out=[];
 for(let i=0;i<n;i++){
  const a=(start+i*360/n)*Math.PI/180;
  out.push([round(cx+r*Math.cos(a)),round(cy+r*Math.sin(a))]);
 }
 return out;
}

const LAYOUTS={
 // Paare passen durch Hütchentore, Feld mit vier Eckhütchen.
 gates(){
  const objs=[...rect(8,14,92,86)];
  for(const [x,y] of [[24,30],[56,20],[44,52],[72,70]])objs.push(C(x,y),C(x+8,y));
  objs.push(P(14,58,1,1),P(40,76,1,2),P(70,40,2,1),P(86,62,2,2),B(20,62),B(76,44));
  const arrows=[pass([14,58],[40,76]),pass([40,76],[56,28]),pass([70,40],[86,62]),pass([86,62],[76,74])];
  return {objects:objs,arrows};
 },
 // Zwei gegenüberliegende Reihen, Pass und Seitenwechsel.
 'two-lines'(){
  const objs=[C(20,20),C(80,20),C(20,80),C(80,80),C(50,50),
   P(26,34,1,1),P(26,50,1,2),P(26,66,1,3),P(74,34,2,1),P(74,50,2,2),P(74,66,2,3),B(32,50)];
  const arrows=[pass([26,50],[74,34]),run([26,66],[40,78]),pass([74,50],[26,50])];
  return {objects:objs,arrows};
 },
 // Viereck: Pass an der Kante, Lauf diagonal in die freie Ecke.
 square(){
  const objs=[...rect(20,20,80,80),P(27,27,1,1),P(73,27,1,2),P(73,73,1,3),P(27,73,1,4),B(36,30)];
  const arrows=[pass([27,27],[73,27]),pass([73,27],[73,73]),run([27,27],[73,73])];
  return {objects:objs,arrows};
 },
 // Raute mit vier Anspielstationen.
 diamond(){
  const objs=[...rect(20,20,80,80),P(50,20,1,1),P(80,50,1,2),P(50,80,1,3),P(20,50,1,4),B(50,27)];
  const arrows=[pass([50,20],[80,50]),pass([80,50],[50,80]),run([50,20],[50,80])];
  return {objects:objs,arrows};
 },
 // Dreieck: passen und dem Pass folgen.
 triangle(){
  const objs=[C(50,16),C(24,80),C(76,80),P(50,25,1,1),P(32,71,1,2),P(68,71,1,3),B(42,60)];
  const arrows=[pass([50,25],[32,71]),run([32,71],[68,71]),pass([68,71],[50,25])];
  return {objects:objs,arrows};
 },
 // Linie mit Nachrücken, Anspieler gegenüber.
 'line-chain'(){
  const objs=[C(14,20),C(14,80),C(86,20),C(86,80),P(18,38,1,1),P(18,52,1,2),P(18,66,1,3),P(72,50,1,4),B(24,40)];
  const arrows=[pass([18,38],[72,50]),pass([72,50],[18,52]),run([18,66],[38,60])];
  return {objects:objs,arrows};
 },
 // Y-Folge: Pass auf die Klatschstation, Lauf in die Tiefe.
 'y-pass'(){
  const objs=[C(50,12),C(20,84),C(80,84),C(50,48),P(50,22,1,1),P(28,74,1,2),P(72,74,1,3),P(50,58,1,4),B(58,60)];
  const arrows=[pass([50,58],[28,74]),pass([28,74],[50,22]),run([50,22],[72,74])];
  return {objects:objs,arrows};
 },
 // Kreis-Rondo: n Spieler außen, m Verteidiger innen.
 'rondo-circle'({outside=4,inside=1}={}){
  const objs=[],arrows=[];
  for(const [x,y] of around(6,50,46,24))objs.push(C(x,y));
  const outs=around(outside,50,46,34);
  outs.forEach(([x,y],i)=>objs.push(P(x,y,1,i+1)));
  if(inside===1)objs.push(P(50,50,2,'X'));
  else around(inside,50,46,9).forEach(([x,y],i)=>objs.push(P(x,y,2,i===0?'X':i===1?'Y':i+1)));
  objs.push(B(outs[0][0]+4,outs[0][1]+2));
  arrows.push(pass(outs[0],outs[1]));
  return {objects:objs,arrows};
 },
 // Linien-Rondo: zwei Angreiferpaare außen, Verteidiger dazwischen.
 'rondo-line'({defenders=2}={}){
  const objs=[C(50,22),C(50,78),C(36,50),C(64,50),
   P(18,30,1,1),P(18,70,1,2),P(82,30,1,3),P(82,70,1,4),B(26,34)];
  if(defenders===1)objs.push(P(50,50,2,'X'));
  else objs.push(P(42,42,2,'X'),P(58,58,2,'Y'));
  const arrows=[pass([18,30],[82,30]),pass([82,30],[82,70])];
  return {objects:objs,arrows};
 },
 // Druck-Rechteck: vier Angreifer an den Ecken, zwei Verteidiger innen.
 'pressure-box'(){
  const objs=[...rect(24,24,76,76),P(30,30,1,1),P(70,30,1,2),P(70,70,1,3),P(30,70,1,4),
   P(44,44,2,'X'),P(56,56,2,'Y'),B(38,34)];
  const arrows=[pass([30,30],[70,30]),run([70,70],[54,50])];
  return {objects:objs,arrows};
 },
 // Drehscheibe: zentraler Spieler dreht und spielt auf die Gegenseite.
 'pivot-turn'(){
  const objs=[C(50,28),C(26,68),C(74,68),P(50,50,1,1),P(20,50,1,2),P(80,50,1,3),P(50,82,2,1),B(30,52)];
  const arrows=[pass([20,50],[50,50]),pass([50,50],[80,50]),run([50,50],[50,82])];
  return {objects:objs,arrows};
 },
 // Zwei Minitore, zwei Teams, freies Spielbild.
 'two-goals'(){
  const objs=[C(10,18),C(10,82),C(90,18),C(90,82),G(10,50),G(90,50),
   P(28,34,1,1),P(38,64,1,2),P(62,36,2,1),P(72,66,2,2),B(45,50)];
  const arrows=[pass([38,64],[28,34]),run([28,34],[10,50]),pass([62,36],[90,50])];
  return {objects:objs,arrows};
 },
 // Endzonen-Spiel: Konuszonen an beiden Enden.
 endzone(){
  const objs=[C(16,18),C(16,50),C(16,82),C(84,18),C(84,50),C(84,82),
   P(34,30,1,1),P(44,66,1,2),P(56,36,2,1),P(66,70,2,2),B(48,52)];
  const arrows=[pass([44,66],[34,30]),run([34,30],[84,30]),pass([56,36],[44,66])];
  return {objects:objs,arrows};
 },
 // Torschuss-Reihe: Warteschlange, Anspieler, Tor mit Torwart.
 shooting(){
  const objs=[G(92,50),P(84,50,2,'TW'),P(30,50,1,1),P(14,64,1,2),P(14,78,1,3),P(50,66,1,4),C(70,30),C(70,70),C(12,50),B(38,52)];
  const arrows=[pass([14,64],[30,50]),run([30,50],[84,50]),pass([50,66],[36,54])];
  return {objects:objs,arrows};
 },
 // Dribbel-Feld: verteilte Hütchen, mehrere Spieler mit Ball.
 'dribble-grid'(){
  const objs=[C(10,14),C(90,14),C(10,86),C(90,86),C(34,38),C(66,38),C(34,62),C(66,62),
   P(22,30,1,1),P(46,24,1,2),P(72,30,1,3),P(80,52,1,4),P(58,72,1,5),P(24,68,1,6),
   B(26,32),B(48,26),B(74,32),B(78,54),B(56,70),B(22,66)];
  const arrows=[run([22,30],[34,44]),run([72,30],[62,48])];
  return {objects:objs,arrows};
 },
 // Zwei Slalomgassen mit Hütchen, je ein Dribbler pro Bahn.
 'slalom-lanes'(){
  const objs=[C(24,30),C(38,38),C(52,30),C(66,38),C(80,30),
   C(24,70),C(38,62),C(52,70),C(66,62),C(80,70),
   P(12,32,1,1),P(12,68,1,2),B(16,32),B(16,68)];
  const arrows=[run([12,32],[80,30]),run([12,68],[80,70])];
  return {objects:objs,arrows};
 },
 // Dribbelgassen mit Hütchentoren, mehrere Kinder mit Ball.
 'dribble-gates'(){
  const objs=[...rect(8,14,92,86),C(24,30),C(30,30),C(46,22),C(52,22),C(68,28),C(74,28),C(36,54),C(42,54),C(62,68),C(68,68),
   P(16,58,1,1),P(48,42,2,1),P(78,54,1,2),P(28,74,2,2),B(20,60),B(50,44),B(80,56),B(30,76)];
  const arrows=[run([16,58],[24,44]),run([48,42],[56,60])];
  return {objects:objs,arrows};
 },
 // Duell in der Gasse: zwei Hütchentore an den Enden, Angreifer und Verteidiger.
 'cone-duel'(){
  const objs=[C(10,42),C(10,58),C(90,42),C(90,58),C(50,18),C(50,82),
   P(34,40,1,1),P(44,64,1,2),P(64,38,2,1),P(58,66,2,2),B(40,48)];
  const arrows=[pass([34,40],[44,64]),run([44,64],[90,50]),pass([64,38],[50,82])];
  return {objects:objs,arrows};
 },
 // Wandspieler an der Seite, Paare spielen über die Wand in den Lauf.
 'wall-pass'(){
  const objs=[C(30,22),C(70,22),C(30,82),C(70,82),P(14,50,2,'W'),
   P(40,34,1,1),P(56,68,1,2),P(78,36,1,3),P(68,74,1,4),B(34,38)];
  const arrows=[pass([40,34],[14,50]),pass([14,50],[56,68]),run([40,34],[56,68])];
  return {objects:objs,arrows};
 },
 // Drei Zonen über das Feld, Spieler in beiden Halbräumen.
 'three-zones'(){
  const objs=[...rect(8,14,92,86),C(36,20),C(36,80),C(64,20),C(64,80),
   P(14,36,1,1),P(20,66,1,2),P(46,52,1,3),P(60,40,2,1),P(80,62,2,2),P(84,32,2,3),B(26,42)];
  const arrows=[pass([20,66],[46,52]),pass([46,52],[80,62]),run([14,36],[36,50])];
  return {objects:objs,arrows};
 },
 // Zielspieler in der Endzone, Aufbau über das Mittelfeld.
 'endzone-target'(){
  const objs=[C(12,18),C(12,82),C(84,18),C(84,50),C(84,82),C(50,20),C(50,80),
   P(22,34,1,1),P(22,66,1,2),P(48,40,1,3),P(64,58,2,1),P(58,76,2,2),P(92,50,1,'Z'),B(28,42)];
  const arrows=[pass([22,66],[48,40]),pass([48,40],[92,50]),run([58,76],[80,60])];
  return {objects:objs,arrows};
 },
 // Flanke von außen in den Strafraum, zwei Angreifer besetzen die Pfosten.
 flank(){
  const objs=[G(92,50),P(85,50,2,'TW'),C(30,24),C(30,80),C(58,22),C(58,78),C(72,50),
   P(20,76,1,'A'),P(72,36,1,1),P(76,64,1,2),P(64,52,2,1),B(16,78)];
  const arrows=[run([20,76],[28,62]),pass([20,76],[76,46]),run([72,36],[84,44]),run([76,64],[84,58])];
  return {objects:objs,arrows};
 },
 // Kopfball-Tennis über eine Hütchenlinie, zwei Teams gegenüber.
 'head-tennis'(){
  const objs=[C(50,18),C(50,38),C(50,58),C(50,82),
   P(24,34,1,1),P(24,66,1,2),P(76,34,2,1),P(76,66,2,2),B(34,50)];
  const arrows=[pass([24,34],[72,40]),run([24,66],[30,56])];
  return {objects:objs,arrows};
 }
};

export function buildDiagram(spec){
 if(!spec||typeof spec==='object'!==true)throw Error('Diagramm fehlt');
 const layout=LAYOUTS[spec.layout];
 if(!layout)throw Error(`Unbekanntes Diagramm-Layout: ${spec.layout}`);
 const {objects,arrows}=layout(spec.params||{});
 return {caption:String(spec.caption||''),objects,arrows};
}
