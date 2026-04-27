-- 이미 schema_v2_campaign_outreach.sql을 실행한 뒤
-- 적합도 점수 기능을 추가하는 경우 실행하세요.

alter table public.influencers
add column if not exists latest_activity_at timestamptz;
