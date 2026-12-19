import {LifeBuoy,Mail,LogIn,Download,Trash,MessageSquareText,ChevronDown,Users,ShieldCheck,ArrowRight,KeyRound} from 'lucide-react';
import {PageHero,HeroBadge} from './InfoLayout.jsx';
import {SUPPORT_EMAIL,LEGAL_UPDATED,supportMailto} from '../lib/support.js';
import {cn} from '@/lib/utils';

function Faq({question,children}){
 return <details className="group border-b border-border last:border-b-0">
  <summary className="flex min-h-11 cursor-pointer list-none items-start justify-between gap-4 rounded-md py-4 text-left text-[0.98rem] font-semibold leading-snug transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
   <span>{question}</span>
   <ChevronDown aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary transition-transform duration-200 group-open:rotate-180"/>
  </summary>
  <div className="space-y-2.5 pb-5 pr-0 text-[0.94rem] leading-[1.7] text-foreground/85 sm:pr-8">{children}</div>
 </details>;
}

function FaqSection({id,icon:Icon,title,intro,children}){
 const headingId=`${id}-titel`;
 return <section id={id} aria-labelledby={headingId} className="scroll-mt-24 rounded-2xl border border-border bg-card px-5 py-6 shadow-[0_1px_0_rgba(15,59,38,0.03)] sm:px-7 sm:py-7">
  <div className="flex items-start gap-3.5">
   <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-secondary text-primary" aria-hidden="true"><Icon className="size-[18px]"/></span>
   <div className="min-w-0">
    <h2 id={headingId} className="font-display text-[1.9rem] font-semibold leading-[1.0]">{title}</h2>
    {intro&&<p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{intro}</p>}
   </div>
  </div>
  <div className="mt-5 border-t border-border">{children}</div>
 </section>;
}

function InlineList({items}){
 return <ul className="space-y-1.5 pl-0">{items.map(item=><li key={item} className="flex gap-2.5"><span className="mt-[0.62rem] size-1.5 shrink-0 rounded-full bg-primary/55" aria-hidden="true"/><span>{item}</span></li>)}</ul>;
}

function TextLink({href,children}){
 return <a href={href} className="font-medium text-primary underline decoration-primary/30 underline-offset-4 transition-colors hover:decoration-primary focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50">{children}</a>;
}

