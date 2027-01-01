import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
const dom=new JSDOM('<!doctype html><html><body></body></html>',{url:'https://example.com/'});
for(const name of ['window','document','HTMLElement','HTMLInputElement','HTMLTextAreaElement','Event','CustomEvent','KeyboardEvent','MouseEvent','PointerEvent','Element','Node','location','history','localStorage','sessionStorage','MutationObserver','confirm','prompt'])Object.defineProperty(globalThis,name,{value:dom.window[name],configurable:true,writable:true});
Object.defineProperty(globalThis,'navigator',{value:dom.window.navigator,configurable:true});
Object.defineProperty(globalThis,'getComputedStyle',{value:dom.window.getComputedStyle.bind(dom.window),configurable:true,writable:true});
// Unter lg traegt der Verlauf ein Blatt (Dialog im Portal); ab lg steht er als
// Seitenspalte in der Startseite. Der Umschalter bildet die Medienabfrage nach.
let mobileViewport=true;
dom.window.matchMedia=query=>({
 media:query,
 matches:query.includes('max-width')?mobileViewport:!mobileViewport,
 onchange:null,
 addEventListener:()=>{},
 removeEventListener:()=>{},
 addListener:()=>{},
 removeListener:()=>{},
 dispatchEvent:()=>false,
});
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
// Der Löschweg der Startseite fragt in der Zeile nach; window.confirm darf nie kommen.
const noConfirm=()=>{throw new Error('window.confirm darf nicht aufgerufen werden')};
dom.window.confirm=noConfirm;
globalThis.confirm=noConfirm;
const React=(await import('react')).default;
const {render,screen,fireEvent,waitFor,cleanup,within}=await import('@testing-library/react');
const {default:Start}=await import('../src/components/Start.jsx');
const {clearToasts}=await import('../src/lib/toast.js');
const realFetch=globalThis.fetch;

const clubId='11111111-1111-4111-8111-111111111111';
const teamU13={id:'t1',name:'U13',myRole:'coach',memberCount:12};
const criteria={age:'U13',players:12,minutes:60,goal:'Passspiel unter Druck',material:'8 Bälle, 12 Hütchen, Leibchen, 2 Minitore',space:'Halber Platz',notes:''};
const planBlock=(title,phase)=>({sourceExerciseId:'',title,phase,minutes:30,groups:[6,6],organization:'Zwei Felder 20 × 20 m',materials:'Bälle',fieldSize:'20 × 20 m',steps:['Passen und freilaufen'],coaching:['Anbieten'],easier:'Mehr Raum',harder:'Weniger Kontakte',diagram:{caption:'Zwei Felder',objects:[],arrows:[]}});
const planRecord={criteria,mode:'hybrid',plan:{title:'Passspiel unter Druck',summary:'Schwerpunkt Passspiel mit vielen Ballkontakten.',blocks:[planBlock('Passdreieck im Wechsel','Einstieg'),planBlock('4 gegen 2 auf Ballhalten','Spielform')]}};
const hints=[
 {id:'event',kind:'eventWithoutPlan',eventId:'e1',title:'Training U13',startsAt:'2027-01-05T17:30:00Z'},
 {id:'ideas',kind:'exerciseIdeas',topic:'Passspiel',exercises:[{id:'tk-001',title:'Passdreieck',duration:15,topic:'Passspiel'}]},
];
const starters=[
 {id:'next-plan',label:'Plan für das Training am Dienstag',detail:'Dienstag, 5. Januar · 17:30 · U13',prompt:'Plan für das Training am Dienstag, 5. Januar, 17:30 (U13).'},
 {id:'attendance',label:'Wer hat für Dienstag zugesagt?',detail:'Zusagen und offene Rückmeldungen zu „Training U13“',prompt:'Wer hat für das Training am Dienstag zugesagt und wer fehlt?'},
];
const conversations=[{id:'c1',title:'Plan für Dienstag',teamId:'t1',createdAt:'2027-01-01T10:00:00Z',updatedAt:'2027-01-01T10:05:00Z'}];

