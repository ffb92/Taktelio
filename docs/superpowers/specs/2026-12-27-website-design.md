# Website für Taktelio (Startseite und App-Umzug auf /app) – Design

Stand: 27.12.2026. Grundlage: `brief.md` und die Antworten aus der Grill-runde vom 27.12.2026.

## Ziel und Warum

Taktelio braucht eine öffentliche Startseite, die man bewerben kann (Anschreiben an Vereine, Social Media, Flyer, Mail). Besucher erkennen in wenigen Sekunden, was Taktelio für Fußballtrainer tut, und landen mit einem Klick in der App bei Registrierung oder Anmeldung. Die Startseite liegt unter `https://www.taktelio.app/`, die App zieht auf `/app`.

## Ziele

- `https://www.taktelio.app/` liefert eine statische Startseite; `/app` liefert die bestehende App.
- Die Startseite erklärt Nutzen, Funktionen, Ablauf und Vereinsnutzen, beantwortet häufige Fragen und führt per CTA auf `/app`.
- Impressum als eigene Seite, Datenschutz (`/datenschutz`) und Hilfe (`/hilfe`) verlinkt.
- Der App-Umzug läuft ohne Funktionsverlust: Anmeldung, Registrierung mit Einladung, E-Mail-Bestätigung, Passwort-Reset, Termin-Antwortlinks per Mail, PWA-Installation, Info-Seiten.
- Alte Links auf `https://www.taktelio.app/?invite=…`, `/?event=…`, `/?flow=reset` bleiben gültig und landen in der App.
- SEO-Grundlagen: Titel, Beschreibung, kanonische Adresse, Open Graph, JSON-LD, `robots.txt`, `sitemap.xml`. Keine Tracker, keine Cookies, keine externen Fonts oder CDNs.
- Barrierefreiheit und Mobiltauglichkeit wie in der App: Kontrast ≥ 4,5:1, sichtbarer Fokus, Touch-Ziele ≥ 44 px, 320 px ohne horizontales Scrollen.
- Bestehende Prüfungen (`npm run test`, `lint`, `typecheck`, `build`, `test:db`) bleiben grün; neue Tests sichern Pfade, Build-Auslieferung und Textvorgaben ab.

## Nicht-Ziele

- Keine Aussage zu Kosten, keine Preise, kein „kostenlos“, keine Testimonials, keine erfundenen Zahlen.
- Kein CMS, kein Blog, kein Newsletter, kein Kontaktformular mit Backend.
- Kein Tracking, keine Analyse, keine externen Schriften, keine CDN-Abhängigkeiten.
- Keine native App, kein App-Store, keine PWA-Installationsaufforderung auf der Startseite.
- Keine inhaltlichen oder Verhaltensänderungen an der App außer den Pfaden und einem Impressum-Link.

## Ansätze

1. **Statische Seite im Repo, gleiches Vercel-Projekt (gewählt).** Quellen in `website/`, der Build kopiert sie nach `dist/client/`; die Vite-App-Index wird zu `app.html`, `vercel.json` schreibt `/app` und die Info-Seiten darauf um. Kein Build für die Seite, schnell, unabhängig vom App-Bundle, SEO-Meta im HTML.
2. **Landingpage als React-Route in der SPA.** Verworfen: Meta-Tags erst per JS, Kopplung an das App-Bundle, kein Vorteil gegenüber Variante 1.
3. **Eigenes Vercel-Projekt oder neue Domain.** Verworfen: Benni will `www.taktelio.app/` als Startseite, eine Domain für alles.

## Entscheidungen nach der Entwurfswahl (27.12.2026)

- Gewählt: Entwurf B („Flutlicht / Stadion“), `docs/03-design/mock-b.html` mit `mock-b-390.png`/`mock-b-1280.png`.
- Impressum: Benjamin Westphal, Waldheimer Weg 11, 51515 Kürten, info@taktelio.app. Weitere Pflichtangaben (Telefon, USt-IdNr.) nur wenn Benni sie nennt; ohne Telefon ist die E-Mail-Adresse ausreichend.
- Kontakt der Website: `support@taktelio.app`, Postfach eingerichtet (Bennis Auskunft 27.12.2026), bleibt.
- Design-Dokument von Benni freigegeben (27.12.2026).

## Aufbau der Website (`website/`)

