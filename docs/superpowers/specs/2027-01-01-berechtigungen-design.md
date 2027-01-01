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
| `worker/storage.mjs` | Mitglieder verwalten, Trainer/Spieler einladen, Vereinsdaten ändern, Einladungen lesen |
| `worker/teams.mjs` | Mannschaft anlegen/ändern/löschen, Trainer zuordnen, Kader lesen |
| `worker/events.mjs`, `event-series.mjs`, `event-reminders.mjs` | Termine und Serien verwalten, Termin löschen (Ersteller oder Admin), Erinnerungen |
| `worker/tactics.mjs`, `scouting.mjs` | Schreiben und Teilen je Mannschaft, Spieler ausgeschlossen |
| `worker/exercise-ai.mjs`, `exercise-reports.mjs` | KI-Nutzung und Übungsberichte nur für Trainer |
| `worker/images.mjs` | Bild hochladen (Admin oder Trainer der Mannschaft) |
| `worker/open-responses.mjs` | Offene Antworten nur an Kaderspieler der Mannschaft |
| `worker/account.mjs`, `profile.mjs`, `catalog.mjs`, `auth.mjs` | ohne Rollenprüfung |

Auffälligkeiten im Bestand (nur gesammelt, siehe Abschnitt 9):

- `worker/teams.mjs:37` meldet der Oberfläche `canManage: ctx.role!=='player'`, obwohl Löschen und Trainerzuordnung nur Admins dürfen.
- `worker/events.mjs:275` sperrt `player` komplett aus der Terminverwaltung, `worker/events.mjs:378` erlaubt dem Ersteller das Löschen seines Termins unabhängig von der Rolle.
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
| `club.manage` (Verein ändern, Mitglieder verwalten, einladen) | ja | ja | nur Spieler einladen | nein | | | |
| `team.create` (Mannschaft anlegen) | ja | ja | ja | nein | | | |
| `team.delete` (Mannschaft löschen) | ja | ja | nein | nein | | | |
| `team.assign_coach` (Trainer zuordnen) | ja | ja | nein | nein | | | |
| `team.edit` (Mannschaft umbenennen) | ja | ja | | | ja (eigene) | | |
| `events.manage` (Termine und Serien) | ja | ja | nein | nein | ja (eigene) | nein | |
| `event.delete` | admin oder Ersteller | | | | | | |
| `roster.read` (Kader und Kontaktdaten) | ja | ja | | | ja (eigene) | nein | |
| `images.upload` | ja | ja | | | ja (eigene) | | |
| `tactics.write`, `tactics.share` | ja | ja | ja | nein | ja (eigene/gesharte) | nein | |
| `scouting.write` | ja | ja | ja (eigene Einträge) | nein | lesen geteilt | nein | |
| `library.use` (KI-Plan, Übung, Berichte) | ja | ja | ja | nein | | | |
| `cash.write` (Kassenbuch und Beiträge) | ja | ja | | | ja (eigene) | nein | ja |
| `cash.read_own` (eigener Zahlungsstand) | ja | ja | ja | ja | ja | ja | |
| `profile.edit_own` (eigenes Profil, eigenes Konto) | ja | ja | ja | ja | ja | ja | |

Bestehendes Verhalten, das der Katalog abbilden muss und nicht glätten soll: `invite.player` darf jedes Nicht-Spieler-Mitglied (`worker/storage.mjs:172`); `event.delete` darf jeder Ersteller (`worker/events.mjs:378`); `team.edit` darf der Team-Coach auch ohne Trainerrolle im Verein (RLS `team_rename`). Die Tabelle ist die Zielbeschreibung, maßgeblich ist beim Umstellen der Ist-Code; jede Abweichung zwischen Tabelle und Code wird im Umsetzungsschritt als Kommentar im Katalog festgehalten.

Zusatzrechte (`team_permissions`): nur Schlüssel, die in der Spalte `assignable` des Katalogs stehen. Stufe 1: `cash.write`. Ein Zusatzrecht gilt nur für die eingetragene Mannschaft. Admins des Vereins und der Trainer der Mannschaft bekommen `cash.write` kraft Rolle, ohne Eintrag.

