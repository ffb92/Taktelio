# Auftrag Developer Runde 4: Startseite auf G+ mit GSAP-Animationen umstellen

Arbeitsordner: `/opt/data/workspace/Taktelio-website4` (Worktree, Branch `feature/website-v4`). `node_modules` ist ein Symlink, untracked, nie committen.

## Zuerst lesen

- `docs/03-design/v4-g.html`, `docs/03-design/v4-g.js`, `docs/03-design/optik4-notizen.md` (gewählter Entwurf: G + die drei Hero-Karten aus F + sieben Animationen mit GSAP 3.15.1/ScrollTrigger)
- `docs/03-design/vendor/` (GSAP-Dateien + LICENSE.txt liegen bereit)
- `website/index.html`, `website/style.css`, `website/script.js`, `website/impressum.html`, `website/404.html`, `website/img/`, `website/fonts/`
- `scripts/website-build.mjs`, `vercel.json`, `tests/website.test.mjs`, `tests/website-build.test.mjs`

## Aufgabe

1. **`website/index.html` und `website/style.css` auf `v4-g.html` umstellen.**
   - CSS aus dem Mock nach `website/style.css` (Fonts `url("fonts/…")`), Bildpfade absolut `/img/…`, Skripte `/js/v4-g.js`, `/js/vendor/gsap.min.js`, `/js/vendor/ScrollTrigger.min.js` (alle `defer`, in dieser Reihenfolge).
   - `<head>`: Titel bleibt `Taktelio – Trainingsplanung für Fußballtrainer`, Description, `rel="canonical"`, Open Graph/Twitter (`og:image` `https://www.taktelio.app/img/og-image.png`, 1200×630), Theme-Color, Favicon `/img/favicon.png`, JSON-LD `SoftwareApplication` ohne Preise. `<noscript>`-Hinweis wie bisher.
   - **Weiterleitung alter Links erhalten:** `/?invite=`, `/?event=`, `/?flow=`, `?code=`, `#access_token=` müssen weiter sofort auf `/app` mit Query/Hash umleiten (bisher `website/script.js`). Entweder `script.js` zusätzlich einbinden oder die Logik in `v4-g.js` vor der Animation übernehmen; ohne Konflikt mit der Hero-Intro-Animation. Test dafür schreiben bzw. bestehende anpassen.
   - Alle Inhalte, Links und Texte aus `v4-g.html` übernehmen; nichts neu erfinden, kein „kostenlos“.
2. **Skripte und Vendor:** `docs/03-design/v4-g.js` nach `website/js/v4-g.js`; `docs/03-design/vendor/gsap.min.js`, `ScrollTrigger.min.js` und `LICENSE.txt` nach `website/js/vendor/`. Keine externen Requests, keine weiteren Bibliotheken.
3. **Bilder:** Neue oder zusätzliche Bilder aus `docs/03-design/img/` nur, wenn `v4-g.html` sie referenziert; alle in `website/index.html` referenzierten Dateien müssen in `website/img/` liegen. Nicht mehr referenzierte Bilder entfernen (bisherige App-Screenshots bleiben, wenn G sie nutzt).
4. **`og-image.png` neu im G-Stil** (dunkles Platzgrün, Limette, Taktikboard, „Mehr Zeit auf dem Platz.“ oder G-Headline, Logo), 1200×630, per Chromium aus Scratch-Vorlage, Vorlage nicht ins Repo.
5. **`website/impressum.html` und `website/404.html`** auf das G-Gerüst umstellen (dunkler Kopf mit Icon + Wortmarke, dunkle Hero-Leiste, heller Leseblock bzw. dunkle 404-Seite wie im Mock, Fußzeile wie G mit `/app`, `/hilfe`, `/datenschutz`, `/impressum`). Impressum-Angaben unverändert: Benjamin Westphal, Waldheimer Weg 11, 51515 Kürten, info@taktelio.app, Verantwortlich nach § 18 Abs. 2 MStV, Link `/datenschutz`. Nichts ergänzen.
6. **Build:** `scripts/website-build.mjs` Pflichtliste erweitern (`js/v4-g.js`, `js/vendor/gsap.min.js`, `js/vendor/ScrollTrigger.min.js`); `tests/website-build.test.mjs` mitziehen.
7. **Tests (`tests/website.test.mjs`):** an G+ anpassen (Bilddateien, Texte, Skripte, „Über 300 Übungen“), bisherige Prüfungen behalten (canonical, kein „kostenlos“, keine externen Ressourcen, alle lokalen Referenzen existieren, Impressum-Daten, Links `/app`, `/hilfe`, `/datenschutz`, `/impressum`, `manifest.json` `start_url /app`, `vercel.json`-Rewrites). Neu: `website/js/v4-g.js` und GSAP-Dateien existieren, index.html bindet sie in der Reihenfolge GSAP → ScrollTrigger → v4-g.js mit `defer` ein, `prefers-reduced-motion` kommt in `v4-g.js` vor, `script.js` (oder die Weiterleitung) leitet `invite`/`event`/`flow`/`code`/`access_token` auf `/app`.
8. **Prüfen:** `npm run test`, `npm run lint`, `npm run typecheck`, `npm run build`. Im gebauten `dist/client` im Browser prüfen (nicht im Quellordner): 390 und 1280 px ohne horizontales Scrollen, keine Konsolenfehler, keine externen Requests, alle Bilder laden, Hero-Intro läuft, Scroll-Reveals erscheinen, Sticky-Ablauf bei Desktop, FAQ öffnet, Marquee läuft, `prefers-reduced-motion` (Emulation) zeigt alles ohne Animation, `/?flow=reset` → `/app?flow=reset`, `/impressum` liest sich sauber. Screenshots für deinen Bericht im Scratch ablegen.

## Regeln

- Keine Änderungen an App-Code (`src/`, `worker/`, `shared/`), `vercel.json`, `package.json`. Keine neuen Abhängigkeiten.
- Keine Kostenaussage, kein „kostenlos“, keine Preise, keine erfundenen Texte oder Zahlen.
- Commits nur eigene Pfade (`git add -- <pfade>`, `git commit -m "…" -- <pfade>`), nie `git add -A`; `docs/*.log`, `docs/run-*.sh`, `node_modules`, `dist/` nicht committen. Kein Push, kein Deploy.
- Erst committen, wenn Tests und Build grün sind.

## Antwort

Höchstens 8 Zeilen: geänderte Dateien, Commits (Hash), geprüfte Befehle mit Ergebnis, offene Punkte.
