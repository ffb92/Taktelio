import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
const dom=new JSDOM('<!doctype html><html><body></body></html>',{url:'https://example.com/'});
for(const name of ['window','document','HTMLElement','HTMLInputElement','HTMLTextAreaElement','HTMLSelectElement','HTMLDivElement','HTMLButtonElement','HTMLFormElement','SVGElement','NodeFilter','NodeList','Text','ShadowRoot','Event','CustomEvent','KeyboardEvent','MouseEvent','PointerEvent','InputEvent','FocusEvent','Element','Node','location','history','localStorage','sessionStorage','MutationObserver','IntersectionObserver','confirm','prompt','ResizeObserver','getComputedStyle','DOMRect','DOMRectReadOnly','requestAnimationFrame','cancelAnimationFrame','CSS'])Object.defineProperty(globalThis,name,{value:dom.window[name],configurable:true,writable:true});
Object.defineProperty(globalThis,'navigator',{value:dom.window.navigator,configurable:true});
Object.defineProperty(globalThis,'getComputedStyle',{value:dom.window.getComputedStyle.bind(dom.window),configurable:true,writable:true});
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const React=(await import('react')).default;
const {render,screen,fireEvent,waitFor,cleanup,within}=await import('@testing-library/react');
const {default:Events}=await import('../src/components/Events.jsx');
const {default:EventsWeek}=await import('../src/components/EventsWeek.jsx');
const {default:Toaster}=await import('../src/components/Toaster.jsx');
const {formatWeekRange,timeLabel,byTime,deviceTimeZone}=await import('../src/components/EventsWeek.jsx');
const {weekRange,groupEventsByDay,addDays,isoWeekOfDate}=await import('../shared/events.mjs');
const originalFetch=globalThis.fetch;
const workspaceId='11111111-1111-4111-8111-111111111111';
const team={id:'22222222-2222-4222-8222-222222222222',name:'U13',memberCount:4,myRole:'coach'};
const otherTeam={id:'33333333-3333-4333-8333-333333333333',name:'U15',memberCount:3,myRole:'coach'};
const tz=deviceTimeZone();
const thisWeek=weekRange(null,{timeZone:tz});
const day=offset=>addDays(thisWeek.startDate,offset);
// Ortszeit der Testumgebung entspricht der Geräte-Zeitzone, die die Ansicht nutzt.
const at=(date,hour,minute=0)=>new Date(Number(date.slice(0,4)),Number(date.slice(5,7))-1,Number(date.slice(8,10)),hour,minute,0,0).toISOString();
let counter=0;
function makeEvent(overrides={}){
 counter+=1;
 return {
  id:`aaaaaaaa-aaaa-4aaa-8aaa-${String(counter).padStart(12,'0')}`,
  teamId:team.id,teamName:'U13',kind:'training',title:`Training ${counter}`,
  startsAt:at(day(0),17),endsAt:at(day(0),18,30),meetAt:null,location:'Sportplatz Nord',notes:'',responseDeadline:null,cancelledAt:null,
  canManage:true,myTrainingPlan:null,myUserId:'coach-1',myTeamRole:'coach',myResponse:null,
  summary:{accepted:1,declined:0,maybe:0,open:2,total:3},
  trainers:[{userId:'coach-1',name:'Carla Coach'}],
  roster:[{userId:'coach-1',name:'Trainer',teamRole:'coach'},{userId:'p1',name:'Pia',teamRole:'player'},{userId:'p2',name:'Bea',teamRole:'player'},{userId:'p3',name:'Cem',teamRole:'player'}],
  responses:[],
  ...overrides,
 };
}

// Simuliert GET /api/events und GET /api/events/week. weekEvents darf eine
// Funktion der angefragten Woche sein, damit verschiedene Wochen verschiedene
// Termine liefern.
function backend({weekEvents=[],listEvents=null,role='trainer',teams=[team,otherTeam],failWeek=false,errorMessage='Die Datenbank antwortet gerade nicht.'}={}){
 const state={weekCalls:[],weekResponses:[],failWeek,errorMessage,listCalls:0,seriesWrites:[],newEvents:[]};
 globalThis.fetch=async(path,options={})=>{
  const url=new URL(path,'https://example.com');
  if(url.pathname==='/api/teams')return Response.json({role,canManage:role!=='player',teams});
  if(url.pathname==='/api/storage')return Response.json({records:[],nextOffset:null});
  if(url.pathname==='/api/events/week'){
   const params=Object.fromEntries(url.searchParams);
   state.weekCalls.push(params);
   if(state.failWeek)return Response.json({error:state.errorMessage},{status:503});
   const requested=weekRange(params.week,{timeZone:params.tz||'Europe/Berlin'});
   const events=typeof state.weekEvents==='function'?state.weekEvents(requested):state.weekEvents;
   const body={role,canManage:role!=='player',week:requested,eventCount:events.length,days:groupEventsByDay(events,requested)};
   state.weekResponses.push(body);
   return Response.json(body);
  }
  if(url.pathname==='/api/events/series'&&options.method==='POST'){
   state.seriesWrites.push(JSON.parse(options.body));
   const added=state.newEvents.splice(0);
   state.weekEvents.push(...added);
   return Response.json({extended:added.length});
  }
  if(url.pathname==='/api/events'&&(options.method||'GET')==='GET'){
   state.listCalls+=1;
   const events=listEvents??(typeof state.weekEvents==='function'?state.weekEvents(thisWeek):state.weekEvents);
   return Response.json({role,canManage:role!=='player',events,needsExtend:state.needsExtend});
  }
  throw Error('Unexpected request: '+path);
 };
 state.weekEvents=weekEvents;
 state.listEvents=listEvents;
 return state;
}

