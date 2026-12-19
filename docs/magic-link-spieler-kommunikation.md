# Spieler-Kommunikation: Anmeldung per E-Mail-Link

Stand: 18. Dezember 2026. Texte für die Weitergabe an Spieler, Trainer und Mannschaftsgruppen. Quelle der Formulierungen: `src/components/Auth.jsx`, `worker/player-login.mjs`, `emails/magic-link.html`, `src/lib/api.js` (Stand der Umsetzung siehe Abschnitt 6).

Was für Spieler gilt:

- Anmeldung mit E-Mail-Adresse und Einmal-Link. Kein Passwort.
- Ein neues Konto entsteht nur über eine Spieler-Einladung des Trainers. Bestehende Spielerkonten bekommen den Link direkt.
- Der Link gilt 15 Minuten und lässt sich nur einmal verwenden. Danach holt man auf der Anmeldeseite mit „Neuen Link senden“ einen neuen.
- Trainer, Admins und Vereinsinhaber melden sich weiter mit E-Mail und Passwort.

## 1. Kurzanleitung „So meldest du dich an“

Diese Fassung steht in `docs/magic-link-kurzanleitung.pdf` (eine Seite, mit Screenshots).

**So meldest du dich bei Taktelio an**

Du brauchst nur deine E-Mail-Adresse. Ein Passwort brauchst du nicht.

1. **Taktelio öffnen.** Öffne www.taktelio.app im Browser, auf dem Handy oder am Laptop.
2. **E-Mail eingeben.** Gib deine E-Mail-Adresse ein und tippe auf „Anmeldelink senden“.
3. **Mail öffnen.** Öffne die Mail von noreply@taktelio.app und tippe auf „Jetzt anmelden“.
4. **Fertig.** Du bist angemeldet und landest direkt bei deinen Terminen.

Kein Link bekommen? Schau in den Spam-Ordner. Der Link gilt 15 Minuten und nur einmal. Auf der Anmeldeseite holst du mit „Neuen Link senden“ einen neuen. Noch kein Konto? Öffne zuerst den Einladungslink von deinem Trainer und gib dort deine E-Mail-Adresse ein. Trainer und Admins melden sich weiter mit Passwort.

## 2. WhatsApp-/Mannschaftsgruppen-Text

Kopierbar, fünf Sätze. Platzhalter in eckigen Klammern beim Verschicken ersetzen.

```
Ab sofort meldet ihr euch bei Taktelio mit eurer E-Mail-Adresse an: Adresse eingeben, Link in der Mail antippen, fertig. Ein Passwort braucht ihr nicht mehr. Die Mail kommt von noreply@taktelio.app – schaut notfalls im Spam-Ordner. Der Link gilt 15 Minuten und lässt sich nur einmal verwenden. Die Kurzanleitung mit Bildern ist hier: [Link oder Anhang].
```

Variante ohne Link, wenn die PDF nicht in die Gruppe soll: letzten Satz ersetzen durch „Wenn ihr nicht weiterkommt, meldet euch bei [Name]."

## 3. E-Mail-Vorlage an die Spieler

**Betreff:** Taktelio: Anmeldung jetzt per E-Mail-Link

```
Hallo,

ab sofort meldest du dich bei Taktelio mit deiner E-Mail-Adresse an. Gib die Adresse auf der Anmeldeseite ein und tippe auf „Anmeldelink senden“. In der Mail von noreply@taktelio.app tippst du auf „Jetzt anmelden“ – schau notfalls im Spam-Ordner. Der Link gilt 15 Minuten und lässt sich nur einmal verwenden. Die Kurzanleitung mit Bildern findest du im Anhang.

Viele Grüße
[Name], [Verein oder Mannschaft]
```

## 4. FAQ

### Der Link ist nicht angekommen

1. Spam-Ordner prüfen. Der Absender ist noreply@taktelio.app, der Betreff lautet „Dein Anmeldelink für Taktelio“.
2. Schreibweise der E-Mail-Adresse prüfen. Tippfehler im Feld korrigieren und erneut auf „Anmeldelink senden“ tippen.
3. Auf der Anmeldeseite „Neuen Link senden“ tippen. Zwischen zwei Anfragen müssen 60 Sekunden liegen, sonst kommt: „Du hast in kurzer Zeit mehrere Links angefordert. Bitte warte etwa 1 Minute und versuche es dann erneut.“
4. Noch kein Konto? Ohne Einladung wird kein Link verschickt: „Zu dieser E-Mail-Adresse gibt es noch kein Spieler-Konto. Öffne den Einladungslink von deinem Trainer oder frag ihn nach einer Einladung.“ Dann fehlt die Einladung oder sie hängt an einer anderen Adresse.

