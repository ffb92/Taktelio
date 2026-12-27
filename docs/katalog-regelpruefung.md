# Katalog-Regelprüfung je Altersgruppe

Katalogversion `fda14857` · 300 Übungen · Regelwerk-Version 1 · Stichprobe Seed 20261218, 12 je Altersgruppe

Erzeugt mit `npm run catalog:audit`; prüft ausschließlich lesend und verändert keine Übung.

## 1. Ergebnis

- Geprüfte Übungen: **300**
- Übungen mit mindestens einem Verstoß: **0** (0,0 %)
- Verstöße insgesamt: **0**
- Verstöße je Regel: Dauer 0, Spieler/Feld 0, Material 0, Feldlänge 0, Ballgröße 0, Kopfball 0, Spielform 0
- Das Regelwerk ist ein Planungskorridor (Heuristik) und keine DFB-Regel; die Schwellen stehen in `scripts/catalog-rules.mjs` und sind fachlich zu bestätigen.

### 1.1 Übungen und Verstöße je Altersgruppe

| Altersgruppe | Übungen | mit Verstoß | Verstöße | Dauer | Spieler/Feld | Material | Feldlänge | Ballgröße | Kopfball | Spielform |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| U9 | 90 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| U11 | 226 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| U13 | 267 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| U15 | 215 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| U17 / U19 | 62 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Senioren | 62 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| **Summe (Mehrfachnennungen)** | 922 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |

Eine Übung zählt bei jeder Altersgruppe, die sie laut Altersbereich bedient; deshalb sind die Spaltensummen größer als die Zahl der Übungen.

### 1.2 Verstöße pro Regel

| Regel | Schlüssel | Prüfung | Verstöße | betroffene Übungen |
|---|---|---|---:|---:|
| Dauer | `duration_window` | Dauer außerhalb des Zeitkorridors der Altersgruppe und Phase | 0 | 0 |
| Spieler/Feld | `players_per_field` | Zu viele Teilnehmende für die Feldfläche | 0 | 0 |
| Material | `required_material` | Pflichtmaterial fehlt (Ball oder Tor) | 0 | 0 |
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

Keine Auffälligkeiten.

## 4. Stichprobe für die Fachprüfung

Ziehung: je Altersgruppe 12 Übungen, mindestens eine je Phase, danach zufällig mit Seed 20261218. Gleicher Seed und gleicher Katalog ergeben dieselbe Liste. Vollständige Angaben in `docs/katalog-stichprobe.json`.

### U9 (12 von 90 Übungen)

- `tk-008` · Ball unter der Brücke · Einstieg · 8 min · 4–12 Spieler · 24 × 16 m · Material: 1 Ball je Kind, 12 Hütchen für 5 Hütchentore, 4 Leibchen
- `tk-027` · Vier-Flächen-Ball · Einstieg · 10 min · 4–16 Spieler · 26 × 16 m · Material: 1 Ball je Kind, 4 Hütchen, 4 Leibchen
- `tk-038` · Passspiegel · Einstieg · 10 min · 4–12 Spieler · 26 × 16 m · Material: 1 Ball je Paar, 4 Hütchen, 4 Leibchen
- `tk-069` · Orientierungs-Annahme · Hauptteil · 12 min · 6–12 Spieler · 28 × 18 m · Material: 1 Ball je Paar, 4 Hütchen, 2 Leibchen
- `tk-105` · Torschuss-Staffel · Abschluss · 12 min · 4–12 Spieler · 26 × 18 m · Material: 2 Bälle, 4 Hütchen, 2 Minitore
- `tk-144` · Freilaufen mit Namen-Ruf · Einstieg · 12 min · 4–12 Spieler · 30 × 20 m · Material: 1 Ball je Gruppe, 8 Hütchen, 4 Leibchen
- `tk-149` · Raum-Dribbler · Hauptteil · 12 min · 4–12 Spieler · 32 × 20 m · Material: 2 Bälle, 8 Hütchen, 4 Leibchen
- `tk-191` · 1 gegen 1 auf die Linie · Hauptteil · 12 min · 2–4 Spieler · 24 × 14 m · Material: 1 Ball je Paar, 6 Hütchen, 2 Hütchentore, 2 Leibchen
- `tk-258` · Spiel mit Ballzauber · Spielform · 15 min · 6–12 Spieler · 30 × 18 m · Material: 4 Bälle, 8 Hütchen, 4 Leibchen, 2 Minitore
- `tk-269` · Torwart-Aufwärmen · Einstieg · 10 min · 2–4 Spieler · 20 × 15 m · Material: 1 Ball, 1 Tor mit Torwart, 4 Hütchen
- `tk-279` · Hürden-Hüpfer · Einstieg · 12 min · 4–14 Spieler · 28 × 18 m · Material: 1 Ball je Kind, 6 kleine Hürden, 6 Hütchen, 4 Leibchen
- `tk-289` · Fang-und-Ball-Spiel · Spielform · 15 min · 6–12 Spieler · 34 × 20 m · Material: 2 Bälle, 8 Hütchen, 2 Leibchenfarben, 4 Markierungshütchen

