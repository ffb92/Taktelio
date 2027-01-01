# Social Media: Matchday-Bilder – Implementierungsplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Das Modul Social Media erzeugt Matchday-Bilder (Story 9:16 und Feed 4:5) aus einem Spiel-Termin: KI-Hintergrund über fal, echte Logos oder Initialen-Badge, sauber gesetzte Texte in drei wählbaren Vorlagen, Download als PNG im Browser.

**Architecture:** Der Worker (`worker/social.mjs`, `worker/fal.mjs`) erzeugt Hintergründe je Mannschaft und Stimmung über fal und verwaltet Logos in einem neuen Supabase-Storage-Bucket `social`; zwei Tabellen (`social_backgrounds`, `social_logos`) halten Metadaten. Der Browser (`src/lib/matchday-render.js`, `Social.jsx`) zeichnet Texte, Logos und Vorlagen-Layout auf Canvas und exportiert PNG.

**Tech Stack:** React/Vite/Tailwind/shadcn, Worker-API auf Vercel (Node), Supabase (Postgres/RLS/Storage), fal REST (Flux.3 Klein, BiRefNet v2), Node `node:test` + jsdom.

**Spec:** `docs/superpowers/specs/2027-01-02-social-media-design.md` (bindend; Ergänzungen zu Vorlagen und Maßen in `docs/03-design/social-matchday-notizen.md`, Mocks `docs/03-design/social-matchday-{a,b,c}.html` und `docs/03-design/social-page-mock.html`).

## Global Constraints

- Kein neues npm-Paket, keine externe Schrift, keine Emojis in Code/Meldungen, keine Werbesprache.
- Oberfläche deutsch, Meldungen wortgleich wie im Designdokument (z. B. „Keine Berechtigung für diese Mannschaft.“, „Ungültige Anfrage.“, „Der Bildzugang ist noch nicht eingerichtet.“, „Der Hintergrund konnte nicht erzeugt werden. Bitte später erneut versuchen.“, „Bitte ein PNG- oder WebP-Bild senden.“, „Das Speichern von Bildern ist nicht eingerichtet.“).
- Bedienelemente mindestens `min-h-11` (44 px), 360 px ohne horizontales Scrollen, sichtbarer Fokus, keine bold-Header-Bulletlisten.
- Migrationen: `revoke all … from public, anon, authenticated` vor den Grants, Listenende in `scripts/database-schema.mjs` (nach `20270102091000_team_penalties_account.sql`), SQL-Tests in `tests/database.test.mjs` eintragen; `export_user_data`/`purge_account_data` immer aus der jüngsten Fassung (`20270102091000_team_penalties_account.sql`) bauen und öffentliche Wrapper samt Rechtezeilen mitziehen.
- Supabase-Storage-Uploads mit `x-upsert: true` und `Content-Type`; jeder Schreibvorgang setzt `updated_at=now()`.
- Commits nur mit den genannten Pfaden (`git add -- <pfade> && git commit -m "…" -- <pfade>`), nie `git add -A`; Commit-Identität aus der Repo-Config (Hermes Agent) übernehmen.
- Branch: `feature/social-media` (existiert, Basis `origin/main` `0f49a3b`). Vor jedem Lauf `git branch --show-current` prüfen.
- Prüfbefehle: `node --import tsx --test tests/<datei>.test.mjs`, `npm run test:db`, `npm run lint`, `npm run typecheck`, `npm run build`; volle `npm run test` vor Abschluss im Hintergrund.

## Review Focus

1. **Fremde Zugriffe:** Ein Trainer ohne Recht auf die Mannschaft versucht Hintergrund erzeugen, Logo ändern, fremden Termin per `eventId` laden — alles 403/404, keine fal-Kosten.
2. **Doppelte Kosten:** zweiter Aufruf `action=background` ohne `fresh` darf fal nicht erneut aufrufen (Zähler im Test).
3. **Transparenz und Bildqualität:** Logo-Upload erhält Transparenz und Originalgröße (kein `ImageUpload`/`resizeToWebp`), Canvas wird nicht durch CORS getaintet (fetch→blob), fehlendes Logo ergibt Badge statt Absturz.
4. **Lange Texte:** 80-Zeichen-Gegnername und 120-Zeichen-Ort in jeder Vorlage ohne Überlauf (Schrumpfen, dann zwei Zeilen mit Ellipse).
5. **Fehlender Schlüssel:** Ohne `FAL_KEY` bleibt die Seite nutzbar, vorhandene Hintergründe/Logos und Download funktionieren, Erzeugung liefert 503 mit klarer Meldung.

---

### Task 1: Gemeinsamer Vertrag `shared/social.mjs`

**Files:**
- Modify: `shared/fussball-de.mjs` (`teamKey` exportieren)
- Create: `shared/social.mjs`
- Test: `tests/social.test.mjs`

