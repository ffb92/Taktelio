# Social Media: Matchday-Bilder (02.01.2027)

## Ziel

Das Modul Social Media ersetzt den Platzhalter im Navigationspunkt „Social Media“ und erzeugt in Version 1 Instagram-taugliche Matchday-Bilder zu einem Spiel-Termin: ein KI-Hintergrund (fal), echte Logos und sauber gesetzte Texte (Verein, Mannschaft, Gegner, Heim/Auswärts, Datum, Uhrzeit, Wettbewerb, Ort), herunterladbar als PNG in 4:5 (1080×1350) und 9:16 (1080×1920). Aufstellung und Ergebnis-Bilder sowie das Speichern fertiger Bilder folgen später.

## Festlegungen (Interview mit Benni, 02.01.2027)

- Datenquelle: Spiel-Termin aus den Terminen wählen, Angaben (Mannschaft, Gegner, Heim/Auswärts, Datum, Uhrzeit, Wettbewerb, Ort) sind vorausgefüllt und vor dem Erzeugen änderbar.
- Formate: Feed 1080×1350 und Story 1080×1920.
- Einstieg: eigene Seite auf dem vorhandenen Navi-Platz „Social Media“ mit Terminliste; dazu ein Knopf im Spiel-Termin, der die Seite mit diesem Termin vorbelegt.
- Erzeugung: KI-Hintergrund über fal (kostet Credits), Texte und Logos sauber per Zeichnung im Browser, Download als PNG.
- Aussehen: Designer-Profil liefert 2–3 Entwürfe zur Wahl. Benni hat am 02.01.2027 alle drei Entwürfe (A Poster, B Zeit, C Grafik) als auswählbare Vorlagen freigegeben.
- KI nur für den Hintergrund; alle Texte und Logos werden programmatisch aufgesetzt (Bildmodelle verfälschen Text).
- Hintergrund je Mannschaft und Stimmung einmal erzeugen und wiederverwenden; Knopf „Neues Motiv“ erzeugt neu.
- Kein Kontingent und kein Budget in der Pilotphase (Bennis Entscheidung, solange die Pilotphase läuft).
- Ein fal-Lauf im Format 9:16; Feed 4:5 wird mittig daraus beschnitten.
- Fester Prompt je Vorlage, Trainer wählt höchstens die Stimmung.
- Bildinhalte: Vereinsname und Vereinslogo, Mannschaft, Gegner, Heim/Auswärts, Datum, Uhrzeit, Wettbewerb, Ort, Taktelio-Schriftzug klein unten.
- Eigenes Logo: eigenes Logo-Feld im Verein (transparentes PNG/WebP), getrennt vom Vereinsbild.
- Gegnerlogo: Upload je Gegner, Vereins-weit nach Gegnername gemerkt, mit Knopf „Freistellen“.
- Benni legt `FAL_KEY` in Vercel an.

## Zusatzentscheidungen (James, im Interview nicht entschieden oder offen gelassen)

- Fehlt ein Logo (eigenes oder Gegner), erscheint ein sauberes Initialen-Badge im Vereinsstil statt einer Lücke; Benni hat die Frage übersprungen, die Empfehlung gilt.
- Stimmungen (Vorschlag, drei): „Flutlicht“ (`flutlicht`), „Spieltag“ (`spieltag`), „Grafisch“ (`grafik`). Der Hintergrund wird je Mannschaft **und** Stimmung gespeichert (höchstens 3 Aufrufe je Mannschaft, solange niemand „Neues Motiv“ drückt).
- Das Vereinslogo wird ausschließlich auf der Verein-Seite gepflegt (Inhaber/Admin, Feld „Vereinslogo“ in `Club.jsx`). Die Social-Seite zeigt es nur an; ohne Recht erscheint dort der Hinweis „In der Verein-Seite änderbar“.
- Der Knopf im Termin-Detail öffnet die Social-Seite mit vorbelegtem Termin; Grundlage ist ein eigenes Feld `canSocial` am Termin (siehe API).
- Automatische Logo-Beschaffung (Scraping von fussball.de, Wikipedia, Logo-APIs) ist ausgeschlossen: die DFB-Nutzungsbedingungen verbieten Scraping (Stand `references/fussball-de-import.md`), Wikipedia führt Amateurwappen meist nicht und nicht frei, kommerzielle APIs kennen nur Profiklubs. Die KI malt nie ein Logo.
- Texte aus dem Formular werden nicht gespeichert; jede Sitzung startet aus den Termindaten.
- Gegnerlogos sind Vereinsgut: Anlegen, Ersetzen und Löschen darf jede Person, die mindestens eine Mannschaft als Trainer betreut, sowie Admins (`canAnywhere(access,'images.manage')`). Ein Coach darf damit auch Logos anderer Mannschaften pflegen — gewollt, kleine Vereine haben oft nur einen Trainer, der Logos sammelt. Tests decken es ab.
- Tabellen-Select ist auf Vereinsrollen `owner`/`admin`/`trainer` beschränkt (das Modul ist `coachOnly`); Spieler bekommen auch keinen direkten Tabellenzugriff.

