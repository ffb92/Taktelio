// Erzeugt den KI-Grundstock auf 300 Übungen. Die ersten 40 bleiben unverändert.
// Jede Familie wird über vier Altersbänder und drei Schwerpunkte variiert;
// jede Variante nutzt Feldgröße, Ballgröße und Spielform ihres Altersbands.
// Ausgabe: data/exercises.json. Prüfen mit: npm run catalog:validate
import {readFile,writeFile} from 'node:fs/promises';
import {normalizeDiagram} from '../shared/diagram-edit.mjs';

const target=300;
const url=new URL('../data/exercises.json',import.meta.url);
const existing=JSON.parse(await readFile(url,'utf8'));
if(existing.length>=target){
 console.log(`Katalog hat bereits ${existing.length} Übungen; nichts zu tun.`);
 process.exit(0);
}

const BANDS=[
 {key:'u9',label:'U9–U11',min:7,max:11,ball:3,field:30,game:'4 gegen 4'},
 {key:'u11',label:'U11–U13',min:10,max:14,ball:4,field:40,game:'5 gegen 5'},
 {key:'u13',label:'U11–U15',min:11,max:16,ball:4,field:50,game:'7 gegen 7'},
 {key:'u15',label:'U15–Senioren',min:15,max:18,ball:5,field:60,game:'9 gegen 9'},
];
const dims=b=>`${b.field} × ${Math.round(b.field*0.65)} m`;

const FOCUSES=[
 {key:'basis',label:'',extra:b=>({})},
 {key:'zeit',label:'mit Zeitlimit',extra:b=>({
  steps:['Für jede Runde ein Zeitlimit setzen und die Aufgabe zügig lösen.'],
  coaching:['Unter Zeitdruck sauber bleiben und den ersten Kontakt vorbereiten.']})},
 {key:'wettkampf',label:'als Wettkampf',extra:b=>({
  steps:['Zwei Gruppen treten gegeneinander an; jede gelungene Aktion zählt einen Punkt.','Nach zwei Minuten die Gruppen tauschen.'],
  coaching:['Auch im Wettkampf sauber spielen statt hektisch zu werden.']})},
 {key:'klein',label:'im kleinen Feld',extra:b=>({
  field:`${Math.round(b.field*0.6)} × ${Math.round(b.field*0.4)} m`,
  steps:['Auf engem Raum spielen und den Ball eng führen.','Pro Ballbesitz höchstens zwei Kontakte.'],
  coaching:['Kleine Kontakte und frühe Entscheidungen.']})},
];

