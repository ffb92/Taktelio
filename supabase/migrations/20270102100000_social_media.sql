-- Social Media: Vereins- und Gegnerlogos sowie KI-Hintergruende je Mannschaft
-- und Stimmung.
--
-- social_logos: je Verein genau eine club-Zeile (opponent_key und
-- opponent_name leer) und je normalisiertem Gegnernamen eine opponent-Zeile
-- (Schluessel 1..80, Name 2..80 Zeichen).
-- social_backgrounds: ein Hintergrund je Mannschaft und Stimmung, FK auf
-- teams(id, workspace_id), damit Verein und Mannschaft zusammenpassen.
-- Gelesen wird nur von Inhaber, Admin und Trainer des Vereins; geschrieben
-- ausschliesslich ueber den Worker mit Service-Role-Key, authenticated hat nur
-- SELECT. created_by bleibt bei Kontoloeschung als null erhalten.
-- Bilder liegen im oeffentlichen Storage-Bucket 'social' (3 MB, WebP/PNG/JPEG);
-- direkter Storage-Zugriff von authenticated ist nicht vorgesehen.

create table public.social_logos (
 id uuid primary key default gen_random_uuid(),
 workspace_id uuid not null references public.workspaces(id) on delete cascade,
 kind text not null check(kind in ('club','opponent')),
 opponent_key text not null default '',
 opponent_name text not null default '',
 storage_path text not null,
 created_by uuid references auth.users(id) on delete set null,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 check(
  (kind='club' and opponent_key='' and opponent_name='')
  or (kind='opponent' and char_length(opponent_key) between 1 and 80
      and char_length(opponent_name) between 2 and 80)
 )
);
create unique index social_logos_club on public.social_logos(workspace_id) where kind='club';
create unique index social_logos_opponent on public.social_logos(workspace_id,opponent_key) where kind='opponent';

create table public.social_backgrounds (
 id uuid primary key default gen_random_uuid(),
 workspace_id uuid not null references public.workspaces(id) on delete cascade,
 team_id uuid not null,
 mood text not null check(mood in ('flutlicht','spieltag','grafik')),
 prompt text not null default '',
 storage_path text not null,
 created_by uuid references auth.users(id) on delete set null,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(team_id,mood),
 foreign key(team_id,workspace_id) references public.teams(id,workspace_id) on delete cascade
);

alter table public.social_logos enable row level security;
alter table public.social_backgrounds enable row level security;
revoke all on public.social_logos,public.social_backgrounds from public,anon,authenticated;
grant select on public.social_logos,public.social_backgrounds to authenticated;
grant select,insert,update,delete on public.social_logos,public.social_backgrounds to service_role;

create policy social_logos_read on public.social_logos for select to authenticated
 using(private.workspace_role(workspace_id) in ('owner','admin','trainer'));

create policy social_backgrounds_read on public.social_backgrounds for select to authenticated
 using(private.workspace_role(workspace_id) in ('owner','admin','trainer'));

-- Storage-Bucket. Laesst sich nur auf einem Supabase-Projekt anlegen; der
-- lokale PGlite-Frischaufbau ueberspringt den Teil. Keine storage.objects-
-- Policies fuer authenticated: Upload und Loeschen laufen ueber den Worker.
do $$
begin
 if to_regclass('storage.objects') is null then
  raise notice 'storage.objects fehlt: Bucket social uebersprungen';
  return;
 end if;

 insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('social','social',true,3145728,array['image/webp','image/png','image/jpeg'])
 on conflict(id) do update set public=true,file_size_limit=3145728,
  allowed_mime_types=array['image/webp','image/png','image/jpeg'];
end $$;
