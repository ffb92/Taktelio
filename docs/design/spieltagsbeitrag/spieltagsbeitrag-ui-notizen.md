# Spieltagsbeitrag: UI-Notizen für die Entwicklung

Stand: 18.12.2026 · Aufgabe: t_6ca35280 · Grundlage: `docs/spieltagsbeitrag-spezifikation.md` (t_157e812c)
Mockups: `mockup-a-mobil.html`, `mockup-b-zustaende.html`, `mockup-c-desktop.html` (jeweils auch als PNG). Jede HTML-Datei läuft allein im Browser, Schriften und Markenbilder sind eingebettet.

Die Mockups sind statische Entwürfe, keine Implementierung. Alle Farben und Schriften stammen aus `src/index.css`; es kommt keine neue Farbe dazu. Vereinsdaten aus t_0b189ead lagen bei Erstellung noch nicht vor – verwendet werden die Vorgaben der Spezifikation (§2.4: `SC 27`, Hashtags).

## 1. Ablauf und Layout

| Bereich | Verhalten |
|---|---|
| < 640 px | Zwei Schritte: (1) „Spieltagsbeitrag“ mit Anlass und Feldern, Button „Vorschau anzeigen“; (2) „Textvorschau“ mit Zurück-Button „Angaben“. Der Schritt liegt im lokalen State, keine Route. |
| 640–1023 px | Eine Spalte: Formular oben, Vorschau darunter. Beides gleichzeitig sichtbar, kein Schrittwechsel, kein „Vorschau anzeigen“-Button. |
| ≥ 1024 px | Zwei Spalten im vorhandenen AppShell: Sidebar 264 px (unverändert), Formular 400 px, Vorschau `1fr`, Gap 24 px. Vorschau-Spalte `position: sticky; top: 18px`. Kein Schrittwechsel; die Schritte 1/2 stehen als Orientierung im Kopf. |

Fokusführung: „Vorschau anzeigen“ setzt Schritt 2, scrollt nach oben und setzt den Fokus auf die Überschrift „Textvorschau“ (`tabindex="-1"`). „Angaben“ zurück: Fokus auf das erste fehlende Pflichtfeld, sonst auf das zuletzt bearbeitete Feld.

„Vorschau anzeigen“ ist immer aktiv – auch bei leeren Pflichtfeldern. Die Spezifikation (§6.1) erlaubt die Vorschau mit Markern; die Lücke wird erst in Schritt 2 erklärt, nicht durch eine rote Wand in Schritt 1.

## 2. Abstände (Mobile 360 px)

Viewport 360 × 740, Seitenrand 16 px links/rechts → Inhalt 328 px. Raster: 2, 6, 8, 10, 12, 14, 16, 24 px.

| Element | Wert |
|---|---|
| App-Kopf | Padding 13 / 16 / 9 px; Eyebrow 11 px; Titel 27 px, `line-height 1.04` |
| Kopf → Inhalt | Padding oben 6 px, unten 14 px; Abstand der Gruppen 14 px |
| Anlass-Chips | 2 Spalten, Gap 8 px, Höhe 48 px, Radius 10 px; „Vereinsfest“ über beide Spalten |
| Feld | Label 14/600, Abstand zum Input 6 px; Input 48 px hoch, Radius 10 px, Padding 12 px (mit Icon rechts 40 px) |
| Datum / Uhrzeit | Zwei Spalten, Gap 10 px (jeweils 159 px) |
| „Mehr Angaben“ | 48 px hoch, Abstand nach oben 14 px, darunter 10 px zur Pflicht-Notiz |
| Optionale Felder | gleicher Feldstil, Gap 14 px |
| Untere Leiste | Padding 10 / 16 px, Gap 8 px; Button 52 px hoch, Radius 10 px |
| Zeile über Button (Hinweis) | `margin-bottom: 0`, Gap 8 px zur Leiste |
| Bottom-Navigation | bleibt wie in `AppShell.jsx` (dunkel, ca. 60 px + `env(safe-area-inset-bottom)`) |
| Vorschau-Karte | Radius 14 px, Text-Padding 14 px, `line-height 1.55` (24,8 px) |
| Fußzeile der Karte | min. 48 px, Padding links 14 / rechts 4 px; Zähler 12 px; „Vorschlag neu erzeugen“ 40 px hoch, Padding 0 10 px |
| Prüfhinweis | Abstand 12 px zur Karte, Icon 16 px, Gap 7 px, Schrift 13 px |
| „Kopiert“ / Hinweiszeile | feste Buttonbreite (100 %), damit kein Layoutsprung entsteht |

