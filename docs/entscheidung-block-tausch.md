# Block-Tausch im Planer: Entscheidung

**Status:** entschieden, Thema zurückgestellt
**Stand:** 18.12.2026
**Grundlage:** Aufwandsmemo `memo-block-tausch.md` (Aufgabe t_ae97c959), Bedarfserhebung t_5eec2f3e (blockiert, Erhebungsbogen `erhebungsbogen-block-tausch.md`), `Taktelio-plan-2026-12-18.md` (kein neues Produktfeature vor der Pilotentscheidung)

## 0. Entscheidung

**Zurückstellen.** Kein Bau vor dem Vereinstest SC 27.

Ein Satz für Planer und Board: „Direkter Block-Tausch im Planer bleibt zurückgestellt: Der Bedarf ist im Verein nicht belegt, der Aufwand liegt bei M (0,75 bis 1,25 Personentage). Neu bewertet wird nach dem Vereinstest SC 27 anhand des ausgefüllten Erhebungsbogens, spätestens mit der Pilotentscheidung.“

## 1. Gegenüberstellung Bedarf und Aufwand

| | Stand | Beleg |
|---|---|---|
| Bedarf | nicht belegt. Der Vereinstest SC 27 hat keinen Termin, es gibt keine Beobachtungen und keine Trainerrückmeldungen. | t_5eec2f3e blockiert; `Taktelio-plan-2026-12-18.md` Phase D2/D3 |
| Workaround heute | vorhanden und kurz: Block löschen, aus der Bibliothek neu einfügen, Minuten und Reihenfolge neu eintragen; oder Blocktext von Hand überschreiben. | `memo-block-tausch.md` Abschnitt „Ist-Zustand im Code“; `erhebungsbogen-block-tausch.md` |
| Aufwand | M, 0,75 bis 1,25 Personentage inkl. Tests. Keine neue Datenstruktur, keine Migration, kein neuer Endpunkt. | `memo-block-tausch.md` |
| Risiken | drei mittlere bis kleine: Qualitätsfelder fehlen in Bibliotheksübungen (neue Warnungen), Gruppen- und Altersregeln können Speichern sperren, kein Undo plus doppelte Filter-UI. | `memo-block-tausch.md` Abschnitt Risiken |

## 2. Begründung

Der Tausch ist technisch billig, aber niemand hat ihn bisher verlangt. Bisher ist nur die Lücke im Code bekannt, nicht der Bedarf in der Praxis. Der Workaround kostet wenige Sekunden bis eine Minute und ist allen Nutzern bekannt. Dazu hält der Plan fest: vor der Pilotentscheidung kein neues Produktfeature. Ein M-Paket mit drei bekannten Nebenwirkungen ohne Anlass zu bauen wäre Aufwand an der falschen Stelle.

## 3. Wiederaufnahme: Auslöser

Neu bewertet wird, sobald der Erhebungsbogen aus dem Vereinstest SC 27 ausgefüllt vorliegt, spätestens im Rahmen der Pilotentscheidung (Gate 3).

- **Umsetzen**, wenn die Auswertung des Bogens Priorität **mittel** oder **hoch** ergibt: mindestens eine Person nennt „regelmäßig“ oder „blockierend“, oder mindestens zwei Personen nennen den Tausch unaufgefordert und der Workaround kostet spürbar Zeit (über einer Minute).
- **Verwerfen**, wenn die Auswertung **kein Bedarf** oder **niedrig** ergibt. Dann wird das Thema ohne weitere Runde geschlossen.

Kommt der Vereinstest nicht zustande oder wird er verschoben, bleibt die Entscheidung zurückgestellt, ohne erneute Prüfung.

## 4. Vorentscheidungen für den Fall der Umsetzung

Damit eine Folgeaufgabe nicht erneut dieselben Fragen klärt, gelten schon jetzt:

| Frage | Entscheidung |
|---|---|
| Phase | Der getauschte Block übernimmt die Phase der Übung, nicht die des Slots. |
| Minuten und Position | bleiben beim Slot. Die Dauer der Übung wird ignoriert. |
| Qualitätsfelder | werden geleert, nicht erfunden (intensity, workRest, netPlayingMinutes, Lernziel, Progression, Torwart, Puffer). Danach Hinweis im Block: „Angaben zu Belastung und Lernziel prüfen“. |
| Gleiche Übung | im Dialog deaktiviert mit Hinweis „schon dieser Block“, kein Zurücksetzen auf den Bibliotheksstand. |
| Undo | `setPrevious(record)` vor dem Tausch, damit „Vorherige Version“ greift. Kein Undo-Stapel. |
| Server | unverändert. `groupSizes` nach `shared/groups.mjs` gezogen, kein neuer Endpunkt, keine Migration. |

**Bewusst nicht enthalten:** Phase frei wählen, Tausch per Drag and Drop, Übung vollständig mit eigener Dauer übernehmen, Undo-Stapel, Bibliothekseditor im Dialog, Serverprüfung von `sourceExerciseId`, Zurücksetzen eines angepassten Blocks auf den Bibliotheksstand.

**Testfälle, mindestens:** `swapBlock` behält Minuten und Position; leitet Gruppen aus `groupSizes` ab; liefert `null` bei ungültiger Teilnehmerzahl und bei Altersversatz; leert die Qualitätsfelder; setzt `sourceExerciseId`. Ein jsdom-Test öffnet den Dialog, tauscht einen Block und schließt den Dialog; ohne Katalog bleibt der Knopf gesperrt; die gleiche Übung ist deaktiviert.

## 5. Nächste Schritte

1. Benni: Termin für den Vereinstest SC 27 festlegen und den Erhebungsbogen (`erhebungsbogen-block-tausch.md`, Anhang an t_5eec2f3e) an die beobachtende Person geben.
2. Bis dahin entsteht kein Code und keine Aufgabe.
3. Nach dem Test: Bogen auswerten, nach Abschnitt 3 entscheiden. Bei „mittel“ oder „hoch“ Folgeaufgabe für den developer-Agenten mit Abschnitt 4 als Vorgabe.
