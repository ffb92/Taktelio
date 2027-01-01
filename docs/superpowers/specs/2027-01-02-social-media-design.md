# Social Media: Matchday-Bilder (02.01.2027)

## Ziel

Das Modul Social Media ersetzt den Platzhalter im Navigationspunkt „Social Media“ und erzeugt in Version 1 Instagram-taugliche Matchday-Bilder zu einem Spiel-Termin: ein KI-Hintergrund (fal), echte Logos und sauber gesetzte Texte (Verein, Mannschaft, Gegner, Heim/Auswärts, Datum, Uhrzeit, Wettbewerb, Ort), herunterladbar als PNG in 4:5 (1080×1350) und 9:16 (1080×1920). Aufstellung und Ergebnis-Bilder sowie das Speichern fertiger Bilder folgen später.

## Festlegungen (Interview mit Benni, 02.01.2027)

- Datenquelle: Spiel-Termin aus den Terminen wählen, Angaben (Mannschaft, Gegner, Heim/Auswärts, Datum, Uhrzeit, Wettbewerb, Ort) sind vorausgefüllt und vor dem Erzeugen änderbar.
- Formate: Feed 1080×1350 und Story 1080×1920.
- Einstieg: eigene Seite auf dem vorhandenen Navi-Platz „Social Media“ mit Terminliste; dazu ein Knopf im Spiel-Termin, der die Seite mit diesem Termin vorbelegt.
- Erzeugung: KI-Hintergrund über fal (kostet Credits), Texte und Logos sauber per Zeichnung im Browser, Download als PNG.
- Aussehen: Designer-Profil liefert 2–3 Entwürfe zur Wahl.
- KI nur für den Hintergrund; alle Texte und Logos werden programmatisch aufgesetzt (Bildmodelle verfälschen Text).
- Hintergrund je Mannschaft und Stimmung einmal erzeugen und wiederverwenden; Knopf „Neues Motiv“ erzeugt neu.
- Kein Kontingent und kein Budget in der Pilotphase (Bennis Entscheidung, solange die Pilotphase läuft).
- Ein fal-Lauf im Format 9:16; Feed 4:5 wird mittig daraus beschnitten.
- Fester Prompt je Vorlage, Trainer wählt höchstens die Stimmung.
- Bildinhalte: Vereinsname und Vereinslogo, Mannschaft, Gegner, Heim/Auswärts, Datum, Uhrzeit, Wettbewerb, Ort, Taktelio-Schriftzug klein unten.
- Eigenes Logo: eigenes Logo-Feld im Verein (transparentes PNG/WebP), getrennt vom Vereinsbild.
- Gegnerlogo: Upload je Gegner, Vereins-weit nach Gegnername gemerkt, mit Knopf „Freistellen“.
- Benni legt `FAL_KEY` in Vercel an.

## Zusatzentscheidungen (James, im Interview nicht entschieden)

- Fehlt ein Logo (eigenes oder Gegner), erscheint ein sauberes Initialen-Badge im Vereinsstil statt einer Lücke; Benni hat die Frage übersprungen, die Empfehlung gilt.
- Stimmungen (Vorschlag, drei): „Flutlicht“ (`flutlicht`), „Spieltag“ (`spieltag`), „Grafisch“ (`grafik`). Der Hintergrund wird je Mannschaft **und** Stimmung gespeichert (höchstens 3 Aufrufe je Mannschaft, solange niemand „Neues Motiv“ drückt).
- Das Vereinslogo wird auf der Verein-Seite gepflegt (Inhaber/Admin), nicht auf der Social-Seite.
- Der Knopf im Termin-Detail öffnet die Social-Seite mit vorbelegtem Termin, analog zu `onOpenTactic` in `src/App.jsx`.
- Automatische Logo-Beschaffung (Scraping von fussball.de, Wikipedia, Logo-APIs) ist ausgeschlossen: die DFB-Nutzungsbedingungen verbieten Scraping (siehe `references/fussball-de-import.md`-Stand), Wikipedia führt Amateurwappen meist nicht und nicht frei, kommerzielle APIs kennen nur Profiklubs. Die KI malt nie ein Logo.
- Texte aus dem Formular werden nicht gespeichert; jede Sitzung startet aus den Termindaten.

## Ablauf

