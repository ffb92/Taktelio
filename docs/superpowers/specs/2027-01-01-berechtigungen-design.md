# Berechtigungen – Design

Stand: 01.01.2027, Branch `feature/berechtigungen` (ab `origin/main`, Commit `b3d05b9`). Grundlage: Bennis Wunsch vom 01.01.2027, einen Bereich für Berechtigungen anzulegen, weil das Projekt wächst, plus die Entscheidungen aus der Grill-Runde vom 01.01.2027. Bestand geprüft in `worker/*.mjs`, `supabase/migrations/20261122170000_team_coach_scope.sql`, `supabase/migrations/20261206150000_role_team_sync.sql`, `supabase/migrations/20270101120000_team_cash.sql` (Branch `feature/mannschaftskasse`), `src/components/Club.jsx`.

## 1. Ziel und Warum

Rechte in Taktelio hängen heute an zwei festen Rollenebenen und werden an rund 35 Stellen im Worker und in den RLS-Policies der Datenbank einzeln geprüft. Mit jedem neuen Modul kommt eine weitere Prüfung dazu, und Sonderrechte wie der Kassenwart bekommen eigene Tabellen. Das wird unübersichtlich und fehleranfällig: dieselbe Frage („darf diese Person das für diese Mannschaft?“) wird an vielen Stellen unterschiedlich beantwortet.

Der Bereich Berechtigungen besteht aus zwei Teilen:

1. Eine zentrale Rechteprüfung im Code: ein Katalog (`shared/permissions.mjs`), aus dem Worker und Oberfläche ableiten, wer was darf, und der für die Datenbank gespiegelt wird.
2. Eine sichtbare Verwaltung in der App: Vereinsinhaber und Admins pflegen im Mitglieder-Reiter der Vereinseinstellungen neben der Vereinsrolle auch Mannschaftszuordnung und Zusatzrechte wie „Kassenwart“.

## 2. Bestandsaufnahme

| Ebene | Wo | Werte |
|---|---|---|
| Verein | `public.memberships.role` | `owner`, `admin`, `trainer`, `player` |
| Mannschaft | `public.team_members.role` | `coach`, `player` |
| Kassenwart | `public.team_treasurers` (Branch `feature/mannschaftskasse`, nicht gemergt, Migrationen nicht eingespielt) | Person je Mannschaft |

RLS-Helfer in der Datenbank: `private.workspace_role`, `private.is_workspace_admin`, `private.is_workspace_member`, `private.is_team_member`, `private.is_team_coach`, `private.team_workspace` (alle `20261122170000_team_coach_scope.sql`), dazu `private.is_team_treasurer`, `private.can_manage_team_cash`, `private.can_manage_fee` (Kassen-Branch).

Prüfungen im Worker, verteilt auf 12 Module, mit jeweils eigener Schreibweise (`['owner','admin'].includes(ctx.role)`, `ctx.role==='player'`, `role==='trainer'`, `team_members?...&role=eq.coach`):

| Modul | Geprüfte Rechte |
|---|---|
| `worker/storage.mjs` | Mitglieder verwalten, Trainer/Spieler einladen, Vereinsdaten ändern, Einladungen lesen/widerrufen; `storageApi` zusätzlich Mannschaftsfreigabe von Einheiten und eigene Übungen (`created_by`) |
| `worker/teams.mjs` | Mannschaft anlegen/ändern/löschen, Trainer zuordnen, Spieler zuordnen/entfernen, Kader lesen |
| `worker/events.mjs`, `event-series.mjs`, `event-reminders.mjs` | Termine und Serien verwalten, Termin löschen, Erinnerungen, eigene Rückmeldung |
| `worker/tactics.mjs`, `scouting.mjs` | Schreiben (nur eigene Einträge) und Teilen je Mannschaft, Lesen geteilter Einträge, Spieler ausgeschlossen |
| `worker/exercise-ai.mjs`, `exercise-reports.mjs` | KI-Nutzung und Übungsberichte nur für Trainer |
| `worker/images.mjs` | Bild verwalten (Admin oder Trainer der Mannschaft) |
| `worker/open-responses.mjs` | wählt offene Kaderspieler über den Kader (RLS `workspace_roster`), keine eigene Rollenprüfung |
| `worker/api.mjs:175` | zentraler Spieler-Gate für einen Teil der Bereiche (`ctx.role==='player'`) |
| `worker/account.mjs`, `profile.mjs`, `catalog.mjs`, `auth.mjs` | ohne Rollenprüfung |