### Der Link ist abgelaufen

Der Link gilt 15 Minuten und nur einmal. Die Anmeldeseite zeigt: „Der Link ist abgelaufen oder wurde schon benutzt. Bitte fordere einen neuen Link an.“ Dort steht deine Adresse noch im Feld. Tippe auf „Neuen Link senden“ und nimm den Link aus der neuesten Mail. Ein bereits benutzter Link führt zur selben Meldung; ein zweiter Tipp auf denselben Link ist also kein Fehler des Kontos.

### Falsche E-Mail-Adresse hinterlegt

- **Tippfehler beim Eintippen:** Adresse im Feld korrigieren und erneut auf „Anmeldelink senden“ tippen. Die Einladung muss an die Adresse gehen, die der Trainer eingetragen hat. Sonst kommt: „Diese E-Mail-Adresse passt nicht zur Einladung. Öffne den Einladungslink erneut oder frag deinen Trainer.“
- **Falsche Adresse in der Einladung oder im Konto:** Adressen ändert der Verein nicht selbst. Der Trainer oder Admin widerruft die offene Einladung in der Vereinsverwaltung und erstellt eine neue an die richtige Adresse. Besteht schon ein Konto mit der falschen Adresse, entfernt er die Person aus dem Verein und lädt sie mit der richtigen Adresse neu ein. Danach mit dem neuen Einladungslink und der richtigen Adresse anmelden.

### Wer braucht noch ein Passwort

Trainer, Admins und Vereinsinhaber. Sie melden sich auf derselben Anmeldeseite über „Mit Passwort anmelden“ mit E-Mail und Passwort an; „Passwort vergessen“ steht dort. Gibt jemand eine Trainer- oder Adminadresse in die Spieler-Anmeldung ein, antwortet die App: „Für Trainer- und Adminkonten gilt die Anmeldung mit Passwort. Wechsle auf „Mit Passwort anmelden“.“ Spieler brauchen kein Passwort und können sich mit Passwort nicht anmelden.

### Einladung abgelaufen oder schon benutzt

„Die Einladung ist abgelaufen oder wurde schon benutzt. Bitte deinen Trainer um eine neue Einladung.“ Der Trainer oder Admin erstellt in der Vereinsverwaltung eine neue Einladung für die Adresse.

## 5. Nachricht an Trainer und Admins

Zum Weiterleiten an die Mannschaften. Platzhalter ersetzen, PDF anhängen oder verlinken.

```
Hallo zusammen,

ab sofort können sich Spieler bei Taktelio ohne Passwort anmelden: E-Mail-Adresse eingeben, Link in der Mail antippen, fertig. Trainer und Admins melden sich weiter mit Passwort.

Bitte schickt die angehängte Kurzanleitung und den Text unten in euren Mannschaftsgruppen weiter.

[WhatsApp-Text aus Abschnitt 2 einsetzen]

Rückfragen gerne an [Name].
```

## 6. Abgleich mit der Umsetzung

Texte, Screenshots und Meldungen in diesem Dokument sind gegen den umgesetzten Stand geprüft: `src/components/Auth.jsx` (Spieler-Ansicht), `worker/player-login.mjs` (`PLAYER_LINK_MESSAGES`), `emails/magic-link.html`, `src/lib/api.js` (Fehler beim Einlösen des Links), `supabase/migrations/20261218230000_player_login_gate.sql` (Einladung, Grenzen), `supabase/config.toml` (`otp_expiry = 900`, Betreff).

| Aussage in Anleitung oder FAQ | Quelle |
| --- | --- |
| „Anmeldelink senden“, „Neuen Link senden“, „Mit Passwort anmelden“ | `Auth.jsx`, Spieler-Ansicht |
| Mail von noreply@taktelio.app, Betreff „Dein Anmeldelink für Taktelio“ | `supabase/config.toml`, Mail-Absender siehe `docs/domain-and-email-setup.md` |
| „Jetzt anmelden“ | `emails/magic-link.html` |
| Link 15 Minuten, nur einmal | `supabase/config.toml` (`otp_expiry = 900`), Mail-Text |
| Neue Konten nur mit Spieler-Einladung | `20261218230000_player_login_gate.sql` |
| 60 Sekunden zwischen zwei Anfragen, drei je Adresse in 15 Minuten | `20261218230000_player_login_gate.sql` |
| Meldungstexte für abgelaufen, ungültig, unbekannt, Passwort nur für Trainer | `src/lib/api.js`, `worker/player-login.mjs` |
| Einladung widerrufen, neue Einladung, Person entfernen | `src/components/Club.jsx` |