1. Trainer öffnet „Social Media“ (oder drückt im Spiel-Termin „Matchday-Bild“).
2. Seite lädt `GET /api/social`: Verein mit Logo, Mannschaften, kommende Spiel-Termine (nur Mannschaften, für die er das Bild erzeugen darf), Stimmungen, vorhandene Hintergründe, Gegnerlogos.
3. Trainer wählt Termin; Formular ist vorbelegt und änderbar. Stimmung wählen (Standard „Flutlicht“).
4. Fehlt der Hintergrund für Mannschaft und Stimmung, wird er beim ersten Bedarf erzeugt (`POST /api/social?action=background`, Wartehinweis „Hintergrund wird erzeugt …“), sonst die gespeicherte Datei geladen.
5. Vorschau zeigt Feed und Story (Canvas). Fehlen Logos, zeigen die Stellen das Initialen-Badge; der Trainer kann direkt neben dem Bild ein Gegnerlogo hochladen, freistellen lassen oder ein Vereinslogo (nur Admin) setzen.
6. „Feed herunterladen“ / „Story herunterladen“ erzeugen das PNG im Browser (1280-Klasse: native 1080×1350 bzw. 1080×1920), auf Geräten mit `navigator.share` zusätzlich „Teilen“ wie beim Taktik-Export.
7. „Neues Motiv“ erzeugt für Mannschaft und Stimmung einen neuen Hintergrund (Hinweis „erzeugt ein neues KI-Bild“).

## KI-Hintergrund (fal)

- Zugang: `FAL_KEY` als Vercel-Umgebungsvariable (Server), Header `Authorization: Key <FAL_KEY>`. Ohne Key antwortet die Route 503 „Der Bildzugang ist noch nicht eingerichtet.“; vorhandene Hintergründe und Logos funktionieren weiter, die Erzeugung ist gesperrt.
- Erzeugung: `blackforestlabs/flux-3/klein/text-to-image`, synchron per `POST https://fal.run/blackforestlabs/flux-3/klein/text-to-image`, `image_size` 1080×1920 (9:16), `num_images` 1, Ausgabe JPEG. Preis laut fal-Modellseite: 0,009 USD je Bild bei 1K, 0,014 USD bei 2K (2,07 MP liegt im 2K-Bereich, also rund 1,3 Cent je Lauf); genaue Feldnamen und Stufe beim Bau gegen das OpenAPI-Schema des Endpoints prüfen.
- Prompts: feste englische Texte je Stimmung in `shared/social.mjs`, jeweils mit fester Sperre „no text, no letters, no numbers, no logos, no crests, no badges, no watermarks, no people, no faces“ und vertikaler 9:16-Komposition.
  - `flutlicht`: leeres Stadion bei Nacht unter Flutlicht, nasses grünes Gras, leichter Nebel, dunkle Grün- und Navy-Töne, Lichtkegel.
  - `spieltag`: sonniger Amateurplatz am Samstagnachmittag, frisches Grün, Tornetz, blauer Himmel, leere Fläche.
  - `grafik`: abstrakte grafische Fläche, dunkles Grün und Schwarz, diagonale Limettenlinien, dezente Rasterstruktur.
- Ablage: Supabase Storage, neuer öffentlicher Bucket `social` (3 MB, `image/webp`, `image/png`, `image/jpeg`). Pfad Hintergrund: `<workspaceId>/background/<teamId>-<mood>.jpg`. Schreiben nur über den Worker mit `SUPABASE_SERVICE_ROLE_KEY` (bereits im Env, vgl. `worker/account.mjs`); „Neues Motiv“ überschreibt dieselbe Datei, es entstehen keine Altlasten. Version für Cache-Buster ist `updated_at` der Tabellenzeile (`?v=<epoch ms>`), wie bei `image_versions`.
- Wiederverwendung: `social_backgrounds` hat `unique(team_id, mood)`. Vorhandener Eintrag ohne `fresh` wird ohne fal-Aufruf zurückgegeben. Zwei gleichzeitige Erstanfragen für dasselbe Paar können beide erzeugen (selten, ~1 Cent) — für v1 hingenommen, kein Sperrmechanismus.

## Logos, Freistellen, Badge

