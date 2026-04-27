import { NextResponse } from "next/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { searchYoutubeCandidates } from "@/lib/youtube";

type KeywordRow = {
  id: string;
  user_id: string;
  name: string;
  platform: string;
};

type RunDetail = {
  keyword_id: string;
  keyword: string;
  candidates_found: number;
  inserted_count: number;
  duplicate_count: number;
  error_message?: string;
};

export async function GET(request: Request) {
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = request.headers.get("authorization");

  if (cronSecret && authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const apiKey = process.env.YOUTUBE_API_KEY;

  if (!apiKey) {
    return NextResponse.json(
      { error: "YOUTUBE_API_KEY 환경변수가 설정되지 않았습니다." },
      { status: 500 }
    );
  }

  const supabase = createAdminSupabaseClient();
  const { data: keywords, error: keywordError } = await supabase
    .from("keywords")
    .select("id, user_id, name, platform")
    .eq("platform", "YouTube")
    .not("user_id", "is", null);

  if (keywordError) {
    return NextResponse.json({ error: keywordError.message }, { status: 500 });
  }

  const keywordsByUser = groupByUser((keywords ?? []) as KeywordRow[]);
  const runSummaries = [];

  for (const [userId, userKeywords] of keywordsByUser.entries()) {
    const { data: run, error: runError } = await supabase
      .from("collection_runs")
      .insert({ user_id: userId, status: "running" })
      .select("id")
      .single();

    if (runError || !run) {
      runSummaries.push({ user_id: userId, error: runError?.message ?? "Run 생성 실패" });
      continue;
    }

    const details: RunDetail[] = [];
    let candidatesFound = 0;
    let insertedCount = 0;
    let duplicateCount = 0;
    let errorMessage: string | null = null;

    for (const keyword of userKeywords) {
      try {
        const candidates = await searchYoutubeCandidates({
          apiKey,
          keyword: keyword.name,
          maxResults: 10
        });

        const urls = candidates.map((candidate) => candidate.profile_url);
        const { data: existingRows, error: existingError } = await supabase
          .from("influencers")
          .select("profile_url")
          .eq("user_id", userId)
          .in("profile_url", urls.length > 0 ? urls : ["__none__"]);

        if (existingError) {
          throw new Error(existingError.message);
        }

        const existingUrls = new Set((existingRows ?? []).map((row) => row.profile_url as string));
        const newCandidates = candidates.filter((candidate) => !existingUrls.has(candidate.profile_url));
        const duplicateForKeyword = candidates.length - newCandidates.length;

        if (newCandidates.length > 0) {
          const { error: insertError } = await supabase.from("influencers").insert(
            newCandidates.map((candidate) => ({
              user_id: userId,
              keyword_id: keyword.id,
              platform: candidate.platform,
              handle: candidate.handle,
              channel_name: candidate.channel_name,
              profile_url: candidate.profile_url,
              subscriber_count: candidate.subscriber_count,
              email: candidate.email || "미확인",
              instagram_url: candidate.instagram_url,
              website_url: candidate.website_url,
              latest_activity_at: candidate.latest_activity_at,
              contact_status: "discovered",
              score: candidate.score,
              notes: candidate.notes || null
            }))
          );

          if (insertError) {
            throw new Error(insertError.message);
          }
        }

        candidatesFound += candidates.length;
        insertedCount += newCandidates.length;
        duplicateCount += duplicateForKeyword;
        details.push({
          keyword_id: keyword.id,
          keyword: keyword.name,
          candidates_found: candidates.length,
          inserted_count: newCandidates.length,
          duplicate_count: duplicateForKeyword
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : "알 수 없는 오류";
        errorMessage = message;
        details.push({
          keyword_id: keyword.id,
          keyword: keyword.name,
          candidates_found: 0,
          inserted_count: 0,
          duplicate_count: 0,
          error_message: message
        });
      }
    }

    const status = errorMessage ? "partial_failed" : "success";
    await supabase
      .from("collection_runs")
      .update({
        status,
        finished_at: new Date().toISOString(),
        keywords_processed: userKeywords.length,
        candidates_found: candidatesFound,
        inserted_count: insertedCount,
        duplicate_count: duplicateCount,
        error_message: errorMessage,
        details
      })
      .eq("id", run.id);

    runSummaries.push({
      user_id: userId,
      run_id: run.id,
      status,
      keywords_processed: userKeywords.length,
      candidates_found: candidatesFound,
      inserted_count: insertedCount,
      duplicate_count: duplicateCount
    });
  }

  return NextResponse.json({
    status: "ok",
    users_processed: keywordsByUser.size,
    runs: runSummaries
  });
}

function groupByUser(keywords: KeywordRow[]) {
  const grouped = new Map<string, KeywordRow[]>();

  for (const keyword of keywords) {
    const current = grouped.get(keyword.user_id) ?? [];
    current.push(keyword);
    grouped.set(keyword.user_id, current);
  }

  return grouped;
}
