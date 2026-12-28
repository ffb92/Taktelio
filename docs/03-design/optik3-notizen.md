# Startseite Runde 3: Entwürfe E bis H – Notizen

Stand: 28. Dezember 2026 · Grundlage: `brief.md`, `docs/superpowers/specs/2026-12-27-website-design.md`, `website/index.html`, `docs/03-design/optik-notizen.md`, Designsysteme aus `popular-web-designs` (Linear, Stripe, Supabase, Framer)

Dateien: `v3-e.html`, `v3-f.html`, `v3-g.html`, `v3-h.html` (jeweils eigenständig, CSS und JS inline), dazu je Entwurf `v3-<entwurf>-390.png` und `v3-<entwurf>-1280.png`.

Gemeinsam für alle vier: Barlow Condensed 600/700 als Display, Barlow 400/600/700 als Fließtext, System-Mono für Labels, Zahlen und Kürzel (keine externe Mono-Datei im Repo); Schriften lokal aus `fonts/`, Bilder aus `img/`, Favicon `img/favicon.png`. Kein „kostenlos“, keine Preise, keine erfundenen Zahlen, Stimmen, Logos oder Auszeichnungen. Jede Bilddatei steht je Entwurf höchstens einmal auf der Seite, das Logo (Icon + Wortmarke) zweimal (Kopf und Fußzeile). Auf dunklen Flächen (E, G) wird die Wortmarke per CSS-Filter weiß eingefärbt, das Icon bleibt original. Alle Abschnitte der Live-Seite sind vorhanden: Kopf, Hero, fünf Funktionen, Ablauf, Verein, häufige Fragen (`details`), Abschluss-CTA, Fußzeile mit `/app`, `/hilfe`, `/datenschutz`, `/impressum`.

## 1. Die vier Entwürfe

### E – „Linear“ (Vorbild Linear, Vercel, Resend)

- **Vorbild:** Linear für Raster, Glow, Mono-Details und Präzision; Vercel/Resend für die ruhige schwarze Bühne.
- **Idee:** Fast schwarze Fläche mit feinem 64-px-Raster, ein weicher Limetten-Grün-Glow hinter dem Produkt, zentrierter Hero mit zwei überlappenden Telefonrahmen (App-Start vorn, Taktikboard leicht gedreht dahinter) und drei schwebenden Mono-Chips. Das Faktenband läuft als Marquee, die Funktionen stehen in einem Bento-Raster mit Prompt- und Entwurf-Vorschau in der KI-Karte, gezeichnetem Taktikbrett (Pfeile zeichnen beim Eintritt) und einem Telefon je Übungsbibliothek und Termine.
- **Unterschied in drei Sätzen:** Streng dunkel und technisch, aber warm durch Grün-Glow und Limette statt Violett. Der Hero zeigt das Produkt als präzise komponierte Gerätegruppe, die Funktionen als ungleiches Bento mit Mono-Labels und echten UI-Ausschnitten. Bewegung bleibt zurückhaltend: Reveal, Marquee, Pfeilzeichnung, Hover-Lift.

### F – „Stripe“ (Vorbild Stripe, Notion)

- **Vorbild:** Stripe für hellen editorialen Auftritt, weiche Mesh-Verläufe und schwebende Karten mit tiefen Schatten; Notion für die ruhige, papierähnliche Fläche.
- **Idee:** Helle Seite auf warmem Weiß, im Hero ein weicher Mesh aus Limette, Teal und Sand hinter einem Telefon mit drei schwebenden Karten (Entwurf, Taktikbrett, Übungsbibliothek). Die Funktionen stehen in weißen Karten mit grün getönten Schatten und feinen Rahmen; der Ablauf ist ein echter Tab-Stepper mit drei Panels (Vorgaben, Entwurf, Checkliste am Platz), der per Pfeiltasten bedienbar ist. Der Verein sitzt in einem hellgrünen Panel mit Foto, der Abschluss in einem dunkelgrünen Band.
- **Unterschied in drei Sätzen:** Hell, redaktionell und luftig, mit Farbverlauf nur als Akzent (Limette/Teal, Highlight hinter „ganze Einheit“). Die Seite erzählt den Ablauf interaktiv statt als drei Textspalten und nutzt statt des Taktikboard-Screenshots ein eigenes animiertes Board-SVG (daher kommt `taktikboard.webp` in F nicht vor). Wirkt wie eine erklärende Produktseite, nicht wie eine App-Broschüre.

### G – „Supabase“ (Vorbild Supabase, Raycast, Framer)

