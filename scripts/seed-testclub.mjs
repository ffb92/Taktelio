// Legt fuer die Rechtepruefung einen eigenen Testverein "Rollen-Test" mit neun
// Testkonten und Grunddaten an oder raeumt ihn wieder ab (--delete).
//
// Quelle: Supabase-Verwaltungs-API (Projekt "Taktelio", wie apply-migrations).
// Die Konten entstehen ueber die Auth-Admin-API mit bestaetigter E-Mail, damit
// keine Bestaetigungsmail noetig ist. Alle Testkonten teilen ein Passwort, das
// beim Lauf verdeckt abgefragt oder ueber TESTCLUB_PASSWORD gesetzt wird; es
// wird nirgends gespeichert und nie ausgegeben.
//
// Aufruf: npm run testclub:seed     (anlegen oder neu aufsetzen)
//         npm run testclub:delete   (Verein und Testkonten entfernen)
// Noetig: SUPABASE_ACCESS_TOKEN (Projekt "Taktelio").
import readline from 'node:readline';
import {pathToFileURL} from 'node:url';
import {resolveProjectRef} from './apply-migrations.mjs';

const API = 'https://api.supabase.com/v1';
export const CLUB_NAME = 'Rollen-Test';

// Reihenfolge = Reihenfolge in der Ausgabe. member ist die Vereinsrolle,
// team/teamRole die Mannschaftszuordnung, extra ein Zusatzrecht.
export const TEST_ACCOUNTS = [
  {key: 'inhaber', email: 'testclub-inhaber@example.com', firstName: 'Test', lastName: 'Inhaber', member: 'owner', description: 'Inhaber, darf alles'},
  {key: 'admin', email: 'testclub-admin@example.com', firstName: 'Test', lastName: 'Admin', member: 'admin', description: 'Vereinsadmin, keine eigene Mannschaft'},
  {key: 'trainer-a', email: 'testclub-trainer-a@example.com', firstName: 'Test', lastName: 'Trainer A', member: 'trainer', team: 'A-Jugend', teamRole: 'coach', description: 'Vereins-Trainer und Team-Trainer A-Jugend'},
  {key: 'trainer-b', email: 'testclub-trainer-b@example.com', firstName: 'Test', lastName: 'Trainer B', member: 'trainer', team: 'B-Jugend', teamRole: 'coach', description: 'Vereins-Trainer und Team-Trainer B-Jugend'},
  {key: 'trainer-frei', email: 'testclub-trainer-frei@example.com', firstName: 'Test', lastName: 'Trainer Frei', member: 'trainer', description: 'Vereins-Trainer ohne Mannschaft'},
  {key: 'spieler-a', email: 'testclub-spieler-a@example.com', firstName: 'Test', lastName: 'Spieler A', member: 'player', team: 'A-Jugend', teamRole: 'player', description: 'Spieler A-Jugend'},
  {key: 'spieler-a-kasse', email: 'testclub-spieler-a-kasse@example.com', firstName: 'Test', lastName: 'Spieler Kasse', member: 'player', team: 'A-Jugend', teamRole: 'player', extra: 'cash.write', description: 'Spieler A-Jugend, Kassenwart (cash.write)'},
  {key: 'spieler-b', email: 'testclub-spieler-b@example.com', firstName: 'Test', lastName: 'Spieler B', member: 'player', team: 'B-Jugend', teamRole: 'player', description: 'Spieler B-Jugend'},
  {key: 'neu', email: 'testclub-neu@example.com', firstName: 'Test', lastName: 'Neu', member: null, description: 'Konto ohne Verein (Einladung, Onboarding)'},
];

const q = value => "'" + String(value).replaceAll("'", "''") + "'";