- `website/index.html`: Kopf (Logo, Sprungnavigation „Funktionen, Ablauf, Verein, Fragen“, „Anmelden“, „Jetzt starten“), Hero (Nutzenversprechen, Erklärung, CTA, echtes Screenshot), Funktionen (KI-Trainingsplan, Übungsbibliothek, Termine und Anwesenheit, Aufstellung und Taktikboard, Verein und Mannschaften), Ablauf in drei Schritten, Verein als eigener Abschnitt, häufige Fragen (native `details`), Abschluss-CTA, Fußzeile (Anmelden, Hilfe, Datenschutz, Impressum).
- `website/impressum.html`: eigene Seite im selben Gerüst; Angaben (Name, Anschrift, Kontakt) von Benni. Platzhalter nur für die lokale Vorschau; veröffentlicht wird erst, wenn die Angaben vollständig stehen.
- Kontakt für die Seite ist `support@taktelio.app` wie in der App (`src/lib/support.js`, steht bereits auf `/hilfe` und `/datenschutz`). Ob das Postfach eingerichtet ist, ist ein offener Betriebspunkt und ändert die Adresse nicht.
- `website/404.html`: schlicht, Rückweg zur Startseite.
- `website/style.css`: Farben und Schriften der App, mobil zuerst, fluid, ohne externe Ressourcen.
- `website/script.js`: nur was ohne JS nicht geht – mobiles Menü mit `aria-expanded`, Weiterleitung alter App-Links (`?invite=`, `?event=`, `?flow=`, `?code=`, `?access_token=`, Hash mit `access_token`) nach `/app` mit Query und Hash; ohne JS ein Hinweis mit direktem Link.
- `website/fonts/`: Barlow (400, 600, 700) und Barlow Condensed 700 als woff2 aus `@fontsource` (lokal, self-hosted).
- `website/img/`: Logo/Wordmark aus `public/images`, drei bis vier echte Screenshots (siehe unten), `og-image` 1200 × 630.

### Marke (Tokens aus `src/index.css`)

- Hell: Hintergrund `#f1f3ee`, Text `#14251b`, Karten `#ffffff`, Rahmen `#d6ded3`, gedämpfter Text `#58685e`.
- Dunkel: `#0b2a1c` (Sidebar/Platz), `#08261a` (tief), `#0f3b26` (Primär), Akzent Limette `#c6f24e`, helle Akzentfläche `#e7f4c4`.
- Schrift: Barlow (Fließtext), Barlow Condensed 600/700 für Überschriften.

### Inhalte (Fakten aus `PROJEKT.md`, keine Ergänzungen)

- KI-Trainingsplan: Altersgruppe, 6–24 Teilnehmende, 30–120 Minuten, Schwerpunkt, Material, Platz und Wünsche beschreiben; der Entwurf kommt mit Blöcken, Zeiten, Aufbau, Ablauf, Coachingpunkten und Skizzen; überarbeiten per Text; speichern.
- Altersregeln: Spielform, Ballgröße, Kopfball, Feldgröße und Nettospielzeit je Altersgruppe werden berücksichtigt.
- Übungsbibliothek: 300 selbst geschriebene Übungen in 20 Schwerpunkten, Suche, Filter, Detailansicht mit Skizze, eigene Übungen.
- Termine und Anwesenheit: Training, Spiel, Sonstiges; Zu- und Absage, Vielleicht, Frist, Serien, Erinnerung per E-Mail.
- Aufstellung und Taktikboard: Spieler, Hütchen, Tor, Ball, Pässe, Laufwege; als Bild oder Druck/PDF teilen.
- Verein und Mannschaften: Verein anlegen, Mannschaften mit Trainern, Einladung per Link, Übungen und Taktik für die Mannschaft teilen.
- Geräte: zuerst Handy, PC funktioniert ebenso. Konto per E-Mail mit Passwort.
- CTA immer auf `/app`, Beschriftung „Jetzt starten“ bzw. „Anmelden“; im Fließtext kein „kostenlos“.

### Screenshots

Drei bis vier echte Aufnahmen aus `https://www.taktelio.app` mit Testkonto und Testdaten, Hochformat 390 px Breite (2× für Schärfe), als WebP: Trainingsplan (Blöcke mit Skizze), Übungsbibliothek (Liste/Detail), Termine (Woche/Karte), Aufstellung oder Taktikboard. Keine echten Spielernamen; Kader wenn nötig mit Testnamen. Der Designer hält fest, welche Screenshots mit welchen Daten entstanden sind (`website/img/screenshots.md`).

## App-Umzug auf `/app`

