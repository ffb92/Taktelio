import {ShieldCheck,Download,ArrowRight,ExternalLink} from 'lucide-react';
import {PageHero,HeroBadge,DraftNote,PageToc} from './InfoLayout.jsx';
import {SUPPORT_EMAIL,LEGAL_UPDATED,supportMailto} from '../lib/support.js';
import {cn} from '@/lib/utils';

const TOC=[
 {id:'verantwortlich',label:'Verantwortlich'},
 {id:'daten',label:'Welche Daten wir verarbeiten'},
 {id:'zweck',label:'Zweck und Rechtsgrundlage'},
 {id:'empfaenger',label:'Empfänger und Dienstleister'},
 {id:'export',label:'Datenexport'},
 {id:'loeschung',label:'Konto löschen'},
 {id:'speicherung',label:'Speicherung und Sicherungen'},
 {id:'rechte',label:'Deine Rechte'},
 {id:'offen',label:'Noch zu prüfen'},
];

function Section({id,title,first=false,children}){
 return <section id={id} aria-labelledby={`${id}-titel`} className={cn('scroll-mt-24',!first&&'mt-9 border-t border-border pt-8')}>
  <h2 id={`${id}-titel`} className="text-balance font-display text-[1.85rem] font-semibold leading-[1.02] sm:text-[2.05rem]">{title}</h2>
  <div className="mt-3 space-y-3 text-[0.95rem] leading-[1.7] text-foreground/90">{children}</div>
 </section>;
}

function Subhead({children}){
 return <h3 className="pt-2 text-[0.98rem] font-semibold leading-snug text-foreground">{children}</h3>;
}

function Bullets({items}){
 return <ul className="space-y-1.5">{items.map(item=><li key={item} className="flex gap-2.5"><span className="mt-[0.6rem] size-1.5 shrink-0 rounded-full bg-primary/55" aria-hidden="true"/><span>{item}</span></li>)}</ul>;
}

