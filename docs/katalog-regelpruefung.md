# Katalog-Regelprüfung je Altersgruppe

Katalogversion `fa772cef` · 300 Übungen · Regelwerk-Version 1 · Stichprobe Seed 20261218, 12 je Altersgruppe

Erzeugt mit `npm run catalog:audit`; prüft ausschließlich lesend und verändert keine Übung.

## 1. Ergebnis

- Geprüfte Übungen: **300**
- Übungen mit mindestens einem Verstoß: **62** (20,7 %)
- Verstöße insgesamt: **147**
- Verstöße je Regel: Dauer 15, Spieler/Feld 4, Material 128, Feldlänge 0, Ballgröße 0, Kopfball 0, Spielform 0
- Das Regelwerk ist ein Planungskorridor (Heuristik) und keine DFB-Regel; die Schwellen stehen in `scripts/catalog-rules.mjs` und sind fachlich zu bestätigen.

### 1.1 Übungen und Verstöße je Altersgruppe

| Altersgruppe | Übungen | mit Verstoß | Verstöße | Dauer | Spieler/Feld | Material | Feldlänge | Ballgröße | Kopfball | Spielform |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| U9 | 84 | 21 | 27 | 15 | 0 | 12 | 0 | 0 | 0 | 0 |
| U11 | 230 | 41 | 42 | 0 | 2 | 40 | 0 | 0 | 0 | 0 |
| U13 | 167 | 29 | 30 | 0 | 2 | 28 | 0 | 0 | 0 | 0 |
| U15 | 152 | 24 | 24 | 0 | 0 | 24 | 0 | 0 | 0 | 0 |
| U17 / U19 | 81 | 12 | 12 | 0 | 0 | 12 | 0 | 0 | 0 | 0 |
| Senioren | 81 | 12 | 12 | 0 | 0 | 12 | 0 | 0 | 0 | 0 |
| **Summe (Mehrfachnennungen)** | 795 | 139 | 147 | 15 | 4 | 128 | 0 | 0 | 0 | 0 |

Eine Übung zählt bei jeder Altersgruppe, die sie laut Altersbereich bedient; deshalb sind die Spaltensummen größer als die Zahl der Übungen.

### 1.2 Verstöße pro Regel

| Regel | Schlüssel | Prüfung | Verstöße | betroffene Übungen |
|---|---|---|---:|---:|
| Dauer | `duration_window` | Dauer außerhalb des Zeitkorridors der Altersgruppe und Phase | 15 | 15 |
| Spieler/Feld | `players_per_field` | Zu viele Teilnehmende für die Feldfläche | 4 | 2 |
| Material | `required_material` | Pflichtmaterial fehlt (Ball oder Tor) | 128 | 52 |
| Feldlänge | `field_length` | Feld länger als für die Altersgruppe zulässig | 0 | 0 |
| Ballgröße | `ball_size` | Ballgröße über der Altersgrenze | 0 | 0 |
| Kopfball | `heading` | Kopfball bei Altersgruppe ohne Kopfballtraining | 0 | 0 |
| Spielform | `game_format` | Spielform größer als das Wettbewerbsformat der Altersgruppe | 0 | 0 |

## 2. Regelwerk (Konfiguration)

### 2.1 Zeitkorridor in Minuten und Mindestfläche je Altersgruppe

| Altersgruppe | Einstieg | Hauptteil | Spielform | Abschluss | m² je Teilnehmendem | m² je Teilnehmendem (Spielform) |
|---|---|---|---|---|---:|---:|
| U9 | 5–12 | 8–15 | 10–20 | 5–12 | 20 | 40 |
| U11 | 5–12 | 8–18 | 10–22 | 5–15 | 22 | 35 |
| U13 | 5–15 | 10–20 | 12–25 | 5–15 | 24 | 35 |
| U15 | 5–15 | 10–22 | 15–25 | 5–15 | 24 | 35 |
| U17 / U19 | 5–15 | 10–25 | 15–30 | 5–15 | 25 | 40 |
| Senioren | 5–15 | 10–25 | 15–30 | 5–15 | 25 | 40 |

Die Feldkapazität wird aus der Rechteckangabe in `fieldSize` berechnet: `floor(Fläche / Mindestfläche)`. In Spielformen gilt die höhere Mindestfläche; Technik- und Aufbauformen die niedrigere.

### 2.2 Pflichtmaterial

- Jede Übung muss einen Ball nennen.
- Thema `Torschuss` oder `Standards`: das Material muss ein Tor nennen (Tor, Minitor, Torhüter).
- Aufbau nennt Torhüter oder Mini-Tore: das Material muss ein Tor nennen. Hütchentore, Partner- und Seitentore lösen die Regel nicht aus.

### 2.3 Altersregeln aus `shared/age-rules.mjs`

