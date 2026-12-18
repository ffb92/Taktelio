# Prüfbericht: Fachliche Stichprobe der Übungen

Katalogversion `fa772cef` · Stand 2026-12-18 · Grundlage: [Regelprüfung](katalog-regelpruefung.md) und [Stichprobe](katalog-stichprobe.json) (Seed 20261218, 12 Übungen je Altersgruppe)

## 1. Kurzfassung

- Geprüft wurden **64 verschiedene Übungen** in **72 Prüfplätzen** (je Altersgruppe 12; 7 Übungen liegen in mehr als einer Altersgruppe).
- **33 Übungen können als „fachlich geprüft“ markiert werden**, **31 müssen überarbeitet werden** (49 % der Prüfplätze).
- Häufigste Mängel: Tor fehlt im Material – 15, Feldgröße zu groß – 9, Spielerzahl passt nicht zum Aufbau – 9, Material widerspricht dem Aufbau – 4; je einmal: Dauer außerhalb des Zeitkorridors, Zu komplex für die Altersgruppe, Zu viele Spieler für die Feldfläche.
- Die automatische Regelprüfung hat in der Stichprobe nur 13 Übungen erfasst. Bei 18 der 31 beanstandeten Übungen schlägt sie nicht an: Ihre Regeln decken die häufigsten Fehler (Spielerzahl, Feldgröße, fehlende Tore) nicht ab.
- **Empfehlung:** die 33 Übungen aus Abschnitt 4.1 jetzt markieren, die 31 aus 4.2 überarbeiten und danach erneut prüfen. Die übrigen 236 Übungen bleiben ungeprüft und unmarkiert; sie sind weiter nutzbar.

## 2. Was und wie geprüft wurde

Grundlage ist die Stichprobe der Regelprüfung: je Altersgruppe 12 Übungen, deterministisch gezogen (Seed 20261218). Jede Übung wurde vollständig gelesen (Aufbau, Ablauf, Coaching, leichtere/schwere Variante, Material, Feldgröße, Spielerzahl, Dauer) und auf fünf Punkte beurteilt:

1. Feldgröße: passt sie zur Übungsform und zur Spielerzahl?
2. Spielerzahl: lässt sich der beschriebene Aufbau mit der angegebenen Zahl besetzen?
3. Zeit: liegt die Dauer im Korridor der Altersgruppe und Phase?
4. Material: nennt es alles, was Aufbau und Thema verlangen (Bälle, Tore, Leibchen, Hütchen)?
5. Sinnhaftigkeit: ist der Inhalt für die Altersgruppe angemessen und mit einer Gruppe dieser Größe durchführbar?

Ein Mangel wird als „überarbeiten“ gewertet, sobald er einem Trainer am Platz auffallen oder die Übung scheitern lassen würde. Reine Formulierungsfragen zählen nicht dazu (siehe Abschnitt 3.4). Die vollständige Bewertung je Übung steht in `docs/katalog-fachpruefung.json`.

## 3. Ergebnis

### 3.1 Je Altersgruppe

| Altersgruppe | Geprüft | Markierbar | Zu überarbeiten | Häufigste Problemarten |
|---|---:|---:|---:|---|
| U9 | 12 | 9 | 3 | Tor fehlt im Material (2), Zu komplex für die Altersgruppe (1), Dauer außerhalb des Zeitkorridors (1), Spielerzahl passt nicht zum Aufbau (1) |
| U11 | 12 | 7 | 5 | Tor fehlt im Material (3), Material widerspricht dem Aufbau (1), Spielerzahl passt nicht zum Aufbau (1) |
| U13 | 12 | 8 | 4 | Material widerspricht dem Aufbau (2), Tor fehlt im Material (2), Zu viele Spieler für die Feldfläche (1), Spielerzahl passt nicht zum Aufbau (1) |
| U15 | 12 | 2 | 10 | Tor fehlt im Material (5), Feldgröße zu groß (4), Spielerzahl passt nicht zum Aufbau (3) |
| U17 / U19 | 12 | 6 | 6 | Feldgröße zu groß (4), Tor fehlt im Material (2), Material widerspricht dem Aufbau (1) |
| Senioren | 12 | 5 | 7 | Spielerzahl passt nicht zum Aufbau (4), Feldgröße zu groß (2), Tor fehlt im Material (2), Material widerspricht dem Aufbau (1) |
| **Summe (Prüfplätze)** | **72** | **37** | **35** |  |

