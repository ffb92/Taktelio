# Taktelio: Domain und Auth-Mails einrichten

Kanonische Adresse ist `https://www.taktelio.app`; `https://taktelio.app` leitet per 308 dorthin weiter. Der Versand über Resend ist eingerichtet. Am 14. November 2026 wurde die Live-Konfiguration per `supabase config diff` gelesen: Site URL `https://www.taktelio.app`, Redirect-Allowlist enthält `www`, Apex und `taktelio.vercel.app`, SMTP `smtp.resend.com:465` mit `noreply@taktelio.app`. Ein vollständiger E-Mail-Test nach den Auth-Änderungen steht noch aus.

## Zielkonfiguration

| Zweck | Geplanter Wert |
|---|---|
| App (kanonisch) | https://www.taktelio.app |
| Alternative Webadresse | taktelio.app → www.taktelio.app (308) |
| Versanddomain in Resend | taktelio.app (eingerichtet) |
| Absender | Den bereits in Supabase/Resend verifizierten Absender beibehalten |
| SMTP-Host | smtp.resend.com |
| SMTP-Port | 465 |
| SMTP-Benutzer | resend |
| SMTP-Passwort | Resend API-Key, ausschließlich im Supabase-Dashboard speichern |

Der Versand über Resend richtet kein Postfach für eingehende Antworten ein. Die Absenderadresse ist keine Supportadresse.

## Einrichtung / Referenz

1. Domain kaufen. In Vercel beim bestehenden Projekt `taktelio` die Domain `taktelio.app` hinzufügen; `www.taktelio.app` als Weiterleitung zur Hauptdomain konfigurieren.
2. Beim Domainanbieter exakt die von Vercel angezeigten DNS-Einträge übernehmen. Keine pauschalen IP- oder CNAME-Werte verwenden. Warten, bis Domain und HTTPS in Vercel bereit sind.
3. In Resend die Versanddomain `taktelio.app` verwenden. Die dort angezeigten DNS-Einträge einschließlich SPF und DKIM übernehmen und verifizieren. Bestehende Mail-Einträge der Hauptdomain erhalten. Keine erfundenen DNS-Werte verwenden.
4. Resend API-Key für den Mailversand erstellen. In Supabase unter Authentication → Email → SMTP Settings die obigen SMTP-Werte und den Absender eintragen. Klick-Tracking für Auth-Mails deaktiviert lassen.
5. In Supabase die folgenden Vorlagen eintragen. Der Upload dieser Dateien zu GitHub aktiviert sie nicht automatisch.
6. Erst nach erfolgreicher HTTPS-Prüfung die Supabase Site URL auf `https://www.taktelio.app` setzen und diese Adresse als Redirect erlauben. `https://taktelio.app` (leitet weiter) und `https://taktelio.vercel.app` während der Übergangsphase ebenfalls zulassen.
7. Auth-Flows von der neuen Domain testen. Für den Domainwechsel ist eine erneute Anmeldung normal: Sitzungscookies sind an den jeweiligen Host gebunden.

## Vorlagen

| Supabase-Vorlage | Betreff | HTML-Datei |
|---|---|---|
| Confirm sign up | Bitte bestätige deine E-Mail-Adresse für Taktelio | [confirm-signup.html](../emails/confirm-signup.html) |
| Reset password | Neues Passwort für dein Taktelio-Konto festlegen | [reset-password.html](../emails/reset-password.html) |

`{{ .ConfirmationURL }}` unverändert lassen: Supabase erzeugt den passenden Bestätigungslink. Keine echten Tokens in diese Dateien eintragen. Die Anwendung verarbeitet den Link. `type=recovery` öffnet ausschließlich die Reset-Seite; der Server setzt nur ein kurzlebiges HttpOnly-Recovery-Cookie und löscht normale App-Cookies. Nach Passwortänderung wird die Sitzung abgemeldet und die Anmeldung angezeigt. Ein Neuladen der Reset-Seite bleibt über `?flow=reset` im Reset-Ablauf.

### Vorlagen einspielen

Die Dateien im Repository sind die Vorlage, aber GitHub allein aktiviert sie nicht. Stand 6. Dezember 2026 waren im Supabase-Dashboard noch die englischen Standardvorlagen aktiv.

1. Supabase-Dashboard → **Authentication → Emails** (je nach Oberfläche „Email Templates“).
2. **Confirm sign up** öffnen: Betreff aus der Tabelle eintragen, den vollständigen Inhalt von `emails/confirm-signup.html` einfügen, speichern.
3. **Reset password** genauso mit `emails/reset-password.html`.
4. Über **Send test email** bzw. eine echte Registrierung prüfen: deutsche Anrede, funktionierender Link, korrekte Absenderdomain.