**Interfaces:**
- Produces:
  - `teamKey(name)` (Export aus `shared/fussball-de.mjs`, bestehende Funktion unverändert)
  - `SOCIAL_BUCKET='social'`, `SOCIAL_LOGO_MAX_BYTES=2000000`, `SOCIAL_CUTOUT_MAX_BYTES=3000000`
  - `SOCIAL_MOODS`: `[{id:'flutlicht',label:'Flutlicht',prompt}, {id:'spieltag',label:'Spieltag',prompt}, {id:'grafik',label:'Grafisch',prompt}]`
  - `SOCIAL_TEMPLATES`: `[{id:'poster',label:'Poster'}, {id:'zeit',label:'Zeit'}, {id:'grafik',label:'Grafik'}]`
  - `SOCIAL_PROMPT_GUARD='no text, no letters, no numbers, no logos, no crests, no badges, no watermarks, no people, no faces'`
  - `MATCHDAY_FORMATS={feed:{id:'feed',width:1080,height:1350},story:{id:'story',width:1080,height:1920}}`
  - `SOCIAL_TEXT_LIMITS={team:80,opponent:80,competition:120,location:120,clubName:100}`
  - `opponentKey(name)` → `teamKey(name)`
  - `monogram(name)` → bis 3 Großbuchstaben (Wörter ohne „e.V.“/„ev“/reine Zahlen; leerer Rest → `''`)
  - `matchdayFilename({team,opponent,date,format})` → `matchday-<slug>-<YYYY-MM-DD>-<format>.png`, ASCII-Slug (ae/oe/ue/ss, nicht `[a-z0-9]` zu `-`, Mehrfachstriche zusammengezogen, Randstriche weg, max 60 Zeichen gesamt, Endung `-<format>.png` bleibt erhalten)
  - `feedCrop(width,height)` → `{x:0, y:Math.round((height-Math.round(width*1350/1080))/2), width, height:Math.round(width*1350/1080)}`; für 1080×1920 `{x:0,y:285,width:1080,height:1350}`
  - `socialImageUrl(base,path,version)` → `${base.replace(/\/$/,'')}/storage/v1/object/public/social/${path}${version?'?v='+version:''}`
  - `validSocialOverlay(input)` → normalisiert `{team,opponent,competition,location,clubName,isHome,date,time}` oder `null` (Längen aus `SOCIAL_TEXT_LIMITS`, `opponent`/`team` min 2)

- [ ] **Step 1: Failing Tests schreiben** in `tests/social.test.mjs` (Stil wie `tests/events.test.mjs`):
  - `assert.equal(opponentKey(' DJK  SSV\u200b Ommerborn '),'djk ssv ommerborn')`, `opponentKey('Straße')==='strasse'`, Parität: für drei Namen ist `sameTeam(a,b)` gleich `(opponentKey(a)===opponentKey(b))`.
  - `SOCIAL_MOODS` hat 3 Einträge, jeder Prompt enthält `SOCIAL_PROMPT_GUARD` und `vertical 9:16` (Sperrtext am Ende angehängt), `SOCIAL_TEMPLATES` ids `['poster','zeit','grafik']`.
  - `monogram('SC 27 Bergisch Gladbach')==='SBG'` (reine Zahl wird übersprungen), `monogram('DJK SSV Ommerborn Sand e.V.')==='DSO'`, `monogram('1. FC Köln')==='FK'`, `monogram('  ')===''`.
  - `matchdayFilename({team:'U15',opponent:'DJK Sand',date:'2027-01-24',format:'story'})==='matchday-u15-djk-sand-2027-01-24-story.png'`; mit 80-Zeichen-Namen ist das Ergebnis ≤ 60 Zeichen, beginnt `matchday-` und endet `-story.png`.
  - `feedCrop(1080,1920)` tief gleich `{x:0,y:285,width:1080,height:1350}`; `feedCrop(720,1280)` tief gleich `{x:0,y:190,width:720,height:900}`.
  - `socialImageUrl('https://x.supabase.co','ws/logo/a.webp',1700000000000)` = `https://x.supabase.co/storage/v1/object/public/social/ws/logo/a.webp?v=1700000000000`; ohne Version ohne `?v`.
  - `validSocialOverlay`: leerer Gegner (`''` oder `' '`) `null`; `team:'A'` (1 Zeichen) `null`; 81 Zeichen Gegner `null`; 80 Zeichen ok; `isHome:'ja'` `null`; `date:'2027-01-24'`, `time:'15:15'` gültig; `competition:''` erlaubt.

- [ ] **Step 2: Tests laufen lassen, Fehlschlag bestätigen**
  Run: `node --import tsx --test tests/social.test.mjs`
  Expected: FAIL (`Cannot find module '../shared/social.mjs'`).

- [ ] **Step 3: Implementieren** `shared/social.mjs` mit den Signaturen oben (JSDoc für alle exportierten Funktionen mit Objekt-Parametern, sonst meckert `npm run typecheck`), `teamKey` in `shared/fussball-de.mjs` exportieren (`export const teamKey=…`), `sameTeam` unverändert lassen. Prompts (englisch, exakt diese Sätze, Sperrtext angehängt):
  - `flutlicht`: „Cinematic empty football stadium at night under bright floodlights, wet green grass pitch, light mist in the air, deep green and dark navy tones, dramatic light beams, wide vertical shot from the halfway line, minimal, high contrast“
  - `spieltag`: „Sunny German amateur football pitch on a Saturday afternoon, fresh green grass, white goal net, blue sky with soft clouds, empty pitch, crisp daylight, clean bright atmosphere, wide vertical shot, minimal, high contrast“
  - `grafik`: „Abstract modern football poster background, deep green and black geometric shapes, diagonal lime lines, subtle halftone texture, minimal flat graphic design, wide vertical composition“
- [ ] **Step 4: Tests laufen lassen** — Expected: PASS.
- [ ] **Step 5: Commit**

