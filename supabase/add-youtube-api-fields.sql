-- 이미 schema.sql을 실행한 뒤 YouTube API 연동 기능을 추가하는 경우에만 실행하세요.

alter table public.influencers
add column if not exists youtube_channel_id text;

create unique index if not exists influencers_user_profile_url_unique
on public.influencers (user_id, profile_url);