## Ablauf

1. Trainer öffnet „Social Media“ (oder drückt im Spiel-Termin „Matchday-Bild“).
2. Seite lädt `GET /api/social`: Verein mit Logo, Stimmungen, kommende Spiel-Termine der sichtbaren Mannschaften (Trainer: eigene; Admins: alle), deren Gegnerlogos und vorhandene Hintergründe.
3. Trainer wählt Termin; Formular ist vorbelegt und änderbar. Vorlage (Standard „Poster“) und Stimmung (Standard „Flutlicht“) wählen.
4. Fehlt der Hintergrund für Mannschaft und Stimmung, wird er beim ersten Bedarf erzeugt (`POST /api/social?action=background`, Wartehinweis „Hintergrund wird erzeugt …“), sonst die gespeicherte Datei geladen.
5. Vorschau zeigt Feed und Story (Canvas). Fehlen Logos, zeigen die Stellen das Initialen-Badge; der Trainer lädt direkt am Gegnerlogo-Feld hoch oder lässt freistellen. Das Vereinslogo steht nur zur Anzeige (Änderung auf der Verein-Seite).
6. „Herunterladen“ unter jeder Vorschau erzeugt das PNG im Browser (native 1080×1350 bzw. 1080×1920); auf Geräten mit `navigator.share` zusätzlich „Teilen“.
7. „Neues Motiv“ erzeugt für Mannschaft und Stimmung einen neuen Hintergrund (Hinweis „erzeugt ein neues KI-Bild“).

## KI-Hintergrund (fal)

- Zugang: `FAL_KEY` als Vercel-Umgebungsvariable (Server), Header `Authorization: Key <FAL_KEY>`. Ohne Key antwortet die Erzeugung 503 „Der Bildzugang ist noch nicht eingerichtet.“; vorhandene Hintergründe, Logos und Downloads funktionieren weiter.
- Erzeugung: `POST https://fal.run/blackforestlabs/flux-3/klein/text-to-image` mit `{prompt, image_size:{width:1080,height:1920}, num_images:1, output_format:'jpeg', enable_prompt_expansion:false}`. `enable_prompt_expansion:false` ist Pflicht, sonst erweitert das Modell den festen Prompt (fal-Default ist `true`). Antwort: `images[0].url`. Beim Bau Feldnamen und Größenstufe gegen das OpenAPI-Schema des Endpoints prüfen. Preis laut fal-Modellseite: 0,009 USD je Bild bei 1K, 0,014 USD bei 2K; 1080×1920 (2,07 MP) liegt vermutlich in der 2K-Stufe, rund 1,3 Cent je Lauf.
- Prompts: feste englische Texte je Stimmung in `shared/social.mjs`, jeweils mit fester Sperre „no text, no letters, no numbers, no logos, no crests, no badges, no watermarks, no people, no faces“ und vertikaler 9:16-Komposition.
  - `flutlicht`: leeres Stadion bei Nacht unter Flutlicht, nasses grünes Gras, leichter Nebel, dunkle Grün- und Navy-Töne, Lichtkegel.
  - `spieltag`: sonniger Amateurplatz am Samstagnachmittag, frisches Grün, Tornetz, blauer Himmel, leere Fläche.
  - `grafik`: abstrakte grafische Fläche, dunkles Grün und Schwarz, diagonale Limettenlinien, dezente Rasterstruktur.
- Ablage: Supabase Storage, neuer öffentlicher Bucket `social` (3 MB, `image/webp`, `image/png`, `image/jpeg`). Pfad Hintergrund: `<workspaceId>/background/<teamId>-<mood>.jpg`. Schreiben nur über den Worker mit `SUPABASE_SERVICE_ROLE_KEY` (bereits im Env, vgl. `worker/account.mjs:100`); Upload mit `x-upsert: true` und gesetztem `Content-Type` an `…/storage/v1/object/social/<pfad>` (Muster `worker/images.mjs:38-43`), sonst lehnt Storage das Überschreiben ab. „Neues Motiv“ überschreibt dieselbe Datei, es entstehen keine Altlasten. Version für Cache-Buster ist `updated_at` der Tabellenzeile (`?v=<epoch ms>`); jeder Schreibvorgang setzt `updated_at=now()`.
- Wiederverwendung: `social_backgrounds` hat `unique(team_id, mood)`. Vorhandener Eintrag ohne `fresh` wird ohne fal-Aufruf zurückgegeben. Schreiben per Upsert mit `on_conflict=team_id,mood` und `Prefer: resolution=merge-duplicates` (oder gezieltes Update nach Select). Zwei gleichzeitige Erstanfragen für dasselbe Paar können beide erzeugen (selten, ~1 Cent) — für v1 hingenommen, kein Sperrmechanismus.

## Logos, Freistellen, Badge

