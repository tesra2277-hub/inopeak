"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  BarChart3,
  CheckSquare,
  Download,
  Filter,
  Heart,
  Loader2,
  LogOut,
  Mail,
  Plus,
  Search,
  Send,
  Sparkles,
  Trash2,
  UsersRound
} from "lucide-react";
import { createClient } from "@/lib/supabase/browser";
import type { BoardStatus, InfluencerWithKeyword, Keyword } from "@/lib/types";

type YoutubeCandidate = {
  platform: string;
  handle: string | null;
  channel_name: string;
  thumbnail_url?: string | null;
  profile_url: string;
  subscriber_count: number;
  email: string;
  instagram_url: string | null;
  website_url: string | null;
  latest_activity_at: string | null;
  score: number;
  notes: string;
};

type MailDraft = {
  subject: string;
  body: string;
};

const boardLabels: Record<BoardStatus, string> = {
  discovered: "발굴함",
  waiting: "발송대기",
  excluded: "제외"
};

const boardStyles: Record<BoardStatus, string> = {
  discovered: "border-blue-200 bg-blue-50 text-blue-700",
  waiting: "border-amber-200 bg-amber-50 text-amber-700",
  excluded: "border-rose-200 bg-rose-50 text-rose-700"
};

const boardAccent: Record<BoardStatus, string> = {
  discovered: "from-blue-500 to-cyan-500",
  waiting: "from-amber-500 to-orange-500",
  excluded: "from-rose-500 to-pink-500"
};

const recentActivityOptions = [
  { value: "all", label: "전체" },
  { value: "over_1y", label: "1년 이상" },
  { value: "under_1y", label: "1년 이하" },
  { value: "under_6m", label: "6개월 이하" },
  { value: "under_3m", label: "3개월 이하" },
  { value: "under_1m", label: "1개월 이하" },
  { value: "under_1w", label: "1주일 이하" }
];