Weitere Supabase-Vorlagen lösen unsere Abläufe nicht aus: „Invite user“ (Vereinseinladungen sind Links zum Weitergeben), „Magic link“, „Change email“, „Reauthentication“, Sicherheitshinweise wie „Password changed“ sowie Telefon- und Identitätshinweise. Sie bleiben auf den englischen Standardwerten.

Bewusst **nicht** über `supabase config push` eingespielt: Die Datei `supabase/config.toml` enthält auch lokale Auth-Einstellungen (etwa `enable_confirmations = false` und auskommentiertes SMTP). Ein Push würde diese ungeprüft auf Produktion übertragen. Die Vorlagen werden deshalb im Dashboard gepflegt; das Repository hält den Stand als Quelle.

Die Vorlagen nutzen `{{ .Email }}` und `{{ .SiteURL }}` zusätzlich zum Bestätigungslink. Beides stellt Supabase in Auth-Mails bereit.

Das Logo laden die Vorlagen über die absolute Adresse `https://www.taktelio.app/images/mail-logo.png`. Die Datei ist eine auf 360 px verkleinerte PNG-Fassung von `logo_no_bg.png` (67 KB statt 566 KB) und liegt als öffentliche Datei unter `public/images/`. Bewusst keine `{{ .SiteURL }}`-Variable im Bildpfad: Fehlt die Site URL im Projekt, entsteht ein relativer Pfad, den Mailclients nicht laden können. Blockiert ein Mailclient entfernte Bilder, erscheint der Alt-Text „Taktelio“. Farben: `#005800` (Grün) und `#b0f800` (Limette) wie in der App.

Vereinseinladungen in Taktelio werden derzeit als Link zum Weitergeben erzeugt. Die Supabase-Vorlage „Invite user“ ist ein anderer Ablauf und aktiviert keinen automatischen Versand dieser Vereinslinks.

## Einladungsablauf und Redirect-Allowlist

Ein gültiger Einladungslink zeigt bereits vor der Anmeldung den Vereinsnamen und Anzeigenamen der einladenden Person. Die öffentliche Vorschau liefert ausschließlich diese beiden Felder und benötigt den vollständigen zufälligen Einladungstoken. E-Mail-Adressen und sonstige Profildaten werden nicht öffentlich ausgegeben. Nach Anmeldung mit der bestätigten Empfängeradresse wird zusätzlich die Empfängeradresse angezeigt. Erst „Einladung annehmen“ erstellt die Mitgliedschaft. Abgelaufene, widerrufene, bereits verwendete oder für eine andere Adresse bestimmte Links sind nicht annehmbar.

Für die Registrierung wird die Einladung im Bestätigungs-Redirect `https://www.taktelio.app/?invite=<token>` weitergegeben. In Supabase muss zusätzlich zum Stammziel `https://www.taktelio.app` das eng begrenzte Muster `https://www.taktelio.app/?invite=*` zugelassen sein. Die Live-Allowlist wurde am 14. November 2026 gelesen: Sie enthält `https://www.taktelio.app`, `https://taktelio.app`, `https://taktelio.vercel.app` sowie die Muster `https://www.taktelio.app/?invite=*` und `https://taktelio.app/?invite=*`. Ohne das Muster kann die Bestätigung in einem anderen Browser die Einladung verlieren; im ursprünglichen Tab bleibt sie gespeichert.

## App-Mails zu Terminen

Termin-Mails (neu, geändert, abgesagt) verschickt `worker/mail.mjs` über die Resend-HTTP-API. Die Vorlagen `emails/event_created.html`, `emails/event_updated.html` und `emails/event_cancelled.html` nutzen `{{...}}`-Platzhalter und werden im Modul HTML-escaped mit Termin, Datum/Uhrzeit (Europe/Berlin), Ort und Antwortlink gerendert. Der Antwortlink zeigt auf `<APP_URL>/app?event=<Termin-ID>`; die App entfernt den Parameter aus der Adresse, merkt sich die ID für die Sitzung und öffnet den Termin direkt (auch nach Anmeldung). Liegt der Termin nicht im geladenen Zeitraum, holt die Terminansicht ihn über `/api/events/attendance`; ist er gelöscht, erscheint ein Hinweis statt eines leeren Dialogs. Absender und optionales Reply-To kommen aus `MAIL_FROM` und `MAIL_REPLY_TO`, die Linkbasis aus `APP_URL`, der Provider-Key aus `RESEND_API_KEY`. Fehlt `RESEND_API_KEY`, wird nichts beansprucht und nichts versendet.

