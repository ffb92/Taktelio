# Wochenansicht: Einstieg aus der Terminliste

Stand: 31.12.2026. Verifikation des Umschalters `Liste | Woche`, des Zustands
über den Wechsel und der Bedienung auf Desktop und Mobil.

## Verdrahtung

- `src/components/Events.jsx`: Die Ansicht (`view`) kommt aus
  `localStorage['taktelio.events.view']` (`list` als Rückfall, Vorbelegung
  `Liste`). Der Umschalter ist eine Segmented Control (`role="group"`,
  `aria-label="Darstellung der Termine"`) aus zwei nativen Buttons `Liste` und
  `Woche` mit `aria-pressed`. Der Wechsel speichert die Wahl auf dem Gerät.
- Filter: `filter` (Mannschaft) bleibt in `Events` und wird beiden Ansichten
  gereicht (`teamFilter` an `EventsWeek`). Ein Wechsel in beide Richtungen
  behält die gewählte Mannschaft.
- Woche: `weekStart` gehört `Events` und wird an `EventsWeek` durchgereicht;
  ohne Steuerung von außen merkt sich `EventsWeek` die Woche weiter selbst.
  Beim Wechsel `Liste → Woche → Liste → Woche` bleibt die zuletzt angezeigte
  Woche erhalten.
- Rückweg: `Liste` im Umschalter sowie `Zur Liste wechseln` im Fehlerzustand.

## Manueller Testdurchlauf

Aufbau: Vite-Dev-Server mit der echten `Events`-Komponente, echten Styles und
derselben `shared/events.mjs`-Datumsrechnung; `/api` wurde lokal mit
Seed-Antworten in der Form von `GET /api/teams`, `GET /api/events`,
`GET /api/events/week` und `GET /api/events/open` beantwortet (zwei
Mannschaften, Termine mit Rückmeldungen und Notizen, Serien-/Spieltermine,
abgesagter Termin, überfüllter Tag, leere Folgewoche, vergangener Termin).
Kein Schreibvorgang, keine Produktionsdaten.

### Desktop 1440 × 900

| Prüfpunkt | Ergebnis |
|---|---|
| Einstieg aus der Liste in einem Klick | OK. `Liste` hat `aria-pressed="true"`, Klick auf `Woche` zeigt das 7-Spalten-Raster; Umschalter bleibt sichtbar. |
| Rückweg zur Liste | OK. Ein Klick auf `Liste`; Liste unverändert sortiert (8 anstehend, „Vergangene Termine (1)“). |
| Filter wird mitgenommen | OK. `U15` in der Liste gewählt, Wechsel in die Woche zeigt nur den U15-Termin (7 Spalten bleiben, Pill „1 Termin in dieser Woche“), zurück in der Liste bleibt `U15`. |
| Wochenwechsel | OK. Pfeile wechseln die Woche (KW 53 → KW 1 → KW 53), „Diese Woche“ setzt zurück und ist auf der laufenden Woche deaktiviert. |
| Gewählte Woche über den Wechsel | OK. In KW 1 auf `Liste` und zurück auf `Woche` zeigt weiterhin KW 1 (leer), nicht wieder die laufende Woche. |
| Termin mit Rückmeldungen | OK. Karte „Abschlusstraining“ öffnet den Detaildialog mit „4 zu · 1 vielleicht · 1 ab · 2 offen“, allen 8 Roster-Personen, Notizen („Komme 10 Minuten später.“, „Krank“) und „Noch offen“ (Emil). Escape schließt, die Wochenansicht bleibt stehen. |
| Leere Woche | OK. Hinweiszeile mit „Termin anlegen“, 7 Leer-Spalten, Pill ausgeblendet. |
| Tastatur | OK. Fokus auf `Liste`, Tab erreicht `Woche` mit sichtbarem Fokusring; Enter auf `Liste` und Leertaste auf `Woche` wechseln die Ansicht, `aria-pressed` folgt. |
| Konsole/Overflow | OK. Keine Fehler (`window.__errs` leer), kein horizontaler Overflow bei 1440 px. |

### Mobil 390 × 844 (DPR 2)

| Prüfpunkt | Ergebnis |
|---|---|
| Umschalter | OK. Volle Breite (358 px), zwei Segmente à 173 × 44 px, Filter darunter; kein horizontaler Overflow in Liste und Woche. |
| Einstieg/Rückweg | OK. Ein Tipp auf `Woche` zeigt die gestapelte Wochenansicht (7 Spalten à 358 px), ein Tipp auf `Liste` die unveränderte Liste (8 anstehend). |
| Wochenansicht | OK. Pfeile 44 × 44 px, Pill „8 Termine in dieser Woche“, leere Woche mit Hinweis und 7 Leer-Spalten. Datumsbereich über den Jahreswechsel wird wie festgelegt auf `28.12.2026–03.01…` gekürzt (Ellipsis, kein Overflow). |

Screenshots der Durchläufe: `desktop-liste.png`, `desktop-woche.png`,
`desktop-termindialog.png`, `desktop-leere-woche.png`, `mobil-liste.png`,
`mobil-woche.png` (Anhänge der Kanban-Karte).

## Automatisierte Tests

- `tests/events-week-ui.test.mjs`: vorhandene Fälle deckten Umschalter und
  Rückweg bereits ab. Neu:
  `Umschalter: Ein Klick aus der Liste zeigt die Woche, Filter und gewählte Woche bleiben erhalten`
  prüft Ein-Klick-Einstieg, native fokussierbare Buttons im beschrifteten
  Group-Container, Filtermitnahme in beide Richtungen und die erhaltene Woche
  beim Wechsel `Woche → Liste → Woche`.
- Lauf: `node --import tsx --test tests/events-week-ui.test.mjs` 16/16 grün;
  `npm test` 536/536 grün; `npm run lint`, `npm run typecheck`,
  `npm run build` grün.

## Grenzen dieses Durchlaufs

- Kein Lauf gegen Produktion: im `browser_vault` ist kein Login gespeichert,
  die Live-Probe war deshalb nicht möglich. Backend, Datenbank und echte
  Produktionsdaten sind nicht Teil der Prüfung; die Antworten waren lokal
  geseedet, aber in der API-Form der oben genannten Endpunkte.
- Mobil wurde die Tastaturbedienung nicht gesondert geprüft (nur Desktop).