function captureErrors(){
 const errors=[];
 const original=console.error;
 console.error=(...args)=>errors.push(args.map(String).join(' '));
 return {errors,restore:()=>{console.error=original}};
}

async function renderEvents(){
 render(React.createElement(React.Fragment,null,React.createElement(Toaster),React.createElement(Events,{workspaceId})));
 await screen.findByRole('heading',{name:'Termine und Anwesenheit'});
}
async function openWeekView(){
 await renderEvents();
 await waitFor(()=>{if(!screen.queryByRole('button',{name:'Termin anlegen'}))throw Error('loading')});
 fireEvent.click(screen.getByRole('button',{name:'Woche'}));
 return screen.findByRole('list',{name:'Termine der Woche'});
}
const dayColumns=grid=>within(grid).getAllByRole('listitem');

test('Wochenansicht: seven days with events, counters, cancelled badge and empty days',async()=>{
 const cancelledAt=new Date(Date.now()-3600000).toISOString();
 const events=[
  makeEvent({title:'Aufwärmtraining',startsAt:at(day(0),16),endsAt:at(day(0),17)}),
  makeEvent({title:'Abschlusstraining',startsAt:at(day(0),18),endsAt:at(day(0),19,30),summary:{accepted:1,declined:1,maybe:1,open:2,total:5}}),
  makeEvent({title:'Abgesagtes Spiel',kind:'match',startsAt:at(day(0),20),endsAt:at(day(0),21,30),cancelledAt,summary:{accepted:0,declined:0,maybe:0,open:4,total:4}}),
  makeEvent({title:'Spiel gegen FC Test',kind:'match',startsAt:at(day(1),15),endsAt:at(day(1),16,30),location:'',trainers:[],summary:{accepted:0,declined:0,maybe:0,open:0,total:0}}),
 ];
 const state=backend({weekEvents:events});
 const consoleCapture=captureErrors();
 try{
  const grid=await openWeekView();
  assert.equal(state.weekCalls.length,1);
  assert.equal(state.weekCalls[0].week,thisWeek.startDate);
  assert.ok(state.weekCalls[0].tz, 'time zone is sent');
  assert.equal(screen.getByRole('button',{name:'Liste'}).getAttribute('aria-pressed'),'false');
  assert.equal(screen.getByRole('button',{name:'Woche'}).getAttribute('aria-pressed'),'true');

  const columns=dayColumns(grid);
  assert.deepEqual(columns.map(column=>column.getAttribute('data-date')),Array.from({length:7},(_,index)=>day(index)));
  // Montag: drei Termine, Dienstag: einer, Mittwoch bis Sonntag leer.
  const monday=columns[0],tuesday=columns[1];
  const mondayCards=within(monday).getAllByRole('button').filter(button=>button.classList.contains('event-card'));
  assert.deepEqual(mondayCards.map(card=>card.querySelector('.event-card__title').textContent),['Aufwärmtraining','Abschlusstraining','Abgesagtes Spiel']);
  assert.equal(within(tuesday).getAllByRole('button').filter(button=>button.classList.contains('event-card')).length,1);
  assert.equal(within(tuesday).queryAllByText('Keine Termine').length,0);
  for(const column of columns.slice(2))assert.equal(within(column).getAllByText('Keine Termine').length,1);

  // Rückmeldestand als eine Gruppe mit vollständigem Screenreader-Text.
  const abschluss=within(mondayCards[1]);
  const group=abschluss.getByRole('group',{name:'Rückmeldung: 1 zugesagt, 1 vielleicht, 1 abgesagt, 2 offen von 5'});
  assert.ok(group);
  assert.match(abschluss.getByText('1 zu').textContent,/1 zu/);
  assert.ok(abschluss.getByText('1 vielleicht'));
  assert.ok(abschluss.getByText('1 ab'));
  assert.ok(abschluss.getByText('2 offen'));
  // Vielleicht und offen fehlen, wenn sie 0 sind.
  const aufwaerm=within(mondayCards[0]);
  assert.ok(aufwaerm.getByText('1 zu'));
  assert.equal(aufwaerm.queryByText(/vielleicht/),null);
  assert.ok(aufwaerm.getByText('2 offen'));
  assert.match(aufwaerm.getByText(/Sportplatz Nord/).textContent,/Sportplatz Nord · Carla Coach/);

  // Abgesagt: Badge statt Zählern.
  const abgesagt=within(mondayCards[2]);
  assert.ok(abgesagt.getByText('Abgesagt'));
  assert.equal(abgesagt.queryByRole('group'),null);
  assert.match(mondayCards[2].querySelector('.event-card__time').textContent,/20:00–21:30/);

  // Ohne Mannschaft: Hinweis statt Zählern, Meta-Zeile entfällt ohne Ort und Trainer.
  const spiel=within(tuesday.querySelector('.event-card'));
  assert.ok(spiel.getByText('Keine Mannschaft zugeordnet'));
  assert.equal(spiel.queryByRole('group'),null);
  assert.equal(tuesday.querySelector('.event-card__meta'),null);
  assert.ok(spiel.getByText('15:00–16:30'));

  // Pill mit der Gesamtzahl dieser Woche.
  assert.ok(await screen.findByText('4 Termine in dieser Woche'));
  // Heute ist in der laufenden Woche markiert, die übrigen Tage nicht.
  assert.equal(columns.filter(column=>column.querySelector('.week-day__wd')?.textContent.includes('Heute')).length,1);
  // Keine React-Warnungen oder Fehler während des Renderns.
  await waitFor(()=>assert.deepEqual(consoleCapture.errors,[]));
 }finally{cleanup();consoleCapture.restore();globalThis.fetch=originalFetch;dom.window.localStorage.clear()}
});