| Altersgruppe | max. Feldlänge | Ballgröße | Kopfball | Wettbewerbsform | Teamgröße |
|---|---:|---:|---|---|---:|
| U9 | 42 m | 3 | kein Kopfballtraining | 3 gegen 3, 4 gegen 4 oder 5 gegen 5 | 5 |
| U11 | 58 m | 4 | kein Kopfballtraining | 5 gegen 5 oder 7 gegen 7 | 7 |
| U13 | 72 m | 4 | eingeschränkt: frühestens ab D-Jugend, nur leichte Bälle, wenige Wiederholungen | 7 gegen 7 oder 9 gegen 9 | 9 |
| U15 | 105 m | 5 | eingeschränkt: nur mit leichten Bällen, wenige Wiederholungen | 9 gegen 9 oder 11 gegen 11 | 11 |
| U17 / U19 | 105 m | 5 | eingeschränkt: kontrolliert und mit leichten Bällen | 11 gegen 11 | 11 |
| Senioren | 105 m | 5 | eingeschränkt: erlaubt, Technik sauber vermitteln | 11 gegen 11 | 11 |

## 3. Auffällige Übungen

### Dauer – 15 Übungen, 15 Befunde

| Übungs-ID | Titel | Phase | Altersgruppen | Befund |
|---|---|---|---|---|
| sc27-119 | Rondo 5 gegen 2 (U9–U11) | Hauptteil | U9 | Dauer 18 min außerhalb des Korridors 8–15 min für Hauptteil (U9). |
| sc27-123 | Rondo 5 gegen 2 – mit Zeitlimit (U9–U11) | Hauptteil | U9 | Dauer 18 min außerhalb des Korridors 8–15 min für Hauptteil (U9). |
| sc27-127 | Rondo 5 gegen 2 – als Wettkampf (U9–U11) | Hauptteil | U9 | Dauer 18 min außerhalb des Korridors 8–15 min für Hauptteil (U9). |
| sc27-184 | Torschuss nach Zuspiel (U9–U11) | Abschluss | U9 | Dauer 15 min außerhalb des Korridors 5–12 min für Abschluss (U9). |
| sc27-188 | Torschuss nach Zuspiel – mit Zeitlimit (U9–U11) | Abschluss | U9 | Dauer 15 min außerhalb des Korridors 5–12 min für Abschluss (U9). |
| sc27-192 | Torschuss nach Zuspiel – als Wettkampf (U9–U11) | Abschluss | U9 | Dauer 15 min außerhalb des Korridors 5–12 min für Abschluss (U9). |
| sc27-197 | Flanken und Abschluss (U9–U11) | Hauptteil | U9 | Dauer 18 min außerhalb des Korridors 8–15 min für Hauptteil (U9). |
| sc27-201 | Flanken und Abschluss – mit Zeitlimit (U9–U11) | Hauptteil | U9 | Dauer 18 min außerhalb des Korridors 8–15 min für Hauptteil (U9). |
| sc27-205 | Flanken und Abschluss – als Wettkampf (U9–U11) | Hauptteil | U9 | Dauer 18 min außerhalb des Korridors 8–15 min für Hauptteil (U9). |
| sc27-262 | Spielaufbau über das Mittelfeld (U9–U11) | Hauptteil | U9 | Dauer 18 min außerhalb des Korridors 8–15 min für Hauptteil (U9). |
| sc27-266 | Spielaufbau über das Mittelfeld – mit Zeitlimit (U9–U11) | Hauptteil | U9 | Dauer 18 min außerhalb des Korridors 8–15 min für Hauptteil (U9). |
| sc27-270 | Spielaufbau über das Mittelfeld – als Wettkampf (U9–U11) | Hauptteil | U9 | Dauer 18 min außerhalb des Korridors 8–15 min für Hauptteil (U9). |
| sc27-288 | Standards: Ecke und Freistoß (U9–U11) | Abschluss | U9 | Dauer 15 min außerhalb des Korridors 5–12 min für Abschluss (U9). |
| sc27-292 | Standards: Ecke und Freistoß – mit Zeitlimit (U9–U11) | Abschluss | U9 | Dauer 15 min außerhalb des Korridors 5–12 min für Abschluss (U9). |
| sc27-296 | Standards: Ecke und Freistoß – als Wettkampf (U9–U11) | Abschluss | U9 | Dauer 15 min außerhalb des Korridors 5–12 min für Abschluss (U9). |

### Spieler/Feld – 2 Übungen, 4 Befunde

| Übungs-ID | Titel | Phase | Altersgruppen | Befund |
|---|---|---|---|---|
| sc27-222 | Spielform mit Endzonen – im kleinen Feld (U11–U13) | Spielform | U11, U13 | Feld 384 m² bei 35 m² je Teilnehmendem erlaubt höchstens 10 Teilnehmende, angegeben sind 12 (U11). Feld 384 m² bei 35 m² je Teilnehmendem erlaubt höchstens 10 Teilnehmende, angegeben sind 12 (U13). |
| sc27-235 | Spielform auf zwei Tore – im kleinen Feld (U11–U13) | Spielform | U11, U13 | Feld 384 m² bei 35 m² je Teilnehmendem erlaubt höchstens 10 Teilnehmende, angegeben sind 12 (U11). Feld 384 m² bei 35 m² je Teilnehmendem erlaubt höchstens 10 Teilnehmende, angegeben sind 12 (U13). |

### Material – 52 Übungen, 52 Befunde