- Bucket `social`, Pfade `<workspaceId>/logo/<rowId>.png` (mit Freistellen) oder `.webp` (direkter Upload). Beim Ersetzen mit anderer Endung wird die alte Datei vor dem Ablegen der neuen gelöscht und `storage_path`/`updated_at` aktualisiert — keine Altlasten. Upload per `x-upsert: true`.
- `social_logos`: `kind` `club` oder `opponent`; `club` genau eine Zeile je Verein (`opponent_key=''`), `opponent` je normalisiertem Gegnernamen (`opponent_key`, `opponent_name` im Original, 2–80 Zeichen). `opponent_key` = `teamKey` aus `shared/fussball-de.mjs` (klein, `\u200b` entfernt, `ß`→`ss`, Leerraum zusammengefasst); dafür wird `teamKey` dort exportiert und in `shared/social.mjs` importiert (Paritätstest mit `sameTeam`). Unterschiedliche Schreibweisen desselben Gegners ergeben getrennte Einträge; das ist sichtbar und akzeptiert.
- Hochladen ohne Freistellen: PNG oder WebP mit Transparenz, höchstens 2 MB (Dateikopf geprüft, `image/png`/`image/webp`). Mit „Freistellen“ (`cutout: true`): Eingabe JPG/PNG/WebP bis 3 MB; der Worker legt die Eingabe kurz unter `<workspaceId>/temp/<uuid>.<ext>` im Bucket `social` ab (öffentliche URL als `image_url`), ruft `POST https://fal.run/fal-ai/birefnet/v2` mit `{image_url, model:'General Use (Light)', output_format:'png', sync_mode:false}` (Antwort `image.url`), lädt das PNG mit Transparenz herunter, legt es als Logo ab und löscht die Temp-Datei per `DELETE`. Temp-Dateien älter als 24 Stunden räumt der Worker beim nächsten Freistellen-Lauf auf (Liste über den Bucket, nur `…/temp/…`).
- Freistellen kostet fal-GPU-Zeit (BiRefNet läuft auf A100); kein Fixpreis, Abrechnung nach Laufzeit, Größenordnung wenige Cent.
- Initialen-Badge (wenn Logo fehlt): bis zu drei Großbuchstaben aus den ersten Buchstaben der Wörter, Zusätze wie „e.V.“ und reine Zahlen werden übersprungen; ist nichts übrig, die ersten zwei Zeichen des Namens. Farbe: Vereinsstil (Limette auf dunklem Kreis).
- Rechte: Vereinslogo ändern nur Inhaber/Admins (`club.manage`, Pflege auf der Verein-Seite). Gegnerlogos verwalten: Admin/Owner oder Vereinsrolle `trainer` mit Teamrolle `coach` an mindestens einer Mannschaft (`canAnywhere(access,'images.manage')`). Achtung Rollenpräzedenz (`shared/permissions.mjs:106`): ein Konto mit Vereinsrolle `player` bleibt auch als Team-Coach ausgeschlossen. Keine neuen Rechteschlüssel.
- Eigener Upload-Weg, **nicht** `ImageUpload`/`uploadImage` aus `src/lib/avatar.js` und nicht `shared/images.mjs`: jene sind fest auf Bucket `avatars`, 400 000 Byte und 384×384-WebP-Verkleinerung verdrahtet (`shared/images.mjs:9-27`, `src/components/ImageUpload.jsx:30-35`) und würden Transparenz und Originalgröße zerstören. Für Social eigene Konstanten in `shared/social.mjs` (`SOCIAL_LOGO_MAX_BYTES=2000000`, `SOCIAL_CUTOUT_MAX_BYTES=3000000`, `socialImageUrl(base, path, version)`) und ein eigenes kleines Upload-Feld (Vorschau, „Hochladen“, „Freistellen“, „Entfernen“, `min-h-11`); multipart direkt an `/api/social?action=…`. `shared/images.mjs` bleibt für Avatare unverändert.

## Datenmodell

Zwei Migrationen, beide in `scripts/database-schema.mjs` ans Listenende (nach `20270102091000_team_penalties_account.sql`) und in `tests/database.test.mjs` in die SQL-Testliste (`'social.sql'`, `'social-account.sql'`).

**`20270102100000_social_media.sql`**

- `public.social_logos`:
  - `id uuid primary key default gen_random_uuid()`, `workspace_id uuid not null references public.workspaces(id) on delete cascade`,
  - `kind text not null check(kind in ('club','opponent'))`,
  - `opponent_key text not null default ''`, `opponent_name text not null default ''`,
  - `storage_path text not null`, `created_by uuid references auth.users(id) on delete set null`, `created_at timestamptz not null default now()`, `updated_at timestamptz not null default now()`,
  - Check: (`kind='club'` und `opponent_key=''` und `opponent_name=''`) oder (`kind='opponent'` und `char_length(opponent_key)` zwischen 1 und 80 und `char_length(opponent_name)` zwischen 2 und 80).
  - Partielle Unique-Indizes: `create unique index social_logos_club on public.social_logos(workspace_id) where kind='club';` und `create unique index social_logos_opponent on public.social_logos(workspace_id, opponent_key) where kind='opponent';`