function Steps({items}){
 return <ol className="space-y-2">{items.map((item,index)=><li key={item} className="flex gap-3"><span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-secondary text-xs font-semibold tabular-nums text-primary" aria-hidden="true">{index+1}</span><span>{item}</span></li>)}</ol>;
}

function InlineLink({href,children,external=false}){
 return <a href={href} {...(external?{target:'_blank',rel:'noreferrer noopener'}:{})} className="inline-flex items-baseline gap-1 font-medium text-primary underline decoration-primary/30 underline-offset-4 transition-colors hover:decoration-primary focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50">{children}{external&&<ExternalLink className="size-3.5 shrink-0" aria-hidden="true"/>}</a>;
}

function DataRow({label,children}){
 return <div className="grid gap-1 border-b border-border py-3 last:border-b-0 sm:grid-cols-[11.5rem_minmax(0,1fr)] sm:gap-4">
  <dt className="text-[0.9rem] font-semibold leading-relaxed text-foreground">{label}</dt>
  <dd className="text-[0.92rem] leading-[1.65] text-foreground/85">{children}</dd>
 </div>;
}

export default function PrivacyPage(){
 return <>
  <PageHero
   kicker="Datenschutz"
   title="Deine Daten. Klar erklärt."
   lead="Welche Daten Taktelio verarbeitet, wie du sie herunterlädst und was passiert, wenn du dein Konto löschst."
   meta={<>
    <HeroBadge><ShieldCheck className="size-3.5" aria-hidden="true"/>Stand {LEGAL_UPDATED}</HeroBadge>
    <HeroBadge>Entwurf – rechtliche Prüfung ausstehend</HeroBadge>
   </>}
  />

  <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 lg:px-10 lg:py-12">
   <DraftNote>Diese Hinweise beschreiben den aktuellen Stand der App und die umgesetzte Export- und Löschstrategie. Die rechtliche Prüfung (insbesondere Art. 17 DSGVO, berechtigtes Interesse an Vereinshistorie, minderjährige Spieler und Aufbewahrungsfristen) steht aus. Was noch offen ist, steht am Ende unter „Noch zu prüfen“.</DraftNote>

   <div className="mt-8 grid gap-8 xl:grid-cols-[16rem_minmax(0,1fr)] xl:items-start xl:gap-12">
    <PageToc items={TOC}/>

    <article className="min-w-0 max-w-[50rem] rounded-2xl border border-border bg-card px-5 py-7 shadow-[0_1px_0_rgba(15,59,38,0.03)] sm:px-9 sm:py-9">

     <Section id="verantwortlich" title="Verantwortlich" first>
      <p>Verantwortlich für die Verarbeitung ist <strong className="font-semibold text-foreground">Benjamin Westphal, AllaboutITBW, Bergisch Gladbach</strong>. Datenschutzanfragen gehen an <InlineLink href={supportMailto('Datenschutzanfrage')}>{SUPPORT_EMAIL}</InlineLink>.</p>
      <p>Taktelio wird für Fußballvereine betrieben. Vereine legen eigene Konten und Mannschaften an und entscheiden, wen sie einladen und welche Inhalte sie in Terminen, Übungen, Trainingseinheiten und der Mannschaftskasse erfassen. Für diese Inhalte ist der jeweilige Verein verantwortlich; wir verarbeiten sie, um die App bereitzustellen.</p>
     </Section>

     <Section id="daten" title="Welche Daten wir verarbeiten">
      <p>Wir verarbeiten die Daten, die für Anmeldung, Vereinsverwaltung, Termine, Trainingsplanung und Mannschaftskasse anfallen. Manche Angaben sind freiwillig; wo das so ist, steht es dabei.</p>
      <dl className="mt-4">
       <DataRow label="Konto und Anmeldung">E-Mail-Adresse, Passwort (nur als Hash gespeichert), Zeitpunkt der Kontoanlage, der Bestätigung und der letzten Anmeldung.</DataRow>
       <DataRow label="Profil">Vorname, Nachname, Anzeigename (optional), Telefonnummer (optional), Trainerqualifikation (optional), Sichtbarkeit der Telefonnummer, Einstellung zu Termin- und Zahlungserinnerungs-Mails, Profilbild. Deinen Namen sehen die Mitglieder deines Vereins, deine E-Mail-Adresse Trainer, Administratoren und Kassenwarte deiner Mannschaft. Deine Telefonnummer regelst du über die Sichtbarkeitseinstellung.</DataRow>
       <DataRow label="Verein und Mannschaft">Vereinszugehörigkeit mit Rolle (Inhaber, Administrator, Trainer, Spieler) und Mannschaftszugehörigkeiten mit Mannschaftsrolle.</DataRow>
       <DataRow label="Termine">Termine und Terminserien, die du anlegst; deine Zusagen und Absagen zu Terminen mit dem optionalen Hinweistext.</DataRow>
       <DataRow label="Mannschaftskasse">Beiträge der Mannschaftskasse mit Titel, Betrag, Saison, Fälligkeit und Zuordnung zu den Kaderspielern; je Spieler Zahlungsstatus, Zahldatum und Notiz; Kassenwart-Zuordnung je Mannschaft; Beiträge und Ein-/Ausgaben des Vereins mit Art, Betrag, Datum und Beschreibung. Vereinsadministratoren, Trainer und Kassenwarte der Mannschaft sehen die Kasse ihrer Mannschaft; Spieler sehen nur den eigenen Zahlungsstand.</DataRow>
       <DataRow label="Training">Deine Trainingseinheiten mit Inhalt; Übungen, die du anlegst; Übungsmeldungen mit Kategorie, Text und optionalem Kontaktfeld. Bei KI-Anfragen speichern wir Status, Tokenzahl, Kosten, die erzeugte Antwort und einen Hash der Eingabe zur Wiederholungserkennung.</DataRow>
       <DataRow label="Einladungen und Versand">E-Mail-Adresse der eingeladenen Person, Rolle, Ablaufdatum und Annahmestatus der Einladung. Im Versandprotokoll stehen Empfänger, Vorlage, Status, Anzahl der Versuche und Zeitpunkte; das gilt auch für Zahlungserinnerungen der Mannschaftskasse.</DataRow>
       <DataRow label="Benachrichtigungen">Ob du Termin-Mails und Zahlungserinnerungen der Mannschaftskasse per E-Mail erhalten möchtest.</DataRow>
      </dl>
     </Section>

     <Section id="zweck" title="Zweck und Rechtsgrundlage">
      <p>Die Daten werden verarbeitet, um</p>
      <Bullets items={[
       'die Anmeldung und die Zuordnung zu Verein und Mannschaft zu ermöglichen,',
       'Termine, Rückmeldungen, Übungen und Trainingseinheiten bereitzustellen,',
       'die Mannschaftskasse mit Beiträgen, Zahlungsständen und Ein-/Ausgaben bereitzustellen,',
       'Einladungen, Termin-Mails und Zahlungserinnerungen der Mannschaftskasse an die hinterlegte Adresse zu senden,',
       'gemeldete Übungsprobleme fachlich zu prüfen und',
       'Missbrauch und Kosten von KI-Anfragen über das Monatsbudget des Vereins zu begrenzen.',
      ]}/>
      <p>Welche Rechtsgrundlage nach Art. 6 DSGVO für die einzelnen Zwecke gilt, gehört zur rechtlichen Prüfung. Wir verkaufen keine Daten und versenden keine Werbe-E-Mails.</p>
     </Section>

     <Section id="empfaenger" title="Empfänger und Dienstleister">
      <p>Wir setzen technische Dienstleister als Auftragsverarbeiter ein:</p>
      <Bullets items={[
       'Supabase: Datenbank, Anmeldung und Speicher für Bilder',
       'Vercel: Auslieferung der App und Ausführung der Serverfunktionen',
       'Resend: Versand der E-Mails (Bestätigung, Passwort-Reset, Einladungen, Termin-Mails, Zahlungserinnerungen der Mannschaftskasse)',
       'OpenAI: Erzeugung von Trainingsentwürfen. Übermittelt werden Trainingsvorgaben, die ausgewählte Übungsliste, der bisherige Entwurf und Änderungswünsche; nicht dein Name, deine E-Mail-Adresse oder dein Profil.',
      ]}/>
      <p>Innerhalb eines Vereins sehen Trainer und Administratoren die Daten der Personen, die ihren Mannschaften zugeordnet sind. Kassenwarte sehen die Kasse ihrer Mannschaft, den Zahlungsstand und die Namen und E-Mail-Adressen der Spieler ihrer Mannschaft. Deine Telefonnummer siehst du in der Sichtbarkeitseinstellung: nur Trainerschaft und Administration oder alle Vereinsmitglieder.</p>
      <p>Darüber hinaus geben wir keine Daten weiter, außer wenn eine gesetzliche Pflicht es verlangt.</p>
     </Section>

     <Section id="export" title="Datenexport">
      <p>Du kannst jederzeit eine Datei mit deinen personenbezogenen Daten herunterladen. Damit erfüllst du dein Auskunfts- und Übertragbarkeitsrecht, ohne auf uns warten zu müssen.</p>
      <Steps items={[
       'Melde dich an und öffne dein Profil.',
       'Wähle in der Karte „Datenexport“ die Schaltfläche „Datenexport herunterladen“.',
       'Der Browser speichert eine JSON-Datei mit dem Namen taktelio-datenexport-JJJJ-MM-TT.json (Datum in UTC).',
      ]}/>
      <Subhead>Inhalt der Datei</Subhead>
      <Bullets items={[
       'Konto und Profil: E-Mail-Adresse, Name, Anzeigename, Qualifikation, Telefon, Sichtbarkeit, Benachrichtigungseinstellung, Kontoanlage, letzte Anmeldung',
       'Vereine, in denen du Inhaber bist, Mitgliedschaften mit Rolle, Mannschaftszugehörigkeiten',
       'Einladungen an deine Adresse und von dir angenommene Einladungen',
       'Deine Trainingseinheiten, Übungen, Termine und Terminserien',
       'Deine Termin-Rückmeldungen mit Hinweistext und deine Übungsmeldungen mit Kontaktfeld',
       'Mannschaftskasse: selbst angelegte Beiträge und Ein-/Ausgaben, dein eigener Zahlungsstand (Status, bezahlt am, Notiz) und deine Kassenwart-Zuordnungen',
       'Versandprotokoll an deine E-Mail-Adresse',
       'Zeitpunkt der letzten Änderung deines Profilbilds',
      ]}/>
      <Subhead>Nicht enthalten</Subhead>
      <Bullets items={[
       'Daten anderer Personen: Antworten anderer auf deine Termine, Einladungen, die du an Dritte geschickt hast, samt deren Adressen',
       'Zahlungsstände und Notizen anderer Spieler desselben Beitrags sowie wer eine Kassenwart-Zuordnung angelegt hat',
       'Das Profilbild als Bilddatei (nur der Änderungszeitpunkt)',
       'Passwörter, Sitzungstoken und Server-Schlüssel',
       'KI-Anfragen mit erzeugtem Planinhalt',
      ]}/>
      <p>Der Export ist auf 10 MB begrenzt. Ist er größer, wird keine Teilmenge erzeugt; dann hilft dir der Support unter <InlineLink href={supportMailto('Datenexport')}>{SUPPORT_EMAIL}</InlineLink>. Die Datei ist eine Momentaufnahme in sich stimmiger Daten. Die Schritte in der App stehen auch in der <InlineLink href="/hilfe#export">Hilfe</InlineLink>.</p>
     </Section>

     <Section id="loeschung" title="Konto löschen">
      <p>Du entscheidest selbst, wann dein Konto gelöscht wird. Die Löschung ist endgültig und nicht umkehrbar; danach sind deine E-Mail-Adresse und dein Konto nicht mehr anmeldbar.</p>
      <Steps items={[
       'Öffne dein Profil und wähle in der Karte „Konto löschen“ die Schaltfläche „Konto löschen“.',
       'Die App prüft, ob du Inhaber eines Vereins bist. Wenn ja, wird die Löschung dort abgebrochen und dir der Verein genannt.',
       'Tippe zur Bestätigung LÖSCHEN ein und wähle „Endgültig löschen“. Die App entfernt deine Daten, löscht dein Konto und meldet dich ab.',
      ]}/>
      <p><strong className="font-semibold text-foreground">Vereinsinhaber:</strong> Ein Verein wird nie mitgelöscht. Übergib den Verein zuerst im Bereich „Verein“ an ein anderes Mitglied („Inhaberschaft übergeben“). Gibt es nur dich im Verein, lade zuerst eine Person ein und lass die Einladung annehmen.</p>

      <Subhead>Wird gelöscht</Subhead>
      <Bullets items={[
       'Konto samt E-Mail-Adresse, Passwort und allen Sitzungen',
       'Profil: Vor- und Nachname, Anzeigename, Telefonnummer, Qualifikation, Sichtbarkeit, Benachrichtigungseinstellung',
       'Profilbild',
       'Vereinsmitgliedschaften und Mannschaftszuordnungen',
       'Deine Termin-Rückmeldungen samt Hinweistext',
       'Dein Zahlungsstand in der Mannschaftskasse und deine Kassenwart-Zuordnungen',
       'Deine persönlichen Trainingseinheiten',
       'Das Kontaktfeld deiner Übungsmeldungen',
       'Einladungen an deine E-Mail-Adresse und Einträge im Versandprotokoll an deine Adresse',
       'Der Planinhalt (Ergebnis) deiner KI-Anfragen',
      ]}/>

      <Subhead>Bleibt erhalten, ohne Bezug zu deiner Person</Subhead>
      <Bullets items={[
       'Termine und Terminserien, die du angelegt hast – ohne Autorenangabe',
       'Mannschaften und der Verein',
       'Vereinsübungen, die du angelegt hast – ohne Autorenangabe',
       'Offene Einladungen an andere Personen – ohne Absender',
       'Beiträge und Ein-/Ausgaben der Mannschaftskasse, die du angelegt hast – ohne Autorenangabe',
       'Übungsmeldungen ohne Kontaktfeld – ohne Absender',
       'KI-Abrechnungszeilen mit Status, Tokenzahl und Kosten – ohne Nutzerbezug und ohne Planinhalt, weil sie zum Monatsbudget des Vereins zählen',
      ]}/>

      <Subhead>Was das praktisch bedeutet</Subhead>
      <Bullets items={[
       'Deine Zusagen und Absagen verschwinden. Anwesenheitszahlen vergangener Termine sinken dadurch rückwirkend.',
       'Von dir angelegte Termine bleiben bestehen. Das Recht, deine eigenen Termine zu löschen, endet mit dem Konto.',
       'Dein Zahlungsstand und deine Kassenwart-Zuordnungen in der Mannschaftskasse verschwinden; von dir angelegte Beiträge und Ein-/Ausgaben bleiben ohne Autorenangabe bestehen.',
       'Freitextinhalte wie Terminnotizen oder Meldungstexte können deinen Namen enthalten. Sie werden nicht automatisch geändert; dazu siehe „Noch zu prüfen“.',
       'Deine E-Mail-Adresse und dein Name können in Datenbanksicherungen noch bis zu acht Wochen enthalten sein, bis die Sicherung ersetzt wird.',
      ]}/>
     </Section>

     <Section id="speicherung" title="Speicherung und Sicherungen">
      <p>Deine Daten bleiben gespeichert, solange dein Konto besteht. Nach der Löschung bleiben nur die oben genannten Inhalte ohne Personenbezug erhalten.</p>
      <Bullets items={[
       'Versandprotokoll: Zeilen an deine E-Mail-Adresse werden bei der Kontolöschung entfernt.',
       'Datenbanksicherung: Die Datenbank wird wöchentlich gesichert. Sicherungen werden acht Wochen aufbewahrt, danach ersetzt, und dienen ausschließlich der Wiederherstellung nach einem Ausfall.',
      ]}/>
      <p>Aufbewahrungsfristen für Vereinsinhalte (Termine, Übungen, Meldungen, Mannschaftskasse) sind noch nicht festgelegt und stehen unter „Noch zu prüfen“.</p>
     </Section>

     <Section id="rechte" title="Deine Rechte">
      <ul className="space-y-1.5">
       {[
        <>Auskunft (Art. 15 DSGVO): Lade deine Daten über den Datenexport herunter oder schreib uns.</>,
        <>Berichtigung (Art. 16 DSGVO): Name, Telefon, Qualifikation und Sichtbarkeit änderst du selbst im Profil.</>,
        <>Löschung (Art. 17 DSGVO): Lösche dein Konto im Profil nach dem beschriebenen Weg.</>,
        <>Einschränkung der Verarbeitung (Art. 18 DSGVO) und Widerspruch (Art. 21 DSGVO): Schreib uns an die Support-Adresse; wir prüfen dein Anliegen.</>,
        <>Datenübertragbarkeit (Art. 20 DSGVO): Der Datenexport liefert deine Daten als JSON-Datei.</>,
        <>Beschwerde bei der Aufsichtsbehörde: Landesbeauftragte für Datenschutz und Informationsfreiheit Nordrhein-Westfalen (<InlineLink href="https://www.ldi.nrw.de" external>ldi.nrw.de</InlineLink>).</>,
       ].map((item,index)=><li key={index} className="flex gap-2.5"><span className="mt-[0.6rem] size-1.5 shrink-0 rounded-full bg-primary/55" aria-hidden="true"/><span>{item}</span></li>)}
      </ul>
      <p>Für Anfragen zu deinen Rechten genügt eine E-Mail an <InlineLink href={supportMailto('Datenschutzanfrage')}>{SUPPORT_EMAIL}</InlineLink>. Damit wir keine Daten an Unbefugte herausgeben, prüfen wir, dass die Anfrage zu deinem Konto passt.</p>
     </Section>

     <Section id="offen" title="Noch zu prüfen">
      <p>Diese Punkte sind bekannt, aber noch nicht abschließend geklärt. Bis dahin bleibt die Seite ein Entwurf.</p>
      <ol className="space-y-2.5">
       {[
        ['Freitextinhalte mit Namen', 'Terminnotizen, Übungstexte, Meldungstexte und Zahlungsnotizen der Mannschaftskasse bleiben beim Verein und können den Namen der gelöschten Person enthalten. Sie werden nicht automatisch bereinigt. Nötig sind eine benannte Ansprechperson und ein Ablauf für die manuelle Sichtung bei begründetem Verlangen.'],
        ['Versandprotokoll', 'Zeilen an die gelöschte E-Mail-Adresse werden entfernt. Ob Vereine Versandnachweise bei Bedarf aufbewahren müssen, ist rechtlich zu prüfen.'],
        ['Rechtliche Bewertung insgesamt', 'Art. 17 DSGVO, berechtigtes Interesse an der Vereinshistorie, minderjährige Spieler und Aufbewahrungsfristen sind technisch eingeordnet, aber nicht rechtlich abschließend geprüft.'],
        ['Pflichtangaben', 'Vollständige Postanschrift des Verantwortlichen und die Informationen nach Art. 13 DSGVO werden vor dem öffentlichen Betrieb ergänzt.'],
        ['Rechtsgrundlagen', 'Die Zuordnung der Rechtsgrundlagen nach Art. 6 DSGVO zu den einzelnen Zwecken steht aus.'],
        ['Aufbewahrung von Vereinsinhalten', 'Fristen für Termine, Übungen, Meldungen und Mannschaftskasse sind festzulegen. Sicherungen werden derzeit acht Wochen aufbewahrt.'],
       ].map(([title,text])=><li key={title} className="flex gap-3"><span className="mt-[0.55rem] size-1.5 shrink-0 rounded-full bg-primary/55" aria-hidden="true"/><span><strong className="font-semibold text-foreground">{title}:</strong> {text}</span></li>)}
      </ol>
      <div className="mt-5 flex flex-wrap gap-2">
       <a href="/hilfe" className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50">Zur Hilfe<ArrowRight className="size-4" aria-hidden="true"/></a>
       <a href="/hilfe#export" className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border bg-card px-4 text-sm font-medium text-foreground transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"><Download className="size-4" aria-hidden="true"/>Datenexport in der App</a>
      </div>
     </Section>
    </article>
   </div>
  </div>
 </>;
}
