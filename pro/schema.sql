-- Hub Pro : table unique d'éléments (tâches, mails, contacts, stratégies…), privée par utilisateur.
-- À exécuter une fois dans Supabase (SQL Editor). Puis créer un utilisateur (Authentication > Users) avec votre e-mail.
create table if not exists public.pro_items (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind text not null check (kind in ('task','event','contact','mail','strategy','deadline','msg','competitor','doc','cash')),
  data jsonb not null default '{}'::jsonb,
  deleted boolean not null default false,
  updated_at timestamptz not null default now()
);
create index if not exists pro_items_user_kind on public.pro_items (user_id, kind, updated_at desc);
alter table public.pro_items enable row level security;
drop policy if exists "pro_items_owner" on public.pro_items;
create policy "pro_items_owner" on public.pro_items for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
