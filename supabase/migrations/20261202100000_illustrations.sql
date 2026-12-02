-- Schémas « dessinés à la main » : une illustration par notion, générée à la demande.
create table public.illustrations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  notion_id uuid not null,
  spec jsonb not null,
  provider text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (notion_id),
  unique (id, user_id),
  foreign key (notion_id, user_id) references public.notions (id, user_id) on delete cascade
);
create trigger illustrations_touch before update on public.illustrations
  for each row execute function private.touch_updated_at();

alter table public.illustrations enable row level security;
alter table public.illustrations force row level security;
revoke all on public.illustrations from anon;
create policy illustrations_select_own on public.illustrations for select to authenticated using (user_id = (select auth.uid()));
create policy illustrations_insert_own on public.illustrations for insert to authenticated with check (user_id = (select auth.uid()));
create policy illustrations_update_own on public.illustrations for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy illustrations_delete_own on public.illustrations for delete to authenticated using (user_id = (select auth.uid()));
