-- Run once in your Supabase project: Dashboard → SQL Editor → New query → paste → Run.
-- Creates the table the review map saves into, locks it so each signed-in user
-- only sees their own rows, and adds a storage bucket for pictures.

create table if not exists public.organizer (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  key text not null check (char_length(key) <= 80),
  data jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, key)
);

alter table public.organizer enable row level security;
grant select, insert, update, delete on public.organizer to authenticated;

drop policy if exists "organizer: own rows" on public.organizer;
create policy "organizer: own rows" on public.organizer
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- Pictures: public bucket (files have unguessable names), uploads only into your own folder.
insert into storage.buckets (id, name, public)
values ('organizer-images', 'organizer-images', true)
on conflict (id) do nothing;

drop policy if exists "organizer images: upload own" on storage.objects;
create policy "organizer images: upload own" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'organizer-images' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "organizer images: delete own" on storage.objects;
create policy "organizer images: delete own" on storage.objects
  for delete to authenticated
  using (bucket_id = 'organizer-images' and (storage.foldername(name))[1] = auth.uid()::text);
