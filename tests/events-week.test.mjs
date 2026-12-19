import {test} from 'node:test';
import assert from 'node:assert/strict';
import {eventsApi} from '../worker/events.mjs';
import {weekRange,weekDays,groupEventsByDay,isoWeekOfDate,localDate,validTimeZone} from '../shared/events.mjs';
import {ws,coachId,piaId,beaId,eventIds,weekEvents,mixedResponses,withWeekStub} from './fixtures/week-events.mjs';

// Wochenansicht: Datenquelle für GET /api/events/week. Testdaten und
// Supabase-Stub stehen in tests/fixtures/week-events.mjs.

const req=path=>new Request('https://example.com'+path,{method:'GET',headers:{cookie:'__Host-trainer-access=token','x-workspace-id':ws}});

const evMonLate=eventIds.monLate,evMonEarly=eventIds.monEarly,evPrevSun=eventIds.prevSun,evNextMon=eventIds.nextMon;

test('week range helper resolves start date, ISO week and the surrounding UTC bounds',()=>{
 const fromDate=weekRange('2026-12-14',{timeZone:'Europe/Berlin'});
 const fromIso=weekRange('2026-W51',{timeZone:'Europe/Berlin'});
 const fromMidWeek=weekRange('2026-12-17',{timeZone:'Europe/Berlin'});
 assert.deepEqual(fromIso,fromDate);
 assert.deepEqual(fromMidWeek,fromDate);
 assert.equal(fromDate.isoYear,2026);
 assert.equal(fromDate.isoWeek,51);
 assert.equal(fromDate.startDate,'2026-12-14');
 assert.equal(fromDate.endDate,'2026-12-20');
 assert.equal(fromDate.timeZone,'Europe/Berlin');
 // Montag 00:00 Berlin (UTC+1) bis Sonntag 23:59:59.999 Berlin.
 assert.equal(fromDate.from,'2026-12-13T23:00:00.000Z');
 assert.equal(fromDate.to,'2026-12-20T22:59:59.999Z');
 // Ohne Parameter die Woche des angegebenen "jetzt".
 assert.deepEqual(weekRange(null,{timeZone:'Europe/Berlin',now:Date.parse('2026-12-17T09:00:00.000Z')}),fromDate);
 // Andere Zeitzone: New York (UTC-5 im Dezember).
 const newYork=weekRange('2026-12-14',{timeZone:'America/New_York'});
 assert.equal(newYork.from,'2026-12-14T05:00:00.000Z');
 assert.equal(newYork.to,'2026-12-21T04:59:59.999Z');
 // Woche mit Zeitumstellung: Donnerstag 26.03.2026 liegt in 2026-W13,
 // Montag noch CET (+1), Sonntag bereits CEST (+2).
 const dstWeek=weekRange('2026-W13',{timeZone:'Europe/Berlin'});
 assert.equal(dstWeek.startDate,'2026-03-23');
 assert.equal(dstWeek.endDate,'2026-03-29');
 assert.equal(dstWeek.from,'2026-03-22T23:00:00.000Z');
 assert.equal(dstWeek.to,'2026-03-29T21:59:59.999Z');
 assert.equal(weekEvents.length,7);
 assert.equal(isoWeekOfDate('2026-12-28').isoWeek,53);
 assert.equal(isoWeekOfDate('2027-01-01').isoYear,2026);
 assert.equal(localDate(Date.parse('2026-12-13T23:30:00.000Z'),'Europe/Berlin'),'2026-12-14');
});

test('week range helper rejects impossible dates, unknown ISO weeks and bad time zones',()=>{
 for(const value of ['2026-02-30','2026-13-01','2026-W54','2026-W00','2025-W53','morgen','14.12.2026','2026-12-14T00:00:00Z']){
  assert.equal(weekRange(value,{timeZone:'Europe/Berlin'}),null,value);
 }
 assert.equal(weekRange('2026-W51',{timeZone:'Mars/Olympus'}),null);
 assert.equal(validTimeZone('Europe/Berlin'),true);
 assert.equal(validTimeZone('Europe/Nowhere'),false);
 assert.equal(validTimeZone(''),false);
 assert.equal(validTimeZone('x'.repeat(65)),false);
});

test('weekDays keeps seven days in order and the grouping sorts by start time',()=>{
 const week=weekRange('2026-W51',{timeZone:'Europe/Berlin'});
 const days=weekDays(week);
 assert.deepEqual(days.map(day=>day.date),['2026-12-14','2026-12-15','2026-12-16','2026-12-17','2026-12-18','2026-12-19','2026-12-20']);
 assert.deepEqual(days.map(day=>day.weekday),[1,2,3,4,5,6,7]);
 assert.ok(days.every(day=>day.events.length===0));
 const grouped=groupEventsByDay([
  {id:'b',title:'Spät',startsAt:'2026-12-15T18:00:00.000Z'},
  {id:'a',title:'Früh',startsAt:'2026-12-15T15:00:00.000Z'},
  {id:'x',title:'Außerhalb',startsAt:'2026-12-21T08:00:00.000Z'},
 ],week);
 assert.deepEqual(grouped.find(day=>day.date==='2026-12-15').events.map(event=>event.id),['a','b']);
 assert.equal(grouped.reduce((sum,day)=>sum+day.events.length,0),2);
});