- `public.social_backgrounds`:
  - `id uuid primary key default gen_random_uuid()`, `workspace_id uuid not null references public.workspaces(id) on delete cascade`, `team_id uuid not null`,
  - `mood text not null check(mood in ('flutlicht','spieltag','grafik'))`, `prompt text not null default ''`, `storage_path text not null`,
  - `created_by uuid references auth.users(id) on delete set null`, `created_at timestamptz not null default now()`, `updated_at timestamptz not null default now()`,
  - `unique(team_id, mood)`, `foreign key(team_id, workspace_id) references public.teams(id, workspace_id) on delete cascade` (Teams sind zusammen mit `workspace_id` eindeutig, `20261115130000_teams_events_attendance.sql:9`).
- RLS beide Tabellen: `enable row level security`, `revoke all … from public, anon, authenticated`, `grant select … to authenticated`, Policy `using(private.workspace_role(workspace_id) in ('owner','admin','trainer'))` (`private.workspace_role(uuid)` nutzt `auth.uid()`, `20261122170000_team_coach_scope.sql:14-17`). Kein Schreibrecht für `authenticated`.
- Grants für den Worker: `grant select, insert, update, delete on public.social_logos, public.social_backgrounds to service_role;` (Rolle existiert und wird in den Account-Migrationen genutzt). Geschrieben wird ausschließlich über den Worker mit Service-Role-Key.
- Bucket `social` im `do`-Block nach dem Muster `20261206120000_images.sql:33-79` (übersprungen, wenn `storage.objects` fehlt): `insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('social','social',true,3145728,array['image/webp','image/png','image/jpeg']) on conflict(id) do update set …`; keine `storage.objects`-Policies für `authenticated` (kein direkter Storage-Zugriff, alles über den Worker). Bucket-Prüfung nicht in `tests/social.sql` (dort fehlt das Storage-Schema), sondern in `tests/social-storage.sql.test.mjs` nach dem Muster `tests/images-storage.sql.test.mjs`.

**`20270102101000_social_account.sql`** (Basis: jüngste Fassung `20270102091000_team_penalties_account.sql`)

- `private.purge_account_data(p_user uuid)` per `create or replace` wortgleich neu fassen und ergänzen: `update public.social_logos set created_by=null where created_by=p_user` (Zähler `social_logos_creator`), `update public.social_backgrounds set created_by=null where created_by=p_user` (Zähler `social_backgrounds_creator`).
- `private.export_user_data()` per `create or replace` neu fassen und um die Schlüssel `socialLogos` (vom Nutzer angelegte Logo-Zeilen: `kind`, `opponentName`, `updatedAt`) und `socialBackgrounds` (vom Nutzer angelegte Hintergründe: `teamName`, `mood`, `updatedAt`) erweitern; öffentliche security-invoker-Wrapper und Rechtezeilen mitziehen.
- `docs/datenexport.md` um die zwei Schlüssel ergänzen. Tests: `tests/social-account.sql` (Purge setzt `created_by` null und zählt, Export enthält die Schlüssel), in `tests/database.test.mjs` eintragen.
- Löschen von Mannschaft oder Verein kaskadiert die Zeilen; die Storage-Dateien bleiben wie bei den bestehenden Bildern liegen (bekannte, hingenommene Ablage).

## API (`worker/social.mjs`, `worker/fal.mjs`)

- Verdrahtung in `worker/api.mjs:178`: `import {socialApi} from './social.mjs';` und im Dispatch nach `verifiedUser` (bei den anderen Modulen, vor dem 404-Zweig) `if(url.pathname==='/api/social'||url.pathname.startsWith('/api/social/')) return socialApi(request,env);`. `socialApi(request, env)` liest `env.FAL_KEY` und `env.SUPABASE_SERVICE_ROLE_KEY`. Tests rufen `api(request, env)` auf, nicht nur das Modul direkt.
- Einstiegsschutz: `can(workspaceAccess(role),'library.use')` (Owner/Admin über `ALL_PERMISSIONS`, Trainer explizit, Spieler nicht; `shared/permissions.mjs:49-59`). Der Name ist historisch; das Recht gilt hier als Modulschutz für Trainer und Admins.
- `GET /api/social` (optional `?eventId=`): liefert
  - `club: {id, name, logo}` (Logo-URL mit Version oder `null`),
  - `moods: [{id, label}]`,
  - `matches: [{id, teamId, teamName, opponent, isHome, competition, startsAt, location, opponentLogo, backgrounds: {flutlicht: url|null, spieltag: url|null, grafik: url|null}}]` — Spiel-Termine (`kind='match'`, `cancelled_at is null`) von heute 00:00 in `Europe/Berlin` (`DEFAULT_TIME_ZONE`, `zonedParts`/`weekRange`-Muster aus `shared/events.mjs`) bis 365 Tage, aufsteigend nach `starts_at`, höchstens 100. Teamliste über `loadAccess`: Admin sieht alle Teams, Trainer nur eigene (RLS `team_read`, `20261122170000_team_coach_scope.sql:49-51`); ein Trainer ohne Mannschaft bekommt eine leere Liste, keinen 403. `?eventId=` nimmt einen sichtbaren Termin zusätzlich auf; gehört er zu einer Mannschaft ohne Zugriff, 404 „Termin nicht gefunden.“
