# Brief: Website für Taktelio

Stand: 27.12.2026. Entscheidungen von Benni aus der Grill-runde.

## Zweck

Öffentliche Startseite, mit der Taktelio beworben werden kann (Link in Anschreiben, Social Media, Flyern, Mails). Besucher verstehen in wenigen Sekunden, was Taktelio für Fußballtrainer tut, und landen mit einem Klick in der App zur Registrierung oder Anmeldung.

## Entscheidungen

| Thema | Entscheidung |
|---|---|
| Platzierung | `https://www.taktelio.app/` wird die Startseite (Website). Die App zieht auf `/app` um. |
| Zielgruppe | Trainer (Jugend und Breitensport) zuerst; Verein als Zusatznutzen im eigenen Abschnitt. |
| Kosten | Keine Aussage zu Kosten, keine Preise, kein „kostenlos“. Nur Funktionen und Registrierung. CTA z. B. „Jetzt starten“ / „Konto erstellen“ → `/app`. |
| Impressum und Datenschutz | Beide verlinkt. Impressum als eigene Seite; Angaben (Name, Anschrift, Kontakt) liefert Benni nach, bis dahin Platzhalter und nicht veröffentlichen. Datenschutz ist die vorhandene Seite `/datenschutz` (Entwurf). |
| Bilder | Echte App-Screenshots mit Testkonto und Testdaten, keine echten Spielernamen, kein erfundener Text, keine erfundenen Zahlen oder Stimmen. |
| Sprache | Deutsch. |

## Inhalt der Startseite (Rahmen)

- Kopf mit Logo, Abschnittsnavigation, „Anmelden“ und „Jetzt starten“ (beides `/app`).
- Hero: Nutzenversprechen für Trainer, ein Satz Erklärung, CTA, echtes Screenshot.
- Funktionen: KI-Trainingsplan, Übungsbibliothek (300 selbst geschriebene Übungen), Termine und Anwesenheit, Aufstellung und Taktikboard, Verein und Mannschaften.
- Ablauf in drei Schritten: Training beschreiben, Entwurf prüfen und anpassen, speichern und am Platz nutzen.
- Verein: gemeinsam planen, Übungen und Taktik teilen, Termine mit Zu- und Absage.
- Abschluss-CTA auf `/app`.
- Fußzeile: Anmelden, Hilfe, Datenschutz, Impressum.

## Technik

- Statische Seite (HTML, CSS, wenig JS) im vorhandenen Taktelio-Repo und Vercel-Projekt, kein externer Dienst, keine Tracker, keine externen Webfonts (Barlow und Barlow Condensed lokal).
- Bestehende App-Funktionen bleiben; nur die Pfade ändern sich (`/app`), Info-Seiten `/hilfe`, `/support`, `/datenschutz` bleiben erreichbar.
- Keine neuen Funktionen, keine Abhängigkeiten, keine Preisangaben, keine erfundenen Produktversprechen.