| Übungs-ID | Titel | Phase | Altersgruppen | Befund |
|---|---|---|---|---|
| sc27-067 | 1 gegen 1 auf zwei Tore (U9–U11) | Hauptteil | U9, U11 | Material nennt kein Tor (Aufbau nennt Torhüter oder Mini-Tore). |
| sc27-068 | 1 gegen 1 auf zwei Tore (U11–U13) | Hauptteil | U11, U13 | Material nennt kein Tor (Aufbau nennt Torhüter oder Mini-Tore). |
| sc27-069 | 1 gegen 1 auf zwei Tore (U11–U15) | Hauptteil | U11, U13, U15 | Material nennt kein Tor (Aufbau nennt Torhüter oder Mini-Tore). |
| sc27-070 | 1 gegen 1 auf zwei Tore (U15–Senioren) | Hauptteil | U15, U17 / U19, Senioren | Material nennt kein Tor (Aufbau nennt Torhüter oder Mini-Tore). |
| sc27-071 | 1 gegen 1 auf zwei Tore – mit Zeitlimit (U9–U11) | Hauptteil | U9, U11 | Material nennt kein Tor (Aufbau nennt Torhüter oder Mini-Tore). |
| sc27-072 | 1 gegen 1 auf zwei Tore – mit Zeitlimit (U11–U13) | Hauptteil | U11, U13 | Material nennt kein Tor (Aufbau nennt Torhüter oder Mini-Tore). |
| sc27-073 | 1 gegen 1 auf zwei Tore – mit Zeitlimit (U11–U15) | Hauptteil | U11, U13, U15 | Material nennt kein Tor (Aufbau nennt Torhüter oder Mini-Tore). |
| sc27-074 | 1 gegen 1 auf zwei Tore – mit Zeitlimit (U15–Senioren) | Hauptteil | U15, U17 / U19, Senioren | Material nennt kein Tor (Aufbau nennt Torhüter oder Mini-Tore). |
| sc27-075 | 1 gegen 1 auf zwei Tore – als Wettkampf (U9–U11) | Hauptteil | U9, U11 | Material nennt kein Tor (Aufbau nennt Torhüter oder Mini-Tore). |
| sc27-076 | 1 gegen 1 auf zwei Tore – als Wettkampf (U11–U13) | Hauptteil | U11, U13 | Material nennt kein Tor (Aufbau nennt Torhüter oder Mini-Tore). |
| sc27-077 | 1 gegen 1 auf zwei Tore – als Wettkampf (U11–U15) | Hauptteil | U11, U13, U15 | Material nennt kein Tor (Aufbau nennt Torhüter oder Mini-Tore). |
| sc27-078 | 1 gegen 1 auf zwei Tore – als Wettkampf (U15–Senioren) | Hauptteil | U15, U17 / U19, Senioren | Material nennt kein Tor (Aufbau nennt Torhüter oder Mini-Tore). |
| sc27-079 | 1 gegen 1 auf zwei Tore – im kleinen Feld (U11–U13) | Hauptteil | U11, U13 | Material nennt kein Tor (Aufbau nennt Torhüter oder Mini-Tore). |
| sc27-184 | Torschuss nach Zuspiel (U9–U11) | Abschluss | U9, U11 | Material nennt kein Tor (Thema Torschuss). |
| sc27-185 | Torschuss nach Zuspiel (U11–U13) | Abschluss | U11, U13 | Material nennt kein Tor (Thema Torschuss). |
| sc27-186 | Torschuss nach Zuspiel (U11–U15) | Abschluss | U11, U13, U15 | Material nennt kein Tor (Thema Torschuss). |
| sc27-187 | Torschuss nach Zuspiel (U15–Senioren) | Abschluss | U15, U17 / U19, Senioren | Material nennt kein Tor (Thema Torschuss). |
| sc27-188 | Torschuss nach Zuspiel – mit Zeitlimit (U9–U11) | Abschluss | U9, U11 | Material nennt kein Tor (Thema Torschuss). |
| sc27-189 | Torschuss nach Zuspiel – mit Zeitlimit (U11–U13) | Abschluss | U11, U13 | Material nennt kein Tor (Thema Torschuss). |
| sc27-190 | Torschuss nach Zuspiel – mit Zeitlimit (U11–U15) | Abschluss | U11, U13, U15 | Material nennt kein Tor (Thema Torschuss). |
| sc27-191 | Torschuss nach Zuspiel – mit Zeitlimit (U15–Senioren) | Abschluss | U15, U17 / U19, Senioren | Material nennt kein Tor (Thema Torschuss). |
| sc27-192 | Torschuss nach Zuspiel – als Wettkampf (U9–U11) | Abschluss | U9, U11 | Material nennt kein Tor (Thema Torschuss). |
| sc27-193 | Torschuss nach Zuspiel – als Wettkampf (U11–U13) | Abschluss | U11, U13 | Material nennt kein Tor (Thema Torschuss). |
| sc27-194 | Torschuss nach Zuspiel – als Wettkampf (U11–U15) | Abschluss | U11, U13, U15 | Material nennt kein Tor (Thema Torschuss). |
| sc27-195 | Torschuss nach Zuspiel – als Wettkampf (U15–Senioren) | Abschluss | U15, U17 / U19, Senioren | Material nennt kein Tor (Thema Torschuss). |
| sc27-196 | Torschuss nach Zuspiel – im kleinen Feld (U11–U13) | Abschluss | U11, U13 | Material nennt kein Tor (Thema Torschuss). |
| sc27-223 | Spielform auf zwei Tore (U9–U11) | Spielform | U9, U11 | Material nennt kein Tor (Aufbau nennt Torhüter oder Mini-Tore). |
| sc27-224 | Spielform auf zwei Tore (U11–U13) | Spielform | U11, U13 | Material nennt kein Tor (Aufbau nennt Torhüter oder Mini-Tore). |
| sc27-225 | Spielform auf zwei Tore (U11–U15) | Spielform | U11, U13, U15 | Material nennt kein Tor (Aufbau nennt Torhüter oder Mini-Tore). |
| sc27-226 | Spielform auf zwei Tore (U15–Senioren) | Spielform | U15, U17 / U19, Senioren | Material nennt kein Tor (Aufbau nennt Torhüter oder Mini-Tore). |
| sc27-227 | Spielform auf zwei Tore – mit Zeitlimit (U9–U11) | Spielform | U9, U11 | Material nennt kein Tor (Aufbau nennt Torhüter oder Mini-Tore). |
| sc27-228 | Spielform auf zwei Tore – mit Zeitlimit (U11–U13) | Spielform | U11, U13 | Material nennt kein Tor (Aufbau nennt Torhüter oder Mini-Tore). |
| sc27-229 | Spielform auf zwei Tore – mit Zeitlimit (U11–U15) | Spielform | U11, U13, U15 | Material nennt kein Tor (Aufbau nennt Torhüter oder Mini-Tore). |
| sc27-230 | Spielform auf zwei Tore – mit Zeitlimit (U15–Senioren) | Spielform | U15, U17 / U19, Senioren | Material nennt kein Tor (Aufbau nennt Torhüter oder Mini-Tore). |
| sc27-231 | Spielform auf zwei Tore – als Wettkampf (U9–U11) | Spielform | U9, U11 | Material nennt kein Tor (Aufbau nennt Torhüter oder Mini-Tore). |
| sc27-232 | Spielform auf zwei Tore – als Wettkampf (U11–U13) | Spielform | U11, U13 | Material nennt kein Tor (Aufbau nennt Torhüter oder Mini-Tore). |
| sc27-233 | Spielform auf zwei Tore – als Wettkampf (U11–U15) | Spielform | U11, U13, U15 | Material nennt kein Tor (Aufbau nennt Torhüter oder Mini-Tore). |
| sc27-234 | Spielform auf zwei Tore – als Wettkampf (U15–Senioren) | Spielform | U15, U17 / U19, Senioren | Material nennt kein Tor (Aufbau nennt Torhüter oder Mini-Tore). |
| sc27-235 | Spielform auf zwei Tore – im kleinen Feld (U11–U13) | Spielform | U11, U13 | Material nennt kein Tor (Aufbau nennt Torhüter oder Mini-Tore). |
| sc27-288 | Standards: Ecke und Freistoß (U9–U11) | Abschluss | U9, U11 | Material nennt kein Tor (Thema Standards). |
| sc27-289 | Standards: Ecke und Freistoß (U11–U13) | Abschluss | U11, U13 | Material nennt kein Tor (Thema Standards). |
| sc27-290 | Standards: Ecke und Freistoß (U11–U15) | Abschluss | U11, U13, U15 | Material nennt kein Tor (Thema Standards). |
| sc27-291 | Standards: Ecke und Freistoß (U15–Senioren) | Abschluss | U15, U17 / U19, Senioren | Material nennt kein Tor (Thema Standards). |
| sc27-292 | Standards: Ecke und Freistoß – mit Zeitlimit (U9–U11) | Abschluss | U9, U11 | Material nennt kein Tor (Thema Standards). |
| sc27-293 | Standards: Ecke und Freistoß – mit Zeitlimit (U11–U13) | Abschluss | U11, U13 | Material nennt kein Tor (Thema Standards). |
| sc27-294 | Standards: Ecke und Freistoß – mit Zeitlimit (U11–U15) | Abschluss | U11, U13, U15 | Material nennt kein Tor (Thema Standards). |
| sc27-295 | Standards: Ecke und Freistoß – mit Zeitlimit (U15–Senioren) | Abschluss | U15, U17 / U19, Senioren | Material nennt kein Tor (Thema Standards). |
| sc27-296 | Standards: Ecke und Freistoß – als Wettkampf (U9–U11) | Abschluss | U9, U11 | Material nennt kein Tor (Thema Standards). |
| sc27-297 | Standards: Ecke und Freistoß – als Wettkampf (U11–U13) | Abschluss | U11, U13 | Material nennt kein Tor (Thema Standards). |
| sc27-298 | Standards: Ecke und Freistoß – als Wettkampf (U11–U15) | Abschluss | U11, U13, U15 | Material nennt kein Tor (Thema Standards). |
| sc27-299 | Standards: Ecke und Freistoß – als Wettkampf (U15–Senioren) | Abschluss | U15, U17 / U19, Senioren | Material nennt kein Tor (Thema Standards). |
| sc27-300 | Standards: Ecke und Freistoß – im kleinen Feld (U11–U13) | Abschluss | U11, U13 | Material nennt kein Tor (Thema Standards). |