// SQL fuer einen frischen Testverein. ids ordnet Kontoschluessel der Auth-ID zu.
// Laeuft in einer Transaktion und entfernt zuerst einen alten Verein gleichen
// Namens, damit ein zweiter Lauf denselben Stand ergibt.
export function buildSeedSql(ids) {
  const id = key => {
    const value = ids[key];
    if (!value) throw Error('Konto fehlt: ' + key);
    return q(value);
  };
  const members = TEST_ACCOUNTS.filter(a => a.member).map(a => `(wid,${id(a.key)},${q(a.member)})`);
  return `begin;
delete from public.workspaces where name=${q(CLUB_NAME)};
do $testclub$
declare
 wid uuid;
 t_a uuid;
 t_b uuid;
 e_a uuid;
 e_b uuid;
 fee_a uuid;
begin
 insert into public.workspaces(name,owner_id) values(${q(CLUB_NAME)},${id('inhaber')}) returning id into wid;
 insert into public.memberships(workspace_id,user_id,role) values
  ${members.join(',\n  ')};
 insert into public.teams(workspace_id,name,created_by) values(wid,'A-Jugend',${id('inhaber')}) returning id into t_a;
 insert into public.teams(workspace_id,name,created_by) values(wid,'B-Jugend',${id('inhaber')}) returning id into t_b;
 insert into public.team_members(team_id,user_id,role) values
  (t_a,${id('trainer-a')},'coach'),
  (t_a,${id('spieler-a')},'player'),
  (t_a,${id('spieler-a-kasse')},'player'),
  (t_b,${id('trainer-b')},'coach'),
  (t_b,${id('spieler-b')},'player');
 insert into public.team_permissions(team_id,user_id,permission,created_by)
  values(t_a,${id('spieler-a-kasse')},'cash.write',${id('inhaber')});
 insert into public.events(workspace_id,team_id,created_by,kind,title,starts_at,ends_at,location)
  values(wid,t_a,${id('trainer-a')},'training','Testtraining A-Jugend',
   date_trunc('day',now())+interval '3 days 18 hours',date_trunc('day',now())+interval '3 days 19 hours 30 minutes','Kunstrasen')
  returning id into e_a;
 insert into public.events(workspace_id,team_id,created_by,kind,title,starts_at,ends_at,location)
  values(wid,t_b,${id('trainer-b')},'training','Testtraining B-Jugend',
   date_trunc('day',now())+interval '4 days 18 hours',date_trunc('day',now())+interval '4 days 19 hours 30 minutes','Kunstrasen')
  returning id into e_b;
 insert into public.event_responses(event_id,user_id,status) values
  (e_a,${id('spieler-a')},'accepted'),
  (e_a,${id('spieler-a-kasse')},'maybe'),
  (e_a,${id('trainer-a')},'accepted'),
  (e_b,${id('spieler-b')},'declined'),
  (e_b,${id('trainer-b')},'accepted');
 insert into public.team_fees(workspace_id,team_id,title,amount_cents,season,due_on,created_by)
  values(wid,t_a,'Testbeitrag 2026/27',3000,'2026/27',(now() at time zone 'Europe/Berlin')::date+14,${id('trainer-a')})
  returning id into fee_a;
 insert into public.team_fee_charges(fee_id,user_id,status,paid_on) values
  (fee_a,${id('spieler-a')},'paid',(now() at time zone 'Europe/Berlin')::date),
  (fee_a,${id('spieler-a-kasse')},'open',null);
 insert into public.team_cash_entries(workspace_id,team_id,kind,amount_cents,description,created_by)
  values(wid,t_a,'expense',1500,'Testausgabe Baelle',${id('trainer-a')});
end $testclub$;
commit;`;
}

export const SUMMARY_SQL = `select u.email, m.role,
 coalesce((select string_agg(t.name||' ('||tm.role||')',', ' order by t.name) from public.team_members tm join public.teams t on t.id=tm.team_id where tm.user_id=u.id and t.workspace_id=w.id),'') as teams,
 coalesce((select string_agg(t.name||': '||tp.permission,', ' order by t.name) from public.team_permissions tp join public.teams t on t.id=tp.team_id where tp.user_id=u.id and t.workspace_id=w.id),'') as extra
from public.memberships m join public.workspaces w on w.id=m.workspace_id join auth.users u on u.id=m.user_id
where w.name=${q(CLUB_NAME)}
order by case m.role when 'owner' then 1 when 'admin' then 2 when 'trainer' then 3 else 4 end, u.email`;

async function jsonOrError(response, what) {
  const text = await response.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch {}
  if (!response.ok) throw Error(what + ' fehlgeschlagen (' + response.status + '): ' + (data?.message || data?.msg || data?.error_description || text.slice(0, 200)));
  return data;
}

async function sql(ref, token, query) {
  const response = await fetch(API + '/projects/' + ref + '/database/query', {
    method: 'POST', headers: {Authorization: 'Bearer ' + token, 'Content-Type': 'application/json'}, body: JSON.stringify({query}),
  });
  return jsonOrError(response, 'SQL-Abfrage');
}

async function serviceRoleKey(ref, token) {
  const keys = await jsonOrError(await fetch(API + '/projects/' + ref + '/api-keys?reveal=true', {headers: {Authorization: 'Bearer ' + token}}), 'API-Schluessel');
  const key = (keys || []).find(k => k.name === 'service_role')?.api_key;
  if (!key) throw Error('Service-Role-Schluessel nicht gefunden.');
  return key;
}

async function listUsers(base, headers) {
  const users = [];
  for (let page = 1; page < 100; page++) {
    const data = await jsonOrError(await fetch(base + '/auth/v1/admin/users?page=' + page + '&per_page=1000', {headers}), 'Kontoliste');
    const batch = data?.users || [];
    users.push(...batch);
    if (batch.length < 1000) break;
  }
  return users;
}