Die Summenzeile zählt Prüfplätze, nicht verschiedene Übungen: 7 Übungen wurden in mehr als einer Altersgruppe geprüft (dieselbe Übung, dasselbe Ergebnis). Insgesamt: 64 verschiedene Übungen, davon 33 markierbar und 31 zu überarbeiten. Die Spalten „Markierbar“ und „Zu überarbeiten“ addieren sich deshalb je nach Altersgruppe unterschiedlich auf die 33 bzw. 31 Übungen.

### 3.2 Problemarten

| Problemart | Übungen | Was gemeint ist |
|---|---:|---|
| Spielerzahl passt nicht zum Aufbau | 9 | Der Aufbau verlangt mehr Spieler, als angegeben sind (z. B. „9 gegen 9“ bei 6–10 Spielern oder zwei Wettkampfgruppen bei einer Gruppe von 5–6). |
| Tor fehlt im Material | 15 | Aufbau oder Thema setzt Tore, Mini-Tore oder Torhüter voraus, das Material nennt aber keines. |
| Feldgröße zu groß | 9 | Die Feldangabe ist für die Übungsform unverhältnismäßig groß (mehr als 300 m² je Spieler bei Kleingruppen-Übungen wie 1 gegen 1, 2 gegen 1 oder Hütchentoren). |
| Material widerspricht dem Aufbau | 4 | Der Aufbau verlangt etwas anderes als das Material nennt (z. B. „jeder mit Ball“ bei „1 Ball pro Paar“, zwölf Hütchen bei acht angegebenen). |
| Dauer außerhalb des Zeitkorridors | 1 | Die Übungsdauer liegt außerhalb des Korridors der Altersgruppe und Phase (Befund der Regelprüfung). |
| Zu viele Spieler für die Feldfläche | 1 | Die Feldfläche reicht bei der angegebenen Spielerzahl nicht aus (Befund der Regelprüfung). |
| Zu komplex für die Altersgruppe | 1 | Inhalt und Laufwege überfordern die jüngste angegebene Altersgruppe (z. B. Flanken und gestaffelte Laufwege in den Strafraum bei U9). |

Mehrere Merkmale können bei derselben Übung auftreten (z. B. Spielform mit zu wenigen Spielern und fehlendem Tor); die Spalten zählen Übungen, nicht Einzelbefunde.

### 3.3 Regelprüfung und Sichtprüfung im Vergleich

Die Regelprüfung über alle 300 Übungen meldet 147 Verstöße in 62 Übungen. In der Stichprobe trifft sie 13 Übungen. Die Sichtprüfung beanstandet 31; 18 davon waren für die Regeln unauffällig, weil diese nur Materialnachweise (Ball, Tor), Dauer und Feldkapazität aus Rechteckangaben prüfen – nicht aber, ob „9 gegen 9“ mit 6–10 Spielern besetzt werden kann oder ob ein 1 gegen 1 auf 60 × 39 m angesetzt ist.

Die Zahlen der Regelprüfung sind deshalb eine Untergrenze. Ein Lauf über alle 300 Übungen würde nach dem Muster der Stichprobe deutlich mehr beanstandete Übungen zeigen.

### 3.4 Durchgängiger Textbaustein beim Material

In 51 der 64 Stichproben-Übungen (im ganzen Katalog in 260 von 300) steht wörtlich „1 Ball pro Paar, 8 Hütchen, 4 Leibchen, Ballgröße …“. Bei Gruppenspielen und Rondos mit einem Ball im Spiel ist „1 Ball pro Paar“ ungenau, und vier Leibchen reichen für zwei Mannschaften nicht. Das ist ein Textfehler der Vorlage, kein fachlicher Mangel der Übung: Die Übung bleibt markierbar, wenn sonst nichts fehlt. Nur wo der Baustein dem Aufbau direkt widerspricht („jeder mit Ball“, „eigener Ball“ – 4 Übungen, siehe 4.2), zählt er als Mangel. Empfehlung: den Baustein in einem eigenen Schritt an die Übungsform anpassen (Bälle, Leibchen, Hütchen).

## 4. Empfehlung

### 4.1 Jetzt als „fachlich geprüft“ markieren (33 Übungen)

Diese Übungen sind in der Sichtprüfung ohne Mangel durchgegangen und können sofort das Abzeichen erhalten.

