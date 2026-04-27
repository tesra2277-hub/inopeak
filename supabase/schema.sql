-- Influencer Discovery MVP database schema
-- Run this file in Supabase Dashboard > SQL Editor.

create extension if not exists "pgcrypto";

create type public.influencer_status as enum ('discovered', 'waiting', 'excluded');

create table public.keywords (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint keywords_user_name_unique unique (user_id, name)
);

create table public.influencers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  keyword_id uuid references public.keywords(id) on delete set null,
  youtube_channel_id text,
  platform text not null default 'YouTube',
  channel_name text not null,
  profile_url text not null,
  follower_count integer not null default 0,
  email text,
  memo text,
  status public.influencer_status not null default 'discovered',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index influencers_user_status_idx on public.influencers (user_id, status);
create index influencers_user_keyword_idx on public.influencers (user_id, keyword_id);
create index influencers_user_channel_idx on public.influencers (user_id, channel_name);
create unique index influencers_user_profile_url_unique on public.influencers (user_id, profile_url);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger keywords_set_updated_at
before update on public.keywords
for each row execute function public.set_updated_at();

create trigger influencers_set_updated_at
before update on public.influencers
for each row execute function public.set_updated_at();

alter table public.keywords enable row level security;
alter table public.influencers enable row level security;

create policy "Users can read own keywords"
on public.keywords for select
to authenticated
using (auth.uid() = user_id);

create policy "Users can insert own keywords"
on public.keywords for insert
to authenticated
with check (auth.uid() = user_id);

create policy "Users can update own keywords"
on public.keywords for update
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

create policy "Users can delete own keywords"
on public.keywords for delete
to authenticated
using (auth.uid() = user_id);

create policy "Users can read own influencers"
on public.influencers for select
to authenticated
using (auth.uid() = user_id);

create policy "Users can insert own influencers"
on public.influencers for insert
to authenticated
with check (auth.uid() = user_id);

create policy "Users can update own influencers"
on public.influencers for update
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

create policy "Users can delete own influencers"
on public.influencers for delete
to authenticated
using (auth.uid() = user_id);
