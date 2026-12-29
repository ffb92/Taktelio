# Auftrag Designer Runde 4: Entwurf G+ – Hero von G mit den Karten aus F, Animationen mit GSAP

Arbeitsordner: `/opt/data/workspace/Taktelio-website4` (Worktree, Branch `feature/website-v4`).

## Lage

Benni hat Entwurf G („Supabase“) gewählt und will in der Hero-Section zusätzlich die schwebenden Karten aus Entwurf F („Stripe“). Dazu soll die Seite mit Animationen nach Vorbild zeeg.me aufgefrischt werden; er hat GSAP + ScrollTrigger als Werkzeug gewählt und alle sieben vorgeschlagenen Animationen freigegeben.

## Zuerst lesen

- `docs/03-design/v3-g.html` (Grundlage: G, bleibt in Struktur und Gestaltung die Basis)
- `docs/03-design/v3-f.html` (die Hero-Karten und ihr CSS: „ENTWURF · 90 Minuten · U13“, „TAKTIKBOARD“ mit Mini-Board, „ÜBUNGSBIBLIOTHEK · 301 Übungen · 20 Schwerpunkte · Filter nach Alter“; außerdem das Faktenband)
- `docs/03-design/optik3-notizen.md` (Herkunft der Screenshots, Prüfpunkte)
- `website/index.html` und `website/style.css` (Live-Stand C, nur als Referenz für Links und Texte)
- `brief.md`, `docs/superpowers/specs/2026-12-27-website-design.md`
- `docs/03-design/vendor/gsap.min.js`, `ScrollTrigger.min.js`, `LICENSE.txt` (GSAP 3.15.1, liegt bereit)

Lade vor der Arbeit `frontend-design`, `html-mock-verification`, `accessibility`, `web-quality-audit`, `performance`; liste in den Notizen, was du tatsächlich geladen hast.

## Auftrag

`docs/03-design/v4-g.html` bauen: Entwurf G vollständig, mit diesen Änderungen:

1. **Hero mit F-Karten.** Die drei weißen Karten aus F (Entwurf, Taktikboard, Übungsbibliothek) in der G-Hero um das Taktikboard und das Telefon anordnen, wie in F (links neben dem Telefon, rechts oben, rechts unten), leicht gedreht, mit weichen Schatten. Auf 390 px höchstens zwei Karten kompakt und ohne den Text zu verdecken (oder eine Karte ausblenden), kein Überlappen der Headline, kein horizontales Scrollen bei 320–1280 px. Dunkle Hero bleibt, die weißen Karten sind der Kontrast.
2. **Animationen (alle sieben, GSAP 3.15.1 + ScrollTrigger, lokal, `defer`):**
   - **1 Hero-Intro** (einmalig, ca. 1,2 s): Headline-Zeilen „TRAINING. TERMINE. TAKTIK.“ gestaffelt von unten (80 ms), Text und Buttons faden nach, Taktikboard: Feldlinien blenden ein, Spieler poppen gestaffelt, Pfeile zeichnen sich (`stroke-dashoffset`), Telefon kippt leicht rein, Karten erscheinen zuletzt.
   - **2 Taktikboard-Spielzug** als ruhiger Loop (ca. 9 s): Ballpunkt läuft den Passweg entlang, der jeweils nächste Pfeil zeichnet sich, der angespielte Spieler pulsiert kurz. Läuft nur, solange der Hero im Sichtbereich ist.
   - **3 F-Karten**: sanftes Schweben (4–8 px, 6–9 s, versetzt), Hover-Lift, auf dem Desktop leichter Maus-Parallax (max. 6 px, `gsap.quickTo`), auf Touch nur Schweben.
   - **4 Scroll-Reveals**: Überschriften, Karten und Screenshots steigen beim ersten Sichtbarwerden 16–24 px auf und faden ein, 70 ms gestaffelt, einmalig (ScrollTrigger `once: true`), nicht in der Hero.
   - **5 Count-up**: die Zahlen im Faktenband bzw. der Faktenzeile (6–24, 30–120, 300+, 3, 1) zählen in ca. 900 ms hoch, sobald sichtbar (nur die Zahlenteile).
   - **6 Sticky-Ablauf**: „In drei Schritten“ wird zur Scroll-Story: links bleibt der Titel (und ggf. Fortschritt) kleben, rechts wechseln Schritt 1–3 samt Screenshot/Illustration beim Scrollen; auf Mobil normale Stapelung ohne Sticky/Pin.
   - **7 Feinzeug**: Karten-Lift mit Limettenkante, Button-Shine (600 ms Sweep beim Hover), FAQ klappt weich auf (GSAP-Höhe oder CSS-Grid) mit drehendem Chevron, Header wird beim Scrollen kompakter, das Limetten-Marquee läuft gleichmäßig und pausiert bei Hover sowie offscreen.
3. **Reduced Motion:** mit `matchMedia('(prefers-reduced-motion: reduce)')` alle Bewegung aus (Endzustände sofort sichtbar, Count-up springt auf Endwert, Marquee steht, kein Parallax, keine Loops). Ohne JavaScript bzw. bei Skriptfehler muss die Seite vollständig lesbar bleiben (Endzustände nicht per CSS dauerhaft verstecken; Zustände erst per JS setzen, z. B. `gsap.set` nach dem Laden, oder `visibility`-Fallback).
4. **Technik:** GSAP und ScrollTrigger relativ einbinden (`vendor/gsap.min.js`, `vendor/ScrollTrigger.min.js`), eigenes Skript inline oder `v4-g.js`. Nur `transform`/`opacity` animieren, `will-change` sparsam, ScrollTrigger-Refresh bei Resize ist Standard. Keine weiteren Bibliotheken, keine externen Requests.
5. **Inhalt:** alle Sektionen und Texte von G unverändert (Rechtschreibung, keine Kostenaussage, kein „kostenlos“, keine erfundenen Zahlen); Logo mit Icon; Links `/app`, `/hilfe`, `/datenschutz`, `/impressum`; Bilder aus `docs/03-design/img/`.

## Lieferung

- `docs/03-design/v4-g.html` (und bei Bedarf `v4-g.js`/`v4-g.css` daneben), selbsttragend, öffnet lokal per `file://`.
- `docs/03-design/v4-g-390.png`, `v4-g-1280.png` (volle Seite, mit sichtbarem Endzustand).
- `docs/03-design/optik4-notizen.md`: was geändert wurde (Hero-Karten, Positionen mobil/desktop), je Animation Trigger, Dauer, Easing und wie Reduced Motion greift, **tatsächlich geladene Skills**, Prüfpunkte (320–1280 px kein H-Scroll, Konsole fehlerfrei, keine externen Requests, Kontrast, Fokus, Touch ≥ 44 px, FAQ ohne JS, Seite ohne JS lesbar, Ladezeit/Größe), offene Punkte.

## Grenzen

Kein `website/` ändern, keine App-Dateien, keine Commits, keine npm-Abhängigkeiten, keine externen Dienste, keine Tracker.
