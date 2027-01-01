import test from 'node:test';
import assert from 'node:assert/strict';
import {CLUB_NAME, TEST_ACCOUNTS, buildSeedSql, SUMMARY_SQL} from '../scripts/seed-testclub.mjs';

test('Testkonten decken die Rollenmatrix ab und nutzen nur Testadressen', () => {
  assert.equal(TEST_ACCOUNTS.length, 9);
  const emails = TEST_ACCOUNTS.map(a => a.email.toLowerCase());
  assert.equal(new Set(emails).size, 9);
  for (const email of emails) assert.match(email, /^testclub-[a-z-]+@example\.com$/);
  const byKey = Object.fromEntries(TEST_ACCOUNTS.map(a => [a.key, a]));
  assert.equal(byKey.inhaber.member, 'owner');
  assert.equal(byKey.admin.member, 'admin');
  assert.deepEqual(
    TEST_ACCOUNTS.filter(a => a.member === 'trainer' && a.teamRole === 'coach').map(a => [a.team, a.key]),
    [['A-Jugend', 'trainer-a'], ['B-Jugend', 'trainer-b']],
  );
  assert.equal(byKey['trainer-frei'].member, 'trainer');
  assert.equal(byKey['trainer-frei'].team, undefined);
  assert.equal(byKey['spieler-a-kasse'].extra, 'cash.write');
  assert.equal(byKey['spieler-a-kasse'].team, 'A-Jugend');
  assert.equal(byKey['spieler-b'].team, 'B-Jugend');
  assert.equal(byKey.neu.member, null);
});

test('Seed-SQL legt alle Mitglieder, Mannschaften, Termine und Kassenzeilen an', () => {
  const ids = Object.fromEntries(TEST_ACCOUNTS.map((a, i) => [a.key, '00000000-0000-4000-8000-' + String(i).padStart(12, '0')]));
  const sql = buildSeedSql(ids);
  assert.ok(sql.startsWith('begin;'));
  assert.ok(sql.trimEnd().endsWith('commit;'));
  assert.ok(sql.includes(`delete from public.workspaces where name='${CLUB_NAME}';`));
  assert.ok(sql.includes(`values('${CLUB_NAME}',` + `'${ids.inhaber}')`));
  for (const role of ["'owner'", "'admin'", "'trainer'", "'player'"]) assert.ok(sql.includes(role), role);
  assert.equal(sql.split('insert into public.memberships').length - 1, 1);
  assert.equal((sql.match(/\(wid,'00000000-0000-4000-8000-00000000000\d',/g) || []).length, 8, 'acht Mitglieder mit Verein');
  assert.ok(sql.includes("'A-Jugend'"));
  assert.ok(sql.includes(`'${ids['spieler-a-kasse']}','cash.write'`));
  assert.ok(sql.includes('insert into public.events'));
  assert.ok(sql.includes('insert into public.event_responses'));
  assert.ok(sql.includes('insert into public.team_fees'));
  assert.ok(sql.includes('insert into public.team_fee_charges'));
  assert.ok(sql.includes('insert into public.team_cash_entries'));
  assert.throws(() => buildSeedSql({}), /Konto fehlt/);
  const partial = {...ids};
  delete partial['spieler-b'];
  assert.throws(() => buildSeedSql(partial), /Konto fehlt: spieler-b/);
});

test('Uebersicht fragt nur den Testverein ab', () => {
  assert.ok(SUMMARY_SQL.includes(`w.name='${CLUB_NAME}'`));
  assert.ok(!SUMMARY_SQL.includes('SC 27'));
});