Jüngste Fassungen für Export und Purge: `export_user_data` und `purge_account_data` in `20261227181000_scouting_account.sql` (diese Fassung enthält zusätzlich `scoutingPlayers`); beide Funktionen werden auch von den Kassen-Migrationen auf dem Kassen-Branch überschrieben (dort später nachziehen).

Auffälligkeiten im Bestand (nur gesammelt, siehe Abschnitt 9):

- `worker/teams.mjs:37` meldet der Oberfläche `canManage: ctx.role!=='player'`, obwohl Löschen und Trainerzuordnung nur Admins dürfen.
- `worker/events.mjs:275` sperrt `player` komplett aus der Terminverwaltung; `worker/events.mjs:378` erlaubt dem Ersteller das Löschen seines Termins, die RLS-Policy `event_delete` verlangt zusätzlich Team-Coach (`20261122170000_team_coach_scope.sql:106-111`).
- Ein Vereinsmitglied mit Rolle `player`, das zugleich Team-Coach ist, wird im Worker überall über `ctx.role==='player'` vor der Teamrolle abgewiesen, obwohl die RLS `is_team_coach` zulässt (`worker/events.mjs:275`, `worker/tactics.mjs:87`, `worker/scouting.mjs:155`, `worker/teams.mjs:77`).
- `worker/storage.mjs:172` erlaubt jedem Nicht-Spieler das Einladen von Spielern, auch wenn die Personen nicht Trainer einer Mannschaft sind.
- Der Kassen-Entwurf prüft `is_workspace_admin`, `is_team_coach` und `is_team_treasurer` in SQL und spiegelt dieselbe Logik noch einmal im Worker (`worker/` Kassenmodul folgt).

## 3. Marktvergleich

Recherchiert am 01.01.2027.

| Anbieter | Was es gibt |
|---|---|
| SpielerPlus | Rollen je Team mit Rechten aus einer Berechtigungstabelle; wer „Rollen verwalten“ hat, ist Admin. In der kostenlosen Version ist das die Rolle Trainer. Eigene Rollen mit eigenen Rechten sind Premium. Ein Team braucht immer mindestens eine Person mit Trainerrolle. |
| Spond | Admin-Rollen je Gruppe mit einzeln anklickbaren Rechten (Mitglieder, Administratoren, Dateien, Events, Zahlungen, Beiträge, Posts); Club-Rollen auf Vereinsebene. Rechte gelten für die ganze Gruppe, nicht für Untergruppen. Mitglieder können punktuell Rechte zum Erstellen von Beiträgen, Terminen, Zahlungen bekommen. |
| TeamSnap | Feste Rollen: Vereinsinhaber, Org-Admin, Programm-Admin, Team-Owner, Team-Manager, Spieler, Nicht-Spieler; dazu eine volle Rechtevergleichstabelle je Rolle. Manager-Rechte werden an der Mitgliedschaft umgeschaltet. |

Quellen:

- https://support.spielerplus.de/hc/de/articles/6574812075025-Wie-benenne-ich-einen-neuen-Admin-Trainer
- https://support.spielerplus.de/hc/de/articles/4415701257617-Wie-vergebe-ich-Rollen-an-Mitglieder-Wie-kann-ich-Rollen-entziehen
- https://help.spond.com/en/articles/25889-spond-app-how-to-create-admin-roles-and-set-permissions-in-the-app
- https://help.spond.com/club/en/articles/197487-group-roles
- https://helpme-teams.teamsnap.com/article/2906-user-roles-permissions-teamsnap-for-teams-and-teamsnap-for-clubs-and-leagues

Übernommen:

- Feste Rollen je Verein und Mannschaft, kein Rollenbaukasten (wie TeamSnap, SpielerPlus in der Grundfassung).
- Zusatzrechte punktuell an einer Person und einer Mannschaft, sichtbar in der Mitgliederliste (wie TeamSnap Manager-Schalter, Spond Einzelrechte).
- Schalter statt Matrix: der Admin sieht an der Person, was sie darf, und klickt es an.

Nicht übernommen:

- Frei definierbare eigene Rollen und eine editierbare Rechte-Matrix pro Verein (Spond, SpielerPlus Premium). Bei vier festen Rollen plus Zusatzrechten ist der Nutzen klein und der Pflegeaufwand groß.
- Rechtevergabe durch Trainer für ihre Mannschaften; bei Taktelio vergibt der Verein (siehe Abschnitt 4).
- Vereins- und Programmebenen nach TeamSnap-Vorbild; Taktelio hat nur Verein und Mannschaft.

## 4. Entscheidungen (Benni, 01.01.2027)

- Der Bereich liefert beides: zentrale Rechteprüfung im Code und sichtbare Verwaltung in der App.
- Feste Rollen bleiben: Verein `owner`, `admin`, `trainer`, `player`; Mannschaft `coach`, `player`. Dazu Zusatzrechte wie Kassenwart.
- Zentrale Quelle ist `shared/permissions.mjs`: Rechte, Zuordnung Rolle zu Recht, deutsche Namen. Worker und Oberfläche nutzen ihn, die SQL-Helfer für RLS spiegeln ihn, ein Test prüft den Gleichlauf.
- Zusatzrechte werden pro Person und Mannschaft vergeben, in einer allgemeinen Tabelle `team_permissions` (`team_id`, `user_id`, `permission`).
- In Stufe 1 gibt es als Zusatzrecht nur `cash.write` (Kassenwart). Die Tabelle ist für weitere Rechte angelegt.
- Ein Zusatzrecht kann jedes Vereinsmitglied bekommen, auch ein Spieler. Spieler bleiben sonst nur Leser.
- Kassenrecht haben: wer als Kassenwart eingetragen ist, der Trainer der Mannschaft und Admins (wie im Kassen-Entwurf).
- Der Bereich ersetzt `team_treasurers`; der Kassen-Branch wird danach nachgezogen.
- Bedienung nur durch Vereinsinhaber und Admins, im Mitglieder-Reiter der Vereinseinstellungen (`Club.jsx`), nicht als eigener Reiter.
- Umstellung der bestehenden Prüfungen erfolgt strikt verhaltensgleich. Gefundene Lücken werden nur gesammelt (Abschnitt 9), nicht in derselben Runde geändert.

Ohne eigene Frage entschieden (Frage in der Runde übersprungen): erst Design, dann Umsetzung in kleinen Schritten.

## 5. Rechtemodell

Ein Recht ist eine Handlung an einem Gegenstand, der entweder zum Verein oder zu einer Mannschaft gehört. Die Prüfung fragt immer: darf diese Person dieses Recht für diesen Verein oder diese Mannschaft?

Rollenrechte (fest im Katalog, nicht änderbar):

