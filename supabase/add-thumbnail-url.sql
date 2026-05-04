-- 이미 schema_v2_campaign_outreach.sql을 실행한 뒤
-- 채널 썸네일 컬럼을 추가하는 경우 실행하세요.

alter table public.influencers
add column if not exists thumbnail_url text;