- `POST /api/social?action=background` `{teamId, mood, fresh?}`: prüft `images.manage` an `teamId` (Admin eingeschlossen, `loadAccess`), `mood` in Liste, `fresh` bool. Cached und nicht `fresh` → `{background:{mood, url, updatedAt}}` ohne fal. Sonst fal-Aufruf, Bild hochladen, Zeile upserten (`updated_at=now()`), Antwort wie oben. Ohne `FAL_KEY`: 503 „Der Bildzugang ist noch nicht eingerichtet.“ fal-Fehler oder Downloadfehler: 502 „Der Hintergrund konnte nicht erzeugt werden. Bitte später erneut versuchen.“
- `POST /api/social?action=club-logo` (multipart `image`, optional `cutout=1`): `club.manage`; speichert/ersetzt die `club`-Zeile, Antwort `{logo}`. `DELETE /api/social?action=club-logo`: löscht Datei und Zeile. `GET /api/club` liefert zusätzlich `logo` (`worker/storage.mjs`, clubApi-Objekt), damit die Verein-Seite das Feld zeigen kann.
- `POST /api/social?action=opponent-logo` (multipart `image`, `opponent` Name 2–80 Zeichen, optional `cutout=1`): `canAnywhere(access,'images.manage')`; `opponent_key` über `teamKey`; speichert/ersetzt die Gegner-Zeile, Antwort `{opponent, opponentKey, logo}`. `DELETE /api/social?action=opponent-logo&name=<Name>`: löscht Datei und Zeile (gleiche Berechtigung).
- Fehlerfälle: ungültige Eingabe 400 „Ungültige Anfrage.“; zu groß 413; falscher Dateityp 415 „Bitte ein PNG- oder WebP-Bild senden.“ (mit Freistellen auch JPG); kein Recht 403 „Keine Berechtigung für diese Mannschaft.“ bzw. „Keine Berechtigung für dieses Bild.“; `FAL_KEY` fehlt 503; fal-Fehler 502; fehlender Service-Role-Key 503 „Das Speichern von Bildern ist nicht eingerichtet.“; Origin-Prüfung bei POST/DELETE wie in den anderen Modulen.
- Zeitlimits: fal synchron mit `AbortSignal.timeout(60000)`, Download des fal-Bildes 30000; `maxDuration` der Funktion bleibt 120 s (`vercel.json`).
- `worker/events.mjs`: Termin-Ausgabe bekommt `canSocial` = `can(access,'images.manage',row.team_id)` (Admin/Owner über `workspaceAccess` immer wahr), zusätzlich zum bestehenden `canManage` (`events.manage`). `EVENT_FIELDS` unverändert.

## Bildaufbau und Formate (`shared/social.mjs`, `src/lib/matchday-render.js`)

- `shared/social.mjs` (rein, Node-testbar): `SOCIAL_MOODS` (id, Label, Prompt), `MATCHDAY_FORMATS` (`feed`: 1080×1350, `story`: 1080×1920), `SOCIAL_TEXT_LIMITS` (Mannschaft 80, Gegner 80, Wettbewerb 120, Ort 120, Vereinsname 100), `opponentKey(name)` (delegiert an `teamKey`), `monogram(name)`, `matchdayFilename({team, opponent, date, format})` (ASCII-Slug wie `tacticFilename`/`scoutingFilename`: ae/oe/ue/ss, nicht-alphanumerisch zu `-`, `matchday-<team>-<gegner>-<JJJJ-MM-TT>-<format>.png`, max 60 Zeichen), `feedCrop(width, height)` (mittlerer 4:5-Streifen der tatsächlichen Bildmaße, für 1080×1920 `{x:0, y:285, width:1080, height:1350}`).
- `src/lib/matchday-render.js` (Zeichnung auf Canvas 2D, Layoutlogik mit injizierbarer Messfunktion testbar): Bilder **nie** als `<img>` ohne `crossOrigin` zeichnen (fremde Origin `*.supabase.co` taintet das Canvas, `toBlob()` wirft dann `SecurityError`): Hintergrund und Logos per `fetch(url)` → `blob()` → `createImageBitmap` (Fallback Object-URL) laden; schlägt fetch/CORS fehl, klare Meldung „Bild konnte nicht geladen werden.“; die Sichtprüfung prüft die `Access-Control-Allow-Origin`-Antwort der öffentlichen Bucket-URL. Zeichnung:
  1. Hintergrund: Story vollflächig 1080×1920, Feed beschnitten per `feedCrop` aus den echten Bildmaßen.
  2. Verlaufs-Schleier oben und unten (dunkel, transparent zur Mitte) für Lesbarkeit auf jedem Hintergrund.
  3. Kopf: Wettbewerb (klein, gesperrt) und Vereinslogo/Badge.
  4. Mitte: „MATCHDAY“ als gestalterisches Element der Vorlage, darunter Duell: eigene Mannschaft gegen Gegner mit Heim/Auswärts-Kennzeichnung, Gegnerlogo/Badge.
  5. Fuß: Datum (Wochentag, TT.MM.JJJJ) und Uhrzeit groß, Ort, Taktelio-Schriftzug klein unten.
  Logos mit Transparenz, Maximalgröße je Platz, Seitenverhältnis erhalten; Initialen-Badge, wo ein Logo fehlt. Datum und Uhrzeit werden in `Europe/Berlin` formatiert (wie in `Events.jsx`/`shared/events.mjs`); die Formularfelder Datum/Uhrzeit bearbeiten dieselbe Ortszeit.
