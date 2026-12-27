# Auftrag Developer Runde 2: Startseite auf Entwurf C („Matchplan“) umstellen

Arbeitsordner: `/opt/data/workspace/Taktelio-website2` (Worktree, Branch `feature/website-optik`). `node_modules` ist ein Symlink, untracked, nie committen.

## Zuerst lesen

- `docs/03-design/mock-c.html` (gewählter Entwurf) und `docs/03-design/optik-notizen.md`
- `docs/superpowers/specs/2026-12-27-website-design.md` (weiter gültige Regeln)
- Bestand: `website/index.html`, `website/style.css`, `website/impressum.html`, `website/404.html`, `website/script.js`, `tests/website.test.mjs`, `tests/website-build.test.mjs`, `scripts/website-build.mjs`

## Aufgabe

1. `website/index.html` und `website/style.css` durch die Umsetzung von `mock-c.html` ersetzen: CSS aus dem Mock nach `website/style.css` (Tokens, `@font-face` mit `url("fonts/…")`), alle Bildpfade absolut auf `/img/…`, Skript per `<script src="/script.js" defer></script>`, `<noscript>`-Hinweis wie bisher. `<head>` mit Titel, Description, `rel="canonical" href="https://www.taktelio.app/"`, Open Graph/Twitter (og:image `https://www.taktelio.app/img/og-image.png`, 1200×630), Theme-Color, Favicon `/img/favicon.png`, JSON-LD `SoftwareApplication` ohne Preisangaben. Verlinkung unverändert: CTA und „Anmelden“ → `/app`, Fußzeile `/hilfe`, `/datenschutz`, `/impressum`.
2. Neue Bilder aus `docs/03-design/img/` nach `website/img/`: `app-start.webp`, `app-bibliothek.webp`, `app-termine-liste.webp`, `taktikboard.webp`. Nicht mehr benutzte Bilder (`app-trainingsplan.webp`, `app-plan-uebersicht.webp`, `app-uebung-detail.webp`, `app-termine.webp`) entfernen, wenn nirgends mehr referenziert. `auth-hero-photo.webp`, `brand-icon.webp`, `brand-wordmark.webp`, `favicon.png` bleiben.
3. `og-image.png` im Stil von C neu erzeugen (heller Papiergrund, dunkles Grün, Limette, Taktikboard-Grafik oder Taktikboard-Screenshot, Titel „Mehr Zeit auf dem Platz.“, Logo). Vorlage im Scratch `/opt/data/cache/scratch/`, per Chromium 1200×630 als PNG, nicht ins Repo.
4. `website/impressum.html` und `website/404.html` an das C-Gerüst anpassen (heller Kopf mit Icon + Wortmarke, gleiche Typografie und Fußzeile wie C). Impressum-Angaben unverändert: Benjamin Westphal, Waldheimer Weg 11, 51515 Kürten, info@taktelio.app, Verantwortlich nach § 18 Abs. 2 MStV, Link `/datenschutz`. Nichts ergänzen.
5. `website/script.js`, `robots.txt`, `sitemap.xml` bleiben inhaltlich, wie sie sind.
6. `tests/website.test.mjs` an die neue Seite anpassen (Texte, Bilddateien, „über 300 Übungen“, Logo-Icon im Kopf); die Prüfungen (canonical, kein „kostenlos“, keine externen Ressourcen, alle lokalen Referenzen existieren, Impressum-Daten, Links auf `/app`, `/hilfe`, `/datenschutz`, `/impressum`, `script.js`-Weiterleitung, `manifest.json` `start_url`) bleiben erhalten. `tests/website-build.test.mjs` nur anpassen, falls Pflichtdateien sich ändern.
7. Prüfen: `npm run test`, `npm run lint`, `npm run typecheck`, `npm run build`; danach im gebauten `dist/client` ansehen (nicht im Quellordner, wegen absoluter Pfade): Startseite bei 390 und 1280 px, keine externen Requests, keine Konsolenfehler, alle Bilder laden, kein horizontales Scrollen. `/hilfe`, `/impressum`, `/app` bleiben erreichbar (Rewrites unverändert).

## Regeln

- Keine Änderungen an App-Code, Worker, vercel.json, package.json, Website-Build-Skript.
- Keine Kostenaussage, kein „kostenlos“, keine Preise, keine erfundenen Texte.
- Keine neuen Abhängigkeiten, keine externen Schriften, Tracker oder CDNs.
- Commits nur eigene Pfade (`git add -- <pfade>`, `git commit -m "…" -- <pfade>`), nie `git add -A`; `docs/*.log`, `docs/run-*.sh`, `node_modules`, `dist/` nicht committen. Kein Push, kein Deploy.
- Zwischenstände nicht committen, erst wenn Tests und Build grün sind.

## Antwort

Höchstens 8 Zeilen: geänderte Dateien, Commits (Hash), geprüfte Befehle mit Ergebnis, offene Punkte.
