# Scouting: Datenschutz

Stand: 27.12.2026. Diese Notiz ersetzt die Entscheidung vom 18.12.2026 („kein Spielerbezug, keine Personendaten“) für das Scouting-Modul. Grundlage der Festlegungen ist das [Designdokument](superpowers/specs/2026-12-27-scouting-spieler-design.md) §2. Die Bestätigung durch den Verein steht aus.

## Zweck

Interne Kader- und Transfervorbereitung des Vereins. Es werden personenbezogene Daten Dritter gespeichert (Name, Geburtsjahr, Kontakt, Verein).

## Gespeicherte Daten

Je Spieler: Name, Geburtsjahr, Position, Fuß, Größe, aktueller Verein und Mannschaft, Telefon, E-Mail, Social Media, Status, Bewertung, Quelle. Je Notiz: Datum, Gegner, Freitext.

## Sichtbarkeit

- Sichtbar für den Ersteller.
- Bei Teilung zusätzlich für die Trainer der geteilten Mannschaft (nur lesen). Die Vereinsadministration sieht alle Spieler des Vereins.
- Geändert und gelöscht wird nur durch den Ersteller.
- Trainer ohne Bezug und fremde Vereine haben keinen Zugriff; Spieler haben keinen Zugriff auf das Modul.

## Aufbewahrung und Löschung

- Keine automatische Löschung; Einträge bleiben bis zur manuellen Löschung durch den Ersteller.
- Bei harter Kontolöschung werden eigene Spieler samt Notizen gelöscht (wie Trainingseinheiten und Taktikbretter).
- Der Datenexport enthält die eigenen Spieler samt Notizen.
