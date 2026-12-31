import {test} from 'node:test';
import assert from 'node:assert/strict';
import {validRepeatInput,resolveSeriesStart,seriesSlots,seriesHorizon,slotInstant,seriesLabel} from '../shared/event-series.mjs';

const weekly={frequency:'weekly',weekdays:[1,4]};
const monthly={frequency:'monthly',dayOfMonth:5};

test('repeat input normalizes weekdays and validates the rule, date and time zone',()=>{
 assert.deepEqual(validRepeatInput({...weekly,weekdays:[3,1]}),{...weekly,weekdays:[1,3],dayOfMonth:null,endsOn:null,timeZone:'Europe/Berlin'});
 assert.deepEqual(validRepeatInput({...monthly,timeZone:'UTC',endsOn:'2028-02-29'}),{...monthly,weekdays:[],timeZone:'UTC',endsOn:'2028-02-29'});
 for(const value of [null,{frequency:'daily'},...[[],[1,1],[0],[8],[1.5],['1']].map(weekdays=>({...weekly,weekdays})),
  {...weekly,dayOfMonth:1},{frequency:'monthly'},{...monthly,weekdays:[1]},...[0,32,1.5].map(dayOfMonth=>({...monthly,dayOfMonth})),
  {...weekly,endsOn:'2027-02-30'},{...weekly,endsOn:''},{...weekly,timeZone:'Mars/Olympus'}]){
  assert.equal(validRepeatInput(value),null,JSON.stringify(value));
 }
});

test('the first matching day anchors the rule and its 730-day limit',()=>{
 assert.deepEqual(resolveSeriesStart(monthly,'2026-12-27'),{startsOn:'2027-01-05',firstDate:'2027-01-05'});
 for(const frequency of ['weekly','biweekly'])assert.deepEqual(resolveSeriesStart({frequency,weekdays:[1]},'2026-12-29'),{startsOn:'2027-01-04',firstDate:'2027-01-04'});
 assert.equal(resolveSeriesStart({...monthly,endsOn:'2027-01-04'},'2026-12-27'),null);
 assert.equal(resolveSeriesStart({...weekly,endsOn:'2029-01-01'},'2026-12-27'),null);
 assert.ok(resolveSeriesStart({...monthly,endsOn:'2029-01-04'},'2026-12-27'));
 assert.equal(resolveSeriesStart({...monthly,endsOn:'2029-01-05'},'2026-12-27'),null);
 assert.equal(resolveSeriesStart(monthly,'2027-02-30'),null);
});

test('weekly slots respect inclusive boundaries, multiple weekdays and the slot cap',()=>{
 assert.deepEqual(seriesSlots({...weekly,startsOn:'2027-01-04'},{to:'2027-01-17'}),['2027-01-04','2027-01-07','2027-01-11','2027-01-14']);
 const tuesdays={...weekly,weekdays:[2],startsOn:'2027-01-05'};
 assert.deepEqual(seriesSlots(tuesdays,{to:'2027-01-19'}),['2027-01-05','2027-01-12','2027-01-19']);
 assert.deepEqual(seriesSlots({...tuesdays,endsOn:'2027-01-12'},{from:'2027-01-06',to:'2027-01-19'}),['2027-01-12']);
 assert.equal(seriesSlots({...tuesdays,weekdays:[1,2,3,4,5,6,7]},{to:'2029-01-01'}).length,366);
});

test('biweekly slots use Monday-based weeks even when starting midweek or extending',()=>{
 const rule={frequency:'biweekly',weekdays:[2],startsOn:'2027-01-05'};
 assert.deepEqual(seriesSlots(rule,{to:'2027-02-02'}),['2027-01-05','2027-01-19','2027-02-02']);
 assert.deepEqual(seriesSlots({...rule,weekdays:[1,2]},{from:'2027-01-11',to:'2027-01-19'}),['2027-01-18','2027-01-19']);
});

test('monthly slots clamp short months without shifting subsequent dates',()=>{
 assert.deepEqual(seriesSlots({...monthly,dayOfMonth:31,startsOn:'2027-01-31',endsOn:'2027-04-30'}),['2027-01-31','2027-02-28','2027-03-31','2027-04-30']);
 assert.equal(resolveSeriesStart({...monthly,dayOfMonth:31},'2028-02-28').startsOn,'2028-02-29');
});

test('the horizon ends on Sunday and slot wall time survives DST',()=>{
 const zone='Europe/Berlin';
 assert.equal(seriesHorizon(new Date('2026-12-27T10:00:00Z'),zone),'2027-03-21');
 assert.equal(seriesHorizon(new Date('2026-12-27T23:30:00Z'),zone),'2027-03-28');
 assert.equal(slotInstant('2027-03-28','18:00',zone),'2027-03-28T16:00:00.000Z');
 assert.equal(slotInstant('2027-01-04','18:00',zone),'2027-01-04T17:00:00.000Z');
 assert.equal(slotInstant('2027-01-04','18:00:30',zone),'2027-01-04T17:00:30.000Z');
});

test('weekly slots cross the year boundary and stay on wall time at both DST switches',()=>{
 const zone='Europe/Berlin';
 const mondays={frequency:'weekly',weekdays:[1],startsOn:'2026-12-21'};
 assert.deepEqual(seriesSlots(mondays,{to:'2027-01-11'}),['2026-12-21','2026-12-28','2027-01-04','2027-01-11']);
 assert.equal(seriesSlots(mondays,{to:'2027-12-31'}).length,54);
 const sundays={frequency:'weekly',weekdays:[7],startsOn:'2027-03-21'};
 assert.deepEqual(seriesSlots(sundays,{to:'2027-04-11'}),['2027-03-21','2027-03-28','2027-04-04','2027-04-11']);
 assert.deepEqual(seriesSlots(sundays,{to:'2027-11-07'}).slice(-3),['2027-10-24','2027-10-31','2027-11-07']);
 assert.equal(slotInstant('2027-03-21','18:00',zone),'2027-03-21T17:00:00.000Z');
 assert.equal(slotInstant('2027-03-28','18:00',zone),'2027-03-28T16:00:00.000Z');
 assert.equal(slotInstant('2027-10-24','18:00',zone),'2027-10-24T16:00:00.000Z');
 assert.equal(slotInstant('2027-10-31','18:00',zone),'2027-10-31T17:00:00.000Z');
 assert.deepEqual(seriesSlots({...mondays,endsOn:'2027-01-04'},{to:'2027-01-31'}),['2026-12-21','2026-12-28','2027-01-04']);
});

test('series labels describe frequency, weekdays and end date',()=>{
 assert.equal(seriesLabel({...weekly,endsOn:'2027-03-31'}),'Jede Woche Mo und Do · bis 31.03.2027');
 assert.equal(seriesLabel({...weekly,weekdays:[1,2,4]}),'Jede Woche Mo, Di und Do · unbegrenzt');
 assert.equal(seriesLabel({frequency:'biweekly',weekdays:[2]}),'Alle zwei Wochen Di · unbegrenzt');
 assert.equal(seriesLabel({...monthly,dayOfMonth:15}),'Jeden Monat am 15. · unbegrenzt');
});