- **Vorbild:** Supabase für dunkles Platzgrün, Neon-Limette, Grid-Muster und technische Label-Sprache; Raycast/Framer für die große, sportliche Typo und Karten mit leuchtender Kante.
- **Idee:** Tiefes Grün mit 44-px-Raster und radialem Limetten-Schein, Hero links mit großer Versal-Typo in drei Zeilen („TRAINING. TERMINE. TAKTIK.“, mittlere Zeile als Outline), rechts ein animiertes Taktikboard mit gezeichneten Laufwegen und einem schräg überlappenden Taktikboard-Telefon. Das Faktenband ist eine Limetten-Marquee, die Funktionen sind nummerierte technische Karten (01–05) mit leuchtender Kante beim Hover, der Ablauf ist ein Sticky-Scroll mit großer Outline-Zahl, das Ende ein Limetten-CTA-Band.
- **Unterschied in drei Sätzen:** Am stärksten am Markenkern: Platzgrün, Limette und sportliche Condensed-Typo werden in eine aktuelle Developer-Ästhetik übersetzt. Produkt und Taktikboard stehen groß im Hero, die technische Anmutung kommt aus Mono-Labels, Nummern und Grid, nicht aus Dekoration. Laut, aber präzise; kein Foto im Hero, das Vereinsfoto bleibt der einzige Fotoeinsatz.

### H – „Framer“ (Vorbild Framer, Loops, Arc)

- **Vorbild:** Framer/Loops für kräftige Farbblöcke, starke Formen und verspielte Karten; Arc für weiche Creme-Fläche und freundliche Rundungen.
- **Idee:** Cremefarbene Fläche mit feinem Punktmuster, Hero links mit großer Überschrift und limettem Marker hinter „Üben.“, rechts ein Telefon in limettem Rahmen mit leicht gedrehtem Gerät und drei gekippten Sticker-Karten (300+ Übungen, 6–24 Teilnehmende, 90 min). Die Funktionen sind fünf farbige Bento-Karten mit 1,5-px-Kontur und Offset-Schatten (dunkelgrün, weiß, limette, pfirsich), der Ablauf drei nummerierte Karten mit Pfeil-Verbindern, der Verein ein dunkelgrünes Panel mit Foto, der Abschluss ein großes Limetten-Panel.
- **Unterschied in drei Sätzen:** Freundlich, laut und taktil: dicke Konturen, Offset-Schatten, leichte Drehungen, Limette und helles Orange als Nebenakzent. Jede Funktion hat ihre eigene Farbfläche, wodurch die Seite lebendig wirkt, ohne die Markenfarben zu verlassen. Für Trainer und Vereine, die einen zugänglichen, weniger technischen Einstieg suchen.

## 2. Tatsächlich geladene Skills

Pflichtliste vollständig geladen, alle vorhanden:

- `popular-web-designs` (creative) inkl. Vorlagen `templates/linear.app.md`, `templates/stripe.md`, `templates/supabase.md`, `templates/framer.md`
- `claude-design` (creative)
- `frontend-design` (creative)
- `unslop` (frontend)
- `accessibility` (web)
- `web-quality-audit` (web)
- `html-mock-verification` (web)
- `seo` (web)
- `performance` (web)

Kein Skill fehlte. `design-md` wurde nicht geladen (nicht Teil des Auftrags, kein Token-Spec-Deliverable).

## 3. Screenshot-Herkunft

- Aufgenommen mit Chrome Headless 158 über die Browser-Harness (`browser_exec`, CDP `Emulation.setDeviceMetricsOverride`, `Page.captureScreenshot`), direkt von `file:///…/docs/03-design/v3-<entwurf>.html`.
- Volle Seite, Scrollleiste ausgeblendet, Pixeldichte 1, Breite 1280 bzw. 390 px. Für die Aufnahme wurde das Viewport auf die volle Seitenhöhe gesetzt, nachdem die Seite bei 900/844 px einmal bis unten durchgescrollt wurde; Bilder wurden dafür im Browser auf `decoding="sync"` gesetzt und neu geladen, damit auch Bilder unterhalb des Folds und gedrehte Telefonrahmen sicher gerastert sind. Reveal-Zustände wurden vor der Aufnahme aktiviert, damit die Screenshots den fertigen Zustand zeigen (nicht die Startposition der Animation).
- Maße: E 1280 × 6432 / 390 × 8541, F 1280 × 5980 / 390 × 8951, G 1280 × 5658 / 390 × 8292, H 1280 × 5528 / 390 × 8390.
- Die Entwürfe selbst enthalten kein Skript zur Bildmanipulation; die Anpassungen betreffen nur den Aufnahmevorgang.

## 4. Geprüfte Punkte

