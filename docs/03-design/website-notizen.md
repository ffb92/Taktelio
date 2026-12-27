# Startseite: Entwürfe A und B – Notizen

Stand: 27. Dezember 2026 · Grundlage: `brief.md`, `docs/superpowers/specs/2026-12-27-website-design.md`, `src/index.css`, `src/components/Auth.jsx`, `src/components/InfoLayout.jsx`
Dateien: `mock-a.html`, `mock-b.html` (jeweils eigenständig, ohne JavaScript), `mock-a-390.png`, `mock-a-1280.png`, `mock-b-390.png`, `mock-b-1280.png`, `img/` (Screenshots, Logo, Foto), `fonts/` (Barlow, Barlow Condensed als woff2).

Beide Entwürfe sind statische Designvorlagen, keine Implementierung. Inhalte und Navigationsziele sind identisch, die Komposition ist es nicht. Alle Verweise auf die App zeigen auf `/app`, Fußzeile zusätzlich `/hilfe`, `/datenschutz`, `/impressum`. Das Impressum ist als Platzhalter gekennzeichnet (Hinweis in der Fußzeile), weil die Angaben noch fehlen.

## 1. Richtung A – „Helle Werkstatt“

Ruhige, helle Seite in derselben Papiergrünen Anmutung wie die App: feine Haarline, viel Weißraum, Barlow Condensed nur für Überschriften, Barlow für Fließtext, Screenshots in schlichten weißen Telefonrahmen mit einer hellen Limettenfläche dahinter. Die Funktionen stehen als Datenblatt: ein großer Eintrag mit Telefon, darunter vier Zeilen mit Trennlinien statt Kartenkacheln; die Ablauf-Schritte liegen auf einer weißen Fläche, der Verein bildet den einzigen dunklen Block mit dem Platzfoto. Der Abschluss ist ein Limettenband mit dunklem Knopf.

## 2. Richtung B – „Flutlicht / Stadion“

Dunkle, plakative Seite: großflächiges Platzfoto mit dunklem Verlauf, riesige gesperrte Versalien in Barlow Condensed, Limette als Marker und ein Faktenband direkt unter dem Hero. Die Funktionen sind fünf Zeilen mit großer Überschrift, Text und schmalem Telefon am rechten Rand; der Ablauf und der Abschluss-CTA sind volle Limettenbänder mit großen Ziffern. Der Verein wechselt als einziger heller Abschnitt auf Papiergrün mit Foto, die Fragen stehen wieder dunkel.

## 3. Unterschiede auf einen Blick

| | A – Helle Werkstatt | B – Flutlicht |
|---|---|---|
| Grundton | hell, Papiergrün, ruhig | dunkel, Platzgrün, laut |
| Hero | Text links, Telefon in Limettenfläche, kein Foto | Platzfoto vollflächig, Telefon über dem Foto |
| Überschriften | Normalschreibung, Gewicht 600 | Versalien, Gewicht 700, sehr groß |
| Funktionen | großer Eintrag + Zeilenraster mit Thumbnails | fünf Zeilen, großes Display links, Telefon rechts |
| Ablauf | weißer Abschnitt, Ziffern 1–3 | Limettenband, Ziffern 1–3 in Übergröße |
| Verein | dunkler Abschnitt mit Foto rechts | heller Abschnitt mit Foto links |
| Abschluss | Limettenband, zweispaltig | Limettenband, eine Spalte, Übergröße |
| Faktenband | keins | Limettenband unter dem Hero (auf Mobil einzeilig scrollend) |
| Schriften | Barlow + Barlow Condensed 600 | Barlow + Barlow Condensed 700 |
| Markenfarbe Limette | Flächen und Akzente, sparsam | führende Fläche (Bänder, Knöpfe, Marker) |

## 4. Screenshots aus der App

Aufgenommen am 27. Dezember 2026 von `https://www.taktelio.app` mit dem Testkonto (Label „Taktelio“ im Vault) über die Anmeldung. Viewport 390 × 844 CSS-Pixel, Pixeldichte 2 (Dateien 780 × 1688, `app-plan-uebersicht.webp` 780 × 968 als Ausschnitt), Chrome mit Geräte-Emulation. Für die Bilder wurde nur die Scrollleiste ausgeblendet; `app-plan-uebersicht.webp` ist ein Ausschnitt der vollen Planansicht, alles andere ist unbeschnitten. Quellen liegen als PNG, die Entwürfe laden die WebP-Fassung.

