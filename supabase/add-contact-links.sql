-- 이미 schema_v2_campaign_outreach.sql을 실행한 뒤
-- 이메일/인스타그램/웹사이트 자동 추출 기능을 추가하는 경우 실행하세요.

alter table public.influencers
add column if not exists instagram_url text,
add column if not exists website_url text;
