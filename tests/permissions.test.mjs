import test from 'node:test';
import assert from 'node:assert/strict';
import {PERMISSIONS,ROLE_PERMISSIONS,TEAM_ROLE_PERMISSIONS,ASSIGNABLE_PERMISSIONS,EXTRA_PERMISSION_GRANTS,workspaceAccess,can,canAnywhere,teamPermissionsFor} from '../shared/permissions.mjs';

const KEYS=['club.manage','invite.trainer','invite.player','invite.own','team.create','team.assign_coach','library.use','tactics.write','scouting.write','events.respond','cash.read_own','profile.edit_own','team.manage_members','events.manage','events.delete','roster.read','images.manage','tactics.share','scouting.share','plans.share','cash.write'];

test('Rollenmatrix enthaelt nur bekannte Rechte',()=>{
 assert.deepEqual(Object.keys(ROLE_PERMISSIONS).sort(),['admin','owner','player','trainer']);
 assert.deepEqual(Object.keys(TEAM_ROLE_PERMISSIONS).sort(),['coach','player']);
 for(const role of ['owner','admin','trainer','player'])for(const key of ROLE_PERMISSIONS[role])assert.ok(KEYS.includes(key),role+' '+key);
 for(const role of ['coach','player'])for(const key of TEAM_ROLE_PERMISSIONS[role])assert.ok(KEYS.includes(key),role+' '+key);
});

test('Katalog enthaelt alle Rechte einmal und nur cash.write ist vergebbar',()=>{
 assert.deepEqual(PERMISSIONS.map(p=>p.key).sort(),[...KEYS].sort());
 assert.deepEqual(ASSIGNABLE_PERMISSIONS,['cash.write']);
 assert.deepEqual(PERMISSIONS.filter(p=>p.assignable).map(p=>p.key),['cash.write']);
});

test('EXTRA_PERMISSION_GRANTS leitet je Zusatzrecht die Rollen aus den Matrizen ab',()=>{
 assert.deepEqual(Object.keys(EXTRA_PERMISSION_GRANTS).sort(),[...ASSIGNABLE_PERMISSIONS].sort());
 for(const key of ASSIGNABLE_PERMISSIONS){
  const grant=EXTRA_PERMISSION_GRANTS[key];
  assert.deepEqual(grant.workspace,[...Object.keys(ROLE_PERMISSIONS).filter(role=>ROLE_PERMISSIONS[role].includes(key))],key+' workspace');
  assert.deepEqual(grant.team,[...Object.keys(TEAM_ROLE_PERMISSIONS).filter(role=>TEAM_ROLE_PERMISSIONS[role].includes(key))],key+' team');
 }
 assert.deepEqual(EXTRA_PERMISSION_GRANTS['cash.write'],{workspace:['owner','admin'],team:['coach']});
});

test('owner und admin duerfen alles, auch ohne teamId',()=>{
 for(const role of ['owner','admin'])for(const key of KEYS){
  assert.equal(can(workspaceAccess(role),key),true,role+' '+key);
 }
});

test('trainer ohne Mannschaft: Vereinsrechte ja, Team- und Adminrechte nein',()=>{
 const a=workspaceAccess('trainer');
 for(const key of ['invite.player','invite.own','team.create','library.use','tactics.write','scouting.write','events.respond','cash.read_own','profile.edit_own'])assert.equal(can(a,key),true,key);
 for(const key of ['club.manage','invite.trainer','team.assign_coach','events.manage','cash.write'])assert.equal(can(a,key),false,key);
 assert.equal(canAnywhere(a,'events.manage'),false);
});

test('trainer als Team-Coach: Teamrechte nur fuer seine Mannschaft',()=>{
 const a={role:'trainer',teams:[{teamId:'A',role:'coach',permissions:[]}]};
 for(const key of ['events.manage','events.delete','team.manage_members','roster.read','images.manage','tactics.share','scouting.share','plans.share','cash.write'])assert.equal(can(a,key,'A'),true,key);
 assert.equal(can(a,'events.manage','B'),false);
 assert.equal(can(a,'events.manage'),false);
 assert.equal(canAnywhere(a,'events.manage'),true);
 assert.equal(can(a,'cash.write'),false);
});

