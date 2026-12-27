# Auftrag Designer Runde 2: Startseite optisch überarbeiten

Arbeitsordner: `/opt/data/workspace/Taktelio-website2` (Worktree, Branch `feature/website-optik`).

## Lage

Entwurf B („Flutlicht“) ist als Startseite live unter `https://www.taktelio.app/` (`website/index.html`, `website/style.css`). Benni ist mit der Optik nicht zufrieden. Seine Kritik aus dem Handy-Screenshot (390 px):

- „Mobil zu viel Fließtext, Funktionen wirken wie eine Textwüste“ (im Screenshot der Block „KI-Trainingsplan“ mit sechs Zeilen Absatz).
- „Wirkt grob“ (Typo, Abstände, Kanten).
- Zu düster, zu wenig Abwechslung.
- Es wurde überall dasselbe Login-Foto verwendet (`auth-hero-photo.webp`).
- Das Logo fehlte oben (inzwischen behoben: `website/index.html` hat jetzt Icon + Wortmarke im Kopf und Fuß).
- Ein Bild wirkte kaputt (inzwischen `loading="lazy"` entfernt).

## Auftrag

Zwei überarbeitete, klar unterscheidbare Entwürfe der Startseite als eigenständige HTML-Dateien, damit Benni wählen kann:

- **C – „Matchplan“**: hell, ruhig, hochwertig. Papiergrün als Grundton, feine Typografie, großzügiger Weißraum, App-Screenshots als Blickfang, dunkle Flächen nur als sparsamer Akzent.
- **D – „Flutlicht 2“**: dunkel, aber aufgeräumt. Kürzere Texte, größere Screenshots, feinere Linien und Abstände, helle Karten für die Funktionen, kein Foto-Recycling.

Beide Entwürfe:

- Kompletter Seitenaufbau wie die heutige Seite: Kopf mit Logo (Icon + Wortmarke wie in `website/index.html`), Navigation, Hero, Funktionen (KI-Trainingsplan, Übungsbibliothek, Termine und Anwesenheit, Aufstellung und Taktikboard, Verein und Mannschaften), Ablauf in drei Schritten, Verein, häufige Fragen (`details`), Abschluss-CTA, Fußzeile (Anmelden `/app`, Hilfe `/hilfe`, Datenschutz `/datenschutz`, Impressum `/impressum`).
- **Mobil kurz und scanbar**: je Funktion höchstens zwei Sätze Fließtext, dazu Stichpunkte oder drei kurze Merkmale. Keine Textblöcke über fünf Zeilen auf 390 px. Überschriften mobil kleiner und klarer als im bisherigen Entwurf.
- **Bildmaterial**: echte App-Screenshots groß und prominent (Telefonrahmen oder freigestellt mit Schatten, nicht in Briefmarkengröße). Vorhanden: `docs/03-design/01-training.png` (Start „Wie möchtest du planen?“), `docs/03-design/02-uebungen.png` (Übungsbibliothek), `docs/03-design/04-termine.png` (Termine und Anwesenheit) sowie `docs/03-design/img/` (bisherige Screenshots). Nimm selbst weitere auf: Taktikboard (in der App unter Taktik ein Testbrett anlegen, ein paar Elemente setzen, Screenshot, danach wieder löschen; keine Personennamen im Bild) und wenn ohne Kader-Namen möglich Aufstellung. Login über `browser_vault` (Label „Taktelio“), Viewport 390 × 844, Pixeldichte 2.
- **Bilder nicht wiederholen**: jede Bilddatei höchstens einmal auf der Seite. Das Platzfoto `auth-hero-photo.webp` darf höchstens an einer Stelle stehen (oder gar nicht). Eine Bild-API steht nicht zur Verfügung: baue stattdessen eigene Grafiken im Markenstil als SVG (Taktikbrett mit Feldlinien, Spielerkreisen, Hütchen, Pfeilen, Laufwegen; Spielfeldmuster; Ziffern- oder Linienmotive). Die Taktikbrett-Grafik ist ein guter Blickfang für den Hero.
- Texte: nur Fakten aus `brief.md` und `docs/superpowers/specs/2026-12-27-website-design.md`. „300 selbst geschriebene Übungen“ darf zu „über 300 Übungen“ werden (die App zeigt 301). Kein „kostenlos“, keine Preise, keine erfundenen Zahlen oder Stimmen, keine Werbefloskeln.
- Marke: Tokens aus `src/index.css` und der bestehenden `website/style.css` (hell `#f1f3ee`, Text `#14251b`, Grün `#0b2a1c`/`#0f3b26`, Limette `#c6f24e`, Karten weiß, Rahmen `#d6ded3`); Barlow und Barlow Condensed lokal aus `website/fonts/`.
- Prüfpunkte wie beim ersten Mal: Kontrast ≥ 4,5:1, Fokus sichtbar, Touch-Ziele ≥ 44 px, 320–1280 px ohne horizontales Scrollen, keine externen Ressourcen, keine Konsole-Fehler.

## Lieferung

- `docs/03-design/mock-c.html`, `docs/03-design/mock-d.html` (selbsttragend, Bilder per relativem Pfad).
- `docs/03-design/mock-c-390.png`, `mock-c-1280.png`, `mock-d-390.png`, `mock-d-1280.png` (volle Seite).
- Neue Screenshots unter `docs/03-design/img/` (WebP plus PNG-Quelle), in den Notizen mit Ansicht und Daten festgehalten.
- `docs/03-design/optik-notizen.md`: je Entwurf Richtung und Unterschied in drei Sätzen, **Liste der tatsächlich geladenen Skills**, welcher Screenshot woher stammt, was geprüft wurde, Empfehlung.
- Antwort am Ende: höchstens 8 Zeilen.

## Grenzen

Keine App-Dateien ändern, keine Commits, keine externen Skripte/Fonts/Tracker, keine neuen Abhängigkeiten. Keine Preis- oder Kostenaussage. Keine erfundenen Inhalte.