```bash
git add -- shared/social.mjs shared/fussball-de.mjs tests/social.test.mjs
git commit -m "Social Media: gemeinsamer Vertrag in shared/social.mjs" -- shared/social.mjs shared/fussball-de.mjs tests/social.test.mjs
```

---

### Task 2: Migration Tabellen und Bucket

**Files:**
- Create: `supabase/migrations/20270102100000_social_media.sql`
- Modify: `scripts/database-schema.mjs` (Liste ans Ende), `tests/database.test.mjs` (`'social.sql'` in Testliste)
- Test: `tests/social.sql`, `tests/social-storage.sql.test.mjs`

**Interfaces:**
- Produces: Tabellen `public.social_logos`, `public.social_backgrounds`, Bucket `social` (öffentlich, 3 145 728 Byte, `image/webp,image/png,image/jpeg`).

- [ ] **Step 1: Failing Tests schreiben**
  - `tests/social.sql` (Muster `tests/team-penalties.sql`): Spalten und Checks (`kind not null`, `mood not null`, gegnerischer Name 1/81 Zeichen → Fehler, 2/80 ok; `club` mit leerem `opponent_key` ok, `opponent` mit leerem `opponent_key` → Fehler); Unique: zweite `club`-Zeile scheitert, zweite gleiche `opponent_key` scheitert, anderer Key ok, gleiche `(team_id,mood)` scheitert; RLS mit `set local role authenticated`/`request.jwt.claims`: `owner`, `admin`, `trainer` lesen die Zeilen ihres Vereins, `player` liest 0, fremder Verein liest 0; `has_table_privilege('authenticated', 'public.social_logos','INSERT')` false, `has_table_privilege('service_role','public.social_backgrounds','UPDATE')` true; Kaskade: Team löschen entfernt Hintergrund, Verein löschen entfernt beide, `auth.users` löschen setzt `created_by` null.
  - `tests/social-storage.sql.test.mjs` (Muster `tests/images-storage.sql.test.mjs`): nach Migration existiert `storage.buckets`-Zeile `social` mit `public=true`, `file_size_limit=3145728`, MIME-Liste; keine `storage.objects`-Policy für `authenticated` auf `social`.
- [ ] **Step 2: Tests laufen lassen** — Expected: FAIL (Tabellen fehlen).
- [ ] **Step 3: Migration schreiben** nach Abschnitt „Datenmodell“ des Designdokuments:
  - `social_logos` exakt wie in der Spec (inkl. partielle Unique-Indizes `social_logos_club`, `social_logos_opponent`), `social_backgrounds` exakt wie in der Spec (`unique(team_id, mood)`, FK `teams(id, workspace_id)`).
  - Für beide: `enable row level security`, `revoke all … from public, anon, authenticated`, `grant select … to authenticated`, Policy `for select to authenticated using(private.workspace_role(workspace_id) in ('owner','admin','trainer'))`, zusätzlich `grant select, insert, update, delete on public.social_logos, public.social_backgrounds to service_role`.
  - Bucket im `do`-Block wie `20261206120000_images.sql:33-79` (nur wenn `to_regclass('storage.objects')` nicht null) mit `insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('social','social',true,3145728,array['image/webp','image/png','image/jpeg']) on conflict(id) do update set public=true,file_size_limit=3145728,allowed_mime_types=array['image/webp','image/png','image/jpeg'];` und `drop policy`/keine neuen Policies.
  - In `scripts/database-schema.mjs` die neue Datei ans Listenende hängen; in `tests/database.test.mjs` `'social.sql'` (und `'social-account.sql'` in Task 3) anhängen.
- [ ] **Step 4: Tests laufen lassen** — `npm run test:db` und `node --import tsx --test tests/social-storage.sql.test.mjs` — Expected: PASS.
- [ ] **Step 5: Commit**

```bash
git add -- supabase/migrations/20270102100000_social_media.sql scripts/database-schema.mjs tests/database.test.mjs tests/social.sql tests/social-storage.sql.test.mjs
git commit -m "Social Media: Tabellen, RLS und Storage-Bucket" -- supabase/migrations/20270102100000_social_media.sql scripts/database-schema.mjs tests/database.test.mjs tests/social.sql tests/social-storage.sql.test.mjs
```

---

### Task 3: Konto: Purge und Export

**Files:**
- Create: `supabase/migrations/20270102101000_social_account.sql`, `tests/social-account.sql`
- Modify: `scripts/database-schema.mjs` (Listenende), `tests/database.test.mjs` (`'social-account.sql'`), `docs/datenexport.md`

**Interfaces:**
- Consumes: Tabellen aus Task 2.
- Produces: `purge_account_data` setzt `created_by=null` in beiden Tabellen und zählt `social_logos_creator`, `social_backgrounds_creator`; `export_user_data` enthält `socialLogos`, `socialBackgrounds`.