### U11 (12 von 226 Übungen)

- `tk-030` · Wurf-Annahme-Stopp · Hauptteil · 10 min · 4–12 Spieler · 24 × 16 m · Material: 1 Ball je Paar, 4 Hütchen, 4 Leibchen
- `tk-045` · Rondo 4 gegen 1 · Hauptteil · 12 min · 5–6 Spieler · 16 × 12 m · Material: 1 Ball, 4 Hütchen, 2 Leibchen
- `tk-053` · Pass unter Zeitlimit · Hauptteil · 15 min · 6–12 Spieler · 30 × 20 m · Material: 2 Bälle, 8 Hütchen, 4 Leibchen
- `tk-069` · Orientierungs-Annahme · Hauptteil · 12 min · 6–12 Spieler · 28 × 18 m · Material: 1 Ball je Paar, 4 Hütchen, 2 Leibchen
- `tk-084` · Annahme-Vorbereiter · Abschluss · 15 min · 4–10 Spieler · 28 × 18 m · Material: 1 Ball je Paar, 4 Hütchen, 2 Minitore
- `tk-086` · Zielschuss-Fenster · Einstieg · 12 min · 4–12 Spieler · 28 × 18 m · Material: 1 Ball je Spieler, 4 Hütchen, 8 Hütchen für 4 Torfenster, 2 Minitore
- `tk-146` · Freilauf-Doppelpass · Hauptteil · 15 min · 6–12 Spieler · 36 × 22 m · Material: 1 Ball je Gruppe, 8 Hütchen, 4 Leibchen
- `tk-209` · Mittelfeldpressing · Hauptteil · 15 min · 6–12 Spieler · 36 × 24 m · Material: 2 Bälle, 10 Hütchen, 8 Leibchen
- `tk-236` · Vier-Tore-Spiel · Spielform · 18 min · 8–16 Spieler · 56 × 36 m · Material: 2 Bälle, 4 Minitore, 10 Hütchen, 14 Leibchen
- `tk-244` · Kasten-Spiel · Spielform · 15 min · 6–12 Spieler · 42 × 30 m · Material: 2 Bälle, 1 großer Kasten als Tor (6 × 4 m), 8 Hütchen, 8 Leibchen
- `tk-261` · Ecken-Ablauf · Hauptteil · 15 min · 6–12 Spieler · 40 × 30 m · Material: 1 Ball, 1 Tor mit Torwart, 8 Hütchen, 4 Leibchen
- `tk-296` · Frequenz-Sprint · Hauptteil · 12 min · 4–12 Spieler · 30 × 20 m · Material: 1 Ball je Spieler, 2 Koordinationsleitern, 6 Hütchen

### U13 (12 von 267 Übungen)

- `tk-033` · Technik-Karussell · Hauptteil · 15 min · 4–16 Spieler · 30 × 20 m · Material: 1 Ball je Kind, 12 Hütchen, 4 Leibchen
- `tk-049` · Druck-Pass ins Freie · Hauptteil · 15 min · 6–12 Spieler · 30 × 20 m · Material: 1 Ball, 4 Hütchen, 2 Leibchen
- `tk-053` · Pass unter Zeitlimit · Hauptteil · 15 min · 6–12 Spieler · 30 × 20 m · Material: 2 Bälle, 8 Hütchen, 4 Leibchen
- `tk-086` · Zielschuss-Fenster · Einstieg · 12 min · 4–12 Spieler · 28 × 18 m · Material: 1 Ball je Spieler, 4 Hütchen, 8 Hütchen für 4 Torfenster, 2 Minitore
- `tk-088` · Abschluss aus dem Lauf · Hauptteil · 15 min · 4–10 Spieler · 24 × 16 m · Material: 1 Ball je Spieler, 4 Hütchen, 2 Minitore
- `tk-144` · Freilaufen mit Namen-Ruf · Einstieg · 12 min · 4–12 Spieler · 30 × 20 m · Material: 1 Ball je Gruppe, 8 Hütchen, 4 Leibchen
- `tk-164` · Dreierübung · Hauptteil · 15 min · 6–10 Spieler · 30 × 22 m · Material: 2 Bälle, 6 Hütchen, 1 Tor, 6 Leibchen
- `tk-175` · Drei-Linien-Aufbau · Hauptteil · 15 min · 6–12 Spieler · 44 × 28 m · Material: 2 Bälle, 8 Hütchen, 4 Leibchen
- `tk-230` · Verlagerung nach Umschalt · Hauptteil · 15 min · 6–10 Spieler · 36 × 24 m · Material: 2 Bälle, 8 Hütchen, 6 Leibchen
- `tk-246` · Spiel mit Anspielern · Spielform · 18 min · 8–16 Spieler · 35 × 18 m · Material: 2 Bälle, 4 Leibchen, 4 Hütchen, 2 Minitore
- `tk-267` · Einwurf im Zwei-Takt · Hauptteil · 12 min · 6–12 Spieler · 32 × 22 m · Material: 1 Ball, 1 Tor mit Torwart, 6 Hütchen, 4 Leibchen
- `tk-300` · Staffel-Sprint · Abschluss · 12 min · 4–12 Spieler · 30 × 20 m · Material: 1 Ball je Staffel, 8 Hütchen, 2 Mini-Tore, 4 Leibchen