const ARCHETYPES=[
 {key:'dribble-gates',title:'Dribbling durch Tore',topic:'Dribbling',phase:'Einstieg',players:[2,6],duration:10,pattern:'grid',
  organization:b=>`Im Feld ${dims(b)} mehrere Hütchentore aufbauen. Alle dribbeln gleichzeitig mit eigenem Ball.`,
  steps:b=>['Frei durch die Tore dribbeln und die freie Gasse suchen.','Auf ein Signal die Richtung wechseln und ein anderes Tor ansteuern.','Nach zwei Minuten den anderen Fuß einsetzen.'],
  coaching:b=>['Vor dem Tor aufblicken und den Ball eng führen.','Mit der Sohle stoppen, um schnell die Richtung zu ändern.'],
  easier:'Ohne Signalwechsel durch die Tore dribbeln.',harder:'Nur mit der schwachen Fußinnenseite dribbeln.'},
 {key:'slalom-turn',title:'Slalom mit Richtungswechsel',topic:'Dribbling',phase:'Einstieg',players:[2,6],duration:10,pattern:'grid',
  organization:b=>`Zwei Slalomreihen mit je sechs Hütchen im Abstand von zwei Metern auf ${dims(b)} aufbauen.`,
  steps:b=>['Im Slalom um die Hütchen dribbeln.','Vor dem letzten Hütchen eine Finte einbauen und beschleunigen.','Nach dem Durchlauf den Ball an den nächsten Spieler übergeben.'],
  coaching:b=>['Den Ball mit der Außenseite am Hütchen vorbeiführen.','Nach der Finte sofort wieder aufblicken.'],
  easier:'Größere Abstände zwischen den Hütchen.',harder:'Engere Abstände und nur zwei Ballkontakte zwischen den Hütchen.'},
 {key:'1v1-goals',title:'1 gegen 1 auf zwei Tore',topic:'Zweikampf',phase:'Hauptteil',players:[2,4],duration:12,pattern:'goals',
  organization:b=>`Zwei Mini-Tore gegenüber auf ${dims(b)}. Paare bilden; ein Ball pro Paar.`,
  steps:b=>['Angreifer versucht, ein Tor zu erzielen; Verteidiger erobert den Ball.','Nach Ballgewinn wechselt der Verteidiger sofort in die Offensive.','Nach 30 Sekunden oder einem Tor neu starten.'],
  coaching:b=>['Den Gegner auf eine Seite lenken und den Abschluss vorbereiten.','Im Zweikampf den Körper einsetzen, nicht nur den Fuß.'],
  easier:'Angreifer startet mit zwei Metern Vorsprung.',harder:'Angreifer muss nach drei Kontakten abschließen.'},
 {key:'2v1-endline',title:'2 gegen 1 zur Endlinie',topic:'Überzahl',phase:'Hauptteil',players:[3,4],duration:12,pattern:'channel',
  organization:b=>`Zwei Angreifer an einer Linie, ein Verteidiger an der gegenüberliegenden auf ${dims(b)}.`,
  steps:b=>['Die Angreifer versuchen, kontrolliert über die Endlinie zu dribbeln.','Bei Ballgewinn kontert der Verteidiger über die Startlinie.','Nach höchstens 25 Sekunden neu starten und den Verteidiger wechseln.'],
  coaching:b=>['Den Verteidiger andribbeln und den richtigen Zeitpunkt zum Abspielen wählen.','Freie Räume erkennen, bevor der Gegner sie schließt.'],
  easier:'Verteidiger startet weiter hinten.',harder:'Feld schmaler machen und die Zeit auf 15 Sekunden begrenzen.'},
 {key:'pass-square',title:'Passquadrat mit zwei Kontakten',topic:'Passspiel',phase:'Hauptteil',players:[4,8],duration:15,pattern:'square',
  organization:b=>`Ein Quadrat mit acht Metern Seitenlänge auf ${dims(b)} markieren; vier Spieler an den Ecken.`,
  steps:b=>['Den Ball an die nächste Ecke passen und der Passlinie folgen.','Ball mit zwei Kontakten annehmen und weiterspielen.','Nach zwei Runden die Richtung wechseln.'],
  coaching:b=>['Den Ball in den Lauf des Mitspielers passen.','Vor der Annahme die nächste Passoption prüfen.'],
  easier:'Mehr Zeit und drei Kontakte erlauben.',harder:'Nach jedem Pass die Position tauschen und nur in der Gegenrichtung passen.'},
 {key:'rondo-4v1',title:'Rondo 4 gegen 1',topic:'Ballhalten',phase:'Hauptteil',players:[5,6],duration:15,pattern:'rondo',
  organization:b=>`Feld ${dims(b)}; vier Spieler bilden ein Quadrat, ein Verteidiger arbeitet in der Mitte.`,
  steps:b=>['Die äußeren Spieler halten den Ball gegen den Verteidiger.','Nach Ballgewinn tauscht der Verteidiger mit dem Spieler, der den Fehler gemacht hat.','Nach drei Minuten das Feld verkleinern.'],
  coaching:b=>['Den Ball aus dem Fuß des Verteidigers passen.','Mitspieler bieten sich in den freien Winkel an.'],
  easier:'Verteidiger darf nur gehen, nicht sprinten.',harder:'Nur zwei Ballkontakte und der Verteidiger darf doppelt verteidigen.'},
 {key:'rondo-5v2',title:'Rondo 5 gegen 2',topic:'Ballhalten',phase:'Hauptteil',players:[7,9],duration:18,pattern:'rondo',
  organization:b=>`Feld ${dims(b)}; fünf Spieler im Kreis, zwei Verteidiger in der Mitte.`,
  steps:b=>['Den Ball im Kreis zirkulieren lassen und den freien Spieler finden.','Bei Ballgewinn bleiben die beiden Verteidiger im Ballbesitz.','Der Spieler mit dem Ballverlust verteidigt anschließend zu zweit.'],
  coaching:b=>['Den Ball schnell zirkulieren und die Mitte öffnen.','Nach dem Pass sofort die neue Position einnehmen.'],
  easier:'Größerer Kreis und der Ball darf gestoppt werden.',harder:'Nur ein Kontakt pro Ballbesitz.'},
 {key:'pass-gates',title:'Passen durch Hütchentore',topic:'Passspiel',phase:'Einstieg',players:[3,6],duration:10,pattern:'grid',
  organization:b=>`Im Feld ${dims(b)} mehrere Hütchentore aufstellen; Paare teilen sich einen Ball.`,
  steps:b=>['Der Ball muss durch ein Hütchentor zum Partner gepasst werden.','Nach dem Pass ein anderes Tor anspielen.','Alle 60 Sekunden den Partner wechseln.'],
  coaching:b=>['Den Ball mit der Innenseite flach durch das Tor spielen.','Das Tor anvisieren, nicht den Fuß des Partners.'],
  easier:'Größere Tore und freie Wahl der Passseite.',harder:'Nur mit dem schwachen Fuß passen und die Tore schmaler machen.'},
 {key:'give-and-go',title:'Doppelpass und Freilaufen',topic:'Freilaufen',phase:'Hauptteil',players:[4,8],duration:15,pattern:'square',
  organization:b=>`Auf ${dims(b)} ein Quadrat markieren; vier Spieler mit einem Ball, dazu zwei Anspielstationen.`,
  steps:b=>['Pass zum Mitspieler und sofort in den freien Raum starten.','Den Doppelpass durch das Hütchentor spielen.','Nach dem Doppelpass die Position mit dem Partner tauschen.'],
  coaching:b=>['Nach dem Pass nicht stehen bleiben, sondern den Winkel öffnen.','Den Doppelpass flach und in den Lauf spielen.'],
  easier:'Ohne Gegenspieler und mit freiem Doppelpass.',harder:'Ein Verteidiger darf die Passlinie zustellen.'},
 {key:'first-touch',title:'Ballannahme aus der Luft',topic:'Ballannahme',phase:'Hauptteil',players:[3,6],duration:12,pattern:'grid',
  organization:b=>`Im Feld ${dims(b)} ein Quadrat; ein Spieler wirft oder passt den Ball hoch in den Lauf.`,
  steps:b=>['Den Ball mit der Innenseite annehmen und in die freie Richtung mitnehmen.','Nach der Annahme einen Pass durch das nächste Hütchentor spielen.','Nach fünf Aktionen die Rolle tauschen.'],
  coaching:b=>['Beim Annehmen den Fuß zurücknehmen, um den Ball zu dämpfen.','Die erste Berührung soll den Ball aus dem Druck führen.'],
  easier:'Ball flach zupassen und mit mehr Zeit annehmen.',harder:'Der Zuspieler darf den Ball scharf und flach spielen; nur zwei Kontakte.'},
 {key:'ball-mastery',title:'Ballkontrolle auf engem Raum',topic:'Ballgefühl',phase:'Einstieg',players:[3,8],duration:10,pattern:'grid',
  organization:b=>`Jeder mit Ball auf ${dims(b)}; vier Hütchen markieren ein Feld.`,
  steps:b=>['Den Ball mit der Sohle vor und zurück rollen.','Innen- und Außenseite abwechselnd einsetzen und den Ball im Feld halten.','Auf ein Signal den Ball hochwerfen und mit dem Fuß stoppen.'],
  coaching:b=>['Den Blick heben und den Ball nicht anstarren.','Lockere Füße, kleine Berührungen.'],
  easier:'Ohne Zeitdruck und mit größerem Feld.',harder:'Beide Füße abwechselnd und mit geschlossenen Augen auf das Signal hören.'},
 {key:'shooting',title:'Torschuss nach Zuspiel',topic:'Torschuss',phase:'Abschluss',players:[3,6],duration:15,pattern:'channel',
  organization:b=>`Ein Tor auf ${dims(b)}; zwei Anspielstationen und eine Warteschlange.`,
  steps:b=>['Vom Anspieler den Ball in den Lauf erhalten.','Mit maximal zwei Kontakten abschließen.','Nach dem Schuss den Ball holen und sich wieder anstellen.'],
  coaching:b=>['Vor dem Schuss auf den Torhüter schauen.','Mit der Innenseite flach und platziert abschließen.'],
  easier:'Aus kurzer Distanz und ohne Torhüter schießen.',harder:'Aus dem Lauf mit der schwachen Seite abschließen.'},
 {key:'cross-finish',title:'Flanken und Abschluss',topic:'Abschluss',phase:'Hauptteil',players:[4,8],duration:18,pattern:'goals',
  organization:b=>`Zwei Tore gegenüber auf ${dims(b)}; je zwei Spieler starten an der Außenlinie.`,
  steps:b=>['Der Außenspieler dribbelt bis zur Grundlinie und flankt in den Strafraum.','Zwei Angreifer laufen gestaffelt in den Strafraum und schließen ab.','Nach zwei Flanken die Seiten tauschen.'],
  coaching:b=>['Die Flanke vor den Torhüter spielen, nicht auf ihn.','Als Angreifer den ersten und zweiten Pfosten besetzen.'],
  easier:'Ohne Verteidiger und mit ruhendem Ball flanken.',harder:'Ein Verteidiger darf die Flanke und den Abschluss stören.'},
 {key:'endzone-game',title:'Spielform mit Endzonen',topic:'Spielform',phase:'Spielform',players:[8,12],duration:20,pattern:'endzone',
  organization:b=>`${b.game} auf ${dims(b)}; an beiden Enden eine Endzone markieren.`,
  steps:b=>['Ein Team punktet, wenn es den Ball in der gegnerischen Endzone kontrolliert.','Nach einem Punkt sofort mit dem neuen Ballbesitz weiterspielen.','Alle zwei Minuten die Teams neu mischen.'],
  coaching:b=>['Breite halten und die Endzone früh anspielen.','Nach dem Zuspiel sofort in die Tiefe nachrücken.'],
  easier:'Endzonen größer machen und ohne Gegnerdruck anspielen.',harder:'Endzonen verkleinern und nur flache Zuspiele erlauben.'},
 {key:'small-game-goals',title:'Spielform auf zwei Tore',topic:'Spielform',phase:'Spielform',players:[8,12],duration:20,pattern:'goals',
  organization:b=>`${b.game} auf ${dims(b)} mit zwei Toren und je einem Torhüter.`,
  steps:b=>['Frei spielen und nach jedem Tor den Ballbesitz wechseln.','Nach einem Tor den Torhüter wechseln.','Alle drei Minuten eine Regelergänzung einbauen.'],
  coaching:b=>['Nach Ballgewinn sofort nach vorn spielen.','Ohne Ball Räume für den Mitspieler öffnen.'],
  easier:'Größere Tore und ohne Torhüter spielen.',harder:'Nur nach einem Zuspiel in die Tiefe darf ein Tor zählen.'},
 {key:'counter',title:'Umschalten nach Ballgewinn',topic:'Umschalten',phase:'Spielform',players:[6,10],duration:18,pattern:'endzone',
  organization:b=>`${b.game} auf ${dims(b)} mit zwei Endzonen und einem zentralen Zonenstreifen.`,
  steps:b=>['Im Ballbesitz sichern und nach Ballgewinn sofort in die Endzone spielen.','Nach einem Punkt bleibt der Ball bei der erfolgreichen Mannschaft.','Nach zwei Minuten die Endzonen tauschen.'],
  coaching:b=>['Nach dem Ballgewinn zuerst nach vorn denken.','Ohne Ball sofort die Tiefe besetzen.'],
  easier:'Größere Endzonen und mehr Zeit im Aufbau.',harder:'Nach Ballgewinn nur fünf Sekunden für den Angriff.'},
 {key:'pressing-trap',title:'Pressing mit Fangspiel',topic:'Pressing',phase:'Hauptteil',players:[6,10],duration:15,pattern:'grid',
  organization:b=>`Feld ${dims(b)} in zwei Zonen teilen; ein Team versucht, den Ball in der Zone zu halten.`,
  steps:b=>['Zwei Spieler pressen den Ballbesitzer und stellen die Passlinien zu.','Bei Ballgewinn sofort in die freie Zone spielen.','Nach zwei Minuten die Teams tauschen.'],
  coaching:b=>['Den Ballbesitzer auf eine Seite lenken.','Der zweite Pressing-Spieler sichert die Mitte.'],
  easier:'Mit drei Pressing-Spielern und größerer Zone.',harder:'Nur zwei Pressing-Spieler und die Zone verkleinern.'},
 {key:'build-up',title:'Spielaufbau über das Mittelfeld',topic:'Spielaufbau',phase:'Hauptteil',players:[6,10],duration:18,pattern:'channel',
  organization:b=>`${b.game} auf ${dims(b)}; drei Zonen markieren und den Aufbau aus der ersten Zone starten.`,
  steps:b=>['Von der ersten Zone über das Mittelfeld in die letzte Zone spielen.','Der Ball darf nur über die Flügel oder durch das Zentrum vorgetragen werden.','Nach einem Durchgang die Richtung wechseln.'],
  coaching:b=>['Den ersten Pass öffnen und die Breite nutzen.','Das Mittelfeld besetzt halten, bevor der lange Ball kommt.'],
  easier:'Ohne Gegnerdruck aufbauen und die Zonen größer machen.',harder:'Zusätzliche Gegenspieler in der mittleren Zone.'},
 {key:'activation',title:'Aktivierung mit Laufwegen',topic:'Aktivierung',phase:'Einstieg',players:[4,12],duration:8,pattern:'grid',
  organization:b=>`Feld ${dims(b)}; vier Hütchen als Stationen, alle bewegen sich mit Ball.`,
  steps:b=>['Im Feld dribbeln und auf ein Signal die Laufrichtung ändern.','An jeder Station eine kurze Aufgabe ausführen: Stopp, Drehung oder Pass.','Nach zwei Minuten die Aufgabe wechseln.'],
  coaching:b=>['Den Puls erhöhen und trotzdem den Ball kontrollieren.','Auf Signale schnell reagieren.'],
  easier:'Langsames Tempo und ohne Ball.',harder:'Schnellere Signale und zwei Aufgaben gleichzeitig.'},
 {key:'setpiece',title:'Standards: Ecke und Freistoß',topic:'Standards',phase:'Abschluss',players:[6,10],duration:15,pattern:'setpiece',
  organization:b=>`Ein Tor auf ${dims(b)}; Ecke und Freistoß aus zentraler Position üben.`,
  steps:b=>['Die Ecke mit einem Zeichen des Trainers ausführen.','Zwei Spieler laufen gestaffelt zum ersten und zweiten Pfosten.','Nach fünf Ecken den Freistoß aus 16 Metern üben.'],
  coaching:b=>['Vor dem Standard Zeichen geben und die Laufwege absprechen.','Den Abschluss gezielt auf das Tor bringen.'],
  easier:'Ohne Verteidiger und mit ruhendem Ball.',harder:'Zwei Verteidiger dürfen den Abschluss stören.'},
];

