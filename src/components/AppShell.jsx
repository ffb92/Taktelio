import React,{useEffect,useState} from 'react';
import {CalendarDays,ClipboardList,ChevronsUpDown,Megaphone,Search,Users,UserRound,Building2,LogOut,PenTool} from 'lucide-react';
import {cachedImage,loadImages} from '@/lib/avatar.js';
import {cn} from '@/lib/utils';
import {DropdownMenu,DropdownMenuContent,DropdownMenuItem,DropdownMenuLabel,DropdownMenuSeparator,DropdownMenuTrigger} from '@/components/ui/dropdown-menu';

const NAV_ITEMS=[
 {id:'training',label:'Training',shortLabel:'Training',icon:ClipboardList,coachOnly:true},
 {id:'events',label:'Termine',shortLabel:'Termine',icon:CalendarDays},
 {id:'social',label:'Social Media',shortLabel:'Social',icon:Megaphone,coachOnly:true},
 {id:'scouting',label:'Scouting',shortLabel:'Scouting',icon:Search,coachOnly:true},
 {id:'taktik',label:'Taktik',shortLabel:'Taktik',icon:PenTool,coachOnly:true},
];

const PAGE_TITLES={training:'Training',events:'Termine',social:'Social Media',scouting:'Scouting',taktik:'Taktik',profil:'Profil',verein:'Verein',mannschaft:'Mannschaft'};
const ACCOUNT_PAGES=['profil','verein','mannschaft'];

export function Brand({className}){
  return <div className={cn('flex items-center gap-3',className)}>
    <img src="/images/brand-icon.webp" alt="" width="40" height="40" decoding="async" className="size-10 shrink-0"/>
    <span className="flex min-w-0 flex-col">
      <img src="/images/brand-wordmark.webp" alt="Taktelio" width="113" height="24" decoding="async" className="h-6 w-auto"/>
      <span className="text-[11px] leading-tight text-muted-foreground">Raum für dein Team.</span>
    </span>
  </div>;
}

function initials(name){
  const parts=name.trim().split(/\s+/).filter(Boolean);
  if(!parts.length)return 'T';
  return (parts[0][0]+(parts.length>1?parts[parts.length-1][0]:'')).toUpperCase();
}