test('Spieler: nur eigene Rechte und Kader der eigenen Mannschaft',()=>{
 const solo=workspaceAccess('player');
 assert.equal(can(solo,'events.respond'),true);
 assert.equal(can(solo,'cash.read_own'),true);
 assert.equal(can(solo,'profile.edit_own'),true);
 for(const key of ['club.manage','invite.player','team.create','library.use','tactics.write','scouting.write','events.manage','cash.write'])assert.equal(can(solo,key),false,key);
 const p={role:'player',teams:[{teamId:'A',role:'player',permissions:[]}]};
 assert.equal(can(p,'roster.read','A'),true);
 assert.equal(can(p,'roster.read','B'),false);
});

test('Spieler mit Coach-Zeile bekommt keine Coach-Rechte, aber Team-Eintrag zaehlt',()=>{
 const a={role:'player',teams:[{teamId:'A',role:'coach',permissions:[]}]};
 assert.equal(can(a,'events.manage','A'),false);
 assert.equal(can(a,'cash.write','A'),false);
 assert.equal(canAnywhere(a,'events.manage'),false);
 const b={role:'player',teams:[{teamId:'A',role:'coach',permissions:['cash.write']},{teamId:'B',role:'player',permissions:[]}]};
 assert.equal(can(b,'cash.write','A'),true);
 assert.equal(can(b,'cash.write','B'),false);
 assert.equal(canAnywhere(b,'cash.write'),true);
 assert.equal(can(b,'roster.read','B'),true);
 assert.deepEqual(teamPermissionsFor(b,'A').filter(k=>k==='cash.write'),['cash.write']);
});

test('unbekanntes Recht, unbekannte Rolle, fehlende teamId ergeben false',()=>{
 assert.equal(can(workspaceAccess('admin'),'gibt.es.nicht'),false);
 assert.equal(can(workspaceAccess('gast'),'events.respond'),false);
 assert.equal(can({role:'trainer',teams:[{teamId:'A',role:'coach',permissions:[]}]},'events.manage'),false);
});

test('Kataloge und Rechte-Arrays sind eingefroren und teilbar ohne Mutation',()=>{
 assert.ok(Object.isFrozen(PERMISSIONS));
 assert.ok(Object.isFrozen(PERMISSIONS[0]));
 assert.ok(Object.isFrozen(ROLE_PERMISSIONS.owner));
 assert.ok(Object.isFrozen(ROLE_PERMISSIONS.admin));
 assert.ok(Object.isFrozen(TEAM_ROLE_PERMISSIONS.coach));
 assert.ok(Object.isFrozen(ASSIGNABLE_PERMISSIONS));
 assert.equal(Object.isFrozen(TEAM_ROLE_PERMISSIONS.coach),true);
});

test('Rollenmatrix: alle Rollen x Teamrollen x Rechte einzeln gegen den Katalog',()=>{
 const teamId='T';
 for(const role of ['owner','admin','trainer','player','gast']){
  for(const teamRole of ['coach','player',null]){
   for(const permission of [...new Set([...PERMISSIONS.map(p=>p.key),'gibt.es.nicht'])]){
    const access=teamRole===null?{role,teams:[]}:{role,teams:[{teamId,role:teamRole,permissions:[]}]};
    const workspaceHas=(ROLE_PERMISSIONS[role]||[]).includes(permission);
    const teamHas=teamRole!==null&&(TEAM_ROLE_PERMISSIONS[teamRole]||[]).includes(permission)&&!(role==='player'&&teamRole==='coach');
    const expected=workspaceHas||teamHas;
    assert.equal(can(access,permission,teamId),expected,`${role}/${teamRole}/${permission}`);
   }
  }
 }
});