function diagram(pattern,caption){
 const objects=[],arrows=[];
 const P=(x,y,team,label)=>({x,y,kind:'player',team,label:String(label)});
 const C=(x,y)=>({x,y,kind:'cone',team:0,label:''});
 const ball=(x,y)=>({x,y,kind:'ball',team:0,label:''});
 const goal=(x,y)=>({x,y,kind:'goal',team:0,label:''});
 const pass=(x1,y1,x2,y2,k='pass')=>arrows.push({x1,y1,x2,y2,kind:k});
 if(pattern==='grid'){
  objects.push(P(22,28,1,1),P(50,22,1,2),P(78,28,1,3),P(28,72,2,1),P(55,78,2,2),P(80,68,2,3),C(18,18),C(82,18),C(18,84),C(82,84),ball(50,50));
  pass(50,50,66,58);
 }else if(pattern==='square'){
  objects.push(P(25,25,1,1),P(75,25,1,2),P(75,75,2,1),P(25,75,2,2),C(50,22),C(78,50),C(50,78),C(22,50),ball(50,50));
  pass(25,25,50,50);pass(50,50,75,25);
 }else if(pattern==='rondo'){
  objects.push(P(50,16,1,1),P(76,34,1,2),P(76,64,1,3),P(50,82,1,4),P(24,64,1,5),P(24,34,1,6),P(44,46,2,'X'),P(58,56,2,'Y'),C(50,30),C(70,50),C(50,70),C(30,50),ball(38,52));
  pass(38,52,50,82);
 }else if(pattern==='channel'){
  objects.push(goal(8,50),goal(92,50),P(30,40,1,1),P(42,62,1,2),P(62,45,2,1),P(58,68,2,2),C(45,25),C(45,75),ball(35,45));
  pass(35,45,42,62);pass(42,62,90,50,'run');
 }else if(pattern==='endzone'){
  objects.push(C(15,20),C(15,50),C(15,80),C(85,20),C(85,50),C(85,80),P(30,30,1,1),P(40,65,1,2),P(55,35,2,1),P(65,70,2,2),ball(45,50));
  pass(45,50,30,30);pass(30,30,85,30,'run');
 }else if(pattern==='goals'){
  objects.push(goal(10,35),goal(90,65),P(30,35,1,1),P(45,65,1,2),P(60,30,2,1),P(70,60,2,2),ball(45,50));
  pass(45,50,60,30);pass(60,30,90,65,'run');
 }else{
  objects.push(goal(88,50),P(70,35,1,1),P(72,55,1,2),P(58,45,1,3),P(55,65,2,1),P(62,30,2,2),C(75,20),C(75,80),ball(20,20));
  pass(20,20,70,35,'pass');pass(70,35,88,45,'run');
 }
 return normalizeDiagram({caption,objects,arrows});
}