- Bucket `social`, Pfade `<workspaceId>/logo/<rowId>.webp` bzw. `.png`.
- `social_logos`: `kind` `club` oder `opponent`; `club` genau eine Zeile je Verein (`opponent_key=''`), `opponent` je normalisiertem Gegnernamen (`opponent_key`, `opponent_name` im Original). `opponent_key` = getrimmt, Leerraum zusammengefasst, kleingeschrieben, `ß`→`ss` (gleiche Regel wie `sameTeam` in `shared/fussball-de.mjs`, als eigene Funktion exportiert). Unterschiedliche Schreibweisen desselben Gegners ergeben getrennte Einträge; das ist sichtbar und akzeptiert.
- Hochladen ohne Freistellen: PNG oder WebP mit Transparenz, höchstens 2 MB (Dateikopf geprüft, `image/webp`/`image/png`). Mit „Freistellen“ (`cutout: true`): Eingabe JPG/PNG/WebP bis 3 MB; der Worker schickt die Datei an fal `fal-ai/birefnet/v2` (`model: 'General Use (Light)'`, `output_format: 'png'`, synchron `POST https://fal.run/fal-ai/birefnet/v2`), lädt das PNG mit Transparenz herunter und legt es als Logo ab. Der Worker braucht dazu eine von fal erreichbare `image_url`: er legt die Eingabedatei kurz unter `<workspaceId>/temp/<uuid>.<ext>` im Bucket `social` ab und löscht sie nach dem Lauf; Temp-Dateien älter als 24 Stunden räumt der Worker beim nächsten Freistellen-Lauf auf.
- Freistellen kostet fal-GPU-Zeit (BiRefNet läuft auf A100); kein Fixpreis, Abrechnung nach Laufzeit, Größenordnung wenige Cent.
- Initialen-Badge (wenn Logo fehlt): bis zu drei Großbuchstaben aus den ersten Buchstaben der Wörter, Zusätze wie „e.V.“ und reine Zahlen werden übersprungen; ist nichts übrig, die ersten zwei Zeichen des Namens. Farbe: Vereinsstil (Limette auf dunklem Kreis).
- Rechte: Vereinslogo ändern nur Inhaber/Admins (`club.manage`, auf der Verein-Seite wie im API). Gegnerlogos verwalten, wer mindestens eine Mannschaft als Trainer betreut, sowie Admins (`canAnywhere(access,'images.manage')`). Keine neue Rechteschlüssel.

## Datenmodell

Migration `20270102100000_social_media.sql`, registriert in `scripts/database-schema.mjs` und `tests/database.test.mjs`.

- `public.social_logos`: `id uuid pk`, `workspace_id uuid not null references workspaces on delete cascade`, `kind text check in ('club','opponent')`, `opponent_key text not null default ''`, `opponent_name text not null default ''`, `storage_path text not null`, `created_by uuid references auth.users on delete set null`, `created_at`, `updated_at`; Check: `club` hat leeren `opponent_key`, `opponent` hat 1–80 Zeichen. Partielle Unique-Indizes: eine `club`-Zeile je Verein, eine `opponent`-Zeile je `(workspace_id, opponent_key)`.
- `public.social_backgrounds`: `id uuid pk`, `workspace_id uuid not null references workspaces on delete cascade`, `team_id uuid not null`, `mood text check in ('flutlicht','spieltag','grafik')`, `prompt text not null default ''`, `storage_path text not null`, `created_by uuid references auth.users on delete set null`, `created_at`, `updated_at`, `unique(team_id, mood)`, `foreign key(team_id, workspace_id) references teams(id, workspace_id) on delete cascade`.
- RLS beide Tabellen: `enable row level security`, `revoke all … from public, anon, authenticated`, `grant select … to authenticated`, Select-Policy `using(private.is_workspace_member(workspace_id, auth.uid()))`. Kein Schreibrecht für `authenticated`: geschrieben wird ausschließlich über den Worker mit Service-Role-Key.
- Bucket `social` im `do`-Block wie in `20261206120000_images.sql` (nur wenn `storage.objects` existiert), öffentlich, 3 MB, MIME `image/webp`, `image/png`, `image/jpeg`; keine `storage.objects`-Policies für `authenticated` (kein direkter Storage-Zugriff, alles über den Worker).
- Kontolöschung und Export: keine Änderung. Beide Tabellen enthalten Vereinsdaten (Logos, Hintergründe), keine personenbezogenen Inhalte; `created_by` ist nullable und wird beim Löschen des Kontos automatisch auf null gesetzt.
- Löschen von Mannschaft oder Verein kaskadiert die Zeilen; die Storage-Dateien bleiben wie bei den bestehenden Bildern liegen (bekannte, hingenommene Ablage).