export default function SupportPage(){
 const toc=[
  {id:'anmeldung',label:'Anmeldung und Einladung'},
  {id:'export',label:'Datenexport'},
  {id:'konto-loeschen',label:'Konto löschen'},
  {id:'meldungen',label:'Kontakt und Meldungen'},
 ];
 return <>
  <PageHero
   kicker="Hilfe"
   title="Hilfe und Support."
   lead="Anmelden, Daten herunterladen, Konto löschen oder ein Problem melden: die häufigsten Fragen und der direkte Kontakt an einer Stelle."
   meta={<HeroBadge><ShieldCheck className="size-3.5" aria-hidden="true"/>Stand {LEGAL_UPDATED}</HeroBadge>}
  />

  <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 lg:px-10 lg:py-12">
   {/* Kontakt steht bewusst vor allen Fragen: Wer Hilfe sucht, sieht sofort, wo er schreiben kann. */}
   <section id="kontakt" aria-labelledby="kontakt-titel" className="scroll-mt-24 overflow-hidden rounded-2xl border border-primary/25 bg-card shadow-[0_1px_0_rgba(15,59,38,0.03)]">
    <div className="grid gap-7 p-5 sm:p-7 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] lg:gap-10">
     <div className="min-w-0">
      <span className="grid size-12 place-items-center rounded-xl bg-sidebar text-brand-lime ring-1 ring-inset ring-white/10" aria-hidden="true"><LifeBuoy className="size-[22px]"/></span>
      <h2 id="kontakt-titel" className="mt-4 font-display text-[2.15rem] font-semibold leading-none">Kontakt</h2>
      <p className="mt-3 max-w-md text-sm leading-relaxed text-muted-foreground">Schreib uns, wenn du nicht weiterkommst, kein Konto anlegen kannst oder eine Frage zu Daten und Löschung hast. Wir antworten per E-Mail an die Adresse, von der du schreibst.</p>
      <a href={supportMailto('Frage zu Taktelio')} className="mt-4 inline-flex min-h-11 max-w-full items-center gap-2.5 rounded-lg text-base font-semibold text-primary underline decoration-brand-lime decoration-[3px] underline-offset-[6px] transition-colors hover:decoration-primary focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50 sm:text-lg">
       <Mail className="size-5 shrink-0" aria-hidden="true"/><span className="min-w-0 break-all">{SUPPORT_EMAIL}</span>
      </a>
      <p className="mt-3 text-xs leading-relaxed text-muted-foreground">Zuständig ist Benjamin Westphal, AllaboutITBW. Bitte schicke niemals dein Passwort oder vollständige Zugangsdaten mit.</p>
     </div>
     <div className="rounded-xl border border-border bg-background/55 px-4 py-4 sm:px-5">
      <h3 className="flex items-center gap-2 text-sm font-semibold"><MessageSquareText className="size-4 text-primary" aria-hidden="true"/>Das hilft uns, schnell zu antworten</h3>
      <ul className="mt-3 space-y-2 text-sm leading-relaxed text-foreground/85">
       {[
        'Vereinsname und deine Rolle (Inhaber, Trainer, Spieler)',
        'E-Mail-Adresse deines Kontos',
        'Was du tun wolltest und was stattdessen passiert ist',
        'Bei Fehlermeldungen: der Text oder ein Screenshot',
       ].map(item=><li key={item} className="flex gap-2.5"><span className="mt-[0.55rem] size-1.5 shrink-0 rounded-full bg-primary/55" aria-hidden="true"/><span>{item}</span></li>)}
      </ul>
     </div>
    </div>
    <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 border-t border-border bg-background/45 px-5 py-3 text-xs text-muted-foreground sm:px-7">
     <span className="font-medium text-foreground/80">Direkt springen:</span>
     <a href="#export" className="font-medium text-primary underline-offset-4 hover:underline">Datenexport</a>
     <a href="#konto-loeschen" className="font-medium text-primary underline-offset-4 hover:underline">Konto löschen</a>
     <a href="/datenschutz" className="font-medium text-primary underline-offset-4 hover:underline">Datenschutz</a>
    </div>
   </section>

   <div className="mt-8 grid gap-6 xl:grid-cols-[minmax(0,1fr)_16rem] xl:items-start xl:gap-10">
    <div className="min-w-0 space-y-6">

     <FaqSection id="anmeldung" icon={LogIn} title="Anmeldung und Einladung" intro="Der Weg hängt davon ab, ob du als Trainer oder als Spieler dabei bist.">
      <Faq question="Wie melde ich mich an?">
       <p>Trainer, Administratoren und Vereinsinhaber melden sich mit E-Mail-Adresse und Passwort an. Spieler melden sich mit einem Anmeldelink per E-Mail an; ein Passwort brauchen sie nicht. Auf der Anmeldeseite wechselst du zwischen beiden Wegen.</p>
      </Faq>
      <Faq question="Ich bekomme keinen Anmeldelink.">
       <p>Prüfe die Schreibweise deiner E-Mail-Adresse und schau in den Spam-Ordner. Der Absender ist <span className="whitespace-nowrap">noreply@taktelio.app</span>. Der Link gilt 15 Minuten und lässt sich nur einmal verwenden. Ist er abgelaufen, fordere auf der Anmeldeseite einen neuen Link an.</p>
       <p>Wer in kurzer Zeit mehrere Links anfordert, wird für einige Minuten gesperrt. Warte dann kurz und versuche es erneut. Zu welcher Adresse es ein Spieler-Konto gibt, hängt an der Einladung deines Trainers.</p>
      </Faq>
      <Faq question="Ich habe mein Passwort vergessen.">
       <p>Wähle auf der Anmeldeseite „Mit Passwort anmelden“ und darunter „Passwort vergessen“. Wir schicken eine E-Mail an deine hinterlegte Adresse. Der Link ist nur begrenzt gültig und lässt sich einmal verwenden. Nach dem Setzen eines neuen Passworts wirst du abgemeldet und meldest dich einmal neu an.</p>
       <p>Spielerkonten haben kein Passwort. Sie fordern einfach einen neuen Anmeldelink an.</p>
      </Faq>
      <Faq question="Ich bekomme die Bestätigungsmail nicht.">
       <p>Nach der Registrierung erhältst du eine Bestätigungsmail. Prüfe den Spam-Ordner und die Schreibweise deiner Adresse. Direkt nach der Registrierung erscheint auf der Anmeldeseite „Bestätigungsmail erneut senden“.</p>
      </Faq>
      <Faq question="Ich habe eine Einladung meines Vereins bekommen.">
       <p>Öffne den Einladungslink und melde dich mit der eingeladenen E-Mail-Adresse an. Eine Einladung gilt sieben Tage. Trainer und Administratoren treten mit Passwort bei, Spieler mit Anmeldelink. Passt deine Adresse nicht zur Einladung, stammt der Link von einem anderen Konto oder ist abgelaufen, bitte deinen Trainer um eine neue Einladung.</p>
      </Faq>
      <Faq question="Wie wechsle ich den Verein oder meine Rolle?">
       <p>Bist du in mehreren Vereinen, wechselst du sie im Profil unter „Vereinswechsel“. Deine Rolle im Verein legt der Verein fest; sie folgt aus deiner Mitgliedschaft und wird nicht von dir selbst geändert.</p>
      </Faq>
      <Faq question="Ich soll meinen Verein übergeben.">
       <p>Als Inhaber eines Vereins findest du im Bereich „Verein“ unter „Inhaberschaft übergeben“ die Auswahl eines anderen Mitglieds. Nach der Übergabe bist du dort Trainer und kannst dein Konto löschen. Eine Übergabe an dich selbst ist nicht möglich; für die Übergabe muss also mindestens eine weitere Person im Verein sein.</p>
      </Faq>
     </FaqSection>

     <FaqSection id="export" icon={Download} title="Datenexport" intro="Du kannst deine personenbezogenen Daten jederzeit als Datei herunterladen.">
      <Faq question="Wie lade ich meine Daten herunter?">
       <p>Melde dich an, öffne dein Profil und wähle in der Karte „Datenexport“ die Schaltfläche „Datenexport herunterladen“. Der Download startet sofort. Die Datei heißt <code className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[0.82em]">taktelio-datenexport-JJJJ-MM-TT.json</code> und enthält einen Stand von dem Tag.</p>
       <p>Der Export enthält immer nur deine eigenen Daten. Fremde Daten, auch aus deinem Verein, sind nicht Teil der Datei.</p>
      </Faq>
      <Faq question="Welche Daten enthält die Datei?">
       <InlineList items={[
        'Konto: E-Mail-Adresse, Profil (Name, Anzeigename, Qualifikation, Telefon), Sichtbarkeit der Telefonnummer, Benachrichtigungseinstellung, Zeitpunkt der Kontoanlage und der letzten Anmeldung',
        'Vereine, in denen du Inhaber bist, und Mitgliedschaften mit Rolle und Vereinsname',
        'Mannschaftszugehörigkeiten mit Rolle und Beitrittsdatum',
        'Einladungen an deine Adresse oder von dir angenommene Einladungen',
        'Deine Trainingseinheiten, Übungen, Termine und Terminserien',
        'Deine Rückmeldungen zu Terminen mit Hinweistext',
        'Deine Übungsmeldungen mit Kontaktfeld und Bearbeitungsstand',
        'Versandprotokoll an deine E-Mail-Adresse',
        'Zeitpunkt der letzten Änderung deines Profilbilds',
       ]}/>
      </Faq>
      <Faq question="Was fehlt in der Datei?">
       <InlineList items={[
        'Daten anderer Personen, zum Beispiel Antworten anderer auf deine Termine oder Einladungen, die du an Dritte geschickt hast samt deren Adresse',
        'Das Profilbild selbst. Die Datei enthält nur den Zeitpunkt der letzten Änderung.',
        'Passwörter, Sitzungstoken und Server-Schlüssel',
        'Deine KI-Anfragen samt erzeugtem Plan',
       ]}/>
      </Faq>
      <Faq question="Der Download schlägt fehl oder die Datei ist zu groß.">
       <p>Der Export ist auf 10 MB begrenzt. Ist dein Bestand größer, wird keine Teilmenge erzeugt. Schreib uns an <a href={supportMailto('Datenexport')} className="font-medium text-primary underline underline-offset-4">{SUPPORT_EMAIL}</a> und nenne die E-Mail-Adresse deines Kontos.</p>
       <p>Bricht der Download ohne Meldung ab, versuche es erneut. Meldet die App einen Fehler, wiederhole den Export später; deine Daten bleiben unverändert.</p>
      </Faq>
      <p className="pt-4 text-xs leading-relaxed text-muted-foreground">Wie der Export und die Löschung genau zusammenhängen, steht auf der <TextLink href="/datenschutz">Datenschutzseite</TextLink>.</p>
     </FaqSection>

     <FaqSection id="konto-loeschen" icon={Trash} title="Konto löschen" intro="Die Löschung ist endgültig. Sie lässt sich nicht rückgängig machen.">
      <Faq question="Wie lösche ich mein Konto?">
       <p>Öffne dein Profil und wähle in der Karte „Konto löschen“ die Schaltfläche „Konto löschen“. Prüfe den Hinweis, tippe zur Bestätigung <strong className="font-semibold text-foreground">LÖSCHEN</strong> ein und wähle „Endgültig löschen“. Danach wirst du abgemeldet und kannst dich mit dem Konto nicht mehr anmelden.</p>
       <p>Möchtest du deine Daten behalten, lade sie vorher über den <TextLink href="#export">Datenexport</TextLink> herunter.</p>
      </Faq>
      <Faq question="Was wird gelöscht?">
       <InlineList items={[
        'Konto und Anmeldung: E-Mail-Adresse, Passwort und alle Sitzungen',
        'Profil: Vor- und Nachname, Anzeigename, Telefonnummer, Qualifikation, Sichtbarkeit der Telefonnummer, Benachrichtigungseinstellung',
        'Profilbild',
        'Vereinsmitgliedschaften und Mannschaftszuordnungen',
        'Deine Zu- und Absagen zu Terminen samt Hinweistext',
        'Deine persönlichen Trainingseinheiten',
        'Das Kontaktfeld deiner Übungsmeldungen',
        'Einladungen an deine E-Mail-Adresse und Einträge im Versandprotokoll an deine Adresse',
        'Der Planinhalt deiner KI-Anfragen',
       ]}/>
      </Faq>
      <Faq question="Was bleibt erhalten?">
       <p>Inhalte, die dem Verein gehören, bleiben bestehen – ohne deinen Namen und ohne Autorenangabe:</p>
       <InlineList items={[
        'Termine und Terminserien, die du angelegt hast',
        'Mannschaften und der Verein selbst',
        'Vereinsübungen, die du angelegt hast',
        'Offene Einladungen an andere Personen',
        'Übungsmeldungen ohne Kontaktfeld',
       ]}/>
       <p>Von deinen KI-Anfragen bleiben Status, Tokenzahl und Kosten ohne Personenbezug und ohne Planinhalt erhalten, weil die Zeile zum Monatsbudget des Vereins zählt.</p>
      </Faq>
      <Faq question="Warum kann ich mein Konto nicht löschen?">
       <p>Bist du Inhaber eines Vereins, musst du den Verein zuerst an ein anderes Mitglied übergeben (Bereich „Verein“). Vereine werden nie mitgelöscht. Gibt es außer dir noch niemanden im Verein, lade zuerst eine Person ein, lass die Einladung annehmen und übergib dann den Verein.</p>
      </Faq>
      <Faq question="Was passiert mit meinen Terminen, Übungen und Rückmeldungen?">
       <p>Termine, Terminserien, Mannschaften und Vereinsübungen bleiben erhalten und verlieren nur die Autorenangabe. Deine persönlichen Trainingseinheiten werden gelöscht; Termine, an denen eine solche Einheit hing, bleiben bestehen. Deine Zusagen und Absagen werden entfernt – die Anwesenheitszahlen vergangener Termine sinken dadurch entsprechend.</p>
      </Faq>
      <Faq question="Kann ich die Löschung rückgängig machen?">
       <p>Nein. Eine gelöschte E-Mail-Adresse und ein gelöschtes Konto können nicht wiederhergestellt werden; eine erneute Registrierung ist ein neues Konto.</p>
       <p>Die Datenbank wird wöchentlich gesichert und Sicherungen werden acht Wochen aufbewahrt. Bis eine Sicherung ersetzt wird, kann sie deine Daten noch enthalten. Sicherungen dienen ausschließlich der Wiederherstellung.</p>
      </Faq>
     </FaqSection>

     <FaqSection id="meldungen" icon={MessageSquareText} title="Kontakt und Meldungen" intro="Zwei Wege: eine E-Mail an den Support oder eine Meldung direkt aus der Übungsansicht.">
      <Faq question="Wie erreiche ich den Support?">
       <p>Schreib an <a href={supportMailto('Frage zu Taktelio')} className="font-medium text-primary underline underline-offset-4">{SUPPORT_EMAIL}</a>. Nenne wenn möglich Vereinsnamen, Konto-E-Mail und dein Anliegen. Passwörter oder vollständige Zugangsdaten gehören nicht in eine E-Mail.</p>
      </Faq>
      <Faq question="Wie melde ich ein Problem mit einer Übung?">
       <p>In der Übungsansicht gibt es „Problem melden“. Wähle eine Kategorie, beschreibe das Problem mit 10 bis 2000 Zeichen und hinterlasse bei Bedarf einen Kontakt für Rückfragen. Die Meldung wird gespeichert und an das Taktelio-Team geschickt.</p>
       <p>Beim Löschen deines Kontos wird das Kontaktfeld geleert; der Meldungstext bleibt ohne Absender erhalten.</p>
      </Faq>
      <Faq question="Meine Sitzung ist abgelaufen. Was nun?">
       <p>Melde dich erneut an. War die Verbindung instabil, kann die Abmeldung am Server fehlgeschlagen sein. In dem Fall meldest du dich im Profil noch einmal ab, bevor du das Gerät verlässt.</p>
      </Faq>
      <Faq question="Wo finde ich die Datenschutzhinweise?">
       <p>Die <TextLink href="/datenschutz">Datenschutzseite</TextLink> beschreibt, welche Daten verarbeitet werden, wie du sie exportierst und was beim Löschen deines Kontos passiert.</p>
      </Faq>
     </FaqSection>
    </div>

    <aside className="space-y-4 xl:sticky xl:top-24 xl:self-start" aria-label="Schnellzugriff">
     <div className="rounded-2xl border border-border bg-card px-4 py-4">
      <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">Auf dieser Seite</p>
      <nav aria-label="Abschnitte der Hilfeseite" className="mt-1.5">
       <ul className="text-sm">
        <li><a href="#kontakt" className="flex min-h-9 items-center gap-2.5 rounded-md px-2 py-1.5 font-medium text-foreground underline-offset-4 hover:bg-secondary focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"><LifeBuoy className="size-4 shrink-0 text-primary" aria-hidden="true"/>Kontakt</a></li>
        {toc.map(item=><li key={item.id}><a href={`#${item.id}`} className={cn('flex min-h-9 items-center gap-2.5 rounded-md px-2 py-1.5 text-foreground/80 underline-offset-4 transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50')}>{item.label}</a></li>)}
       </ul>
      </nav>
     </div>
     <div className="rounded-2xl border border-border bg-secondary/60 px-4 py-4">
      <p className="flex items-center gap-2 text-sm font-semibold"><KeyRound className="size-4 text-primary" aria-hidden="true"/>Kurzweg Konto löschen</p>
      <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">Profil öffnen, Karte „Konto löschen“, zur Bestätigung LÖSCHEN eintippen und „Endgültig löschen“ wählen. Als Vereinsinhaber vorher den Verein übergeben.</p>
      <a href="#konto-loeschen" className="mt-3 inline-flex min-h-9 items-center gap-1.5 text-sm font-medium text-primary underline-offset-4 hover:underline">Schritte ansehen<ArrowRight className="size-4" aria-hidden="true"/></a>
     </div>
     <div className="rounded-2xl border border-border bg-card px-4 py-4">
      <p className="flex items-center gap-2 text-sm font-semibold"><Users className="size-4 text-primary" aria-hidden="true"/>Etwas stimmt nicht mit einer Übung?</p>
      <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">Nutze „Problem melden“ direkt in der Übungsansicht. Die Meldung landet beim Taktelio-Team und wird mit deinem Verein abgeglichen.</p>
     </div>
    </aside>
   </div>
  </div>
 </>;
}