## 4. Stichprobe für die Fachprüfung

Ziehung: je Altersgruppe 12 Übungen, mindestens eine je Phase, danach zufällig mit Seed 20261218. Gleicher Seed und gleicher Katalog ergeben dieselbe Liste. Vollständige Angaben in `docs/katalog-stichprobe.json`.

### U9 (12 von 84 Übungen)

- `sc27-005` · Sohlenwechsel in Inseln · Einstieg · 8 min · 4–8 Spieler · 16 × 16 m · Material: 1 Ball pro Person, 12 Hütchen
- `sc27-006` · Dribbeln und Ausweichen · Einstieg · 12 min · 6–8 Spieler · 20 × 20 m · Material: 1 Ball pro dribbelnder Person, 4 Hütchen, 2 Leibchen
- `sc27-012` · Passpendel mit offener Stellung · Hauptteil · 10 min · 3–3 Spieler · 12 × 6 m · Material: 1 Ball, 4 Hütchen je Trio
- `sc27-019` · Eins gegen eins auf zwei Tore · Hauptteil · 12 min · 2–4 Spieler · 12 × 10 m · Material: 1 Ball, 8 Hütchen je Feld
- `sc27-021` · Zwei gegen eins zur Endlinie · Hauptteil · 12 min · 3–3 Spieler · 15 × 12 m · Material: 1 Ball, 4 Hütchen, 1 Leibchen
- `sc27-025` · Dribbelspiel über Endlinien · Spielform · 15 min · 4–8 Spieler · 20 × 16 m · Material: 1 Ball, 4 Hütchen, Leibchen
- `sc27-030` · Passkreis mit kurzem Rückblick · Abschluss · 6 min · 4–8 Spieler · Kreis etwa 8 m Durchmesser · Material: 1 Ball je Gruppe
- `sc27-071` · 1 gegen 1 auf zwei Tore – mit Zeitlimit (U9–U11) · Hauptteil · 12 min · 2–4 Spieler · 30 × 20 m · Material: 1 Ball pro Paar, 8 Hütchen, 4 Leibchen, Ballgröße 3 · auffällig: Material
- `sc27-097` · Passquadrat mit zwei Kontakten – mit Zeitlimit (U9–U11) · Hauptteil · 15 min · 4–8 Spieler · 30 × 20 m · Material: 1 Ball pro Paar, 8 Hütchen, 4 Leibchen, Ballgröße 3
- `sc27-114` · Rondo 4 gegen 1 – als Wettkampf (U9–U11) · Hauptteil · 15 min · 5–6 Spieler · 30 × 20 m · Material: 1 Ball pro Paar, 8 Hütchen, 4 Leibchen, Ballgröße 3
- `sc27-132` · Passen durch Hütchentore (U9–U11) · Einstieg · 10 min · 3–6 Spieler · 30 × 20 m · Material: 1 Ball pro Paar, 8 Hütchen, 4 Leibchen, Ballgröße 3
- `sc27-197` · Flanken und Abschluss (U9–U11) · Hauptteil · 18 min · 4–8 Spieler · 30 × 20 m · Material: 1 Ball pro Paar, 8 Hütchen, 4 Leibchen, Ballgröße 3 · auffällig: Dauer

