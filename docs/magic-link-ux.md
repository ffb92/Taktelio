# Magic-Link-Anmeldung für Spieler: UX-Konzept, Wireframes und Texte

Stand: 18. Dezember 2026. Arbeitsgrundlage für die Entwickler-Aufgabe „Anmeldung für Spieler vereinfachen: Magic Link“ (t_fc767c9f) und deren Umsetzungs-Teil „Magic-Link-/OTP-Anmeldung mit Supabase implementieren“ (t_3cd6337c).

- Wireframes und Mockups: [magic-link-wireframes.html](magic-link-wireframes.html) (eine Datei, im Browser öffnen, keine Abhängigkeiten außer Schriftarten; Farben und Formen aus `src/index.css`)
- Geprüfter Bestand: `src/components/Auth.jsx`, `src/components/ResetPassword.jsx`, `src/lib/api.js`, `worker/auth.mjs`, `docs/registrierung-ablauf.html`, `docs/domain-and-email-setup.md`, `emails/confirm-signup.html`

## 1. Ziel und Grenzen

Spieler melden sich nur mit ihrer E-Mail-Adresse an: Adresse eingeben, Link in der Mail antippen, drin. Kein Passwort, keine separate Bestätigungsmail, keine App-Installation.

Nicht geändert: Trainer- und Admin-Login mit Passwort, „Passwort vergessen“, Bestätigungsmail für Trainer, Onboarding („Wie heißt du?“, Verein, Einladung), Sitzungs-Cookies, Rollen und RLS.

## 2. Bestand und Abbruchpunkte

Heute sind es sieben Schritte (siehe `registrierung-ablauf.html`), vier davon auf fremden Geräten oder in Mails.

| Nr. | Stelle | Befund | Beleg |
| --- | --- | --- | --- |
| A1 | Registrierung `Auth.jsx` / `worker/auth.mjs` | Passwort Pflicht (8–200 Zeichen). Für Spieler, die nur Termine sehen und zu-/absagen wollen, ist das eine Hürde ohne Nutzen. Vergessenes Passwort führt in die Reset-Schleife. | `b.password.length<8`, `signup?'new-password':'current-password'` |
| A2 | Nach „Registrieren“ | Antwort „Bitte bestätige deine E-Mail und melde dich anschließend an.“ Der Bestätigungslink setzt keine Sitzung für die App; danach folgt eine zweite Anmeldung mit E-Mail und Passwort. | `worker/auth.mjs` register-Zweig; `api.js` `startSession` |
| A3 | Login-Fehler | „Anmeldung fehlgeschlagen. Zugangsdaten und E-Mail-Bestätigung prüfen.“ Falsches Passwort, Tippfehler in der Adresse und fehlende Bestätigung sehen gleich aus. Registrierung: „Registrierung nicht möglich. E-Mail prüfen oder später erneut versuchen.“ | `worker/auth.mjs` Fehlerzuordnung |
| A4 | „Bestätigungsmail erneut senden“ | Block hängt an `sessionStorage`-Merker `trainer-awaiting-confirmation`. Neuer Tab, anderes Gerät oder anderer Browser: Block und Weg zurück fehlen. | `Auth.jsx` Zeile 22, 111 |
| A5 | Spam-Hinweis | Steht nur im einklappbaren Block während der Registrierung und nennt keinen Absender. | `Auth.jsx` Zeile 112 |
| A6 | Ein Formular für alle | Spieler, Trainer und Admins sehen denselben Schirm mit Passwortfeld, „Konto erstellen“ und „Passwort vergessen“. Dass Spieler kein Passwort brauchen, ist nicht erkennbar. | `Auth.jsx` Zeile 76–107 |

Hinweis aus dem Datencheck der Bedarfs-Aufgabe (t_baa0c078): In Supabase sind 8 von 8 Konten bestätigt, die Stichprobe enthält aber fast nur Trainer/Besitzer (1 Spielerkonto). Die Annahme „Bestätigungsmail ist die häufigste Abbruchstelle“ ist durch die Daten nicht belegt; das Konzept verbessert den Weg unabhängig davon, weil er heute für Spieler unnötig umständlich ist.

## 3. Soll-Flow