test('Serie: needsExtend lädt Liste und Woche genau einmal neu und markiert die Serienkarte',async()=>{
 const state=backend();
 state.needsExtend=true;
 state.newEvents=[makeEvent({title:'Serientraining',seriesId:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'})];
 try{
  dom.window.localStorage.setItem('taktelio.events.view','week');
  await renderEvents();
  const card=await screen.findByRole('button',{name:/Serientraining/});
  assert.ok(within(card).getByRole('img',{name:'Serientermin'}));
  assert.deepEqual(state.seriesWrites,[{action:'extend'}]);
  assert.equal(state.listCalls,2);
  assert.equal(state.weekCalls.length,2);
  fireEvent.click(screen.getByRole('button',{name:'Liste'}));
  assert.ok(screen.getByText('Serientraining'));
 }finally{cleanup();globalThis.fetch=originalFetch;dom.window.localStorage.clear()}
});

test('Serie: ohne neue Termine lädt extend die Ansichten nicht erneut',async()=>{
 const state=backend();
 state.needsExtend=true;
 try{
  dom.window.localStorage.setItem('taktelio.events.view','week');
  await renderEvents();
  await screen.findByRole('list',{name:'Termine der Woche'});
  assert.deepEqual(state.seriesWrites,[{action:'extend'}]);
  assert.equal(state.listCalls,1);
  assert.equal(state.weekCalls.length,1);
 }finally{cleanup();globalThis.fetch=originalFetch;dom.window.localStorage.clear()}
});

test('Umschalter: Ein Klick aus der Liste zeigt die Woche, Filter und gewählte Woche bleiben erhalten',async()=>{
 const nextWeekStart=addDays(thisWeek.startDate,7);
 const nextWeekEvents=[
  makeEvent({title:'U13 Training',startsAt:at(nextWeekStart,9),endsAt:at(nextWeekStart,10,30)}),
  makeEvent({title:'U15 Spiel',teamId:otherTeam.id,teamName:'U15',kind:'match',startsAt:at(nextWeekStart,15)}),
  makeEvent({title:'U15 Ausblick',teamId:otherTeam.id,teamName:'U15',startsAt:at(nextWeekStart,10),endsAt:at(nextWeekStart,11,30)}),
 ];
 const state=backend({
  weekEvents:week=>week.startDate===nextWeekStart?nextWeekEvents:[],
  listEvents:nextWeekEvents,
 });
 try{
  await renderEvents();
  await screen.findByText('U13 Training');
  const group=screen.getByRole('group',{name:'Darstellung der Termine'});
  const listButton=within(group).getByRole('button',{name:'Liste'});
  const weekButton=within(group).getByRole('button',{name:'Woche'});
  assert.equal(listButton.getAttribute('aria-pressed'),'true');
  assert.equal(weekButton.getAttribute('aria-pressed'),'false');
  // Native Buttons, per Tastatur fokussierbar, nicht aus der Tab-Reihenfolge genommen.
  for(const button of [listButton,weekButton]){
   assert.equal(button.tagName,'BUTTON');
   assert.equal(button.getAttribute('type'),'button');
   assert.equal(button.disabled,false);
   assert.equal(button.getAttribute('tabindex'),null);
   button.focus();
   assert.equal(document.activeElement,button);
  }

  // Filter in der Liste wählen, dann mit einem Klick in die Woche.
  fireEvent.change(screen.getByLabelText('Mannschaft filtern'),{target:{value:otherTeam.id}});
  await waitFor(()=>assert.equal(screen.queryByText('U13 Training'),null));
  assert.ok(screen.getByText('U15 Spiel'));
  fireEvent.click(weekButton);
  const grid=await screen.findByRole('list',{name:'Termine der Woche'});
  assert.equal(weekButton.getAttribute('aria-pressed'),'true');
  assert.equal(dayColumns(grid).length,7);
  assert.equal(screen.getByLabelText('Mannschaft filtern').value,otherTeam.id);
  assert.equal(state.weekCalls.length,1);
  assert.equal(state.weekCalls[0].week,thisWeek.startDate);

  // Gewählte Woche bleibt beim Wechsel zur Liste und zurück erhalten.
  fireEvent.click(screen.getByRole('button',{name:'Nächste Woche'}));
  await waitFor(()=>assert.equal(state.weekCalls.length,2));
  assert.equal(state.weekCalls[1].week,nextWeekStart);
  const nextGrid=await screen.findByRole('list',{name:'Termine der Woche'});
  assert.ok(within(nextGrid).getByText('U15 Spiel'));
  assert.ok(within(nextGrid).getByText('U15 Ausblick'));
  assert.equal(within(nextGrid).queryByText('U13 Training'),null);
  assert.ok(await screen.findByText('2 Termine in dieser Woche'));

  fireEvent.click(screen.getByRole('button',{name:'Liste'}));
  assert.equal(screen.getByRole('button',{name:'Liste'}).getAttribute('aria-pressed'),'true');
  assert.equal(screen.getByLabelText('Mannschaft filtern').value,otherTeam.id);
  await screen.findByText('U15 Ausblick');
  assert.ok(screen.getByText('U15 Spiel'));
  assert.equal(screen.queryByText('U13 Training'),null);
  assert.equal(state.weekCalls.length,2);

  fireEvent.click(screen.getByRole('button',{name:'Woche'}));
  await waitFor(()=>assert.equal(state.weekCalls.length,3));
  assert.equal(state.weekCalls[2].week,nextWeekStart);
  const backGrid=await screen.findByRole('list',{name:'Termine der Woche'});
  assert.ok(within(backGrid).getByText('U15 Spiel'));
  assert.ok(within(backGrid).getByText('U15 Ausblick'));
  assert.equal(within(backGrid).queryByText('U13 Training'),null);
  assert.ok(screen.getByRole('heading',{name:formatWeekRange(weekRange(nextWeekStart,{timeZone:tz}))}));
  assert.equal(screen.getByLabelText('Mannschaft filtern').value,otherTeam.id);
 }finally{cleanup();globalThis.fetch=originalFetch;dom.window.localStorage.clear()}
});

test('Wochenansicht: an empty week shows the hint and seven empty columns',async()=>{
 const state=backend({weekEvents:[]});
 try{
  await renderEvents();
  await waitFor(()=>{if(!screen.queryByRole('button',{name:'Termin anlegen'}))throw Error('loading')});
  fireEvent.click(screen.getByRole('button',{name:'Woche'}));
  const grid=await screen.findByRole('list',{name:'Termine der Woche'});
  assert.ok(screen.getByText('Diese Woche sind keine Termine eingetragen. Andere Woche wählen oder einen Termin anlegen.'));
  const columns=dayColumns(grid);
  assert.equal(columns.length,7);
  for(const column of columns)assert.equal(within(column).getAllByText('Keine Termine').length,1);
  // Pill mit 0 wird ausgeblendet, der Anlegen-Knopf der Hinweiszeile angeboten.
  assert.equal(screen.queryByText(/Termine in dieser Woche/),null);
  assert.equal(screen.getAllByRole('button',{name:'Termin anlegen'}).length,2);
  assert.ok(screen.getByRole('button',{name:'Diese Woche'}).disabled);
  assert.equal(state.weekCalls.length,1);
  assert.deepEqual(state.seriesWrites,[]);
 }finally{cleanup();globalThis.fetch=originalFetch;dom.window.localStorage.clear()}
});

test('Wochenansicht: empty week without manage rights hides the create button',async()=>{
 const _state=backend({weekEvents:[],role:'player',teams:[{...team,myRole:'player'}]});
 try{
  await renderEvents();
  await waitFor(()=>{if(screen.queryByText('Termine werden geladen …'))throw Error('loading')});
  fireEvent.click(screen.getByRole('button',{name:'Woche'}));
  await screen.findByRole('list',{name:'Termine der Woche'});
  assert.ok(screen.getByText('Diese Woche sind keine Termine eingetragen. Wechsle die Woche, um andere Termine zu sehen.'));
  assert.equal(screen.queryByRole('button',{name:'Termin anlegen'}),null);
 }finally{cleanup();globalThis.fetch=originalFetch;dom.window.localStorage.clear()}
});

test('Wochenansicht: a crowded day collapses after three cards and expands on click',async()=>{
 const events=[
  makeEvent({title:'Eins',startsAt:at(day(0),9)}),
  makeEvent({title:'Zwei',startsAt:at(day(0),11)}),
  makeEvent({title:'Drei',startsAt:at(day(0),13)}),
  makeEvent({title:'Vier',startsAt:at(day(0),15)}),
  makeEvent({title:'Fünf',startsAt:at(day(0),17)}),
 ];
 const state=backend({weekEvents:week=>week.startDate===thisWeek.startDate?events:[]});
 try{
  const grid=await openWeekView();
  const monday=dayColumns(grid)[0];
  // Alle fünf Karten stehen im DOM; das Einklappen macht das CSS.
  const cards=within(monday).getAllByRole('button').filter(button=>button.classList.contains('event-card'));
  assert.equal(cards.length,5);
  assert.equal(monday.getAttribute('data-expanded'),'false');
  const more=within(monday).getByRole('button',{name:/2 weitere Termine/});
  assert.equal(more.getAttribute('aria-expanded'),'false');
  fireEvent.click(more);
  assert.equal(monday.getAttribute('data-expanded'),'true');
  const less=within(monday).getByRole('button',{name:/Weniger anzeigen/});
  assert.equal(less.getAttribute('aria-expanded'),'true');
  fireEvent.click(less);
  assert.equal(monday.getAttribute('data-expanded'),'false');

  // Beim Wochenwechsel ist alles wieder zugeklappt.
  fireEvent.click(more);
  assert.equal(monday.getAttribute('data-expanded'),'true');
  fireEvent.click(screen.getByRole('button',{name:'Nächste Woche'}));
  await waitFor(()=>assert.equal(state.weekCalls.length,2));
  const nextGrid=await screen.findByRole('list',{name:'Termine der Woche'});
  assert.equal(dayColumns(nextGrid)[0].getAttribute('data-expanded'),'false');
  fireEvent.click(screen.getByRole('button',{name:'Vorherige Woche'}));
  await waitFor(()=>assert.equal(state.weekCalls.length,3));
  const backGrid=await screen.findByRole('list',{name:'Termine der Woche'});
  assert.equal(dayColumns(backGrid)[0].getAttribute('data-expanded'),'false');
 }finally{cleanup();globalThis.fetch=originalFetch;dom.window.localStorage.clear()}
});

test('Wochenansicht: navigation requests the previous and next week and returns with Diese Woche',async()=>{
 const nextWeek=weekRange(addDays(thisWeek.startDate,7),{timeZone:tz});
 const prevWeek=weekRange(addDays(thisWeek.startDate,-7),{timeZone:tz});
 const state=backend({weekEvents:week=>{
  if(week.startDate===thisWeek.startDate)return [makeEvent({title:'Diese Woche Training'})];
  if(week.startDate===nextWeek.startDate)return [makeEvent({title:'Ausblick',startsAt:at(nextWeek.startDate,10),endsAt:null})];
  if(week.startDate===prevWeek.startDate)return [makeEvent({title:'Rückblick',startsAt:at(prevWeek.startDate,10),endsAt:null})];
  return [];
 }});
 try{
  const grid=await openWeekView();
  assert.ok(within(grid).getByText('Diese Woche Training'));
  const today=screen.getByRole('button',{name:'Diese Woche'});
  assert.equal(today.disabled,true);
  assert.ok(screen.getByText(`KW ${thisWeek.isoWeek}`));
  assert.ok(screen.getByRole('heading',{name:formatWeekRange(thisWeek)}));

  fireEvent.click(screen.getByRole('button',{name:'Nächste Woche'}));
  await waitFor(()=>assert.equal(state.weekCalls.length,2));
  assert.equal(state.weekCalls[1].week,nextWeek.startDate);
  await screen.findByText('Ausblick');
  assert.ok(screen.getByText(`KW ${nextWeek.isoWeek}`));
  assert.ok(screen.getByRole('heading',{name:formatWeekRange(nextWeek)}));
  assert.equal(screen.getByRole('button',{name:'Diese Woche'}).disabled,false);
  assert.equal(within(screen.getByRole('list',{name:'Termine der Woche'})).getAllByText('Keine Termine').length,6);
  assert.ok(await screen.findByText('1 Termin in dieser Woche'));

  fireEvent.click(screen.getByRole('button',{name:'Vorherige Woche'}));
  await waitFor(()=>assert.equal(state.weekCalls.length,3));
  assert.equal(state.weekCalls[2].week,thisWeek.startDate);
  await screen.findByText('Diese Woche Training');
  assert.equal(screen.getByRole('button',{name:'Diese Woche'}).disabled,true);

  fireEvent.click(screen.getByRole('button',{name:'Vorherige Woche'}));
  await waitFor(()=>assert.equal(state.weekCalls.length,4));
  assert.equal(state.weekCalls[3].week,prevWeek.startDate);
  await screen.findByText('Rückblick');
  fireEvent.click(screen.getByRole('button',{name:'Diese Woche'}));
  await waitFor(()=>assert.equal(state.weekCalls.length,5));
  assert.equal(state.weekCalls[4].week,thisWeek.startDate);
  await screen.findByText('Diese Woche Training');
 }finally{cleanup();globalThis.fetch=originalFetch;dom.window.localStorage.clear()}
});

test('Wochenansicht: the title follows the requested week while the answer is pending',async()=>{
 const nextWeek=weekRange(addDays(thisWeek.startDate,7),{timeZone:tz});
 const events=[makeEvent({title:'Diese Woche Training'})];
 let release=null;
 const state=backend({weekEvents:events});
 const fetchStub=globalThis.fetch;
 globalThis.fetch=async(path,options={})=>{
  const url=new URL(path,'https://example.com');
  if(url.pathname==='/api/events/week'&&url.searchParams.get('week')===nextWeek.startDate){
   state.weekCalls.push(Object.fromEntries(url.searchParams));
   return new Promise(resolve=>{release=()=>resolve(Response.json({role:'trainer',canManage:true,week:nextWeek,eventCount:0,days:groupEventsByDay([],nextWeek)}))});
  }
  return fetchStub(path,options);
 };
 try{
  const grid=await openWeekView();
  assert.ok(within(grid).getByText('Diese Woche Training'));
  fireEvent.click(screen.getByRole('button',{name:'Nächste Woche'}));
  // Schon während des Ladens zeigen Titel und Skeleton die neue Woche.
  assert.ok(screen.getByText(`KW ${nextWeek.isoWeek}`));
  assert.ok(screen.getByRole('heading',{name:formatWeekRange(nextWeek)}));
  assert.ok(screen.getByRole('status').textContent.includes('Wochenansicht wird geladen …'));
  assert.equal(screen.queryByText('Diese Woche Training'),null);
  await waitFor(()=>assert.ok(release));
  release();
  await screen.findByRole('list',{name:'Termine der Woche'});
  assert.ok(screen.getByText('Diese Woche sind keine Termine eingetragen. Andere Woche wählen oder einen Termin anlegen.'));
 }finally{cleanup();globalThis.fetch=originalFetch;dom.window.localStorage.clear()}
});

test('Wochenansicht: an error keeps navigation usable, retries the same week and can switch to the list',async()=>{
 const events=[makeEvent({title:'Training in der Liste'})];
 const state=backend({weekEvents:events,failWeek:true});
 const consoleCapture=captureErrors();
 try{
  await renderEvents();
  await waitFor(()=>{if(!screen.queryByRole('button',{name:'Termin anlegen'}))throw Error('loading')});
  fireEvent.click(screen.getByRole('button',{name:'Woche'}));
  const alert=await screen.findByRole('alert');
  assert.match(alert.textContent,/Die Woche konnte nicht geladen werden\./);
  assert.match(alert.textContent,/Die Datenbank antwortet gerade nicht\./);
  assert.equal(state.weekCalls.length,1);

  // Erneut versuchen wiederholt exakt dieselbe Woche.
  fireEvent.click(within(alert).getByRole('button',{name:'Erneut versuchen'}));
  await waitFor(()=>assert.equal(state.weekCalls.length,2));
  assert.equal(state.weekCalls[1].week,state.weekCalls[0].week);

  // Die Pfeile bleiben bedienbar und laden die Nachbarwoche.
  fireEvent.click(screen.getByRole('button',{name:'Nächste Woche'}));
  await waitFor(()=>assert.equal(state.weekCalls.length,3));
  assert.equal(state.weekCalls[2].week,addDays(thisWeek.startDate,7));
  assert.equal(state.listCalls,1);

  // Zur Liste wechseln zeigt die unveränderte Liste.
  fireEvent.click(screen.getByRole('button',{name:'Zur Liste wechseln'}));
  assert.ok(await screen.findByText('Training in der Liste'));
  assert.equal(screen.queryByRole('alert'),null);
  assert.equal(screen.getByRole('button',{name:'Liste'}).getAttribute('aria-pressed'),'true');
  assert.equal(dom.window.localStorage.getItem('taktelio.events.view'),'list');
  assert.deepEqual(consoleCapture.errors,[]);
 }finally{cleanup();consoleCapture.restore();globalThis.fetch=originalFetch;dom.window.localStorage.clear()}
});

test('Wochenansicht: the team filter narrows the days, keeps seven columns and resets expanded days',async()=>{
 const events=[
  makeEvent({title:'U13 Training',startsAt:at(day(0),17)}),
  makeEvent({title:'U15 Spiel',teamId:otherTeam.id,teamName:'U15',kind:'match',startsAt:at(day(0),15)}),
  makeEvent({title:'U15 Training',teamId:otherTeam.id,teamName:'U15',startsAt:at(day(2),17)}),
  makeEvent({title:'U13 Spiel',kind:'match',startsAt:at(day(3),14)}),
  makeEvent({title:'U13 Eins',startsAt:at(day(4),9)}),
  makeEvent({title:'U13 Zwei',startsAt:at(day(4),11)}),
  makeEvent({title:'U13 Drei',startsAt:at(day(4),13)}),
  makeEvent({title:'U13 Vier',startsAt:at(day(4),15)}),
 ];
 const state=backend({weekEvents:events});
 try{
  const grid=await openWeekView();
  assert.ok(await screen.findByText('8 Termine in dieser Woche'));
  const fridayBefore=dayColumns(grid)[4];
  fireEvent.click(within(fridayBefore).getByRole('button',{name:/1 weiterer Termin/}));
  assert.equal(fridayBefore.getAttribute('data-expanded'),'true');

  // Nach dem Filterwechsel klappt der Tag wieder zu.
  fireEvent.change(screen.getByLabelText('Mannschaft filtern'),{target:{value:otherTeam.id}});
  await waitFor(()=>assert.ok(screen.queryByText('U13 Training')===null));
  const columns=dayColumns(screen.getByRole('list',{name:'Termine der Woche'}));
  assert.equal(columns.length,7);
  assert.ok(within(columns[0]).getByText('U15 Spiel'));
  assert.ok(within(columns[2]).getByText('U15 Training'));
  assert.equal(within(columns[1]).getAllByText('Keine Termine').length,1);
  assert.equal(screen.getByText('2 Termine in dieser Woche').textContent,'2 Termine in dieser Woche');
  assert.equal(columns[4].getAttribute('data-expanded'),'false');

  // Zurück auf alle Mannschaften: wieder alle Termine, Filter bleibt erhalten.
  fireEvent.change(screen.getByLabelText('Mannschaft filtern'),{target:{value:'all'}});
  await waitFor(()=>assert.ok(screen.getByText('8 Termine in dieser Woche')));
  assert.equal(state.weekCalls.length,1);
 }finally{cleanup();globalThis.fetch=originalFetch;dom.window.localStorage.clear()}
});

test('Wochenansicht: a card opens the existing detail dialog with the event from the week answer',async()=>{
 const event=makeEvent({title:'Training mit Dialog',startsAt:at(day(0),17),endsAt:at(day(0),18,30),location:'Sportplatz Nord'});
 const state=backend({weekEvents:[event],listEvents:[{...event,location:'Alter Platz'}]});
 try{
  const grid=await openWeekView();
  const card=within(grid).getByRole('button',{name:/Training mit Dialog/});
  fireEvent.click(card);
  const dialog=await screen.findByRole('dialog');
  await within(dialog).findByText('Anwesenheit');
  assert.ok(within(dialog).getByText('Training mit Dialog'));
  assert.ok(within(dialog).getByText(/Sportplatz Nord/));
  // Schließen über den Dialog-Knopf lässt die Wochenansicht stehen.
  fireEvent.keyDown(dialog,{key:'Escape'});
  await waitFor(()=>assert.equal(screen.queryByRole('dialog'),null));
  assert.ok(screen.getByRole('list',{name:'Termine der Woche'}));
  assert.equal(state.weekCalls.length,1);
 }finally{cleanup();globalThis.fetch=originalFetch;dom.window.localStorage.clear()}
});

test('Wochenansicht: the chosen view is remembered, invalid values fall back to the list',async()=>{
 const events=[makeEvent({title:'Training A',startsAt:at(day(0),17)}),makeEvent({title:'Training B',startsAt:at(day(1),9)})];
 backend({weekEvents:events});
 try{
  dom.window.localStorage.setItem('taktelio.events.view','week');
  await renderEvents();
  assert.ok(await screen.findByRole('list',{name:'Termine der Woche'}));
  assert.equal(screen.getByRole('button',{name:'Woche'}).getAttribute('aria-pressed'),'true');

  // Umschalten auf Liste: Liste sortiert nach Startzeit, Wahl wird gespeichert.
  fireEvent.click(screen.getByRole('button',{name:'Liste'}));
  assert.equal(dom.window.localStorage.getItem('taktelio.events.view'),'list');
  await screen.findByText('Training A');
  assert.equal(screen.queryByRole('list',{name:'Termine der Woche'}),null);

  cleanup();
  dom.window.localStorage.setItem('taktelio.events.view','monat');
  await renderEvents();
  assert.equal(screen.getByRole('button',{name:'Liste'}).getAttribute('aria-pressed'),'true');
  assert.equal(screen.queryByRole('list',{name:'Termine der Woche'}),null);
  await screen.findByText('Training B');
 }finally{cleanup();globalThis.fetch=originalFetch;dom.window.localStorage.clear()}
});

test('Wochenansicht: without a team the existing hint cards replace the grid',async()=>{
 const state=backend({weekEvents:[],teams:[]});
 try{
  await renderEvents();
  await screen.findByText('Noch keine Mannschaft angelegt.');
  fireEvent.click(screen.getByRole('button',{name:'Woche'}));
  assert.equal(screen.queryByRole('list',{name:'Termine der Woche'}),null);
  assert.ok(screen.getByText('Noch keine Mannschaft angelegt.'));
  assert.equal(screen.getByRole('button',{name:'Woche'}).getAttribute('aria-pressed'),'true');
  assert.equal(state.weekCalls.length,0);
 }finally{cleanup();globalThis.fetch=originalFetch;dom.window.localStorage.clear()}
});

test('Wochenansicht: helper formats week ranges, times and the day order',()=>{
 assert.equal(formatWeekRange({startDate:'2026-12-14',endDate:'2026-12-20'}),'14.–20.12.2026');
 assert.equal(formatWeekRange({startDate:'2026-12-28',endDate:'2027-01-03'}),'28.12.2026–03.01.2027');
 assert.equal(formatWeekRange({startDate:'2026-11-30',endDate:'2026-12-06'}),'30.11.–06.12.2026');
 assert.equal(formatWeekRange({startDate:'2027-02-01',endDate:'2027-02-07'}),'01.–07.02.2027');
 assert.equal(formatWeekRange({startDate:'2027-01-25',endDate:'2027-01-31'}),'25.–31.01.2027');
 assert.equal(timeLabel({startsAt:'2026-12-14T16:30:00.000Z',endsAt:'2026-12-14T18:00:00.000Z'},'Europe/Berlin'),'17:30–19:00');
 assert.equal(timeLabel({startsAt:'2026-12-14T16:30:00.000Z',endsAt:null},'Europe/Berlin'),'17:30');
 assert.equal(timeLabel({startsAt:'2026-12-14T16:30:00.000Z',allDay:true},'Europe/Berlin'),'Ganztägig');
 const ordered=[{title:'B',startsAt:'2026-12-14T17:00:00.000Z',endsAt:null},{title:'A',startsAt:'2026-12-14T17:00:00.000Z',endsAt:'2026-12-14T18:00:00.000Z'},{title:'Lang',startsAt:'2026-12-14T17:00:00.000Z',endsAt:'2026-12-14T19:00:00.000Z'},{title:'Früh',startsAt:'2026-12-14T09:00:00.000Z',endsAt:null},{title:'Ganztags',startsAt:'2026-12-14T08:00:00.000Z',allDay:true}].sort(byTime);
 assert.deepEqual(ordered.map(item=>item.title),['Ganztags','Früh','B','A','Lang']);
 assert.equal(isoWeekOfDate('2026-12-14').isoWeek,51);
});

test('Wochenansicht: the open event is refreshed after a reload',async()=>{
 const id='dddddddd-dddd-4ddd-8ddd-dddddddddddd';
 let revision=0;
 const state=backend({weekEvents:()=>{revision+=1;return [makeEvent({id,title:`Training R${revision}`,startsAt:at(day(0),17),endsAt:at(day(0),18,30)})]}});
 const seen=[];
 try{
  const props={workspaceId,selectedId:id,onSelectedEvent:event=>seen.push(event)};
  const view=render(React.createElement(EventsWeek,props));
  await waitFor(()=>assert.ok(seen.some(event=>event.title==='Training R1')));
  view.rerender(React.createElement(EventsWeek,{...props,reloadKey:1}));
  await waitFor(()=>assert.ok(seen.some(event=>event.title==='Training R2')));
  assert.equal(state.weekCalls.length,2);
 }finally{cleanup();globalThis.fetch=originalFetch;dom.window.localStorage.clear()}
});