- Schrift: Barlow Condensed (Überschriften) und Barlow (Fließtext), eingebunden über `@fontsource` in `src/main.jsx:4-9`/`src/index.css:55-56`; vor dem Zeichnen `document.fonts.ready` abwarten. Kein neues Paket, keine Emojis.
- Lange Namen: Schriftgröße schrittweise verkleinern bis Mindestgröße, danach Umbruch auf höchstens zwei Zeilen mit Auslassungspunkten; Messung per `measureText`, Zeilenumbruch an Leerzeichen (Logik testbar mit Stub-Messfunktion, wie die reinen Logikmodule `shared/plan-quality.mjs` und `src/lib/plan-print.js`).
- Export: `canvas.toBlob('image/png')`. In `src/lib/tactic-export.js` `downloadBlob` exportieren und eine neue Funktion `shareBlob(blob, filename)` herausziehen (Dateifreigabe über `navigator.share` mit `AbortError` → `cancelled`, sonst Download-Fallback); `sharePng` nutzt `shareBlob`, `matchday-render.js` nutzt beide. Kein eigener dritter Download-Weg.
- Vorlagen (alle drei wählbar, `SOCIAL_TEMPLATES` in `shared/social.mjs`): `poster` (A – klassisches Poster, Duell mittig), `zeit` (B – modern reduziert, Anstoßzeit als Motiv), `grafik` (C – kantig-grafisch, Limettenband und Karten). Maße, Positionen, Schriftgrößen und Badge-Plätze je Vorlage und Format stehen in `docs/03-design/social-matchday-notizen.md`; die Mocks `docs/03-design/social-matchday-{a,b,c}.html` sind die Vorlage für die Zeichnung. Jede Vorlage hat eigene Koordinaten für Story und Feed (Feed ist neu gesetzt, nicht beschnitten).
- Layout-Feinheiten kommen aus den drei Designer-Entwürfen; dieses Dokument legt nur Inhalt, Formate, Vorlagen und sichere Zonen fest.

## Oberfläche (`src/components/Social.jsx`, `src/components/Club.jsx`, `src/components/Events.jsx`, `src/App.jsx`)

- `src/App.jsx`: `ComingSoon` und die dann ungenutzten Imports `Megaphone`, `Search`, `Badge` entfernen (nur `social` hat die Funktion noch genutzt, `App.jsx:57-72,138`; kein Test prüft sie). Neuer Zweig `currentPage==='social' && role!=='player'` rendert `<Social key={workspaceId} workspaceId={workspaceId} user={user} initialEventId={openSocialEvent} onEventHandled={()=>setOpenSocialEvent(null)}/>`. `App`-State `openSocialEvent`; `Events` bekommt Prop `onOpenSocial` und reicht sie an `EventDetail` durch.
- `Events.jsx`: im Termin-Detail (Spiel, nicht abgesagt, `event.canSocial`) Knopf „Matchday-Bild“ im Bereich der Taktik-/Aufstellungszeile; Klick schließt den Dialog (`setSelectedId(null)`) und ruft `onOpenSocial(event.id)`; `App` setzt `openSocialEvent` und `setPage('social')`. `Social` übernimmt die ID in die Auswahl und ruft `onEventHandled()` danach immer (auch bei 404/unbekanntem Termin), damit der Zustand nicht hängen bleibt.
- `Club.jsx`: neues Feld „Vereinslogo“ (eigener Social-Logo-Upload, sichtbar nur mit `club.manage`), getrennt vom bestehenden „Vereinsbild“; nutzt `/api/social?action=club-logo`.
- `Social.jsx` (eine Spalte auf dem Handy, zweispaltig ab großem Bildschirm):
  - Kopf: „Matchday-Bilder“ mit kurzem Hinweis, dass die KI nur den Hintergrund erzeugt.
  - Terminliste (kommende Spiele, erste Auswahl = nächster Termin oder der übergebene Termin) mit Gegner, Datum, Mannschaft; gewählter Termin hervorgehoben.
  - „Angaben zum Bild“: Mannschaft, Gegner, Heim/Auswärts, Datum, Uhrzeit, Wettbewerb, Ort — vorbelegt und änderbar.
  - „Vorlage“: drei Auswahlknöpfe (Poster, Zeit, Grafik) mit `aria-pressed`, Standard „Poster“; die Vorschau zeichnet beide Formate in der gewählten Vorlage neu.
  - „Stimmung“: drei Auswahlknöpfe (Flutlicht, Spieltag, Grafisch) mit `aria-pressed` wie die Status-Knopfgruppen der Kasse; „Neues Motiv“ als outline-Knopf mit Hinweis „erzeugt ein neues KI-Bild“.
  - „Logos“: Vereinslogo mit Vorschau; ohne `club.manage` nur Anzeige mit Hinweis „In der Verein-Seite änderbar“. Gegnerlogo mit Vorschau, „Hochladen“, „Freistellen“ (beim Hochladen wählbar oder eigener Knopf), „Entfernen“. Fehlt ein Logo: Hinweis „Ohne Logo wird ein Initialen-Badge verwendet“ samt Badge-Vorschau.
  - Vorschau: zwei Canvas-Vorschauen (Feed, Story) responsiv skaliert, jeweils „Herunterladen“ (und „Teilen“ auf Mobilgeräten). Während der Erzeugung: Platzhalter mit Spinner und „Hintergrund wird erzeugt …“; Fehlerzeile mit „Erneut versuchen“.
  - Download-Dateinamen aus `matchdayFilename`.
