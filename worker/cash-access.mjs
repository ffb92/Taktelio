// Kassenrecht je Mannschaft aus der zentralen Rechtepruefung (cash.write:
// Vereinsadmin, Team-Coach oder Zusatzrecht aus team_permissions). Eigene Datei,
// damit worker/cash-reminders.mjs nicht zirkulaer aus cash.mjs importieren muss.
import {loadAccess} from './permissions.mjs';
import {can} from '../shared/permissions.mjs';

export async function teamAccess(ctx){
 const access=await loadAccess(ctx);
 const rows=access.workspaceTeams||[];
 const ids=new Set(rows.filter(team=>can(access,'cash.write',team.id)).map(team=>team.id));
 return {ids,teams:rows};
}

// Set der Mannschafts-IDs mit Kassenrecht im aktiven Verein.
export async function cashTeamIds(ctx){
 return (await teamAccess(ctx)).ids;
}