### U15 (12 von 215 Übungen)

- `tk-033` · Technik-Karussell · Hauptteil · 15 min · 4–16 Spieler · 30 × 20 m · Material: 1 Ball je Kind, 12 Hütchen, 4 Leibchen
- `tk-040` · Passdreieck mit Lauf · Hauptteil · 12 min · 4–9 Spieler · 24 × 16 m · Material: 1 Ball je Dreiergruppe, 3 Hütchen, 4 Leibchen
- `tk-135` · Überzahl-Ballbesitz · Spielform · 18 min · 8–16 Spieler · 36 × 22 m · Material: 1 Ball, 8 Hütchen, 4 Leibchen, 2 Minitore
- `tk-142` · Ballbesitz-Finale · Abschluss · 15 min · 8–12 Spieler · 36 × 22 m · Material: 1 Ball, 8 Hütchen, 4 Leibchen, 2 Minitore
- `tk-152` · Drehzahl · Hauptteil · 15 min · 4–10 Spieler · 30 × 20 m · Material: 1 Ball je Paar, 6 Hütchen, 4 Leibchen
- `tk-161` · 4 gegen 3 · Hauptteil · 18 min · 6–12 Spieler · 36 × 24 m · Material: 2 Bälle, 8 Hütchen, 1 Tor, 3 Leibchen
- `tk-179` · Sechser zwischen den Linien · Hauptteil · 18 min · 8–16 Spieler · 52 × 32 m · Material: 2 Bälle, 8 Hütchen, 6 Leibchen
- `tk-190` · Seitliches Verteidigen · Einstieg · 12 min · 2–4 Spieler · 30 × 20 m · Material: 1 Ball je Paar, 8 Hütchen, 2 Leibchen
- `tk-215` · Pressing-Spiel · Spielform · 18 min · 8–16 Spieler · 40 × 28 m · Material: 2 Bälle, 4 Mini-Tore, 12 Leibchen
- `tk-217` · Gegenpressing-Spiel · Spielform · 20 min · 8–16 Spieler · 44 × 30 m · Material: 3 Bälle, 4 Mini-Tore, 12 Leibchen
- `tk-234` · Linien-Spiel · Spielform · 18 min · 8–12 Spieler · 52 × 34 m · Material: 2 Bälle, 12 Hütchen für die Linien, 8 Leibchen
- `tk-237` · Halbfeld 8 gegen 8 · Spielform · 20 min · 8–16 Spieler · 70 × 50 m · Material: 3 Bälle, 2 Tore, 2 Torhüter-Leibchen, 14 Leibchen, 8 Hütchen für die Abseitslinie

### U17 / U19 (12 von 62 Übungen)