- Bedienregeln: alle Eingabefelder, Selects, Aktionsknöpfe, Upload-Knöpfe und Dialog-Fußknöpfe ausdrücklich mit `min-h-11` (Inputs/Buttons bringen sonst `h-10` mit, `src/components/ui/input.jsx`, `button.jsx`); 360 px ohne horizontales Scrollen; keine Emojis; keine neuen Pakete. Der Schließen-X der Dialoge bleibt bei den vorbestehenden 36 px.
- Zustände: Laden (Seite), leer („Keine kommenden Spiele gefunden. Termine unter Termine anlegen oder importieren.“), Hintergrund erzeugt/Fehler, Upload läuft/Fehler, „Neues Motiv“ läuft.
- Keine Speicherung der Formularwerte, kein Verlauf, keine Galerie.

## Nicht in Version 1

- Aufstellungs- und Ergebnis-Bilder, Galerie/gespeicherte Fertigbilder, Freigabelinks.
- Freie Prompts, eigene Farben/Schriften, Sponsorenlogos, Spielerfotos.
- Automatisches Veröffentlichen in Instagram o. ä. (kein Instagram-Zugang).
- Kontingent, Budget und Kostenzähler für fal (Bennis Entscheidung für die Pilotphase); Aufrufe werden nur im Server-Log vermerkt (`social_background_generated` mit Team, Stimmung, Dauer, ohne Prompt-Inhalt).
- Spielerzugang zum Modul (Nav bleibt `coachOnly`).

## Marktvergleich

Recherche am 02.01.2027 über die Hilfeseiten und öffentlichen Seiten der Anbieter:

