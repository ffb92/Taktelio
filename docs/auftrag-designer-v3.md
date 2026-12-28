# Auftrag Designer Runde 3: moderner Neubau, vier Entwürfe nach Vorbild großer SaaS-Seiten

Arbeitsordner: `/opt/data/workspace/Taktelio-website3` (Worktree, Branch `feature/website-v3`).

## Lage

Live ist `website/index.html` (Entwurf C „Matchplan“) auf `https://www.taktelio.app/`. Benni ist damit weiterhin unzufrieden, wörtlich: „Gefällt mir immer noch nicht so recht. Ich möchte es moderner haben. Orientier dich an aktuellen großen Playern wie die Webseiten aufbauen. Nutze alle sinnvollen Skills. Sowohl Aufbau als auch UI ist mir viel zu basic und steril.“ Er will mehr Vorschläge.

## Zuerst laden (Pflicht)

Lade vor der Arbeit per `skill_view`:
- `popular-web-designs` (54 echte Designsysteme, Vorlagen unter `templates/` — als Vorbilder nutzen: z. B. Linear, Vercel, Stripe, Supabase, Raycast, Resend, Framer, Notion, Attio, Loops, Cal.com, PostHog, soweit vorhanden)
- `claude-design` (Design-Prozess und Geschmack), `frontend-design`, `unslop`
- `accessibility`, `web-quality-audit`, `html-mock-verification`, `seo`, `performance`

Wenn ein Skill nicht existiert, notiere das statt es zu verschweigen. In den Notizen auflisten, was du tatsächlich geladen hast.

## Ziel

Vier deutlich verschiedene, vollständige Startseiten-Entwürfe, die sich am Aufbau und der Anmutung aktueller großer Produktseiten orientieren. Nichts Steriles: Produkt im Mittelpunkt, moderne Typografie, Tiefe, Bewegung, klare Hierarchie. Jeder Entwurf nennt in den Notizen sein Vorbild.

## Was „modern“ hier heißt (Mindestanspruch)

- **Typografie:** große, enge Display-Überschriften (`clamp`, negatives Tracking), kleine Versalien-Labels, Mono für technische Details (Zahlen, Tastaturkürzel, Schritte), Barlow Condensed bleibt die Display-Schrift, Barlow der Fließtext (lokal aus `website/fonts/` bzw. `docs/03-design/fonts/`).
- **Aufbau mit Story:** Hero mit Produktblickfang (App-Screens in realistischen Telefonrahmen, überlappend oder mit Perspektive, Taktikboard-Grafik), Bento-Raster oder Karten für Funktionen, ein Abschnitt, der die App in Schritten zeigt (Tabs, Stepper oder Sticky-Scroll), Verein/Mannschaft, Fragen, starker Abschluss-CTA, Fußzeile.
- **UI-Details:** 1-px-Borders, weiche Schatten, dezente Farbverläufe/Glows/Mesh, feines Raster oder Noise, Glass-Panels, Chips/Pills, abgerundete Ecken, Hover-Zustände, sichtbarer Fokus.
- **Bewegung:** Scroll-Reveal per `IntersectionObserver`, Hover-Lifts, ein animiertes Element im Hero (z. B. Taktikbrett-Pfeile zeichnen, marquee-artiges Faktenband). Vanilla JS, keine Bibliotheken, `prefers-reduced-motion: reduce` schaltet alles ab. In den Mocks ist eigenes JS erlaubt.
- **Mobile zuerst mitdenken:** 390 px nicht als eingedampfte Desktop-Seite, Überschriften ≤ 44 px, Funktionstexte kurz (max. 2 Sätze + 2–3 Stichpunkte), keine Textwüsten, kein horizontales Scrollen bei 320–1280 px.

## Die vier Entwürfe

- **E – „Linear“** (Vorbild Linear/Vercel/Resend): fast schwarz, feines Raster, Verläufe mit Glow hinter dem Produkt, Mono-Details, sehr präzise Typo, ruhige Bewegung.
- **F – „Stripe“** (Vorbild Stripe/Notion): hell, editorial, weiche Mesh-Verläufe, schwebende UI-Karten mit Schatten, Farbverlauf nur als Akzent (Limette/Teal), viel Luft.
- **G – „Supabase“** (Vorbild Supabase/Raycast/Framer): dunkles Platzgrün, Neon-Limette, Grid-Muster, große sportliche Typo, Karten mit leuchtender Kante, technisch-frisch.
- **H – „Framer“** (Vorbild Framer/Loops/Arc): helle Creme-Fläche mit kräftigen Farbblöcken (Grün, Limette, helles Orange erlaubt als Nebenakzent), starke Formen, verspielte Karten, freundlich und lebendig.

## Inhalt und Grenzen

- Abschnitte wie auf der Live-Seite: Kopf mit Logo (Icon + Wortmarke, `website/index.html` und `docs/03-design/optik-notizen.md`), Navigation, Hero, Funktionen (KI-Trainingsplan, Übungsbibliothek, Termine und Anwesenheit, Aufstellung und Taktikboard, Verein und Mannschaften), Ablauf, Verein, häufige Fragen (`details`), Abschluss-CTA, Fußzeile mit `/app`, `/hilfe`, `/datenschutz`, `/impressum`.
- Bilder: `docs/03-design/img/app-start.webp`, `app-bibliothek.webp`, `app-termine-liste.webp`, `taktikboard.webp`, `auth-hero-photo.webp` (max. eine Stelle), Logo-Dateien, `favicon.png`. Jede Bilddatei nur einmal verwenden (Logo ausgenommen). Keine externen Bilder, Schriften oder Skripte; eigene SVGs sind willkommen.
- Texte: Fakten aus `brief.md`, `docs/superpowers/specs/2026-12-27-website-design.md`; „Über 300 Übungen“ ist erlaubt. Kein „kostenlos“, keine Preise, keine erfundenen Zahlen, Testimonials, Kundenlogos oder Auszeichnungen, keine Werbefloskeln, keine rhetorischen Fragen.
- Marke: Grün `#0b2a1c`/`#0f3b26`, Limette `#c6f24e`, helles Papier `#f1f3ee` dürfen weiterentwickelt werden (Farbverläufe, zusätzliche Töne erlaubt), aber wiedererkennbar Taktelio.

## Lieferung

- `docs/03-design/v3-e.html`, `v3-f.html`, `v3-g.html`, `v3-h.html` (jeweils vollständig, selbsttragend; eigene CSS/JS-Dateien daneben erlaubt).
- `docs/03-design/v3-e-390.png`, `v3-e-1280.png` und genauso für f, g, h (volle Seite).
- `docs/03-design/optik3-notizen.md`: je Entwurf Vorbild, Idee und Unterschied in drei Sätzen; **Liste der tatsächlich geladenen Skills**; Screenshot-Herkunft; Prüfpunkte (Kontrast ≥ 4,5:1, Fokus, Touch ≥ 44 px, 320–1280 px ohne Seitenscroll, Reduced Motion, keine externen Requests, keine Konsolenfehler); Empfehlung mit Begründung.
- Antwort am Ende: höchstens 8 Zeilen.

## Grenzen

Keine App-Dateien ändern, kein `website/` ändern, keine Commits, keine neuen Abhängigkeiten, keine Tracker.
