# Startseite Runde 4: Entwurf G+ – Hero-Karten aus F, GSAP-Animationen – Notizen

Stand: 29. Dezember 2026 · Grundlage: `docs/03-design/v3-g.html` (Struktur und Gestaltung), `docs/03-design/v3-f.html` (Hero-Karten), `optik3-notizen.md`, `brief.md`, `docs/superpowers/specs/2026-12-27-website-design.md`, GSAP 3.15.1 aus `vendor/`.

Dateien:
- `v4-g.html` – Entwurf G vollständig, CSS inline, Karten, Hero-Board mit Ball und IDs; bindet `vendor/gsap.min.js`, `vendor/ScrollTrigger.min.js` und `v4-g.js` mit `defer` ein (relativ, kein externer Request), läuft per `file://`.
- `v4-g.js` – alle Animationen (Intro, Loop, Karten, Reveals, Count-up, Sticky-Ablauf, FAQ, Marquee, Header). Getrennt statt inline, damit die Ladereihenfolge (`defer`: GSAP → ScrollTrigger → v4-g.js) sicher ist; ein Inline-Skript würde vor den defer-Skripten laufen.
- `v4-g-1280.png` (1280 × 5651), `v4-g-390.png` (390 × 8340) – volle Seite im Endzustand.

## 1. Was geändert wurde

### Hero mit den drei Karten aus F

Die drei weißen Karten („ENTWURF · 90 Minuten · U13“, „TAKTIKBOARD“ mit Mini-Board-SVG, „ÜBUNGSBIBLIOTHEK · 301 Übungen · 20 Schwerpunkte · Filter nach Alter“) stehen in der dunklen G-Hero um Board und Telefon. Inhalt und Aufbau der Karten sind aus F übernommen, in die dunkle Fläche übersetzt: weißes Blatt (`rgba(255,255,255,.96)`), dunkle Schrift `#0a2418`, weicher tiefer Schatten (`0 28px 50px -22px rgba(0,0,0,.8)`), 16 px Radius, leichte Drehung. Sie sind `aria-hidden="true"` (dekorative Wiederholung von Zahlen, die im Text stehen), alle Texte der Seite bleiben unverändert.

Jede Karte besteht aus drei Schichten: `.hcard` (Position + Drehung, GSAP-Parallax x/y), `.hcard__float` (Schweben, Intro) und `.hcard__in` (Hover-Lift, Limettenkante). So kollidieren die Transformationen nicht.

Positionen (relativ zur `.hero__visual`, die Höhe der Hero wächst von 520 auf 540 px):

| Karte | Desktop (> 900 px) | Tablet (641–900 px) | Mobil (≤ 640 px) |
|---|---|---|---|
| Entwurf (`--draft`) | links, `left:-2%`, `top:20%`, 160 px, −3° – direkt über dem Telefon | `left:0`, `top:3%`, 150 px | `left:0`, `top:0`, 140 px (−3°), 128 px ab ≤ 380 px |
| Taktikboard (`--tactics`) | rechts oben, `right:-2%`, `top:2%`, 150 px, +4° | `right:0`, `top:0`, 126 px | **ausgeblendet** (`display:none`) |
| Übungsbibliothek (`--lib`) | rechts unten, `right:-2%`, `bottom:11%`, 190 px, +2,4° | `right:0`, `bottom:0`, 168 px | `right:0`, `bottom:0`, 150 px, 138 px ab ≤ 380 px |

- Board auf Desktop 430 px Breite (vorher 470), Telefon 150 px (`min(150px,30%)`, vorher 168). Damit bleiben links und rechts ~68 px für die Karten, die Karten überlappen nur das Board, nicht die Textspalte.
- Mobil bleiben zwei Karten (Entwurf oben links, Bibliothek unten rechts), kompakt, ohne Text zu verdecken; die Textspalte endet bei 390 px rund 240 px über der `.hero__visual`. Die dritte Karte wäre auf 320–390 px nur noch Dekoration über dem Board und wurde deshalb ausgeblendet.
- Die beiden dunklen Chips aus G („Board · 9 Objekte“, „Block 2/3 · 45 min“) sind erhalten, stehen aber nicht mehr in den Kartenecken: Desktop mittig oben und unten (statt rechts), ≤ 640 px rechts über dem Board. Auf `translateX` als Zentrierung wurde verzichtet, damit GSAP keine Prozent-Transformation in Pixel einfriert; zentriert wird mit `left/right:0;margin-inline:auto;width:max-content`.
- Das Board-SVG hat einen weißen Ballpunkt (`.b-ball`, Start auf dem weißen Spieler bei 322/278) und Klassen für Feldlinien, Spieler und Züge bekommen. Der erste Pass endet jetzt am freien Limetten-Spieler (330/112) statt wie in G an der Seitenlinie (410/150): nur so gibt es für den Spielzug einen angespielten Spieler, der pulsieren kann. Verlauf und Pfeilspitze bleiben im Stil von G.

