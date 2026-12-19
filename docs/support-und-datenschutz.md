# Support- und Datenschutzseite

Stand 18.12.2026. Öffentliche Seiten der App, erreichbar ohne Anmeldung. Inhaltliche Quelle für Export und Löschung sind [datenexport.md](datenexport.md), [loeschstrategie.md](loeschstrategie.md), [harte-kontoloeschung.md](harte-kontoloeschung.md), `worker/account.mjs` und die Migrationen `20261218233000_user_data_export.sql` und `20261219000000_account_hard_delete.sql`.

## Routen

| Route | Inhalt | Komponente |
| --- | --- | --- |
| `/hilfe` | Hilfe mit FAQ und Kontakt | `src/components/SupportPage.jsx` |
| `/support` | Alias auf `/hilfe` | `src/lib/support.js` (`PUBLIC_PAGES`) |
| `/datenschutz` | Datenschutzhinweise (Entwurf) | `src/components/PrivacyPage.jsx` |

`src/App.jsx` löst die Routen vor der Anmeldung auf: Auf diesen Pfaden wird keine Sitzung geladen und kein `/api/*`-Aufruf gemacht. Ein unbekannter Pfad fällt wie bisher in die App zurück. `vercel.json` schreibt die Pfade auf `/index.html` um (Vite-Preview und Dev-Server liefern ohnehin `index.html` für unbekannte Pfade).

## Aufbau und Gestaltung

- `src/components/InfoLayout.jsx`: Kopf (Brand, Navigation Hilfe/Datenschutz), dunkler Kopfbereich `PageHero` (Platzgrün `--sidebar`, `pitch-lines`, Limette), `DraftNote`, `PageToc` und Fußzeile. Verwendet dieselben Tokens und Dateien wie die App (`Barlow Condensed` für Überschriften, Karten mit `border-border`, `bg-card`).
- `SupportPage.jsx`: Kontaktkarte steht auf jeder Breite vor den Fragen; FAQ als native `details`-Elemente (Maus- und Tastaturbedienung ohne JS, `summary` mit eigenem Chevron, Marker in `src/index.css` ausgeblendet). Auf Mobil erscheinen die FAQ gestapelt, das Schnellzugriff-Raster rutscht unter den Inhalt (lg/xl).
- `PrivacyPage.jsx`: Sprungverzeichnis (mobil als `details`, ab `xl` klebend links), Inhalt in einer weißen Spalte mit max. Lesebreite, neun Abschnitte von „Verantwortlich“ bis „Noch zu prüfen“.
- `InfoPage.jsx` setzt `document.title` je Route („Hilfe und Support · Taktelio“, „Datenschutz · Taktelio“).
- Beide Seiten haben einen Sprunglink „Zum Inhalt springen“.

## Einstiege

- Anmeldeseite: Fußzeile mit „Hilfe und Support“ und „Datenschutz“ (`src/components/Auth.jsx`).
- Angemeldete App: Konto-Menü (Sidebar bzw. Avatar) mit „Hilfe und Support“ und „Datenschutz“ (`src/components/AppShell.jsx`).
- Profil, rechte Spalte: Karten „Datenexport“ (Schaltfläche lädt `GET /api/account/export` als Datei herunter), „Hilfe und Rechtliches“ (Links auf beide Seiten) und in der Karte „Konto löschen“ der Link „Was genau gelöscht wird“ auf `/hilfe#konto-loeschen` (`src/components/Profile.jsx`).
- Fußzeile und Kopf jeder Infoseite verlinken sich gegenseitig und auf „Zur Anmeldung“ bzw. die Startseite.

## Kontaktweg

`support@taktelio.app` (Konstante `SUPPORT_EMAIL` in `src/lib/support.js`, `mailto:` mit Betreff). Die Adresse ist eine Betreiberentscheidung und im Repository sonst nirgends belegt. **Vor dem öffentlichen Betrieb muss das Postfach eingerichtet oder auf eine vorhandene Adresse weitergeleitet werden**; bis dahin ist der Kontaktweg nicht getestet. Ein zweiter, bereits umgesetzter Weg ist „Problem melden“ in der Übungsansicht (`POST /api/exercise-report`, Mail an `EXERCISE_REPORT_EMAIL`, falls gesetzt).

## Textliche Festlegungen (Abgleich mit der Umsetzung)