| Datei (WebP/PNG) | Ansicht | Daten im Bild | Hinweise |
|---|---|---|---|
| `img/app-trainingsplan.webp` | Trainingsplan, Block 1 aufgeklappt, Ausschnitt mit Skizze | Einheit „Dribbling-Schwerpunkt U11 mit Spielformen“ (75 Min., U11, Dribbling, 12 Personen); Block „Vier Farben, vier Wege“, Einstieg 12 Min., Fläche 20 × 20 m, Material 8 Bälle und 8 Hütchen, Aufbau, Ablauf, Feldskizze | Keine Personennamen. Hero in A und B. |
| `img/app-plan-uebersicht.webp` | Ausschnitt aus `app-trainingsplan-kopf.png`: Prüfstatus und Plankopf | dieselbe Einheit; Prüfstatus für U11 (Zeiten, Personen, Altersregeln ok, Hinweise zu Nettospielzeit, Progression, Torwart, Puffer, Qualität) | Beschnitt unterhalb der Zeile „KI-Generierungen“, damit keine Kontingentangabe als Produktaussage auf der Startseite steht. `app-trainingsplan-kopf.png` (volle Ansicht) liegt als Reserve bei, wird in den Entwürfen nicht verwendet. |
| `img/app-uebungen.webp` | Übungsbibliothek, Liste mit Suche und Filtern | Filter „Alle Schwerpunkte“, „Alle Altersbereiche“, Zähler „301 von 301 Übungen“, erste Karte | Zähler zeigt 301, weil neben den 300 Grundstock-Übungen ein eigener Eintrag (aus einem Plan) existiert. Keine Personennamen. Thumbnail in A. |
| `img/app-uebung-detail.webp` | Übungsdetail als Dialog | „Staffel-Sprint“ (tk-300), Schnelligkeit, 11–16 Jahre, 4–12 Personen, ca. 12 Min., 30 × 20 m, Aufbau, Ablauf, Feldskizze, Coachingpunkte | Keine Personennamen. Thumbnail in B. |
| `img/app-termine.webp` | Termine, Listenansicht | „25 anstehend“, 29. Dez. Spiel „testspiel“, 29. und 31. Dez. Training, Zu-/Absage-Knöpfe, „0 zu · 2 offen“ | Testdaten; keine Personennamen. Thumbnail in A. |
| `img/app-trainingsplan-kopf.png` / `.webp` | volle Planansicht mit Kopf, Prüfstatus und Kontingentzeile | wie oben | Reserve, nicht in den Entwürfen. |

Nicht verwendet: **Aufstellung und Taktikboard**. Das Testkonto hatte kein Board („Noch kein Brett gespeichert“); die einzige Aufstellung ist mit dem Kontonamen beschriftet. Eine eigene Anlage per Emulation war nicht zuverlässig (die App setzte Objekte im mobilen Hochformat verschoben ab), deshalb gibt es bewusst kein Board-Bild statt eines gestellten. Kaderlisten mit Namen wurden nicht aufgenommen. In den Entwürfen zeigt nur die Verein-Sektion das vorhandene Platzfoto `auth-hero-photo.webp` aus `public/images/`, keinen Screenshot mit Personen.

## 5. Geprüfte Punkte

- **Kontrast:** Alle Textknoten beider Entwürfe bei 1280 px per Skript gegen den tatsächlichen Hintergrund geprüft; kein Wert unter 4,5:1 (große Überschriften ≥ 3:1). Stichproben: `#58685e` auf `#f1f3ee` 5,28:1, `#58685e` auf `#ffffff` 5,90:1, `#c6f24e` auf `#0b2a1c` 11,9:1, `#b9cbbf` auf `#0b2a1c` 9,07:1, `#0c2416` auf `#c6f24e` 12,67:1, `#ffffff` auf `#0f3b26` 12,55:1. Rahmen und Linien sind dekorativ und bewusst unter 3:1.
- **Fokus:** Tastaturreihenfolge geprüft (Skip-Link → Logo → vier Abschnittslinks, …). Sichtbarer 3-px-Rahmen mit 3 px Abstand: `#0f3b26` auf hell (A), `#c6f24e` auf dunkel (B), dunkel auf den Limettenbändern. Der Skip-Link „Zum Inhalt springen“ erscheint beim Fokus oben links.
- **Touch-Ziele:** Buttons, Anmelden-Links, Abschnitts- und Fußzeilenlinks sowie `summary`-Zeilen sind per Skript bei 320, 360, 390, 768, 1024 und 1280 px geprüft; alle ≥ 44 px hoch. Inline-Textlinks in FAQ-Antworten sind Ausnahmen nach WCAG 2.5.8.
- **Breiten:** `scrollWidth == innerWidth` bei 320, 360, 390, 768, 1024 und 1280 px in beiden Entwürfen, kein horizontales Scrollen der Seite. Im Entwurf B scrollt auf schmalen Breiten nur das Faktenband innerhalb seiner Zeile.
- **Details:** Häufige Fragen sind native `<details>`/`<summary>`, die erste ist offen; ohne JavaScript bedienbar. Kein externes Skript, kein Tracking, keine externen Schriften (Barlow/Barlow Condensed als lokale woff2 aus `node_modules/@fontsource/...`, nach `fonts/` kopiert), keine externen Bilder.
- **Bewegung:** Nur sanftes Scrollen zu den Ankern; unter `prefers-reduced-motion: reduce` aus, ebenso die Übergänge der FAQ-Symbole.
- **Semantik:** je ein `h1`, Abschnitte mit `aria-labelledby`, Sprungnavigation mit `aria-label`, Bilder mit Alternativtext (Hero-Foto in B dekorativ), `lang="de"`.

