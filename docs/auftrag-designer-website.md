# Auftrag Designer: Entwürfe für die Taktelio-Startseite

Arbeitsordner: `/opt/data/workspace/Taktelio-website` (Worktree von Taktelio).

## Ziel

Erst die Entwürfe für die neue Werbe-Startseite von Taktelio: **zwei unterscheidbare Gestaltungsrichtungen** als eigenständige HTML-Entwürfe, damit Benni wählen kann. Kein Produktcode, keine App-Dateien ändern, keine Commits. Alles, was du anlegst, liegt unter `docs/03-design/`.

## Zuerst lesen

- `brief.md` (Entscheidungen von Benni: Startseite unter www.taktelio.app/, App auf /app, Trainer zuerst, Verein als Abschnitt, keine Kostenaussage, keine erfundenen Zahlen/Stimmen, echte Screenshots mit Testdaten)
- `docs/superpowers/specs/2026-12-27-website-design.md` (Seitenaufbau, Inhalte, Marke/Tokens)
- `src/index.css` (Farb-Tokens der App) und `public/images/` (Logos: `brand-wordmark.webp`, `brand-icon.webp`, `favicon.png`; Foto `auth-hero-photo.webp`)
- `src/components/Auth.jsx` und `src/components/InfoLayout.jsx` für Ton und Formensprache der App

## Skills laden und anwenden

`frontend-design`, `claude-design`, `popular-web-designs`, `accessibility`, `web-quality-audit`. Nutze sie als Maßstab für Gestaltung und Prüfung (Kontrast ≥ 4,5:1, sichtbarer Fokus, Touch-Ziele ≥ 44 px, 320 px ohne horizontales Scrollen).

## Marke (verbindlich)

- Heller Grund `#f1f3ee`, Text `#14251b`, Karten `#ffffff`, Rahmen `#d6ded3`, gedämpfter Text `#58685e`
- Dunkles Platzgrün `#0b2a1c` / `#08261a`, Primär `#0f3b26`, Akzent Limette `#c6f24e`, helle Akzentfläche `#e7f4c4`
- Schriften Barlow und Barlow Condensed (lokal aus `node_modules/@fontsource/barlow/files` und `node_modules/@fontsource/barlow-condensed/files` per `@font-face` mit relativer URL einbinden, keine externen Webfonts)

## Inhalt (beide Entwürfe)

Deutsch, direkte Ansprache an Fußballtrainer. Abschnitte: Kopf mit Logo, Navigation (Funktionen, Ablauf, Verein, Fragen), „Anmelden“ und „Jetzt starten“ (beide → `/app`); Hero mit Nutzenversprechen, Erklärung und CTA; Funktionen (KI-Trainingsplan, Übungsbibliothek mit 300 Übungen, Termine und Anwesenheit, Aufstellung und Taktikboard, Verein und Mannschaften); Ablauf in drei Schritten; Verein als eigener Abschnitt; häufige Fragen als native `details`; Abschluss-CTA; Fußzeile mit Anmelden (`/app`), Hilfe (`/hilfe`), Datenschutz (`/datenschutz`), Impressum (`/impressum`, in den Mocks ein Platzhalter-Hinweis auf der Seite oder Link auf `#`).

Regeln für Texte: nur Fakten aus `brief.md`/Spec/PROJEKT.md. Kein „kostenlos“, keine Preise, keine erfundenen Zahlen, keine Testimonials, keine rhetorischen Fragen, keine Werbefloskeln. Kurz und konkret.

## Echte Screenshots

Nimm selbst echte App-Screenshots auf: `https://www.taktelio.app`, Login über `browser_vault` (Label „Taktelio“), Handy-Viewport 390 × 844, 2× Pixeldichte. Wähle Ansichten, die keine echten Spieler- oder Personennamen zeigen (z. B. Trainingsplan mit Skizze, Übungsbibliothek mit Detail, Termine, Taktikboard ohne Kader-Namen). Keine Kaderlisten mit Namen abbilden. Lege die Bilder als WebP/PNG unter `docs/03-design/img/` ab und halte in den Notizen fest, welche Ansicht mit welchen Daten aufgenommen wurde und dass sie mit dem Testkonto entstanden sind.

## Lieferung

- `docs/03-design/mock-a.html` und `docs/03-design/mock-b.html`: je eine vollständige, selbsttragende Startseite (CSS inline oder Datei daneben im selben Ordner), alle Sektionen, echte Texte, echte Screenshots, funktionierende Ankerlinks. Zwei klar unterscheidbare Richtungen (z. B. ruhige, helle Werkstatt gegen dunkle, plakative Stadion-Richtung), keine zwei Varianten desselben Layouts.
- `docs/03-design/mock-a-390.png`, `mock-a-1280.png`, `mock-b-390.png`, `mock-b-1280.png`: Screenshots der Entwürfe in den Zielbreiten.
- `docs/03-design/website-notizen.md`: je Entwurf drei Sätze Richtung und Unterschied, welche Screenshots mit welchen Daten entstanden, welche Prüfpunkte (Kontrast, Fokus, Touch) du geprüft hast, Empfehlung und offene Punkte.
- Antwort am Ende: höchstens 8 Zeilen (Dateien, geprüft, offene Punkte).

## Grenzen

Keine App-Dateien ändern, keine Commits, keine externen Skripte/Fonts/Tracker, keine neuen Abhängigkeiten. Keine Preis- oder Kostenaussage. Keine erfundenen Inhalte.