| Recht | owner | admin | trainer | player | Team-coach | Team-player | Zusatzrecht |
|---|---|---|---|---|---|---|---|
| `club.manage` (Verein ändern, Mitglieder verwalten, Mannschaften anlegen/löschen) | ja | ja | nein | nein | | | |
| `invite.trainer` (Trainer einladen) | ja | ja | nein | nein | | | |
| `invite.player` (Spieler einladen) | ja | ja | ja | nein | | | |
| `invite.own` (eigene Einladungen lesen und widerrufen) | ja | ja | ja | nein | | | |
| `team.create` (Mannschaft anlegen) | ja | ja | ja | nein | | | |
| `team.assign_coach` (Trainer zuordnen) | ja | ja | nein | nein | | | |
| `team.manage_members` (Spieler zuordnen/entfernen, Mannschaft umbenennen) | ja | ja | | | ja (eigene) | | |
| `events.manage` (Termine, Serien, Import, Erinnerungen) | ja | ja | nein | nein | ja (eigene) | nein | |
| `events.respond` (eigene Rückmeldung geben) | ja | ja | ja | ja | ja | ja | |
| `events.delete` (Termin löschen) | ja | ja | | | Ersteller und Team-Coach | | |
| `roster.read` (Kader, ohne E-Mail für Team-Spieler) | ja | ja | | | ja (eigene) | eigene Mannschaft, ohne E-Mail | |
| `images.manage` (Bild hochladen/löschen) | ja | ja | | | ja (eigene) | | |
| `tactics.write` (Bretter/Aufstellungen anlegen/ändern/löschen) | ja | ja | ja (eigene) | nein | ja (eigene) | nein | |
| `tactics.share` (einer Mannschaft zuordnen) | ja | ja | ja (eigene Mannschaften) | nein | ja (eigene) | nein | |
| `scouting.write` (eigene Einträge anlegen/ändern/löschen) | ja | ja | ja | nein | ja (eigene) | nein | |
| `scouting.share` (Eintrag einer Mannschaft zuordnen) | ja | ja | ja (eigene Mannschaften) | nein | ja (eigene) | nein | |
| `plans.share` (Trainingsplan für eine Mannschaft freigeben) | ja | ja | | | ja (eigene) | | |
| `library.use` (KI-Plan, Übung, Berichte) | ja | ja | ja | nein | | | |
| `cash.write` (Kassenbuch und Beiträge) | ja | ja | | | ja (eigene) | nein | ja |
| `cash.read_own` (eigener Zahlungsstand) | ja | ja | ja | ja | ja | ja | |
| `profile.edit_own` (eigenes Profil, eigenes Konto) | ja | ja | ja | ja | ja | ja | |

Was `can()` nicht abbildet: Eigentumsprüfungen am Ersteller (`created_by===ctx.user.id`) bleiben eigene Vergleiche neben `can()` (Taktik-PUT, Scouting-Schreiben, eigene Übungen, eigene Einladungen, Termin löschen). Sie gehören nicht in den Katalog, weil sie an der Zeile hängen, nicht an der Rolle.

Rollenpräzedenz (bestehendes Verhalten, strikt beibehalten): Ein Vereinsmitglied mit Rolle `player` bekommt keine an die Teamrolle `coach` gebundenen Rechte, auch wenn es eine Coach-Zeile hat; der Worker weist es vorher ab. Einzige Ausnahme sind Einträge in `team_permissions` (ein Spieler als Kassenwart darf Kasse schreiben). `owner` und `admin` haben alle Vereinsrechte und handeln für jede Mannschaft des Vereins wie der Team-Coach.

Bestehendes Verhalten, das der Katalog abbilden muss und nicht glätten soll: `invite.player` darf jedes Nicht-Spieler-Mitglied (`worker/storage.mjs:172`); Termin löschen darf der Ersteller, wirksam aber nur mit Team-Coach-Rolle (RLS `event_delete`); Mannschaft umbenennen darf der Team-Coach auch ohne Trainerrolle im Verein (RLS `team_rename`); Kader der eigenen Mannschaft sehen Team-Spieler, aber ohne E-Mail (`workspace_roster`, `20261218213000_email_notification_optout.sql:157-158`). Maßgeblich ist beim Umstellen der Ist-Code; jede Abweichung zwischen Tabelle und Code wird im Umsetzungsschritt als Kommentar im Katalog festgehalten.

Zusatzrechte (`team_permissions`): nur Schlüssel, die in der Spalte `assignable` des Katalogs stehen. Stufe 1: `cash.write`. Ein Zusatzrecht gilt nur für die eingetragene Mannschaft. Admins des Vereins und der Trainer der Mannschaft bekommen `cash.write` kraft Rolle, ohne Eintrag.

Zugriffsmodell im Code: `can(access, permission, teamId?)`. `access` ist `{ role, teams: [{ teamId, role, permissions: ['cash.write'] }] }`. Der Worker baut `access` einmal je Anfrage aus `ctx` (Vereinsrolle) und den `team_members`- und `team_permissions`-Zeilen der Person. Teambezogene Rechte gelten nur, wenn `teamId` in `access.teams` liegt. `owner` und `admin` haben alle Vereinsrechte, für Mannschaften gelten sie ebenfalls für jede Mannschaft des Vereins. `can()` deckt nur Rollen-, Teamrollen- und Zusatzrechte; Erstellerprüfungen bleiben daneben.