## API (`worker/social.mjs`, `worker/fal.mjs`)

Alle Routen unter `/api/social`, Aufbau und Fehlermeldungen wie bei den anderen Modulen (`json()`, `Cache-Control: no-store`, Origin-Prüfung bei POST/DELETE). Einstiegstore: `can(workspaceAccess(role),'library.use')` (Trainer und Admins; Spieler 403).

- `GET /api/social` (optional `?eventId=`): liefert
  - `club: {id, name, logo}` (Logo-URL mit Version oder `null`),
  - `moods: [{id, label}]`,
  - `matches: [{id, teamId, teamName, opponent, isHome, competition, startsAt, location, opponentLogo, backgrounds: {flutlicht: url|null, spieltag: url|null, grafik: url|null}}]` — Spiel-Termine (`kind='match'`, nicht abgesagt) ab heute 00:00 Ortszeit bis 365 Tage, aufsteigend nach `starts_at`, nur Mannschaften, für die der Aufrufer das Recht hat (`admin` alle, sonst `images.manage` an der Mannschaft), höchstens 100. `?eventId=` nimmt den Termin zusätzlich auf, auch wenn die Liste ihn sonst nicht enthielte; gehört er zu einer fremden Mannschaft ohne Recht, 404 „Termin nicht gefunden.“
- `POST /api/social?action=background` `{teamId, mood, fresh?}`: prüft `images.manage` an `teamId` (Admin eingeschlossen), mood in Liste, `fresh` bool. Cached → `{background:{mood, url, updatedAt}}` ohne fal. Sonst fal-Aufruf, Bild in den Bucket, Zeile anlegen/aktualisieren, Antwort wie oben. Ohne `FAL_KEY`: 503 „Der Bildzugang ist noch nicht eingerichtet.“ fal-Fehler: 502 „Der Hintergrund konnte nicht erzeugt werden. Bitte später erneut versuchen.“
- `POST /api/social?action=club-logo` (multipart `image`, optional `cutout=1`): `club.manage`; speichert/ersetzt die `club`-Zeile, Antwort `{logo}`. `DELETE /api/social?action=club-logo`: löscht Datei und Zeile.
- `POST /api/social?action=opponent-logo` (multipart `image`, `opponent` Name 2–80 Zeichen, optional `cutout=1`): Admin oder Team-Coach (`canAnywhere(access,'images.manage')`); `opponent_key` normalisieren; speichert/ersetzt die Gegner-Zeile, Antwort `{opponent, opponentKey, logo}`. `DELETE /api/social?action=opponent-logo&name=<Name>`: löscht Datei und Zeile (gleiche Berechtigung).
- Fehlerfälle: ungültige Eingabe 400 „Ungültige Anfrage.“; zu groß 413; falscher Dateityp 415 „Bitte ein PNG- oder WebP-Bild senden.“ (mit Freistellen auch JPG); kein Recht 403 „Keine Berechtigung für diese Mannschaft.“ bzw. „Keine Berechtigung für dieses Bild.“; FAL-Schlüssel fehlt 503; fal-Fehler 502; fehlender Service-Role-Key 503 „Das Speichern von Bildern ist nicht eingerichtet.“
- Zeitlimits: fal synchron mit `AbortSignal.timeout(60000)`, Download des fal-Bildes 30000; `maxDuration` der Funktion bleibt 120 s.

## Bildaufbau und Formate (`shared/social.mjs`, `src/lib/matchday-render.js`)