function backend({teams=[teamU13],chat,suggestions}={}){
 const state={chatCalls:[],applyCalls:[],deleted:[],suggestionCalls:[],messageCalls:[]};
 globalThis.fetch=async(path,options={})=>{
  const method=options.method||'GET';
  const body=options.body?JSON.parse(options.body):null;
  if(path==='/api/teams')return Response.json({role:'trainer',teams});
  if(path==='/api/exercises')return Response.json({exercises:[{id:'tk-001',title:'Passdreieck',topic:'Passspiel',duration:15},{id:'tk-002',title:'Dreierkette',topic:'Passspiel',duration:20}]});
  if(path==='/api/coach/conversations'&&method==='GET')return Response.json({conversations});
  if(path.startsWith('/api/coach/conversations?id=')&&method==='DELETE'){
   state.deleted.push(path.slice('/api/coach/conversations?id='.length));
   return Response.json({ok:true});
  }
  if(path.startsWith('/api/coach/suggestions')){
   state.suggestionCalls.push(path);
   return Response.json(suggestions||{hints,starters});
  }
  if(path==='/api/coach/chat'&&method==='POST'){
   state.chatCalls.push(body);
   if(chat)return chat(body,state);
   return Response.json({conversationId:'c9',messageId:'m'+state.chatCalls.length,reply:'Hier ist dein Plan.',proposal:{kind:'plan',record:planRecord,teamId:null},followUps:['Wer hat für Dienstag zugesagt?']});
  }
  if(path.startsWith('/api/coach/messages?conversationId=')){
   state.messageCalls.push(path);
   return Response.json({messages:[{id:'m1',role:'assistant',content:'Alt',proposalStatus:'open',proposal:null}]});
  }
  if(path==='/api/coach/apply'&&method==='POST'){
   state.applyCalls.push(body);
   if(body.action==='discard')return Response.json({ok:true,kind:'plan'});
   return Response.json({ok:true,kind:'plan',record:{id:'p9',payload:planRecord,teamId:null,mine:true}});
  }
  throw Error('Unexpected request: '+path);
 };
 return state;
}

function renderStart({onOpenPlan=()=>{},onOpenLibrary=()=>{},onExplainPlan=()=>{},userName='Benni'}={}){
 return render(React.createElement(Start,{workspaceId:clubId,userName,onOpenPlan,onOpenLibrary,onExplainPlan}));
}

function buttonNamed(text){
 return screen.getByRole('button',{name:content=>typeof content==='string'&&content.includes(text)});
}

