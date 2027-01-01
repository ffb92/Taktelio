// Testdaten und Supabase-Stub für die Wochenansicht
// (tests/events-week.test.mjs und die Beispiele in docs/wochenansicht-datenabfrage.md).
// Der Stub filtert starts_at wie PostgREST, damit Wochenränder und leere Wochen
// echt gegen die Abfrage geprüft werden. Kein Netzwerk, keine echte Datenbank.
export const ws='11111111-1111-4111-8111-111111111111';
export const teamId='22222222-2222-4222-8222-222222222222';
export const coachId='c0000000-0000-4000-8000-000000000001';
export const piaId='a0000000-0000-4000-8000-000000000001';
export const beaId='a0000000-0000-4000-8000-000000000002';
export const denizId='a0000000-0000-4000-8000-000000000003';
export const edeId='a0000000-0000-4000-8000-000000000004';

// Woche 2026-W51: Montag 14.12. bis Sonntag 20.12.2026 (Berlin, UTC+1).
export const eventIds={
 monLate:'44444444-4444-4444-8444-444444444401',
 monEarly:'44444444-4444-4444-8444-444444444402',
 tue:'44444444-4444-4444-8444-444444444403',
 sunLate:'44444444-4444-4444-8444-444444444404',
 midnight:'44444444-4444-4444-8444-444444444405',
 prevSun:'44444444-4444-4444-8444-444444444406',
 nextMon:'44444444-4444-4444-8444-444444444407',
};

export function eventRow(id,{title,startsAt,endsAt=null,kind='training',location='Sportplatz Nord'}){
 return {id,workspace_id:ws,team_id:teamId,created_by:coachId,kind,title,starts_at:startsAt,ends_at:endsAt,meet_at:null,location,notes:'',response_deadline:null,cancelled_at:null,created_at:'2026-11-01T09:00:00.000Z',updated_at:'2026-11-01T09:00:00.000Z',training_plan_id:null};
}

export const roster=[
 {team_id:teamId,user_id:coachId,name:'Carla Coach',email:'carla@example.com',team_role:'coach'},
 {team_id:teamId,user_id:piaId,name:'Pia Player',email:null,team_role:'player'},
 {team_id:teamId,user_id:beaId,name:'Bea Player',email:null,team_role:'player'},
 {team_id:teamId,user_id:denizId,name:'Deniz Player',email:null,team_role:'player'},
 {team_id:teamId,user_id:edeId,name:'Ede Player',email:null,team_role:'player'},
];

export const weekEvents=[
 // 00:30 Berlin am Montag, in UTC noch Sonntag der Vorwoche.
 eventRow(eventIds.midnight,{title:'Mitternachtslauf',startsAt:'2026-12-13T23:30:00.000Z',endsAt:'2026-12-14T01:00:00.000Z',location:'Waldweg'}),
 eventRow(eventIds.monEarly,{title:'Aufwärmtraining',startsAt:'2026-12-14T15:00:00.000Z',endsAt:'2026-12-14T16:30:00.000Z'}),
 eventRow(eventIds.monLate,{title:'Abschlusstraining',startsAt:'2026-12-14T17:00:00.000Z',endsAt:'2026-12-14T18:30:00.000Z'}),
 eventRow(eventIds.tue,{title:'Spiel gegen FC Test',startsAt:'2026-12-15T18:30:00.000Z',endsAt:'2026-12-15T20:15:00.000Z',kind:'match',location:'Sportzentrum Süd'}),
 eventRow(eventIds.sunLate,{title:'Wochenabschluss',startsAt:'2026-12-20T22:30:00.000Z',endsAt:'2026-12-20T23:15:00.000Z',location:''}),
 // 23:30 Berlin am Sonntag der Vorwoche: gehört zu 2026-W50.
 eventRow(eventIds.prevSun,{title:'Vorwochentraining',startsAt:'2026-12-13T22:30:00.000Z',endsAt:null}),
 // 00:30 Berlin am Montag der Folgewoche: gehört zu 2026-W52.
 eventRow(eventIds.nextMon,{title:'Nächste Woche',startsAt:'2026-12-20T23:30:00.000Z',endsAt:null}),
];

export const mixedResponses=[
 {event_id:eventIds.monLate,user_id:piaId,status:'accepted',note:'Komme direkt vom Bus',updated_at:'2026-12-12T08:00:00.000Z'},
 {event_id:eventIds.monLate,user_id:beaId,status:'declined',note:'',updated_at:'2026-12-12T09:00:00.000Z'},
 {event_id:eventIds.monLate,user_id:denizId,status:'maybe',note:'Vielleicht später',updated_at:'2026-12-12T10:00:00.000Z'},
];

export function stub({role='trainer',events=[],responses=[],rosterRows=roster,coached=[{team_id:teamId}]}={}){
 const calls=[];
 globalThis.fetch=async(url,init={})=>{
  const target=String(url),method=init.method||'GET';
  calls.push({url:target,method});
  if(target.includes('/auth/v1/user'))return Response.json({id:coachId,email:'carla@example.com',email_confirmed_at:'2026-01-01'});
  if(target.includes('/rest/v1/memberships'))return Response.json([{role}]);
  if(target.includes('/rest/v1/rpc/workspace_roster'))return Response.json(rosterRows);
  if(target.includes('/rest/v1/training_plans'))return Response.json([]);
  if(target.includes('/rest/v1/image_versions'))return Response.json([]);
  if(target.includes('/rest/v1/event_series'))return Response.json([]);
  if(target.includes('/rest/v1/event_responses')){
   const match=/event_id=in\.\(([^)]*)\)/.exec(decodeURIComponent(target));
   const ids=match?match[1].split(','):[];
   return Response.json(responses.filter(row=>ids.includes(row.event_id)));
  }
  if(target.includes('/rest/v1/events')){
   const params=new URLSearchParams(target.split('?')[1]||'');
   let rows=events.filter(row=>{
    for(const filter of params.getAll('starts_at')){
     if(filter.startsWith('gte.')&&row.starts_at<filter.slice(4))return false;
     if(filter.startsWith('lte.')&&row.starts_at>filter.slice(4))return false;
    }
    return true;
   });
   rows=[...rows].sort((a,b)=>Date.parse(a.starts_at)-Date.parse(b.starts_at));
   return Response.json(rows);
  }
  if(target.includes('/rest/v1/team_permissions'))return Response.json([]);
  if(target.includes('/rest/v1/team_members')){
   if(target.includes('user_id=eq.'))return Response.json(coached.map(row=>({team_id:row.team_id,role:row.role??'coach'})));
   return Response.json(target.includes('role=eq.coach')?coached:[]);
  }
  if(target.includes('/rest/v1/teams'))return Response.json([{id:teamId,name:'U13'}]);
  throw Error('Unexpected request: '+target);
 };
 return calls;
}

export async function withWeekStub(options,run){
 const original=globalThis.fetch,calls=stub(options);
 try{return await run(calls)}finally{globalThis.fetch=original}
}