export default function DashboardPage() {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [userId, setUserId] = useState("");
  const [keywords, setKeywords] = useState<Keyword[]>([]);
  const [influencers, setInfluencers] = useState<InfluencerWithKeyword[]>([]);
  const [activeSearchKeyword, setActiveSearchKeyword] = useState("");
  const [searchKeyword, setSearchKeyword] = useState("");
  const [refineKeyword, setRefineKeyword] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const [subscriberMin, setSubscriberMin] = useState("1000");
  const [subscriberMax, setSubscriberMax] = useState("1000000");
  const [recentActivity, setRecentActivity] = useState("all");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);
  const [notice, setNotice] = useState("");
  const [mailDraft, setMailDraft] = useState<MailDraft | null>(null);

  useEffect(() => {
    async function boot() {
      const { data } = await supabase.auth.getUser();

      if (!data.user) {
        router.replace("/login");
        return;
      }

      setUserId(data.user.id);
      await Promise.all([loadKeywords(), loadInfluencers()]);
      setLoading(false);
    }

    boot();
  }, [router, supabase]);

  async function loadKeywords() {
    const { data, error } = await supabase
      .from("keywords")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      setNotice(error.message);
      return;
    }

    setKeywords((data ?? []) as Keyword[]);
  }

  async function loadInfluencers(keywordId?: string) {
    if (!keywordId) {
      const { data, error } = await supabase
        .from("influencers")
        .select("*, keywords(id, name)")
        .in("contact_status", ["discovered", "waiting", "excluded"])
        .order("created_at", { ascending: false });

      if (error) {
        setNotice(error.message);
        return;
      }

      setInfluencers((data ?? []) as InfluencerWithKeyword[]);
      return;
    }

    const [activeResult, excludedResult] = await Promise.all([
      supabase
        .from("influencers")
        .select("*, keywords(id, name)")
        .eq("keyword_id", keywordId)
        .in("contact_status", ["discovered", "waiting"])
        .order("created_at", { ascending: false }),
      supabase
        .from("influencers")
        .select("*, keywords(id, name)")
        .eq("contact_status", "excluded")
        .order("created_at", { ascending: false })
    ]);

    if (activeResult.error) {
      setNotice(activeResult.error.message);
      return;
    }

    if (excludedResult.error) {
      setNotice(excludedResult.error.message);
      return;
    }

    setInfluencers([
      ...((activeResult.data ?? []) as InfluencerWithKeyword[]),
      ...((excludedResult.data ?? []) as InfluencerWithKeyword[])
    ]);
  }

  async function handleSignOut() {
    await supabase.auth.signOut();
    router.replace("/login");
  }

  async function handleKeywordSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const keywordName = searchKeyword.trim();
    if (!keywordName || !userId) return;

    setSearching(true);
    setActiveSearchKeyword(keywordName);
    setRefineKeyword("");
    setSelectedIds([]);
    setInfluencers([]);
    setNotice(`"${keywordName}" 키워드로 YouTube 채널을 찾고 있습니다.`);

    const keyword = await findOrCreateKeyword(keywordName);
    if (!keyword) {
      setSearching(false);
      return;
    }

    const params = new URLSearchParams({
      keyword: keyword.name,
      maxResults: "10",
      subscriberMin,
      subscriberMax,
      recentActivity
    });

    const response = await fetch(`/api/youtube/search?${params.toString()}`);
    const data = await response.json();

    if (!response.ok) {
      setSearching(false);
      setNotice(data.error ?? "YouTube 검색 중 오류가 발생했습니다.");
      return;
    }

    const existingByUrl = new Map(influencers.map((item) => [item.profile_url, item]));
    const fetchedItems = (data.items ?? []) as YoutubeCandidate[];

    const newCandidates = fetchedItems
      .filter((item) => !existingByUrl.has(item.profile_url))
      .map((item) => ({
        user_id: userId,
        keyword_id: keyword.id,
        platform: item.platform,
        handle: item.handle,
        channel_name: item.channel_name,
        thumbnail_url: item.thumbnail_url ?? null,
        profile_url: item.profile_url,
        subscriber_count: item.subscriber_count,
        email: item.email || "미확인",
        instagram_url: item.instagram_url,
        website_url: item.website_url,
        latest_activity_at: item.latest_activity_at,
        contact_status: "discovered" as BoardStatus,
        score: item.score,
        notes: item.notes || null
      }));

    const existingCandidates = fetchedItems
      .filter((item) => existingByUrl.has(item.profile_url))
      .map((item) => {
        const existing = existingByUrl.get(item.profile_url)!;

        return {
          id: existing.id,
          keyword_id: keyword.id,
          handle: item.handle,
          channel_name: item.channel_name,
          thumbnail_url: item.thumbnail_url ?? existing.thumbnail_url ?? null,
          subscriber_count: item.subscriber_count,
          email: item.email || existing.email || "미확인",
          instagram_url: item.instagram_url,
          website_url: item.website_url,
          latest_activity_at: item.latest_activity_at,
          score: item.score,
          notes: item.notes || null
        };
      });

    if (newCandidates.length === 0 && existingCandidates.length === 0) {
      setSearching(false);
      setNotice("새로 저장할 후보가 없습니다. 이미 저장된 채널이거나 검색 결과가 없습니다.");
      await loadInfluencers(keyword.id);
      return;
    }

    const primaryInsert = newCandidates.length
      ? await supabase.from("influencers").upsert(newCandidates, {
          onConflict: "user_id,profile_url",
          ignoreDuplicates: true
        })
      : { error: null as { message: string } | null };

    if (!primaryInsert.error && existingCandidates.length > 0) {
      for (const existing of existingCandidates) {
        const { error } = await supabase.from("influencers").update(existing).eq("id", existing.id);

        if (error && !error.message.includes("thumbnail_url")) {
          setSearching(false);
          setNotice(error.message);
          return;
        }
      }
    }

    if (primaryInsert.error && primaryInsert.error.message.includes("thumbnail_url")) {
      const fallbackCandidates = newCandidates.map(({ thumbnail_url, ...rest }) => rest);
      const fallbackInsert = fallbackCandidates.length
        ? await supabase.from("influencers").upsert(fallbackCandidates, {
            onConflict: "user_id,profile_url",
            ignoreDuplicates: true
          })
        : { error: null as { message: string } | null };

      if (!fallbackInsert.error && existingCandidates.length > 0) {
        for (const existing of existingCandidates) {
          const { thumbnail_url, ...rest } = existing;
          const { error } = await supabase.from("influencers").update(rest).eq("id", existing.id);

          if (error) {
            setSearching(false);
            setNotice(error.message);
            return;
          }
        }
      }

      setSearching(false);

      if (fallbackInsert.error) {
        setNotice(fallbackInsert.error.message);
        return;
      }

      setNotice(
        `${newCandidates.length}개 신규 후보를 저장했고, 기존 후보 ${existingCandidates.length}개 정보를 갱신했습니다. 썸네일까지 저장하려면 add-thumbnail-url.sql을 한 번 실행해 주세요.`
      );
      await Promise.all([loadKeywords(), loadInfluencers(keyword.id)]);
      return;
    }

    setSearching(false);

    if (primaryInsert.error) {
      setNotice(primaryInsert.error.message);
      return;
    }

    setNotice(`${newCandidates.length}개 신규 후보를 저장했고, 기존 후보 ${existingCandidates.length}개 정보를 갱신했습니다.`);
    await Promise.all([loadKeywords(), loadInfluencers(keyword.id)]);
  }

  async function findOrCreateKeyword(name: string) {
    const existing = keywords.find(
      (keyword) => keyword.name.toLowerCase() === name.toLowerCase() && keyword.platform === "YouTube"
    );

    if (existing) return existing;

    const { data, error } = await supabase
      .from("keywords")
      .insert({ user_id: userId, name, platform: "YouTube" })
      .select("*")
      .single();

    if (error) {
      setNotice(error.message);
      return null;
    }

    const keyword = data as Keyword;
    setKeywords((current) => [keyword, ...current]);
    return keyword;
  }

  async function moveInfluencer(id: string, contactStatus: BoardStatus) {
    const previous = influencers;
    setInfluencers((current) =>
      current.map((item) => (item.id === id ? { ...item, contact_status: contactStatus } : item))
    );

    const { error } = await supabase.from("influencers").update({ contact_status: contactStatus }).eq("id", id);

    if (error) {
      setInfluencers(previous);
      setNotice(error.message);
      return;
    }

    setNotice(`${boardLabels[contactStatus]}으로 이동했습니다.`);
  }

  async function deleteInfluencer(id: string) {
    if (!window.confirm("이 후보를 삭제할까요?")) return;

    const { error } = await supabase.from("influencers").delete().eq("id", id);

    if (error) {
      setNotice(error.message);
      return;
    }

    setSelectedIds((current) => current.filter((selectedId) => selectedId !== id));
    setInfluencers((current) => current.filter((item) => item.id !== id));
    setNotice("후보를 삭제했습니다.");
  }

  async function toggleFavorite(id: string, nextValue: boolean) {
    const previous = influencers;
    setInfluencers((current) =>
      current.map((item) => (item.id === id ? { ...item, is_favorite: nextValue } : item))
    );

    const { error } = await supabase.from("influencers").update({ is_favorite: nextValue }).eq("id", id);

    if (error) {
      setInfluencers(previous);

      if (error.message.includes("is_favorite")) {
        setNotice("하트 기능을 쓰려면 Supabase SQL Editor에서 add-is-favorite.sql을 한 번 실행해 주세요.");
        return;
      }

      setNotice(error.message);
      return;
    }

    setNotice(nextValue ? "즐겨찾기에 추가했습니다." : "즐겨찾기에서 해제했습니다.");
  }

  async function deleteInfluencers(ids: string[], message: string) {
    if (ids.length === 0) return;

    const { error } = await supabase.from("influencers").delete().in("id", ids);

    if (error) {
      setNotice(error.message);
      return;
    }

    setInfluencers((current) => current.filter((item) => !ids.includes(item.id)));
    setSelectedIds((current) => current.filter((selectedId) => !ids.includes(selectedId)));
    setNotice(message);
  }

  async function deleteSelectedInColumn(status: BoardStatus) {
    const targetIds = influencers
      .filter((item) => item.contact_status === status && selectedIds.includes(item.id))
      .map((item) => item.id);

    if (targetIds.length === 0) {
      setNotice("선택된 카드가 없습니다.");
      return;
    }

    if (!window.confirm(`선택한 ${targetIds.length}개의 후보를 삭제할까요?`)) return;
    await deleteInfluencers(targetIds, `${targetIds.length}개의 후보를 삭제했습니다.`);
  }

  async function deleteAllInColumn(status: BoardStatus) {
    const targetIds = influencers.filter((item) => item.contact_status === status).map((item) => item.id);

    if (targetIds.length === 0) {
      setNotice("삭제할 카드가 없습니다.");
      return;
    }

    if (!window.confirm(`${boardLabels[status]} 컬럼의 ${targetIds.length}개 후보를 모두 삭제할까요?`)) return;
    await deleteInfluencers(targetIds, `${boardLabels[status]} 후보 ${targetIds.length}개를 삭제했습니다.`);
  }

  function toggleSelect(id: string, checked: boolean) {
    setSelectedIds((current) =>
      checked ? [...new Set([...current, id])] : current.filter((selectedId) => selectedId !== id)
    );
  }

  function downloadCsv() {
    const headers = ["플랫폼", "채널명", "핸들", "프로필 링크", "구독자 수", "이메일", "인스타그램", "웹사이트", "키워드", "적합도 점수", "상태"];
    const rows = filteredInfluencers.map((item) => [
      item.platform,
      item.channel_name,
      item.handle ?? "",
      item.profile_url,
      item.subscriber_count ?? 0,
      item.email ?? "미확인",
      item.instagram_url ?? "",
      item.website_url ?? "",
      item.keywords?.name ?? "",
      item.score,
      boardLabels[item.contact_status as BoardStatus] ?? item.contact_status
    ]);

    const csv = [headers, ...rows]
      .map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(","))
      .join("\n");

    const blob = new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "influencers.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  const filteredInfluencers = useMemo(() => {
    const normalized = refineKeyword.trim().toLowerCase();

    if (!normalized) return influencers;

    return influencers.filter((item) => {
      const haystack = [
        item.channel_name,
        item.handle ?? "",
        item.email ?? "",
        item.notes ?? "",
        item.keywords?.name ?? "",
        item.platform
      ]
        .join(" ")
        .toLowerCase();

      return haystack.includes(normalized);
    });
  }, [influencers, refineKeyword]);

  const counts = useMemo(() => {
    const source = filteredInfluencers;

    return {
      total: source.length,
      discovered: source.filter((item) => item.contact_status === "discovered").length,
      waiting: source.filter((item) => item.contact_status === "waiting").length,
      excluded: source.filter((item) => item.contact_status === "excluded").length
    };
  }, [filteredInfluencers]);

  const averageScore = useMemo(() => {
    if (filteredInfluencers.length === 0) return 0;
    return Math.round(filteredInfluencers.reduce((sum, item) => sum + item.score, 0) / filteredInfluencers.length);
  }, [filteredInfluencers]);

  const totalSubscribers = useMemo(() => {
    return filteredInfluencers.reduce((sum, item) => sum + (item.subscriber_count ?? 0), 0);
  }, [filteredInfluencers]);

  const topKeywords = useMemo(() => {
    const tally = new Map<string, number>();

    for (const item of filteredInfluencers) {
      const name = item.keywords?.name ?? "기타";
      tally.set(name, (tally.get(name) ?? 0) + 1);
    }

    return [...tally.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([name, count]) => ({ name, count }));
  }, [filteredInfluencers]);

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-950 px-5">
        <div className="rounded-2xl border border-white/10 bg-white/5 px-5 py-4 text-sm text-slate-200 backdrop-blur">
          대시보드를 불러오는 중입니다...
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-100 text-slate-900">
      <section className="relative overflow-hidden border-b border-slate-200 bg-slate-950 text-white">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_left,_rgba(59,130,246,0.25),_transparent_35%),radial-gradient(circle_at_top_right,_rgba(16,185,129,0.18),_transparent_30%)]" />
        <div className="relative mx-auto max-w-7xl px-5 py-8">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
            <div className="max-w-3xl">
              <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-semibold text-blue-100">
                <Sparkles className="h-3.5 w-3.5" />
                마케팅팀용 인플루언서 발굴 대시보드
              </div>
              <h1 className="mt-4 text-3xl font-semibold tracking-tight sm:text-4xl">
                썸네일, 통계, 보드 흐름을 한 화면에서 관리하세요
              </h1>
              <p className="mt-3 max-w-2xl text-sm leading-7 text-slate-300 sm:text-base">
                유튜브 후보를 빠르게 수집하고, 발굴함/발송대기/제외 상태로 나눠서 실무 흐름대로 관리할 수 있게 정리했습니다.
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-3">
              <div className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-right backdrop-blur">
                <p className="text-xs font-medium text-slate-300">현재 보고 있는 키워드</p>
                <p className="mt-1 text-sm font-semibold text-white">{activeSearchKeyword || "전체 후보"}</p>
              </div>
              <button
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/10 px-4 py-3 text-sm font-semibold text-white transition hover:bg-white/15"
                type="button"
                onClick={handleSignOut}
              >
                <LogOut className="h-4 w-4" />
                로그아웃
              </button>
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl space-y-5 px-5 py-6">
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <form className="grid gap-3 lg:grid-cols-[1fr_auto_auto_auto_auto]" onSubmit={handleKeywordSearch}>
            <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 focus-within:border-blue-500 focus-within:bg-white">
              <Search className="h-4 w-4 text-slate-400" />
              <input
                className="w-full bg-transparent text-sm outline-none placeholder:text-slate-400"
                value={searchKeyword}
                onChange={(event) => setSearchKeyword(event.target.value)}
                placeholder="키워드를 입력하세요. 예: 뷰티 리뷰, 육아 브이로그"
              />
            </label>

            <button
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
              type="button"
              onClick={() => setShowFilters((current) => !current)}
            >
              <Filter className="h-4 w-4" />
              검색 옵션
            </button>

            <button
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-60"
              type="submit"
              disabled={searching}
            >
              {searching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
              검색
            </button>

            <button
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
              type="button"
              onClick={downloadCsv}
            >
              <Download className="h-4 w-4" />
              CSV
            </button>

            <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-800">
              총 발굴 수 {counts.total.toLocaleString()}개
            </div>
          </form>

          {activeSearchKeyword ? (
            <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-slate-500">
              <span>현재 보고 있는 검색:</span>
              <span className="rounded-full bg-blue-50 px-3 py-1 font-semibold text-blue-700">{activeSearchKeyword}</span>
            </div>
          ) : null}

          {activeSearchKeyword ? (
            <div className="mt-3">
              <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 focus-within:border-blue-500 focus-within:bg-white">
                <Search className="h-4 w-4 text-slate-400" />
                <input
                  className="w-full bg-transparent text-sm outline-none placeholder:text-slate-400"
                  value={refineKeyword}
                  onChange={(event) => setRefineKeyword(event.target.value)}
                  placeholder="현재 발굴 결과 안에서 다시 검색"
                />
              </label>
            </div>
          ) : null}

          {showFilters ? (
            <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <div className="grid gap-4 lg:grid-cols-2">
                <div className="space-y-2">
                  <p className="text-sm font-semibold text-slate-900">구독자 수 범위</p>
                  <div className="grid grid-cols-2 gap-3">
                    <label className="block">
                      <span className="mb-1 block text-xs text-slate-500">최소</span>
                      <input
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-blue-500"
                        min="0"
                        step="1000"
                        type="number"
                        value={subscriberMin}
                        onChange={(event) => setSubscriberMin(event.target.value)}
                      />
                    </label>
                    <label className="block">
                      <span className="mb-1 block text-xs text-slate-500">최대</span>
                      <input
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-blue-500"
                        min="0"
                        step="1000"
                        type="number"
                        value={subscriberMax}
                        onChange={(event) => setSubscriberMax(event.target.value)}
                      />
                    </label>
                  </div>
                </div>

                <div className="space-y-2">
                  <p className="text-sm font-semibold text-slate-900">최근 게시글</p>
                  <select
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-blue-500"
                    value={recentActivity}
                    onChange={(event) => setRecentActivity(event.target.value)}
                  >
                    {recentActivityOptions.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          ) : null}
        </section>

        <section className="grid gap-4 xl:grid-cols-[1.2fr_0.8fr]">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <MetricCard
              label="전체 후보"
              value={`${counts.total.toLocaleString()}개`}
              sublabel="현재 화면 기준"
              accent="from-blue-500 to-cyan-500"
            />
            <MetricCard
              label="발굴함"
              value={`${counts.discovered.toLocaleString()}개`}
              sublabel="새로 검토할 채널"
              accent="from-blue-600 to-indigo-500"
            />
            <MetricCard
              label="평균 적합도"
              value={`${averageScore}점`}
              sublabel="후보 품질 감각 보기"
              accent="from-emerald-500 to-teal-500"
            />
            <MetricCard
              label="구독자 합계"
              value={formatCompact(totalSubscribers)}
              sublabel="대략적인 도달 규모"
              accent="from-violet-500 to-fuchsia-500"
            />
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-blue-600" />
              <h2 className="text-sm font-semibold text-slate-900">상태 흐름</h2>
            </div>
            <div className="mt-4 space-y-4">
              {(Object.keys(boardLabels) as BoardStatus[]).map((status) => (
                <ProgressRow
                  key={status}
                  label={boardLabels[status]}
                  value={counts[status]}
                  total={Math.max(counts.total, 1)}
                  gradient={boardAccent[status]}
                />
              ))}
            </div>
          </div>
        </section>

        <section className="grid gap-4 xl:grid-cols-[1.2fr_0.8fr]">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-semibold text-slate-900">키워드 분포</p>
                <p className="mt-1 text-xs text-slate-500">현재 화면에 보이는 후보 기준 상위 키워드입니다.</p>
              </div>
              <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
                Top {Math.max(topKeywords.length, 1)}
              </span>
            </div>
            <div className="mt-4 space-y-3">
              {topKeywords.length === 0 ? (
                <EmptyMiniState message="아직 시각화할 후보가 없습니다." />
              ) : (
                topKeywords.map((entry) => (
                  <KeywordBar key={entry.name} name={entry.name} count={entry.count} max={topKeywords[0].count} />
                ))
              )}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center gap-2">
              <CheckSquare className="h-4 w-4 text-blue-600" />
              <h2 className="text-sm font-semibold text-slate-900">선택 상태</h2>
            </div>
            <div className="mt-4 space-y-3">
              <SelectionStat label="선택된 카드" value={`${selectedIds.length}개`} />
              <SelectionStat label="발송대기" value={`${counts.waiting}개`} />
              <SelectionStat label="제외 누적" value={`${counts.excluded}개`} />
            </div>
          </div>
        </section>

        {notice ? (
          <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600 shadow-sm">
            {notice}
          </div>
        ) : null}

        <section className="grid gap-4 xl:grid-cols-3">
          {(Object.keys(boardLabels) as BoardStatus[]).map((status) => {
            const items = filteredInfluencers.filter((item) => item.contact_status === status);

            return (
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm" key={status}>
                <div className="mb-4 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <h2 className="font-semibold text-slate-900">{boardLabels[status]}</h2>
                    <span className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${boardStyles[status]}`}>
                      {items.length}개
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      className="rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                      type="button"
                      onClick={() => deleteSelectedInColumn(status)}
                    >
                      선택 삭제
                    </button>
                    <button
                      className="rounded-xl border border-rose-200 px-2.5 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-50"
                      type="button"
                      onClick={() => deleteAllInColumn(status)}
                    >
                      전체 삭제
                    </button>
                  </div>
                </div>

                <div className="space-y-3">
                  {items.length === 0 ? (
                    <div className="flex min-h-40 flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-500">
                      <UsersRound className="mb-2 h-6 w-6" />
                      아직 카드가 없습니다.
                    </div>
                  ) : (
                    items.map((item) => (
                      <InfluencerCard
                        item={item}
                        key={item.id}
                        onCreateMailDraft={setMailDraft}
                        onDelete={deleteInfluencer}
                        onMove={moveInfluencer}
                        onToggleFavorite={toggleFavorite}
                        onToggleSelect={toggleSelect}
                        selected={selectedIds.includes(item.id)}
                      />
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </section>

        {mailDraft ? (
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <p className="text-sm font-medium text-blue-600">메일 초안</p>
                <h2 className="mt-1 text-lg font-semibold text-slate-900">{mailDraft.subject}</h2>
              </div>
              <button
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                type="button"
                onClick={() => setMailDraft(null)}
              >
                닫기
              </button>
            </div>
            <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <p className="text-sm font-semibold text-slate-500">제목</p>
              <p className="mt-1 text-slate-900">{mailDraft.subject}</p>
              <p className="mt-4 text-sm font-semibold text-slate-500">본문</p>
              <pre className="mt-1 whitespace-pre-wrap font-sans text-sm leading-7 text-slate-900">{mailDraft.body}</pre>
            </div>
          </section>
        ) : null}
      </div>
    </main>
  );
}

function InfluencerCard({
  item,
  onCreateMailDraft,
  onDelete,
  onMove,
  onToggleFavorite,
  onToggleSelect,
  selected
}: {
  item: InfluencerWithKeyword;
  onCreateMailDraft: (draft: MailDraft) => void;
  onDelete: (id: string) => void;
  onMove: (id: string, status: BoardStatus) => void;
  onToggleFavorite: (id: string, nextValue: boolean) => void;
  onToggleSelect: (id: string, checked: boolean) => void;
  selected: boolean;
}) {
  const moveTargets = (Object.keys(boardLabels) as BoardStatus[]).filter((status) => status !== item.contact_status);
  const thumbnail = item.thumbnail_url || null;
  const favorite = item.is_favorite ?? false;

  return (
    <article className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:shadow-md">
      <div className="relative h-36 bg-slate-100">
        {thumbnail ? (
          <img alt={item.channel_name} className="h-full w-full object-cover" src={thumbnail} />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-[linear-gradient(135deg,#dbeafe,#ede9fe)]">
            <div className="rounded-full bg-white/70 px-4 py-3 text-lg font-semibold text-slate-700 backdrop-blur">
              {item.channel_name.slice(0, 1)}
            </div>
          </div>
        )}
        <div className="absolute left-3 top-3 flex items-center gap-2">
          <input
            className="h-4 w-4 rounded border-slate-300 bg-white/90"
            type="checkbox"
            checked={selected}
            onChange={(event) => onToggleSelect(item.id, event.target.checked)}
            aria-label={`${item.channel_name} 선택`}
          />
          <span className="rounded-full bg-white/90 px-2.5 py-1 text-[11px] font-semibold text-blue-700 backdrop-blur">
            {item.platform}
          </span>
        </div>
        <div className="absolute right-3 top-3 flex items-center gap-2">
          <button
            className={`rounded-full p-2 transition ${
              favorite ? "bg-rose-100 text-rose-600" : "bg-white/90 text-slate-500 hover:text-rose-600"
            }`}
            type="button"
            onClick={() => onToggleFavorite(item.id, !favorite)}
            aria-label={`${item.channel_name} 즐겨찾기`}
          >
            <Heart className={`h-4 w-4 ${favorite ? "fill-current" : ""}`} />
          </button>
          <button
            className="rounded-full bg-white/90 p-2 text-slate-500 transition hover:text-rose-600"
            type="button"
            onClick={() => onDelete(item.id)}
            aria-label={`${item.channel_name} 삭제`}
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate text-base font-semibold text-slate-900">{item.channel_name}</p>
            <a
              className="mt-1 block truncate text-sm text-blue-600 hover:underline"
              href={item.profile_url}
              rel="noreferrer"
              target="_blank"
            >
              {item.handle || item.profile_url}
            </a>
          </div>
          <span className="rounded-full bg-slate-900 px-2.5 py-1 text-xs font-semibold text-white">
            {item.score}점
          </span>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
          <Info label="팔로워" value={`${(item.subscriber_count ?? 0).toLocaleString()}명`} />
          <Info label="이메일" value={item.email || "미확인"} icon={<Mail className="h-3.5 w-3.5" />} />
          <Info label="키워드" value={item.keywords?.name ?? "미지정"} />
          <Info label="최근 활동" value={formatRecentActivity(item.latest_activity_at)} />
        </div>

        {item.instagram_url || item.website_url ? (
          <div className="mt-3 flex flex-wrap gap-2">
            {item.instagram_url ? (
              <a
                className="rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-blue-700 transition hover:bg-blue-50"
                href={item.instagram_url}
                rel="noreferrer"
                target="_blank"
              >
                Instagram
              </a>
            ) : null}
            {item.website_url ? (
              <a
                className="rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                href={item.website_url}
                rel="noreferrer"
                target="_blank"
              >
                Website
              </a>
            ) : null}
          </div>
        ) : null}

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            className="inline-flex items-center gap-1 rounded-xl bg-blue-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-blue-700"
            type="button"
            onClick={() => onCreateMailDraft(createMailDraft(item))}
          >
            <Send className="h-3.5 w-3.5" />
            메일 초안 생성
          </button>
          {moveTargets.map((status) => (
            <button
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
              key={status}
              type="button"
              onClick={() => onMove(item.id, status)}
            >
              <Plus className="h-3.5 w-3.5" />
              {boardLabels[status]}로
            </button>
          ))}
        </div>
      </div>
    </article>
  );
}

function createMailDraft(item: InfluencerWithKeyword): MailDraft {
  const brandName = window.prompt("브랜드명을 입력해 주세요.", "우리 브랜드")?.trim() || "우리 브랜드";
  const purpose =
    window.prompt("제안 목적을 입력해 주세요.", "제품 체험 및 콘텐츠 협업 제안")?.trim() ||
    "제품 체험 및 콘텐츠 협업 제안";
  const keyword = item.keywords?.name ?? "관련 주제";
  const handleText = item.handle ? ` (${item.handle})` : "";

  return {
    subject: `[협업 제안] ${brandName} x ${item.channel_name} 콘텐츠 협업 문의`,
    body: `안녕하세요. ${item.channel_name}${handleText} 운영자님.

${brandName} 담당자입니다.

${keyword} 관련 콘텐츠를 살펴보던 중 ${item.channel_name} 채널의 방향성과 시청자 반응이 저희가 준비 중인 캠페인과 잘 맞는다고 느껴 연락드립니다.

이번 제안 목적은 "${purpose}"입니다. 가능하시다면 ${brandName}의 서비스 또는 제품을 기반으로 자연스럽고 진정성 있는 콘텐츠 협업을 상의드리고 싶습니다.

관심 있으시다면 편하신 방식으로 회신 부탁드립니다.
작업 방식, 일정, 비용 조건은 채널 방향에 맞춰 조율하겠습니다.

감사합니다.
${brandName} 드림`
  };
}

function MetricCard({
  label,
  value,
  sublabel,
  accent
}: {
  label: string;
  value: string;
  sublabel: string;
  accent: string;
}) {
  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className={`h-1.5 bg-gradient-to-r ${accent}`} />
      <div className="p-4">
        <p className="text-sm font-medium text-slate-500">{label}</p>
        <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">{value}</p>
        <p className="mt-1 text-xs text-slate-500">{sublabel}</p>
      </div>
    </div>
  );
}

function ProgressRow({
  label,
  value,
  total,
  gradient
}: {
  label: string;
  value: number;
  total: number;
  gradient: string;
}) {
  const width = Math.max(8, Math.round((value / total) * 100));

  return (
    <div>
      <div className="mb-1 flex items-center justify-between text-sm">
        <span className="font-medium text-slate-700">{label}</span>
        <span className="font-semibold text-slate-900">{value}개</span>
      </div>
      <div className="h-2.5 overflow-hidden rounded-full bg-slate-100">
        <div className={`h-full rounded-full bg-gradient-to-r ${gradient}`} style={{ width: `${width}%` }} />
      </div>
    </div>
  );
}

function KeywordBar({
  name,
  count,
  max
}: {
  name: string;
  count: number;
  max: number;
}) {
  const width = Math.max(12, Math.round((count / Math.max(max, 1)) * 100));

  return (
    <div>
      <div className="mb-1 flex items-center justify-between gap-3 text-sm">
        <span className="truncate font-medium text-slate-700">{name}</span>
        <span className="shrink-0 font-semibold text-slate-900">{count}개</span>
      </div>
      <div className="h-2.5 overflow-hidden rounded-full bg-slate-100">
        <div className="h-full rounded-full bg-gradient-to-r from-blue-500 to-cyan-400" style={{ width: `${width}%` }} />
      </div>
    </div>
  );
}

function SelectionStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-3">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className="mt-1 text-lg font-semibold text-slate-900">{value}</p>
    </div>
  );
}

function EmptyMiniState({ message }: { message: string }) {
  return (
    <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">
      {message}
    </div>
  );
}

function Info({ label, value, icon }: { label: string; value: string; icon?: ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className="mt-0.5 flex min-w-0 items-center gap-1 truncate text-sm text-slate-900">
        {icon}
        <span className="truncate">{value}</span>
      </p>
    </div>
  );
}

function formatCompact(value: number) {
  return new Intl.NumberFormat("ko-KR", {
    notation: "compact",
    maximumFractionDigits: 1
  }).format(value);
}

function formatRecentActivity(value: string | null) {
  if (!value) return "확인 전";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "확인 전";

  return date.toLocaleDateString("ko-KR");
}
