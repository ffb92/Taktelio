# Startseite Runde 2: Entwürfe C und D – Notizen

Stand: 27. Dezember 2026 · Grundlage: `brief.md`, `docs/superpowers/specs/2026-12-27-website-design.md`, `src/index.css`, `website/index.html`, `website/style.css`
Dateien: `mock-c.html`, `mock-d.html` (eigenständig, ohne JavaScript), `mock-c-390.png`, `mock-c-1280.png`, `mock-d-390.png`, `mock-d-1280.png`
Neue Screenshots: `img/app-start.webp`/`.png`, `img/app-bibliothek.webp`/`.png`, `img/app-termine-liste.webp`/`.png`, `img/taktikboard.webp`/`.png`

## 1. Richtung C – „Matchplan“

Helle, ruhige Seite auf Papiergrün mit feiner Barlow-Condensed-Typografie in Normalschreibung, großzügigem Weißraum und weißen Karten mit weichem Rand. Der Hero zeigt statt eines Fotos ein selbst gezeichnetes Taktikboard als großen Blickfang; die vier App-Screenshots stehen jeweils groß im Telefonrahmen bei ihrer Funktion, dunkle Flächen gibt es nur als Verein-Karte in den Funktionen und als Abschlussband. Der Verein nutzt das Platzfoto einmal, der Abschluss ist dunkelgrün mit Limetten-Knopf, die FAQ stehen hell auf Weiß.

## 2. Richtung D – „Flutlicht 2“

Dunkle, aufgeräumte Seite mit kürzeren Texten, feineren Haarlinien und hellen Funktionskarten auf Platzgrün. Der Hero kommt ohne Foto aus und zeigt ein breites Taktikboard mit Flutlicht-Verläufen; die Screenshots sind mit bis zu 296 px Breite größer als in C und stehen in weißen Karten mit kurzen Merkmal-Chips. Der Ablauf bleibt dunkel mit Limettenziffern, der Verein wechselt als heller Abschnitt ohne Foto auf Papiergrün, Abschluss und Fußzeile sind Limette bzw. Tiefgrün.

## 3. Unterschied in drei Sätzen je Entwurf

- **C:** Hell und redaktionell: Papiergrün, Normalschreibung, weiße Karten, ein Taktikboard-SVG im Hero, Screenshots in dunklen Telefonrahmen, einziges Foto im Verein. Die Funktionen erklären in zwei Sätzen plus drei Stichpunkten, der Ablauf steht auf Weiß, der Abschluss dunkelgrün. Wirkt wie ein ruhiges Produktdatenblatt mit Bildern.
- **D:** Dunkel und kompakt: tiefes Platzgrün, Versalien-Überschriften, helle Funktionskarten mit Chips, größere Screenshots, kein Foto. Der Hero zeigt ein breites Taktikboard mit Lichtverläufen, der Ablauf bleibt dunkel, der Verein wird hell, der Abschluss ist ein Limettenband. Wirkt wie ein aufgeräumter, kontrastreicher Nachfolger von „Flutlicht“.

## 4. Tatsächlich geladene Skills

- `frontend-design` (creative)
- `html-mock-verification` (web)

Keine weiteren Skills geladen.

## 5. Bildmaterial und Herkunft

| Datei (WebP/PNG) | Ansicht | Herkunft / Daten im Bild | Verwendung |
|---|---|---|---|
| `img/app-start.webp` (`app-start.png`) | App-Start „Wie möchtest du planen?“ mit „Mit KI planen“ und „Selbst erstellen“ | Aus `docs/03-design/01-training.png` übernommen, 780 × 1688 px (390 × 844, 2×), Testkonto, keine Personennamen | Funktion „KI-Trainingsplan“ in C und D |
| `img/app-bibliothek.webp` (`app-bibliothek.png`) | Übungsbibliothek mit Suche, Filtern und Übungskarten, Zähler „301 von 301 Übungen“ | Aus `docs/03-design/02-uebungen.png` übernommen, 780 × 1688 px, Testkonto | Funktion „Übungsbibliothek“ in C und D |
| `img/app-termine-liste.webp` (`app-termine-liste.png`) | Termine und Anwesenheit, Listenansicht mit Training und Spiel, Zu-/Absage-Knöpfen | Aus `docs/03-design/04-termine.png` übernommen, 780 × 1688 px, Testdaten, keine Personennamen | Funktion „Termine und Anwesenheit“ in C und D |
| `img/taktikboard.webp` (`taktikboard.png`) | Taktikboard „Brett bearbeiten“, Spielfeld mit Werkzeugleiste, gescrollte Ansicht | Eigene Aufnahme am 27.12.2026 in `https://www.taktelio.app/app` (Taktik → Taktikboard → Neu), Viewport 390 × 844, Pixeldichte 2, Chrome, Scrollleiste für die Aufnahme ausgeblendet. Gesetzt: Name „Spielzug über außen“, 9 Objekte (3 × Spieler A, 2 × Spieler B, 3 × Hütchen, 1 × Ball), 3 Pfeile (2 Pässe, 1 Laufweg). Keine Personennamen; Brett danach wieder gelöscht (Liste zeigt 0). | Funktion „Aufstellung und Taktikboard“ in C und D |
| `img/auth-hero-photo.webp` | Trainer und Jugendmannschaft am Flutlicht | Bestand aus Runde 1 (`public/images`) | Nur C, einmal im Verein; in D nicht verwendet |
| `img/brand-icon.webp`, `img/brand-wordmark.webp` | Logo | Bestand | Kopf und Fußzeile beider Entwürfe (wie `website/index.html`) |