- [ ] **Step 1: Failing Test** `tests/social-account.sql` (Muster `tests/team-penalties-account.sql`): Nutzer legt Logos (club + opponent) und einen Hintergrund an, `private.purge_account_data(u)` liefert Zähler `social_logos_creator` 2 und `social_backgrounds_creator` 1, Zeilen bleiben mit `created_by is null`; `private.export_user_data()` für den Nutzer vor dem Purge enthält `socialLogos` (2 Einträge mit `kind`, `opponentName`, `updatedAt`) und `socialBackgrounds` (1 Eintrag mit `teamName`, `mood`, `updatedAt`).
- [ ] **Step 2: Test laufen lassen** — Expected: FAIL (`column social_logos_creator`/Schlüssel fehlen).
- [ ] **Step 3: Migration schreiben**: beide Funktionen wortgleich aus `20270102091000_team_penalties_account.sql` übernehmen (nur die Funktionsabschnitte samt `public.export_user_data()`-Wrapper und den `revoke`/`grant`-Zeilen inkl. `service_role`-Zeilen), Purge um die zwei `update … set created_by=null` mit Zählern ergänzen, Export um die zwei Schlüssel (Abfragen mit `where created_by=p_user` und `join teams` für `teamName`). Pfade in `scripts/database-schema.mjs` und Testliste nachtragen, `docs/datenexport.md` um die zwei Schlüssel ergänzen.
- [ ] **Step 4: Tests laufen lassen** — `npm run test:db` — Expected: PASS.
- [ ] **Step 5: Commit**

```bash
git add -- supabase/migrations/20270102101000_social_account.sql scripts/database-schema.mjs tests/database.test.mjs tests/social-account.sql docs/datenexport.md
git commit -m "Social Media: Purge und Export um Logos und Hintergruende erweitert" -- supabase/migrations/20270102101000_social_account.sql scripts/database-schema.mjs tests/database.test.mjs tests/social-account.sql docs/datenexport.md
```

---

### Task 4: Worker: fal-Client, Übersicht und Hintergrund

**Files:**
- Create: `worker/fal.mjs`, `worker/social.mjs`
- Modify: `worker/api.mjs` (Import und Dispatch nach `verifiedUser`)
- Test: `tests/social-api.test.mjs`

**Interfaces:**
- Consumes: `shared/social.mjs`, Tabellen/Bucket aus Task 2.
- Produces:
  - `worker/fal.mjs`: `generateBackground({prompt, env, fetchImpl=fetch})` → `{url}` (POST `https://fal.run/blackforestlabs/flux-3/klein/text-to-image`, Body `{prompt, image_size:{width:1080,height:1920}, num_images:1, output_format:'jpeg', enable_prompt_expansion:false}`, Header `Authorization: Key ${env.FAL_KEY}`, `AbortSignal.timeout(60000)`, liest `images[0].url`, wirft bei `!ok` oder fehlender URL); `cutoutImage({imageUrl, env, fetchImpl=fetch})` → `{url}` (POST `https://fal.run/fal-ai/birefnet/v2`, Body `{image_url, model:'General Use (Light)', output_format:'png', sync_mode:false}`, liest `image.url`); `downloadBytes(url,{limit=3145728,timeout=30000})` → `{bytes, contentType}` wirft bei > limit.
  - `worker/social.mjs`: `export async function socialApi(request, env)`; Routen wie Spec; GET liefert `{club:{id,name,logo}, moods, matches}`; `POST ?action=background` bearbeitet `{teamId, mood, fresh}` → `{background:{mood,url,updatedAt}}`; Fehlertexte wie Global Constraints; Storage-Schreibfunktion `putSocialObject({env, path, bytes, contentType})` mit `x-upsert: true` an `${supabaseConfig().url}/storage/v1/object/social/${path}`, Header `apikey`/`Authorization: Bearer <SUPABASE_SERVICE_ROLE_KEY>`; `publicObjectUrl(path, version)` über `socialImageUrl`.
  - `worker/api.mjs`: nach `verifiedUser`-Block `if(url.pathname==='/api/social'||url.pathname.startsWith('/api/social/')) return socialApi(request,env);`

- [ ] **Step 1: Failing Tests** in `tests/social-api.test.mjs` (Muster `tests/cash-api.test.mjs`: `req()`, `stub()` für Auth/PostgREST/Storage, `api(request, env)` mit `env={FAL_KEY:'test-key',SUPABASE_SERVICE_ROLE_KEY:'service-key'}`):
  - GET als Spieler → 403 „Dieser Bereich ist Trainern vorbehalten.“ (Gate `library.use`); als Trainer mit coach A: nur Termine von Team A, `kind='match'`, `cancelled_at` null, `starts_at >=` heute 00:00 Berlin, Liste sortiert, `moods` 3, `club.logo` null oder URL; Trainer ohne Mannschaft → 200 mit `matches: []`; Admin sieht Termine aller Teams; `?eventId=` eines fremden Teams → 404 „Termin nicht gefunden.“.
  - POST background: Coach A Team A, kein Eintrag vorhanden → fal wird 1× aufgerufen (`globalThis.fetch` Zähler auf `fal.run`), Storage-Upload 1× mit `x-upsert: true`, PostgREST-Upsert enthält `updated_at` und `storage_path` `<ws>/background/<teamA>-flutlicht.jpg`, Antwort `{background:{mood:'flutlicht',url,updatedAt}}`; zweiter Aufruf ohne `fresh` → fal 0× (URL mit `?v=`); dritter mit `fresh:true` → fal 1×, `updated_at` neu (größer), gleicher Storage-Pfad; unbekannte `mood` → 400; Team B (kein Recht) → 403 „Keine Berechtigung für diese Mannschaft.“; fehlendes `FAL_KEY` → 503 „Der Bildzugang ist noch nicht eingerichtet.“ und kein fal-Aufruf; fal antwortet 500 → 502 „Der Hintergrund konnte nicht erzeugt werden. Bitte später erneut versuchen.“; POST ohne Origin-Header → 403.
