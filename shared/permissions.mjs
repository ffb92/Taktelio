// Zentraler Rechtekatalog fuer Taktelio.
// Quelle fuer alle Pruefungen im Worker, in den Tests und in der Oberflaeche.
// Die Matrix entspricht Spec Abschnitt 5; Abweichungen zum Ist-Code sind dort
// begruendet und werden beim Umstellen der Pruefungen kommentiert.

export const WORKSPACE_ROLES=['owner','admin','trainer','player'];
export const TEAM_ROLES=['coach','player'];

export const ROLE_LABELS={
 owner:'Vereinsinhaber',
 admin:'Administrator',
 trainer:'Trainer',
 player:'Spieler',
};

export const TEAM_ROLE_LABELS={
 coach:'Trainer',
 player:'Spieler',
};

const PERMISSION_LIST=[
 {key:'club.manage',label:'Verein und Mitglieder verwalten',scope:'workspace',assignable:false},
 {key:'invite.trainer',label:'Trainer einladen',scope:'workspace',assignable:false},
 {key:'invite.player',label:'Spieler einladen',scope:'workspace',assignable:false},
 {key:'invite.own',label:'Eigene Einladungen verwalten',scope:'workspace',assignable:false},
 {key:'team.create',label:'Mannschaft anlegen',scope:'workspace',assignable:false},
 {key:'team.assign_coach',label:'Trainer einer Mannschaft zuordnen',scope:'workspace',assignable:false},
 {key:'library.use',label:'KI-Planung und Übungsberichte nutzen',scope:'workspace',assignable:false},
 {key:'tactics.write',label:'Taktikbretter und Aufstellungen bearbeiten',scope:'workspace',assignable:false},
 {key:'scouting.write',label:'Scouting-Einträge bearbeiten',scope:'workspace',assignable:false},
 {key:'events.respond',label:'Eigene Termin-Rückmeldung',scope:'workspace',assignable:false},
 {key:'cash.read_own',label:'Eigener Zahlungsstand',scope:'workspace',assignable:false},
 {key:'profile.edit_own',label:'Eigenes Profil bearbeiten',scope:'workspace',assignable:false},
 {key:'team.manage_members',label:'Mannschaft und Kader pflegen',scope:'team',assignable:false},
 {key:'events.manage',label:'Termine und Serien verwalten',scope:'team',assignable:false},
 {key:'events.delete',label:'Termine löschen',scope:'team',assignable:false},
 {key:'roster.read',label:'Kader lesen',scope:'team',assignable:false},
 {key:'images.manage',label:'Bilder einer Mannschaft verwalten',scope:'team',assignable:false},
 {key:'tactics.share',label:'Taktik einer Mannschaft zuordnen',scope:'team',assignable:false},
 {key:'scouting.share',label:'Scouting einer Mannschaft zuordnen',scope:'team',assignable:false},
 {key:'plans.share',label:'Trainingsplan für eine Mannschaft freigeben',scope:'team',assignable:false},
 {key:'cash.write',label:'Kassenwart (Kasse schreiben)',scope:'team',assignable:true},
];
for(const entry of PERMISSION_LIST)Object.freeze(entry);
export const PERMISSIONS=Object.freeze(PERMISSION_LIST);

const ALL_PERMISSIONS=Object.freeze(PERMISSIONS.map(p=>p.key));

export const ROLE_PERMISSIONS=Object.freeze({
 owner:ALL_PERMISSIONS,
 admin:ALL_PERMISSIONS,
 trainer:Object.freeze(['invite.player','invite.own','team.create','library.use','tactics.write','scouting.write','events.respond','cash.read_own','profile.edit_own']),
 player:Object.freeze(['events.respond','cash.read_own','profile.edit_own']),
});

export const TEAM_ROLE_PERMISSIONS=Object.freeze({
 coach:Object.freeze(['team.manage_members','events.manage','events.delete','roster.read','images.manage','tactics.share','scouting.share','plans.share','cash.write']),
 player:Object.freeze(['roster.read']),
});

export const ASSIGNABLE_PERMISSIONS=Object.freeze(PERMISSIONS.filter(p=>p.assignable).map(p=>p.key));