## 6. Code-Aufbau

`shared/permissions.mjs` exportiert:

- `WORKSPACE_ROLES` (`owner`, `admin`, `trainer`, `player`) und `TEAM_ROLES` (`coach`, `player`) mit deutschen Namen wie in `Club.jsx` (`roles`).
- `PERMISSIONS`: Liste aus Schlüssel, deutschem Namen, Geltungsbereich (`workspace` oder `team`), `assignable` (bool).
- `ROLE_PERMISSIONS`, `TEAM_ROLE_PERMISSIONS`, `EXTRA_PERMISSION_GRANTS` (welche Rolle welches Zusatzrecht ohnehin hat).
- `can(access, permission, teamId)` und `canAnywhere(access, permission)` für Listen-Knöpfe (z. B. `canManage` in `/api/events`).
- `teamPermissionsFor(access, teamId)` für die Oberfläche.

Worker: `cloudContext` in `worker/storage.mjs` bleibt für Rolle und Verein; die Teamzuordnungen lädt ein neuer Helfer in `worker/permissions.mjs` (`loadAccess(ctx)` mit den Zeilen aus `team_members` und `team_permissions` der Person im Verein). Jede bisherige Prüfung `['owner','admin'].includes(ctx.role)`, `ctx.role==='player'`, `role==='trainer'` und die `team_members?...&role=eq.coach`-Abfragen werden durch `can(access, …)` oder `canAnywhere(access, …)` ersetzt. Bezug der Listenflags: `GET /api/teams` `canManage` ist `canAnywhere(access,'team.create')` (heute `ctx.role!=='player'`), `GET /api/events` und `GET /api/events/week` `canManage` ist `canAnywhere(access,'events.manage')`, `event-series` `canManage(ctx,teams,teamId)` ist `can(access,'events.manage',teamId)`, Erinnerungen in `worker/event-reminders.mjs` ebenso. `worker/open-responses.mjs` bleibt unverändert (keine Rollenprüfung, RLS `workspace_roster`). Die Fehlermeldungen und Statuscodes bleiben wortgleich.

SQL: Die Helfer in `private` bleiben namentlich bestehen (`is_workspace_admin`, `is_team_coach`, `is_team_member`, `is_workspace_member`), neue Helfer kommen für Zusatzrechte hinzu, alle `security definer`, `stable`, `set search_path=''`, mit `revoke all … from public,anon` und `grant execute … to authenticated`:

- `private.has_team_permission(tid uuid, perm text)`: Eintrag in `team_permissions` für `auth.uid()`, `tid` und `perm`.
- `private.can_manage_team_cash(tid uuid)` (aus dem Kassen-Entwurf übernommen, ersetzt `is_team_treasurer`): `is_workspace_admin(team_workspace(tid)) or is_team_coach(tid) or has_team_permission(tid,'cash.write')`.

Gleichlauf: `tests/permissions.test.mjs` (Node) prüft die Matrix aus Abschnitt 5 für jede Rolle gegen `can()` und `canAnywhere()` sowie die Rollenpräzedenz (Spieler mit Coach-Zeile, Spieler mit `cash.write`); `tests/permissions-parity.test.mjs` liest `shared/permissions.mjs` und die neue Migration und prüft, dass die `check`-Liste von `team_permissions.permission` den `assignable`-Schlüsseln entspricht und die Funktions-Grants für die neuen Helfer gesetzt sind; `tests/permissions.sql` (in `tests/database.test.mjs` eingetragen) prüft die SQL-Helfer mit echten Zeilen (Eintrag gilt nur für seine Mannschaft, Admin und Coach ohne Eintrag, fremde Mannschaft nein, anon darf nicht).

## 7. Datenbank

Neue Migration (Zeitstempel bei Umsetzung gegen `origin/main` setzen, mindestens `20270101130000_berechtigungen.sql`):