Sticky-Verhalten: Die Leiste mit „Text kopieren“ klebt über der Bottom-Navigation: `position: sticky; bottom: calc(var(--bottom-nav-h) + env(safe-area-inset-bottom));` – `--bottom-nav-h` kommt aus dem AppShell (ca. 60 px mobil, in Step 2 ggf. 0, siehe §7). Die Leiste hat weißen Grund, obere Kante `1px solid var(--border)` und Schatten `0 -10px 18px -16px rgba(8,38,26,.45)`.

## 3. Farben (alle aus `src/index.css`)

| Rolle | Token / Hex | Kontrast |
|---|---|---|
| Grundfläche | `--background` #f1f3ee | Text #14251b 14,35:1 |
| Karte, Leisten | `--card` #ffffff | Text 16,03:1 |
| Primär-Button, Auswahl-Chip | `--primary` #0f3b26, Text #fff | 12,55:1 |
| Bestätigung „Kopiert“, Hinweis „Vorschlag neu erzeugt“ | `--brand-lime` #c6f24e, Text `--brand-deep` #08261a | 12,45:1 |
| Sekundärfläche, gesperrter Button | `--secondary` #e4ebe1 | Text #4f5f54 5,58:1 |
| Rahmen Karte / Trenner | `--border` #d6ded3 | dekorativ |
| Rahmen Eingaben, Chips, Umschalter | `--input` #7a8b75 | 3,63:1 auf Weiß, 3,25:1 auf #f1f3ee |
| Platzhaltertext | #647568 | 4,90:1 auf Weiß |
| Sekundärtext (Zähler, „Text direkt im Feld bearbeiten.“) | `--muted-foreground` #58685e | 5,90:1 auf Weiß, 5,28:1 auf #f1f3ee |
| Prüfhinweis | #4a5d50 | 6,32:1 auf #f1f3ee |
| Fehlende Pflichtfelder: Text, Icon | #9a2216 | 8,03:1 auf Weiß |
| Pflichtfeld-Marker im Text | Text #9a2216 auf #fbece9, Rahmen unten 1px dashed #c9483a | 6,99:1 |
| Pflicht-Sternchen | `--destructive` #b42318 | 6,57:1 auf Weiß |
| Längenwarnung > 2.200 Zeichen | Text #8a5200 auf #fdf3e1 | 5,80:1 |
| Fokusring | `--primary` #0f3b26, 3 px bei Feldern (`rgba(15,59,38,.18)`), 2 px Outline an Buttons | – |

Zwei neue Abstufungen nur für Zustände: `#fbece9` (Marker-Fläche) und `#fdf3e1` (Warnfläche). Keine Änderung an bestehenden Tokens.

## 4. Typografie

| Rolle | Familie | Größe / Gewicht |
|---|---|---|
| Seitentitel mobil / Desktop | Barlow Condensed | 27 px / 32 px, 600, `letter-spacing .008em` |
| Kartentitel, Rahmenüberschriften | Barlow Condensed | 18–24 px, 600 |
| Feldlabel | Barlow | 14 px, 600 |
| Eingabe, Vorschautext | Barlow | **16 px**, 500 bzw. 400; Vorschau `line-height 1.55` mobil, 1.6 Desktop |
| Fließtext Hinweise | Barlow | 13–14 px |
| Zähler, Mikrotexte | Barlow | 12–13 px, `font-variant-numeric: tabular-nums` |
| Eyebrow / Rahmen-Tags | Barlow / Mono | 11 px, 600, Tracking .12–.16em, uppercase |