| Anbieter / Quelle | Was es gibt | Übernommen | Nicht übernommen |
|---|---|---|---|
| Spond, Match Events (https://help.spond.com/app/en/articles/140542-match-events) | Matches als eigener Termintyp mit Heim/Auswärts/Turnier/Trainingsspiel, Gegnername **und** Gegnerfarbe, Teamfarben, Ergebnis, „share the result“ aus der App | Spiel-Termin als Datenquelle, Heim/Auswärts, Gegnername | Ergebnis-Teilen (späteres Bild), Gegnerfarbe als Eingabefeld, Ergebnis in Terminen |
| Spond, Posts (https://help.spond.com/en/articles/25990-posts-in-the-spond-app-what-they-are-and-how-they-work) | Beiträge mit Bildanhang in der Gruppe | – | Beiträge/Feed im Verein, Anhänge |
| Spond Club, Website-Einstellungen (https://help.spond.com/club/en/articles/148410-club-website-update-settings) und News-Sharing (https://help.spond.com/club/en/articles/235616-sharing-news-articles-on-social-media) | Logo-Upload für die Club-Website, News direkt auf Facebook/LinkedIn/X teilen | Eigenes Vereinslogo-Feld | Website-Builder, Auto-Posting auf Kanäle |
| SpielerPlus, Teamdaten (https://support.spielerplus.de/hc/de/articles/360020640698-Wie-kann-ich-die-Daten-meines-Teams-%C3%A4ndern-Teamname-Logo-Teamfoto) | Teamname, Team-Logo (Wappen), Teamfoto pflegbar; kein eigener Social-Bild-Generator in der Hilfe | Eigenes Logo je Verein (und damit Mannschaften), Logos als echte Datei | Teamfoto als Bildmotiv |
| SportyPlus, Social-Publishing (https://sporty.plus/de/modules/social) | Beitrag einmal schreiben, geplant auf alle Kanäle veröffentlichen | – | Redaktionsplan/Veröffentlichung |
| Vereinsmanager, KI- oder klassischer Designer (https://vereinsmanager.io/hilfe/ki-oder-klassischer-designer) | KI-Designer gestaltet Posts automatisch mit Spielerfoto, Wappen, Sponsoren in Vereinsfarben | KI für Hintergrund, Wappen als echte Datei, feste Vorlage je Anlass | Spielerfotos, Sponsoren, freie Farbwahl |
| Canva, Matchday-Vorlagen (https://canva.com/templates/EAFNyBu9WXo-dark-blue-modern-football-match-day-instagram-post) | freie Template-Bearbeitung durch den Nutzer | – | voller Editor, freie Gestaltung |
| Sportgraphics (https://sportgraphics.app/templates/matchday) und Kickly (https://kickly.net/templates/matchday/matchday-social-media-template) | fertige Matchday-Vorlagen mit beiden Vereinen, Datum, Anstoß, Ort, Wettbewerb, Formaten 1080×1080/1920×1080, Vereinsfarben | Gegner, Datum, Zeit, Ort, Wettbewerb; Formate 4:5 und 9:16 | 1:1 und Querformat, Animated, eigene Farben/Schriften |
| Gafferbook (https://gafferbook.com/graphics/soccer-game-day-graphic) | Spieltagsgrafik mit Gegner, Anstoß, Platz, Teamfarben und Logo | Gegner, Zeit, Ort, Logos | Farbwahl durch den Trainer |

## Prüfung

- `tests/social.test.mjs`: `shared/social.mjs` (Stimmungen und Sperrtext im Prompt, Formate, `opponentKey` inkl. Parität mit `sameTeam`, `monogram`, `matchdayFilename`, `feedCrop`).
- `tests/social-render.test.mjs`: Layoutlogik (Textanpassung, Umbruch, Badge-Platzhalter, Bildmaße) mit Stub-Messfunktion; Zeichnen selbst nur Sichtprüfung im Browser.
- `tests/social.sql`: Tabellen, Checks (`not null`, Längen), Unique-Indizes, RLS (Trainer/Admin lesen, Spieler und Nichtmitglied nicht, `authenticated` ohne Schreibrecht, `service_role` mit Insert/Update/Delete), Kaskaden (Team, Verein). `tests/social-storage.sql.test.mjs`: Bucket `social` angelegt (Muster `tests/images-storage.sql.test.mjs`). `tests/social-account.sql`: Purge-Zähler, `created_by` null, Export-Schlüssel.
- `tests/social-api.test.mjs` über `api(request, env)`: `GET /api/social` (Filter, Rechte, `eventId`, Trainer ohne Mannschaft = leere Liste), Hintergrund cached vs. `fresh` (fal gestubbt, Aufrufzähler, neue Version nach `fresh`), fehlender `FAL_KEY` 503, fal-Fehler 502, Rechte je Rolle (Spieler 403, fremder Trainer 403, Vereins-Spieler mit Teamrolle Coach 403 für Gegnerlogo, Admin frei, Coach Team A darf Gegnerlogo anlegen/löschen), Logo-Upload (PNG/WebP, Transparenz bleibt, 2-MB-Grenze, falscher Typ), Freistellen (fal gestubbt, Temp-Datei gelöscht, alte Logo-Datei bei Endungswechsel gelöscht), Gegner-Key-Normalisierung, `updated_at`-Cache-Buster, Origin-Prüfung; `/api/events` liefert `canSocial`.
- `tests/social-ui.test.mjs`: Seite mit Terminliste, Vorbelegung aus `initialEventId` samt `onEventHandled`, Ändern der Angaben, Vorlagenwechsel (drei Knöpfe, `aria-pressed`, Vorschau neu gezeichnet), Stimmung, fehlende Logos mit Badge-Hinweis, Upload (fetch-Stub), Download-Knöpfe und Dateinamen, Leerzustand; Termin-Detail zeigt „Matchday-Bild“ nur bei `canSocial` und öffnet die Seite; Verein-Seite zeigt „Vereinslogo“; `tests/react-app.test.mjs`-Mock um `/api/social` ergänzen.
- `npm run test`, `npm run test:db`, `npm run lint`, `npm run typecheck`, `npm run build`; danach Sichtprüfung 360/1280 px mit Trainerkonto (Hintergrund echt erzeugen, beide Formate herunterladen, CORS-Antwort der Bucket-URL prüfen, Gegnerlogo hochladen und freistellen, Badge-Fall ohne Logo).

## Offene Punkte

- `FAL_KEY` in Vercel: Benni legt den Key an; ohne Key bleibt nur die Erzeugung gesperrt, alles andere läuft. Beim Bau Schema von `blackforestlabs/flux-3/klein/text-to-image` und `fal-ai/birefnet/v2` gegen `fal.run` prüfen (Feldnamen, Größenstufe 1K/2K, Preise) und die Tests darauf stubben.
- Designer-Entwürfe: alle drei Richtungen sind am 02.01.2027 gewählt und liegen als Mocks samt Maßen in `docs/03-design/social-matchday-{a,b,c}.html` und `docs/03-design/social-matchday-notizen.md`; der Seiten-Mock ist `docs/03-design/social-page-mock.html`.
- Endgültige Stimmungstexte und -labels kann Benni nach dem ersten echten Bild ändern; die Prompts stehen zentral in `shared/social.mjs`.
- Kontingent/Budget für fal ist bewusst offen (Pilotphase ohne Grenze); falls später gewünscht, kann die vorhandene Gate-Logik (`worker/limits.mjs`) nachgerüstet werden.
- Deploy-Reihenfolge: erst Migrationen (`20270102100000`, `20270102101000`), dann Worker-Code (er fragt die neuen Tabellen und den Bucket ab).