## 6. Empfehlung

Für die Startseite unter `www.taktelio.app` empfehle ich **Richtung A**: Sie bleibt bei der hellen Papieroptik der App und der Hilfe-Seiten, die echten Screenshots stehen durch die Telefonrahmen auf ruhigem Grund klar im Vordergrund, und die Seite wirkt auch in Anschreiben und Vereinskontext seriös. **Richtung B** ist die stärkere Wahl, falls die Startseite zuerst für Social Media und Flyer gedacht ist: Das Platzfoto, die großen Versalien und das Limettenband fallen mehr auf, kosten aber mehr Aufmerksamkeit und laden das Foto auch auf dem Handy mit. Beide Richtungen lassen sich im Detail weiterführen, ohne die Inhalte zu ändern.

## 7. Offene Punkte

1. **Impressum:** Angaben fehlen; in beiden Entwürfen steht der Link auf `/impressum` und ein sichtbarer Platzhalter-Hinweis in der Fußzeile. Vor Veröffentlichung ersetzen.
2. **Pfade im Screenshot:** Die Aufnahmen stammen von der aktuellen App unter `/`; nach dem Umzug auf `/app` sollten die Bilder neu aufgenommen werden. Der App-Kopf erscheint in den Telefonrahmen mehrfach (jede Aufnahme bringt ihre eigene Navigation mit); für die spätere Seite lohnt ein Satz ohne Kopfzeile oder mit ruhigerer Statusleiste.
3. **Zähler „301 von 301“:** Der Bibliotheks-Screenshot zeigt 301, weil eine eigene Übung dazukommt; der Text nennt 300 selbst geschriebene Übungen. Für die Veröffentlichung einen Screenshot mit Filter oder ohne eigenen Eintrag wählen.
4. **Kontingentzeile:** Die volle Planansicht zeigt „7 bzw. 8 von 30 KI-Generierungen – neues Kontingent ab 1.1.2027“. Der Entwurf blendet sie durch den Beschnitt aus; die Freigabe entscheidet, ob sie auf der Startseite sichtbar sein darf.
5. **Taktikboard:** Es fehlt ein brauchbares Board-Bild ohne Namen (siehe Abschnitt 4). Sobald das Testkonto ein Board ohne Personenbezug enthält, kann es in beiden Entwürfen an die Stelle des jeweiligen Thumbnails oder zusätzlich in die Taktik-Zeile.
6. **Kleinere Screenshot-Details:** Im Trainingsplan steht „12 Spieler der U11“ (alte Bezeichnung), die Kopfzeile der App zeigt „Senioren2“ als Mannschaft; beides ist Testdatenbestand und nicht redaktionell bereinigt.
7. **Umsetzung:** Beide Dateien sind Vorlagen mit Inline-CSS. Für die spätere statische Seite unter `website/` müssen sie in `index.html`, `style.css` und die vorgesehenen `img/`-/`fonts/`-Ordner überführt werden (Tokens in `:root` sind identisch mit `src/index.css`). Auf beiden Entwürfen liegt bewusst kein Skript; die Navigation ist ein reiner Anker-Sprung, ein mobiles Menü ist dadurch nicht nötig.
8. **Bilddateien:** `img/` enthält neben den WebP-Fassungen die PNG-Quellen (780 × 1688 px; `app-plan-uebersicht.webp` gibt es nur als Ausschnitt). Vor dem Commit entscheiden, ob die PNG-Quellen im Repo bleiben sollen; für die Seite genügen die WebP-Dateien (zusammen rund 340 kB).