| Prüfpunkt | Ergebnis |
|---|---|
| Kontrast Text ≥ 4,5:1 (große Überschriften ≥ 3:1) | Skriptlauf bei 1280 und 390 px je Entwurf: 0 Treffer. Text auf Verläufen (Hero-H1 in E, Highlight in F, Chips und Karten auf Verlaufsflächen) wurde gegen den jeweils dunkelsten/hellsten Verlaufston von Hand geprüft. Einziger rechnerischer Ausreißer: die dekorative Outline-Zahl „01→03“ in G (`aria-hidden`, rein dekoratives Kontur-Ornament, kein Informationstext, 1,1:1). |
| Fokus sichtbar | Erster Tab trifft den Skip-Link „Zum Inhalt springen“ mit 3-px-Rahmen; alle Links, Buttons, `summary` und Tabs haben `:focus-visible` mit 3 px Abstand, auf Dunkel Limette, auf Hell Dunkelgrün. |
| Touch-Ziele ≥ 44 px | Alle Buttons, Nav- und Footer-Links, `summary`-Zeilen und Tabs ≥ 44 px hoch bei 320–1280 px. Einzige Ausnahme: der Inline-Link „Hilfe“ im FAQ-Hinweistext (18 × 29 px, Inline-Textlink nach WCAG 2.5.8 zulässig). |
| 320–1280 px ohne Seitenscroll | `scrollWidth == innerWidth` bei 320, 360, 390, 768, 1024 und 1280 px in allen vier Entwürfen (Überlauf von Hero-Deko, Marquee und gedrehten Banden wird geklippt). |
| Überschriften mobil ≤ 44 px | H1 bei 390 px: E 40, F 40, G 43, H 42 px; alle H2 ≤ 42 px. |
| Reduced Motion | `prefers-reduced-motion: reduce` emuliert: Reveal-Transition 0,01 ms, Marquee-Animation `none`, Board-Pfeile ohne Zeichnen (E, G), Hover-Transformationen aus. |
| Keine externen Requests | `performance.getEntriesByType('resource')`: 0 http/https-Einträge in allen vier Seiten. Externe URLs stehen nur in `canonical`/`og:url`/JSON-LD (keine Ladevorgänge). |
| Keine Konsolenfehler | `error`- und `unhandledrejection`-Listener vor dem Laden: 0 Einträge je Entwurf. |
| Bilder | Jede Datei je Entwurf einmal (Logo zweimal erlaubt), alle laden mit natürlicher Breite. F nutzt `taktikboard.webp` bewusst nicht (eigenes Board-SVG), alle übrigen nutzen fünf Screenshots/Foto. |
| Funktion | Mobiles Menü toggelt `open` und `aria-expanded` in allen vier; in F wechseln Tabs per Klick und Pfeiltaste inkl. `aria-selected`, `hidden`, Fokus; `details` öffnen/schließen nativ, erste Frage offen. |
| Inhalte | Kein „kostenlos“, kein Preis, keine erfundenen Zahlen/Stimmen/Logos; Fakten aus `brief.md` und Spec (6–24 Teilnehmende, 30–120 Minuten, 20 Schwerpunkte, 301 Übungen in der Bibliothek, Altersregeln). |

### Bekannte Einschränkungen

- Die Funktionen-Optik ist absichtlich eigenständig und keine 1:1-Kopie der Vorbilder; übernommen wurden Prinzipien (Raster, Tiefe, Typo-Hierarchie, Kartenlogik), nicht fremde Inhalte oder Marken.
- F verwendet im Hero und in den Karten leichte Schwebeanimationen; unter `prefers-reduced-motion` stehen sie still.
- H dreht das Telefon im limettem Rahmen (das Gerät selbst ist um 2,6° gedreht, der Rahmen bleibt gerade), damit Screenshot-Pipelines das Bild zuverlässig rastern; optisch wirkt es wie ein leicht schief gelegtes Gerät im Rahmen.

## 5. Empfehlung

**Entwurf G („Supabase“)** als erste Wahl. Er übersetzt die vorhandenen Markenfarben (Platzgrün, Limette) und die sportliche Barlow-Condensed-Typo in eine deutlich modernere, produktzentrierte Anmutung: großer Hero mit animiertem Taktikboard und Telefon, technische Karten mit leuchtender Kante, Sticky-Ablauf und ein starker Limetten-Abschluss. Gleichzeitig bleibt er unverwechselbar Taktelio und wirkt nicht steril, weil Produkt, Taktik und Platzfarbe die Bühne tragen.

**Entwurf E („Linear“)** als ruhige Alternative, wenn die Seite leiser und stärker auf das Produkt-UI ausgerichtet sein soll. **F** ist die beste Wahl für einen hellen, redaktionellen Auftritt mit interaktivem Ablauf, **H** für einen freundlichen, farbigen Zugang mit hohem Wiedererkennungswert bei jüngeren Trainern und Vereinen.
