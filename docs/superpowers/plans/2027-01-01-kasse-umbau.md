# Kasse-Umbau nach SpielerPlus-Vorbild — Umsetzungsplan

**Goal:** Die Kassenseite bekommt den in `docs/superpowers/specs/2027-01-01-kasse-umbau-design.md` festgelegten Aufbau (großer Kassenstand, Unterreiter Beiträge/Ein-/Ausgaben/Meine Kasse, Kennzahlen, Beitrag-Detail mit Bezahldatum, Farbknöpfe, Tagesgruppen, Filter).

**Architecture:** Reine Rechen- und Gruppierungsregeln als exportierte Funktionen in `shared/cash.mjs`, Oberfläche in `src/components/Cash.jsx` mit bestehenden Bausteinen (`Dialog`, `Card`, `Button`, `Input`), keine Änderung an Worker oder Datenbank. `GET /api/cash` liefert weiterhin `{teamId,teamName,stand,fees,entries}`; `PATCH /api/cash/charges` mit `{feeId,userId,status,paidOn,note}` bleibt der einzige Schreibweg für Zahlungen; `GET /api/cash/mine` für „Meine Kasse“.

**Tech Stack:** React/Vite, Tailwind, shadcn/ui, `node --import tsx --test`.

**Spec:** `docs/superpowers/specs/2027-01-01-kasse-umbau-design.md`

**Abweichungen von der Spec (mit Begründung):**
- Die Umsatzsuche prüft nur die Beschreibung, nicht den Spielernamen: Einträge aus `GET /api/cash` tragen keinen Spielerbezug (`userName`), eine Spielersuche bräuchte eine API-Änderung. Platzhalter und Spec sind entsprechend angepasst.
- Die drei Panels tragen `role="tabpanel"`; der Club-Test fragt das Tabpanel über `getByRole('tabpanel',{name:'Kasse'})` ab, weil der Club-Wrapper selbst ein Tabpanel ist.
- Die Erfolgsfarbe der Einnahme-Knöpfe und positiven Beträge ist `emerald-700`, weil `src/index.css` keinen Success-Token hat und `emerald-600` mit weißem Text unter 4,5:1 Kontrast läge.

## Global Constraints

- Keine neuen npm-Pakete, keine API-/DB-Änderung, keine Migration.
- Commits nur per Pfad (`git add -- <pfade>`, `git commit -m "..." -- <pfade>`), nie `git add -A`; `docs/developer-import-*.log`, `docs/03-design/co-trainer-mock-a-1280.png` und andere fremde Dateien unberührt lassen.
- Deutsche Texte, schlicht, bestehende Tokens und Klassen; Bedienelemente `min-h-11`, Fokus sichtbar, `role="tablist"`/`role="tab"`/`aria-selected` wie im Club-Reiter, 360 px ohne horizontales Scrollen.
- Keine Emojis, keine Werbewörter, keine Em-Dashes in UI-Texten.
- Prüfbefehle: `npm run test`, `npm run test:db`, `npm run lint`, `npm run typecheck`, `npm run build`.

## Task 1: Regeln in `shared/cash.mjs`

**Files:** Modify `shared/cash.mjs`, `tests/cash.test.mjs`.

**Produces:**

- `cashStandDate(overview)` → `string` (YYYY-MM-DD): jüngstes Datum aus `paidOn` aller Chargen mit Status `paid` und `entryDate` aller Einträge; ohne Daten `todayBerlinDate()`.
- `cashFeeSummary(fees)` → `{openCents, doneCount, totalCount}`: `openCents` Summe `amountCents` aller Chargen mit `status==='open'`; `doneCount` Anzahl Chargen mit `status==='paid'||status==='waived'`; `totalCount` Anzahl aller Chargen.
- `groupEntriesByDate(entries)` → `[{date, entries}]`, absteigend nach `date` (`entryDate`), innerhalb der Gruppe Reihenfolge wie geliefert. Ungültige oder fehlende Daten landen in der Gruppe `''` am Ende.
- `filterCashEntries(entries, {query, kind})` → gefilterte Liste: `kind` `'all'|'income'|'expense'`; `query` (getrimmt, kleingeschrieben) muss in `description` oder im Spielernamen vorkommen, falls der Eintrag ein Feld `userName` trägt (Einträge ohne Namen prüfen nur `description`). Leere Query = alles.
- `chargeDraft(charges, defaultDate)` → Map/Objekt der Änderungen: Funktion `draftFromCharges(charges, date)` liefert je `userId` `{paid:boolean, status:'open'|'paid'|'waived', paidOn}`; `changedChargePatches(original, draft, date)` liefert Array `{userId, status, paidOn}` nur für geänderte, nicht befreite Spieler: `paid=true` → `{status:'paid', paidOn:date}`; `paid=false` → `{status:'open', paidOn:null}`.

