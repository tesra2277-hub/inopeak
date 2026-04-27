-- 이미 schema_v2_campaign_outreach.sql을 실행한 뒤
-- 평균 조회수 저장 컬럼을 추가하는 경우 실행하세요.

alter table public.influencers
add column if not exists avg_video_views integer not null default 0;