### Sonstige Anpassungen in Struktur/CSS (bewusst klein)

- `details/summary` der FAQ: das `+` ist jetzt ein `<span class="faq__ic" aria-hidden="true">+</span>` statt `summary::after`, damit GSAP den Chevron drehen kann; ohne JS dreht die CSS-Regel `details[open]`.
- Marquee: die CSS-Animation (`@keyframes tick`) ist entfernt, die Zeile bewegt nur noch GSAP; ohne JS und bei Reduced Motion steht sie still (lesbar).
- Sticky-Ablauf: neues Element `.ablauf__prog` (Fortschrittsbalken, `aria-hidden`, nur im Story-Modus sichtbar); Story-Zustand `.ablauf.is-story` setzt ausschließlich JS auf Desktop.
- Header: `.nav--compact` (52 statt 64 px, Icon 26 px, Wortmarke 100 px).
- Buttons: `::after`-Sweep + `overflow:hidden`, sonst unverändert.
- Alle `[data-reveal]`-Regeln mit `opacity:0` in CSS sind gestrichen; die Hero-Textspalte hat `data-reveal` verloren (dafür `.hero__copy` und Intro-Hooks).

## 2. Animationen – Trigger, Dauer, Easing, Reduced Motion

Alle Bewegungen laufen in `gsap.matchMedia()`-Kontexten. Jeder Kontext hat die Bedingung `(prefers-reduced-motion: no-preference)`; wird sie falsch, nimmt GSAP alle Inline-Zustände zurück, es gilt wieder das reine CSS – und das ist überall der Endzustand. Startzustände setzt ausschließlich JS (`gsap.set`/`.from`), nichts ist per CSS dauerhaft versteckt.