- Neue Konstante für die App-Basis (`/app`), verwendet für alle absoluten App-Adressen im Frontend und in Mails.
- `src/App.jsx`: `history.replaceState` von `/` auf `/app` (Passwort-Reset-Abschluss und Abbruch).
- `src/lib/api.js`: `/?flow=reset` → `/app?flow=reset`; `location.pathname` bleibt sonst unverändert.
- `src/components/InfoLayout.jsx`: „Zur Anmeldung“ von `/` auf `/app`; Logo bleibt `/` (Startseite); Fußzeile zusätzlich Impressum.
- `src/components/Auth.jsx`: Fußzeile zusätzlich `href="/impressum"`; `/hilfe` und `/datenschutz` bleiben.
- `src/lib/support.js`: `PUBLIC_PAGES` bleibt (`/hilfe`, `/support`, `/datenschutz`); `/app` liefert `null` und damit die App.
- `worker/auth.mjs`: Registrierungs-Redirect `origin + '/app' + (invite ? '?invite=…' : '')`.
- `worker/storage.mjs`: Einladungslink `origin + '/app?invite=' + token`.
- `worker/mail.mjs`: Termin-Antwortlink `new URL('/app', base)` + `?event=`; `DEFAULT_APP_URL` bleibt Origin. Vercel-Env `APP_URL`, falls gesetzt, zeigt weiter auf den Origin.
- `public/manifest.json`: `start_url` `/app`, `scope` `/`, `id` `/` (bestehende Installationen behalten ihre Identität).
- `vercel.json`: Rewrites `/app` und `/app/` → `/app.html`, `/hilfe`, `/support`, `/datenschutz` (mit Schrägstrich) → `/app.html`, `/impressum` → `/impressum.html`; Header bleiben. Unbekannte Pfade → `404.html`.
- Supabase (Management-API, Token im Developer-Profil): Site URL `https://www.taktelio.app/app`; Redirect-Allowlist ergänzt um `https://www.taktelio.app/app`, `https://www.taktelio.app/app?invite=*`, `https://www.taktelio.app/app/?invite=*`; alte Muster (`https://www.taktelio.app`, `https://www.taktelio.app/?invite=*`, `taktelio.app`-Varianten, `taktelio.vercel.app`) bleiben stehen.
- Alte Links ohne JS: `website/script.js` leitet Query/Hash an `/app` weiter. Damit funktionieren bereits versandte Mails und Einladungslinks.

## Build und Auslieferung

- `scripts/website-build.mjs` (neuer Build-Schritt): benennt `dist/client/index.html` in `app.html` um, kopiert `website/*` nach `dist/client/` (dort wird `index.html` die Startseite), prüft Pflichtdateien und dass `app.html` das App-Bundle referenziert; bricht bei fehlenden Dateien ab.
- `package.json`: `"build": "vite build && node scripts/website-build.mjs"`.
- `vercel.json`: `outputDirectory` bleibt `dist/client`.
- Dev (`vite`) zeigt weiter die App; die Startseite wird über `npm run build && npm run preview` oder einen lokalen Server über `dist/client` geprüft.

## Tests

- Angepasst: `tests/auth-flows.test.mjs`, `tests/info-pages.test.mjs`, Mail- und Erinnerungstests mit `/?event=` bzw. Registrierungs-Redirect.
- Neu: Build-Test (`scripts/website-build.mjs` mit temporärem Verzeichnis: Umbenennung, Kopien, Abbruch bei fehlender Datei), Website-Test (Startseite verlinkt `/app`, `/datenschutz`, `/impressum`, kein „kostenlos“, keine externen URLs in `src`/`href` auf Ressourcen, Impressum-Seite vorhanden, `manifest.json` `start_url` `/app`, `vercel.json` Rewrites), `support.js`-Test für `/app`.
- Prüfung im Browser nach dem Build: Startseite bei 390/1280 px, Links, Weiterleitung `/?invite=…` → `/app?invite=…`, `/app` zeigt die App, `/hilfe`, `/impressum`.

## Reihenfolge der Veröffentlichung

0. Impressum-Angaben von Benni liegen vor und stehen auf `impressum.html`. Ohne sie wird nicht veröffentlicht (die Seite wird nicht mit Platzhalter live geschaltet).
1. Code auf `main`, Vercel-Deployment abwarten (Startseite, `/app`, Weiterleitung).
2. Supabase Site URL und Allowlist umstellen (Management-API).
3. Prüfen: Live-Startseite, `/app` mit Anmeldung, `/hilfe`, `/impressum`, alter Einladungslink `/?invite=…` landet in der App; Git-Commit-Status und Alias prüfen.

## Was der Builder entscheidet

- Konkrete Klassennamen, Markup-Details, Bildzuschnitte, kleine Textformulierungen innerhalb der oben festgelegten Botschaften und Fakten.
- Aufteilung der Arbeitsschritte und Testdateien.

## Risiken

- Supabase-Redirects und Vercel-Env müssen zur neuen Site URL passen; Reihenfolge oben einhalten. Übergangsweise deckt die Landingpage-Weiterleitung alte Links ab.
- PWA-Installationen übernehmen `start_url` `/app` erst beim nächsten Manifest-Abgleich; `scope` `/` bleibt, die App bleibt erreichbar.
- Bestehende Mails mit `/?event=` funktionieren nur mit der Weiterleitung; ohne JS (Mail-Programm öffnet Browser mit JS) kein Problem, ein Hinweis-Link steht als Rückfall bereit.
