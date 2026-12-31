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
const {deviceTimeZone}=await import('../src/components/EventsWeek.jsx');
const {default:Toaster}=await import('../src/components/Toaster.jsx');
const originalFetch=globalThis.fetch;
const workspaceId='11111111-1111-4111-8111-111111111111';
const team={id:'22222222-2222-4222-8222-222222222222',name:'U13',memberCount:2,myRole:'coach'};
const pad=n=>String(n).padStart(2,'0');
const localInput=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
const inDays=(days,hour=18)=>localInput(new Date(Date.now()+days*86400000)).slice(0,11)+pad(hour)+':00';

function backend({role='trainer',events=[],plans=[],boards=[],lineups=[]}={}){
 const state={events:[...events],writes:[],seriesWrites:[],responds:[],imports:[],eventLoads:0,failNextWrite:false,role,plans,boards,lineups};
 globalThis.fetch=async(path,options={})=>{
  const method=options.method||'GET';
  if(path.startsWith('/api/teams'))return Response.json({role:state.role,canManage:true,teams:[team]});
  if(path.startsWith('/api/storage'))return Response.json({records:state.plans.map(p=>({id:p.id,payload:{plan:{title:p.title},criteria:{minutes:60},mode:'hybrid'}})),nextOffset:null});
  if(path.startsWith('/api/tactics/boards')&&method==='GET'){
   const id=new URL(path,'http://local.test').searchParams.get('id');
   return Response.json(id?{board:state.boards.find(entry=>entry.id===id)||null}:{boards:state.boards});
  }
  if(path.startsWith('/api/tactics/lineups')&&method==='GET'){
   const id=new URL(path,'http://local.test').searchParams.get('id');
   return Response.json(id?{lineup:state.lineups.find(entry=>entry.id===id)||null}:{lineups:state.lineups});
  }
  if(path.startsWith('/api/events/respond')){
   const body=JSON.parse(options.body);state.responds.push(body);
   const target=state.events.find(e=>e.id===body.eventId);
   if(target)target.myResponse={status:body.status,note:body.note,updatedAt:new Date().toISOString()};
   return Response.json({ok:true,response:{status:body.status,note:body.note}});
  }
  if(path.startsWith('/api/events/open')){
   const eventId=new URL(path,'https://example.com').searchParams.get('eventId');
   const target=state.events.find(e=>e.id===eventId);
   if(!target)return Response.json({error:'Termin nicht gefunden.'},{status:404});
   const answered=new Set((target.responses||[]).map(r=>r.userId));
   const openPlayers=(target.roster||[]).filter(p=>p.teamRole==='player'&&!answered.has(p.userId)).map(p=>({userId:p.userId,name:p.name,email:null}));
   return Response.json({eventId,openPlayers});
  }
  if(path==='/api/events/series'&&method==='POST'){
   const body=JSON.parse(options.body);
   state.seriesWrites.push(body);
   if(body.action!=='end')throw Error('Unerwartete Serienaktion');
   const before=state.events.length;
   state.events=state.events.filter(e=>e.seriesId!==body.id||e.seriesDate<body.fromDate);
   return Response.json({ok:true,removed:before-state.events.length});
  }
  if(path==='/api/events/import'&&method==='POST'){
   const body=JSON.parse(options.body);state.imports.push(body);
   const existing=new Set(state.events.filter(e=>e.teamId===body.teamId&&e.matchNumber).map(e=>e.matchNumber));
   const created=[],skipped=[];
   for(const item of body.items){
    if(item.matchNumber){
     if(existing.has(item.matchNumber)){skipped.push({matchNumber:item.matchNumber,reason:'exists'});continue;}
     existing.add(item.matchNumber);
    }
    const id='33333333-3333-4333-8333-'+String(state.events.length+1).padStart(12,'0');
    created.push(id);
    state.events.push({id,teamId:body.teamId,teamName:team.name,kind:'match',title:`${item.home} – ${item.away}`,opponent:item.away,isHome:true,competition:item.competition||'',matchNumber:item.matchNumber||'',startsAt:new Date(`${item.date}T${item.time}:00`).toISOString(),endsAt:null,meetAt:null,location:item.venue||'',notes:'',responseDeadline:null,cancelledAt:null,canManage:true,myUserId:'trainer-1',myTeamRole:'coach',myResponse:null,summary:{accepted:0,declined:0,maybe:0,open:2,total:2},roster:[],responses:[]});
   }
   return Response.json({created,skipped});
  }
  if(path.startsWith('/api/events')){
   if(method==='GET'){state.eventLoads++;return Response.json({role:state.role,canManage:state.role!=='player',events:state.events});}
   const body=JSON.parse(options.body);state.writes.push(body);
   if(state.failNextWrite){state.failNextWrite=false;return Response.json({error:'Speichern fehlgeschlagen.'},{status:503})}
   const planOf=id=>state.plans.find(p=>p.id===id)||null;
   const boardOf=id=>state.boards.find(b=>b.id===id)||null;
   const lineupOf=id=>state.lineups.find(l=>l.id===id)||null;
   if(body.action==='create'){
    const id='eeeeeeee-eeee-4eee-8eee-'+String(state.events.length+1).padStart(12,'0');
    state.events.push({id,myTrainingPlan:planOf(body.trainingPlanId),tacticBoard:boardOf(body.tacticBoardId),lineup:lineupOf(body.lineupId),teamId:body.teamId,teamName:'U13',kind:body.kind,title:body.title,startsAt:body.startsAt,endsAt:body.endsAt,meetAt:body.meetAt,location:body.location,notes:body.notes,responseDeadline:body.responseDeadline,cancelledAt:null,canManage:true,myUserId:'trainer-1',myTeamRole:'coach',myResponse:null,summary:{accepted:0,declined:0,maybe:0,open:2,total:2},roster:[{userId:'trainer-1',name:'Trainer',teamRole:'coach'},{userId:'p1',name:'Pia',teamRole:'player'},{userId:'p2',name:'Bea',teamRole:'player'}],responses:[]});
    return Response.json({event:{id},created:true},state.writes.filter(w=>w.requestId===body.requestId).length>1?{status:200}:{status:200});
   }
   const target=state.events.find(e=>e.id===body.id);
   if(!target)return Response.json({error:'Termin nicht gefunden.'},{status:404});
   if(body.action==='update'){
    // Wie der Server: fehlt trainingPlanId, bleibt der bestehende Bezug stehen.
    const plan=body.trainingPlanId===undefined?target.myTrainingPlan:planOf(body.trainingPlanId);
    const board=body.tacticBoardId===undefined?target.tacticBoard:boardOf(body.tacticBoardId);
    const lineup=body.lineupId===undefined?target.lineup:lineupOf(body.lineupId);
    Object.assign(target,{myTrainingPlan:plan,tacticBoard:board,lineup,startsAt:body.startsAt,location:body.location,title:body.title,notes:body.notes,endsAt:body.endsAt,meetAt:body.meetAt,responseDeadline:body.responseDeadline,kind:body.kind});
   }
   if(body.action==='cancel')target.cancelledAt=body.cancelled?new Date().toISOString():null;
   if(body.action==='delete')state.events=state.events.filter(e=>e.id!==body.id);
   return Response.json({ok:true,event:{id:target.id}});
  }
  throw Error('Unexpected request: '+path);
 };
 return state;
}
async function mount({manage=true}={}){
 render(React.createElement(React.Fragment,null,React.createElement(Toaster),React.createElement(Events,{workspaceId})));
 await screen.findByRole('heading',{name:'Termine und Anwesenheit'});
 // Der Anlegen-Knopf erscheint erst, wenn Termine und Mannschaften geladen sind.
 if(manage)await waitFor(()=>{if(!screen.queryByRole('button',{name:'Termin anlegen'}))throw Error('loading')});
 else await waitFor(()=>{if(screen.queryByText('Termine werden geladen …'))throw Error('loading')});
}
const sortKey=events=>[...events].sort((a,b)=>Date.parse(a.startsAt)-Date.parse(b.startsAt)).map(e=>e.title);