| Übungs-ID | Titel | Altersgruppe(n) |
|---|---|---|
| `sc27-005` | Sohlenwechsel in Inseln | U9 |
| `sc27-006` | Dribbeln und Ausweichen | U9 |
| `sc27-012` | Passpendel mit offener Stellung | U9 |
| `sc27-019` | Eins gegen eins auf zwei Tore | U9, U13 |
| `sc27-021` | Zwei gegen eins zur Endlinie | U9 |
| `sc27-025` | Dribbelspiel über Endlinien | U9 |
| `sc27-030` | Passkreis mit kurzem Rückblick | U9, U17 / U19, Senioren |
| `sc27-097` | Passquadrat mit zwei Kontakten – mit Zeitlimit (U9–U11) | U9 |
| `sc27-132` | Passen durch Hütchentore (U9–U11) | U9 |
| `sc27-024` | Ballgewinn und Sicherungspass | U11, Senioren |
| `sc27-027` | Vier-Tore-Spiel | U11 |
| `sc27-080` | 2 gegen 1 zur Endlinie (U9–U11) | U11 |
| `sc27-093` | Passquadrat mit zwei Kontakten (U9–U11) | U11 |
| `sc27-110` | Rondo 4 gegen 1 – mit Zeitlimit (U9–U11) | U11 |
| `sc27-112` | Rondo 4 gegen 1 – mit Zeitlimit (U11–U15) | U11 |
| `sc27-168` | Ballannahme aus der Luft – als Wettkampf (U11–U15) | U11 |
| `sc27-081` | 2 gegen 1 zur Endlinie (U11–U13) | U13 |
| `sc27-085` | 2 gegen 1 zur Endlinie – mit Zeitlimit (U11–U13) | U13 |
| `sc27-107` | Rondo 4 gegen 1 (U11–U13) | U13 |
| `sc27-121` | Rondo 5 gegen 2 (U11–U15) | U13 |
| `sc27-124` | Rondo 5 gegen 2 – mit Zeitlimit (U11–U13) | U13 |
| `sc27-146` | Doppelpass und Freilaufen (U11–U13) | U13 |
| `sc27-157` | Doppelpass und Freilaufen – im kleinen Feld (U11–U13) | U13 |
| `sc27-026` | Passspiel in die Endzone | U15 |
| `sc27-165` | Ballannahme aus der Luft – mit Zeitlimit (U15–Senioren) | U15 |
| `sc27-028` | Drei gegen drei auf Minitore | U17 / U19 |
| `sc27-104` | Passquadrat mit zwei Kontakten – als Wettkampf (U15–Senioren) | U17 / U19 |
| `sc27-169` | Ballannahme aus der Luft – als Wettkampf (U15–Senioren) | U17 / U19 |
| `sc27-256` | Pressing mit Fangspiel – mit Zeitlimit (U15–Senioren) | U17 / U19 |
| `sc27-278` | Aktivierung mit Laufwegen (U15–Senioren) | U17 / U19 |
| `sc27-018` | Zwei gegen zwei mit Anspielern | Senioren |
| `sc27-032` | Passfolge im Dreieckstakt | Senioren |
| `sc27-148` | Doppelpass und Freilaufen (U15–Senioren) | Senioren |

### 4.2 Vor der Markierung überarbeiten (31 Übungen)

Diese Übungen haben mindestens einen Mangel, der am Platz auffällt. Sie erhalten keine Markierung, bis der Punkt behoben und die Übung nachgeprüft ist.