### U11 (12 von 230 Übungen)

- `sc27-024` · Ballgewinn und Sicherungspass · Hauptteil · 14 min · 6–8 Spieler · 20 × 18 m · Material: 1 Ball, 4 Hütchen, Leibchen
- `sc27-027` · Vier-Tore-Spiel · Spielform · 15 min · 4–8 Spieler · 24 × 20 m · Material: 1 Ball, 12 Hütchen, Leibchen
- `sc27-075` · 1 gegen 1 auf zwei Tore – als Wettkampf (U9–U11) · Hauptteil · 12 min · 2–4 Spieler · 30 × 20 m · Material: 1 Ball pro Paar, 8 Hütchen, 4 Leibchen, Ballgröße 3 · auffällig: Material
- `sc27-080` · 2 gegen 1 zur Endlinie (U9–U11) · Hauptteil · 12 min · 3–4 Spieler · 30 × 20 m · Material: 1 Ball pro Paar, 8 Hütchen, 4 Leibchen, Ballgröße 3
- `sc27-093` · Passquadrat mit zwei Kontakten (U9–U11) · Hauptteil · 15 min · 4–8 Spieler · 30 × 20 m · Material: 1 Ball pro Paar, 8 Hütchen, 4 Leibchen, Ballgröße 3
- `sc27-110` · Rondo 4 gegen 1 – mit Zeitlimit (U9–U11) · Hauptteil · 15 min · 5–6 Spieler · 30 × 20 m · Material: 1 Ball pro Paar, 8 Hütchen, 4 Leibchen, Ballgröße 3
- `sc27-112` · Rondo 4 gegen 1 – mit Zeitlimit (U11–U15) · Hauptteil · 15 min · 5–6 Spieler · 50 × 33 m · Material: 1 Ball pro Paar, 8 Hütchen, 4 Leibchen, Ballgröße 4
- `sc27-168` · Ballannahme aus der Luft – als Wettkampf (U11–U15) · Hauptteil · 12 min · 3–6 Spieler · 50 × 33 m · Material: 1 Ball pro Paar, 8 Hütchen, 4 Leibchen, Ballgröße 4
- `sc27-172` · Ballkontrolle auf engem Raum (U11–U13) · Einstieg · 10 min · 3–8 Spieler · 40 × 26 m · Material: 1 Ball pro Paar, 8 Hütchen, 4 Leibchen, Ballgröße 4
- `sc27-194` · Torschuss nach Zuspiel – als Wettkampf (U11–U15) · Abschluss · 15 min · 3–6 Spieler · 50 × 33 m · Material: 1 Ball pro Paar, 8 Hütchen, 4 Leibchen, Ballgröße 4 · auffällig: Material
- `sc27-245` · Umschalten nach Ballgewinn – als Wettkampf (U11–U13) · Spielform · 18 min · 6–10 Spieler · 40 × 26 m · Material: 1 Ball pro Paar, 8 Hütchen, 4 Leibchen, Ballgröße 4
- `sc27-289` · Standards: Ecke und Freistoß (U11–U13) · Abschluss · 15 min · 6–10 Spieler · 40 × 26 m · Material: 1 Ball pro Paar, 8 Hütchen, 4 Leibchen, Ballgröße 4 · auffällig: Material