| Schritt | Wo | Was passiert | Screen |
| --- | --- | --- | --- |
| 1 | App-Login | Spieler gibt E-Mail ein, tippt „Link schicken“. Ein Einladungslink `?invite=` wird oben angezeigt. | P1, P1a–P1d |
| 2 | Postfach | Mail von `noreply@taktelio.app`, Betreff „Dein Anmelde-Link für Taktelio“, ein Button/Link. Bestätigungsseite nennt Adresse, Spam-Tipp, Absender und bietet „Neuen Link senden“. | P2, P2b |
| 3 | Browser | Tipp auf den Link öffnet `https://www.taktelio.app/?magic=…` (mit `invite`-Parameter, falls vorhanden). Kurzer Zwischenschritt. | P3 |
| 4 | App | Sitzungs-Cookies werden gesetzt. Bestehendes Konto: direkt Termine. Neues Konto: bestehendes Onboarding „Wie heißt du?“ (bei Einladung danach „Einladung annehmen“). | P4 |
| 5 | nur bei Fehlern | Abgelaufen, schon benutzt, ungültig, keine Verbindung, kein Konto: klare Meldung und „Neuen Link senden“. | F1–F5 |

Drei Punkte, die der Flow können muss:

- **Gerätewechsel.** Der Link wird oft am Handy geöffnet, obwohl er am Laptop angefordert wurde. Deshalb darf die Anmeldung nicht an einem Code-Verifier im anfordernden Browser hängen (kein PKCE-Code-Flow). Token im Fragment wie beim heutigen Bestätigungslink oder `token_hash`-Prüfung auf dem Server.
- **Einladung überlebt.** Der Einladungstoken muss in `emailRedirectTo` mitgehen (`?invite=<token>`), nicht nur im `sessionStorage`. Sonst ist die Einladung beim Öffnen der Mail auf einem anderen Gerät weg.
- **Niemand erfährt, wer ein Konto hat.** Der Versand zeigt immer P2, egal ob die Adresse bekannt ist. Kein „Konto existiert nicht“ im Spieler-Weg.

## 4. Screens und Zustände

Alle Screens stehen als Wireframe in [magic-link-wireframes.html](magic-link-wireframes.html).

| ID | Ansicht | Auslöser | Hauptaktion | Zweitweg |
| --- | --- | --- | --- | --- |
| P1 | E-Mail-Eingabe | nicht angemeldet, Spieler-Weg | „Link schicken“ | „Trainer- oder Admin-Login“ |
| P1a | Ungültige E-Mail | Absenden mit leerer/offensichtlich falscher Adresse (kein `@`, keine Domain) | „Link schicken“ | Trainer-Login |
| P1b | Versand fehlgeschlagen | Netzfehler, 5xx, Timeout | „Nochmal versuchen“ | Trainer-Login |
| P1c | Zu viele Anfragen | 429 vom Server | gesperrt mit Countdown | Trainer-Login |
| P1d | Wird geschickt | nach Tipp auf „Link schicken“ | gesperrt mit Spinner | gesperrt |
| P2 | Versand-Bestätigung | Server antwortet ok (Adresse bekannt oder neu) | „Neuen Link senden“ (60 s gesperrt, dann aktiv) | „Andere E-Mail verwenden“ |
| P2b | Neuer Link gesendet | erneuter Versand von P2, F1–F5 | wie P2, Countdown startet neu | „Andere E-Mail verwenden“ |
| P3 | Anmeldung läuft | Link mit Token geöffnet | automatisch | – |
| P4 | Erfolg | Token gültig, Sitzung gesetzt | bestehende App (Onboarding oder Termine) | – |
| F1 | Link abgelaufen | Supabase meldet `otp_expired` / `access_denied` | „Neuen Link senden“ (sofort, Adresse vorausgefüllt) | „Andere E-Mail verwenden“ |
| F2 | Link schon benutzt | Token wurde bereits eingelöst (siehe Abschnitt 7) | „Neuen Link senden“ | „Zur Anmeldung“ |
| F3 | Link ungültig | kein/verfälschter Token | „Neuen Link senden“ | „Zur Anmeldung“ |
| F4 | Kein Konto gefunden | Adresse hat kein Konto und Kontolegerei ist aus (im Spieler-Weg nie) | „Link anfordern und anmelden“ | „Trainer-Login“ |
| F5 | Keine Verbindung | Netzfehler/Timeout beim Prüfen des Links | „Erneut versuchen“ | „Neuen Link senden“ |
| T1 | Trainer-Login | über „Trainer- oder Admin-Login“ | „Anmelden“ | „Ich bin Spieler:in – ohne Passwort anmelden“ |
| T1e | Trainer-Login, Fehler | Login abgelehnt | „Anmelden“ | Spieler-Weg, „Passwort vergessen“ |