**Steps:**

1. Tests in `tests/cash.test.mjs` für alle Funktionen inklusive leerer Listen, unbekannter Status, fehlender Daten, `waived` unverändert.
2. Implementierung in `shared/cash.mjs` (nutzt `todayBerlinDate`, `CASH_STATUS_LABELS`; `amountCents` ganzzahlig).
3. `node --import tsx --test tests/cash.test.mjs` grün.

## Task 2: Kopf und Unterreiter in `Cash.jsx`

**Files:** Modify `src/components/Cash.jsx`, `tests/cash-ui.test.mjs`.

**Consumes:** Task 1 `cashStandDate`; bestehende Daten aus `/api/cash`.

**Verhalten:**

- Über dem bisherigen Kassenstand-Block steht zentriert: großer Betrag (`formatEuro(stand.balanceCents)`, `font-display`, tabular-nums) und darunter „Stand: TT.MM.JJJJ“ aus `cashStandDate(overview)`. Teamwahl, Erinnerung, Kassenbericht drucken und CSV bleiben vorhanden.
- Unter dem Kopf eine Reiterleiste `role="tablist"` mit drei `role="tab"`-Knöpfen: „Beiträge“, „Ein-/Ausgaben“, „Meine Kasse“; Standard „Beiträge“; `aria-selected`, `min-h-11`. Die bisher untereinander stehenden Bereiche Beiträge und Ein-/Ausgaben werden zu Panels; „Meine Kasse“ ist Task 4.

**Steps:**

1. Tests in `tests/cash-ui.test.mjs`: Kopf zeigt Betrag und „Stand: <Datum>“ (aus Testdaten, nicht hart heute); Reiterleiste mit drei Tabs, Standard „Beiträge“; Wechsel zeigt nur das jeweilige Panel; bestehende Tests auf die Reiterstruktur anpassen (Beiträge bleiben nach dem Mount sichtbar, Ein-/Ausgaben erst nach Reiterwechsel).
2. Implementierung in `Cash.jsx`.

## Task 3: Beiträge mit Kennzahlen und Detail-Dialog

**Files:** Modify `src/components/Cash.jsx`, `tests/cash-ui.test.mjs`.

**Consumes:** Task 1 `cashFeeSummary`, `draftFromCharges`, `changedChargePatches`; Task 2 Reiter „Beiträge“.

**Verhalten:**

- Über der Beitragsliste zwei Kennzahlenkarten nebeneinander: „Offene Beiträge“ mit `formatEuro(summary.openCents)` und „Bezahlt“ mit `${summary.doneCount}/${summary.totalCount}`.
- Der bisherige Umschalter „Nach Beitrag“/„Nach Spieler“ bleibt. In der Ansicht „Nach Beitrag“ ist jede Beitragskarte (Kopf/Titel/Summe) ein Knopf, der den Detail-Dialog öffnet; der Statuswechsel je Spieler bleibt direkt in der Karte erhalten (bestehender Select).
- Detail-Dialog (`Dialog`, wie `FeeForm`): Titel = Beitragstitel; oben „Bezahldatum“ (`type="date"`, Vorgabe jüngstes vorhandenes `paidOn` des Beitrags, sonst `todayBerlinDate()`) mit Hinweis „Änderungen werden mit diesem Bezahldatum übernommen.“; Liste aller Spieler des Beitrags mit Name, Statuslabel und Checkbox (`aria-label` „<Name> bezahlt“): abgehakt = `paid`, nicht abgehakt = `open`, `waived` als „Befreit“ ohne Checkbox. „Speichern“ ist deaktiviert, solange nichts geändert ist oder gespeichert wird; „Abbrechen“/Schließen verwirft.
- Speichern: für jede geänderte Charge nacheinander `PATCH /api/cash/charges` mit `{feeId, userId, status, paidOn, note: charge.note}`; Fehler bricht ab, zeigt `toast.error(e.message)` und lässt den Dialog offen; Erfolg schließt den Dialog und lädt die Übersicht neu (`reload(true)`).
- Erinnerung, Druck und CSV bleiben unverändert.