### U13 (12 von 167 Übungen)

- `sc27-019` · Eins gegen eins auf zwei Tore · Hauptteil · 12 min · 2–4 Spieler · 12 × 10 m · Material: 1 Ball, 8 Hütchen je Feld
- `sc27-055` · Slalom mit Richtungswechsel (U11–U13) · Einstieg · 10 min · 2–6 Spieler · 40 × 26 m · Material: 1 Ball pro Paar, 8 Hütchen, 4 Leibchen, Ballgröße 4
- `sc27-081` · 2 gegen 1 zur Endlinie (U11–U13) · Hauptteil · 12 min · 3–4 Spieler · 40 × 26 m · Material: 1 Ball pro Paar, 8 Hütchen, 4 Leibchen, Ballgröße 4
- `sc27-085` · 2 gegen 1 zur Endlinie – mit Zeitlimit (U11–U13) · Hauptteil · 12 min · 3–4 Spieler · 40 × 26 m · Material: 1 Ball pro Paar, 8 Hütchen, 4 Leibchen, Ballgröße 4
- `sc27-107` · Rondo 4 gegen 1 (U11–U13) · Hauptteil · 15 min · 5–6 Spieler · 40 × 26 m · Material: 1 Ball pro Paar, 8 Hütchen, 4 Leibchen, Ballgröße 4
- `sc27-121` · Rondo 5 gegen 2 (U11–U15) · Hauptteil · 18 min · 7–9 Spieler · 50 × 33 m · Material: 1 Ball pro Paar, 8 Hütchen, 4 Leibchen, Ballgröße 4
- `sc27-124` · Rondo 5 gegen 2 – mit Zeitlimit (U11–U13) · Hauptteil · 18 min · 7–9 Spieler · 40 × 26 m · Material: 1 Ball pro Paar, 8 Hütchen, 4 Leibchen, Ballgröße 4
- `sc27-146` · Doppelpass und Freilaufen (U11–U13) · Hauptteil · 15 min · 4–8 Spieler · 40 × 26 m · Material: 1 Ball pro Paar, 8 Hütchen, 4 Leibchen, Ballgröße 4
- `sc27-157` · Doppelpass und Freilaufen – im kleinen Feld (U11–U13) · Hauptteil · 15 min · 4–8 Spieler · 24 × 16 m · Material: 1 Ball pro Paar, 8 Hütchen, 4 Leibchen, Ballgröße 4
- `sc27-172` · Ballkontrolle auf engem Raum (U11–U13) · Einstieg · 10 min · 3–8 Spieler · 40 × 26 m · Material: 1 Ball pro Paar, 8 Hütchen, 4 Leibchen, Ballgröße 4
- `sc27-186` · Torschuss nach Zuspiel (U11–U15) · Abschluss · 15 min · 3–6 Spieler · 50 × 33 m · Material: 1 Ball pro Paar, 8 Hütchen, 4 Leibchen, Ballgröße 4 · auffällig: Material
- `sc27-235` · Spielform auf zwei Tore – im kleinen Feld (U11–U13) · Spielform · 20 min · 8–12 Spieler · 24 × 16 m · Material: 1 Ball pro Paar, 8 Hütchen, 4 Leibchen, Ballgröße 4 · auffällig: Spieler/Feld, Material

### U15 (12 von 152 Übungen)

