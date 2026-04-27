import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { searchYoutubeCandidates } from "@/lib/youtube";

export async function GET(request: Request) {
  const supabase = createServerSupabaseClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  }

  const apiKey = process.env.YOUTUBE_API_KEY;
  const { searchParams } = new URL(request.url);
  const keyword = searchParams.get("keyword")?.trim();
  const maxResults = Math.min(Number(searchParams.get("maxResults") ?? 10), 25);
  const subscriberMin = Number(searchParams.get("subscriberMin") ?? 0);
  const subscriberMax = Number(searchParams.get("subscriberMax") ?? 1000000);
  const recentActivity = searchParams.get("recentActivity") ?? "all";

  if (!apiKey) {
    return NextResponse.json(
      { error: "YOUTUBE_API_KEY 환경변수가 설정되지 않았습니다." },
      { status: 500 }
    );
  }

  if (!keyword) {
    return NextResponse.json({ error: "keyword 값이 필요합니다." }, { status: 400 });
  }

  try {
    const items = await searchYoutubeCandidates({
      apiKey,
      keyword,
      maxResults,
      filters: {
        subscriberMin,
        subscriberMax,
        recentActivity
      }
    });
    return NextResponse.json({ items });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "YouTube 검색에 실패했습니다." },
      { status: 500 }
    );
  }
}