test('a week with several events is grouped by day, sorted inside each day and limited to its bounds',async()=>withWeekStub({events:weekEvents},async()=>{
 const response=await eventsApi(req('/api/events/week?week=2026-W51'));
 assert.equal(response.status,200);
 const data=await response.json();
 assert.equal(data.role,'trainer');
 assert.equal(data.canManage,true);
 assert.equal(data.eventCount,5);
 assert.deepEqual(data.week,{isoYear:2026,isoWeek:51,startDate:'2026-12-14',endDate:'2026-12-20',timeZone:'Europe/Berlin',from:'2026-12-13T23:00:00.000Z',to:'2026-12-20T22:59:59.999Z'});
 assert.deepEqual(data.days.map(day=>day.date),['2026-12-14','2026-12-15','2026-12-16','2026-12-17','2026-12-18','2026-12-19','2026-12-20']);
 assert.deepEqual(data.days.map(day=>day.weekday),[1,2,3,4,5,6,7]);
 // Montag: 00:30 Berlin (Mitternachtslauf, in UTC noch Sonntag), dann 16:00 und 18:00.
 assert.deepEqual(data.days[0].events.map(event=>event.title),['Mitternachtslauf','Aufwärmtraining','Abschlusstraining']);
 assert.deepEqual(data.days[1].events.map(event=>event.title),['Spiel gegen FC Test']);
 assert.deepEqual(data.days[2].events,[]);
 assert.deepEqual(data.days[6].events.map(event=>event.title),['Wochenabschluss']);
 const monday=data.days[0].events[1];
 assert.equal(monday.id,evMonEarly);
 assert.equal(monday.startsAt,'2026-12-14T15:00:00.000Z');
 assert.equal(monday.endsAt,'2026-12-14T16:30:00.000Z');
 assert.equal(monday.location,'Sportplatz Nord');
 assert.equal(monday.teamName,'U13');
 assert.deepEqual(monday.trainers,[{userId:coachId,name:'Carla Coach'}]);
 assert.deepEqual(Object.keys(monday.summary).sort(),['accepted','declined','maybe','open','total']);
 assert.equal(data.days[0].events[0].endsAt,'2026-12-14T01:00:00.000Z');
 // Termine der Nachbarwochen tauchen nicht auf.
 const all=data.days.flatMap(day=>day.events.map(event=>event.id));
 assert.ok(!all.includes(evPrevSun));
 assert.ok(!all.includes(evNextMon));
}));

test('a week without events still returns seven empty days',async()=>withWeekStub({events:weekEvents},async()=>{
 const response=await eventsApi(req('/api/events/week?week=2027-W01'));
 assert.equal(response.status,200);
 const data=await response.json();
 assert.equal(data.eventCount,0);
 assert.equal(data.days.length,7);
 assert.ok(data.days.every(day=>day.events.length===0));
 assert.equal(data.week.isoYear,2027);
 assert.equal(data.week.isoWeek,1);
 assert.equal(data.week.startDate,'2027-01-04');
 assert.equal(data.week.endDate,'2027-01-10');
 assert.equal(data.week.from,'2027-01-03T23:00:00.000Z');
 assert.equal(data.week.to,'2027-01-10T22:59:59.999Z');
}));

test('an event with mixed responses reports counts and the team coaches',async()=>withWeekStub({
 events:weekEvents,
 responses:mixedResponses,
},async()=>{
 const response=await eventsApi(req('/api/events/week?week=2026-12-14'));
 assert.equal(response.status,200);
 const data=await response.json();
 const event=data.days[0].events.find(item=>item.id===evMonLate);
 assert.equal(event.title,'Abschlusstraining');
 assert.deepEqual(event.trainers,[{userId:coachId,name:'Carla Coach'}]);
 // 5 Personen im Roster (inkl. Trainerin): Pia zu, Bea ab, Deniz vielleicht, Ede und die Trainerin offen.
 assert.deepEqual(event.summary,{accepted:1,declined:1,maybe:1,open:2,total:5});
 assert.equal(event.responses.length,3);
 assert.equal(event.myResponse,null);
 // Der Termin ohne Rückmeldungen bleibt vollständig offen.
 const open=data.days[0].events.find(item=>item.id===evMonEarly);
 assert.deepEqual(open.summary,{accepted:0,declined:0,maybe:0,open:5,total:5});
}));