| Übungs-ID | Titel | Altersgruppe(n) | Mangel | Was zu tun ist |
|---|---|---|---|---|
| `sc27-071` | 1 gegen 1 auf zwei Tore – mit Zeitlimit (U9–U11) | U9 | Tor fehlt im Material | Aufbau: „Zwei Mini-Tore gegenüber“, Material nennt nur Hütchen und Leibchen; Mini-Tore ergänzen (Regelprüfung). |
| `sc27-114` | Rondo 4 gegen 1 – als Wettkampf (U9–U11) | U9 | Spielerzahl passt nicht zum Aufbau | Wettkampf-Baustein verlangt „zwei Gruppen“; ein Rondo 4 gegen 1 braucht 5 Spieler, zwei Gruppen also 10–12. Angegeben sind 5–6. |
| `sc27-197` | Flanken und Abschluss (U9–U11) | U9 | Dauer außerhalb des Zeitkorridors; Tor fehlt im Material; Zu komplex für die Altersgruppe | 18 Minuten Hauptteil, U9-Korridor 8–15 Minuten (Regelprüfung). Aufbau: „Zwei Tore gegenüber“, Material nennt keine Tore. Flanken und gestaffelte Laufwege in den Strafraum sind für U9 (ab 7 Jahren) zu komplex. |
| `sc27-075` | 1 gegen 1 auf zwei Tore – als Wettkampf (U9–U11) | U11 | Tor fehlt im Material | Aufbau: „Zwei Mini-Tore gegenüber“, Material nennt keine Tore (Regelprüfung). |
| `sc27-172` | Ballkontrolle auf engem Raum (U11–U13) | U11, U13 | Material widerspricht dem Aufbau | Aufbau: „Jeder mit Ball“; Material: „1 Ball pro Paar“. Ballzahl an die Gruppe anpassen. |
| `sc27-194` | Torschuss nach Zuspiel – als Wettkampf (U11–U15) | U11, U15 | Tor fehlt im Material | Thema Torschuss und Aufbau „Ein Tor“: Material nennt kein Tor (Regelprüfung). |
| `sc27-245` | Umschalten nach Ballgewinn – als Wettkampf (U11–U13) | U11 | Spielerzahl passt nicht zum Aufbau | Aufbau: „5 gegen 5“ braucht 10 Spieler, angegeben sind 6–10; der Wettkampf-Baustein verlangt zusätzlich zwei Gruppen (20 Spieler). |
| `sc27-289` | Standards: Ecke und Freistoß (U11–U13) | U11 | Tor fehlt im Material | Thema Standards: Material nennt kein Tor (Regelprüfung). |
| `sc27-055` | Slalom mit Richtungswechsel (U11–U13) | U13 | Material widerspricht dem Aufbau | Aufbau: „Zwei Slalomreihen mit je sechs Hütchen“ (12 Hütchen); Material nennt 8 Hütchen. |
| `sc27-186` | Torschuss nach Zuspiel (U11–U15) | U13 | Tor fehlt im Material | Thema Torschuss und Aufbau „Ein Tor“: Material nennt kein Tor (Regelprüfung). |
| `sc27-235` | Spielform auf zwei Tore – im kleinen Feld (U11–U13) | U13 | Spielerzahl passt nicht zum Aufbau; Tor fehlt im Material; Zu viele Spieler für die Feldfläche | Aufbau: „5 gegen 5 mit je einem Torhüter“ braucht 12 Spieler, angegeben sind 8–12 (nur mit der Höchstzahl spielbar). Aufbau nennt Torhüter, Material nennt kein Tor (Regelprüfung). 24 × 16 m bei 12 Spielern sind 32 m² je Spieler, Korridor 35 m² (Regelprüfung). |
| `sc27-078` | 1 gegen 1 auf zwei Tore – als Wettkampf (U15–Senioren) | U15 | Tor fehlt im Material; Feldgröße zu groß | Aufbau: zwei Mini-Tore, Material nennt keine (Regelprüfung). 1 gegen 1 auf 60 × 39 m: 585 m² je Spieler; für einen Zweikampf genügen etwa 20 × 15 m. |
| `sc27-086` | 2 gegen 1 zur Endlinie – mit Zeitlimit (U11–U15) | U15 | Feldgröße zu groß | 2 gegen 1 auf 50 × 33 m (413 m² je Spieler); der Durchgang endet nach 25 Sekunden, das Feld ist für drei Spieler zu groß. |
| `sc27-091` | 2 gegen 1 zur Endlinie – als Wettkampf (U15–Senioren) | U15 | Feldgröße zu groß | 2 gegen 1 auf 60 × 39 m (585 m² je Spieler). |
| `sc27-129` | Rondo 5 gegen 2 – als Wettkampf (U11–U15) | U15 | Spielerzahl passt nicht zum Aufbau | Wettkampf-Baustein verlangt „zwei Gruppen“; ein Rondo 5 gegen 2 braucht 7 Spieler, zwei Gruppen also 14. Angegeben sind 7–9. |
| `sc27-143` | Passen durch Hütchentore – als Wettkampf (U15–Senioren) | U15 | Feldgröße zu groß | Hütchentore-Passen auf 60 × 39 m mit 3–6 Spielern (390 m² je Spieler); auf einer Feldhälfte aufbauen. |
| `sc27-229` | Spielform auf zwei Tore – mit Zeitlimit (U11–U15) | U15 | Spielerzahl passt nicht zum Aufbau; Tor fehlt im Material | Aufbau: „7 gegen 7 mit je einem Torhüter“ braucht 16 Spieler, angegeben sind 8–12. Aufbau nennt Torhüter, Material nennt kein Tor (Regelprüfung). |
| `sc27-243` | Umschalten nach Ballgewinn – mit Zeitlimit (U15–Senioren) | U15, Senioren | Spielerzahl passt nicht zum Aufbau | Aufbau: „9 gegen 9“ braucht 18 Spieler, angegeben sind 6–10. |
| `sc27-290` | Standards: Ecke und Freistoß (U11–U15) | U15 | Tor fehlt im Material | Thema Standards: Material nennt kein Tor (Regelprüfung). |
| `sc27-295` | Standards: Ecke und Freistoß – mit Zeitlimit (U15–Senioren) | U15 | Tor fehlt im Material | Thema Standards: Material nennt kein Tor (Regelprüfung). |
| `sc27-052` | Dribbling durch Tore – als Wettkampf (U15–Senioren) | U17 / U19 | Material widerspricht dem Aufbau; Feldgröße zu groß | Aufbau: „Alle dribbeln gleichzeitig mit eigenem Ball“; Material: „1 Ball pro Paar“. Hütchentor-Dribbling auf 60 × 39 m mit 2–6 Spielern (390 m² je Spieler). |
| `sc27-083` | 2 gegen 1 zur Endlinie (U15–Senioren) | U17 / U19 | Feldgröße zu groß | 2 gegen 1 auf 60 × 39 m (585 m² je Spieler). |
| `sc27-087` | 2 gegen 1 zur Endlinie – mit Zeitlimit (U15–Senioren) | U17 / U19, Senioren | Feldgröße zu groß | 2 gegen 1 auf 60 × 39 m (585 m² je Spieler). |
| `sc27-139` | Passen durch Hütchentore – mit Zeitlimit (U15–Senioren) | U17 / U19 | Feldgröße zu groß | Hütchentore-Passen auf 60 × 39 m mit 3–6 Spielern (390 m² je Spieler). |
| `sc27-200` | Flanken und Abschluss (U15–Senioren) | U17 / U19 | Tor fehlt im Material | Aufbau: „Zwei Tore gegenüber“ und Torhüter im Coaching, Material nennt kein Tor; von der Regelprüfung nicht erfasst. |
| `sc27-204` | Flanken und Abschluss – mit Zeitlimit (U15–Senioren) | U17 / U19 | Tor fehlt im Material | Aufbau: „Zwei Tore gegenüber“ und Torhüter im Coaching, Material nennt kein Tor; von der Regelprüfung nicht erfasst. |
| `sc27-182` | Ballkontrolle auf engem Raum – als Wettkampf (U15–Senioren) | Senioren | Material widerspricht dem Aufbau; Feldgröße zu groß | Aufbau: „Jeder mit Ball“; Material: „1 Ball pro Paar“. „Ballkontrolle auf engem Raum“ auf 60 × 39 m angesetzt (293 m² je Spieler). |
| `sc27-226` | Spielform auf zwei Tore (U15–Senioren) | Senioren | Spielerzahl passt nicht zum Aufbau; Tor fehlt im Material | Aufbau: „9 gegen 9 mit je einem Torhüter“ braucht 20 Spieler, angegeben sind 8–12. Aufbau nennt Torhüter, Material nennt kein Tor (Regelprüfung). |
| `sc27-247` | Umschalten nach Ballgewinn – als Wettkampf (U15–Senioren) | Senioren | Spielerzahl passt nicht zum Aufbau | Aufbau: „9 gegen 9“ braucht 18 Spieler, angegeben sind 6–10. |
| `sc27-273` | Spielaufbau über das Mittelfeld – als Wettkampf (U15–Senioren) | Senioren | Spielerzahl passt nicht zum Aufbau | Aufbau: „9 gegen 9“ braucht 18 Spieler, angegeben sind 6–10. |
| `sc27-299` | Standards: Ecke und Freistoß – als Wettkampf (U15–Senioren) | Senioren | Tor fehlt im Material | Thema Standards: Material nennt kein Tor (Regelprüfung). |