function askPassword() {
  return new Promise(resolve => {
    const rl = readline.createInterface({input: process.stdin, output: process.stdout, terminal: true});
    rl.question('Passwort fuer die Testkonten (mindestens 8 Zeichen, verdeckt): ', answer => {
      process.stdout.write('\n');
      rl.close();
      resolve(answer);
    });
    rl._writeToOutput = () => process.stdout.write('*');
  });
}

function profileFor(account) {
  return {taktelio_profile: {firstName: account.firstName, lastName: account.lastName, displayName: account.firstName + ' ' + account.lastName}};
}

export async function seedTestClub({token, password, log = console.log, fetchImpl = fetch}) {
  if (!token) throw Error('SUPABASE_ACCESS_TOKEN fehlt.');
  if (typeof password !== 'string' || password.length < 8 || password.length > 200) throw Error('Passwort mit mindestens 8 Zeichen angeben (TESTCLUB_PASSWORD oder Abfrage).');
  const ref = await resolveProjectRef(token, fetchImpl);
  const base = 'https://' + ref + '.supabase.co';
  const serviceKey = await serviceRoleKey(ref, token);
  const headers = {apikey: serviceKey, Authorization: 'Bearer ' + serviceKey, 'Content-Type': 'application/json'};
  const existing = await listUsers(base, headers);
  const byEmail = new Map(existing.map(u => [String(u.email || '').toLowerCase(), u]));
  const ids = {};
  for (const account of TEST_ACCOUNTS) {
    const current = byEmail.get(account.email.toLowerCase());
    const body = {email: account.email, password, email_confirm: true, user_metadata: profileFor(account)};
    if (current) {
      await jsonOrError(await fetch(base + '/auth/v1/admin/users/' + current.id, {method: 'PUT', headers, body: JSON.stringify(body)}), 'Konto aktualisieren ' + account.email);
      ids[account.key] = current.id;
    } else {
      const created = await jsonOrError(await fetch(base + '/auth/v1/admin/users', {method: 'POST', headers, body: JSON.stringify(body)}), 'Konto anlegen ' + account.email);
      if (!created?.id) throw Error('Keine ID fuer ' + account.email);
      ids[account.key] = created.id;
    }
  }
  await sql(ref, token, buildSeedSql(ids));
  const rows = await sql(ref, token, SUMMARY_SQL);
  log(`Testverein "${CLUB_NAME}" angelegt oder neu aufgesetzt.`);
  const width = Math.max(...TEST_ACCOUNTS.map(a => a.email.length));
  for (const account of TEST_ACCOUNTS) {
    const row = rows.find(r => String(r.email).toLowerCase() === account.email.toLowerCase());
    const role = row ? [row.role, row.teams, row.extra].filter(Boolean).join(', ') : 'ohne Verein';
    log('  ' + account.email.padEnd(width) + '  ' + role);
  }
  log('Anmeldung: https://www.taktelio.app/app mit einem dieser Konten und dem eingegebenen Passwort.');
  return {ref, ids, rows};
}

export async function deleteTestClub({token, log = console.log, fetchImpl = fetch}) {
  if (!token) throw Error('SUPABASE_ACCESS_TOKEN fehlt.');
  const ref = await resolveProjectRef(token, fetchImpl);
  const base = 'https://' + ref + '.supabase.co';
  const serviceKey = await serviceRoleKey(ref, token);
  const headers = {apikey: serviceKey, Authorization: 'Bearer ' + serviceKey, 'Content-Type': 'application/json'};
  await sql(ref, token, `begin;\ndelete from public.workspaces where name=${q(CLUB_NAME)};\ncommit;`);
  const users = await listUsers(base, headers);
  const emails = new Set(TEST_ACCOUNTS.map(a => a.email.toLowerCase()));
  let removed = 0;
  for (const user of users) {
    if (!emails.has(String(user.email || '').toLowerCase())) continue;
    await jsonOrError(await fetch(base + '/rest/v1/rpc/purge_account_data', {method: 'POST', headers, body: JSON.stringify({p_user: user.id})}), 'Daten aufraeumen ' + user.email);
    await jsonOrError(await fetch(base + '/auth/v1/admin/users/' + user.id, {method: 'DELETE', headers}), 'Konto loeschen ' + user.email);
    removed++;
  }
  log(`Testverein "${CLUB_NAME}" und ${removed} Testkonten entfernt.`);
  return {removed};
}

async function main() {
  const token = process.env.SUPABASE_ACCESS_TOKEN;
  if (!token) throw Error('SUPABASE_ACCESS_TOKEN setzen.');
  if (process.argv.includes('--delete')) {
    await deleteTestClub({token});
    return;
  }
  let password = process.env.TESTCLUB_PASSWORD;
  if (!password) {
    if (!process.stdin.isTTY) throw Error('Kein Terminal fuer die Passwortabfrage; TESTCLUB_PASSWORD setzen.');
    password = await askPassword();
  }
  await seedTestClub({token, password});
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => { console.error(error.message); process.exit(1); });
}