- [ ] **Step 2: Tests laufen lassen** — Expected: FAIL (`socialApi` fehlt).
- [ ] **Step 3: Implementieren** `worker/fal.mjs`, `worker/social.mjs` (GET und background; Logos folgen in Task 5), Dispatch in `worker/api.mjs`. Datenzugriff über `cloudContext`/`cloudQuery` (`worker/storage.mjs`) für Lesen (Nutzer-JWT), Schreiben in die Social-Tabellen per `cloudQuery` mit Service-Role-Headers (`apikey` + `Authorization: Bearer <serviceKey>`, `Prefer: resolution=merge-duplicates`, Pfad `social_backgrounds?on_conflict=team_id,mood`) — ohne Service-Key 503 „Das Speichern von Bildern ist nicht eingerichtet.“. Teamliste über `loadAccess(ctx)`.
- [ ] **Step 4: Tests laufen lassen** — Expected: PASS; `npm run typecheck` und `npm run lint` grün.
- [ ] **Step 5: Commit**

```bash
git add -- worker/fal.mjs worker/social.mjs worker/api.mjs tests/social-api.test.mjs
git commit -m "Social Media: Worker-Routen fuer Uebersicht und KI-Hintergrund" -- worker/fal.mjs worker/social.mjs worker/api.mjs tests/social-api.test.mjs
```

---

### Task 5: Worker: Logos, Freistellen, Vereinslogo

**Files:**
- Modify: `worker/social.mjs`, `worker/storage.mjs` (`clubApi`-Objekt um `logo`), `tests/social-api.test.mjs`

**Interfaces:**
- Consumes: `fal.mjs` (`cutoutImage`, `downloadBytes`), `putSocialObject`, `socialImageUrl`.
- Produces: `POST ?action=club-logo`, `DELETE ?action=club-logo`, `POST ?action=opponent-logo` (multipart `image`, `opponent`, `cutout`), `DELETE ?action=opponent-logo&name=`, Antworten `{logo}` bzw. `{opponent, opponentKey, logo}`; `GET /api/club` enthält `logo`.

- [ ] **Step 1: Failing Tests** ergänzen in `tests/social-api.test.mjs` (multipart per `FormData`/`Blob` im Request body):
  - PNG mit Transparenz (kleine Fixture-Bytes mit gültigem PNG-Kopf) als Gegnerlogo durch Coach Team A: 200, `opponentKey` normalisiert, PostgREST-Upsert auf `social_logos?...on_conflict=workspace_id,opponent_key` mit `kind:'opponent'`, `storage_path` `<ws>/logo/<id>.png`; zweiter Upload gleicher Gegner: `updated_at` neu; JPG ohne `cutout` → 415 „Bitte ein PNG- oder WebP-Bild senden.“; > 2 MB → 413; > 3 MB auch mit `cutout` → 413; Vereins-Spieler mit Teamrolle `coach` → 403; `player` → 403; fremder Trainer → 403; `DELETE ...&name=` löscht Datei (Storage-DELETE) und Zeile.
  - `cutout=1`: JPG-Eingabe, fal `birefnet` 1×, Temp-Upload nach `<ws>/temp/<uuid>.jpg`, danach Temp-DELETE, Ergebnis-PNG unter `<ws>/logo/<id>.png` gespeichert, Antwort `{logo}`; fal-Fehler → 502 „Das Bild konnte nicht freigestellt werden.“ (Meldung festlegen und im Test verankern).
  - Endungswechsel (vorher WebP, jetzt PNG mit cutout): alte Datei bekommt Storage-DELETE.
  - `club-logo`: Trainer → 403, Admin → 200; `DELETE` Admin → Zeile und Datei weg; `GET /api/club` des Admins enthält `logo` (URL mit `?v=`), ohne Logo `null`.
- [ ] **Step 2: Tests laufen lassen** — Expected: FAIL.
- [ ] **Step 3: Implementieren** in `worker/social.mjs` und `worker/storage.mjs` (clubApi-Antwort um `logo`; GET `/api/club` liest Zeile `kind='club'` über `cloudQuery` und baut URL mit `socialImageUrl`). Magic-Bytes prüfen (PNG `89 50 4E 47`, WebP RIFF/WEBP, JPG `FF D8` nur mit `cutout`); `updated_at=now()` bei jedem Upsert; Temp-Aufräumung älter als 24 h per Bucket-Liste (`POST /storage/v1/object/list/social`) ist nicht Pflicht für den Test, aber als Kommentar/Hilfsfunktion mit Timeout einbauen.
- [ ] **Step 4: Tests laufen lassen** — Expected: PASS; Lint/Typecheck grün.
- [ ] **Step 5: Commit**

```bash
git add -- worker/social.mjs worker/storage.mjs tests/social-api.test.mjs
git commit -m "Social Media: Logos hochladen, freistellen und Vereinslogo liefern" -- worker/social.mjs worker/storage.mjs tests/social-api.test.mjs
```

---

### Task 6: Termin-Flag `canSocial`

**Files:**
- Modify: `worker/events.mjs` (Termin-Ausgabe um `canSocial`), `tests/events.test.mjs` (und ggf. Tests mit exakten Item-Schlüsseln)
- Test: `tests/events.test.mjs`

**Interfaces:**
- Consumes: `can(access,'images.manage',row.team_id)`.
- Produces: jedes Termin-Objekt aus `GET /api/events` und Termin-Detail hat `canSocial: boolean` (Trainer der Mannschaft und Admins `true`, Spieler `false`, bei `events.manage` unverändert `canManage`).