- `shared/social.mjs` (rein, Node-testbar): `SOCIAL_MOODS` (id, Label, Prompt), `MATCHDAY_FORMATS` (`feed`: 1080×1350, `story`: 1080×1920), `SOCIAL_TEXT_LIMITS` (Mannschaft 80, Gegner 80, Wettbewerb 120, Ort 120, Vereinsname 100), `opponentKey(name)`, `monogram(name)`, `matchdayFilename({team, opponent, date, format})` (ASCII-Slug, `matchday-<team>-<gegner>-<JJJJ-MM-TT>-<format>.png`, max 60 Zeichen), `feedCrop(story)` (`{x:0, y:285, width:1080, height:1350}` — mittlerer Streifen des Story-Hintergrunds).
- `src/lib/matchday-render.js` (Zeichnung auf Canvas 2D, Logik mit injizierbarer Messfunktion testbar): lädt Hintergrund- und Logo-Bilder als Blob (eigener Storage, kein CORS-Problem), zeichnet:
  1. Hintergrund: Story vollflächig 1080×1920, Feed beschnitten per `feedCrop`.
  2. Verlaufs-Schleier oben und unten (dunkel, transparent zur Mitte) für Lesbarkeit auf jedem Hintergrund.
  3. Kopf: Wettbewerb (klein, gesperrt) und Vereinslogo/Badge.
  4. Mitte: „MATCHDAY“ als gestalterisches Element (Wortmarke der Vorlage, kein Pflichttext), darunter Duell: eigene Mannschaft gegen Gegner mit Heim/Auswärts-Kennzeichnung, Gegnerlogo/Badge.
  5. Fuß: Datum (Wochentag, TT.MM.JJJJ) und Uhrzeit groß, Ort, Taktelio-Schriftzug klein unten.
  Logos mit Transparenz, Maximalgröße je Platz, Seitenverhältnis erhalten; Initialen-Badge, wo ein Logo fehlt.
- Schrift: Barlow Condensed (Überschriften) und Barlow (Fließtext) aus den eingebundenen `@fontsource`-Dateien; vor dem Zeichnen `document.fonts.ready` abwarten. Kein neues Paket, keine Emojis.
- Lange Namen: Schriftgröße schrittweise verkleinern bis Mindestgröße, danach Umbruch auf höchstens zwei Zeilen mit Auslassungspunkten; Messung per `measureText`, Zeilenumbruch an Leerzeichen (Logik testbar mit Stub-Messfunktion, analog `plan-quality`/`page-fit`-Muster).
- Export: `canvas.toBlob('image/png')`, Download wie `downloadBlob` in `src/lib/tactic-export.js`, auf Mobilgeräten `navigator.share` mit Datei-Fallback (Wiederverwendung der Muster aus `sharePng`).
- Layout-Feinheiten (Positionen, Größen, Badge-Form) kommen aus dem gewählten Designer-Entwurf; dieses Dokument legt nur Inhalt, Formate und sichere Zonen fest.

## Oberfläche (`src/components/Social.jsx`)

- `src/App.jsx`: `ComingSoon` für `social` entfällt ersatzlos (`ComingSoon` selbst bleibt nicht nötig, wenn kein Modul es mehr nutzt — beim Bau prüfen und nur entfernen, wenn ungenutzt); neuer Zweig `<Social key={workspaceId} workspaceId={workspaceId} user={user} initialEventId={openSocialEvent} onEventHandled={…}/>` für Trainer und Admins, Nav-Punkt bleibt `coachOnly`. `App`-State `openSocialEvent` analog `openTactic`; `Events.jsx` bekommt `onOpenSocial(eventId)` und im Termin-Detail (Spiel, nicht abgesagt, `event.canManage`) einen Knopf „Matchday-Bild“.
- Seite (Aufbau wie andere Module, eine Spalte auf dem Handy, zweispaltig ab großem Bildschirm):
  - Kopf: „Matchday-Bilder“ mit kurzem Hinweis, dass die KI nur den Hintergrund erzeugt.
  - Terminliste (kommende Spiele, gruppiert nach Mannschaft oder Datum, erste Auswahl = nächster Termin) mit Gegner, Datum, Mannschaft; gewählter Termin hervorgehoben.
  - „Angaben zum Bild“: Mannschaft, Gegner, Heim/Auswärts (zwei Knöpfe oder Select), Datum, Uhrzeit, Wettbewerb, Ort — alles vorbelegt und änderbar, alle Felder `min-h-11`.
  - „Stimmung“: drei Auswahlknöpfe (Flutlicht, Spieltag, Grafisch) mit `aria-pressed` wie die Status-Knopfgruppen der Kasse; „Neues Motiv“ als outline-Knopf mit Hinweis „erzeugt ein neues KI-Bild“.
  - „Logos“: Vereinslogo mit Vorschau; ohne Recht nur Anzeige mit Hinweis „In der Verein-Seite änderbar“, für Admins Upload/Ändern/Entfernen. Gegnerlogo mit Vorschau, Upload, „Freistellen“ (Checkbox beim Hochladen oder eigener Knopf), Entfernen. Fehlt ein Logo: Hinweis „Ohne Logo wird ein Initialen-Badge verwendet“ und Vorschau des Badges.
  - Vorschau: zwei Canvas-Vorschauen (Feed, Story) responsiv skaliert, jeweils mit „Herunterladen“ (und „Teilen“ auf Mobilgeräten). Während der Hintergrund erzeugt wird: Platzhalter mit Spinner und „Hintergrund wird erzeugt …“; Fehler als Zeile mit „Erneut versuchen“.
  - Download-Dateinamen aus `matchdayFilename`.