Zugriffsmodell im Code: `can(access, permission, teamId?)`. `access` ist `{ role, teams: [{ teamId, role, permissions: ['cash.write'] }] }`. Der Worker baut `access` einmal je Anfrage aus `ctx` (Vereinsrolle) und den `team_members`- und `team_permissions`-Zeilen der Person. Teambezogene Rechte gelten nur, wenn `teamId` in `access.teams` liegt. `owner` und `admin` haben alle Vereinsrechte, für Mannschaften gelten sie ebenfalls für jede Mannschaft des Vereins.

## 6. Code-Aufbau

`shared/permissions.mjs` exportiert:

- `WORKSPACE_ROLES` (`owner`, `admin`, `trainer`, `player`) und `TEAM_ROLES` (`coach`, `player`) mit deutschen Namen wie in `Club.jsx` (`roles`).
- `PERMISSIONS`: Liste aus Schlüssel, deutschem Namen, Geltungsbereich (`workspace` oder `team`), `assignable` (bool).
- `ROLE_PERMISSIONS`, `TEAM_ROLE_PERMISSIONS`, `EXTRA_PERMISSION_GRANTS` (welche Rolle welches Zusatzrecht ohnehin hat).
- `can(access, permission, teamId)` und `canAnywhere(access, permission)` für Listen-Knöpfe (z. B. `canManage` in `/api/events`).
- `teamPermissionsFor(access, teamId)` für die Oberfläche.

Worker: `cloudContext` in `worker/storage.mjs` bleibt für Rolle und Verein; die Teamzuordnungen lädt ein neuer Helfer in `worker/permissions.mjs` (`loadAccess(ctx)` mit den Zeilen aus `team_members` und `team_permissions` der Person im Verein). Jede bisherige Prüfung `['owner','admin'].includes(ctx.role)`, `ctx.role==='player'`, `role==='trainer'` und die `team_members?...&role=eq.coach`-Abfragen werden durch `can(access, …)` oder `canAnywhere(access, …)` ersetzt. Die Fehlermeldungen und Statuscodes bleiben wortgleich.

SQL: Die Helfer in `private` bleiben namentlich bestehen (`is_workspace_admin`, `is_team_coach`, `is_team_member`, `is_workspace_member`), neue Helfer kommen für Zusatzrechte hinzu:

- `private.has_team_permission(tid uuid, perm text)`: Eintrag in `team_permissions` für `auth.uid()`, `tid` und `perm`.
- `private.can_manage_team_cash(tid uuid)` (aus dem Kassen-Entwurf übernommen, ersetzt `is_team_treasurer`): `is_workspace_admin(team_workspace(tid)) or is_team_coach(tid) or has_team_permission(tid,'cash.write')`.

Gleichlauf: `tests/permissions-parity.test.mjs` liest `shared/permissions.mjs` und die neue Migration, prüft dass die `check`-Liste von `team_permissions.permission` und die Rechte, die SQL-Helfer auswerten, genau den `assignable`-Schlüsseln entsprechen. `tests/permissions-api.test.mjs` prüft die Matrix aus Abschnitt 5 für jede Rolle gegen `can()`; `tests/permissions.sql` prüft die SQL-Helfer mit echten Zeilen (Eintrag gilt nur für seine Mannschaft, Admin und Coach ohne Eintrag, fremde Mannschaft nein).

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
- Schreiben und Löschen: nur `private.is_workspace_admin(private.team_workspace(team_id))`. Kein Update-Recht (Eintrag anlegen oder löschen).

Die Migration trägt wie gewohnt `revoke all` vor den Grants (Standardrechte-Lücke in Supabase), steht in `scripts/database-schema.mjs` am Listenende, bekommt einen SQL-Test in `tests/database.test.mjs` und erweitert `private.export_user_data` (eigene Einträge mit Mannschaft und Recht) und `private.purge_account_data` (Zeilen mit `user_id` kaskadieren, `created_by` wird null) auf Basis der jüngsten Fassung. `team_treasurers` gibt es in dieser Migration nicht; der Kassen-Branch (noch nicht eingespielt) wird danach auf `team_permissions` mit `permission = 'cash.write'` umgestellt.

## 8. Oberfläche

Ort: `src/components/Club.jsx`, Karte „Mitglieder“, sichtbar für Admins und Inhaber (wie heute die Rollenauswahl).

