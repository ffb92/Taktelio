import {FileText} from 'lucide-react';
import {Brand} from './AppShell.jsx';
import {cn} from '@/lib/utils';
import {SUPPORT_EMAIL,LEGAL_UPDATED,supportMailto,APP_BASE} from '../lib/support.js';

const NAV=[
 {page:'support',href:'/hilfe',label:'Hilfe'},
 {page:'datenschutz',href:'/datenschutz',label:'Datenschutz'},
];

// Kopf und Fuß der öffentlichen Informationsseiten. Bewusst ohne Sidebar und
// ohne Anmeldung: Hilfe und Datenschutz müssen ohne Konto lesbar sein.
export default function InfoLayout({page,children}){
 const current=page==='datenschutz'?'datenschutz':'support';
 return <div className="flex min-h-dvh flex-col bg-background">
  <a href="#inhalt" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-primary focus:px-4 focus:py-2.5 focus:text-sm focus:font-medium focus:text-primary-foreground">Zum Inhalt springen</a>

  <header className="sticky top-0 z-30 border-b border-border/75 bg-background/88 backdrop-blur-md">
   <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-2 px-4 sm:px-6 lg:px-10">
    <a href="/" aria-label="Taktelio – zur Startseite" className="shrink-0 rounded-lg focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
     <Brand className="[&>span>span]:hidden sm:[&>span>span]:block"/>
    </a>
    <nav aria-label="Hilfe und Datenschutz" className="flex items-center gap-1">
     {NAV.map(item=><a key={item.page} href={item.href} aria-current={current===item.page?'page':undefined} className={cn('inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50',current===item.page?'bg-secondary text-foreground':'text-muted-foreground hover:bg-secondary/60 hover:text-foreground')}>{item.label}</a>)}
    </nav>
   </div>
  </header>

  <main id="inhalt" className="flex-1">{children}</main>

  <footer className="border-t border-border bg-card">
   <div className="mx-auto flex w-full max-w-6xl flex-col gap-7 px-4 py-9 sm:px-6 lg:flex-row lg:items-start lg:justify-between lg:gap-12 lg:px-10">
    <div className="max-w-sm">
     <Brand/>
     <p className="mt-3 text-xs leading-relaxed text-muted-foreground">Taktelio unterstützt Fußballvereine bei Trainingsplanung, Terminen und der Abstimmung im Team. Hilfe- und Datenschutztexte sind Entwürfe, solange die rechtliche Prüfung läuft.</p>
    </div>
    <nav aria-label="Fußzeile" className="grid gap-x-10 gap-y-2 text-sm sm:grid-cols-2">
     <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground sm:col-span-2">Taktelio</p>
     <a href="/hilfe" className="inline-flex min-h-9 items-center text-foreground/85 underline-offset-4 hover:text-primary hover:underline focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50">Hilfe und Support</a>
     <a href="/datenschutz" className="inline-flex min-h-9 items-center text-foreground/85 underline-offset-4 hover:text-primary hover:underline focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50">Datenschutz</a>
     <a href="/hilfe#export" className="inline-flex min-h-9 items-center text-foreground/85 underline-offset-4 hover:text-primary hover:underline focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50">Datenexport</a>
     <a href="/hilfe#konto-loeschen" className="inline-flex min-h-9 items-center text-foreground/85 underline-offset-4 hover:text-primary hover:underline focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50">Konto löschen</a>
     <a href="/impressum" className="inline-flex min-h-9 items-center text-foreground/85 underline-offset-4 hover:text-primary hover:underline focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50">Impressum</a>
     <a href={supportMailto('Frage zu Taktelio')} className="inline-flex min-h-9 items-center break-all text-foreground/85 underline-offset-4 hover:text-primary hover:underline focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50">{SUPPORT_EMAIL}</a>
     <a href={APP_BASE} className="inline-flex min-h-9 items-center text-foreground/85 underline-offset-4 hover:text-primary hover:underline focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50">Zur Anmeldung</a>
    </nav>
   </div>
   <div className="border-t border-border/70">
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-1 px-4 py-4 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-10">
     <p>© {new Date().getFullYear()} Taktelio · Benjamin Westphal, AllaboutITBW</p>
     <p>Stand der Texte: {LEGAL_UPDATED}</p>
    </div>
   </div>
  </footer>
 </div>;
}