- Zustände: Laden (Seite), leer (keine kommenden Spiele: „Keine kommenden Spiele gefunden. Termine unter Termine anlegen oder importieren.“), Hintergrund fehlt/erzeugt/Fehler, Upload läuft/Fehler.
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

- `tests/social.test.mjs`: `shared/social.mjs` (Stimmungen und Sperrtext im Prompt, Formate, `opponentKey`, `monogram`, `matchdayFilename`, `feedCrop`).
- `tests/social-render.test.mjs`: Layoutlogik (Textanpassung, Umbruch, Badge-Platzhalter, Bildmaße) mit Stub-Messfunktion; Zeichnen selbst nur Sichtprüfung im Browser.
- `tests/social.sql`: Spalten, Checks, Unique-Indizes, RLS (Mitglied liest, Nichtmitglied nicht, `authenticated` ohne Schreibrecht), Kaskaden (Team, Verein), Bucket-Zeile `social`.
- `tests/social-api.test.mjs`: `GET /api/social` (Filter, Rechte, `eventId`), Hintergrund cached vs. `fresh` (fal gestubbt, Aufrufzähler), fehlender `FAL_KEY` 503, fal-Fehler 502, Rechte je Rolle (Spieler 403, fremder Trainer 403, Admin frei), Logo-Upload (PNG/WebP, zu groß, falscher Typ), Freistellen (fal gestubbt, Temp-Datei gelöscht), Gegner-Key-Normalisierung, Löschen, Origin-Prüfung.
- `tests/social-ui.test.mjs`: Seite mit Terminliste, Vorbelegung aus `initialEventId`, ändern der Angaben, Stimmung, fehlende Logos mit Badge-Hinweis, Upload (fetch-Stub), Download-Knöpfe heißen und Dateinamen stimmen, Leerzustand; Termin-Detail zeigt „Matchday-Bild“ und öffnet die Seite (`react-app`-Mock um `/api/social` ergänzen).
- `npm run test`, `npm run test:db`, `npm run lint`, `npm run typecheck`, `npm run build`; danach Sichtprüfung 360/1280 px mit Trainerkonto (Hintergrund echt erzeugen, beide Formate herunterladen, Gegnerlogo hochladen und freistellen, Badge-Fall ohne Logo).

## Offene Punkte

- `FAL_KEY` in Vercel: Benni legt den Key an; ohne Key bleibt nur die Erzeugung gesperrt, alles andere läuft. Preis je Bild gegen die fal-Modellseite prüfen, sobald der Key da ist (Richtwert 0,014 USD bei 2K für FLUX.3 Klein, BiRefNet nach GPU-Zeit).
- Designer-Entwürfe (2–3 zur Wahl) für Story und Feed mit Platzhalter-Hintergrund; erst nach Bennis Wahl werden Positionen und Gestaltung im Plan festgeschrieben.
- Endgültige Stimmungstexte und -labels kann Benni nach dem ersten echten Bild ändern; die Prompts stehen zentral in `shared/social.mjs`.
- Kontingent/Budget für fal ist bewusst offen (Pilotphase ohne Grenze); falls später gewünscht, kann die vorhandene Gate-Logik (`worker/limits.mjs`) nachgerüstet werden.