Zustandsdetails:

- **P1:** Einladungsblock (Verein, Rolle, Mannschaft) nur bei `?invite=`; Adresse aus `?email=` oder vorheriger Eingabe vorausfüllen, wenn vorhanden.
- **P2:** Adresse steht im Text zur Kontrolle. „Neuen Link senden“ ist 60 Sekunden gesperrt und zeigt den Rest in Sekunden. Die Sperre ist Komfort, keine Sicherheit; der Schutz liegt auf dem Server.
- **P2b:** kein Seitenwechsel, gleiche Fläche mit neuem Hinweiskasten.
- **F1–F5:** Wenn die Adresse bekannt ist, steht sie in der Meldung und „Neuen Link senden“ schickt direkt an diese Adresse und wechselt zu P2b. Ist sie nicht bekannt (z. B. Link ohne E-Mail-Kontext), führt die Aktion zu P1.
- **F2:** Hat der Browser bereits eine gültige Sitzung, geht es direkt in die App statt auf die Fehlerseite.

## 5. Texte (kopierbar)

Regeln: du-Form, kurze Sätze, keine Fachwörter (kein Token, Session, Authentifizierung, OTP), konkrete Handlung nennen, Betreff und Absender dort, wo sie helfen. Zahlen ausgeschrieben nur wo natürlich, sonst Ziffern.

### P1: E-Mail-Eingabe

| Element | Text |
| --- | --- |
| Einladung, Label | Einladung |
| Einladung, Titel | {Vereinsname} |
| Einladung, Zeile | Als Spieler · {Mannschaft} (ohne Mannschaft: „Als Spieler“) |
| Überschrift | Willkommen bei Taktelio |
| Erklärung | Gib deine E-Mail ein. Wir schicken dir einen Link zum Anmelden. Ein Passwort brauchst du nicht. |
| Feldlabel | E-Mail |
| Platzhalter | name@beispiel.de |
| Button | Link schicken |
| Hinweis unter Button | Neu hier? Mit dem Link wird dein Konto automatisch angelegt. |
| Trenner | oder |
| Zweitweg | Trainer- oder Admin-Login |

### P1a: Ungültige E-Mail

| Element | Text |
| --- | --- |
| Fehlermeldung | Bitte gib eine gültige E-Mail-Adresse ein. Zum Beispiel name@web.de. |

### P1d: Wird geschickt

| Element | Text |
| --- | --- |
| Button | Wird geschickt … |
| Hinweis | Der Link gilt 15 Minuten und nur einmal. (an die tatsächliche Gültigkeit anpassen, siehe Abschnitt 8) |

### P1b: Versand fehlgeschlagen

| Element | Text |
| --- | --- |
| Meldung, Label | Nicht geklappt |
| Meldung | Wir konnten gerade keinen Link schicken. Prüf deine Internetverbindung und versuch es nochmal. |
| Button | Nochmal versuchen |

### P1c: Zu viele Anfragen

| Element | Text |
| --- | --- |
| Meldung, Label | Einen Moment |
| Meldung | Du hast gerade mehrere Links angefordert. Warte eine Minute und versuch es dann nochmal. |
| Button, gesperrt | Noch {n} s |

### P2: Versand-Bestätigung

| Element | Text |
| --- | --- |
| Überschrift | Schau in dein Postfach |
| Erklärung | Wir haben dir einen Link geschickt an {email}. Tipp den Link in der Mail an. Dann bist du eingeloggt. |
| Hinweiskasten, Label | Nichts bekommen? |
| Hinweiskasten | Schau in den Spam-Ordner. Der Absender ist noreply@taktelio.app. Der Link gilt 15 Minuten und nur einmal. |
| Button, gesperrt | Neuen Link senden in {n} s |
| Button, aktiv | Neuen Link senden |
| Zweitweg | Andere E-Mail verwenden |

### P2b: Neuer Link gesendet

| Element | Text |
| --- | --- |
| Hinweiskasten, Label | Neuer Link ist unterwegs |
| Hinweiskasten | Der ältere Link funktioniert nicht mehr. Nimm den Link aus der neuesten Mail. Schau sonst in den Spam-Ordner. |