16 px in allen Eingaben und im Textfeld sind Pflicht: darunter zoomt iOS Safari beim Fokussieren. Die Vorschau bekommt keine schmalere Schrift – bei 360 px ergeben sich rund 38–42 Zeichen je Zeile.

## 5. Komponenten und Zustände

| Zustand | Darstellung | Verhalten |
|---|---|---|
| 1 Start (A1) | Anlass „Spielankündigung“ gewählt, alle Pflichtfelder leer, Datum mit heute vorbelegt, „Mehr Angaben (3)“ zu | „Vorschau anzeigen“ aktiv |
| 2 Pflichtfelder fehlen (B1) | Marker im Text `[Gegner fehlt]`, `[Uhrzeit fehlt]` als hellrote Lücke mit gestrichelter Unterkante; Zeile über dem Button „Bitte ergänzen: Gegner, Uhrzeit“ mit Warndreieck; Button gesperrt | Kein roter Feldrahmen, keine weitere Fehlermeldung. Zähler zählt den sichtbaren Text mit Markern. |
| 3 Generierung läuft (B2) | Skeleton mit Zeile „Vorschlag wird erzeugt …“, Balken, Zähler-Platzhalter; `aria-busy="true"` | Nur Fallback ab 150 ms. Laut Spezifikation §6.1 erscheint die Vorschau sonst in unter 100 ms ohne Ladeanzeige – nicht künstlich verzögern. Währenddessen Kopieren gesperrt. |
| 4 Text vorhanden (A3, B4) | Vorschau gefüllt, Zähler z. B. „484 Zeichen“, „Vorschlag neu erzeugen“ in der Fußzeile | „Text kopieren“ aktiv |
| 5 Kopiert (B3) | Button wechselt auf Limette, Haken + „Kopiert“; Dauer ca. 2.000 ms | `aria-live="polite"` meldet „Text kopiert“; danach zurück auf Dunkelgrün. Erneuter Klick während der Bestätigung kopiert erneut und startet den Timer neu. |
| 6 Neu erzeugt (B6) | Hinweis-Chip „Vorschlag neu erzeugt“ (Limette) über der Karte | Erscheint, wenn nach manueller Änderung ein Feld, Anlass oder Vorlage geändert wird; ein einmaliger Hinweis. Vorschlag: 4 s sichtbar oder bis zum nächsten Tippen. „Vorschlag neu erzeugen“ ersetzt die Handänderung jederzeit und zeigt denselben Hinweis. |
| 7 Bildvorlagen-Schalter (B7) | Gestrichelter Kasten unter der Vorschaukarte, über dem Prüfhinweis: Icon, „Bildvorlage hinzufügen“, Unterzeile, Schalter (aus) | Nur Skizze. Nicht bauen, bis der Trainer-Test (t_ebfeeac8) „Text plus Bild“ ergibt. Der Platz ist reserviert. |
| 8a Länge < 400 (B) | Zähler ergänzt „· Kürzer als 400 Zeichen“ in Grau | Nur Hinweis, Kopieren bleibt möglich. |
| 8b Länge > 2.200 (B) | Zähler in Ocker: „2.284 Zeichen · Über dem Instagram-Limit (2.200 Zeichen)“ | Nur Warnung, Kopieren bleibt möglich. |
| 9 Kopieren fehlgeschlagen (B) | Zeile über dem Button: „Kopieren hat nicht geklappt. Der Text ist markiert – bitte manuell kopieren.“, `role="alert"` | Erst wenn Clipboard-API **und** `execCommand('copy')` scheitern. Text bleibt im Feld markiert, Button bleibt aktiv. |
| Manuell bearbeitet | Kein eigener Rahmen | Zähler folgt dem sichtbaren Text; „Vorschlag neu erzeugen“ ist der Ausweg zurück. |

Weitere Bausteine:

- **Anlass-Auswahl:** 2-spaltiges Raster, 5 Chips, ausgewählt = dunkelgrün gefüllt, weißer Text. Umsetzung als `fieldset` + `legend` „Anlass“ mit echten Radio-Inputs (Tastatur: Pfeiltasten) oder als `radiogroup` mit `aria-checked`. Vorbelegung „Spielankündigung“.
- **Vorlagen-Umschalter:** nur bei „Spielankündigung“ („Standard“ / „Kurz“) und „Spielrückblick“ („Standard“ / „Spielbericht“). Container 44 px hoch, Padding 3 px, Radius 9 px, Grund `--secondary`; aktive Hälfte weiß mit leichtem Schatten. Umschalten erzeugt sofort neu.
- **„Mehr Angaben“:** 48 px hoher Button, gestrichelter Rahmen, Label „Mehr Angaben“ + Zähler-Chip „3“, Chevron rechts. Offen: Label „Weniger Angaben“, Chevron gedreht, Felder Wettbewerb / Staffel, Spielstätte, Kurze Besonderheit.
- **Vorschau:** ein `<textarea>` (kein `contenteditable`), sichtbar als Fließtext in der Karte: Rahmen 0, Hintergrund transparent, Padding 14 px, `resize: none`, Schrifteinstellungen wie oben. Auto-Höhe über `field-sizing: content` (Chrome 123+) mit JS-Fallback (`scrollHeight`) oder `rows="6"` als Notlösung. `aria-describedby` auf Bearbeitungshinweis und Prüfhinweis.
- **Zeichenzähler:** `<output>` in der Fußzeile, zählt `textarea.value.length` inklusive Leerzeichen und Zeilenumbrüchen, `aria-live="off"` (nicht bei jedem Tastendruck vorlesen).
- **„Vorschlag neu erzeugen“:** Textbutton mit Refresh-Icon, 40 px hoch (Trefferfläche mit Padding auf 44 px erweitern), Farbe `--primary`.
- **Prüfhinweis:** „Vor dem Posten durch den Trainer prüfen.“ mit Info-Icon, 13 px, ruhig und immer sichtbar, direkt über der Aktionsleiste.

## 6. Button- und Kopierverhalten

1. **„Vorschau anzeigen“** (nur < 640 px): Schritt 2, Fokus auf „Textvorschau“. Kein Serveraufruf, keine Validierungssperre.
2. **„Angaben“** (Zurück, nur < 640 px): Schritt 1, Fokus auf erstes fehlendes Pflichtfeld; Eingaben bleiben erhalten.
3. **„Text kopieren“:** kopiert `textarea.value` – also exakt den sichtbaren Text inklusive Zeilenumbrüchen und Hashtags, nie die Marker. Ablauf:
   - `navigator.clipboard.writeText(text)`; Erfolg → Button 2.000 ms auf „Kopiert“ (Limette), live-Region meldet „Text kopiert“, danach zurück.
   - Fehler oder API nicht verfügbar → `textarea.focus(); textarea.select(); document.execCommand('copy')`; `true` → gleiche Bestätigung.
   - `false` oder Ausnahme → Fehlerzeile aus Zustand 9, Auswahl stehen lassen, `role="alert"`.