test('Leerzustand: Begrüßung, Composer, Starter aus Daten und Hinweise aus dem Verein',async()=>{
 const state=backend();
 let explained=0;
 const libraryCalls=[];
 try{
  const {container}=renderStart({onOpenLibrary:value=>libraryCalls.push(value),onExplainPlan:()=>{explained+=1}});
  await screen.findByText('Guten Tag, Benni');
  // Mannschafts-Chip bei einer Mannschaft als reine Anzeige.
  const chip=await screen.findByText('U13');
  assert.equal(chip.closest('button'),null);

  const textarea=screen.getByLabelText('Nachricht an den Co-Trainer');
  assert.ok(textarea);
  assert.match(textarea.getAttribute('placeholder'),/Zum Beispiel: Plan für das Training am Dienstag, 60 Minuten, 12 Spieler/);
  const textareaClasses=textarea.getAttribute('class')||'';
  assert.match(textareaClasses,/focus-visible:ring-3/);
  assert.doesNotMatch(textareaClasses,/ring-0/);
  // Die Basisklassen des Textarea (ring-ring/20) duerfen den Limetten-Fokus
  // nicht ueberstimmen: 3 px Limette mit 2 px Offset auf #143b29, important.
  assert.match(textareaClasses,/focus-visible:ring-3!/,'3-px-Fokusring mit important');
  assert.match(textareaClasses,/focus-visible:ring-brand-lime!/,'Limetten-Fokusfarbe mit important');
  assert.match(textareaClasses,/focus-visible:ring-offset-2!/,'2-px-Fokus-Offset mit important');
  assert.match(textareaClasses,/focus-visible:ring-offset-\[#143b29\]!/,'Offsetfarbe #143b29 mit important');

  // Die zwei Starter aus der Antwort, keiner sendet beim Klick.
  await screen.findByRole('button',{name:content=>typeof content==='string'&&content.includes('Plan für das Training am Dienstag')});
  for(const title of ['Plan für das Training am Dienstag','Wer hat für Dienstag zugesagt?']){
   assert.ok(buttonNamed(title),`Starter fehlt: ${title}`);
  }
  assert.ok(screen.getByText('Dienstag, 5. Januar · 17:30 · U13'));
  for(const old of ['Plan kürzer machen','Letzte Einheit leichter machen','Wer hat für Donnerstag zugesagt?','Übungsideen für Passspiel']){
   assert.equal(screen.queryByRole('button',{name:content=>typeof content==='string'&&content.includes(old)}),null,`fester Starter darf nicht erscheinen: ${old}`);
  }
  fireEvent.click(buttonNamed('Plan für das Training am Dienstag'));
  assert.equal(textarea.value,'Plan für das Training am Dienstag, 5. Januar, 17:30 (U13).');
  assert.equal(document.activeElement,textarea,'Starter setzt den Fokus ins Eingabefeld');
  assert.equal(state.chatCalls.length,0,'Starter sendet nicht');

  // Hinweis-Karten mit Aktion und Verwerfen.
  await screen.findByText('Training U13');
  assert.ok(screen.getByText('Letzter Schwerpunkt: Passspiel'));
  fireEvent.click(screen.getByRole('button',{name:'Plan erstellen'}));
  assert.equal(explained,1);
  fireEvent.click(screen.getByRole('button',{name:'Übungsideen ansehen'}));
  assert.deepEqual(libraryCalls,[{query:'Passspiel'}]);
  const dismiss=screen.getAllByRole('button',{name:'Hinweis verwerfen'});
  assert.equal(dismiss.length,2);
  fireEvent.click(dismiss[0]);
  assert.equal(screen.queryByText('Training U13'),null);
  assert.ok(screen.getByText('Letzter Schwerpunkt: Passspiel'));

  // Alle sichtbaren Knöpfe sind mindestens 44 px hoch.
  const buttons=[...container.querySelectorAll('button')];
  assert.ok(buttons.length>=6,'Startseite braucht Starter-, Hinweis- und Sendeknöpfe');
  for(const button of buttons){
   const classes=button.getAttribute('class')||'';
   assert.match(classes,/(^|\s)(min-h-11|size-11|size-12)(\s|$)/,`Knopf ohne 44-px-Höhe: ${button.textContent}`);
  }
 }finally{cleanup();globalThis.fetch=realFetch;clearToasts();localStorage.clear();sessionStorage.clear()}
});

test('Senden zeigt die Antwort, Übernehmen speichert den Plan und öffnet ihn',async()=>{
 const state=backend();
 const opened=[];
 try{
  const {container}=renderStart({onOpenPlan:record=>opened.push(record)});
  await screen.findByText('Guten Tag, Benni');
  await screen.findByText('U13');
  const textarea=screen.getByLabelText('Nachricht an den Co-Trainer');
  fireEvent.change(textarea,{target:{value:'Plan für Dienstag, 60 Minuten, 12 Spieler'}});
  fireEvent.click(screen.getByRole('button',{name:'Senden'}));

  await screen.findByText('Hier ist dein Plan.');
  assert.equal(state.chatCalls.length,1);
  assert.equal(state.chatCalls[0].teamId,'t1');
  assert.equal(state.chatCalls[0].message,'Plan für Dienstag, 60 Minuten, 12 Spieler');
  assert.match(state.chatCalls[0].requestId,/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i);
  assert.ok(state.chatCalls[0].requestId);
  assert.equal(state.chatCalls[0].conversationId,undefined);

  // Der Wurzel-Container darf kein Scroll-Container sein (overflow-hidden),
  // sonst klebt der Gesprächs-Composer nicht am Viewport; das Raster bleibt
  // über overflow-x-clip beschnitten.
  const rootClasses=container.firstElementChild.getAttribute('class')||'';
  assert.doesNotMatch(rootClasses,/(^|\s)overflow-hidden(\s|$)/,'Wurzel-Container ohne overflow-hidden');
  assert.match(rootClasses,/(^|\s)overflow-x-clip(\s|$)/);
  const composerForm=screen.getByLabelText('Nachricht an den Co-Trainer').closest('form');
  const bar=composerForm.closest('.sticky');
  assert.ok(bar,'Composer-Leiste im Gespräch trägt sticky');
  const barClasses=bar.getAttribute('class')||'';
  assert.match(barClasses,/(^|\s)sticky(\s|$)/,'Composer im Gespräch bleibt sticky');
  assert.match(barClasses,/(^|\s)bottom-0(\s|$)/,'Composer klebt am unteren Rand');

  await screen.findByRole('heading',{name:'Passspiel unter Druck'});
  assert.ok(screen.getByText('2 Blöcke · 60 Minuten'));
  fireEvent.click(screen.getByRole('button',{name:'Übernehmen'}));
  await waitFor(()=>assert.equal(state.applyCalls.length,1));
  assert.deepEqual(state.applyCalls[0],{messageId:'m1',action:'apply'});
  await screen.findByText('Übernommen',{exact:true});
  await waitFor(()=>assert.equal(opened.length,1));
  assert.equal(opened[0].id,'p9');
  assert.equal(opened[0].teamId,null);
  assert.equal(opened[0].plan.blocks.length,2);
  assert.equal(screen.queryByRole('button',{name:'Übernehmen'}),null);
  assert.equal(screen.queryByRole('button',{name:'Verwerfen'}),null);
 }finally{cleanup();globalThis.fetch=realFetch;clearToasts();localStorage.clear();sessionStorage.clear()}
});

test('Verwerfen setzt den Status und öffnet keinen Plan',async()=>{
 const state=backend();
 const opened=[];
 try{
  renderStart({onOpenPlan:record=>opened.push(record)});
  await screen.findByText('Guten Tag, Benni');
  await screen.findByText('U13');
  fireEvent.change(screen.getByLabelText('Nachricht an den Co-Trainer'),{target:{value:'Plan für Dienstag'}});
  fireEvent.click(screen.getByRole('button',{name:'Senden'}));
  await screen.findByRole('button',{name:'Verwerfen'});

  fireEvent.click(screen.getByRole('button',{name:'Verwerfen'}));
  await waitFor(()=>assert.equal(state.applyCalls.length,1));
  assert.deepEqual(state.applyCalls[0],{messageId:'m1',action:'discard'});
  await screen.findByText('Verworfen',{exact:true});
  assert.equal(opened.length,0);
  assert.equal(screen.queryByRole('button',{name:'Übernehmen'}),null);
 }finally{cleanup();globalThis.fetch=realFetch;clearToasts();localStorage.clear();sessionStorage.clear()}
});

test('Folge-Chips senden genau eine neue Nachricht',async()=>{
 const state=backend();
 try{
  renderStart();
  await screen.findByText('Guten Tag, Benni');
  await screen.findByText('U13');
  fireEvent.change(screen.getByLabelText('Nachricht an den Co-Trainer'),{target:{value:'Plan für Dienstag'}});
  fireEvent.click(screen.getByRole('button',{name:'Senden'}));
  await screen.findByText('Hier ist dein Plan.');
  await waitFor(()=>assert.equal(screen.getByLabelText('Nachricht an den Co-Trainer').disabled,false));

  const group=await screen.findByRole('group',{name:'Folgefragen'});
  const chips=[...group.querySelectorAll('button')];
  assert.deepEqual(chips.map(chip=>chip.textContent),['Wer hat für Dienstag zugesagt?']);
  assert.equal(screen.queryByRole('button',{name:'Plan kürzer machen'}),null,'keine festen Chips bei Planvorschlag');
  assert.equal(screen.queryByRole('button',{name:'Wer hat für Donnerstag zugesagt?'}),null,'keine festen Chips bei Planvorschlag');
  fireEvent.click(chips[0]);
  await waitFor(()=>assert.equal(state.chatCalls.length,2));
  assert.equal(state.chatCalls[1].message,'Wer hat für Dienstag zugesagt?');
  assert.equal(state.chatCalls[1].conversationId,'c9');
  await waitFor(()=>assert.equal((screen.getAllByText('Hier ist dein Plan.')).length,2));
 }finally{cleanup();globalThis.fetch=realFetch;clearToasts();localStorage.clear();sessionStorage.clear()}
});

test('Verlauf: Rückfrage in der Zeile statt confirm, Löschen und neue Unterhaltung',async()=>{
 const state=backend();
 try{
  renderStart();
  await screen.findByText('Guten Tag, Benni');
  const toggle=screen.getByRole('button',{name:'Verlauf öffnen'});
  assert.equal(toggle.getAttribute('aria-expanded'),'false');
  fireEvent.click(toggle);
  // Der Knopf oben in der Spalte und der Schliessen-Knopf im Blatt tragen
  // beide „Verlauf schließen“; der Backdrop ist eine reine Hintergrundfläche.
  const closers=screen.getAllByRole('button',{name:'Verlauf schließen'});
  assert.equal(closers.length,2);
  const headerToggle=closers.find(button=>button.getAttribute('aria-expanded')!==null);
  const closeButton=closers.find(button=>button!==headerToggle);
  assert.ok(headerToggle&&closeButton);
  assert.equal(headerToggle.getAttribute('aria-expanded'),'true');
  assert.match(closeButton.getAttribute('class')||'',/(^|\s)min-h-11(\s|$)/,'Schließen-Knopf im Blatt ist 44 px hoch');

  const panel=await screen.findByRole('dialog',{name:'Deine Unterhaltungen'});
  await within(panel).findByText('Plan für Dienstag');

  // Das Blatt schließt per Backdrop.
  const backdrop=document.querySelector('[data-sheet-backdrop]');
  assert.ok(backdrop,'Backdrop des Blatts vorhanden');
  fireEvent.click(backdrop);
  await waitFor(()=>assert.equal(screen.queryByLabelText('Deine Unterhaltungen'),null));
  assert.equal(screen.getByRole('button',{name:'Verlauf öffnen'}).getAttribute('aria-expanded'),'false');
  fireEvent.click(screen.getByRole('button',{name:'Verlauf öffnen'}));

  const openPanel=await screen.findByRole('dialog',{name:'Deine Unterhaltungen'});
  const trash=()=>within(openPanel).getByRole('button',{name:/Unterhaltung „Plan für Dienstag“ löschen/});
  fireEvent.click(trash());
  assert.ok(within(openPanel).getByText(/Unterhaltung „Plan für Dienstag“ löschen\?/));
  assert.ok(within(openPanel).getByText(/Die Unterhaltung und alle Vorschläge darin werden dauerhaft entfernt\./));
  assert.equal(state.deleted.length,0,'Rückfrage löscht noch nicht');

  fireEvent.click(within(openPanel).getByRole('button',{name:'Abbrechen'}));
  await waitFor(()=>assert.equal(within(openPanel).queryByText(/löschen\?/),null));
  assert.equal(within(openPanel).queryByRole('button',{name:'Löschen'}),null);

  fireEvent.click(trash());
  fireEvent.click(await within(openPanel).findByRole('button',{name:'Löschen'}));
  await waitFor(()=>assert.deepEqual(state.deleted,['c1']));
  await waitFor(()=>assert.equal(within(openPanel).queryByText('Plan für Dienstag'),null));

  const textarea=screen.getByLabelText('Nachricht an den Co-Trainer');
  fireEvent.change(textarea,{target:{value:'Noch etwas'}});
  fireEvent.click(screen.getByRole('button',{name:'Neue Unterhaltung'}));
  await waitFor(()=>assert.equal(screen.getByLabelText('Nachricht an den Co-Trainer').value,''));
  assert.equal(screen.queryByLabelText('Deine Unterhaltungen'),null);
 }finally{cleanup();globalThis.fetch=realFetch;clearToasts();localStorage.clear();sessionStorage.clear()}
});

test('Mannschaftswechsel lädt Hinweise neu und sendet die neue teamId',async()=>{
 const state=backend({teams:[{id:'t1',name:'U13',myRole:'coach'},{id:'t2',name:'U15',myRole:'coach'}]});
 try{
  renderStart();
  await screen.findByText('Guten Tag, Benni');
  const select=await screen.findByRole('combobox',{name:'Mannschaft wählen'});
  assert.match(select.getAttribute('class')||'',/(^|\s)min-h-11(\s|$)/);
  // Auch die Auswahl ueberstimmt die Basisklassen (ring-ring/20) mit important.
  const selectClasses=select.getAttribute('class')||'';
  assert.match(selectClasses,/focus-visible:ring-3!/,'3-px-Fokusring mit important');
  assert.match(selectClasses,/focus-visible:ring-brand-lime!/,'Limetten-Fokusfarbe mit important');
  assert.match(selectClasses,/focus-visible:ring-offset-2!/,'2-px-Fokus-Offset mit important');
  assert.match(selectClasses,/focus-visible:ring-offset-\[#143b29\]!/,'Offsetfarbe #143b29 mit important');
  assert.equal(select.value,'t1');
  assert.deepEqual([...select.querySelectorAll('option')].map(option=>option.textContent),['U13','U15']);
  await waitFor(()=>assert.ok(state.suggestionCalls.some(path=>path.includes('?teamId=t1'))));

  fireEvent.change(select,{target:{value:'t2'}});
  await waitFor(()=>assert.ok(state.suggestionCalls.some(path=>path.includes('?teamId=t2'))));
  fireEvent.change(screen.getByLabelText('Nachricht an den Co-Trainer'),{target:{value:'Plan für die U15'}});
  fireEvent.click(screen.getByRole('button',{name:'Senden'}));
  await screen.findByText('Hier ist dein Plan.');
  assert.equal(state.chatCalls.length,1);
  assert.equal(state.chatCalls[0].teamId,'t2');
 }finally{cleanup();globalThis.fetch=realFetch;clearToasts();localStorage.clear();sessionStorage.clear()}
});

test('Fehler: Alert zeigt die Meldung und stellt Text und Feld wieder her',async()=>{
 const state=backend({chat:()=>Response.json({error:'Der Co-Trainer antwortet gerade nicht. Bitte erneut versuchen.'},{status:502})});
 try{
  renderStart();
  await screen.findByText('Guten Tag, Benni');
  await screen.findByText('U13');
  fireEvent.change(screen.getByLabelText('Nachricht an den Co-Trainer'),{target:{value:'Plan für Dienstag'}});
  fireEvent.click(screen.getByRole('button',{name:'Senden'}));

  const alert=await screen.findByRole('alert');
  assert.match(alert.textContent,/Der Co-Trainer antwortet gerade nicht\. Bitte erneut versuchen\./);
  assert.equal(state.chatCalls.length,1);
  assert.equal(screen.getByLabelText('Nachricht an den Co-Trainer').value,'Plan für Dienstag');
  assert.equal(screen.queryByRole('list',{name:'Verlauf'}),null,'die offene Nachricht verschwindet wieder');
 }finally{cleanup();globalThis.fetch=realFetch;clearToasts();localStorage.clear();sessionStorage.clear()}
});

test('Folge-Chip lässt einen getippten Entwurf stehen, auch wenn der Versand scheitert',async()=>{
 let calls=0;
 const state=backend({chat:()=>{
  calls+=1;
  if(calls===1)return Response.json({conversationId:'c9',messageId:'m1',reply:'Hier ist dein Plan.',proposal:{kind:'plan',record:planRecord,teamId:null},followUps:['Plan kürzer machen']});
  if(calls===2)return Response.json({conversationId:'c9',messageId:'m2',reply:'Hier ist deine zweite Antwort.',proposal:null,followUps:['Wer hat für Donnerstag zugesagt?']});
  return Response.json({error:'Der Co-Trainer antwortet gerade nicht. Bitte erneut versuchen.'},{status:502});
 }});
 try{
  renderStart();
  await screen.findByText('Guten Tag, Benni');
  await screen.findByText('U13');
  fireEvent.change(screen.getByLabelText('Nachricht an den Co-Trainer'),{target:{value:'Plan für Dienstag'}});
  fireEvent.click(screen.getByRole('button',{name:'Senden'}));
  await screen.findByText('Hier ist dein Plan.');
  await waitFor(()=>assert.equal(screen.getByLabelText('Nachricht an den Co-Trainer').disabled,false));

  // Eigener Entwurf im Composer, dann einen Folge-Chip senden.
  fireEvent.change(screen.getByLabelText('Nachricht an den Co-Trainer'),{target:{value:'Noch ein eigener Entwurf'}});
  const group=await screen.findByRole('group',{name:'Folgefragen'});
  const chip=[...group.querySelectorAll('button')].find(button=>button.textContent==='Plan kürzer machen');
  assert.ok(chip,'Chip „Plan kürzer machen“ fehlt');
  fireEvent.click(chip);
  await waitFor(()=>assert.equal(state.chatCalls.length,2));
  assert.equal(state.chatCalls[1].message,'Plan kürzer machen');
  await screen.findByText('Hier ist deine zweite Antwort.');
  await waitFor(()=>assert.equal(screen.getByLabelText('Nachricht an den Co-Trainer').disabled,false));
  assert.equal(screen.getByLabelText('Nachricht an den Co-Trainer').value,'Noch ein eigener Entwurf','der Chip-Versand lässt den Entwurf stehen');

  // Zweiter Chip scheitert: der Entwurf bleibt stehen, der Chip-Text landet nicht im Feld.
  const secondGroup=await screen.findByRole('group',{name:'Folgefragen'});
  const failing=[...secondGroup.querySelectorAll('button')].find(button=>button.textContent==='Wer hat für Donnerstag zugesagt?');
  assert.ok(failing,'Chip „Wer hat für Donnerstag zugesagt?“ fehlt');
  fireEvent.click(failing);
  await waitFor(()=>assert.equal(state.chatCalls.length,3));
  assert.equal(state.chatCalls[2].message,'Wer hat für Donnerstag zugesagt?');
  const alert=await screen.findByRole('alert');
  assert.match(alert.textContent,/antwortet gerade nicht/);
  await waitFor(()=>assert.equal(screen.getByLabelText('Nachricht an den Co-Trainer').disabled,false));
  assert.equal(screen.getByLabelText('Nachricht an den Co-Trainer').value,'Noch ein eigener Entwurf','der Fehler beim Chip-Versand überschreibt den Entwurf nicht');
 }finally{cleanup();globalThis.fetch=realFetch;clearToasts();localStorage.clear();sessionStorage.clear()}
});

test('Wartezustand zeigt Rolle status mit aria-live und 60-Sekunden-Hinweis',async()=>{
 let resolveChat;
 const state=backend({chat:()=>new Promise(resolve=>{resolveChat=resolve})});
 try{
  renderStart();
  await screen.findByText('Guten Tag, Benni');
  await screen.findByText('U13');
  fireEvent.change(screen.getByLabelText('Nachricht an den Co-Trainer'),{target:{value:'Plan für Dienstag'}});
  fireEvent.click(screen.getByRole('button',{name:'Senden'}));

  const status=await screen.findByRole('status');
  assert.equal(status.getAttribute('aria-live'),'polite');
  assert.match(status.textContent,/Co-Trainer arbeitet/);
  assert.match(status.textContent,/Nach spätestens 60 Sekunden/);
  assert.equal(state.chatCalls.length,1);

  resolveChat(Response.json({conversationId:'c9',messageId:'m1',reply:'Hier ist dein Plan.',proposal:null}));
  await screen.findByText('Hier ist dein Plan.');
  await waitFor(()=>assert.equal(screen.queryByRole('status'),null));
  assert.equal(screen.queryByRole('group',{name:'Folgefragen'}),null,'Antwort ohne followUps zeigt keine Chips');
 }finally{cleanup();globalThis.fetch=realFetch;clearToasts();localStorage.clear();sessionStorage.clear()}
});

test('Ohne Vorschlagsdaten entfällt der Abschnitt VORSCHLÄGE',async()=>{
 const state=backend({suggestions:{hints:[],starters:[]}});
 try{
  renderStart();
  await screen.findByText('Guten Tag, Benni');
  await waitFor(()=>assert.equal(state.suggestionCalls.length,1));
  await new Promise(resolve=>setTimeout(resolve,20));
  assert.equal(screen.queryByText('VORSCHLÄGE'),null,'kein Abschnitt VORSCHLÄGE bei leerer Liste');
  assert.equal(screen.queryByRole('group',{name:'So kann ich starten'}),null);
  assert.ok(screen.getByLabelText('Nachricht an den Co-Trainer'),'Composer bleibt sichtbar');
 }finally{cleanup();globalThis.fetch=realFetch;clearToasts();localStorage.clear();sessionStorage.clear()}
});

test('Antwort mit leerer followUps-Liste zeigt keine Folge-Chips',async()=>{
 backend({chat:()=>Response.json({conversationId:'c9',messageId:'m1',reply:'Kurze Antwort.',proposal:null,followUps:[]})});
 try{
  renderStart();
  await screen.findByText('Guten Tag, Benni');
  await screen.findByText('U13');
  fireEvent.change(screen.getByLabelText('Nachricht an den Co-Trainer'),{target:{value:'Was steht an?'}});
  fireEvent.click(screen.getByRole('button',{name:'Senden'}));
  await screen.findByText('Kurze Antwort.');
  await waitFor(()=>assert.equal(screen.getByLabelText('Nachricht an den Co-Trainer').disabled,false));
  assert.equal(screen.queryByRole('group',{name:'Folgefragen'}),null);
 }finally{cleanup();globalThis.fetch=realFetch;clearToasts();localStorage.clear();sessionStorage.clear()}
});

test('Übungsvorschlag: Bibliothekslinks und Verwerfen, kein Übernehmen',async()=>{
 const state=backend({chat:()=>Response.json({conversationId:'c9',messageId:'m1',reply:'Drei Übungsideen.',proposal:{kind:'exerciseSuggestions',exerciseIds:['tk-001','tk-002'],note:'Drei Übungen'},followUps:[]})});
 const libraryCalls=[];
 try{
  renderStart({onOpenLibrary:value=>libraryCalls.push(value)});
  await screen.findByText('Guten Tag, Benni');
  await screen.findByText('U13');
  fireEvent.change(screen.getByLabelText('Nachricht an den Co-Trainer'),{target:{value:'Drei Übungsideen für Passspiel'}});
  fireEvent.click(screen.getByRole('button',{name:'Senden'}));
  await screen.findByText('Drei Übungsideen.');
  await screen.findByText('Drei Übungen');
  assert.equal(screen.queryByRole('button',{name:'Übernehmen'}),null,'kein Übernehmen am Übungsvorschlag');
  const links=screen.getAllByRole('button',{name:/In der Bibliothek öffnen/});
  assert.equal(links.length,2);
  fireEvent.click(links[0]);
  assert.deepEqual(libraryCalls,[{exerciseId:'tk-001'}]);
  assert.equal(state.applyCalls.length,0,'Bibliothekslink löst keinen Apply-Aufruf aus');
  fireEvent.click(screen.getByRole('button',{name:'Verwerfen'}));
  await waitFor(()=>assert.equal(state.applyCalls.length,1));
  assert.deepEqual(state.applyCalls[0],{messageId:'m1',action:'discard'});
  assert.equal(state.applyCalls.some(call=>call.action==='apply'),false,'kein apply aus dieser Karte');
  await screen.findByText('Verworfen',{exact:true});
  assert.equal(screen.queryByRole('button',{name:'Verwerfen'}),null);
 }finally{cleanup();globalThis.fetch=realFetch;clearToasts();localStorage.clear();sessionStorage.clear()}
});

test('Verlauf geladen: gespeicherte Nachricht ohne followUps zeigt keine Chips',async()=>{
 backend();
 try{
  renderStart();
  await screen.findByText('Guten Tag, Benni');
  fireEvent.click(screen.getByRole('button',{name:'Verlauf öffnen'}));
  const panel=await screen.findByRole('dialog',{name:'Deine Unterhaltungen'});
  await within(panel).findByText('Plan für Dienstag');
  fireEvent.click(within(panel).getByRole('button',{name:/^Plan für Dienstag/}));
  await screen.findByText('Alt');
  assert.equal(screen.queryByRole('group',{name:'Folgefragen'}),null);
  assert.equal(screen.queryByRole('button',{name:'Plan kürzer machen'}),null);
 }finally{cleanup();globalThis.fetch=realFetch;clearToasts();localStorage.clear();sessionStorage.clear()}
});

test('Verlauf mobil: Blatt und Backdrop liegen als Dialog im Portal, Escape und Schließen-Knopf geben Fokus zurück',async()=>{
 mobileViewport=true;
 backend();
 try{
  const {container}=renderStart();
  await screen.findByText('Guten Tag, Benni');
  const toggle=screen.getByRole('button',{name:'Verlauf öffnen'});
  toggle.focus();
  fireEvent.click(toggle);

  const dialog=await screen.findByRole('dialog',{name:'Deine Unterhaltungen'});
  assert.equal(dialog.getAttribute('aria-modal'),'true','Blatt ist ein modaler Dialog');
  assert.equal(dialog.getAttribute('aria-label'),'Deine Unterhaltungen');
  assert.equal(dialog.getAttribute('tabindex'),'-1','Blatt nimmt selbst den Fokus auf');
  // Blatt und Backdrop haengen an document.body und loesen sich so aus dem
  // Stacking-Context der Startseite (untere Leiste bleibt darunter).
  assert.equal(dialog.parentElement,document.body);
  assert.equal(container.contains(dialog),false,'Blatt liegt ausserhalb der Startseite');
  const backdrop=document.querySelector('[data-sheet-backdrop]');
  assert.ok(backdrop,'Backdrop des Blatts vorhanden');
  assert.equal(backdrop.parentElement,document.body);
  assert.equal(container.contains(backdrop),false,'Backdrop liegt ausserhalb der Startseite');
  const dialogClasses=dialog.getAttribute('class')||'';
  assert.match(dialogClasses,/(^|\s)fixed(\s|$)/,'Blatt ist fest positioniert');
  assert.match(dialogClasses,/(^|\s)bottom-0(\s|$)/,'Blatt sitzt unten');
  assert.match(dialogClasses,/(^|\s)z-50(\s|$)/,'Blatt liegt ueber der unteren Leiste (z-50)');
  assert.match(dialogClasses,/pb-\[calc\(1rem\+env\(safe-area-inset-bottom\)\)\]/,'Safe-Area-Abstand unten');
  assert.match(backdrop.getAttribute('class')||'',/(^|\s)z-40(\s|$)/,'Backdrop unter dem Blatt, ueber der Leiste');

  // Fokus beim Oeffnen ins Blatt.
  assert.equal(document.activeElement,dialog,'Fokus liegt beim Oeffnen im Blatt');
  const close=within(dialog).getByRole('button',{name:'Verlauf schließen'});
  assert.match(close.getAttribute('class')||'',/(^|\s)min-h-11(\s|$)/,'Schließen-Knopf ist 44 px hoch');

  // Escape schliesst und gibt den Fokus an den Ausloeser zurueck.
  fireEvent.keyDown(document,{key:'Escape'});
  await waitFor(()=>assert.equal(screen.queryByRole('dialog'),null));
  assert.equal(document.activeElement,toggle,'Fokus zurück auf den Auslöser nach Escape');

  // Der sichtbare Schliessen-Knopf schliesst ebenso und gibt den Fokus zurueck.
  fireEvent.click(toggle);
  const reopened=await screen.findByRole('dialog',{name:'Deine Unterhaltungen'});
  fireEvent.click(within(reopened).getByRole('button',{name:'Verlauf schließen'}));
  await waitFor(()=>assert.equal(screen.queryByRole('dialog'),null));
  assert.equal(document.activeElement,toggle,'Fokus zurück auf den Auslöser nach Knopf');
  assert.equal(document.querySelector('[data-sheet-backdrop]'),null,'Backdrop verschwindet mit dem Blatt');
 }finally{mobileViewport=true;cleanup();globalThis.fetch=realFetch;clearToasts();localStorage.clear();sessionStorage.clear()}
});

test('Verlauf auf grossem Schirm bleibt Seitenspalte ohne Dialog und ohne Portal',async()=>{
 mobileViewport=false;
 backend();
 try{
  const {container}=renderStart();
  await screen.findByText('Guten Tag, Benni');
  fireEvent.click(screen.getByRole('button',{name:'Verlauf öffnen'}));
  const panel=await screen.findByLabelText('Deine Unterhaltungen');
  assert.equal(panel.getAttribute('role'),null,'Seitenspalte ist kein Dialog');
  assert.equal(panel.getAttribute('aria-modal'),null);
  assert.equal(container.contains(panel),true,'Leiste steht in der Spalte der Startseite');
  assert.equal(document.querySelector('[data-sheet-backdrop]'),null,'kein Backdrop auf grossem Schirm');
  assert.equal(screen.queryByRole('dialog'),null,'kein Dialog auf grossem Schirm');
  assert.equal(within(panel).queryByRole('button',{name:'Verlauf schließen'}),null,'kein Schließen-Knopf in der Seitenspalte');
  await within(panel).findByText('Plan für Dienstag');
 }finally{mobileViewport=true;cleanup();globalThis.fetch=realFetch;clearToasts();localStorage.clear();sessionStorage.clear()}
});