test('P5: an empty list produces a game, a moved day and a deleted entry in the right order',async()=>{
 const state=backend();
 globalThis.confirm=()=>true;
 try{
  await mount();
  await screen.findByText('Kein anstehender Termin.');
  fireEvent.click(screen.getByRole('button',{name:'Termin anlegen'}));
  const dialog=await screen.findByRole('dialog');
  fireEvent.change(within(dialog).getByLabelText('Titel'),{target:{value:'Spiel gegen FC Test'}});
  fireEvent.change(within(dialog).getByLabelText('Art'),{target:{value:'match'}});
  fireEvent.change(within(dialog).getByLabelText('Beginn'),{target:{value:inDays(3)}});
  fireEvent.change(within(dialog).getByLabelText('Ort'),{target:{value:'Sportplatz Nord'}});
  fireEvent.click(within(dialog).getByRole('button',{name:'Termin anlegen'}));
  const card=await screen.findByText('Spiel gegen FC Test');
  assert.equal(state.writes.at(-1).kind,'match');
  assert.equal('repeat' in state.writes.at(-1),false);
  assert.equal(state.writes.at(-1).location,'Sportplatz Nord');
  assert.ok(card.closest('[class*=rounded]')||card);

  // Ort und Tag ändern
  fireEvent.click(screen.getByText('Spiel gegen FC Test'));
  await screen.findByRole('button',{name:'Bearbeiten'});
  fireEvent.click(screen.getByRole('button',{name:'Bearbeiten'}));
  const editDialog=await screen.findByRole('dialog');
  assert.equal(within(editDialog).queryByRole('switch',{name:'Wiederholen'}),null);
  fireEvent.change(within(editDialog).getByLabelText('Ort'),{target:{value:'Kunstrasen Süd'}});
  fireEvent.change(within(editDialog).getByLabelText('Beginn'),{target:{value:inDays(1)}});
  fireEvent.click(within(editDialog).getByRole('button',{name:'Änderungen speichern'}));
  await waitFor(()=>assert.equal(state.events[0].location,'Kunstrasen Süd'));
  assert.equal(state.writes.at(-1).startsAt,new Date(inDays(1)).toISOString());

  // Neuladen: Ortszeit und Inhalt bleiben
  cleanup();
  await mount();
  await screen.findByText('Spiel gegen FC Test');
  await screen.findByText(/Kunstrasen Süd/);

  // Entfernen
  fireEvent.click(screen.getByText('Spiel gegen FC Test'));
  await screen.findByRole('button',{name:'Löschen'});
  fireEvent.click(screen.getByRole('button',{name:'Löschen'}));
  await screen.findByText('Kein anstehender Termin.');
  assert.equal(state.events.length,0);
 }finally{cleanup();globalThis.fetch=originalFetch;globalThis.confirm=dom.window.confirm}
});

async function openRepeatForm(){
 await mount();
 fireEvent.click(screen.getByRole('button',{name:'Termin anlegen'}));
 const form=within(await screen.findByRole('dialog'));
 fireEvent.change(form.getByLabelText('Titel'),{target:{value:'Serientraining'}});
 const toggle=form.getByRole('switch',{name:'Wiederholen',checked:false});
 assert.equal(form.queryByLabelText('Rhythmus'),null);
 fireEvent.click(toggle);
 fireEvent.change(form.getByLabelText('Beginn'),{target:{value:'2027-01-04T00:15'}});
 assert.match(form.getByText(/Nächste Termine:/).textContent,/Mo\., 04\.01\.2027, Mo\., 11\.01\.2027/);
 return form;
}

test('Serie: Wochentage folgen dem Beginn und mindestens einer ist nötig',async()=>{
 const state=backend();
 try{
  const form=await openRepeatForm();
  assert.equal(form.getByLabelText('Rhythmus').value,'weekly');
  const days=within(form.getByRole('group',{name:'Wochentage'}));
  assert.equal(days.getAllByRole('button').length,7);
  assert.deepEqual(days.getAllByRole('button',{pressed:true}).map(b=>b.textContent),['Mo']);
  const save=form.getByRole('button',{name:'Termin anlegen'});
  fireEvent.click(days.getByRole('button',{name:'Mo'}));
  fireEvent.click(save);
  await screen.findByText(/mindestens einen Wochentag/);
  assert.equal(state.writes.length,0);
  fireEvent.click(days.getByRole('button',{name:'Do'}));
  fireEvent.click(days.getByRole('button',{name:'Mo'}));
  assert.match(form.getByText(/Nächste Termine:/).textContent,/Mo\., 04\.01\.2027, Do\., 07\.01\.2027/);
  fireEvent.change(form.getByLabelText('Serienende (optional)'),{target:{value:'2027-03-31'}});
  fireEvent.click(save);
  await screen.findByText('Serientraining');
  assert.equal(state.writes.length,1);
  assert.deepEqual(state.writes[0].repeat,{frequency:'weekly',weekdays:[1,4],endsOn:'2027-03-31',timeZone:deviceTimeZone()});
 }finally{cleanup();globalThis.fetch=originalFetch}
});

test('Serie: alle zwei Wochen übernimmt den gewählten Sonntag ohne Planbezug',async()=>{
 const state=backend();
 try{
  const form=await openRepeatForm();
  fireEvent.change(form.getByLabelText('Rhythmus'),{target:{value:'biweekly'}});
  fireEvent.change(form.getByLabelText('Beginn'),{target:{value:'2027-01-10T18:00'}});
  assert.ok(form.getByRole('button',{name:'So',pressed:true}));
  assert.ok(!form.queryByLabelText(/Eigene Einheit/));
  fireEvent.click(form.getByRole('button',{name:'Termin anlegen'}));
  await screen.findByText('Serientraining');
  assert.deepEqual(state.writes[0].repeat,{frequency:'biweekly',weekdays:[7],endsOn:null,timeZone:deviceTimeZone()});
  assert.equal('trainingPlanId' in state.writes[0],false);
 }finally{cleanup();globalThis.fetch=originalFetch}
});

