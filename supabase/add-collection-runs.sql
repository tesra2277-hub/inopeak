-- 이미 schema_v2_campaign_outreach.sql을 실행한 뒤
-- 매일 자동 수집 실행 로그 기능을 추가하는 경우 실행하세요.

create table if not exists public.collection_runs (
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

create index if not exists collection_runs_started_at_idx
on public.collection_runs (started_at desc);

create index if not exists collection_runs_user_started_at_idx
on public.collection_runs (user_id, started_at desc);

alter table public.collection_runs enable row level security;

drop policy if exists "Users can read own collection runs" on public.collection_runs;

create policy "Users can read own collection runs"
on public.collection_runs for select
to authenticated
using (auth.uid() = user_id);