- `sc27-026` · Passspiel in die Endzone · Spielform · 15 min · 4–8 Spieler · 24 × 18 m, Endzonen je 3 m · Material: 1 Ball, 8 Hütchen, Leibchen
- `sc27-078` · 1 gegen 1 auf zwei Tore – als Wettkampf (U15–Senioren) · Hauptteil · 12 min · 2–4 Spieler · 60 × 39 m · Material: 1 Ball pro Paar, 8 Hütchen, 4 Leibchen, Ballgröße 5 · auffällig: Material
- `sc27-086` · 2 gegen 1 zur Endlinie – mit Zeitlimit (U11–U15) · Hauptteil · 12 min · 3–4 Spieler · 50 × 33 m · Material: 1 Ball pro Paar, 8 Hütchen, 4 Leibchen, Ballgröße 4
- `sc27-091` · 2 gegen 1 zur Endlinie – als Wettkampf (U15–Senioren) · Hauptteil · 12 min · 3–4 Spieler · 60 × 39 m · Material: 1 Ball pro Paar, 8 Hütchen, 4 Leibchen, Ballgröße 5
- `sc27-129` · Rondo 5 gegen 2 – als Wettkampf (U11–U15) · Hauptteil · 18 min · 7–9 Spieler · 50 × 33 m · Material: 1 Ball pro Paar, 8 Hütchen, 4 Leibchen, Ballgröße 4
- `sc27-143` · Passen durch Hütchentore – als Wettkampf (U15–Senioren) · Einstieg · 10 min · 3–6 Spieler · 60 × 39 m · Material: 1 Ball pro Paar, 8 Hütchen, 4 Leibchen, Ballgröße 5
- `sc27-165` · Ballannahme aus der Luft – mit Zeitlimit (U15–Senioren) · Hauptteil · 12 min · 3–6 Spieler · 60 × 39 m · Material: 1 Ball pro Paar, 8 Hütchen, 4 Leibchen, Ballgröße 5
- `sc27-194` · Torschuss nach Zuspiel – als Wettkampf (U11–U15) · Abschluss · 15 min · 3–6 Spieler · 50 × 33 m · Material: 1 Ball pro Paar, 8 Hütchen, 4 Leibchen, Ballgröße 4 · auffällig: Material
- `sc27-229` · Spielform auf zwei Tore – mit Zeitlimit (U11–U15) · Spielform · 20 min · 8–12 Spieler · 50 × 33 m · Material: 1 Ball pro Paar, 8 Hütchen, 4 Leibchen, Ballgröße 4 · auffällig: Material
- `sc27-243` · Umschalten nach Ballgewinn – mit Zeitlimit (U15–Senioren) · Spielform · 18 min · 6–10 Spieler · 60 × 39 m · Material: 1 Ball pro Paar, 8 Hütchen, 4 Leibchen, Ballgröße 5
- `sc27-290` · Standards: Ecke und Freistoß (U11–U15) · Abschluss · 15 min · 6–10 Spieler · 50 × 33 m · Material: 1 Ball pro Paar, 8 Hütchen, 4 Leibchen, Ballgröße 4 · auffällig: Material
- `sc27-295` · Standards: Ecke und Freistoß – mit Zeitlimit (U15–Senioren) · Abschluss · 15 min · 6–10 Spieler · 60 × 39 m · Material: 1 Ball pro Paar, 8 Hütchen, 4 Leibchen, Ballgröße 5 · auffällig: Material

### U17 / U19 (12 von 81 Übungen)

- `sc27-028` · Drei gegen drei auf Minitore · Spielform · 15 min · 6–6 Spieler · 24 × 18 m · Material: 1 Ball, 4 Hütchen, 2 Minitore, Leibchen
- `sc27-030` · Passkreis mit kurzem Rückblick · Abschluss · 6 min · 4–8 Spieler · Kreis etwa 8 m Durchmesser · Material: 1 Ball je Gruppe
- `sc27-052` · Dribbling durch Tore – als Wettkampf (U15–Senioren) · Einstieg · 10 min · 2–6 Spieler · 60 × 39 m · Material: 1 Ball pro Paar, 8 Hütchen, 4 Leibchen, Ballgröße 5
- `sc27-083` · 2 gegen 1 zur Endlinie (U15–Senioren) · Hauptteil · 12 min · 3–4 Spieler · 60 × 39 m · Material: 1 Ball pro Paar, 8 Hütchen, 4 Leibchen, Ballgröße 5
- `sc27-087` · 2 gegen 1 zur Endlinie – mit Zeitlimit (U15–Senioren) · Hauptteil · 12 min · 3–4 Spieler · 60 × 39 m · Material: 1 Ball pro Paar, 8 Hütchen, 4 Leibchen, Ballgröße 5
- `sc27-104` · Passquadrat mit zwei Kontakten – als Wettkampf (U15–Senioren) · Hauptteil · 15 min · 4–8 Spieler · 60 × 39 m · Material: 1 Ball pro Paar, 8 Hütchen, 4 Leibchen, Ballgröße 5
- `sc27-139` · Passen durch Hütchentore – mit Zeitlimit (U15–Senioren) · Einstieg · 10 min · 3–6 Spieler · 60 × 39 m · Material: 1 Ball pro Paar, 8 Hütchen, 4 Leibchen, Ballgröße 5
- `sc27-169` · Ballannahme aus der Luft – als Wettkampf (U15–Senioren) · Hauptteil · 12 min · 3–6 Spieler · 60 × 39 m · Material: 1 Ball pro Paar, 8 Hütchen, 4 Leibchen, Ballgröße 5
- `sc27-200` · Flanken und Abschluss (U15–Senioren) · Hauptteil · 18 min · 4–8 Spieler · 60 × 39 m · Material: 1 Ball pro Paar, 8 Hütchen, 4 Leibchen, Ballgröße 5
- `sc27-204` · Flanken und Abschluss – mit Zeitlimit (U15–Senioren) · Hauptteil · 18 min · 4–8 Spieler · 60 × 39 m · Material: 1 Ball pro Paar, 8 Hütchen, 4 Leibchen, Ballgröße 5
- `sc27-256` · Pressing mit Fangspiel – mit Zeitlimit (U15–Senioren) · Hauptteil · 15 min · 6–10 Spieler · 60 × 39 m · Material: 1 Ball pro Paar, 8 Hütchen, 4 Leibchen, Ballgröße 5
- `sc27-278` · Aktivierung mit Laufwegen (U15–Senioren) · Einstieg · 8 min · 4–12 Spieler · 60 × 39 m · Material: 1 Ball pro Paar, 8 Hütchen, 4 Leibchen, Ballgröße 5