test('Serie: Monatstag und Ende werden vor dem Speichern geprüft',async()=>{
 const state=backend();
 try{
  const form=await openRepeatForm();
  fireEvent.change(form.getByLabelText('Rhythmus'),{target:{value:'monthly'}});
  assert.equal(form.queryByRole('group',{name:'Wochentage'}),null);
  const day=form.getByLabelText('Tag im Monat');
  assert.equal(day.value,'4');
  const save=form.getByRole('button',{name:'Termin anlegen'});
  fireEvent.change(day,{target:{value:'32'}});
  fireEvent.click(save);
  await screen.findByText(/zwischen 1 und 31/);
  assert.equal(state.writes.length,0);
  fireEvent.change(day,{target:{value:'31'}});
  const end=form.getByLabelText('Serienende (optional)');
  fireEvent.change(end,{target:{value:'2027-01-03'}});
  fireEvent.click(save);
  await screen.findByText(/Serienende muss/);
  assert.equal(state.writes.length,0);
  fireEvent.change(end,{target:{value:''}});
  fireEvent.click(save);
  await screen.findByText('Serientraining');
  assert.deepEqual(state.writes[0].repeat,{frequency:'monthly',dayOfMonth:31,endsOn:null,timeZone:deviceTimeZone()});
 }finally{cleanup();globalThis.fetch=originalFetch}
});