function make(band,focus,archetype,index){
 const extra=focus.extra(band);
 const field=extra.field||dims(band);
 const baseSteps=archetype.steps(band);
 const steps=[...baseSteps.slice(0,2),...(extra.steps||[]),...baseSteps.slice(2)].slice(0,8);
 const coaching=[...archetype.coaching(band),...(extra.coaching||[])].slice(0,5);
 return {
  id:`sc27-${String(index+1).padStart(3,'0')}`,
  version:1,
  title:`${archetype.title}${focus.label?' – '+focus.label:''} (${band.label})`,
  topic:archetype.topic,
  ageMin:band.min,
  ageMax:band.max,
  playersMin:archetype.players[0],
  playersMax:archetype.players[1],
  duration:archetype.duration,
  fieldSize:field,
  materials:`1 Ball pro Paar, 8 Hütchen, 4 Leibchen, Ballgröße ${band.ball}`,
  organization:archetype.organization(band).replace(dims(band),field),
  steps,
  coaching,
  easier:archetype.easier,
  harder:archetype.harder,
  phase:archetype.phase,
  status:'unreviewed',
  origin:'SC27 KI-Grundstock',
  createdAt:'2026-12-06',
  notes:'Eigenständiger KI-Entwurf; fachlich ungeprüft. Angaben gelten pro Feld/Gruppe. Weitere Gruppen benötigen zusätzliches Material und Platz. Belastung und Feldgröße vor Ort anpassen.',
  diagram:diagram(archetype.pattern,`Feld ${field} · ${band.game}`),
 };
}

const generated=[];
let index=existing.length;
for(const archetype of ARCHETYPES){
 const combos=[];
 for(const focus of FOCUSES.slice(0,3))for(const band of BANDS)combos.push([band,focus]);
 combos.push([BANDS[1],FOCUSES[3]]);
 for(const [band,focus] of combos){
  if(index>=target)break;
  generated.push(make(band,focus,archetype,index++));
 }
}
const catalog=[...existing,...generated];
await writeFile(url,JSON.stringify(catalog,null,2)+'\n');
console.log(`${existing.length} vorhandene + ${generated.length} neue = ${catalog.length} Übungen.`);