- [ ] **Step 1: Failing Test**: Trainer der Mannschaft → `canSocial === true`; Trainer fremder Mannschaft → `false`; Admin → `true`; Spieler mit `events.manage` gleichzeitig `canManage === false`.
- [ ] **Step 2: Test laufen lassen** — Expected: FAIL (`canSocial` undefined).
- [ ] **Step 3: Implementieren** in der Stelle, die `canManage` setzt (`worker/events.mjs:124`-Umfeld), analog `canSocial: can(resolved,'images.manage',row.team_id)`. Prüfen, ob bestehende Tests exakte Schlüssellisten vergleichen (`Object.keys`), dort ergänzen.
- [ ] **Step 4: Tests laufen lassen** — `node --import tsx --test tests/events.test.mjs` — Expected: PASS.
- [ ] **Step 5: Commit**

```bash
git add -- worker/events.mjs tests/events.test.mjs
git commit -m "Termine: Flag canSocial fuer das Matchday-Bild" -- worker/events.mjs tests/events.test.mjs
```

---

### Task 7: Render-Modul und Export-Helfer

**Files:**
- Create: `src/lib/matchday-render.js` (reine Layout-Helfer + Zeichnung), optional `src/lib/matchday-layouts.js` für die Maßtabellen
- Modify: `src/lib/tactic-export.js` (`downloadBlob` exportieren, `shareBlob` herausziehen)
- Test: `tests/social-render.test.mjs`

**Interfaces:**
- Consumes: `shared/social.mjs`.
- Produces:
  - `fitText({text,maxWidth,fontSize,minSize,maxLines,measure})` → `{fontSize, lines}` (`measure(text,fontSize)` → Breite; schrumpft bis `minSize`, dann Umbruch an Leerzeichen auf `maxLines`, letzte Zeile mit `…`)
  - `matchdayLayoutItems({template,format,data,measure})` → Liste `{kind:'text'|'logo'|'badge'|'rect'|'band'|'line', …}` in 1080er-Koordinaten (Mengengerüst testbar: genau ein Badge/Logo je Seite, Textzeilen enthalten Team/Gegner/Datum/Uhrzeit/Ort, keine leeren Texte)
  - `drawMatchday(ctx,{template,format,data,images})` (synchron, zeichnet auf vorhandenes Canvas; `images` = `{background, clubLogo, opponentLogo}` als `ImageBitmap`/Canvas/Image, `null` erlaubt)
  - `renderMatchday({template,format,data,urls,fetchImpl=fetch,createCanvas})` → `Promise<HTMLCanvasElement>`: lädt Bilder per `fetch(url)`→`blob()`→`createImageBitmap` (Fehler → klare `Error('Bild konnte nicht geladen werden.')`), wartet `document.fonts.ready`,zeichnet, Maß aus `MATCHDAY_FORMATS`.
  - `export async function downloadBlob(blob,filename,svg)` (bestehende Funktion), `export async function shareBlob(blob,filename)` (share mit `AbortError`→`'cancelled'`, sonst Download, `'shared'|'downloaded'|'cancelled'`), `sharePng(svg,filename)` nutzt `shareBlob`.
- [ ] **Step 1: Failing Tests** `tests/social-render.test.mjs`:
  - `fitText`: kurzer Text bleibt bei `fontSize`; langer Text sinkt bis `minSize`; wenn selbst bei `minSize` zu breit, zwei Zeilen, letzte endet auf `…`; nie mehr Zeilen als `maxLines`; Einzelwort länger als `maxWidth` wird mit `…` gekürzt.
  - `matchdayLayoutItems` für alle 3 Vorlagen × 2 Formate: enthält einen Eintrag `kind:'badge'` wenn `clubLogo`/`opponentLogo` fehlen bzw. `kind:'logo'` wenn gesetzt; Textliste enthält `'15:15'`, Datum `'24.01.2027'` (Wochentag `'Samstag'`), Team und Gegner; mit 80-Zeichen-Gegner bleibt jede Textzeile in x 84–996 (Breite ≤ 912 bei gegebener Stub-Messfunktion `(t,size)=>t.length*size*0.5`).
  - `tactic-export`: `shareBlob` exportiert und liefert `'downloaded'` wenn `navigator.share` fehlt (Blob + URL-Stub wie in bestehendem Taktik-Test, falls vorhanden; sonst nur Existenz/Signatur).
- [ ] **Step 2: Tests laufen lassen** — Expected: FAIL.
- [ ] **Step 3: Implementieren**:
  - Koordinaten, Größen, Farben wörtlich aus `docs/03-design/social-matchday-notizen.md` (Richtung A `poster`, B `zeit`, C `grafik`; Story und Feed getrennt; Verlaufs-Schleier oben/unten; Badge-Größen inkl. Badge-Fall; Taktelio unten). Zeichnung: Hintergrund (Story vollflächig; Feed `feedCrop`), Schleier, Vorlage, Logos/Badge, Texte; Fonts `'Barlow Condensed'`/`'Barlow'` mit Gewicht; Textfarben Weiß/`#c6f24e`/`#0b1220` wie im Mock.
  - `tactic-export.js`: `downloadBlob` und `shareBlob` exportieren; `sharePng` auf `shareBlob` umstellen (Verhalten identisch, bestehende Tests beachten).
