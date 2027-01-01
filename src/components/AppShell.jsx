import {useEffect,useState} from 'react';
import {CalendarDays,ClipboardList,ChevronsUpDown,Home,Megaphone,Search,Users,UserRound,Building2,LogOut,PenTool,LifeBuoy,ShieldCheck} from 'lucide-react';
import {cachedImage,loadImages} from '@/lib/avatar.js';
import {cn} from '@/lib/utils';
import {DropdownMenu,DropdownMenuContent,DropdownMenuItem,DropdownMenuLabel,DropdownMenuSeparator,DropdownMenuTrigger} from '@/components/ui/dropdown-menu';

const NAV_ITEMS=[
 {id:'start',label:'Start',shortLabel:'Start',icon:Home,coachOnly:true},
 {id:'training',label:'Training',shortLabel:'Training',icon:ClipboardList,coachOnly:true},
 {id:'events',label:'Termine',shortLabel:'Termine',icon:CalendarDays},
 {id:'social',label:'Social Media',shortLabel:'Social',icon:Megaphone,coachOnly:true},
 {id:'scouting',label:'Scouting',shortLabel:'Scouting',icon:Search,coachOnly:true},
 {id:'taktik',label:'Taktik',shortLabel:'Taktik',icon:PenTool,coachOnly:true},
];

const PAGE_TITLES={start:'Start',training:'Training',events:'Termine',social:'Social Media',scouting:'Scouting',taktik:'Taktik',profil:'Profil',verein:'Verein',mannschaft:'Mannschaft'};
const ACCOUNT_PAGES=['profil','verein','mannschaft'];

export function Brand({className,inverted=false}){
 return <div className={cn('flex items-center gap-3',className)}>
  <img src="/images/brand-icon.webp" alt="" width="40" height="40" decoding="async" className="size-10 shrink-0"/>
  <span className="flex min-w-0 flex-col">
   <img src="/images/brand-wordmark.webp" alt="Taktelio" width="113" height="24" decoding="async" className={cn('h-6 w-auto',inverted&&'brightness-0 invert')}/>
   <span className={cn('text-[11px] leading-tight',inverted?'text-white/55':'text-muted-foreground')}>Raum für dein Team.</span>
  </span>
 </div>;
}

function initials(name){
 const parts=name.trim().split(/\s+/).filter(Boolean);
 if(!parts.length)return 'T';
 return (parts[0][0]+(parts.length>1?parts[parts.length-1][0]:'')).toUpperCase();
}

function SidebarPitch(){
 return <svg aria-hidden="true" viewBox="0 0 260 260" className="pointer-events-none absolute -bottom-14 -right-16 hidden size-64 text-white/[0.055] lg:block" fill="none" stroke="currentColor" strokeWidth="1.5">
  <rect x="12" y="12" width="236" height="236" rx="4"/>
  <line x1="12" y1="130" x2="248" y2="130"/>
  <circle cx="130" cy="130" r="44"/>
  <circle cx="130" cy="130" r="2.5" fill="currentColor"/>
  <rect x="88" y="12" width="84" height="34"/>
  <rect x="88" y="214" width="84" height="34"/>
 </svg>;
}