| # | Animation | Trigger | Dauer / Staffelung | Easing | Reduced Motion |
|---|---|---|---|---|---|
| 1 | Hero-Intro (einmalig) | Seitenladen, nach Parsen (defer), Timeline bei t=0 | ~1,3 s: Tag 0,4 s; H1-Zeilen 0,7 s ab 0,05 s, Staffel 80 ms; Lead 0,55 s ab 0,42 s; Buttons 0,5 s ab 0,50 s; Meta 0,5 s ab 0,58 s; Feldlinien 0,45 s ab 0,20 s; Spieler „poppen“ 0,45 s ab 0,30 s, Staffel 35 ms; Pfeile `stroke-dashoffset` 1→0 in 0,7 s ab 0,50 s, Staffel 140 ms; Telefon 0,75 s ab 0,34 s (rotate −14°→−4°, y 30→0, scale 0.92→1); Karten 0,45 s ab 0,66 s, Staffel 80 ms; Chips 0,35 s ab 0,82 s | power3.out, H1 power4.out, Spieler back.out(2.2), Pfeile power2.inOut, Karten/Telefon power2/3.out | Timeline wird nicht gebaut; alles steht sofort im Endzustand (Pfeile ganz gezeichnet, Ball auf Start, Telefon −4°) |
| 2 | Taktikboard-Loop | Timeline `repeat:-1`, Start 2,2 s nach Laden; `ScrollTrigger` auf `.hero` (`top bottom` → `bottom top`) pausiert/startet über `onToggle`, Startzustand über Bounding-Rect geprüft | 9,0 s Zyklus: Ball einblenden 0,2 s; Pass 1 1,8 s ab 0,3 s; Spieler 1 pulsiert 2×0,22 s ab 2,1 s; Ball umsetzen 2,9–3,1 s; Pass 2 1,8 s ab 3,2 s; Spieler 2 pulsiert ab 5,0 s; Ball aus 5,8 s; Pfeile ausblenden 0,4 s ab 6,1 s, `stroke-dashoffset` zurück; Rest bis 9,0 s Pause | Ball/Pfeile power1.inOut, Puls sine.out | Kein Loop; Pfeile bleiben gezeichnet, Ball steht sichtbar auf seinem Startpunkt |
| 3a | Karten-Schweben | sofort nach Intro (`delay` 1,5 / 1,85 / 2,2 s), `repeat:-1`, yoyo | 6,4 / 7,5 / 8,6 s, Amplitude 4 / 6 / 8 px | sine.inOut | Kein Schweben |
| 3b | Karten-Hover-Lift | `mouseenter`/`mouseleave` auf `.hcard`, nur `(hover:hover) and (pointer:fine)` | 0,3 s rein, 0,4 s raus; y −6 px, scale 1,02 | power2.out | Kein Lift/Pointer-Effekt; Limettenkante per CSS `:hover` bleibt (Transition 0,01 ms) |
| 3c | Maus-Parallax | `mousemove` auf `.hero__visual`, normiert auf −1…1, Faktor 6 px; `mouseleave` → 0; `gsap.quickTo` auf x/y von `.hcard` | 0,6 s Nachlauf | power3.out | Kein Listener (Kontext mit no-preference) |
| 4 | Scroll-Reveals | `ScrollTrigger.batch` auf alle `[data-reveal]` außerhalb Hero und `.steps`, `start:'top 88%'`, `once:true` | 0,7 s, Staffel 70 ms pro Batch; y 20→0, opacity 0→1; danach `clearProps` (CSS-Hover wirkt wieder) | power2.out | Keine Reveals; alles sichtbar |
| 5 | Count-up | Hero-Faktenzeile: `gsap.delayedCall(0.95)` nach Laden (nach dem Intro-Start); „301“ in der Bibliothekskarte: `ScrollTrigger` `top 90%`, `once:true` | 0,9 s, 0→Zielwert; Endtext wird exakt auf den Ausgangstext zurückgesetzt (`6–24`, `30–120`, `300`, `301`) | power2.out | Kein Zählen, Originalzahlen stehen |
| 6 | Sticky-Ablauf | `(min-width:841px)`: `.ablauf` angepinnt, `start:'top 120px'`, `end:'+=1400'`, `scrub:0.6`, `pin:true`, `anticipatePin:1`; Timeline 3,25 Einheiten: Schritt 1 ab 0,05, aus ab 1,0; Schritt 2 ab 1,15, aus ab 2,0; Schritt 3 ab 2,15; Fortschrittsbalken scaleX 0→1 über 3,25; `≤840px`: nur Batch-Reveal der drei Karten (0,6 s, Staffel 70 ms, y 20) | 0,5 s rein / 0,35 s raus je Schritt | power2.out (Balken linear) | Kein Pin, kein Scrub, keine Story-Klasse; alle drei Schritte stehen untereinander |
| 7a | Karten-Lift Feature-Karten | CSS `:hover` auf `.fcard` (aus G übernommen) | 0,35 s, y −4 px, Limettenrahmen + Glow | cubic-bezier(.2,.7,.2,1) | Transition 0,01 ms |
| 7b | Button-Shine | CSS `:hover`/`:focus-visible` auf `.btn::after` | 0,6 s Sweep, translateX −170 % → 240 %, skewX −18°, Breite 55 % | var(--ease) | Transition 0,01 ms (Sweep springt) |
| 7c | FAQ | Klick auf `summary` (JS fängt ab, `preventDefault`), Höhe 0→auto, opacity, padding-bottom; Chevron rotiert auf 45° | 0,34 s öffnen, 0,28 s schließen, Chevron 0,30/0,25 s | power2.out / power2.in | Kein Abfangen (`is-js` fehlt), `details` klappt nativ, CSS-Chevron dreht |
| 7d | Header kompakt | Scroll-Listener mit rAF, Klasse ab `scrollY > 24` | 0,25 s Höhe 64→52 px | var(--ease) | Klasse wirkt, Übergang 0,01 ms |
| 7e | Limetten-Marquee | `gsap.to(xPercent:-50)`, `repeat:-1`; `mouseenter/leave` pausiert; `ScrollTrigger` `top bottom` → `bottom top` pausiert offscreen | 34 s für eine halbe Trackbreite, konstant | none (linear) | Kein Tween; Zeile steht |

Ohne JavaScript (oder wenn `v4-g.js` nicht lädt): Kopf-Menü, Header-Kompakt und FAQ funktionieren nativ, Hero, Karten, Board mit Pfeilen und Ball, Ticker, alle Sektionen, FAQ und Footer sind vollständig sichtbar (per `Emulation.setScriptExecutionDisabled` mit Screenshot geprüft). Fehlt nur GSAP, greift derselbe Zustand, weil `canAnim` die Animationen überspringt und FAQ nativ bleibt.