Doppelversand-Schutz: `public.mail_log` (Migration `20261218211500_mail_log.sql`) speichert je Termin, Vorfall-Typ, Empfänger und Versionsstand einen eindeutigen `dedup_key`. Vor dem Versand beansprucht `public.mail_claim` den Schlüssel mit dem Servergeheimnis `AI_LIMIT_SECRET` (Hash in `private.ai_gate_config`); nach dem Versand setzt `public.mail_finish` den Status auf `sent` oder `failed`. Ein fehlgeschlagener Versand wird beim nächsten Aufruf mit demselben Schlüssel wiederholt, höchstens fünfmal; offene Zeilen älter als fünf Minuten gelten als abgebrochen. Die Tabelle ist für `anon` und `authenticated` gesperrt. Migration vor dem Deploy anwenden. Versandfehler stehen ohne Empfängeradresse und ohne Secrets unter `mail_send_failed`, `mail_claim_rejected` oder `mail_not_configured` im Serverlog.

Erinnerungen an offene Spieler verschickt `worker/event-reminders.mjs` über denselben Mailpfad (Vorlage `emails/event_reminder.html`, Betreff „Erinnerung: …“). Die Empfänger kommen aus `openPlayersForEvent` (`worker/open-responses.mjs`): nur Spieler der Mannschaft ohne Antwort, mit gültiger Adresse und ohne Opt-out. Der Dedup-Schlüssel enthält Termin, Person und den Berliner Kalendertag; `mail_log` lässt damit je Termin, Person und Tag nur eine Erinnerung zu, am Folgetag ist erneut ein Versand möglich. Ein fehlgeschlagener Versand bleibt am selben Tag wiederholbar. Aufruf: `POST /api/events/remind` mit `{eventId}`; erlaubt für Vereinsadministration und Trainer der Mannschaft, abgesagte Termine werden abgewiesen. Antwort: `{ok, eventId, day, sent, skipped, failed, unreachable}`. Einzelfehler brechen den Versand nicht ab und stehen ohne Empfängeradresse unter `reminder_mail_failed` im Serverlog.

## Problem-Meldungen aus der Übungsansicht

Trainer melden fachliche Probleme über „Problem melden“ in der Übungsansicht (`POST /api/exercise-report` mit `{exerciseId, category?, message, contact?, website?}`). Der Server prüft Pflichttext (10 bis 2000 Zeichen), Kategorie, optionalen Kontakt (3 bis 200 Zeichen) und verwirft ausgefüllte Honeypot-Anfragen. Gespeichert wird über `public.create_exercise_report` in `public.exercise_reports` (Migration `20261218220000_exercise_reports.sql`) mit `exercise_id`, Übungstitel, Kategorie, Text, Kontakt, Verein, meldender Person, Zeitstempel und Status `offen`. Die Funktion prüft Anmeldung, Trainerrolle im Verein, Sichtbarkeit der Übung (Grundstock oder eigener Verein) und begrenzt auf fünf Meldungen pro Person in zehn Minuten; direkter Tabellenzugriff ist für `anon` und `authenticated` gesperrt. Gespeicherte Meldungen stehen mit Status `offen`, `erledigt` oder `verworfen` für Auswertungen per service_role/SQL bereit. Ist `EXERCISE_REPORT_EMAIL` gesetzt und `RESEND_API_KEY` vorhanden, geht zusätzlich eine Mail mit Vorlage `emails/exercise_report.html` an diese Adresse (Dedup-Schlüssel je Meldung in `mail_log`, `AI_LIMIT_SECRET` nötig); ein Mailfehler verhindert das Speichern nicht und steht unter `exercise_report_mail_failed` im Serverlog.

## Abschließender Funktionstest

- Neues Konto: Bestätigungsmail kommt an; Link öffnet Taktelio; Vereinseinrichtung funktioniert.
- Passwort zurücksetzen: Mail kommt an; neues Passwort setzen; Anmeldung mit neuem Passwort funktioniert.
- Einladung: Mit der eingeladenen Adresse beitreten; andere Adresse und widerrufener Link werden abgewiesen.
- Zwei Vereine: Konto A kann Daten von Verein B weder lesen noch ändern. Persönliche Trainingspläne bleiben auch für andere Vereinsmitglieder privat.
- Resend-Versandstatus und Supabase-Fehler bei Problemen prüfen. Keine Passwörter, Mail-Tokens oder API-Keys in Fehlerberichte kopieren.