export default function AppShell({page,onNavigate,onLogout,role='trainer',user,workspaces=[],workspaceId,navigation=true,dark=false,children}){
 const club=workspaces.find(w=>w.id===workspaceId);
 const profile=user?.profile||{};
 const fullName=profile.displayName||[profile.firstName,profile.lastName].filter(Boolean).join(' ')||user?.email||'Trainer';
 // Bild für Person und Verein aus dem Speicher, nicht lokal auf dem Gerät.
 const [avatar,setAvatar]=useState(()=>cachedImage('user',user?.id));
 const [clubImage,setClubImage]=useState(()=>cachedImage('workspace',workspaceId));
 useEffect(()=>{
  if(user?.id)loadImages({user:user.id,workspace:workspaceId},workspaceId);
  const sync=()=>{setAvatar(cachedImage('user',user?.id));setClubImage(cachedImage('workspace',workspaceId))};
  sync();
  window.addEventListener('taktelio:images',sync);
  return()=>window.removeEventListener('taktelio:images',sync);
 },[user?.id,workspaceId]);
 const items=NAV_ITEMS.filter(item=>!item.coachOnly||role!=='player');
 const columns=items.length>=6?'grid-cols-6':items.length>=5?'grid-cols-5':items.length===4?'grid-cols-4':items.length===3?'grid-cols-3':items.length===2?'grid-cols-2':'grid-cols-1';
 const accountActive=ACCOUNT_PAGES.includes(page);

 return <div className="flex min-h-dvh flex-col lg:flex-row">
  {navigation&&<aside className="print-hidden fixed inset-x-0 bottom-0 z-40 border-t border-sidebar-border bg-sidebar text-sidebar-foreground lg:sticky lg:inset-x-auto lg:top-0 lg:bottom-auto lg:flex lg:h-dvh lg:w-[16.5rem] lg:shrink-0 lg:flex-col lg:overflow-hidden lg:border-t-0 lg:border-r">
   <SidebarPitch/>
   <div className="relative hidden items-center px-5 pb-5 pt-6 lg:flex">
    <Brand inverted/>
   </div>

   <div className="relative hidden px-3 lg:block">
    <div className="flex items-center gap-3 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2.5">
     <span className="grid size-9 shrink-0 place-items-center overflow-hidden rounded-lg bg-white/10 text-brand-lime">
      {clubImage?<img src={clubImage} alt="" width="36" height="36" className="size-9 object-cover"/>:<Users className="size-4"/>}
     </span>
     <div className="min-w-0">
      <p className="text-[11px] font-medium text-white/60">Verein</p>
      <p className="truncate text-sm font-semibold leading-tight text-white">{club?.name||'Noch kein Verein'}</p>
     </div>
    </div>
   </div>

   <nav aria-label="Hauptnavigation" className={cn('relative grid gap-1 px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2 lg:mt-6 lg:flex lg:flex-1 lg:flex-col lg:gap-0.5 lg:px-3 lg:pb-0 lg:pt-0',columns)}>
    {items.map(item=>{
     const Icon=item.icon,active=page===item.id;
     return <button key={item.id} type="button" aria-label={item.label} aria-current={active?'page':undefined} onClick={()=>onNavigate(item.id)} className={cn('group relative flex min-h-14 flex-col items-center justify-center gap-1 rounded-lg px-1 py-2 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-sidebar-ring/60 lg:min-h-11 lg:flex-row lg:justify-start lg:gap-3 lg:rounded-md lg:px-3 lg:py-2.5 lg:text-sm',active?'text-white lg:bg-sidebar-accent':'text-white/55 hover:text-white lg:hover:bg-white/[0.05]')}>
      {active&&<span className="nav-marker absolute left-0 top-1/2 hidden h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-brand-lime lg:block" aria-hidden="true"/>}
      {active&&<span className="absolute top-1.5 h-0.5 w-6 rounded-full bg-brand-lime lg:hidden" aria-hidden="true"/>}
      <span className={cn('grid size-7 place-items-center rounded-md transition-colors lg:size-auto lg:rounded-none',active?'text-brand-lime':'lg:group-hover:text-white')}>
       <Icon className="size-5 lg:size-[18px]"/>
      </span>
      <span className="lg:hidden">{item.shortLabel}</span>
      <span className="hidden lg:inline">{item.label}</span>
     </button>;
    })}
   </nav>

   <DropdownMenu>
    <DropdownMenuTrigger asChild>
     <button type="button" aria-label="Konto-Menü" aria-current={accountActive?'page':undefined} className={cn('fixed right-2 top-1 z-40 grid size-12 place-items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50 lg:static lg:mt-auto lg:flex lg:size-auto lg:w-full lg:items-center lg:justify-start lg:gap-3 lg:rounded-none lg:border-t lg:border-sidebar-border lg:px-4 lg:py-4 lg:focus-visible:ring-sidebar-ring/60',accountActive?'lg:bg-sidebar-accent':'lg:hover:bg-white/[0.05]')}>
      <span className={cn('grid size-9 shrink-0 place-items-center overflow-hidden rounded-full bg-brand-lime text-xs font-bold text-ink shadow-sm ring-2 ring-card transition-shadow lg:ring-0',accountActive&&'ring-brand-lime/70 ring-offset-2 ring-offset-sidebar')}>{avatar?<img src={avatar} alt="" width="36" height="36" className="size-9 object-cover"/>:initials(fullName)}</span>
      <span className="hidden min-w-0 flex-1 text-left lg:block">
       <span className="block truncate text-sm font-semibold leading-tight text-white">{fullName}</span>
       <span className="block truncate text-xs font-normal text-white/60">{user?.email}</span>
      </span>
      <ChevronsUpDown className={cn('hidden size-4 shrink-0 text-white/40 lg:block',accountActive&&'text-brand-lime')}/>
     </button>
    </DropdownMenuTrigger>
    <DropdownMenuContent side="top" align="end" sideOffset={10} className="w-64 lg:mb-1">
     <DropdownMenuLabel className="flex flex-col gap-0.5 px-2.5 py-2">
      <span className="truncate text-sm font-semibold text-foreground">{fullName}</span>
      <span className="truncate text-xs font-normal text-muted-foreground">{user?.email}</span>
     </DropdownMenuLabel>
     <DropdownMenuSeparator/>
     <DropdownMenuItem onSelect={()=>onNavigate('profil')}><UserRound/>Profil</DropdownMenuItem>
     <DropdownMenuItem onSelect={()=>onNavigate('verein')}><Building2/>Verein</DropdownMenuItem>
     {role!=='player'&&<DropdownMenuItem onSelect={()=>onNavigate('mannschaft')}><Users/>Mannschaft</DropdownMenuItem>}
     <DropdownMenuSeparator/>
     <DropdownMenuItem asChild><a href="/hilfe"><LifeBuoy/>Hilfe und Support</a></DropdownMenuItem>
     <DropdownMenuItem asChild><a href="/datenschutz"><ShieldCheck/>Datenschutz</a></DropdownMenuItem>
     {onLogout&&<>
      <DropdownMenuSeparator/>
      <DropdownMenuItem variant="destructive" onSelect={()=>onLogout()}><LogOut/>Abmelden</DropdownMenuItem>
     </>}
    </DropdownMenuContent>
   </DropdownMenu>
  </aside>}

  <div className={cn('flex min-w-0 flex-1 flex-col',dark&&'relative bg-gradient-to-b from-[#0b2a1c] to-[#08261a] text-[#eff4ec]')}>
   {dark&&<div aria-hidden="true" className="pointer-events-none absolute inset-0" style={{backgroundImage:'linear-gradient(rgba(255,255,255,.045) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.045) 1px,transparent 1px)',backgroundSize:'44px 44px'}}/>}
   {/* Auf dunkel (Entwurf D) steht die Kopfzeile im Fluss wie im Mock: sie ist
       durchsichtig und darf beim Scrollen nicht über den Inhalt legen. Der
       helle Bestand bleibt sticky mit deckender Fläche. */}
   <header className={cn('print-hidden flex items-center gap-3 border-b',dark?'relative z-10 border-transparent bg-transparent':'sticky top-0 z-30 border-border/75 bg-background/88 backdrop-blur-md',navigation?'h-14 px-4 lg:h-16 lg:px-10':'h-16 px-4 sm:px-6')}>
    {navigation?<>
     <div className="flex min-w-0 items-center gap-2.5 lg:hidden">
      <h1 className="sr-only">{PAGE_TITLES[page]||'Taktelio'}</h1>
      <Brand inverted={dark} className="[&>span>span]:hidden"/>
     </div>
     <div className="hidden min-w-0 items-center gap-3 lg:flex">
      <span className={cn('h-7 w-0.5 rounded-full',dark?'bg-brand-lime':'bg-primary/70')} aria-hidden="true"/>
      <div className="min-w-0">
       <p className={cn('truncate text-[11px] font-medium leading-tight',dark?'text-white/60':'text-muted-foreground')}>{club?.name||'Taktelio'}</p>
       <h1 className={cn('truncate font-display text-[1.35rem] font-semibold leading-tight',dark&&'text-[#eff4ec]')}>{PAGE_TITLES[page]||'Taktelio'}</h1>
      </div>
     </div>
    </>:<Brand/>}
   </header>

   <main className={cn('mx-auto w-full flex-1 px-4 py-5 sm:px-6',navigation?'max-w-[80rem] pb-28 lg:px-10 lg:py-8 lg:pb-14':'max-w-xl pb-12 pt-8',dark&&'relative z-10')}>
    {children}
   </main>
  </div>
 </div>;
}