Je Mitglied (außer Inhaber) unter der bestehenden Rollenzeile eine aufklappbare oder direkt sichtbare Teamliste: Mannschaft, Teamrolle (`Trainer` oder `Spieler`) und für jede Mannschaft, in der die Person steht, ein Schalter „Kassenwart“. Ein Spieler ohne Trainerkarte bekommt den Schalter trotzdem angezeigt, wenn er zur Mannschaft gehört (Benni: Zusatzrecht auch für Spieler). Schalter an heißt Eintrag `cash.write` in `team_permissions`, Schalter aus heißt Eintrag gelöscht. Speichern sofort beim Umschalten, Fehlermeldung per Toast wie bei der Rollenauswahl, Beschriftung mit `aria-label` („Kassenwart für A-Jugend“), Trefferfläche mindestens 44 px (`min-h-11`).

API: bestehendes `POST /api/club/member` bekommt die Aktion `permission` mit `{ userId, teamId, permission, enabled }`; Prüfung nur `owner`/`admin`, `permission` muss in `assignable` stehen (sonst 400), `teamId` muss zum Verein des Mitglieds gehören (sonst 400). `GET /api/club` liefert je Mitglied zusätzlich `teams: [{ teamId, name, role, permissions: ['cash.write'] }]` statt der bisherigen `teams: text[]`; die Prüfung `club_members` in SQL wird entsprechend erweitert (Team-ID, Teamrolle des Mitglieds, Einträge aus `team_permissions`). Dazu die Liste der Mannschaften des Vereins im `GET /api/club`, damit der Admin auch eine Person ohne Teamzuordnung als Kassenwart einer Mannschaft eintragen kann; dafür legt die Aktion `permission` mit `enabled: true` fehlende `team_members`-Zuordnung nicht an, der Schalter erscheint nur an Mannschaften, in denen die Person Mitglied ist (Vorschlag, ein Satz: Kassenwart ohne Mannschaftsmitgliedschaft ist ein Sonderfall und bleibt bis auf Weiteres draußen).

## 9. Sammelliste Lücken (nicht Teil dieser Runde)

- `worker/teams.mjs:37`: `canManage` an der Oberfläche breiter als die tatsächlichen Rechte (Löschen und Trainerzuordnung nur Admin).
- `worker/events.mjs:275` gegen `worker/events.mjs:378`: Spieler können keine Termine verwalten, aber einen eigenen Termin löschen, auch wenn die Rolle inzwischen Spieler ist.
- `worker/storage.mjs:172`: Spieler einladen darf jedes Nicht-Spieler-Mitglied, nicht nur Trainer einer Mannschaft.
- Doppelung zwischen SQL-Policies und Worker-Prüfungen bleibt bestehen (technisch nicht vermeidbar, RLS bleibt maßgeblich).

## 10. Umsetzungsschritte (Vorschlag)

1. `shared/permissions.mjs` mit Katalog, `can()`, Parity-Test und Rollenmatrix-Test. Worker-Prüfungen umstellen, vorher und nachher Fehlermeldungen und Statuscodes wortgleich; Nachweis über die vorhandenen API-Tests.
2. Migration `team_permissions` samt SQL-Helfern, `team_permissions` in `GET /api/club`, neue Aktion `permission` in `POST /api/club/member`, Mitglieder-Reiter in `Club.jsx`, API- und SQL-Tests.
3. Kassen-Branch `feature/mannschaftskasse` nach dem Merge dieses Branches auf `team_permissions` umstellen (`team_treasurers` streichen, `can_manage_team_cash` nutzt `has_team_permission`), erst dann Kasse live nehmen.

Offen und in dieser Runde nicht entschieden: ob die Lücken aus Abschnitt 9 danach einzeln angegangen werden.

## 11. Offene Punkte

- Weitere Zusatzrechte (z. B. Scouting teilen, Termine verwalten für Einzelne) sind nur als Möglichkeit vorgesehen, nicht gebaut.
- Ein Kassenwart ohne Mannschaftsmitgliedschaft bleibt außen vor (Abschnitt 8).
- Prüfung der Sicht mit echtem Admin- und Spielerkonto nach dem Deploy (`references/sichtpruefung-live.md`).