```sql
create table public.team_permissions (
 team_id uuid not null references public.teams(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 permission text not null check(permission in ('cash.write')),
 created_by uuid references auth.users(id) on delete set null,
 created_at timestamptz not null default now(),
 primary key(team_id,user_id,permission)
);
create index team_permissions_user on public.team_permissions(user_id);
alter table public.team_permissions enable row level security;
revoke all on public.team_permissions from public,anon,authenticated;
grant select,insert,delete on public.team_permissions to authenticated;
```

Policies:

- Lesen: `private.is_workspace_admin(private.team_workspace(team_id))` oder eigene Zeile (`user_id = auth.uid()`). Der Admin braucht die Liste für den Mitglieder-Reiter, die Person selbst sieht ihre Einträge.
- Schreiben: nur `private.is_workspace_admin(private.team_workspace(team_id))` und der Zielnutzer ist Mitglied desselben Vereins (`private.is_workspace_member(private.team_workspace(team_id), user_id)`). Löschen: nur Admin. Kein Update-Recht (Eintrag anlegen oder löschen).

Weitere Änderungen in derselben Migration:

- `private.remove_member(wid uuid, member uuid)` (jüngste Fassung `20261206140000_club_member_admin.sql`) löscht ausdrücklich auch die `team_permissions`-Zeilen der Person in den Mannschaften des Vereins (`delete from public.team_permissions tp using public.teams t where t.id=tp.team_id and t.workspace_id=wid and tp.user_id=member`). `private.set_member_role` bleibt unverändert.
- `private.purge_account_data(uuid)` (jüngste Fassung `20261227181000_scouting_account.sql`) löscht `auth.users` nicht, deshalb die `team_permissions`-Zeilen der Person ausdrücklich löschen und im Zählerblock mitführen; `created_by` anderer Zeilen wird null. `private.export_user_data(uuid)` (jüngste Fassung ebenfalls `20261227181000_scouting_account.sql`) bekommt einen Schlüssel `teamPermissions` mit Mannschaftsname und Recht der Person. Beide auf Basis der jüngsten Fassung, Wrapper und Rechte mitgezogen.
- Trigger `team_members_clear_permissions` (AFTER DELETE auf `public.team_members`, Funktion `private.clear_team_permissions()`) löscht die `team_permissions`-Zeilen der entfernten Person für diese Mannschaft: `worker/teams.mjs` `removeMember` löscht nur die `team_members`-Zeile, der Eintrag bliebe sonst unsichtbar weiter wirksam.

Die Migration trägt wie gewohnt `revoke all` vor den Grants (Standardrechte-Lücke in Supabase), steht in `scripts/database-schema.mjs` am Listenende, bekommt `tests/permissions.sql` in der SQL-Testliste von `tests/database.test.mjs`. `team_treasurers` gibt es in dieser Migration nicht; der Kassen-Branch (noch nicht eingespielt) wird danach auf `team_permissions` mit `permission = 'cash.write'` umgestellt und seine Migrationen erhalten neue, spätere Zeitstempel (sie sind heute `20270101120000`/`20270101121000`, also älter als die Rechte-Migration und würden Export/Purge sonst wieder ohne `team_permissions` überschreiben).

## 8. Oberfläche

Ort: `src/components/Club.jsx`, Karte „Mitglieder“, sichtbar für Admins und Inhaber (wie heute die Rollenauswahl).

Je Mitglied (außer Inhaber) unter der bestehenden Rollenzeile eine Teamliste: Mannschaft, Teamrolle (`Trainer` oder `Spieler`) und je Mannschaft ein Schalter „Kassenwart“. Ein Spieler ohne Trainerkarte bekommt den Schalter angezeigt, wenn er zur Mannschaft gehört (Benni: Zusatzrecht auch für Spieler). Schalter an heißt Eintrag `cash.write` in `team_permissions`, Schalter aus heißt Eintrag gelöscht. Admin und Team-Coach haben `cash.write` ohnehin: bei ihnen zeigt der Schalter den wirksamen Zustand an und ist mit Hinweis „darf als Trainer/Vereinsadmin“ gesperrt; der Schalter verwaltet nur `team_permissions`-Einträge. Speichern sofort beim Umschalten, Fehlermeldung per Toast wie bei der Rollenauswahl, `aria-label` („Kassenwart für A-Jugend“), Trefferfläche mindestens 44 px (`min-h-11`).