## 5. Markierung ausführen

1. Arbeitsliste öffnen: Abschnitt 4.1 (oder `docs/katalog-fachpruefung.json`, Einträge mit `"verdict": "mark"`).
2. Für jede der 33 Übungs-IDs die Markierung „fachlich geprüft“ setzen; Prüfdatum 2026-12-18, Quelle „Fachliche Stichprobe, Sichtprüfung“.
3. Die 31 Übungs-IDs aus 4.2 nicht markieren. Nach der Überarbeitung erneut prüfen und erst dann markieren.
4. Die übrigen 236 Übungen des Katalogs bleiben unmarkiert. Sie sind weiterhin nutzbar; die Markierung ist kein Freigabeschloss.
5. Die Markierung gilt nur für die hier geprüften Übungen. Sie ist keine Aussage über den ganzen Katalog.

## 6. Grenzen

- Stichprobe, keine Vollprüfung: 64 von 300 Übungen (21 %) wurden gelesen. Für die übrigen 236 Übungen sagt der Bericht nichts aus.
- Die Bewertung ist eine fachliche Einschätzung (Sichtprüfung), keine Messung. Die Schwellen (z. B. „Feld zu groß ab etwa 300 m² je Spieler“) sind im Bericht offengelegt und können fachlich anders gesetzt werden.
- Die Stichprobe ist deterministisch gezogen und deckt je Altersgruppe alle Phasen ab; sie ist repräsentativ für die Verteilung, ersetzt aber keine Einzelprüfung der markierten Übungen vor Ort.
- Der Bericht ändert keine Übungsdaten. Er nennt nur, was zu markieren und was zu überarbeiten ist.