### P3: Anmeldung läuft

| Element | Text |
| --- | --- |
| Überschrift | Du wirst angemeldet … |
| Erklärung | Einen Moment, wir prüfen deinen Link. |

### P4: Erfolg

Kein neuer Screen. Es gelten die bestehenden Texte aus `Onboarding.jsx` („Wie heißt du?“, „Weiter“, „Einladung annehmen“, „Mit anderer E-Mail anmelden“). Zusätzlich ein kurzer Hinweis oben in der App: „Du bist angemeldet.“

### F1: Link abgelaufen

| Element | Text |
| --- | --- |
| Überschrift | Der Link ist abgelaufen |
| Erklärung | Anmelde-Links gelten nur 15 Minuten. Hol dir einen neuen Link für {email}. |
| Button | Neuen Link senden |
| Zweitweg | Andere E-Mail verwenden |

Rückfalltext, falls abgelaufen und schon benutzt nicht unterschieden werden können (Abschnitt 7): „Der Link ist abgelaufen oder wurde schon benutzt. Hol dir einen neuen Link für {email}.“

### F2: Link schon benutzt

| Element | Text |
| --- | --- |
| Überschrift | Der Link wurde schon benutzt |
| Erklärung | Ein Link funktioniert nur einmal. Hol dir einen neuen Link für {email}. |
| Button | Neuen Link senden |
| Zweitweg | Zur Anmeldung |

### F3: Link ungültig

| Element | Text |
| --- | --- |
| Überschrift | Der Link passt nicht |
| Erklärung | Der Link ist unvollständig oder wurde beim Kopieren verändert. Hol dir lieber einen neuen Link. |
| Button | Neuen Link senden |
| Zweitweg | Zur Anmeldung |

### F4: Kein Konto gefunden

| Element | Text |
| --- | --- |
| Überschrift | Kein Konto gefunden |
| Erklärung | Zu {email} gibt es noch kein Konto. Spieler:innen legen ihr Konto mit dem Link an. Trainer:innen registrieren sich mit Passwort. |
| Button | Link anfordern und anmelden |
| Zweitweg | Trainer-Login |

### F5: Keine Verbindung

| Element | Text |
| --- | --- |
| Überschrift | Keine Verbindung |
| Erklärung | Wir konnten dich nicht anmelden. Prüf dein Internet und tipp nochmal auf „Erneut versuchen“. Klappt es nicht, hol dir einen neuen Link. |
| Button | Erneut versuchen |
| Zweitweg | Neuen Link senden |

### T1 / T1e: Trainer-Login

| Element | Text |
| --- | --- |
| Überschrift | Trainer-Login |
| Erklärung | Für Trainer, Admins und Vereinsverantwortliche. Mit E-Mail und Passwort. |
| Feldlabel | E-Mail / Passwort |
| Button | Anmelden |
| Button, lädt | Bitte warten … |
| Zweitweg oben | Passwort vergessen |
| Zweitweg unten | Ich bin Spieler:in – ohne Passwort anmelden |
| Fehlermeldung | Anmeldung hat nicht geklappt. Prüf E-Mail und Passwort. Als Spieler:in meldest du dich oben ohne Passwort an. |
| Bestand, unverändert | Bestätigungsmail erneut senden, Registrierung nur für Trainer/Admins („Konto erstellen“) |

### Vorschlag für die Mail (Vorlage baut die Entwickler-Aufgabe)

| Element | Text |
| --- | --- |
| Betreff | Dein Anmelde-Link für Taktelio |
| Vorschautext | Link antippen und anmelden. Gilt 15 Minuten. |
| Überschrift | Dein Anmelde-Link |
| Text | Tipp auf den Link, dann bist du angemeldet. Der Link gilt 15 Minuten und funktioniert nur einmal. |
| Button | Jetzt anmelden |
| Kleingedrucktes | Wenn du keinen Link angefordert hast, kannst du diese Mail ignorieren. Link nicht weitergeben. |
| Fußzeile | Taktelio · www.taktelio.app |

## 6. Mobile und Barrierefreiheit