4. **Gesperrt bei fehlenden Pflichtfeldern:** Empfehlung `aria-disabled="true"` statt `disabled`, damit der Button per Tastatur erreichbar bleibt und `aria-describedby` auf die Hinweiszeile „Bitte ergänzen: …“ zeigt; Klick wird ignoriert. Optik wie Zustand B1 (Sekundärfläche, Rahmen #cfd9cc, Text #4f5f54). Falls doch `disabled`: Hinweiszeile als `role="status"` ausgeben.
5. **Kein Layoutsprung:** Button bleibt 100 % breit (mobil) bzw. min. 220 px (Desktop), Beschriftungen „Text kopieren“ / „Kopiert“ werden zentriert.
6. **Regeneration:** Jede Änderung an Feld, Anlass oder Vorlage erzeugt den Vorschlag neu und ersetzt Handänderungen; der Hinweis „Vorschlag neu erzeugt“ erscheint einmalig, `aria-live="polite"`. „Vorschlag neu erzeugen“ tut dasselbe manuell.
7. **Tastatur:** Enter in Feldern löst kein Absenden aus (kein `<form>`-Submit, kein Neuladen).

## 7. Rücksprache mit der Entwicklung (offene Punkte)

1. **Höhe der Bottom-Navigation:** Die Kopierleiste braucht den Nav-Abstand als Variable (z. B. `--bottom-nav-h: 60px` in `AppShell.jsx`). Auf sehr niedrigen Geräten (iPhone SE, 568 px Höhe) bleibt zwischen Vorschau und Leiste wenig Platz. Alternative, falls das zu eng wird: In Schritt 2 die Bottom-Navigation ausblenden (Fokus-Modus, `bottom: env(safe-area-inset-bottom)`), Zurück führt über „Angaben“. Bitte entscheiden, wenn der erste Prototyp auf dem Gerät steht.
2. **Datums- und Uhrzeitfeld:** Im Mock steht die Chrome-/Android-Darstellung („20.12.2026“, „15:30“). Mobile Safari zeigt native Datums- und Zeitfelder anders (z. B. „20. Dez. 2026“). Kein Freitext-Parsing (Spezifikation §2.1), keine eigene Pickerlösung. Bitte bestätigen, dass die native Darstellung so akzeptiert wird.
3. **„Kurze Besonderheit“:** laut Spezifikation einzeilig, maximal 140 Zeichen. Im Mock ein `<input>`; lange Werte scrollen horizontal statt umzubrechen. Alternativ ein `<textarea rows="1">` mit fester Höhe. Bitte eine Variante festlegen.
4. **Fehlender Ladezustand laut Spezifikation:** Zustand 3 ist nur Fallback ab 150 ms. Bitte nicht mit `setTimeout` einbauen, damit die 100-ms-Vorgabe aus §6.1 nicht verwässert wird.
5. **`aria-disabled` statt `disabled`** beim Kopieren-Button: prüfen, ob das mit den vorhandenen Button-Styles (shadcn) ohne Extra-Aufwand geht.
6. **Dauer des Hinweises „Vorschlag neu erzeugt“:** Vorschlag 4 s oder bis zum nächsten Tastendruck; Spezifikation nennt keine Dauer.
7. **Vereinsdaten aus t_0b189ead:** Stand bei Abgabe noch offen. Die UI verwendet nur Konfigurationswerte (Vereinsname, Hashtags) aus der Spezifikation §2.4; Vereinsfarben oder ein Vereinslogo ändern die Oberfläche nicht, weil alle Farben aus `src/index.css` kommen. Anderslautende Vorgaben bitte an der Design-Aufgabe melden, nicht in der UI hart kodieren.
8. **Bildvorlage:** Platz reserviert (Zustand B7). Die Umsetzung wartet auf das Ergebnis des Trainer-Tests.

## 8. Barrierefreiheit

- Kontraste siehe §3; kleinste Schrift 11 px nur für Eyebrows und Navigationslabels, Fließtext und Eingaben 13 px und größer.
- Trefferflächen: Chips, Inputs, „Mehr Angaben“ 48 px; Primär-Buttons 52 px mobil, 48 px Desktop; kleine Textbuttons („Vorschlag neu erzeugen“) 40 px hoch, Trefferfläche auf 44 px erweitern.
- Sichtbarer Fokus: 2 px Outline `--primary`, Offset 2 px; Felder zusätzlich 3 px Ring.
- Statusmeldungen laufen über eine live-Region (`role="status"`, `aria-live="polite"`); Fehler über `role="alert"`. Der Zeichenzähler selbst bleibt stumm.
- Marker sind Text, keine Farbe allein: eckige Klammern + „fehlt“ + gestrichelte Unterkante. Die Hinweiszeile nennt die fehlenden Felder im Klartext.
- `prefers-reduced-motion`: Pulsieren der Skeleton-Balken und Drehen des Spinners aus.
- Safe Areas: `viewport-fit=cover` ist in `index.html` gesetzt; Leiste und Navigation mit `env(safe-area-inset-bottom)`.

## 9. Mikrotexte

| Stelle | Text |
|---|---|
| Eyebrow oben | Social Media |
| Seitentitel Schritt 1 | Spieltagsbeitrag |
| Schrittanzeige | Schritt 1 von 2 · Schritt 2 von 2 |
| Seitentitel Schritt 2 | Textvorschau |
| Zurück | Angaben |
| Gruppenlabel | Anlass |
| Anlass-Optionen | Spielankündigung, Spielrückblick, Spielabsage, Turnier, Vereinsfest |
| Feldlabels | Mannschaft, Gegner, Datum, Uhrzeit, Wettbewerb / Staffel, Spielstätte, Kurze Besonderheit |
| Platzhalter | z. B. C-Jugend · z. B. SV Musterbach · HH:MM · z. B. Kreispokal, Achtelfinale · z. B. Kunstrasenplatz am Musterweg, Bergisch Gladbach · 1–2 Sätze, z. B. „Das Hinspiel gewannen wir mit 2:1.“ |
| Pflicht-Hinweis | Mit * markierte Felder sind Pflicht. Freitextfelder sind optional. |
| Optionalfelder-Schalter | Mehr Angaben (3) · Weniger Angaben (3) |
| Schritt 1, Primärbutton | Vorschau anzeigen |
| Vorlagenlabel | Standard · Kurz · Spielbericht |
| Bearbeitungshinweis | Text direkt im Feld bearbeiten. |
| Zähler | 484 Zeichen · 312 Zeichen · Kürzer als 400 Zeichen · Über dem Instagram-Limit (2.200 Zeichen) |
| Regeneration | Vorschlag neu erzeugen |
| Regenerationshinweis | Vorschlag neu erzeugt |
| Prüfhinweis | Vor dem Posten durch den Trainer prüfen. |
| Kopieren | Text kopieren |
| Bestätigung | Kopiert |
| Fehlende Pflichtfelder | Bitte ergänzen: Gegner, Uhrzeit |
| Marker im Text | [Gegner fehlt] · [Uhrzeit fehlt] · [Datum fehlt] · [Tore SC 27 fehlt] (Muster aus Spezifikation §4.2) |
| Kopierfehler | Kopieren hat nicht geklappt. Der Text ist markiert – bitte manuell kopieren. |
| Ladezeit-Fallback | Vorschlag wird erzeugt … |
| Bildvorlagen-Skizze | Bildvorlage hinzufügen · Text mit einer einfachen Vereinsgrafik ergänzen |
| Desktop-Untertitel | Anlass wählen, Angaben ergänzen, Text prüfen und kopieren. Der Vorschlag entsteht auf diesem Gerät. |

## 10. Dateien

| Datei | Inhalt |
|---|---|
| `mockup-a-mobil.html` / `.png` | Ablauf mobil 360 px: Schritt 1 leer, Schritt 1 ausgefüllt mit offenem „Mehr Angaben“, Schritt 2 mit Text (Spielankündigung, 484 Zeichen) |
| `mockup-b-zustaende.html` / `.png` | Zustände 2–9: Pflichtfelder fehlen, Laden (Fallback), Text vorhanden (Rückblick, 453 Zeichen), Kopiert, neu erzeugt, Bildvorlagen-Skizze, Zähler-Grenzen, Kopierfehler |
| `mockup-c-desktop.html` / `.png` | Desktop 1280 × 820 im AppShell-Raster |
| `spieltagsbeitrag-ui-notizen.md` | diese Notizen |
| `mockup_css.py` | Build-Quelle der drei HTML-Dateien (Tokens, Bausteine, Textlängen-Assertions) |

Beispieldaten und Zeichenzahlen sind gegen die Spezifikation geprüft: Spielankündigung Standard 484, Spielrückblick Standard 453, Marker-Fall 346 Zeichen.