## Anhang: Prüftabelle je Altersgruppe

### U9 (12 von 84 Übungen)

| Übungs-ID | Titel | Ergebnis | Begründung |
|---|---|---|---|
| `sc27-005` | Sohlenwechsel in Inseln | markierbar | kein Mangel festgestellt |
| `sc27-006` | Dribbeln und Ausweichen | markierbar | kein Mangel festgestellt |
| `sc27-012` | Passpendel mit offener Stellung | markierbar | kein Mangel festgestellt |
| `sc27-019` | Eins gegen eins auf zwei Tore | markierbar | kein Mangel festgestellt |
| `sc27-021` | Zwei gegen eins zur Endlinie | markierbar | kein Mangel festgestellt |
| `sc27-025` | Dribbelspiel über Endlinien | markierbar | kein Mangel festgestellt |
| `sc27-030` | Passkreis mit kurzem Rückblick | markierbar | kein Mangel festgestellt |
| `sc27-071` | 1 gegen 1 auf zwei Tore – mit Zeitlimit (U9–U11) | zu überarbeiten | Tor fehlt im Material |
| `sc27-097` | Passquadrat mit zwei Kontakten – mit Zeitlimit (U9–U11) | markierbar | kein Mangel festgestellt |
| `sc27-114` | Rondo 4 gegen 1 – als Wettkampf (U9–U11) | zu überarbeiten | Spielerzahl passt nicht zum Aufbau |
| `sc27-132` | Passen durch Hütchentore (U9–U11) | markierbar | kein Mangel festgestellt |
| `sc27-197` | Flanken und Abschluss (U9–U11) | zu überarbeiten | Dauer außerhalb des Zeitkorridors; Tor fehlt im Material; Zu komplex für die Altersgruppe |

### U11 (12 von 230 Übungen)

| Übungs-ID | Titel | Ergebnis | Begründung |
|---|---|---|---|
| `sc27-024` | Ballgewinn und Sicherungspass | markierbar | kein Mangel festgestellt |
| `sc27-027` | Vier-Tore-Spiel | markierbar | kein Mangel festgestellt |
| `sc27-075` | 1 gegen 1 auf zwei Tore – als Wettkampf (U9–U11) | zu überarbeiten | Tor fehlt im Material |
| `sc27-080` | 2 gegen 1 zur Endlinie (U9–U11) | markierbar | kein Mangel festgestellt |
| `sc27-093` | Passquadrat mit zwei Kontakten (U9–U11) | markierbar | kein Mangel festgestellt |
| `sc27-110` | Rondo 4 gegen 1 – mit Zeitlimit (U9–U11) | markierbar | kein Mangel festgestellt |
| `sc27-112` | Rondo 4 gegen 1 – mit Zeitlimit (U11–U15) | markierbar | kein Mangel festgestellt |
| `sc27-168` | Ballannahme aus der Luft – als Wettkampf (U11–U15) | markierbar | kein Mangel festgestellt |
| `sc27-172` | Ballkontrolle auf engem Raum (U11–U13) | zu überarbeiten | Material widerspricht dem Aufbau |
| `sc27-194` | Torschuss nach Zuspiel – als Wettkampf (U11–U15) | zu überarbeiten | Tor fehlt im Material |
| `sc27-245` | Umschalten nach Ballgewinn – als Wettkampf (U11–U13) | zu überarbeiten | Spielerzahl passt nicht zum Aufbau |
| `sc27-289` | Standards: Ecke und Freistoß (U11–U13) | zu überarbeiten | Tor fehlt im Material |