test('the week summary matches the existing events list for the same event',async()=>{
 const options={
  events:weekEvents,
  responses:[
   {event_id:evMonLate,user_id:piaId,status:'accepted',note:'',updated_at:'2026-12-12T08:00:00.000Z'},
   {event_id:evMonLate,user_id:beaId,status:'declined',note:'',updated_at:'2026-12-12T09:00:00.000Z'},
  ],
 };
 await withWeekStub(options,async()=>{
  const week=await (await eventsApi(req('/api/events/week?week=2026-W51'))).json();
  const list=await (await eventsApi(req('/api/events?from=2026-12-01T00:00:00.000Z&to=2026-12-31T23:59:59.999Z'))).json();
  const fromWeek=week.days.flatMap(day=>day.events).find(event=>event.id===evMonLate);
  const fromList=list.events.find(event=>event.id===evMonLate);
  assert.deepEqual(fromWeek.summary,fromList.summary);
  assert.deepEqual(fromWeek.summary,{accepted:1,declined:1,maybe:0,open:3,total:5});
  assert.deepEqual(fromWeek.roster,fromList.roster);
 });
});

test('the requested time zone decides which day and week an event belongs to',async()=>{
 // Mitternachtslauf: 2026-12-13T23:30Z. In Berlin Montag 00:30 (2026-W51), in UTC Sonntag 23:30 (2026-W50).
 await withWeekStub({events:weekEvents},async()=>{
  const berlin=await (await eventsApi(req('/api/events/week?week=2026-W51&tz=Europe/Berlin'))).json();
  assert.deepEqual(berlin.days[0].events.map(event=>event.title),['Mitternachtslauf','Aufwärmtraining','Abschlusstraining']);
  const utcW51=await (await eventsApi(req('/api/events/week?week=2026-W51&tz=UTC'))).json();
  assert.equal(utcW51.week.from,'2026-12-14T00:00:00.000Z');
  assert.equal(utcW51.week.to,'2026-12-20T23:59:59.999Z');
  assert.deepEqual(utcW51.days[0].events.map(event=>event.title),['Aufwärmtraining','Abschlusstraining']);
  const utcW50=await (await eventsApi(req('/api/events/week?week=2026-W50&tz=UTC'))).json();
  assert.deepEqual(utcW50.days[6].events.map(event=>event.title),['Vorwochentraining','Mitternachtslauf']);
  const berlinW50=await (await eventsApi(req('/api/events/week?week=2026-W50&tz=Europe/Berlin'))).json();
  assert.deepEqual(berlinW50.days[6].events.map(event=>event.title),['Vorwochentraining']);
 });
});

test('invalid week or time zone parameters are rejected before any event query',async()=>withWeekStub({events:weekEvents},async calls=>{
 for(const path of ['/api/events/week?week=2026-W54','/api/events/week?week=2026-02-30','/api/events/week?week=next-week','/api/events/week?week=2026-W51&tz=Mars/Olympus']){
  const response=await eventsApi(req(path));
  assert.equal(response.status,400,path);
  assert.match((await response.json()).error,/Woche|Zeitzone/);
 }
 assert.ok(!calls.some(call=>call.url.includes('/rest/v1/events')));
 assert.ok(!calls.some(call=>call.url.includes('/rest/v1/event_responses')));
}));

test('the week endpoint is read-only',async()=>withWeekStub({events:weekEvents},async calls=>{
 const response=await eventsApi(new Request('https://example.com/api/events/week?week=2026-W51',{method:'POST',headers:{origin:'https://example.com',cookie:'__Host-trainer-access=token','x-workspace-id':ws,'Content-Type':'application/json'},body:JSON.stringify({action:'create'})}));
 assert.equal(response.status,405);
 assert.ok(!calls.some(call=>call.method==='POST'));
}));

test('the number of queries stays fixed instead of growing with the number of events',async()=>{
 const count=async events=>withWeekStub({events},async calls=>{
  const response=await eventsApi(req('/api/events/week?week=2026-W51'));
  assert.equal(response.status,200);
  return {
   eventQueries:calls.filter(call=>/\/rest\/v1\/events\?/.test(call.url)).length,
   responseQueries:calls.filter(call=>call.url.includes('/rest/v1/event_responses')).length,
   rosterQueries:calls.filter(call=>call.url.includes('/rest/v1/rpc/workspace_roster')).length,
   perEvent:calls.some(call=>/\/rest\/v1\/events\?id=eq\./.test(call.url)||/\/rest\/v1\/event_responses\?event_id=eq\./.test(call.url)),
  };
 });
 const single=await count(weekEvents.slice(0,1));
 const several=await count(weekEvents);
 assert.deepEqual(several,single);
 assert.equal(several.eventQueries,1);
 assert.equal(several.responseQueries,1);
 assert.equal(several.rosterQueries,1);
 assert.equal(several.perEvent,false);
 // Der Wochenbereich liegt als Filter auf starts_at in derselben Abfrage; das
 // passt zum Index events_workspace_start(workspace_id, starts_at).
 await withWeekStub({events:weekEvents},async calls=>{
  await eventsApi(req('/api/events/week?week=2026-W51'));
  const query=calls.find(call=>/\/rest\/v1\/events\?/.test(call.url));
  assert.match(query.url,/workspace_id=eq\.11111111-1111-4111-8111-111111111111/);
  assert.match(query.url,/starts_at=gte\.2026-12-13T23%3A00%3A00\.000Z/);
  assert.match(query.url,/starts_at=lte\.2026-12-20T22%3A59%3A59\.999Z/);
  assert.match(query.url,/order=starts_at\.asc/);
 });
});