- Handy zuerst, 390 × 844 als Referenz, funktioniert ab 320 px. Auf dem Handy kein Hero-Bild über dem Formular; das Feld ist ohne Scrollen sichtbar.
- Ein Eingabefeld in P1: `type="email"`, `inputmode="email"`, `autocomplete="email"`, `autocapitalize="none"`, `autocorrect="off"`, `spellcheck="false"`, `enterkeyhint="send"`, `maxLength={254}`. Schrift mindestens 16 px im Feld, damit iOS nicht hineinzoomt (die verkleinerten Frames zeigen 14 px).
- Kein Autofokus auf P1: Die Tastatur würde sonst beim Öffnen hochgehen und den Zweitweg verdecken. Ein Finger, ein Tipp aufs Feld, einer auf den Button.
- Alle Ziele mindestens 44 × 44 px, Abstand zwischen „Link schicken“ und „Trainer- oder Admin-Login“ mindestens 12 px. Hauptbutton volle Breite, 48 px hoch, in der Daumenzone.
- Keine App-Installation, kein App-Store, kein PWA-Zwang. Der Link öffnet die normale Webseite im Browser; wer die Seite zum Startbildschirm hinzufügt, wird nicht gebraucht und nicht verlangt.
- `padding-bottom: max(22px, env(safe-area-inset-bottom))`, damit der Button auf Geräten mit Gestenleiste nicht darunter liegt.
- Fehlermeldung direkt unter dem Feld, `role="alert"`, Feld mit `aria-invalid`. Beim Wechsel in einen neuen Zustand (P2, F1–F5) den Fokus auf die Überschrift setzen und mit `aria-live="polite"` ansagen.
- Countdown nicht jede Sekunde vorlesen: Der Button hat einen ruhigen Namen („Neuen Link senden“, gesperrt), der Countdown steht sichtbar im Text, `aria-live` bleibt aus.
- Ladezustände mit Spinner und Text, nicht nur Farbe. Kontrast mindestens 4,5:1; die Farben aus `index.css` erfüllen das für Text auf `--background` und `--primary`.
- Eingaben bleiben bei jedem Fehler erhalten, die Adresse wird normalisiert (getrimmt, nicht verändert).

## 7. Hinweise für die Umsetzung

1. **Endpunkt.** Vorschlag `POST /api/auth/magic` mit `{email, invite?}`. Serverseitig Supabase-OTP mit `create_user: true`, `emailRedirectTo` = `https://www.taktelio.app/` plus `?invite=<token>`, wenn ein gültiger Token (`/^[a-f0-9-]{72}$/`) mitkam. Antwort immer `{ok:true}` (auch bei unbekannter Adresse), nur 429 und 5xx weichen ab. Fehlermeldungen des Servers wie bisher kurz und ohne Supabase-Text.
2. **Kein Passwort für Spieler.** Ein per OTP angelegtes Konto hat kein Passwort; der Passwort-Grant kann dafür nicht klappen. „Passwort vergessen“ auf dem Trainer-Login könnte einem Spieler trotzdem ein Passwort setzen. Empfehlung: `reset-password` prüft die Rolle der Adresse und lehnt für Spieler mit „Spieler:innen melden sich mit E-Mail-Link an. Ein Passwort brauchen sie nicht.“ ab. Offene Entscheidung, siehe Abschnitt 8.
3. **Callback.** Der Link landet auf `/` mit `#access_token=…&refresh_token=…&type=magiclink` (wie der heutige Bestätigungslink) oder auf einer Route mit `token_hash`, die serverseitig `verifyOtp` aufruft. `api.js` liest heute `access_token` aus dem Fragment, prüft `email_confirmed_at` und setzt Cookies. Für Magic Link ergänzen: `type=magiclink` akzeptieren, `query.flow` nicht mit `reset` verwechseln.
4. **Fehlercodes zuordnen.** Supabase hängt bei Problemen `#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired` an. Abgelaufen und schon benutzt liefern denselben Code. Heute zeigt `api.js` dafür die Sammelmeldung „Dieser E-Mail-Link ist ungültig oder abgelaufen. Bitte einen neuen Link anfordern.“ als `initialMessage` auf dem Login-Schirm.
   - F3: Link ohne Token oder mit unbekanntem Parameter → Startseite mit Fehlerhinweis.
   - F5: `fetch` wirft oder Timeout (z. B. 10 s) beim Callback → F5, Token bleibt in der Adresse für „Erneut versuchen“.
   - F1/F2 trennen: nur mit eigenem Merker möglich. Vorschlag: beim erfolgreichen Einlösen den Hash des Tokens mit Zeitstempel für 24 h ablegen (Tabelle oder signierter Cookie). Kommt derselbe Hash erneut, F2; sonst F1. Ohne diesen Merker ehrlich zusammenfassen: „Der Link ist abgelaufen oder wurde schon benutzt.“ (Text in Abschnitt 5 unter F1). F2 nie behaupten, wenn es nicht belegt ist.
   - Gültige Sitzung vorhanden und Fehlerlink erneut geöffnet → direkt in die App.