**Steps:**

1. Tests in `tests/cash-ui.test.mjs`: Kennzahlen aus Testdaten; Klick auf Beitrag öffnet Dialog; Abhaken eines Spielers sendet genau ein PATCH mit `status:'paid'` und `paidOn` = Bezahldatum, keine PATCH für unveränderte; Abwählen eines bezahlten Spielers sendet `{status:'open',paidOn:null}`; `waived`-Spieler ohne Checkbox und ohne PATCH; Fehler hält Dialog offen.
2. Implementierung in `Cash.jsx`.

## Task 4: Reiter „Meine Kasse“

**Files:** Modify `src/components/Cash.jsx`, `tests/cash-ui.test.mjs`.

**Consumes:** `GET /api/cash/mine` (`{charges:[{feeId,title,teamName,season,amountCents,dueOn,status,paidOn,updatedAt}]}`); `CASH_STATUS_LABELS`.

**Verhalten:**

- Panel „Meine Kasse“: lädt `/api/cash/mine` beim ersten Öffnen des Reiters (nicht schon beim Mount). Kopfkarte mit `user.name` (Prop `user`; ohne Namen „Meine Kasse“) und „X € offen“ = Summe `amountCents` aller Chargen mit `status==='open'`. Schalter „Nur offene anzeigen“ (Switch/Checkbox, Standard an). Liste aller Posten, bei aktivem Schalter nur offene: je Zeile Titel, Datum (`paidOn` wenn bezahlt, sonst `dueOn`, sonst leer), Betrag, Statuslabel. Leerzustand „Keine offenen Beiträge.“ bzw. „Keine Beiträge.“ Kein Bezahl-Knopf, kein „Schulden begleichen“.
- Die Profil-Karte in `Profile.jsx` bleibt unverändert.

**Steps:**

1. Tests: Reiter öffnet Abruf von `/api/cash/mine` erst beim Wechsel; offener Betrag und Schalter filtern die Liste; Leerzustand.
2. Implementierung.

## Task 5: Ein-/Ausgaben mit Farbknöpfen, Tagesgruppen und Filter

**Files:** Modify `src/components/Cash.jsx`, `tests/cash-ui.test.mjs`.

**Consumes:** Task 1 `groupEntriesByDate`, `filterCashEntries`; bestehendes `EntryForm` (Prop für vorausgewählte Art ergänzen: `initialKind`, Standard `'expense'`).

**Verhalten:**

- Panel „Ein-/Ausgaben“: oben zwei gleich breite Knöpfe nebeneinander, „+ Einnahme“ (Erfolgsfarbe, öffnet Formular mit `income`) und „− Ausgabe“ (Gefahrfarbe, öffnet Formular mit `expense`), beide `min-h-11`.
- Darunter Filterzeile: Suchfeld (Platzhalter „Suche in Beschreibung“) und Art-Auswahl („Alle“, „Einnahmen“, „Ausgaben“, wie bestehende Selects/NativeSelect). Filter clientseitig; ohne Filtertreffer „Keine Umsätze für diesen Filter.“
- Liste nach Datum gruppiert, absteigend: je Gruppe Überschrift „TT.MM.JJJJ“ (deutsches Kurzformat, gleiche Formatierung wie bestehende Datumsanzeigen) und darunter die Zeilen mit Beschreibung, Betrag mit „+“/„−“ und Erfolgs-/Gefahrfarbe, Löschen wie bisher.
- Formular und Löschen unverändert; nach Speichern wird die Übersicht wie bisher neu geladen.

**Steps:**

1. Tests: beide Knöpfe öffnen das Formular mit der richtigen Art (Eintrag landet als `income`/`expense` im POST-Body); Tagesgruppen-Überschriften und Reihenfolge; Filter nach Art und Suchbegriff; Leerzustand; Löschen weiter funktionsfähig.
2. Implementierung.

## Task 6: Abschluss

- Bestehende Tests für Erinnerung, Druck, CSV, Profil-Karte und Club-Reiter unverändert grün.
- Volle Läufe: `npm run test`, `npm run test:db`, `npm run lint`, `npm run typecheck`, `npm run build`.
- Sichtprüfung im Browser gegen die laufende App (mind. 360 px und 1280 px): kein horizontales Scrollen, Fokus sichtbar, Reiterwechsel, Detail-Dialog, Filter.
- Plan-Status und Ergebnis in `STATUS.md` notieren (lokal, nicht committed).