export default function AppShell({page,onNavigate,onLogout,role='trainer',user,workspaces=[],workspaceId,navigation=true,children}){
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
  const columns=items.length>=5?'grid-cols-5':items.length===4?'grid-cols-4':items.length===3?'grid-cols-3':items.length===2?'grid-cols-2':'grid-cols-1';
  const accountActive=ACCOUNT_PAGES.includes(page);

  return <div className="flex min-h-dvh flex-col lg:flex-row">
    {navigation&&<aside className="print-hidden fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card lg:sticky lg:top-0 lg:inset-x-auto lg:bottom-auto lg:flex lg:h-dvh lg:w-72 lg:shrink-0 lg:flex-col lg:border-r lg:border-t-0 lg:bg-sidebar">
      <div className="hidden items-center px-5 pb-5 pt-6 lg:flex">
        <Brand/>
      </div>

      <div className="hidden px-3 lg:block">
        <div className="flex items-center gap-3 rounded-xl border border-sidebar-border bg-sidebar-accent/50 px-3 py-3">
          <span className="grid size-9 shrink-0 place-items-center overflow-hidden rounded-lg bg-primary/10 text-primary">
            {clubImage?<img src={clubImage} alt="" width="36" height="36" className="size-9 object-cover"/>:<Users className="size-4"/>}
          </span>
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">Verein</p>
            <p className="truncate text-sm font-semibold leading-tight">{club?.name||'Noch kein Verein'}</p>
          </div>
        </div>
      </div>

      <nav aria-label="Hauptnavigation" className={cn('grid gap-1 px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2 lg:mt-6 lg:flex lg:flex-1 lg:flex-col lg:gap-1 lg:px-3 lg:pb-0 lg:pt-0',columns)}>
        {items.map(item=>{
          const Icon=item.icon,active=page===item.id;
          return <button key={item.id} type="button" aria-label={item.label} aria-current={active?'page':undefined} onClick={()=>onNavigate(item.id)} className={cn('group relative flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl px-1 py-2 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50 lg:min-h-11 lg:flex-row lg:justify-start lg:gap-3 lg:rounded-lg lg:px-3 lg:text-sm',active?'text-primary':'text-muted-foreground hover:bg-secondary/70 hover:text-foreground',active&&'lg:bg-sidebar-accent lg:font-semibold lg:text-sidebar-accent-foreground')}>
            {active&&<span className="absolute left-0 top-1/2 hidden h-5 w-1 -translate-y-1/2 rounded-r-full bg-brand-lime lg:block" aria-hidden="true"/>}
            <span className={cn('grid size-9 place-items-center rounded-full transition-colors lg:size-5 lg:rounded-none',active&&'bg-primary/10 lg:bg-transparent')}>
              <Icon className="size-5 lg:size-[18px]"/>
            </span>
            <span className="lg:hidden">{item.shortLabel}</span>
            <span className="hidden lg:inline">{item.label}</span>
          </button>;
        })}
      </nav>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button type="button" aria-label="Konto-Menü" aria-current={accountActive?'page':undefined} className={cn('fixed right-2 top-1 z-40 grid size-12 place-items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50 lg:static lg:mt-auto lg:flex lg:size-auto lg:w-full lg:items-center lg:justify-start lg:gap-3 lg:rounded-none lg:border-t lg:border-sidebar-border lg:px-4 lg:py-4',accountActive?'lg:bg-sidebar-accent':'lg:hover:bg-sidebar-accent/60')}>
            <span className={cn('grid size-9 shrink-0 place-items-center overflow-hidden rounded-full bg-primary text-xs font-bold text-primary-foreground shadow-sm transition-shadow',accountActive&&'ring-2 ring-brand-lime/70 ring-offset-2 ring-offset-background lg:ring-0 lg:ring-offset-0')}>{avatar?<img src={avatar} alt="" width="36" height="36" className="size-9 object-cover"/>:initials(fullName)}</span>
            <span className="hidden min-w-0 flex-1 text-left lg:block">
              <span className="block truncate text-sm font-semibold leading-tight">{fullName}</span>
              <span className="block truncate text-xs font-normal text-muted-foreground">{user?.email}</span>
            </span>
            <ChevronsUpDown className={cn('hidden size-4 shrink-0 text-muted-foreground lg:block',accountActive&&'text-primary')}/>
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent side="top" align="end" sideOffset={10} className="w-60">
          <DropdownMenuLabel className="flex flex-col gap-0.5 px-2 py-2">
            <span className="truncate text-sm font-semibold text-foreground">{fullName}</span>
            <span className="truncate text-xs font-normal text-muted-foreground">{user?.email}</span>
          </DropdownMenuLabel>
          <DropdownMenuSeparator/>
          <DropdownMenuItem onSelect={()=>onNavigate('profil')}><UserRound/>Profil</DropdownMenuItem>
          <DropdownMenuItem onSelect={()=>onNavigate('verein')}><Building2/>Verein</DropdownMenuItem>
          {role!=='player'&&<DropdownMenuItem onSelect={()=>onNavigate('mannschaft')}><Users/>Mannschaft</DropdownMenuItem>}
          {onLogout&&<>
            <DropdownMenuSeparator/>
            <DropdownMenuItem variant="destructive" onSelect={()=>onLogout()}><LogOut/>Abmelden</DropdownMenuItem>
          </>}
        </DropdownMenuContent>
      </DropdownMenu>
    </aside>}

    <div className="flex min-w-0 flex-1 flex-col">
      <header className={cn('print-hidden sticky top-0 z-30 flex items-center gap-3 border-b border-border/80 bg-background/85 backdrop-blur-md',navigation?'h-14 px-4 lg:h-16 lg:px-8':'h-16 px-4 sm:px-6')}>
        {navigation?<>
          <div className="flex min-w-0 items-center gap-2.5 lg:hidden">
            {clubImage&&<img src={clubImage} alt="" width="32" height="32" className="size-8 shrink-0 rounded-lg object-cover"/>}
            <Brand/>
          </div>
          <div className="hidden min-w-0 items-center gap-3 lg:flex">
            <div className="min-w-0">
              <p className="truncate text-[11px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">{club?.name||'Taktelio'}</p>
              <h1 className="truncate text-lg font-semibold tracking-tight">{PAGE_TITLES[page]||'Taktelio'}</h1>
            </div>
          </div>
        </>:<Brand/>}
      </header>

      <main className={cn('mx-auto w-full flex-1 px-4 py-5 sm:px-6',navigation?'max-w-6xl pb-28 lg:px-8 lg:py-8 lg:pb-12':'max-w-xl pb-12 pt-8')}>
        {children}
      </main>
    </div>
  </div>;
}