- Export: `GET /api/account/export` nur mit bestätigter Sitzung, JSON `taktelio-datenexport-JJJJ-MM-TT.json`, 10-MB-Grenze, kein ZIP, Profilbild nur als Änderungszeitpunkt. Nicht enthalten: Daten Dritter, an Dritte gerichtete Einladungen, KI-Anfragen, Passwörter/Tokens. Schaltfläche im Profil ruft die Route per `fetch` ab und speichert den Blob; Fehler kommen als Toast.
- Löschung: `POST /api/account/delete` mit `{confirm:true, confirmation:"LÖSCHEN"}`. Reihenfolge Inhaber-Prüfung → weiche Löschung → `purge_account_data` → Avatar → Auth-Admin-Delete → Logout. Die Seiten nennen die Tippbestätigung `LÖSCHEN`, die Inhaber-Sperre, was gelöscht wird (Konto, Profil, Profilbild, Mitgliedschaften, Kader, Rückmeldungen, persönliche Trainingseinheiten, Kontaktfeld der Übungsmeldungen, Einladungen und Versandzeilen an die eigene Adresse, KI-Planinhalt) und was ohne Personenbezug bleibt (Termine, Serien, Mannschaften, Vereinsübungen, offene Einladungen anderer, Übungsmeldungen ohne Kontakt, KI-Abrechnungszeilen).
- Profiltext zur Löschung, Tippbestätigung und Karte „Datenexport“ stammen aus dieser Aufgabe und der Umsetzung der harten Löschung; beide Texte verweisen auf dieselben Ziele.
- Sicherungen: wöchentlich, 8 Wochen Aufbewahrung (`docs/runbook-backup-restore.md`), auf der Datenschutzseite als möglicher Restzeitraum nach der Löschung genannt.

## Offene Punkte vor Veröffentlichung

Rechtlich (auf der Datenschutzseite unter „Noch zu prüfen“ sichtbar):

1. Freitextinhalte mit Namen (Terminnotizen, Übungstexte, Meldungstexte) werden nicht automatisch bereinigt; Ansprechperson und Ablauf für manuelle Sichtung fehlen.
2. Versandprotokoll: Zeilen an die gelöschte Adresse werden gelöscht; ob Vereine Nachweise brauchen, ist rechtlich zu prüfen.
3. Rechtliche Bewertung insgesamt (Art. 17 DSGVO, berechtigtes Interesse an Vereinshistorie, minderjährige Spieler, Aufbewahrungsfristen).
4. Vollständige Postanschrift des Verantwortlichen und Pflichtangaben nach Art. 13 DSGVO; ein Impressum gibt es noch nicht.
5. Zuordnung der Rechtsgrundlagen nach Art. 6 DSGVO je Zweck.
6. Aufbewahrungsfristen für Vereinsinhalte.

Betrieblich:

7. Postfach `support@taktelio.app` einrichten oder Weiterleitung bestätigen.
8. Migrationen `20261218233000_user_data_export.sql` und `20261219000000_account_hard_delete.sql` sind seit 19.12.2026 in Produktion angewendet. `SUPABASE_SERVICE_ROLE_KEY` ist seit 19.12.2026 in Vercel für Production gesetzt; ohne ihn scheitert die Kontolöschung mit 503. Der Datenexport braucht den Schlüssel nicht. Ein vollständiger Löschlauf in Produktion ist noch nicht geprüft.
9. Die Vercel-Rewrites für `/hilfe`, `/support`, `/datenschutz` sind lokal mit `vite preview` geprüft, nicht auf Vercel.

## Prüfung

- `tests/info-pages.test.mjs`: Routenerkennung, Laden ohne API-Aufruf, Titel, Kontaktweg, FAQ-Kernfragen (Anmeldung, Export, Kontolöschung, Support), Lösch- und Exportangaben, Entwurfshinweis, alle internen Links und Sprungmarken.
- `npm run build`, `eslint` auf den geänderten Dateien und `typecheck` laufen ohne Fehler.
- Sichtprüfung mit `vite preview`: `/hilfe` und `/datenschutz` bei 1280 px und 390 px (kein horizontaler Überlauf, `details`/FAQ, Sprungverzeichnis, Fußzeile).
- Nicht geprüft: echte Browser gegen das Vercel-Deployment, echter Download gegen Produktionsdaten, Mailzustellung an `support@taktelio.app`.