### Senioren (12 von 81 Übungen)

- `sc27-018` · Zwei gegen zwei mit Anspielern · Hauptteil · 14 min · 6–6 Spieler · 18 × 14 m · Material: 1 Ball, 4 Hütchen, 3 Leibchenfarben
- `sc27-024` · Ballgewinn und Sicherungspass · Hauptteil · 14 min · 6–8 Spieler · 20 × 18 m · Material: 1 Ball, 4 Hütchen, Leibchen
- `sc27-030` · Passkreis mit kurzem Rückblick · Abschluss · 6 min · 4–8 Spieler · Kreis etwa 8 m Durchmesser · Material: 1 Ball je Gruppe
- `sc27-032` · Passfolge im Dreieckstakt · Einstieg · 10 min · 4–8 Spieler · Dreieck mit 10 m Seitenlänge · Material: 1 Ball je Vierergruppe, 6 Hütchen
- `sc27-087` · 2 gegen 1 zur Endlinie – mit Zeitlimit (U15–Senioren) · Hauptteil · 12 min · 3–4 Spieler · 60 × 39 m · Material: 1 Ball pro Paar, 8 Hütchen, 4 Leibchen, Ballgröße 5
- `sc27-148` · Doppelpass und Freilaufen (U15–Senioren) · Hauptteil · 15 min · 4–8 Spieler · 60 × 39 m · Material: 1 Ball pro Paar, 8 Hütchen, 4 Leibchen, Ballgröße 5
- `sc27-182` · Ballkontrolle auf engem Raum – als Wettkampf (U15–Senioren) · Einstieg · 10 min · 3–8 Spieler · 60 × 39 m · Material: 1 Ball pro Paar, 8 Hütchen, 4 Leibchen, Ballgröße 5
- `sc27-226` · Spielform auf zwei Tore (U15–Senioren) · Spielform · 20 min · 8–12 Spieler · 60 × 39 m · Material: 1 Ball pro Paar, 8 Hütchen, 4 Leibchen, Ballgröße 5 · auffällig: Material
- `sc27-243` · Umschalten nach Ballgewinn – mit Zeitlimit (U15–Senioren) · Spielform · 18 min · 6–10 Spieler · 60 × 39 m · Material: 1 Ball pro Paar, 8 Hütchen, 4 Leibchen, Ballgröße 5
- `sc27-247` · Umschalten nach Ballgewinn – als Wettkampf (U15–Senioren) · Spielform · 18 min · 6–10 Spieler · 60 × 39 m · Material: 1 Ball pro Paar, 8 Hütchen, 4 Leibchen, Ballgröße 5
- `sc27-273` · Spielaufbau über das Mittelfeld – als Wettkampf (U15–Senioren) · Hauptteil · 18 min · 6–10 Spieler · 60 × 39 m · Material: 1 Ball pro Paar, 8 Hütchen, 4 Leibchen, Ballgröße 5
- `sc27-299` · Standards: Ecke und Freistoß – als Wettkampf (U15–Senioren) · Abschluss · 15 min · 6–10 Spieler · 60 × 39 m · Material: 1 Ball pro Paar, 8 Hütchen, 4 Leibchen, Ballgröße 5 · auffällig: Material

## 5. Nicht maschinell auswertbar

9 Übungen haben keine Rechteckangabe als Feldgröße (Halbfeld, Strafraum, Kreis, Dreieck oder Stationsgröße je Paar/Gruppe). Die Flächenregel wird dort übersprungen; die Feldgröße ist in der Sichtprüfung zu beurteilen:

- `sc27-007` · Pass durch das Partnertor · Je Paar 8 × 4 m
- `sc27-008` · Passdreieck mit Positionswechsel · Dreieck mit 8 m Seitenlänge
- `sc27-020` · Ball schützen und lösen · 6 × 6 m je Paar
- `sc27-029` · Ruhiges Partnerpassen · Je Paar 8 × 4 m
- `sc27-030` · Passkreis mit kurzem Rückblick · Kreis etwa 8 m Durchmesser
- `sc27-032` · Passfolge im Dreieckstakt · Dreieck mit 10 m Seitenlänge
- `sc27-035` · Abschluss nach Zuspiel in den Lauf · Halbfeld mit einem Tor
- `sc27-037` · Spiel auf zwei Tore mit Torhütern · Halbfeld mit zwei Toren
- `sc27-040` · Eckball: kurzer und weiter Weg · Strafraum mit einem Tor

## 6. Reproduktion

```
npm run catalog:audit
npm run catalog:validate
npm test
```

`catalog:validate` prüft weiterhin Schema und Grundregeln und gibt die Regelprüfung nur zusammenfassend aus; sie bricht den Lauf nicht ab.