### U13 (12 von 167 Übungen)

| Übungs-ID | Titel | Ergebnis | Begründung |
|---|---|---|---|
| `sc27-019` | Eins gegen eins auf zwei Tore | markierbar | kein Mangel festgestellt |
| `sc27-055` | Slalom mit Richtungswechsel (U11–U13) | zu überarbeiten | Material widerspricht dem Aufbau |
| `sc27-081` | 2 gegen 1 zur Endlinie (U11–U13) | markierbar | kein Mangel festgestellt |
| `sc27-085` | 2 gegen 1 zur Endlinie – mit Zeitlimit (U11–U13) | markierbar | kein Mangel festgestellt |
| `sc27-107` | Rondo 4 gegen 1 (U11–U13) | markierbar | kein Mangel festgestellt |
| `sc27-121` | Rondo 5 gegen 2 (U11–U15) | markierbar | kein Mangel festgestellt |
| `sc27-124` | Rondo 5 gegen 2 – mit Zeitlimit (U11–U13) | markierbar | kein Mangel festgestellt |
| `sc27-146` | Doppelpass und Freilaufen (U11–U13) | markierbar | kein Mangel festgestellt |
| `sc27-157` | Doppelpass und Freilaufen – im kleinen Feld (U11–U13) | markierbar | kein Mangel festgestellt |
| `sc27-172` | Ballkontrolle auf engem Raum (U11–U13) | zu überarbeiten | Material widerspricht dem Aufbau |
| `sc27-186` | Torschuss nach Zuspiel (U11–U15) | zu überarbeiten | Tor fehlt im Material |
| `sc27-235` | Spielform auf zwei Tore – im kleinen Feld (U11–U13) | zu überarbeiten | Spielerzahl passt nicht zum Aufbau; Tor fehlt im Material; Zu viele Spieler für die Feldfläche |

### U15 (12 von 152 Übungen)

| Übungs-ID | Titel | Ergebnis | Begründung |
|---|---|---|---|
| `sc27-026` | Passspiel in die Endzone | markierbar | kein Mangel festgestellt |
| `sc27-078` | 1 gegen 1 auf zwei Tore – als Wettkampf (U15–Senioren) | zu überarbeiten | Tor fehlt im Material; Feldgröße zu groß |
| `sc27-086` | 2 gegen 1 zur Endlinie – mit Zeitlimit (U11–U15) | zu überarbeiten | Feldgröße zu groß |
| `sc27-091` | 2 gegen 1 zur Endlinie – als Wettkampf (U15–Senioren) | zu überarbeiten | Feldgröße zu groß |
| `sc27-129` | Rondo 5 gegen 2 – als Wettkampf (U11–U15) | zu überarbeiten | Spielerzahl passt nicht zum Aufbau |
| `sc27-143` | Passen durch Hütchentore – als Wettkampf (U15–Senioren) | zu überarbeiten | Feldgröße zu groß |
| `sc27-165` | Ballannahme aus der Luft – mit Zeitlimit (U15–Senioren) | markierbar | kein Mangel festgestellt |
| `sc27-194` | Torschuss nach Zuspiel – als Wettkampf (U11–U15) | zu überarbeiten | Tor fehlt im Material |
| `sc27-229` | Spielform auf zwei Tore – mit Zeitlimit (U11–U15) | zu überarbeiten | Spielerzahl passt nicht zum Aufbau; Tor fehlt im Material |
| `sc27-243` | Umschalten nach Ballgewinn – mit Zeitlimit (U15–Senioren) | zu überarbeiten | Spielerzahl passt nicht zum Aufbau |
| `sc27-290` | Standards: Ecke und Freistoß (U11–U15) | zu überarbeiten | Tor fehlt im Material |
| `sc27-295` | Standards: Ecke und Freistoß – mit Zeitlimit (U15–Senioren) | zu überarbeiten | Tor fehlt im Material |