- [ ] **Step 4: Tests laufen lassen** — Expected: PASS; `npm run lint && npm run typecheck` grün.
- [ ] **Step 5: Commit**

```bash
git add -- src/lib/matchday-render.js src/lib/tactic-export.js tests/social-render.test.mjs
git commit -m "Social Media: Zeichnung der drei Matchday-Vorlagen und Blob-Export" -- src/lib/matchday-render.js src/lib/tactic-export.js tests/social-render.test.mjs
```

---

### Task 8: Verein-Seite: Feld „Vereinslogo“

**Files:**
- Create: `src/components/SocialLogoField.jsx` (Vorschau, „Hochladen“, „Freistellen“, „Entfernen“; eigenes multipart-Upload, kein `ImageUpload`)
- Modify: `src/components/Club.jsx` (Feld „Vereinslogo“ nur bei `club.manage`, neben „Vereinsbild“; Logo aus `/api/club`-Antwort), ggf. `tests/club-*.test.mjs`-Stubs um `logo` ergänzen
- Test: `tests/social-logo-ui.test.mjs`

**Interfaces:**
- Consumes: `/api/club` (`logo`), `/api/social?action=club-logo` (POST multipart `image`, `cutout`, DELETE).
- Produces: `SocialLogoField({workspaceId, logo, canManage, onChanged})`.

- [ ] **Step 1: Failing Test** in `tests/social-logo-ui.test.mjs` (Muster `tests/cash-ui.test.mjs` mit jsdom/RTL): Club-Seite mit Admin zeigt „Vereinslogo“ mit Vorschau und „Hochladen“/„Freistellen“/„Entfernen“; ohne `club.manage` (Trainer) kein „Vereinslogo“-Upload; Datei wählen ruft fetch auf `/api/social?action=club-logo` als POST mit FormData (Test-Fetch prüft `method` und dass KEIN `/api/images`-Aufruf passiert); „Entfernen“ ruft `DELETE /api/social?action=club-logo`.
- [ ] **Step 2: Test laufen lassen** — Expected: FAIL.
- [ ] **Step 3: Implementieren**: `SocialLogoField.jsx` (Knöpfe `min-h-11`, Hinweis „PNG oder WebP mit Transparenz, bis 2 MB; Freistellen auch aus JPG“), in `Club.jsx` einbinden (Abfrage `club.manage` über vorhandene Rolle wie beim Vereinsbild), bestehende Club-Tests, deren Fetch-Stub `/api/club` bedient, um `logo:null` ergänzen.
- [ ] **Step 4: Tests laufen lassen** — Expected: PASS.
- [ ] **Step 5: Commit**

```bash
git add -- src/components/SocialLogoField.jsx src/components/Club.jsx tests/social-logo-ui.test.mjs
# plus jede Club-Testdatei, die wegen logo:null angepasst wurde, namentlich ergaenzen
git commit -m "Verein: Feld fuer das Vereinslogo im Social-Stil" -- src/components/SocialLogoField.jsx src/components/Club.jsx tests/social-logo-ui.test.mjs
```

(Die Club-Test-Stubs nur anpassen, wenn ein Test sonst scheitert; nicht ungefragt umbauen. `tests/club-*.test.mjs` nicht per Globbing committen, sondern geänderte Dateien einzeln nennen.)

---

### Task 9: Social-Seite, Navigation und Termin-Knopf

**Files:**
- Create: `src/components/Social.jsx`
- Modify: `src/App.jsx` (`ComingSoon` und ungenutzte Imports `Megaphone`, `Search`, `Badge` entfernen; `openSocialEvent`-State; Zweig für `social`), `src/components/Events.jsx` (Prop `onOpenSocial` durchreichen an `EventDetail`, Knopf „Matchday-Bild“ bei `event.canSocial`), `tests/react-app.test.mjs` (Mock um `/api/social`), ggf. `tests/events-browser.test.mjs`-Stubs
- Test: `tests/social-ui.test.mjs`

**Interfaces:**
- Consumes: `GET /api/social`, `POST /api/social?action=background`, `POST/DELETE ?action=opponent-logo`, `matchday-render.js`, `shared/social.mjs`, `shareBlob`.
- Produces: `Social({workspaceId, user, initialEventId, onEventHandled})`; `Events`-Prop `onOpenSocial(eventId)`; `App`-State `openSocialEvent`.

- [ ] **Step 1: Failing Tests** in `tests/social-ui.test.mjs` (jsdom/RTL, fetch-Stub mit `/api/social`-Antwort formgemäß GET; Canvas/`matchday-render` per `node:test`-Mock oder echtes Modul mit jsdom-Attrappen — vorhandenes Muster für Canvas in bestehenden UI-Tests prüfen und gleiches nutzen):
  - Liste zeigt Termine; erster ist vorausgewählt; `initialEventId` wählt den übergebenen und ruft `onEventHandled` genau einmal (auch wenn die ID nicht in der Liste steht).
  - Angaben ändern (Gegner) behält Werte nach Vorlagenwechsel.
  - „Vorlage“: drei Knöpfe Poster/Zeit/Grafik, Standard Poster `aria-pressed="true"`, Klick setzt genau einen gedrückt und löst Neuzeichnen aus (Render-Modul-Stub zählt Aufrufe mit `template`).
  - „Stimmung“: Standard Flutlicht; Klick auf Spieltag ruft `POST /api/social?action=background` mit `{teamId,mood:'spieltag'}`; „Neues Motiv“ ruft mit `fresh:true`.
  - Fehlen Logos: Hinweis „Ohne Logo wird ein Initialen-Badge verwendet“; Vereinslogo ohne `club.manage` nur Anzeige mit „In der Verein-Seite änderbar“.
  - „Herunterladen“ je Vorschau ruft Export (Blob-Stub) mit Dateiname `matchday-…-2027-01-24-story.png`; Leerzustand-Text; Fehler beim Hintergrund zeigt Meldung und „Erneut versuchen“; 360 px ohne horizontales Scrollen (Struktur-Assert).
  - Termin-Detail: Knopf „Matchday-Bild“ nur bei `canSocial`, Klick ruft `onOpenSocial(event.id)`; `App`-Test (Mock um `/api/social` und `/api/events` erweitert) öffnet nach Klick die Social-Seite mit vorbelegtem Termin.