5. **F4 „Kein Konto gefunden“.** Der Passwort-Login von Supabase meldet für unbekannte Adresse und falsches Passwort denselben Fehler (`Invalid login credentials`). F4 ist deshalb technisch nur belegbar, wenn das Konto nachweislich fehlt (z. B. Magic-Link-Callback mit abgeschalteter Kontolegerei). Standard für Trainer bleibt T1e. Im Spieler-Weg darf F4 nie erscheinen.
6. **Gültigkeit.** Supabase-Standard für `otp_expiry` ist 3600 Sekunden. Die Texte sagen „15 Minuten“. Entweder `otp_expiry` auf 900 setzen oder die Texte auf die gewählte Dauer ändern. Beides muss vor dem Rollout übereinstimmen (Testaufgabe t_6ccb1a21 prüft das).
7. **Rate Limits.** Serverseitig pro E-Mail und pro IP begrenzen (Vorschlag: 3 Anfragen je 15 Minuten je Adresse, 10 je Stunde je IP), 429 mit `Retry-After`. Client: 60-Sekunden-Sperre auf „Neuen Link senden“. Die 429-Meldung ist für bekannte und unbekannte Adressen gleich.
8. **Datenhygiene.** E-Mail-Adresse nie in die URL oder ins Fragment schreiben, Tokens nicht im `localStorage` oder `sessionStorage` ablegen (heutiges Verhalten: Token im Fragment werden vor jeder Netzaktion aus der Adresse entfernt). Keine E-Mail-Adressen in Fehlerlogs.
9. **Einladungen.** `emailRedirectTo` muss den `invite`-Parameter tragen; die Supabase-Redirect-Allowlist enthält `https://www.taktelio.app/**`. Nach der Anmeldung greift das bestehende Onboarding: Name → „Einladung annehmen“.
10. **Trainer-E-Mail im Spieler-Weg.** Gibt ein Trainer seine Adresse in P1 ein, bekommt er einen Link und landet mit seiner bestehenden Rolle in der App. So bleibt der Versand ehrlich und der Bestand kompatibel. Rollen ändern sich dadurch nicht.
11. **Bestehende Tests.** `tests/auth.test.mjs`, `tests/auth-flows.test.mjs`, `tests/account.test.mjs` und `tests/react-app.test.mjs` decken den Passwort-Weg ab; sie müssen unverändert grün bleiben. Neue Tests für P1/P2/F1–F5 gehören in die Entwickler-Aufgabe.

## 8. Offene Entscheidungen

| Frage | Vorschlag | Wer |
| --- | --- | --- |
| Gültigkeit 15 Minuten oder 60 Minuten? | 15 Minuten (`otp_expiry = 900`), wie in den Texten | Entwickler-Aufgabe |
| F1 und F2 getrennt oder gemeinsame Meldung? | getrennt mit Token-Merker; ohne Merker gemeinsame Meldung | Entwickler-Aufgabe |
| Dürfen Spieler über „Passwort vergessen“ doch ein Passwort setzen? | nein, für Rolle Spieler ablehnen | Entwickler-Aufgabe / Benni |
| Magic Link auch für Trainer-Adressen gültig? | ja, Rolle bleibt wie sie ist | Benni |
| Versandweg der Magic-Link-Mail | Supabase-SMTP über Resend mit `noreply@taktelio.app`, Vorlage in `emails/magic-link.html` | Entwickler-Aufgabe |

## 9. Übergabe

- Wireframes: `docs/magic-link-wireframes.html`
- Dieses Dokument: `docs/magic-link-ux.md`
- Empfänger: Entwickler-Aufgabe t_3cd6337c (Umsetzung) und t_6ccb1a21 (Tests), t_592d39bc (Spieler-Kommunikation) nutzt die Screens und Texte als Vorlage für Kurzanleitung und FAQ.