## Offizielle Anleitungen

- https://resend.com/docs/send-with-supabase-smtp
- https://supabase.com/docs/guides/auth/auth-email-templates
- https://supabase.com/docs/guides/auth/redirect-urls

## Persönliches Profil

Vorname und Nachname werden beim Speichern des Profils benötigt. Anzeigename, Telefon, betreute Mannschaft(en) und Trainerqualifikation sind optional. Gespeichert wird nur die validierte Feldliste in Supabase Auth unter `user_metadata.taktelio_profile`; die Sichtbarkeit der Telefonnummer steht getrennt unter `user_metadata.taktelio_visibility`. Diese Angaben werden niemals für Berechtigungen oder Vereinsrollen ausgewertet. Die eigene E-Mail und Vereinsrolle werden weiterhin aus den bestehenden Auth-/Mitgliedschaftsdaten gelesen.

Telefon-Sichtbarkeit: Standard ist `coaches` – sichtbar für die Person selbst, Trainer der Mannschaft und Vereinsadministratoren. Mit `clubs` sieht die Nummer zusätzlich die eigene Mannschaft. Die Ausgabe erfolgt ausschließlich über `workspace_roster` (Migration `20261205190000_profile_visibility.sql`); gibt es keine Nummer, bleibt das Feld leer.

## Bilder

Personen-, Vereins- und Mannschaftsbild liegen in Supabase Storage im Bucket `avatars` (öffentlich lesbar, max. 400 KB, nur WebP). Pfade: `user/<userId>.webp`, `workspace/<workspaceId>.webp`, `team/<teamId>.webp`. Das Hochladen verkleinert das Bild im Browser auf 384 × 384 und wandelt es nach WebP; der Worker prüft Berechtigung, Format und Größe, bevor die Datei im Speicher landet.

Berechtigt sind: die Person selbst, für den Verein Inhaber/Administratoren, für eine Mannschaft deren Trainer oder ein Vereinsadministrator. Die gleiche Regel steht als Storage-Policy in der Datenbank (Migration `20261206120000_images.sql`), damit ein direkter Storage-Aufruf nicht daran vorbeikommt.

Angezeigt wird immer eine URL mit Version (`?v=…`) aus `public.image_versions`; der Trigger auf `storage.objects` schreibt sie nach jedem Wechsel fort. Dadurch sehen andere Personen ein geändertes Bild nach dem nächsten Laden. Die erste Fassung speicherte Bilder nur lokal im Browser — sie wird nicht mehr verwendet.

## Kontolebenszyklus

Beschlossen am 5. Dezember 2026:

- **Vereinsübertragung.** Nur der Inhaber überträgt unter „Verein → Inhaberschaft übergeben“ an ein Vereinsmitglied. Er bleibt als Trainer im Verein. Eine Vereinslöschung gibt es nicht; gelöscht werden weiterhin nur Mannschaften durch Administratoren.
- **Kontolöschung ist hart** (Migration `20261205200000_account_lifecycle.sql` als Vorstufe, `20261219000000_account_hard_delete.sql` für die vollständige Löschung). Eigene Aktion unter „Profil → Konto löschen“ mit Tippbestätigung `LÖSCHEN`: Erst werden Profilmetadaten und Vereinszuordnungen entfernt, Inhalte des Vereins anonymisiert (`created_by NULL`), persönliche Daten und Trainingseinheiten gelöscht, Avatar und Einladungen/Versandzeilen an die eigene Adresse entfernt; zuletzt löscht der Worker das Auth-Konto über die Service-Rolle und beendet die Sitzung. Details und Nachweis: [harte-kontoloeschung.md](harte-kontoloeschung.md).
- **Inhaber-Sperre.** Solange jemand Inhaber eines Vereins ist, verweigert die Löschung mit Hinweis auf die Übergabe. Die App zeigt den Grund vorab über `account_deletion_status`.
- **Darstellung.** Nach der harten Löschung verschwinden Mitgliedschaften und Kadereinträge; Termine, Mannschaften und Vereinsübungen bleiben ohne Autorenangabe. Die weiche Markierung `taktelio_deleted_at` bleibt für Zwischenstände und Bestandskonten erhalten.

Einladungen verwenden den Anzeigenamen, ersatzweise Vor- und Nachname. Neue Einladungen setzen einen gespeicherten Namen voraus. Bestehende Einladungen ohne Namen zeigen vorübergehend „Ein Vereinsadministrator“; nach dem Speichern des Namens zeigen dieselben gültigen Links automatisch den Namen.
