# Auftrag Developer: Website und App-Umzug auf /app umsetzen

Arbeitsordner: `/opt/data/workspace/Taktelio-website` (Worktree von Taktelio, Branch `feature/website`). `node_modules` ist ein Symlink und erscheint als untracked — stehen lassen, nie committen.

## Zuerst lesen

- `brief.md`
- `docs/superpowers/specs/2026-12-27-website-design.md` (freigegeben)
- `docs/superpowers/plans/2026-12-27-website.md` (die Aufgaben 1 bis 3 sind dein Auftrag; Schritte dort befolgen)
- `docs/03-design/mock-b.html` (gewählter Entwurf, Vorlage für `website/`) und `docs/03-design/website-notizen.md`
- Bestehende Dateien, die der Plan nennt (`src/App.jsx`, `src/lib/api.js`, `src/lib/support.js`, `src/components/InfoLayout.jsx`, `src/components/Auth.jsx`, `worker/auth.mjs`, `worker/storage.mjs`, `worker/mail.mjs`, `public/manifest.json`, `vercel.json`, `package.json`, `tests/`)

## Auftrag

Setze Task 1 (App-Basis `/app`), Task 2 (Website-Quellen unter `website/` nach Entwurf B) und Task 3 (Build-Schritt, Rewrites, Tests) des Plans um. Test-first: erst den roten Test, dann der Code. Die Aufgaben 4 (Deploy, Supabase, Browser-Abnahme) machst du nicht.

## Regeln

- Keine neuen Abhängigkeiten. Keine externen Skripte, Fonts, CDNs, Tracker.
- Keine Kostenaussage, kein „kostenlos“, keine Preise, keine erfundenen Inhalte.
- Impressum: Benjamin Westphal, Waldheimer Weg 11, 51515 Kürten, info@taktelio.app — nichts ergänzen, was nicht dasteht (kein Telefon, keine USt-IdNr.).
- App-Verhalten bleibt, nur die Pfade auf `/app` und der Impressum-Link ändern sich.
- Keine Commits fremder Dateien: nur deine Pfade per `git add -- <pfade>` und `git commit -m "…" -- <pfade>`; nie `git add -A`; `docs/designer.log` steht auf modified und bleibt unberührt; `docs/*.log` und `dist/` nicht committen. Identität ist schon konfiguriert (`Hermes Agent <hermes@vps.local>`).
- Kein Push, kein Deploy, keine Supabase- oder Vercel-Änderung.
- Prüfbefehle vor dem Abschluss: `npm run test`, `npm run lint`, `npm run typecheck`, `npm run build`. Danach `dist/client` prüfen (Startseite als `index.html`, `app.html` mit Vite-Bundle, Impressum, 404, Fonts, Bilder).
- `og-image.png` (1200×630) per Chromium-Screenshot einer temporären HTML-Vorlage im Scratch-Ordner `/opt/data/cache/scratch/` erzeugen; Vorlage nicht ins Repo.
- Zwischenprüfung der Startseite lokal (z. B. `python3 -m http.server` im Ordner `website/`) bei 390 und 1280 px; keine Konsolenfehler, keine externen Requests.

## Antwort

Höchstens 8 Zeilen: Dateien, Commits (Hash), geprüfte Befehle mit Ergebnis, offene Punkte.
