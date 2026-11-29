-- Run this file once in Supabase Dashboard > SQL Editor.
-- It uses only the public publishable key in the website. Never put a service_role key here.

create extension if not exists pgcrypto;

create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create or replace function public.is_site_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.admin_users where user_id = auth.uid()
  );
$$;

revoke all on function public.is_site_admin() from public;
grant execute on function public.is_site_admin() to authenticated;

create table if not exists public.site_products (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  kind text not null check (kind in ('phone', 'accessory')),
  name text not null,
  label text not null default '',
  badge text not null default '',
  description text not null default '',
  price text not null default '',
  image_url text not null default '',
  whatsapp_message text not null default '',
  active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.site_products add column if not exists badge text not null default '';

create table if not exists public.site_services (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  description text not null default '',
  price text not null default '',
  active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.site_content (
  key text primary key,
  value text not null default '',
  updated_at timestamptz not null default now()
);

create table if not exists public.client_leads (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 2 and 120),
  phone text not null check (char_length(trim(phone)) between 8 and 32),
  device text not null default '',
  status text not null default 'new' check (status in ('new', 'contacted', 'completed')),
  consent_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
alter table public.client_leads add column if not exists consent_at timestamptz not null default now();

create table if not exists public.quote_requests (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 2 and 120),
  phone text not null check (char_length(trim(phone)) between 8 and 32),
  neighborhood text not null default '',
  device text not null default '',
  problem text not null default '',
  attachment_names text[] not null default '{}',
  status text not null default 'new' check (status in ('new', 'contacted', 'completed')),
  consent_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
alter table public.quote_requests add column if not exists consent_at timestamptz not null default now();

create table if not exists public.page_views (
  id bigint generated always as identity primary key,
  path text not null check (char_length(path) between 1 and 200),
  visited_at timestamptz not null default now()
);

alter table public.admin_users enable row level security;
alter table public.site_products enable row level security;
alter table public.site_services enable row level security;
alter table public.site_content enable row level security;
alter table public.client_leads enable row level security;
alter table public.quote_requests enable row level security;
alter table public.page_views enable row level security;

drop policy if exists "Admins can read their own membership" on public.admin_users;
create policy "Admins can read their own membership"
  on public.admin_users for select to authenticated
  using (user_id = auth.uid());
drop policy if exists "Site admins manage admin membership" on public.admin_users;
create policy "Site admins manage admin membership"
  on public.admin_users for all to authenticated
  using (public.is_site_admin()) with check (public.is_site_admin());

drop policy if exists "Public can read active products" on public.site_products;
create policy "Public can read active products"
  on public.site_products for select to anon, authenticated
  using (active);
drop policy if exists "Site admins manage products" on public.site_products;
create policy "Site admins manage products"
  on public.site_products for all to authenticated
  using (public.is_site_admin()) with check (public.is_site_admin());

drop policy if exists "Public can read active services" on public.site_services;
create policy "Public can read active services"
  on public.site_services for select to anon, authenticated
  using (active);
drop policy if exists "Site admins manage services" on public.site_services;
create policy "Site admins manage services"
  on public.site_services for all to authenticated
  using (public.is_site_admin()) with check (public.is_site_admin());

drop policy if exists "Public can read site content" on public.site_content;
create policy "Public can read site content"
  on public.site_content for select to anon, authenticated
  using (true);
drop policy if exists "Site admins manage site content" on public.site_content;
create policy "Site admins manage site content"
  on public.site_content for all to authenticated
  using (public.is_site_admin()) with check (public.is_site_admin());

drop policy if exists "Visitors can submit client registrations" on public.client_leads;
create policy "Visitors can submit client registrations"
  on public.client_leads for insert to anon, authenticated
  with check (status = 'new');
drop policy if exists "Site admins manage client registrations" on public.client_leads;
create policy "Site admins manage client registrations"
  on public.client_leads for all to authenticated
  using (public.is_site_admin()) with check (public.is_site_admin());

drop policy if exists "Visitors can submit quote requests" on public.quote_requests;
create policy "Visitors can submit quote requests"
  on public.quote_requests for insert to anon, authenticated
  with check (status = 'new');
drop policy if exists "Site admins manage quote requests" on public.quote_requests;
create policy "Site admins manage quote requests"
  on public.quote_requests for all to authenticated
  using (public.is_site_admin()) with check (public.is_site_admin());

drop policy if exists "Visitors can record page views" on public.page_views;
create policy "Visitors can record page views"
  on public.page_views for insert to anon, authenticated
  with check (char_length(path) between 1 and 200);
drop policy if exists "Site admins can read page views" on public.page_views;
create policy "Site admins can read page views"
  on public.page_views for select to authenticated
  using (public.is_site_admin());

grant select on public.site_products, public.site_services, public.site_content to anon, authenticated;
grant insert, update, delete on public.site_products, public.site_services, public.site_content to authenticated;
grant select, insert, update, delete on public.admin_users to authenticated;
grant insert on public.client_leads, public.quote_requests, public.page_views to anon, authenticated;
grant select, update, delete on public.client_leads, public.quote_requests to authenticated;
grant select on public.page_views to authenticated;

insert into public.site_products (slug, kind, name, label, badge, description, image_url, whatsapp_message, sort_order)
values
  ('moto-g06', 'phone', 'Motorola Moto G06', 'Moto G06', 'Disponível', 'Aparelho seminovo revisado e pronto para uso.', './assets/moto-g06.svg', 'Olá! Quero informações sobre o Motorola Moto G06.', 1),
  ('iphone-7', 'phone', 'iPhone 7', 'iPhone', 'Consulte', 'Consulte disponibilidade, armazenamento e estado de conservação.', './assets/iphone-7.svg', 'Olá! Quero consultar o iPhone 7.', 2),
  ('galaxy-tab-t810', 'phone', 'Samsung Galaxy Tab T810', 'Tablet 10.1"', 'Consulte', 'Tablet 10.1 polegadas; consulte modelo, capacidade e estado.', './assets/galaxy-tab-t810.svg', 'Olá! Quero consultar o Samsung Galaxy Tab T810 10.1.', 3),
  ('acessorios-premium', 'accessory', 'Acessórios premium', 'ACESSÓRIO', '', 'Produtos selecionados para seu celular.', '', '', 1),
  ('cabos-carregadores', 'accessory', 'Cabos e carregadores', 'CABO E CARREGADOR', '', 'Compatíveis com os principais modelos.', '', '', 2),
  ('capinhas-premium', 'accessory', 'Capinhas premium', 'CAPINHA', '', 'Proteção com estilo.', '', '', 3),
  ('pelicula-3d', 'accessory', 'Película 3D', 'PELÍCULA 3D', '', 'Proteção para a tela do aparelho.', '', '', 4)
on conflict (slug) do nothing;

insert into public.site_services (slug, name, description, sort_order)
values
  ('troca-tela', 'Troca de tela', 'Troca rápida com teste completo e garantia do serviço.', 1),
  ('troca-bateria', 'Troca de bateria', 'Baterias novas para devolver autonomia ao aparelho.', 2),
  ('reparo-placa', 'Reparo em placa', 'Diagnóstico avançado e micro-soldagem para falhas complexas.', 3),
  ('software-desbloqueios', 'Software e desbloqueios', 'Atualização, recuperação e soluções de software.', 4)
on conflict (slug) do nothing;

insert into public.site_content (key, value)
values
  ('hero_eyebrow', 'Assistência técnica em Messejana'),
  ('hero_title', 'Solução rápida para o seu smartphone'),
  ('hero_subtitle', 'Mais de 4 anos de experiência em reparos, vendas e atendimento no seu local.'),
  ('services_eyebrow', 'O que fazemos'),
  ('services_title', 'Serviços especializados'),
  ('products_eyebrow', 'Loja'),
  ('products_title', 'Acessórios selecionados'),
  ('phones_eyebrow', 'Venda de aparelhos'),
  ('phones_title', 'Escolha seu próximo aparelho'),
  ('contact_eyebrow', 'Atendimento no seu local'),
  ('contact_title', 'Precisa de ajuda?'),
  ('contact_intro', 'Conte o problema do seu aparelho e solicite um orçamento.')
on conflict (key) do nothing;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'site-media',
  'site-media',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Public can view site media" on storage.objects;
create policy "Public can view site media"
  on storage.objects for select to anon, authenticated
  using (bucket_id = 'site-media');
drop policy if exists "Site admins upload media" on storage.objects;
create policy "Site admins upload media"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'site-media' and public.is_site_admin());
drop policy if exists "Site admins update media" on storage.objects;
create policy "Site admins update media"
  on storage.objects for update to authenticated
  using (bucket_id = 'site-media' and public.is_site_admin())
  with check (bucket_id = 'site-media' and public.is_site_admin());
drop policy if exists "Site admins delete media" on storage.objects;
create policy "Site admins delete media"
  on storage.objects for delete to authenticated
  using (bucket_id = 'site-media' and public.is_site_admin());

-- Bootstrap the first admin after creating their account under Authentication > Users:
-- insert into public.admin_users (user_id) values ('AUTH_USER_UUID');