## 3. Tatsächlich geladene Skills

- `frontend-design` (creative)
- `html-mock-verification` (web)
- `accessibility` (web)
- `web-quality-audit` (web)
- `performance` (web)

Alle fünf vorhanden und geladen; kein weiterer Skill. `unslop`, `seo`, `claude-design` nicht geladen (nicht Teil des Auftrags).

## 4. Geprüfte Punkte

Browser: Chrome Headless über die Browser-Harness (CDP `Emulation.setDeviceMetricsOverride`, `setScriptExecutionDisabled`, `setEmulatedMedia`), `file:///…/docs/03-design/v4-g.html`.

| Prüfpunkt | Ergebnis |
|---|---|
| Kein H-Scroll 320–1280 px | `documentElement.scrollWidth === clientWidth` bei 320, 360, 390, 768, 1024 und 1280 px; kein Element in `main`/`header`/`footer` (außer Ticker-Track und SVG-Innenleben) ragt über den Viewport. Zusätzlich ohne Reload von 1280 → 390 → 768 umgeschaltet: kein Überlauf, Story-Klasse und Pin-Spacer werden korrekt abgebaut. |
| Konsole | `error`- und `unhandledrejection`-Listener vor dem Laden: 0 Einträge über Laden, Scrollen, Klick auf FAQ, Menü, Resize und Reduced-Motion-Wechsel. |
| Keine externen Requests | Alle `src`/`href`/`url()` sind relativ (`img/`, `fonts/`, `vendor/`, `v4-g.js`) oder seitenintern (`#…`, `/app`, `/hilfe`, `/datenschutz`, `/impressum`). Einzige `https`-Treffer: `canonical`, `og:url`, JSON-LD. Keine Tracker, keine Cookies. |
| Kontrast | Skriptlauf über alle Textknoten bei 1280 px (Großtext ≥ 3:1, sonst ≥ 4,5:1, Hintergrund per Elternkette): 0 Treffer. Weiße Hero-Karten sind `aria-hidden`, Text darauf `#0a2418`/`#4c6055` auf Weiß (≥ 7:1). |
| Fokus | Erster Tab: Skip-Link mit 3-px-Limette-Rahmen (`:focus-visible`); alle übrigen Regeln unverändert aus G. FAQ-`summary` bleibt fokussierbar und per Enter/Space bedienbar. |
| Touch-Ziele ≥ 44 px | Skriptlauf bei 320–1280 px: alle Buttons, Nav- und Footer-Links, `summary` ≥ 44 px. Ausnahme wie in Runde 3: die Inline-Links „Hilfe“ (28 × 18) und „Datenschutzerklärung“ (143 × 18) im FAQ-Text (Textlinks nach WCAG 2.5.8 zulässig). |
| FAQ ohne JS | Mit deaktiviertem JS und bei Reduced Motion: `details` öffnen/schließen nativ, erste Frage offen, Chevron dreht per CSS. Mit JS: Höhe und Chevron animiert, `open` wird erst nach dem Zuklappen entfernt. |
| Seite ohne JS lesbar | Screenshot mit `setScriptExecutionDisabled(true)` bei 390 px: Hero, Karten, Board, alle Sektionen und Footer vollständig sichtbar, keine leeren Flächen. |
| Reduced Motion | Emuliert: keine Story-Klasse, kein Pin, alle Schritte sichtbar, Marquee ohne Transform, Ball sichtbar, Pfeile ohne `stroke-dashoffset`, keine Reveal-Opacities, FAQ ohne `is-js`, Zahlen sofort endgültig. |
| Count-up | Hero bei ~1,1 s nach Laden Zwischenwerte (5–21, 26–105, 263), bei ~2,7 s exakt wieder `6–24`, `30–120`, `300`; „301“ zählt beim Scrollen in Sicht und endet auf `301`. |
| Sticky-Ablauf | Pin bei 1280 px: Start 2716, Ende 4116 px; bei +500 px Schritt 1 sichtbar, bei +1100 px Schritt 3 (Opacity 0,82), Fortschrittsbalken 0,30 bzw. 0,73; bei 768 px keine Story, Karten erscheinen beim Scrollen gestaffelt. |
| Header | 64 px → 52 px ab 24 px Scroll (gemessen), Wortmarke/Icon etwas kleiner. |
| Marquee | Läuft (Transform ändert sich), pausiert bei `mouseenter` (Transform 0,6 s unverändert) und läuft nach `mouseleave` weiter. |
| Hero-Intro | Nach 2,2 s alle Elemente sichtbar (Screenshot), H1 96 px bei 1280 px, 43 px bei 390 px. |
| Karten-Interaktion (Desktop) | Headless-Chrome meldet `(hover:hover)`/`(pointer:fine)` falsch; für den Test per Browser-Injection erzwungen (Datei unverändert): Parallax max. ~5,1 px, Hover-Lift `translate(0,-6px) scale(1.02)`, Rückkehr auf 0 nach `mouseleave`. Die Limettenkante hängt an `@media (hover:hover) and (pointer:fine)`. |
| Ladezeit/Größe | `v4-g.html` 45,6 KB (11,7 KB gzip), `v4-g.js` 13,5 KB (4,0 KB gzip), GSAP 73,4 KB (28,4 KB gzip), ScrollTrigger 44,7 KB (18,0 KB gzip) → JS zusammen 131,6 KB roh / 50,4 KB gzip. Fonts 112 KB (5 × woff2), Bilder wie in G (6 WebP + Favicon, zusammen ~300 KB). Kein Render-Blocker außer CSS inline; Schriften und Hero-Bild werden vorgeladen bzw. eager geladen. |
| Aufnahme der Screenshots | Volle Seite, Scrollleisten ausgeblendet, Pixeldichte 1, nachdem einmal bis unten gescrollt wurde. Für die Aufnahme wurde danach `ScrollTrigger.getAll().forEach(t => t.kill(true))` ausgeführt, Pin-Spacer entfernt, `is-story` entfernt, alle Reveal-/Schritt-Elemente auf Endzustand gesetzt, Ticker und Ball zurückgesetzt, dann bei 1280 × Seitenhöhe bzw. 390 × Seitenhöhe mit `captureBeyondViewport` aufgenommen. Die Dateien selbst enthalten keinen Aufnahme-Modus. |