API: Das bestehende `rpc/club_members` bleibt in Rückgabeform unverändert (`teams text[]`). Neue RPC `public.club_member_teams(wid uuid)` (security invoker, dahinter `private.club_member_teams`, nur für Inhaber/Admin) liefert je Zeile `team_id`, `user_id`, `team_name`, `team_role`, `permission` (null oder `'cash.write'`), sortiert nach Teamname und E-Mail; `GET /api/club` gibt das Ergebnis als `memberTeams` mit zurück. Die Mannschaftsliste im Reiter kommt weiter aus `GET /api/teams` wie heute. `POST /api/club/member` bekommt die Aktion `permission` mit `{ userId, teamId, permission, enabled }`: Prüfung `owner`/`admin` ausdrücklich vor der Aktion (nicht wie bei `role`/`remove` erst die Datenbank), `permission` muss in `assignable` stehen (sonst 400), `teamId` muss zum Verein gehören und die Person muss Mitglied dieser Mannschaft sein (sonst 400). Schreiben in `team_permissions` per REST (`POST`/`DELETE` auf `team_permissions`), die Datenbank prüft die Rechte zusätzlich per RLS.

## 9. Sammelliste Lücken (nicht Teil dieser Runde)

- `worker/teams.mjs:37`: `canManage` an der Oberfläche breiter als die tatsächlichen Rechte (Löschen und Trainerzuordnung nur Admin).
- `worker/events.mjs:275` gegen `worker/events.mjs:378` und RLS `event_delete`: Spieler können keine Termine verwalten, ein Ersteller löscht aber nur, solange er Team-Coach ist.
- Vereinsmitglied mit Rolle `player` und Teamrolle `coach` wird im Worker vor der Teamrolle abgewiesen, in der RLS gilt die Teamrolle.
- `worker/storage.mjs:172`: Spieler einladen darf jedes Nicht-Spieler-Mitglied, nicht nur Trainer einer Mannschaft.
- Eigentumsprüfungen (`created_by`) stehen neben den Rollenprüfungen und wandern nicht in `can()`.
- Doppelung zwischen SQL-Policies und Worker-Prüfungen bleibt bestehen (technisch nicht vermeidbar, RLS bleibt maßgeblich).

## 10. Umsetzungsschritte (Vorschlag)

1. `shared/permissions.mjs` mit Katalog, `can()`, `canAnywhere()`, Tests für Matrix und Präzedenz. `worker/permissions.mjs` mit `loadAccess(ctx)` und Umstellung aller Prüfungen in den oben genannten Modulen, strikt verhaltensgleich; Nachweis über die vorhandenen API-Tests.
2. Migration `team_permissions` samt SQL-Helfern, `remove_member`-Aufräumen, Export/Purge, RPC `club_member_teams`, Aktion `permission` in `POST /api/club/member`, Mitglieder-Reiter in `Club.jsx`, API- und SQL-Tests.
3. Kassen-Branch `feature/mannschaftskasse` nach dem Merge dieses Branches auf `team_permissions` umstellen (`team_treasurers` streichen, `can_manage_team_cash` nutzt `has_team_permission`, Migrationen mit neuen Zeitstempeln), erst dann Kasse live nehmen.

Release-Reihenfolge: Migration `20270101130000_berechtigungen.sql` zuerst einspielen, dann den Worker-Code ausrollen, weil `loadAccess` `team_permissions` auf fast jedem geschützten Request abfragt; das Frontend ist rückwärtskompatibel.

Offen und in dieser Runde nicht entschieden: ob die Lücken aus Abschnitt 9 danach einzeln angegangen werden.

## 11. Offene Punkte

- Weitere Zusatzrechte (z. B. Scouting teilen, Termine verwalten für Einzelne) sind nur als Möglichkeit vorgesehen, nicht gebaut.
- Ein Kassenwart ohne Mannschaftsmitgliedschaft bleibt außen vor (Abschnitt 8).
- Prüfung der Sicht mit echtem Admin- und Spielerkonto nach dem Deploy (`references/sichtpruefung-live.md`).