- `tk-073` · Annahme mit Gegner im Rücken · Hauptteil · 15 min · 6–12 Spieler · 30 × 20 m · Material: 1 Ball je Paar, 4 Hütchen, 2 Leibchen
- `tk-083` · Kontakt-Fenster · Spielform · 20 min · 8–16 Spieler · 40 × 25 m · Material: 1 Ball, 8 Hütchen, 4 Leibchen
- `tk-112` · Flanke gegen Gegner · Hauptteil · 18 min · 6–12 Spieler · 32 × 22 m · Material: 2 Bälle, 4 Hütchen, 4 Leibchen, 1 Tor mit Torwart
- `tk-124` · Ballgeschiebe · Einstieg · 12 min · 6–8 Spieler · 24 × 16 m · Material: 1 Ball, 4 Hütchen, 4 Leibchen
- `tk-136` · Ballbesitz mit Toren · Spielform · 20 min · 8–16 Spieler · 40 × 25 m · Material: 1 Ball, 8 Hütchen, 4 Leibchen, 2 Minitore
- `tk-200` · Defensiv-Duell · Hauptteil · 18 min · 6–12 Spieler · 40 × 30 m · Material: 2 Bälle, 10 Hütchen, 2 Hütchentore, 6 Leibchen
- `tk-210` · Pressing im Halbfeld · Hauptteil · 18 min · 8–16 Spieler · 40 × 28 m · Material: 2 Bälle, 12 Hütchen, 10 Leibchen
- `tk-230` · Verlagerung nach Umschalt · Hauptteil · 15 min · 6–10 Spieler · 36 × 24 m · Material: 2 Bälle, 8 Hütchen, 6 Leibchen
- `tk-265` · Freistoß-Finte · Hauptteil · 15 min · 6–12 Spieler · 45 × 30 m · Material: 1 Ball, 1 Tor mit Torwart, 6 Hütchen, 4 Leibchen
- `tk-266` · Standards-Wettbewerb · Abschluss · 15 min · 6–12 Spieler · 50 × 32 m · Material: 2 Bälle, 2 Tore mit Torwart, 8 Hütchen, 4 Leibchen
- `tk-272` · Herausspielen · Hauptteil · 15 min · 4–8 Spieler · 36 × 24 m · Material: 2 Bälle, 1 Tor mit Torwart, 6 Hütchen, 2 Leibchen
- `tk-295` · Dribbel-Sprint-Duell · Hauptteil · 15 min · 4–12 Spieler · 30 × 20 m · Material: 1 Ball je Paar, 8 Hütchen, 4 Leibchen

### Senioren (12 von 62 Übungen)

- `tk-079` · Annahme unter Zeitlimit · Hauptteil · 15 min · 6–10 Spieler · 24 × 16 m · Material: 1 Ball je Paar, 4 Hütchen, 4 Leibchen
- `tk-107` · Abschluss-Duell · Abschluss · 15 min · 6–10 Spieler · 24 × 16 m · Material: 1 Ball, 4 Hütchen, 2 Minitore
- `tk-122` · Kopfball-Torspiel · Spielform · 18 min · 8–16 Spieler · 40 × 25 m · Material: 1 Ball, 8 Hütchen, 4 Leibchen, 2 Tore
- `tk-129` · Ballbesitz mit Orientierung · Hauptteil · 18 min · 8–12 Spieler · 30 × 20 m · Material: 1 Ball, 6 Hütchen, 4 Leibchen
- `tk-165` · Überzahl am Flügel · Hauptteil · 15 min · 6–12 Spieler · 36 × 24 m · Material: 2 Bälle, 8 Hütchen, 1 Tor, 8 Leibchen
- `tk-169` · 4 gegen 3 mit Torhüter · Spielform · 20 min · 8–16 Spieler · 44 × 28 m · Material: 2 Bälle, 8 Hütchen, 2 Tore, 10 Leibchen
- `tk-188` · Verlagerungs-Spiel · Spielform · 20 min · 8–16 Spieler · 56 × 36 m · Material: 2 Bälle, 2 Mini-Tore, 8 Hütchen, 8 Leibchen
- `tk-238` · 2 gegen 2 auf vier Minitore · Spielform · 18 min · 4–8 Spieler · 32 × 22 m · Material: 2 Bälle, 4 Minitore, 6 Hütchen, 8 Leibchen
- `tk-248` · Spiel mit drei Toren · Spielform · 20 min · 8–16 Spieler · 40 × 16 m · Material: 2 Bälle, 4 Leibchen, 6 Hütchen, 3 Minitore
- `tk-265` · Freistoß-Finte · Hauptteil · 15 min · 6–12 Spieler · 45 × 30 m · Material: 1 Ball, 1 Tor mit Torwart, 6 Hütchen, 4 Leibchen
- `tk-272` · Herausspielen · Hauptteil · 15 min · 4–8 Spieler · 36 × 24 m · Material: 2 Bälle, 1 Tor mit Torwart, 6 Hütchen, 2 Leibchen
- `tk-291` · Antritt nach Signal · Einstieg · 10 min · 4–12 Spieler · 24 × 16 m · Material: 1 Ball je Spieler, 8 Hütchen, 4 Leibchen

## 5. Nicht maschinell auswertbar

Alle Feldgrößen sind als Rechteck angegeben.

## 6. Reproduktion

```
npm run catalog:audit
npm run catalog:validate
npm test
```

`catalog:validate` prüft weiterhin Schema und Grundregeln und gibt die Regelprüfung nur zusammenfassend aus; sie bricht den Lauf nicht ab.