// Dunkler Kopfbereich in derselben Anmutung wie die Trainingsbank der App:
// Platzgrün, feine Platzlinien, Limette als Marker.
export function PageHero({kicker,title,lead,meta}){
 return <section className="relative isolate overflow-hidden bg-sidebar text-sidebar-foreground">
  <span className="pitch-lines pointer-events-none absolute inset-0" aria-hidden="true"/>
  <svg aria-hidden="true" viewBox="0 0 260 260" className="pointer-events-none absolute -right-20 top-1/2 hidden size-[24rem] -translate-y-1/2 text-white/[0.07] sm:block lg:-right-10" fill="none" stroke="currentColor" strokeWidth="1.5">
   <rect x="12" y="12" width="236" height="236" rx="4"/>
   <line x1="12" y1="130" x2="248" y2="130"/>
   <circle cx="130" cy="130" r="44"/>
   <circle cx="130" cy="130" r="2.5" fill="currentColor"/>
   <rect x="88" y="12" width="84" height="34"/>
   <rect x="88" y="214" width="84" height="34"/>
  </svg>
  <div className="relative mx-auto w-full max-w-6xl px-4 pb-10 pt-10 sm:px-6 sm:pb-12 sm:pt-12 lg:px-10 lg:pb-14 lg:pt-16">
   <p className="flex items-center gap-2.5 text-xs font-semibold uppercase tracking-[0.14em] text-brand-lime">
    <span className="h-px w-6 bg-brand-lime/80" aria-hidden="true"/>{kicker}
   </p>
   <h1 className="mt-3 max-w-3xl text-balance font-display text-[2.7rem] font-semibold leading-[0.92] text-white sm:text-[3.3rem] lg:text-[3.7rem]">{title}</h1>
   <p className="mt-4 max-w-2xl text-[0.98rem] leading-relaxed text-white/75 sm:text-base">{lead}</p>
   {meta&&<div className="mt-6 flex flex-wrap items-center gap-2">{meta}</div>}
  </div>
 </section>;
}

export function HeroBadge({children}){
 return <span className="inline-flex items-center gap-1.5 rounded-[5px] border border-white/20 bg-white/[0.07] px-2.5 py-1 text-[11px] font-semibold leading-4 text-white/85">{children}</span>;
}

// Kennzeichnung für Abschnitte, deren Wortlaut noch rechtlich geprüft wird.
export function DraftNote({children}){
 return <div className="flex items-start gap-3 rounded-xl border border-border border-l-[3px] border-l-primary bg-accent/60 px-4 py-3.5 text-sm leading-relaxed text-foreground">
  <FileText className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true"/>
  <p><strong className="font-semibold">Entwurf.</strong> {children}</p>
 </div>;
}

// Sprungverzeichnis: auf großen Bildschirmen klebend neben dem Text, auf dem
// Handy als eingeklapptes Bedienelement, damit der Inhalt zuerst kommt.
export function PageToc({items}){
 const list=<ol className="mt-3 space-y-0.5 text-sm">{items.map((item,index)=><li key={item.id}><a href={`#${item.id}`} className="flex min-h-9 items-baseline gap-2.5 rounded-md px-2 py-1.5 text-foreground/80 underline-offset-4 transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"><span className="w-4 shrink-0 text-right text-xs tabular-nums text-muted-foreground">{index+1}</span><span>{item.label}</span></a></li>)}</ol>;
 return <>
  <details className="rounded-xl border border-border bg-card px-4 py-3 xl:hidden">
   <summary className="flex min-h-9 cursor-pointer list-none items-center justify-between gap-3 text-sm font-semibold focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50">Auf dieser Seite<span className="text-xs font-normal text-muted-foreground">anzeigen</span></summary>
   {list}
  </details>
  <nav aria-label="Auf dieser Seite" className="hidden xl:sticky xl:top-24 xl:block xl:self-start">
   <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">Auf dieser Seite</p>
   {list}
  </nav>
 </>;
}
