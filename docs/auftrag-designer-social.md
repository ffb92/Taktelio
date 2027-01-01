# Auftrag Designer: Social Media – Matchday-Bilder

Projekt: Taktelio, /opt/data/workspace/Taktelio (Branch feature/social-media). Lies zuerst das Designdokument docs/superpowers/specs/2027-01-02-social-media-design.md (Abschnitte Ziel, Festlegungen, Bildaufbau und Formate, Oberfläche, Prüfung). Bestand ansehen: src/index.css (Farb- und Typo-Tokens), src/components/AppShell.jsx, src/components/Cash.jsx (Knopfgruppen, Dialoge), src/components/Events.jsx (Terminliste), src/lib/tactic-export.js (Export-Optik der Taktik-SVG als Referenz für dunkle Bildflächen und Limette).

Zuerst laden (Pflicht): frontend-design, claude-design, popular-web-designs, unslop, accessibility, web-quality-audit, html-mock-verification. In den Notizen auflisten, welche davon tatsächlich geladen wurden.

## Aufgabe

Zwei Teile:

### 1. Drei Entwürfe (Richtung A, B, C) für das Matchday-Bild

Je Entwurf eigenständige, selbsttragende HTML-Datei, die zwei fertige Bildformate zeigt, sauber untereinander:

- **Story 1080 × 1920**
- **Feed 1080 × 1350** (mittlerer 4:5-Ausschnitt desselben Hintergrundmotivs, Layout für 4:5 neu gesetzt, nicht bloß beschnitten)

Vorgaben aus dem Designdokument (bindend):

- Inhalt: Wettbewerb (klein, gesperrte Laufweite), Vereinslogo oben (echtes Logo als Platzhaltergrafik, kein KI-Logo), „MATCHDAY“ als gestalterisches Element, Duell eigene Mannschaft gegen Gegner mit Heim/Auswärts-Kennzeichnung und Gegnerlogo, Datum (Wochentag, TT.MM.JJJJ) und Uhrzeit groß, Ort, Taktelio-Schriftzug klein unten.
- Der KI-Hintergrund ist nur Hintergrund (Stadion/Platz/grafisch) und wird als klar markierter Platzhalter dargestellt (Nacht-/Flutlichtstimmung, Verlaufsfläche oder abstrakte Grafik; kein Text, keine Wappen im Hintergrund). Texte und Logos liegen als eigene Ebene darüber; oben und unten ein dunkler Verlaufs-Schleier für Lesbarkeit.
- Beide Formate zusätzlich einmal mit **Initialen-Badge** statt Logo zeigen (z. B. „SC“ links, „DJK“ rechts als Platzhalter), damit der Badge-Fall sichtbar ist.
- Farbwelt der bestehenden Marke: dunkles Platzgrün `#0b2a1c`/`#0b2f1f`, Limette `#c6f24e`, fast schwarzes Ink `#0b1220`, weiße Schrift; Schriften Barlow Condensed (Überschriften, eng, groß) und Barlow (Fließtext), Dateien unter docs/03-design/fonts bzw. website/fonts, lokal einbinden, keine externen Webfonts.
- Beispieldaten: Verein „SC 27 Bergisch Gladbach“, Mannschaft „U15“ oder „Herren“, Gegner „DJK SSV Ommerborn Sand“, Heimspiel, Wettbewerb „Kreispokal A-Klasse“, Samstag, 24.01.2027, 15:15 Uhr, Ort „Sportplatz Bergisch Gladbach“. Keine echten Sponsoren, keine Spielernamen, keine Fotos von Personen.
- Entwürfe müssen sich in Aufbau und Charakter deutlich unterscheiden (z. B. A: klassischer Poster-Aufbau mit großem Duell in der Mitte; B: modern-reduziert mit riesiger Anstoßzeit als Blickfang; C: kantig-grafisch mit Limettenblöcken/Diagonale). Kein Entwurf darf wie der andere aussehen.

### 2. Seiten-Mock „Social Media“ in App-Optik

Eine Variante der Seite (eine Richtung wählen, die zum Bild passt oder unabhängig), eine Spalte auf dem Handy, zweispaltig ab großem Bildschirm, in der bestehenden App-Optik (`--background #f1f3ee`, `--card #ffffff`, `--primary #0f3b26`, `--secondary #e4ebe1`, Sidebar dunkel, Limette):

- Kopf „Matchday-Bilder“ mit kurzem Hinweis, dass die KI nur den Hintergrund erzeugt.
- Terminliste (kommende Spiele, gewählter Termin hervorgehoben) mit Gegner, Datum, Mannschaft.
- „Angaben zum Bild“: Mannschaft, Gegner, Heim/Auswärts, Datum, Uhrzeit, Wettbewerb, Ort (vorbelegt, änderbar), alle Felder `min-h-11`.
- „Stimmung“: drei Auswahlknöpfe (Flutlicht, Spieltag, Grafisch) als Knopfgruppe mit `aria-pressed`, daneben „Neues Motiv“ (outline) mit Hinweis „erzeugt ein neues KI-Bild“.
- „Logos“: Vereinslogo mit Vorschau und Hinweis „In der Verein-Seite änderbar“ (ohne Adminrecht), Gegnerlogo mit „Hochladen“, „Freistellen“, „Entfernen“; Hinweis „Ohne Logo wird ein Initialen-Badge verwendet“ samt Badge-Vorschau.
- Vorschau: zwei Bildvorschauen (Feed, Story) nebeneinander bzw. gestapelt, je „Herunterladen“ (und „Teilen“ auf dem Handy); Zustände Warten („Hintergrund wird erzeugt …“), Fehler („Erneut versuchen“) und leer („Keine kommenden Spiele gefunden. Termine unter Termine anlegen oder importieren.“) in einer Zustandsleiste wie in früheren Mocks.
- Berührungsflächen ≥ 44 × 44 px, sichtbarer Fokus, Kontrast ≥ 4,5:1, 360/390/1280 px ohne horizontales Scrollen.

## Ablage

- docs/03-design/social-matchday-a.html, social-matchday-b.html, social-matchday-c.html
- docs/03-design/social-page-mock.html
- Screenshots: je Bildentwurf `social-matchday-a-story.png` (540 px breit, 16:9-Ansicht der 1080er-Datei), `social-matchday-a-feed.png` und entsprechend b/c; Seite `social-page-mock-390.png`, `social-page-mock-1280.png`
- docs/03-design/social-matchday-notizen.md: je Entwurf drei Sätze Richtung und Unterschied, geladene Skills, verwendete UI-Bausteine, konkrete Maße in 1080er-Koordinaten (Positionen, Schriftgrößen, Logo- und Badge-Platz, sichere Zonen für spätere Texte, Abstände, Farben).

Prüfe die Mocks mit accessibility und web-quality-audit. Keine Änderungen außerhalb von docs/03-design/, keine Commits. Abschluss: kurze Antwort (höchstens 10 Zeilen): Dateien, geprüfte Punkte, offene Punkte.