### U17 / U19 (12 von 81 Übungen)

| Übungs-ID | Titel | Ergebnis | Begründung |
|---|---|---|---|
| `sc27-028` | Drei gegen drei auf Minitore | markierbar | kein Mangel festgestellt |
| `sc27-030` | Passkreis mit kurzem Rückblick | markierbar | kein Mangel festgestellt |
| `sc27-052` | Dribbling durch Tore – als Wettkampf (U15–Senioren) | zu überarbeiten | Material widerspricht dem Aufbau; Feldgröße zu groß |
| `sc27-083` | 2 gegen 1 zur Endlinie (U15–Senioren) | zu überarbeiten | Feldgröße zu groß |
| `sc27-087` | 2 gegen 1 zur Endlinie – mit Zeitlimit (U15–Senioren) | zu überarbeiten | Feldgröße zu groß |
| `sc27-104` | Passquadrat mit zwei Kontakten – als Wettkampf (U15–Senioren) | markierbar | kein Mangel festgestellt |
| `sc27-139` | Passen durch Hütchentore – mit Zeitlimit (U15–Senioren) | zu überarbeiten | Feldgröße zu groß |
| `sc27-169` | Ballannahme aus der Luft – als Wettkampf (U15–Senioren) | markierbar | kein Mangel festgestellt |
| `sc27-200` | Flanken und Abschluss (U15–Senioren) | zu überarbeiten | Tor fehlt im Material |
| `sc27-204` | Flanken und Abschluss – mit Zeitlimit (U15–Senioren) | zu überarbeiten | Tor fehlt im Material |
| `sc27-256` | Pressing mit Fangspiel – mit Zeitlimit (U15–Senioren) | markierbar | kein Mangel festgestellt |
| `sc27-278` | Aktivierung mit Laufwegen (U15–Senioren) | markierbar | kein Mangel festgestellt |

### Senioren (12 von 81 Übungen)

| Übungs-ID | Titel | Ergebnis | Begründung |
|---|---|---|---|
| `sc27-018` | Zwei gegen zwei mit Anspielern | markierbar | kein Mangel festgestellt |
| `sc27-024` | Ballgewinn und Sicherungspass | markierbar | kein Mangel festgestellt |
| `sc27-030` | Passkreis mit kurzem Rückblick | markierbar | kein Mangel festgestellt |
| `sc27-032` | Passfolge im Dreieckstakt | markierbar | kein Mangel festgestellt |
| `sc27-087` | 2 gegen 1 zur Endlinie – mit Zeitlimit (U15–Senioren) | zu überarbeiten | Feldgröße zu groß |
| `sc27-148` | Doppelpass und Freilaufen (U15–Senioren) | markierbar | kein Mangel festgestellt |
| `sc27-182` | Ballkontrolle auf engem Raum – als Wettkampf (U15–Senioren) | zu überarbeiten | Material widerspricht dem Aufbau; Feldgröße zu groß |
| `sc27-226` | Spielform auf zwei Tore (U15–Senioren) | zu überarbeiten | Spielerzahl passt nicht zum Aufbau; Tor fehlt im Material |
| `sc27-243` | Umschalten nach Ballgewinn – mit Zeitlimit (U15–Senioren) | zu überarbeiten | Spielerzahl passt nicht zum Aufbau |
| `sc27-247` | Umschalten nach Ballgewinn – als Wettkampf (U15–Senioren) | zu überarbeiten | Spielerzahl passt nicht zum Aufbau |
| `sc27-273` | Spielaufbau über das Mittelfeld – als Wettkampf (U15–Senioren) | zu überarbeiten | Spielerzahl passt nicht zum Aufbau |
| `sc27-299` | Standards: Ecke und Freistoß – als Wettkampf (U15–Senioren) | zu überarbeiten | Tor fehlt im Material |

---

Erzeugt mit `node scripts/catalog-fachpruefung.mjs` aus `docs/katalog-stichprobe.json`, `docs/katalog-regelpruefung.json` und `docs/katalog-fachpruefung.json`.