- [ ] **Step 2: Tests laufen lassen** — Expected: FAIL.
- [ ] **Step 3: Implementieren** `Social.jsx` nach Abschnitt „Oberfläche“ der Spec und dem Seiten-Mock (`social-page-mock.html`): Terminliste, Angabenfelder (`min-h-11`), Vorlage/B-Stimmungsknöpfe (`aria-pressed`), Logos (Gegnerlogo-Upload mit „Freistellen“), zwei Canvas-Vorschauen (skaliert, je „Herunterladen“ und „Teilen“ wenn `navigator.share`), Zustände (Laden, leer, Hintergrund erzeugt sich, Fehler mit „Erneut versuchen“, „Neues Motiv“ läuft). Datenfluss: `useEffect` lädt GET; Antworten der Team-/Terminwahl an die aktuelle Auswahl binden (Lade-Nummer wie `Cash.jsx`); Formular aus Termin befüllen; Datum/Uhrzeit in `Europe/Berlin` (Eingabe `date`/`time`, Umrechnung wie `Events.jsx`-Muster `zonedTimeToUtc`/`zonedParts`).
  - `App.jsx`: `ComingSoon` + Importe `Megaphone`, `Search`, `Badge` entfernen; `const [openSocialEvent,setOpenSocialEvent]=useState(null);`; `currentPage==='social' && role!=='player'` → `<Social key={workspaceId} workspaceId={workspaceId} user={user} initialEventId={openSocialEvent} onEventHandled={()=>setOpenSocialEvent(null)}/>`; `Events`-Prop `onOpenSocial={id=>{setOpenSocialEvent(id);setPage('social')}}`.
  - `Events.jsx`: `EventDetail`-Prop `onOpenSocial`; Knopf im Bereich der Taktik-/Aufstellungszeile (oder Footer-Zeile) wenn `!event.cancelledAt && event.kind==='match' && event.canSocial`; Handler: `setSelectedId(null); onOpenSocial?.(event.id)`.
- [ ] **Step 4: Tests laufen lassen** — Expected: PASS; `npm run lint`, `npm run typecheck`, `npm run build` grün.
- [ ] **Step 5: Commit**

```bash
git add -- src/components/Social.jsx src/App.jsx src/components/Events.jsx tests/social-ui.test.mjs tests/react-app.test.mjs
git commit -m "Social Media: Seite, Navigation und Matchday-Knopf am Termin" -- src/components/Social.jsx src/App.jsx src/components/Events.jsx tests/social-ui.test.mjs tests/react-app.test.mjs
```

---

### Task 10: Dokumentation und Abschluss

**Files:**
- Modify: `PROJEKT.md` (Tabelle „Was bereits vorhanden ist“: Zeile „Weitere Module“ durch „Social Media“-Zeile ersetzen und „Weitere Module“ ohne Social Media; Qualität-Testzahl erst nach vollem Lauf eintragen)

- [ ] **Step 1:** Volle Läufe: `npm run test` (im Hintergrund, kann > 10 min dauern), `npm run test:db`, `npm run lint`, `npm run typecheck`, `npm run build`; Zahlen für PROJEKT.md notieren.
- [ ] **Step 2:** `PROJEKT.md` anpassen (Social Media beschreiben: Matchday-Bilder aus Spiel-Terminen, drei Vorlagen, Story/Feed, KI nur Hintergrund via fal, Logos hochladen/freistellen, Download; Grenzen: keine Aufstellung/Ergebnis-Bilder, keine Galerie, kein Auto-Posting, kein Kontingent in Pilotphase).
- [ ] **Step 3: Commit**

```bash
git add -- PROJEKT.md
git commit -m "Doku: Social Media in der Projektbeschreibung" -- PROJEKT.md
```

---

## Abschlussprüfung (Controller)

- Alle Tasks abgenommen, danach Schlussprüfung des Branches `0f49a3b..HEAD` mit Diff-Paket (ohne Designer-Screenshots/Logs).
- Offene Punkte an Benni: `FAL_KEY` in Vercel anlegen; Migrationen `20270102100000`, `20270102101000` vor Worker-Deploy einspielen; Sichtprüfung 360/1280 px mit Trainerkonto (Hintergrund echt erzeugen, CORS-Antwort der Bucket-URL, beide Formate herunterladen, Gegnerlogo hochladen/freistellen, Badge-Fall).
- Sichtprüfung der drei Vorlagen im Browser gegen die Designer-Mocks; abweichende Maße nur mit Begründung ins Ledger.