### Offene Punkte / Entscheidungen zur Freigabe

- **Faktenband:** G hat kein Faktenband wie F (mit „3“ und „1“). Ich habe keines ergänzt, weil die Texte von G unverändert bleiben sollten und „301 Übungen“ in der Kartenzeile schon doppelt vorkäme. Das Count-up läuft daher auf Gs Faktenzeile im Hero (6–24, 30–120, 300) und zusätzlich auf der „301“ in der Bibliothekskarte. Wenn das Faktenband aus F (6–24, 30–120, 300+, 3, 1) unter der Hero stehen soll, ist das ein kleiner Eingriff (Markup aus `v3-f.html`, `data-count` auf die Zahlen, Reveal-Attribut).
- **Ablauf Story ohne Screenshot/Illustration:** G hat in den drei Schritten keine Bilder. Die Story wechselt deshalb die drei vorhandenen Schrittkarten samt Fortschrittsbalken; es wurden keine Mocks oder Screenshots erfunden. Falls dort ein Screenshot/Board je Schritt stehen soll, wäre das neuer Inhalt (Bildquelle und Text bräuchte Benni).
- **Board-Pass 1:** Endpunkt von (410/150) auf den Limetten-Spieler (330/112) gelegt, damit der Loop einen angespielten Spieler hat. Auf Wunsch zurück auf die Original-Geometrie, dann pulsiert nur Spieler 2.
- **Hover-Medien in Headless:** `(hover:hover)`/`(pointer:fine)` lassen sich in diesem Chrome per `Emulation.setEmulatedMedia` nicht setzen; der Pfad wurde per Injection getestet. Auf echten Geräten mit Maus/Trackpad ist der Kontext aktiv, auf Touch nicht.
- **Dritte Karte mobil:** ≤ 640 px ausgeblendet, auf Tablets sichtbar. Bei 320 px liegen Entwurf- und Bibliothekskarte 17 px auseinander (x 13–147 und 164–306) und 219 px vertikal versetzt, ohne Überlappung; das Telefon reicht 8 px unter das Visual, der Ticker beginnt 34 px darunter.
- **Bekannte Grenze:** Die Hero-Karten liegen `right/left:-2%` über dem Visual-Rand; das wird vom `overflow:hidden` der Hero geklippt, bei 320–1280 px ohne Abschneiden des Karteninhalts (gemessen).