/**
 * Welche Rolle ein vergebbares Zusatzrecht ohnehin hat, je Geltungsbereich:
 * `workspace` sind die Vereinsrollen aus `ROLE_PERMISSIONS`, `team` die
 * Teamrollen aus `TEAM_ROLE_PERMISSIONS`, die das Recht tragen (fuer
 * `cash.write`: Vereinsinhaber, Administrator und Team-Coach). Abgeleitet aus
 * den Rollenmatrizen, damit Katalog und Anzeige nicht auseinanderlaufen.
 * @type {Record<string,{workspace:string[],team:string[]}>}
 */
export const EXTRA_PERMISSION_GRANTS=Object.fromEntries(
 ASSIGNABLE_PERMISSIONS.map(permission=>[permission,{
  workspace:WORKSPACE_ROLES.filter(role=>ROLE_PERMISSIONS[/** @type {keyof typeof ROLE_PERMISSIONS} */ (role)].includes(permission)),
  team:TEAM_ROLES.filter(role=>TEAM_ROLE_PERMISSIONS[/** @type {keyof typeof TEAM_ROLE_PERMISSIONS} */ (role)].includes(permission)),
 }])
);

/**
 * Zugriffsprofil einer Person. Vereinsrolle plus je Mannschaft Teamrolle und
 * Zusatzrechte aus `team_permissions`.
 * @param {string} role Vereinsrolle (owner, admin, trainer, player)
 * @returns {{role:string,teams:Array<{teamId:string,role:string,permissions:string[]}>}}
 */
export function workspaceAccess(role){
 return {role,teams:[]};
}

/**
 * Prueft, ob die Person ein Recht hat. Teambezogene Rechte brauchen eine
 * passende `teamId`; ohne `teamId` zaehlen nur Rechte der Vereinsrolle.
 * Ein Vereinsmitglied mit Rolle `player` bekommt keine Rechte aus einer
 * Teamrolle `coach`; Eintraege in `team.permissions` gelten immer.
 * @param {any} access Zugriffsprofil aus `workspaceAccess` oder Worker
 * @param {string} permission Schluessel aus `PERMISSIONS`
 * @param {string} [teamId] Mannschaft fuer teambezogene Rechte
 * @returns {boolean}
 */
export function can(access,permission,teamId){
 const def=PERMISSIONS.find(p=>p.key===permission);
 if(!def)return false;
 const role=access?.role;
 if(Object.hasOwn(ROLE_PERMISSIONS,role)&&ROLE_PERMISSIONS[/** @type {keyof typeof ROLE_PERMISSIONS} */ (role)].includes(permission))return true;
 if(def.scope!=='team'||!teamId)return false;
 const team=(access?.teams||[]).find(t=>t.teamId===teamId);
 if(!team)return false;
 const teamRoleAllowed=!(role==='player'&&team.role==='coach');
 if(teamRoleAllowed&&Object.hasOwn(TEAM_ROLE_PERMISSIONS,team.role)&&TEAM_ROLE_PERMISSIONS[/** @type {keyof typeof TEAM_ROLE_PERMISSIONS} */ (team.role)].includes(permission))return true;
 return (team.permissions||[]).includes(permission);
}

/**
 * Prueft, ob die Person das Recht in der Vereinsrolle oder in irgendeiner
 * ihrer Mannschaften hat (fuer Listen-Knoepfe wie `canManage`).
 * @param {any} access Zugriffsprofil
 * @param {string} permission Schluessel aus `PERMISSIONS`
 * @returns {boolean}
 */
export function canAnywhere(access,permission){
 if(can(access,permission))return true;
 return (access?.teams||[]).some(team=>can(access,permission,team.teamId));
}

/**
 * Wirksame Rechte der Person fuer eine Mannschaft (Vereinsrolle, Teamrolle und
 * Zusatzrechte zusammengefasst), fuer die Anzeige in der Oberflaeche.
 * @param {any} access Zugriffsprofil
 * @param {string} teamId Mannschaft
 * @returns {string[]} Schluessel aus `PERMISSIONS`
 */
export function teamPermissionsFor(access,teamId){
 return PERMISSIONS.filter(p=>can(access,p.key,teamId)).map(p=>p.key);
}
