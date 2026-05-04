# 인플루언서 발굴 자동화 웹앱 MVP

유튜브 인플루언서 후보를 키워드별로 저장하고, 연락 상태를 `발굴함 / 발송대기 / 제외`로 관리하는 내부 업무용 대시보드입니다.

이 프로젝트는 코딩을 처음 시작하는 분도 따라 할 수 있도록 최대한 단순한 MVP 구조로 만들었습니다.

## 지금 들어간 기능

- 이메일/비밀번호 로그인
- 키워드 등록/수정/삭제
- 인플루언서 후보 등록/조회/수정/삭제
- 플랫폼, 채널명, 프로필 링크, 팔로워 수, 이메일, 키워드, 메모, 상태 저장
- 검색
- 상태 필터
- 키워드 필터
- 최신순/팔로워순/채널명순 정렬
- `발굴함 / 발송대기 / 제외` 3개 컬럼 카드형 UI
- 드롭다운, 이동 버튼, 드래그 앤 드롭으로 상태 이동
- CSV 다운로드
- YouTube Data API로 키워드별 채널 후보 자동 발굴
- 검색 옵션으로 구독자 수 범위 지정
- 채널 설명에서 이메일, 인스타그램 링크, 웹사이트 링크 자동 추출
- 이메일/팔로워 수/최근 활동성/키워드 관련성/연락 가능성 기반 적합도 점수 계산
- 카드별 한국어 협업 제안 메일 초안 생성
- Vercel Cron으로 매일 1회 등록 키워드 전체 자동 수집
- Admin 화면에서 자동 수집 실행 결과 확인
- 모바일/데스크톱 반응형 화면

## 사용 기술

- Next.js
- Tailwind CSS
- Supabase Auth
- Supabase Database
- Vercel

## 폴더 구조

```text
app/
  dashboard/page.tsx     대시보드 화면
  login/page.tsx         로그인/회원가입 화면
  globals.css            전체 스타일
lib/
  supabase/browser.ts    Supabase 연결 코드
  types.ts               데이터 타입
supabase/
  schema_v2_campaign_outreach.sql  현재 앱에서 사용하는 DB 테이블과 보안 정책 SQL
  add-contact-links.sql             기존 DB에 인스타그램/웹사이트 컬럼을 추가하는 SQL
  add-scoring-fields.sql            기존 DB에 최근 활동일 컬럼을 추가하는 SQL
  add-collection-runs.sql           기존 DB에 자동 수집 실행 로그 테이블을 추가하는 SQL
  add-avg-video-views.sql           기존 DB에 평균 조회수 컬럼을 추가하는 SQL
.env.example             환경변수 예시
```

## 1. Node.js 설치

아직 Node.js가 없다면 먼저 설치하세요.