Die Dateien `01-training.png`, `02-uebungen.png` und `04-termine.png` liegen unverändert unter `docs/03-design/`; die PNG-Quellen der neuen WebP-Fassungen liegen zusätzlich in `img/`. Die Aufstellung wurde bewusst nicht aufgenommen: Die vorhandene Aufstellung ist mit dem Kontonamen beschriftet.

Jede Bilddatei steht je Entwurf höchstens einmal auf der Seite (Logo in Kopf und Fußzeile wie auf der bestehenden Seite); es gibt kein Foto-Recycling. Alle Grafiken außerhalb der Screenshots sind eigene Inline-SVGs im Markenstil (Taktikbrett, Vereins-/Mannschaftsmotiv), keine externen Bilder.

## 6. Geprüft

- **Breiten:** `scrollWidth == clientWidth` bei 320, 360, 390, 768, 1024 und 1280 px in beiden Entwürfen, kein horizontales Scrollen der Seite. Auf Mobil scrollt nur die Faktenzeile innerhalb ihrer Zeile.
- **Textmenge:** Bei 390 px hat jeder Funktionstext 3 bis 5 Zeilen (C: 5/4/4/4/4, D: 4/3/3/3/4), je Funktion zwei Sätze plus drei kurze Merkmale. Überschriften mobil kleiner: C h1 42,9 px / h2 31,2 px, D h1 40,6 px / h2 30,4 px (bisheriges „Flutlicht“: h1 51,2 px, h2 40 px).
- **Kontrast:** Alle Textknoten beider Entwürfe bei 1280 px per Skript gegen den nächsten deckenden Hintergrund gerechnet; kein Wert unter 4,5:1 (große Überschriften ≥ 3:1). Geprüft wurden auch die dunkle Verein-Karte in C, die helle Vereins-Karte in D und die Limettenflächen.
- **Fokus:** 3-px-Rahmen mit 3 px Abstand, farbig passend zum Untergrund (Limette auf Dunkel, Primärgrün auf Hell); erster Tab trifft den Skip-Link „Zum Inhalt springen“.
- **Touch-Ziele:** Alle Links, Buttons und `summary`-Zeilen ≥ 44 px hoch bei 320 bis 1280 px; nur Inline-Links in FAQ-Antworten sind kleiner (Ausnahme nach WCAG 2.5.8).
- **FAQ:** Native `<details>`/`<summary>`, erste Frage offen, Auf- und Zuklappen ohne JavaScript geprüft.
- **Ressourcen:** Keine `http`-/`https`-Verweise in `mock-c.html` und `mock-d.html`; Schriften lokal aus `fonts/`, Bilder relativ aus `img/`, Favicon lokal. Keine Skripte, keine Tracker.
- **Konsole:** Keine Fehler oder unbehandelten Promise-Ablehnungen beim Laden in Chrome.
- **Bilder:** Alle Bilder laden (natürliche Größe geprüft), jede Screenshot-Datei je Entwurf einmal, `auth-hero-photo.webp` nur in C.
- **Seitenaufnahmen:** `mock-c-390.png` 390 × 8235, `mock-c-1280.png` 1280 × 6828, `mock-d-390.png` 390 × 7421, `mock-d-1280.png` 1280 × 6441 (volle Seite, Scrollleiste für die Aufnahme ausgeblendet).

## 7. Empfehlung

**Entwurf C („Matchplan“).** Er trifft Bennis Kritik am direktesten: heller, ruhiger Grundton, kürzere Texte, größere Screenshots und das Taktikboard als eigener Blickfang; die dunklen Flächen sind auf zwei Akzente begrenzt. D bleibt die Alternative, wenn die Startseite stärker als „Flutlicht“ auftreten soll; die hellen Karten und größeren Screenshots halten sie trotzdem aufgeräumt.
