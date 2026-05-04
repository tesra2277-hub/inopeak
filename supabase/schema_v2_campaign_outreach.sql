-- Influencer Discovery MVP v2 schema
-- Supabase Dashboard > SQL Editor에서 실행하세요.

create extension if not exists "pgcrypto";

create type public.contact_status as enum (
  'discovered',
  'waiting',
  'contacted',
  'replied',
  'excluded'
);

create type public.outreach_status as enum (
  'draft',
  'sent',
  'failed',
  'reply_received',
  'follow_up'
);

create table public.keywords (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  name text not null,
  platform text not null default 'YouTube',
  created_at timestamptz not null default now(),
  constraint keywords_user_platform_name_unique unique (user_id, platform, name)
);

create table public.campaigns (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  name text not null,
  description text,
  created_at timestamptz not null default now()
);

create table public.influencers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  keyword_id uuid references public.keywords(id) on delete set null,
  platform text not null default 'YouTube',
  handle text,
  channel_name text not null,
  thumbnail_url text,
  is_favorite boolean not null default false,
  profile_url text not null,
  subscriber_count integer not null default 0 check (subscriber_count >= 0),
  avg_video_views integer not null default 0 check (avg_video_views >= 0),
  email text,
  instagram_url text,
  website_url text,
  latest_activity_at timestamptz,
  contact_status public.contact_status not null default 'discovered',
  score integer not null default 0 check (score >= 0 and score <= 100),
  notes text,
  created_at timestamptz not null default now(),
  constraint influencers_user_profile_url_unique unique (user_id, profile_url)
);

create table public.outreach_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  influencer_id uuid not null references public.influencers(id) on delete cascade,
  campaign_id uuid references public.campaigns(id) on delete set null,
  status public.outreach_status not null default 'draft',
  sent_at timestamptz,
  subject text,
  message text,
  created_at timestamptz not null default now()
);

create table public.collection_runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  status text not null default 'running',
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  keywords_processed integer not null default 0,
  candidates_found integer not null default 0,
  inserted_count integer not null default 0,
  duplicate_count integer not null default 0,
  error_message text,
  details jsonb not null default '[]'::jsonb
);

create index keywords_user_platform_idx on public.keywords (user_id, platform);
create index influencers_user_keyword_idx on public.influencers (user_id, keyword_id);
create index influencers_user_status_idx on public.influencers (user_id, contact_status);
create index influencers_user_score_idx on public.influencers (user_id, score desc);
create index outreach_logs_user_influencer_idx on public.outreach_logs (user_id, influencer_id);
create index outreach_logs_user_campaign_idx on public.outreach_logs (user_id, campaign_id);
create index collection_runs_started_at_idx on public.collection_runs (started_at desc);
create index collection_runs_user_started_at_idx on public.collection_runs (user_id, started_at desc);

alter table public.keywords enable row level security;
alter table public.campaigns enable row level security;
alter table public.influencers enable row level security;
alter table public.outreach_logs enable row level security;
alter table public.collection_runs enable row level security;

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

create policy "Users can read own campaigns"
on public.campaigns for select
to authenticated
using (auth.uid() = user_id);

create policy "Users can insert own campaigns"
on public.campaigns for insert
to authenticated
with check (auth.uid() = user_id);

create policy "Users can update own campaigns"
on public.campaigns for update
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

create policy "Users can delete own campaigns"
on public.campaigns for delete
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

create policy "Users can read own outreach logs"
on public.outreach_logs for select
to authenticated
using (auth.uid() = user_id);

create policy "Users can insert own outreach logs"
on public.outreach_logs for insert
to authenticated
with check (auth.uid() = user_id);

create policy "Users can update own outreach logs"
on public.outreach_logs for update
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

create policy "Users can delete own outreach logs"
on public.outreach_logs for delete
to authenticated
using (auth.uid() = user_id);

create policy "Users can read own collection runs"
on public.collection_runs for select
to authenticated
using (auth.uid() = user_id);