1. [Node.js 공식 사이트](https://nodejs.org/)에 접속합니다.
2. `LTS` 버전을 다운로드합니다.
3. 설치 후 터미널을 새로 열고 아래 명령어를 입력합니다.

```bash
node --version
npm --version
```

버전이 보이면 준비가 끝난 것입니다.

## 2. 패키지 설치

프로젝트 폴더에서 아래 명령어를 실행합니다.

```bash
npm install
```

처음 한 번만 실행하면 됩니다. `node_modules` 폴더가 생성됩니다.

## 3. Supabase 프로젝트 만들기

1. [Supabase](https://supabase.com/)에 가입하고 로그인합니다.
2. `New project`를 클릭합니다.
3. 프로젝트 이름을 입력합니다.
4. Database Password를 안전한 곳에 저장합니다.
5. Region은 가까운 지역을 선택합니다.
6. 프로젝트 생성을 완료합니다.

## 4. Supabase DB 만들기

1. Supabase 프로젝트 화면으로 이동합니다.
2. 왼쪽 메뉴에서 `SQL Editor`를 클릭합니다.
3. `New query`를 클릭합니다.
4. 새 캠페인/연락기록 구조를 쓰려면 `supabase/schema_v2_campaign_outreach.sql` 파일 내용을 모두 복사합니다.
5. SQL Editor에 붙여넣고 `Run`을 클릭합니다.

이 SQL은 아래 테이블을 만듭니다.

- `keywords`: 키워드 저장
- `influencers`: 인플루언서 후보 저장
- `campaigns`: 캠페인 저장
- `outreach_logs`: 연락 기록 저장

또한 Row Level Security 정책을 설정해서 로그인한 사용자는 자기 데이터만 볼 수 있게 합니다.

## 5. Supabase 로그인 설정 확인

1. Supabase 왼쪽 메뉴에서 `Authentication`을 클릭합니다.
2. `Providers` 또는 `Sign In / Providers` 메뉴로 이동합니다.
3. `Email` 로그인이 켜져 있는지 확인합니다.

처음 테스트할 때 이메일 인증이 번거롭다면 Supabase Auth 설정에서 이메일 확인 옵션을 끌 수 있습니다. 실제 서비스에서는 이메일 확인을 켜는 것을 권장합니다.

## 6. 환경변수 만들기

프로젝트 루트에 `.env.local` 파일을 만듭니다.

`.env.example`을 참고해서 아래처럼 작성합니다.

```bash
NEXT_PUBLIC_SUPABASE_URL=https://your-project-id.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key
YOUTUBE_API_KEY=your-youtube-data-api-key
CRON_SECRET=make-a-long-random-secret
NEXT_PUBLIC_ADMIN_EMAILS=admin@example.com
```

값을 찾는 방법:

1. Supabase 프로젝트에서 `Project Settings`로 이동합니다.
2. `API` 메뉴를 클릭합니다.
3. `Project URL` 값을 `NEXT_PUBLIC_SUPABASE_URL`에 넣습니다.
4. `anon public` 키를 `NEXT_PUBLIC_SUPABASE_ANON_KEY`에 넣습니다.
5. `service_role` 키를 `SUPABASE_SERVICE_ROLE_KEY`에 넣습니다.

주의: `.env.local` 파일은 Git에 올리지 않는 비밀 설정 파일입니다.

주의: `SUPABASE_SERVICE_ROLE_KEY`는 데이터베이스 전체 권한을 가진 매우 중요한 키입니다. 절대 브라우저 코드에 넣거나 공개 저장소에 올리면 안 됩니다.

## 7. YouTube Data API Key 만들기

키워드로 YouTube 채널/영상을 검색하고, 채널명/URL/구독자 수/설명 문구를 자동 저장하려면 Google Cloud에서 YouTube Data API Key를 만들어야 합니다.

1. [Google Cloud Console](https://console.cloud.google.com/)에 접속합니다.
2. Google 계정으로 로그인합니다.
3. 화면 상단의 프로젝트 선택 영역을 클릭합니다.
4. `새 프로젝트`를 클릭합니다.
5. 프로젝트 이름을 입력합니다. 예: `influencer-discovery`
6. `만들기`를 클릭합니다.
7. 상단 검색창에 `YouTube Data API v3`를 입력합니다.
8. 검색 결과에서 `YouTube Data API v3`를 클릭합니다.
9. `사용` 또는 `Enable` 버튼을 클릭합니다.
10. 왼쪽 메뉴에서 `API 및 서비스` > `사용자 인증 정보`로 이동합니다.
11. `사용자 인증 정보 만들기`를 클릭합니다.
12. `API 키`를 클릭합니다.
13. 생성된 API Key를 복사합니다.
14. 프로젝트 루트의 `.env.local` 파일에 아래처럼 추가합니다.

```bash
YOUTUBE_API_KEY=복사한_API_KEY
```

주의: `YOUTUBE_API_KEY`는 브라우저에 노출되면 안 됩니다. 이 프로젝트에서는 서버 API 라우트에서만 사용합니다.

### API Key 제한 설정 권장

처음 테스트할 때는 제한 없이 써도 되지만, 실제 배포 전에는 API Key를 제한하는 것이 좋습니다.

1. Google Cloud Console에서 `API 및 서비스` > `사용자 인증 정보`로 이동합니다.
2. 방금 만든 API Key를 클릭합니다.
3. `API 제한사항`에서 `키 제한`을 선택합니다.
4. `YouTube Data API v3`만 선택합니다.
5. 저장합니다.

## 8. DB 스키마 실행하기

현재 앱은 `supabase/schema_v2_campaign_outreach.sql` 기준으로 동작합니다.

1. Supabase 프로젝트로 이동합니다.
2. `SQL Editor`를 클릭합니다.
3. `supabase/schema_v2_campaign_outreach.sql` 파일 내용을 복사합니다.
4. SQL Editor에 붙여넣습니다.
5. `Run`을 클릭합니다.

이미 예전 `schema_v2_campaign_outreach.sql`을 실행한 상태라면, 추가로 `supabase/add-contact-links.sql`도 실행하세요. 이 파일은 `influencers` 테이블에 아래 컬럼을 추가합니다.

- `instagram_url`
- `website_url`

적합도 점수 기능을 나중에 추가한 경우에는 `supabase/add-scoring-fields.sql`도 실행하세요. 이 파일은 `influencers` 테이블에 아래 컬럼을 추가합니다.

- `latest_activity_at`

`score` 컬럼은 기본 스키마에 이미 포함되어 있습니다.

매일 자동 수집 실행 결과를 저장하려면 `collection_runs` 테이블이 필요합니다. 최신 `schema_v2_campaign_outreach.sql`에는 이미 포함되어 있습니다.

이미 예전 스키마를 실행한 상태라면 `supabase/add-collection-runs.sql`도 실행하세요.

검색 옵션과 평균 조회수 저장 기능을 나중에 추가한 경우에는 `supabase/add-avg-video-views.sql`도 실행하세요. 이 파일은 `influencers` 테이블에 아래 컬럼을 추가합니다.

- `avg_video_views`

## 9. 로컬에서 실행하기

아래 명령어를 실행합니다.

```bash
npm run dev
```

브라우저에서 아래 주소를 엽니다.

```text
http://localhost:3000
```

처음에는 로그인 화면이 보입니다.

## 10. 테스트 순서

1. 로그인 화면에서 `회원가입`을 클릭합니다.
2. 이메일과 비밀번호를 입력하고 가입합니다.
3. 이메일 확인이 필요한 설정이면 메일함에서 확인합니다.
4. 로그인합니다.
5. 상단 검색창에 예를 들어 `뷰티 리뷰`, `육아 브이로그`, `SaaS 마케팅`을 입력합니다.
6. `검색 옵션` 버튼을 눌러 구독자 수 범위를 설정합니다.
7. `검색` 버튼을 클릭합니다.
8. YouTube API에서 찾은 채널 후보가 설정한 조건에 맞는 경우에만 `발굴함` 컬럼에 자동 저장되는지 확인합니다.
9. 카드에 `평균 조회수`가 표시되는지 확인합니다.
10. 채널 설명에 이메일이 있으면 자동 저장되는지 확인합니다.
11. 이메일이 없으면 `미확인`으로 표시되는지 확인합니다.
12. 채널 설명에 인스타그램/웹사이트 링크가 있으면 카드에 링크 버튼이 보이는지 확인합니다.
13. 카드에 적합도 점수가 표시되는지 확인합니다.
14. 카드의 `메일 초안 생성` 버튼을 눌러 브랜드명과 제안 목적을 입력합니다.
15. 제목/본문 구조의 한국어 협업 제안 메일 초안이 생성되는지 확인합니다.
16. 카드 하단 버튼으로 `발굴함`, `발송대기`, `제외` 상태를 이동해 봅니다.
17. `CSV` 버튼으로 현재 발굴 목록을 내려받습니다.

## 적합도 점수 기준

인플루언서 후보는 자동 발굴 시점에 0~100점으로 점수가 계산되어 `influencers.score`에 저장됩니다.

점수 계산 코드는 `lib/scoring.ts`에 있습니다.

```text
총점 = 이메일 유무 + 팔로워 수 + 최근 활동성 + 키워드 관련성 + 연락 가능성
최대 점수 = 100점
```

| 기준 | 최대 점수 | 계산 방식 |
|---|---:|---|
| 이메일 유무 | 20점 | 채널 설명에서 이메일을 찾으면 20점, 없으면 0점 |
| 팔로워 수 | 25점 | 10만 이상 25점, 5만 이상 22점, 1만 이상 18점, 1천 이상 12점, 1명 이상 6점 |
| 최근 활동성 | 20점 | 최근 30일 이내 20점, 90일 이내 15점, 180일 이내 10점, 365일 이내 5점 |
| 키워드 관련성 | 20점 | 검색 키워드 단어가 채널명/설명에 얼마나 포함되는지로 계산 |
| 연락 가능성 | 15점 | 이메일 8점, 인스타그램 링크 4점, 웹사이트 링크 3점 |

예를 들어 이메일이 있고, 구독자 수가 2만 명이고, 최근 30일 안에 영상이 있으며, 키워드 관련성이 높고, 인스타그램 링크도 있다면 높은 점수를 받습니다.

현재 최근 활동성은 YouTube 검색 결과에 포함된 영상의 업로드일을 기준으로 계산합니다. 검색 결과에 영상이 없고 채널 결과만 있으면 최근 활동성 점수가 낮게 나올 수 있습니다.

## 메일 초안 생성

각 인플루언서 카드에는 `메일 초안 생성` 버튼이 있습니다.

버튼을 누르면 아래 정보를 기반으로 한국어 협업 제안 메일 초안을 만듭니다.

- 채널명
- 핸들
- 키워드
- 브랜드명
- 제안 목적

브랜드명과 제안 목적은 버튼을 누를 때 입력합니다.

출력은 아래처럼 구분됩니다.

- 제목
- 본문

이 기능은 현재 외부 AI API를 쓰지 않고 템플릿 기반으로 생성합니다. 그래서 비용 없이 바로 사용할 수 있고, 나중에 OpenAI API를 붙이면 더 자연스러운 개인화 메일로 확장할 수 있습니다.

## 매일 자동 수집

이 프로젝트는 Vercel Cron을 사용해서 매일 1회 YouTube 후보를 자동 수집합니다.

설정 파일은 `vercel.json`입니다.

```json
{
  "crons": [
    {
      "path": "/api/cron/youtube-collect",
      "schedule": "0 0 * * *"
    }
  ]
}
```

이 설정은 매일 00:00 UTC에 실행됩니다. 한국 시간으로는 오전 9시입니다.

자동 수집 작업은 아래 순서로 동작합니다.

1. `keywords` 테이블에서 등록된 모든 YouTube 키워드를 가져옵니다.
2. 각 키워드로 YouTube 채널/영상을 검색합니다.
3. 채널명, URL, 구독자 수, 설명, 이메일, 인스타그램/웹사이트 링크, 적합도 점수를 계산합니다.
4. 이미 같은 `profile_url`이 저장되어 있으면 중복으로 보고 저장하지 않습니다.
5. 새로운 후보만 `influencers` 테이블에 저장합니다.
6. 실행 결과를 `collection_runs` 테이블에 저장합니다.

### Cron 보안 설정

Vercel 환경변수에 `CRON_SECRET`을 추가하세요.

예시:

```bash
CRON_SECRET=아무도_모르는_긴_랜덤_문자열
```

Cron API는 이 secret이 맞을 때만 실행됩니다.

### Vercel 배포 후 확인

Vercel 공식 문서 기준으로 Cron은 `vercel.json`의 `crons` 설정을 사용하며, production 배포에서 지정한 path로 GET 요청을 보냅니다. 이 프로젝트는 `/api/cron/youtube-collect`를 매일 호출합니다.

Vercel 대시보드에서 확인하는 방법:

1. Vercel 프로젝트로 이동합니다.
2. `Settings`를 클릭합니다.
3. `Cron Jobs` 메뉴를 엽니다.
4. `/api/cron/youtube-collect`가 등록되어 있는지 확인합니다.

### 로컬에서 수동 테스트

로컬에서는 아래 주소를 브라우저로 직접 열 수 있습니다.

```text
http://localhost:3000/api/cron/youtube-collect
```

`CRON_SECRET`을 설정했다면 브라우저 직접 호출은 실패할 수 있습니다. 이 경우 API 테스트 도구에서 아래 헤더를 넣어 호출하세요.

```text
Authorization: Bearer CRON_SECRET에_넣은_값
```

## Admin 대시보드

자동 수집 실행 결과는 아래 주소에서 확인합니다.

```text
http://localhost:3000/admin
```

Vercel 배포 후에는 아래처럼 접속합니다.

```text
https://your-project.vercel.app/admin
```

관리자 이메일은 `.env.local`과 Vercel 환경변수에 `NEXT_PUBLIC_ADMIN_EMAILS`로 설정합니다.

예시:

```bash
NEXT_PUBLIC_ADMIN_EMAILS=admin@example.com
```

여러 명이면 쉼표로 구분합니다.

```bash
NEXT_PUBLIC_ADMIN_EMAILS=admin@example.com,manager@example.com
```

Admin 화면에서 볼 수 있는 내용:

- 실행 상태
- 실행 시간
- 처리한 키워드 수
- 발견한 후보 수
- 새로 저장한 후보 수
- 중복으로 제외한 후보 수
- 키워드별 상세 결과

## 11. Vercel 배포

1. 이 프로젝트를 GitHub 저장소에 올립니다.
2. [Vercel](https://vercel.com/)에 로그인합니다.
3. `Add New Project`를 클릭합니다.
4. GitHub 저장소를 선택합니다.
5. `Environment Variables`에 아래 2개를 추가합니다.

```bash
NEXT_PUBLIC_SUPABASE_URL
NEXT_PUBLIC_SUPABASE_ANON_KEY
YOUTUBE_API_KEY
```

6. `Deploy`를 클릭합니다.

배포가 끝나면 Vercel이 웹사이트 주소를 만들어 줍니다.

## 12. Vercel 주소를 Supabase에 등록하기

배포 후 로그인 리디렉션 문제가 생기면 Supabase에 사이트 주소를 추가해야 합니다.

1. Supabase 프로젝트로 이동합니다.
2. `Authentication` 메뉴를 클릭합니다.
3. `URL Configuration` 메뉴로 이동합니다.
4. `Site URL`에 Vercel 배포 주소를 입력합니다.
5. 필요한 경우 `Redirect URLs`에도 Vercel 주소를 추가합니다.

예시:

```text
https://your-project.vercel.app
```

## 13. 자주 생기는 문제

### 화면에 Supabase 환경변수 오류가 나와요

`.env.local` 파일이 없거나 값이 잘못된 경우입니다. 파일 이름이 정확히 `.env.local`인지 확인하세요.

### 로그인은 되는데 데이터 저장이 안 돼요

`supabase/schema.sql`을 Supabase SQL Editor에서 실행했는지 확인하세요.

### 회원가입 후 로그인이 안 돼요

Supabase 설정에 따라 이메일 인증이 필요할 수 있습니다. 메일함을 확인하거나, 개발 테스트 중에는 이메일 확인 옵션을 잠시 끌 수 있습니다.

### Vercel 배포 후 로그인이 이상해요

Supabase Authentication의 `Site URL`과 `Redirect URLs`에 Vercel 주소를 추가했는지 확인하세요.

### 자동 발굴 버튼을 눌렀는데 오류가 나요

`.env.local`에 `YOUTUBE_API_KEY`가 있는지 확인하세요. 그리고 Google Cloud Console에서 `YouTube Data API v3`가 사용 설정되어 있는지 확인하세요.

### 카드 썸네일이 저장되지 않아요

이번 버전부터 유튜브 채널 썸네일을 카드에 표시할 수 있습니다.

이미 예전에 Supabase 테이블을 만든 상태라면 아래 SQL도 한 번 실행해 주세요.

```sql
alter table public.influencers
add column if not exists thumbnail_url text;
```

프로젝트 안에는 같은 내용을 담은 파일도 있습니다.

```text
supabase/add-thumbnail-url.sql
```

이미 저장된 채널은 한 번 더 같은 키워드로 검색하면 썸네일과 최신 정보가 다시 채워집니다.

### 하트 즐겨찾기 버튼이 저장되지 않아요

카드 오른쪽 위 하트 버튼은 `is_favorite` 컬럼을 사용합니다.

기존 Supabase DB를 쓰고 있다면 아래 SQL도 실행해 주세요.

```sql
alter table public.influencers
add column if not exists is_favorite boolean not null default false;
```

프로젝트 안 파일:

```text
supabase/add-is-favorite.sql
```

### 자동 발굴 결과가 적거나 없어요

YouTube API 검색 결과에 따라 달라질 수 있습니다. 더 구체적인 키워드를 등록해 보세요. 예를 들어 `뷰티`보다 `20대 뷰티 리뷰`가 더 좋은 결과를 줄 수 있습니다.

### 이메일이 미확인으로 나와요

이 앱은 YouTube 채널 설명 문구에서 `name@example.com` 같은 이메일 형식을 정규식으로 찾습니다. 채널 설명에 이메일이 없거나 이미지로만 적혀 있으면 자동으로 찾을 수 없어서 `미확인`으로 표시됩니다.

### 인스타그램/웹사이트 링크가 안 보여요

채널 설명에 `https://instagram.com/...` 또는 `https://...` 형태의 링크가 있어야 자동으로 저장됩니다. 링크가 짧은 URL이거나 설명에 없으면 표시되지 않을 수 있습니다.

## 다음에 추가하면 좋은 기능

- 인플루언서 정보 수정 기능
- 유튜브 검색 API 연동
- 중복 채널 자동 감지
- 이메일 발송 템플릿
- 팀원 초대와 권한 관리
- 캠페인별 그룹 관리