test('Serie: nur nach Bestätigung ab dem ursprünglichen Seriendatum beenden',async()=>{
 const series={id:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',frequency:'biweekly',weekdays:[1,4],endsOn:null};
 const event={id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',teamId:team.id,teamName:team.name,kind:'training',title:'Verschobenes Training',
  startsAt:new Date(inDays(3)).toISOString(),canManage:true,myTeamRole:'coach',summary:{accepted:0,maybe:0,declined:0,open:0},
  seriesId:series.id,seriesDate:inDays(2).slice(0,10),series};
 const past={...event,id:'cccccccc-cccc-4ccc-8ccc-cccccccccccc',title:'Früheres Training',startsAt:new Date(inDays(-12)).toISOString(),seriesDate:inDays(-12).slice(0,10)};
 const state=backend({events:[past,event]});
 try{
  await mount();
  const title=screen.getByText(event.title);
  assert.ok(within(title.closest('[data-slot="card"]')).getByRole('img',{name:'Serientermin'}));
  fireEvent.click(title);
  const detail=within(await screen.findByRole('dialog'));
  assert.ok(detail.getByText('Serientermin'));
  const label='Alle zwei Wochen Mo und Do · unbegrenzt';
  assert.ok(detail.getByText(label));
  assert.ok(detail.getByRole('button',{name:'Absagen'}));
  assert.ok(!detail.queryByRole('button',{name:'Löschen'}));
  fireEvent.click(detail.getByRole('button',{name:'Serie'}));
  const dialog=within(await screen.findByRole('dialog',{name:'Serie verwalten'}));
  assert.ok(dialog.getByText(label));
  fireEvent.click(dialog.getByRole('button',{name:'Serie ab hier beenden'}));
  assert.ok(dialog.getByText('Dieser und alle folgenden Termine der Serie werden entfernt. Frühere Termine bleiben.'));
  assert.ok(dialog.getByRole('button',{name:'Abbrechen'}));
  assert.deepEqual(state.seriesWrites,[]);
  fireEvent.click(dialog.getByRole('button',{name:'Bestätigen'}));
  await screen.findByText('Serie beendet.');
  await screen.findByText('Kein anstehender Termin.');
  assert.deepEqual(state.seriesWrites,[{action:'end',id:series.id,fromDate:event.seriesDate}]);
  assert.ok(!screen.queryByRole('dialog'));
  fireEvent.click(screen.getByText('Vergangene Termine (1)'));
  fireEvent.click(screen.getByText(past.title));
  const previous=within(await screen.findByRole('dialog'));
  assert.ok(!previous.queryByRole('button',{name:/^(Serie|Löschen)$/}));
  fireEvent.click(previous.getByRole('button',{name:'Bearbeiten'}));
  const edit=within(await screen.findByRole('dialog',{name:'Termin bearbeiten'}));
  assert.ok(!edit.queryByRole('switch',{name:'Wiederholen'}));
  assert.ok(edit.getByText(/Änderungen gelten nur für diesen Termin/));
 }finally{cleanup();globalThis.fetch=originalFetch}
});

test('Serie: Absagen fragt nach einzelnem Termin oder Serie und lässt die Folgetermine stehen',async()=>{
 const series={id:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',frequency:'weekly',weekdays:[1],endsOn:null};
 const base={teamId:team.id,teamName:team.name,kind:'training',canManage:true,myTeamRole:'coach',summary:{accepted:0,maybe:0,declined:0,open:0},
  seriesId:series.id,series,cancelledAt:null};
 const event={...base,id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',title:'Serientraining',startsAt:new Date(inDays(2)).toISOString(),seriesDate:inDays(2).slice(0,10)};
 const next={...base,id:'dddddddd-dddd-4ddd-8ddd-dddddddddddd',title:'Folgetraining',startsAt:new Date(inDays(9)).toISOString(),seriesDate:inDays(9).slice(0,10)};
 const state=backend({events:[event,next]});
 try{
  await mount();
  fireEvent.click(screen.getByText(event.title));
  const detail=within(await screen.findByRole('dialog'));
  fireEvent.click(detail.getByRole('button',{name:'Absagen'}));
  const ask=within(await screen.findByRole('dialog',{name:'Termin absagen'}));
  assert.ok(ask.getByRole('button',{name:'Nur diesen Termin absagen'}));
  assert.deepEqual(state.writes,[]);
  // Der zweite Weg fuehrt in die Bestaetigung fuer die ganze Serie und schreibt nichts.
  fireEvent.click(ask.getByRole('button',{name:'Serie ab hier beenden'}));
  assert.ok(ask.getByText('Dieser und alle folgenden Termine der Serie werden entfernt. Frühere Termine bleiben.'));
  assert.deepEqual(state.seriesWrites,[]);
  fireEvent.click(ask.getByRole('button',{name:'Abbrechen'}));
  fireEvent.click(detail.getByRole('button',{name:'Absagen'}));
  fireEvent.click(within(await screen.findByRole('dialog',{name:'Termin absagen'})).getByRole('button',{name:'Nur diesen Termin absagen'}));
  await waitFor(()=>assert.ok(state.events.find(e=>e.id===event.id).cancelledAt));
  assert.equal(state.writes.at(-1).action,'cancel');
  assert.equal(state.writes.at(-1).cancelled,true);
  assert.deepEqual(state.seriesWrites,[]);
  assert.equal(state.events.find(e=>e.id===next.id).cancelledAt,null);
  assert.ok(await screen.findByText(next.title));
 }finally{cleanup();globalThis.fetch=originalFetch}
});

test('P5: a failed save keeps the dialog open with the entered values',async()=>{
 const state=backend();
 try{
  await mount();
  fireEvent.click(screen.getByRole('button',{name:'Termin anlegen'}));
  const dialog=await screen.findByRole('dialog');
  fireEvent.change(within(dialog).getByLabelText('Titel'),{target:{value:'Training mit Fehler'}});
  fireEvent.change(within(dialog).getByLabelText('Ort'),{target:{value:'Halle 2'}});
  state.failNextWrite=true;
  fireEvent.click(within(dialog).getByRole('button',{name:'Termin anlegen'}));
  await screen.findByText('Speichern fehlgeschlagen.');
  assert.ok(screen.getByRole('dialog'));
  assert.equal(within(dialog).getByLabelText('Titel').value,'Training mit Fehler');
  assert.equal(within(dialog).getByLabelText('Ort').value,'Halle 2');
  // Korrigieren und erneut speichern nutzt dieselbe Kennung.
  fireEvent.click(within(dialog).getByRole('button',{name:'Termin anlegen'}));
  await screen.findByText('Training mit Fehler');
  assert.equal(state.writes[0].requestId,state.writes[1].requestId);
 }finally{cleanup();globalThis.fetch=originalFetch}
});

test('P5: sorting puts the nearer day first after a move across days',async()=>{
 const state=backend();
 try{
  await mount();
  for(const [title,day] of [['Später',5],['Früher',2]]){
   fireEvent.click(screen.getByRole('button',{name:'Termin anlegen'}));
   const dialog=await screen.findByRole('dialog');
   fireEvent.change(within(dialog).getByLabelText('Titel'),{target:{value:title}});
   fireEvent.change(within(dialog).getByLabelText('Beginn'),{target:{value:inDays(day)}});
   fireEvent.click(within(dialog).getByRole('button',{name:'Termin anlegen'}));
   await screen.findByText(title);
  }
  assert.deepEqual(sortKey(state.events),['Früher','Später']);
  // Den späteren Termin auf einen früheren Tag verschieben.
  fireEvent.click(screen.getByText('Später'));
  await screen.findByRole('button',{name:'Bearbeiten'});
  fireEvent.click(screen.getByRole('button',{name:'Bearbeiten'}));
  const dialog=await screen.findByRole('dialog');
  fireEvent.change(within(dialog).getByLabelText('Beginn'),{target:{value:inDays(1)}});
  fireEvent.click(within(dialog).getByRole('button',{name:'Änderungen speichern'}));
  await waitFor(()=>assert.ok(Date.parse(state.events.find(e=>e.title==='Später').startsAt)<Date.parse(state.events.find(e=>e.title==='Früher').startsAt)));
 }finally{cleanup();globalThis.fetch=originalFetch}
});

test('P5: a player answers two games separately and the trainer sees what is open',async()=>{
 const base={teamId:team.id,teamName:'U13',kind:'match',endsAt:null,meetAt:null,responseDeadline:null,cancelledAt:null,myResponse:null};
 const events=[
  {...base,id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',title:'Spiel Eins',startsAt:new Date(Date.now()+2*86400000).toISOString(),location:'Platz A',notes:'',summary:{accepted:0,declined:0,maybe:0,open:3,total:3},
   canManage:false,myUserId:'p1',myTeamRole:'player',roster:[{userId:'p1',name:'Pia',teamRole:'player'},{userId:'p2',name:'Bea',teamRole:'player'},{userId:'p3',name:'Cem',teamRole:'player'}],responses:[]},
  {...base,id:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',title:'Spiel Zwei',startsAt:new Date(Date.now()+3*86400000).toISOString(),location:'Platz B',notes:'',summary:{accepted:0,declined:0,maybe:0,open:3,total:3},
   canManage:false,myUserId:'p1',myTeamRole:'player',roster:[{userId:'p1',name:'Pia',teamRole:'player'},{userId:'p2',name:'Bea',teamRole:'player'},{userId:'p3',name:'Cem',teamRole:'player'}],responses:[]},
 ];
 const state=backend({role:'player',events});
 try{
  await mount({manage:false});
  await screen.findByText('Spiel Eins');
  await screen.findByText('Spiel Zwei');
  const cards=screen.getAllByRole('group',{name:'Deine Rückmeldung'});
  assert.equal(cards.length,2);
  fireEvent.click(within(cards[0]).getByRole('button',{name:/Zusage/}));
  await waitFor(()=>assert.equal(state.responds.length,1));
  assert.equal(state.responds[0].eventId,events[0].id);
  assert.equal(state.responds[0].status,'accepted');
  fireEvent.click(within(cards[1]).getByRole('button',{name:/Absage/}));
  // Absage fragt zuerst nach einem Grund.
  const reasonDialog=await screen.findByRole('dialog');
  assert.equal(state.responds.length,1);
  fireEvent.change(within(reasonDialog).getByLabelText('Grund'),{target:{value:'Bin krank'}});
  fireEvent.click(within(reasonDialog).getByRole('button',{name:'Absage senden'}));
  await waitFor(()=>assert.equal(state.responds.length,2));
  assert.equal(state.responds[1].eventId,events[1].id);
  assert.equal(state.responds[1].status,'declined');
  assert.equal(state.responds[1].note,'Bin krank');
 }finally{cleanup();globalThis.fetch=originalFetch}
});

test('P5: maybe asks for an optional reason and cancelling sends nothing',async()=>{
 const event={id:'10101010-1010-4010-8010-101010101010',teamId:team.id,teamName:'U13',kind:'training',title:'Training offen',startsAt:new Date(Date.now()+2*86400000).toISOString(),endsAt:null,meetAt:null,location:'Platz',notes:'',responseDeadline:null,cancelledAt:null,canManage:false,myUserId:'p1',myTeamRole:'player',myResponse:null,myTrainingPlan:null,summary:{accepted:0,declined:0,maybe:0,open:1,total:1},roster:[{userId:'p1',name:'Pia',teamRole:'player'}],responses:[]};
 const state=backend({role:'player',events:[event]});
 try{
  await mount({manage:false});
  await screen.findByText('Training offen');
  const group=screen.getByRole('group',{name:'Deine Rückmeldung'});
  fireEvent.click(within(group).getByRole('button',{name:/Vielleicht/}));
  const dialog=await screen.findByRole('dialog');
  assert.ok(within(dialog).getByText('Grund für Vielleicht'));
  fireEvent.click(within(dialog).getByRole('button',{name:'Abbrechen'}));
  await waitFor(()=>assert.equal(screen.queryByRole('dialog'),null));
  assert.equal(state.responds.length,0);
  // Ohne Eingabe lässt sich Vielleicht trotzdem senden.
  fireEvent.click(within(group).getByRole('button',{name:/Vielleicht/}));
  const second=await screen.findByRole('dialog');
  fireEvent.click(within(second).getByRole('button',{name:'Vielleicht senden'}));
  await waitFor(()=>assert.equal(state.responds.length,1));
  assert.equal(state.responds[0].status,'maybe');
  assert.equal(state.responds[0].note,'');
 }finally{cleanup();globalThis.fetch=originalFetch}
});

test('P5: an existing note can be saved without changing the response',async()=>{
 const event={id:'12121212-1212-4212-8212-121212121212',teamId:team.id,teamName:'U13',kind:'training',title:'Training mit Hinweis',startsAt:new Date(Date.now()+2*86400000).toISOString(),endsAt:null,meetAt:null,location:'Platz',notes:'',responseDeadline:null,cancelledAt:null,canManage:false,myUserId:'p1',myTeamRole:'player',myResponse:{status:'accepted',note:'',updatedAt:new Date().toISOString()},myTrainingPlan:null,summary:{accepted:1,declined:0,maybe:0,open:0,total:1},roster:[{userId:'p1',name:'Pia',teamRole:'player'}],responses:[{userId:'p1',name:'Pia',status:'accepted',note:''}]};
 const state=backend({role:'player',events:[event]});
 try{
  await mount({manage:false});
  await screen.findByText('Training mit Hinweis');
  fireEvent.click(screen.getByText('Training mit Hinweis'));
  const dialog=await screen.findByRole('dialog');
  const save=within(dialog).getByRole('button',{name:'Hinweis speichern'});
  assert.equal(save.disabled,true);
  fireEvent.change(within(dialog).getByLabelText('Hinweis zur Rückmeldung'),{target:{value:'Komme 10 Minuten später'}});
  assert.equal(save.disabled,false);
  fireEvent.click(save);
  await waitFor(()=>assert.equal(state.responds.length,1));
  assert.equal(state.responds[0].status,'accepted');
  assert.equal(state.responds[0].note,'Komme 10 Minuten später');
  await screen.findByText('Hinweis gespeichert.');
 }finally{cleanup();globalThis.fetch=originalFetch}
});

test('P5: the trainer sees the reason a player gave',async()=>{
 const event={id:'13131313-1313-4313-8313-131313131313',teamId:team.id,teamName:'U13',kind:'match',title:'Spiel mit Grund',startsAt:new Date(Date.now()+2*86400000).toISOString(),endsAt:null,meetAt:null,location:'Platz',notes:'',responseDeadline:null,cancelledAt:null,canManage:true,myUserId:'coach-1',myTeamRole:'coach',myResponse:null,myTrainingPlan:null,summary:{accepted:0,declined:1,maybe:0,open:0,total:1},roster:[{userId:'p2',name:'Bea',teamRole:'player'}],responses:[{userId:'p2',name:'Bea',status:'declined',note:'Krank'}]};
 backend({events:[event]});
 try{
  await mount();
  await screen.findByText('Spiel mit Grund');
  fireEvent.click(screen.getByText('Spiel mit Grund'));
  const dialog=await screen.findByRole('dialog');
  await within(dialog).findByText('Anwesenheit');
  assert.ok(within(dialog).getByText('Krank'));
 }finally{cleanup();globalThis.fetch=originalFetch}
});

test('P5: a cancelled game stays visible but closed for answers',async()=>{
 const cancelledAt=new Date().toISOString();
 const _state=backend({role:'player',events:[{id:'cccccccc-cccc-4ccc-8ccc-cccccccccccc',teamId:team.id,teamName:'U13',kind:'match',title:'Ausgefallen',startsAt:new Date(Date.now()+2*86400000).toISOString(),endsAt:null,meetAt:null,location:'Platz',notes:'',responseDeadline:null,cancelledAt,canManage:false,myUserId:'p1',myTeamRole:'player',myResponse:null,summary:{accepted:0,declined:0,maybe:0,open:1,total:1},roster:[{userId:'p1',name:'Pia',teamRole:'player'}],responses:[]}]});
 try{
  await mount({manage:false});
  await screen.findByText('Ausgefallen');
  await screen.findByText('Dieser Termin wurde abgesagt.');
  assert.equal(screen.queryByRole('group',{name:'Deine Rückmeldung'}),null);
 }finally{cleanup();globalThis.fetch=originalFetch}
});

test('P5: the trainer sees open answers after a reload',async()=>{
 const event={id:'dddddddd-dddd-4ddd-8ddd-dddddddddddd',teamId:team.id,teamName:'U13',kind:'match',title:'Spiel Samstag',startsAt:new Date(Date.now()+2*86400000).toISOString(),endsAt:null,meetAt:null,location:'Platz',notes:'',responseDeadline:null,cancelledAt:null,canManage:true,myUserId:'coach-1',myTeamRole:'coach',myResponse:null,summary:{accepted:1,declined:1,maybe:0,open:1,total:3},roster:[{userId:'p1',name:'Pia',teamRole:'player'},{userId:'p2',name:'Bea',teamRole:'player'},{userId:'p3',name:'Cem',teamRole:'player'}],responses:[{userId:'p1',name:'Pia',status:'accepted',note:''},{userId:'p2',name:'Bea',status:'declined',note:''}]};
 const _state=backend({events:[event]});
 try{
  await mount();
  await screen.findByText('Spiel Samstag');
  fireEvent.click(screen.getByText('Spiel Samstag'));
  const dialog=await screen.findByRole('dialog');
  await within(dialog).findByText('Anwesenheit');
  assert.match(within(dialog).getByText(/1 zu · 0 vielleicht · 1 ab · 1 offen/).textContent,/1 offen/);
  assert.ok(within(dialog).getByText('Offen'));
  assert.equal(within(dialog).getAllByText('Zugesagt').length,1);
  assert.equal(within(dialog).getAllByText('Abgesagt').length,1);
 }finally{cleanup();globalThis.fetch=originalFetch}
});

test('P5: a coach is not offered response buttons the server would reject',async()=>{
 const event={id:'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',teamId:team.id,teamName:'U13',kind:'match',title:'Spiel Sonntag',startsAt:new Date(Date.now()+2*86400000).toISOString(),endsAt:null,meetAt:null,location:'Platz',notes:'',responseDeadline:null,cancelledAt:null,canManage:true,myUserId:'coach-1',myTeamRole:'coach',myResponse:null,summary:{accepted:0,declined:0,maybe:0,open:1,total:1},roster:[{userId:'p1',name:'Pia',teamRole:'player'}],responses:[]};
 const _state=backend({events:[event]});
 try{
  await mount();
  await screen.findByText('Spiel Sonntag');
  assert.equal(screen.queryByRole('group',{name:'Deine Rückmeldung'}),null);
 }finally{cleanup();globalThis.fetch=originalFetch}
});

test('P5: cancelling from the detail view marks the game and keeps it visible',async()=>{
 const event={id:'ffffffff-ffff-4fff-8fff-ffffffffffff',teamId:team.id,teamName:'U13',kind:'match',title:'Spiel Montag',startsAt:new Date(Date.now()+2*86400000).toISOString(),endsAt:null,meetAt:null,location:'Platz',notes:'',responseDeadline:null,cancelledAt:null,canManage:true,myUserId:'coach-1',myTeamRole:'coach',myResponse:null,summary:{accepted:0,declined:0,maybe:0,open:1,total:1},roster:[{userId:'p1',name:'Pia',teamRole:'player'}],responses:[]};
 const state=backend({events:[event]});
 try{
  await mount();
  await screen.findByText('Spiel Montag');
  fireEvent.click(screen.getByText('Spiel Montag'));
  const dialog=await screen.findByRole('dialog');
  fireEvent.click(within(dialog).getByRole('button',{name:'Absagen'}));
  await waitFor(()=>assert.ok(state.events[0].cancelledAt));
  const write=state.writes.at(-1);
  assert.equal(write.action,'cancel');
  assert.equal(write.id,event.id);
  assert.equal(write.cancelled,true);
  // Nach dem Neuladen bleibt die Absage sichtbar.
  cleanup();
  await mount();
  await screen.findByText('Spiel Montag');
  await screen.findByText('Abgesagt');
 }finally{cleanup();globalThis.fetch=originalFetch}
});

test('P6: the coach links an own plan to an event and opens it from there',async()=>{
 const plan={id:'99999999-9999-4999-8999-999999999999',title:'Passspiel Dienstag'};
 const state=backend({plans:[plan]});
 let opened=null;
 try{
  render(React.createElement(React.Fragment,null,React.createElement(Toaster),React.createElement(Events,{workspaceId,onOpenPlan:id=>{opened=id}})));
  await screen.findByRole('heading',{name:'Termine und Anwesenheit'});
  await waitFor(()=>{if(!screen.queryByRole('button',{name:'Termin anlegen'}))throw Error('loading')});
  fireEvent.click(screen.getByRole('button',{name:'Termin anlegen'}));
  const dialog=await screen.findByRole('dialog');
  fireEvent.change(within(dialog).getByLabelText('Titel'),{target:{value:'Training mit Plan'}});
  fireEvent.change(within(dialog).getByLabelText(/Eigene Einheit/),{target:{value:plan.id}});
  fireEvent.click(within(dialog).getByRole('button',{name:'Termin anlegen'}));
  await screen.findByText('Training mit Plan');
  assert.equal(state.writes.at(-1).trainingPlanId,plan.id);
  assert.deepEqual(state.events[0].myTrainingPlan,plan);

  // Der Plan ist aus dem Termin heraus erreichbar.
  fireEvent.click(screen.getByText('Training mit Plan'));
  const detail=await screen.findByRole('dialog');
  await within(detail).findByText('Deine Einheit');
  assert.ok(within(detail).getByText('Passspiel Dienstag'));
  fireEvent.click(within(detail).getByRole('button',{name:'Plan öffnen'}));
  await waitFor(()=>assert.equal(opened,plan.id));
  assert.equal(screen.queryByRole('dialog'),null);
 }finally{cleanup();globalThis.fetch=originalFetch}
});

test('P6: a player sees the event without any hint of the coach plan',async()=>{
 const event={id:'abababab-abab-4bab-8bab-abababababab',teamId:team.id,teamName:'U13',kind:'training',title:'Training ohne Plananzeige',startsAt:new Date(Date.now()+2*86400000).toISOString(),endsAt:null,meetAt:null,location:'Platz',notes:'',responseDeadline:null,cancelledAt:null,canManage:false,myUserId:'p1',myTeamRole:'player',myResponse:null,myTrainingPlan:null,summary:{accepted:0,declined:0,maybe:0,open:1,total:1},roster:[{userId:'p1',name:'Pia',teamRole:'player'}],responses:[]};
 const _state=backend({role:'player',events:[event],plans:[{id:'99999999-9999-4999-8999-999999999999',title:'Geheim'}]});
 try{
  await mount({manage:false});
  await screen.findByText('Training ohne Plananzeige');
  fireEvent.click(screen.getByText('Training ohne Plananzeige'));
  const dialog=await screen.findByRole('dialog');
  await within(dialog).findByText('Anwesenheit');
  assert.equal(within(dialog).queryByText('Deine Einheit'),null);
  assert.equal(within(dialog).queryByText('Geheim'),null);
  assert.equal(within(dialog).queryByRole('button',{name:'Plan öffnen'}),null);
 }finally{cleanup();globalThis.fetch=originalFetch}
});

test('P6: editing an event without an own plan link leaves a foreign link untouched',async()=>{
 const event={id:'cdcdcdcd-cdcd-4dcd-8dcd-cdcdcdcdcdcd',teamId:team.id,teamName:'U13',kind:'training',title:'Training mit fremdem Plan',startsAt:new Date(Date.now()+2*86400000).toISOString(),endsAt:null,meetAt:null,location:'Platz',notes:'',responseDeadline:null,cancelledAt:null,canManage:true,myUserId:'admin-1',myTeamRole:null,myResponse:null,myTrainingPlan:null,summary:{accepted:0,declined:0,maybe:0,open:1,total:1},roster:[{userId:'coach-1',name:'Trainer',teamRole:'coach'}],responses:[]};
 const state=backend({role:'admin',events:[event],plans:[{id:'99999999-9999-4999-8999-999999999999',title:'Eigene Einheit'}]});
 try{
  await mount();
  await screen.findByText('Training mit fremdem Plan');
  fireEvent.click(screen.getByText('Training mit fremdem Plan'));
  await screen.findByRole('button',{name:'Bearbeiten'});
  fireEvent.click(screen.getByRole('button',{name:'Bearbeiten'}));
  const dialog=await screen.findByRole('dialog');
  fireEvent.change(within(dialog).getByLabelText('Titel'),{target:{value:'Training umbenannt'}});
  fireEvent.click(within(dialog).getByRole('button',{name:'Änderungen speichern'}));
  await waitFor(()=>assert.equal(state.events[0].title,'Training umbenannt'));
  assert.equal('trainingPlanId' in state.writes.at(-1),false);
 }finally{cleanup();globalThis.fetch=originalFetch}
});

test('P5: all past events are listed, not only the first twenty',async()=>{
 const day=86400000;
 const events=Array.from({length:22},(_,index)=>({
  id:`ffffffff-ffff-4fff-8fff-${String(index+1).padStart(12,'0')}`,
  teamId:team.id,teamName:'U13',kind:'training',title:`Alt ${index+1}`,
  startsAt:new Date(Date.now()-(index+2)*day-2*3600000).toISOString(),
  endsAt:new Date(Date.now()-(index+2)*day-3600000).toISOString(),
  meetAt:null,location:'',notes:'',responseDeadline:null,cancelledAt:null,canManage:true,myUserId:'coach-1',myTeamRole:'coach',myResponse:null,myTrainingPlan:null,
  summary:{accepted:0,declined:0,maybe:0,open:1,total:1},roster:[],responses:[],
 }));
 backend({events});
 try{
  await mount();
  await screen.findByText('Vergangene Termine (22)');
  assert.ok(screen.getByText(/Alt 22/));
 }finally{cleanup();globalThis.fetch=originalFetch}
});

test('P5: an event without an end stays upcoming until its day is over',async()=>{
 const start=new Date();start.setHours(10,0,0,0);
 const event={id:'aeaeaeae-aeae-4eae-8eae-aeaeaeaeaeae',teamId:team.id,teamName:'U13',kind:'training',title:'Training heute ohne Ende',startsAt:start.toISOString(),endsAt:null,meetAt:null,location:'',notes:'',responseDeadline:null,cancelledAt:null,canManage:true,myUserId:'coach-1',myTeamRole:'coach',myResponse:null,myTrainingPlan:null,summary:{accepted:0,declined:0,maybe:0,open:1,total:1},roster:[],responses:[]};
 backend({events:[event]});
 try{
  await mount();
  await screen.findByText('Training heute ohne Ende');
  assert.equal(screen.queryByText(/Vergangene Termine/),null);
 }finally{cleanup();globalThis.fetch=originalFetch}
});

test('P7: a coach attaches lineup and tactic board to an event and opens them from the detail view',async()=>{
 const lineup={id:'11111111-1111-4111-8111-111111111111',name:'Startelf Spieltag',teamName:null,formation:'4-4-2',slots:Array.from({length:11},()=>({}))};
 const board={id:'22222222-2222-4222-8222-222222222222',name:'Ecke links',teamName:null,formation:'4-4-2',diagram:{objects:[],arrows:[]}};
 const state=backend({lineups:[lineup],boards:[board]});
 const opened=[];
 try{
  render(React.createElement(React.Fragment,null,React.createElement(Toaster),React.createElement(Events,{workspaceId,onOpenTactic:(kind,id)=>opened.push({kind,id})})));
  await screen.findByRole('heading',{name:'Termine und Anwesenheit'});
  await waitFor(()=>{if(!screen.queryByRole('button',{name:'Termin anlegen'}))throw Error('loading')});
  fireEvent.click(screen.getByRole('button',{name:'Termin anlegen'}));
  const dialog=await screen.findByRole('dialog');
  await waitFor(()=>assert.equal(within(dialog).getByLabelText(/Aufstellung/).options.length,2));
  fireEvent.change(within(dialog).getByLabelText('Titel'),{target:{value:'Spiel mit Planung'}});
  fireEvent.change(within(dialog).getByLabelText(/Aufstellung/),{target:{value:lineup.id}});
  fireEvent.change(within(dialog).getByLabelText(/Taktikboard/),{target:{value:board.id}});
  fireEvent.click(within(dialog).getByRole('button',{name:'Termin anlegen'}));
  await screen.findByText('Spiel mit Planung');
  assert.equal(state.writes[0].lineupId,lineup.id);
  assert.equal(state.writes[0].tacticBoardId,board.id);
  fireEvent.click(screen.getAllByText('Spiel mit Planung')[0]);
  let detail=await screen.findByRole('dialog');
  await within(detail).findByText('Aufstellung und Taktik');
  assert.ok(within(detail).getByText('Startelf Spieltag'));
  assert.ok(within(detail).getByText('Ecke links'));
  fireEvent.click(within(detail).getAllByRole('button',{name:'Öffnen'})[0]);
  await screen.findByRole('heading',{name:'Aufstellung: Startelf Spieltag'});
  assert.equal(opened.length,0);
  assert.ok(screen.getByRole('button',{name:'In Taktik bearbeiten'}));
  fireEvent.click(screen.getByRole('button',{name:'In Taktik bearbeiten'}));
  await waitFor(()=>assert.deepEqual(opened,[{kind:'lineup',id:lineup.id}]));
  fireEvent.click(screen.getAllByText('Spiel mit Planung')[0]);
  detail=await screen.findByRole('dialog');
  fireEvent.click(within(detail).getAllByRole('button',{name:'Öffnen'})[1]);
  await screen.findByRole('heading',{name:'Taktikboard: Ecke links'});
  assert.equal(opened.length,1);
  fireEvent.click(screen.getAllByRole('button',{name:'Schließen'})[0]);
  await waitFor(()=>assert.equal(screen.queryByRole('heading',{name:'Taktikboard: Ecke links'}),null));
  assert.ok(screen.getByRole('heading',{name:'Termine und Anwesenheit'}));
 }finally{cleanup();globalThis.fetch=originalFetch}
});

const SAMPLE=['So, 24.01.27 | 15:15\tKreisfreundschaftsspiele\tFS | 260007374',
 'SV Blau-Weiß Hand e.V.\t:\tSC 27 Bergisch Gladbach\t:\tZum Spiel',
 'Kunstrasenplatz, SRG-Sportpark, St.-Konrad-Str. 14, 51469 Bergisch Gladbach',
 'So, 31.01.27 | 15:15\tKreisfreundschaftsspiele\tFS | 260007384',
 'SC 27 Bergisch Gladbach\t:\tDJK SSV Ommerborn Sand 1. Herren\t:\tZum Spiel',
 'Kunstrasenplatz, SC 27 Bergisch Gladbach Kunstrasen, Saaler Mühle, 51429 Bergisch Gladbach'].join('\n');
async function openImport(state){
 await mount();
 fireEvent.click(screen.getByRole('button',{name:'Spielplan einfügen'}));
 return within(await screen.findByRole('dialog',{name:'Spielplan einfügen'}));
}

test('Spielplan: leerer Text zeigt keinen Hinweis, Text ohne Spielplan eine Meldung',async()=>{
 backend();
 try{
  const dialog=await openImport();
  assert.equal(dialog.getByLabelText('Mannschaft').value,team.id);
  const field=dialog.getByLabelText('Spielplan');
  assert.equal(dialog.queryByText(/Spiele erkannt/),null);
  assert.equal(dialog.queryByText(/Kein Spielplan erkannt/),null);
  fireEvent.change(field,{target:{value:'Nur ein beliebiger Text ohne Spielplan'}});
  dialog.getByText('Kein Spielplan erkannt. Bitte die Tabelle auf fussball.de markieren und kopieren.');
 }finally{cleanup();globalThis.fetch=originalFetch}
});

test('Spielplan: erkannte Spiele, Abwählen sendet nur das verbleibende und lädt neu',async()=>{
 const state=backend();
 try{
  const dialog=await openImport();
  const loadsBefore=state.eventLoads;
  fireEvent.change(dialog.getByLabelText('Spielplan'),{target:{value:SAMPLE}});
  dialog.getByText('2 Spiele erkannt');
  // Auf fussball.de steht der Vereinsname, nicht "U13": erst wählen, dann sind die Häkchen da.
  assert.equal(dialog.getByRole('button',{name:'0 Spiele importieren'}).disabled,true);
  const own=dialog.getByLabelText('Eigene Mannschaft im Spielplan');
  assert.equal(own.value,'');
  fireEvent.change(own,{target:{value:'SC 27 Bergisch Gladbach'}});
  const boxes=dialog.getAllByRole('checkbox');
  assert.equal(boxes.length,2);
  assert.ok(boxes.every(box=>box.checked&&!box.disabled));
  dialog.getByText(/24\.01\.2027 · 15:15/);
  fireEvent.click(dialog.getByRole('checkbox',{name:'SV Blau-Weiß Hand e.V. – SC 27 Bergisch Gladbach'}));
  fireEvent.click(dialog.getByRole('button',{name:'1 Spiel importieren'}));
  await screen.findByText('1 Spiel importiert.');
  assert.equal(state.imports.length,1);
  assert.equal(state.imports[0].teamId,team.id);
  assert.equal(state.imports[0].teamName,'SC 27 Bergisch Gladbach');
  assert.deepEqual(state.imports[0].items.map(item=>item.matchNumber),['260007384']);
  await waitFor(()=>assert.ok(state.eventLoads>loadsBefore));
  await waitFor(()=>assert.equal(screen.queryByRole('dialog'),null));
 }finally{cleanup();globalThis.fetch=originalFetch}
});

test('Spielplan: schon vorhandene Spielnummer ist deaktiviert und markiert',async()=>{
 const existing={id:'77777777-7777-4777-8777-777777777777',teamId:team.id,teamName:'U13',kind:'match',title:'Alt Spiel',matchNumber:'260007374',opponent:'SC 27 Bergisch Gladbach',isHome:true,competition:'Kreisfreundschaftsspiele',startsAt:new Date(Date.now()+5*86400000).toISOString(),endsAt:null,meetAt:null,location:'Platz',notes:'',responseDeadline:null,cancelledAt:null,canManage:true,myUserId:'trainer-1',myTeamRole:'coach',myResponse:null,summary:{accepted:0,declined:0,maybe:0,open:1,total:1},roster:[],responses:[]};
 const state=backend({events:[existing]});
 try{
  const dialog=await openImport();
  fireEvent.change(dialog.getByLabelText('Spielplan'),{target:{value:SAMPLE}});
  fireEvent.change(dialog.getByLabelText('Eigene Mannschaft im Spielplan'),{target:{value:'SC 27 Bergisch Gladbach'}});
  const blocked=dialog.getByRole('checkbox',{name:'SV Blau-Weiß Hand e.V. – SC 27 Bergisch Gladbach'});
  assert.equal(blocked.disabled,true);
  assert.equal(blocked.checked,false);
  dialog.getByText('schon vorhanden');
  // Zwischenzeitlich kommt dieselbe Spielnummer auf dem Server dazu.
  state.events.push({...existing,id:'88888888-8888-4888-8888-888888888888',matchNumber:'260007384',title:'Alt Spiel Zwei'});
  fireEvent.click(dialog.getByRole('button',{name:'1 Spiel importieren'}));
  await screen.findByText('0 Spiele importiert. 1 schon vorhanden.');
  assert.deepEqual(state.imports[0].items.map(item=>item.matchNumber),['260007384']);
 }finally{cleanup();globalThis.fetch=originalFetch}
});

test('Spielplan: Paarung ohne eigene Mannschaft bleibt aus',async()=>{
 backend();
 try{
  const dialog=await openImport();
  const text=['So, 24.01.27 | 15:15\tKreisliga A\tME | 260007374','SC 27 Bergisch Gladbach\t:\tDJK Dürscheid','So, 31.01.27 | 13:00\tKreisliga A\tME | 260007375','SV Blau-Weiß Hand e.V.\t:\tTuS Moitzfeld'].join('\n');
  fireEvent.change(dialog.getByLabelText('Spielplan'),{target:{value:text}});
  fireEvent.change(dialog.getByLabelText('Eigene Mannschaft im Spielplan'),{target:{value:'SC 27 Bergisch Gladbach'}});
  const fremd=dialog.getByRole('checkbox',{name:'SV Blau-Weiß Hand e.V. – TuS Moitzfeld'});
  assert.equal(fremd.disabled,true);
  assert.equal(fremd.checked,false);
  dialog.getByText('andere Mannschaft');
  dialog.getByRole('button',{name:'1 Spiel importieren'});
 }finally{cleanup();globalThis.fetch=originalFetch}
});

test('Spielplan: Termin-Detail zeigt Heimspiel oder Auswärtsspiel und Spielnummer',async()=>{
 const base={teamId:team.id,teamName:'U13',kind:'match',competition:'Kreisfreundschaftsspiele',matchNumber:'260007374',opponent:'SC 27 Bergisch Gladbach',startsAt:new Date(Date.now()+2*86400000).toISOString(),endsAt:null,meetAt:null,location:'Kunstrasen',notes:'',responseDeadline:null,cancelledAt:null,canManage:true,myUserId:'trainer-1',myTeamRole:'coach',myResponse:null,summary:{accepted:0,declined:0,maybe:0,open:1,total:1},roster:[],responses:[]};
 backend({events:[
  {...base,id:'66666666-6666-4666-8666-666666666666',title:'U13 – SC 27 Bergisch Gladbach',isHome:true},
  {...base,id:'55555555-5555-4555-8555-555555555555',title:'SC 27 Bergisch Gladbach – U13',isHome:false},
 ]});
 try{
  await mount();
  fireEvent.click(screen.getByText('U13 – SC 27 Bergisch Gladbach'));
  let detail=within(await screen.findByRole('dialog'));
  detail.getByText('Heimspiel');
  detail.getByText('Kreisfreundschaftsspiele · Spielnr. 260007374');
  fireEvent.click(detail.getByRole('button',{name:'Schließen'}));
  await waitFor(()=>assert.equal(screen.queryByRole('dialog'),null));
  fireEvent.click(screen.getByText('SC 27 Bergisch Gladbach – U13'));
  detail=within(await screen.findByRole('dialog'));
  detail.getByText('Auswärtsspiel');
 }finally{cleanup();globalThis.fetch=originalFetch}
});
