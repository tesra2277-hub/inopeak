"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  Download,
  Filter,
  Loader2,
  LogOut,
  Mail,
  Plus,
  Search,
  Send,
  Trash2,
  UsersRound
} from "lucide-react";
import { createClient } from "@/lib/supabase/browser";
import type { BoardStatus, InfluencerWithKeyword, Keyword } from "@/lib/types";

type YoutubeCandidate = {
  platform: string;
  handle: string | null;
  channel_name: string;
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

    const merged = [
      ...((activeResult.data ?? []) as InfluencerWithKeyword[]),
      ...((excludedResult.data ?? []) as InfluencerWithKeyword[])
    ];

    setInfluencers(merged);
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
    setInfluencers([]);
    setNotice(`'${keywordName}' 키워드로 YouTube 채널을 검색하는 중입니다.`);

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
      setNotice(data.error ?? "YouTube API 검색 중 오류가 발생했습니다.");
      return;
    }

    const existingUrls = new Set(influencers.map((item) => item.profile_url));
    const candidates = ((data.items ?? []) as YoutubeCandidate[])
      .filter((item) => !existingUrls.has(item.profile_url))
      .map((item) => ({
        user_id: userId,
        keyword_id: keyword.id,
        platform: item.platform,
        handle: item.handle,
        channel_name: item.channel_name,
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

    if (candidates.length === 0) {
      setSearching(false);
      setNotice("새로 저장할 후보가 없습니다. 이미 등록된 채널이거나 검색 결과가 없습니다.");
      await loadInfluencers(keyword.id);
      return;
    }

    const { error } = await supabase
      .from("influencers")
      .upsert(candidates, { onConflict: "user_id,profile_url", ignoreDuplicates: true });

    setSearching(false);

    if (error) {
      setNotice(error.message);
      return;
    }

    setNotice(`${candidates.length}개의 후보를 발굴함에 저장했습니다.`);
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
      current.map((item) =>
        item.id === id ? { ...item, contact_status: contactStatus } : item
      )
    );

    const { error } = await supabase
      .from("influencers")
      .update({ contact_status: contactStatus })
      .eq("id", id);

    if (error) {
      setInfluencers(previous);
      setNotice(error.message);
      return;
    }

    setNotice(`'${boardLabels[contactStatus]}'(으)로 이동했습니다.`);
  }

  async function deleteInfluencer(id: string) {
    const ok = window.confirm("이 후보를 삭제할까요?");
    if (!ok) return;

    const { error } = await supabase.from("influencers").delete().eq("id", id);

    if (error) {
      setNotice(error.message);
      return;
    }

    setSelectedIds((current) => current.filter((selectedId) => selectedId !== id));
    setInfluencers((current) => current.filter((item) => item.id !== id));
    setNotice("후보가 삭제되었습니다.");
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

    const ok = window.confirm(`선택한 ${targetIds.length}개의 후보를 삭제할까요?`);
    if (!ok) return;

    await deleteInfluencers(targetIds, `${targetIds.length}개의 후보를 삭제했습니다.`);
  }

  async function deleteAllInColumn(status: BoardStatus) {
    const targetIds = influencers
      .filter((item) => item.contact_status === status)
      .map((item) => item.id);

    if (targetIds.length === 0) {
      setNotice("삭제할 카드가 없습니다.");
      return;
    }

    const ok = window.confirm(`${boardLabels[status]} 컬럼의 ${targetIds.length}개 후보를 모두 삭제할까요?`);
    if (!ok) return;

    await deleteInfluencers(targetIds, `${boardLabels[status]}의 후보 ${targetIds.length}개를 삭제했습니다.`);
  }

  function toggleSelect(id: string, checked: boolean) {
    setSelectedIds((current) =>
      checked ? [...new Set([...current, id])] : current.filter((selectedId) => selectedId !== id)
    );
  }

  function downloadCsv() {
    const headers = [
      "플랫폼",
      "채널명",
      "핸들",
      "프로필 링크",
      "구독자 수",
      "이메일",
      "인스타그램",
      "웹사이트",
      "키워드",
      "적합도 점수",
      "상태"
    ];
    const rows = influencers.map((item) => [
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

    if (!normalized) {
      return influencers;
    }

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

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#f5f7fb] px-5">
        <div className="rounded-lg border border-line bg-white px-5 py-4 text-sm text-muted shadow-sm">
          대시보드를 불러오는 중입니다...
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#f5f7fb]">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-5 py-5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="text-sm font-medium text-brand">Influencer Discovery</p>
            <h1 className="mt-1 text-2xl font-semibold text-ink">인플루언서 발굴 보드</h1>
          </div>
          <button
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-line bg-white px-4 py-2 text-sm font-semibold text-ink hover:bg-[#f8fafc]"
            type="button"
            onClick={handleSignOut}
          >
            <LogOut className="h-4 w-4" />
            로그아웃
          </button>
        </div>
      </header>

      <div className="mx-auto max-w-7xl space-y-5 px-5 py-6">
        <section className="rounded-lg border border-line bg-white p-4 shadow-sm">
          <form className="grid gap-3 lg:grid-cols-[1fr_auto_auto_auto_auto]" onSubmit={handleKeywordSearch}>
            <label className="flex items-center gap-2 rounded-lg border border-line px-3 py-2 focus-within:border-brand">
              <Search className="h-4 w-4 text-muted" />
              <input
                className="w-full outline-none"
                value={searchKeyword}
                onChange={(event) => setSearchKeyword(event.target.value)}
                placeholder="키워드를 입력하세요. 예: 뷰티 리뷰, 육아 브이로그"
              />
            </label>
            <button
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-line bg-white px-4 py-2 text-sm font-semibold text-ink hover:bg-[#f8fafc]"
              type="button"
              onClick={() => setShowFilters((current) => !current)}
            >
              <Filter className="h-4 w-4" />
              검색 옵션
            </button>
            <button
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-brand px-5 py-2 font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
              type="submit"
              disabled={searching}
            >
              {searching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
              검색
            </button>
            <button
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-line bg-white px-4 py-2 text-sm font-semibold text-ink hover:bg-[#f8fafc]"
              type="button"
              onClick={downloadCsv}
            >
              <Download className="h-4 w-4" />
              CSV
            </button>
            <div className="rounded-lg border border-line bg-[#f8fafc] px-4 py-2 text-sm font-semibold text-ink">
              총 발굴 수 {counts.total.toLocaleString()}개
            </div>
          </form>
          {activeSearchKeyword ? (
            <p className="mt-3 text-sm text-muted">
              현재 표시 중인 검색 결과:{" "}
              <span className="font-semibold text-ink">{activeSearchKeyword}</span>
            </p>
          ) : null}
          {activeSearchKeyword ? (
            <div className="mt-3">
              <label className="flex items-center gap-2 rounded-lg border border-line px-3 py-2 focus-within:border-brand">
                <Search className="h-4 w-4 text-muted" />
                <input
                  className="w-full outline-none"
                  value={refineKeyword}
                  onChange={(event) => setRefineKeyword(event.target.value)}
                  placeholder="현재 발굴 결과 안에서 다시 검색"
                />
              </label>
            </div>
          ) : null}
          {showFilters ? (
            <div className="mt-4 rounded-lg border border-line bg-[#f8fafc] p-4">
              <div className="grid gap-4 lg:grid-cols-2">
                <div className="space-y-2">
                  <p className="text-sm font-semibold text-ink">구독자 수 범위</p>
                  <div className="grid grid-cols-2 gap-3">
                    <label className="block">
                      <span className="mb-1 block text-xs text-muted">최소</span>
                      <input
                        className="input"
                        min="0"
                        step="1000"
                        type="number"
                        value={subscriberMin}
                        onChange={(event) => setSubscriberMin(event.target.value)}
                      />
                    </label>
                    <label className="block">
                      <span className="mb-1 block text-xs text-muted">최대</span>
                      <input
                        className="input"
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
                  <p className="text-sm font-semibold text-ink">최근 게시글</p>
                  <select
                    className="input"
                    value={recentActivity}
                    onChange={(event) => setRecentActivity(event.target.value)}
                  >
                    <option value="all">전체</option>
                    <option value="over_1y">1년 이상</option>
                    <option value="under_1y">1년 이하</option>
                    <option value="under_6m">6개월 이하</option>
                    <option value="under_3m">3개월 이하</option>
                    <option value="under_1m">1개월 이하</option>
                    <option value="under_1w">1주일 이하</option>
                  </select>
                </div>
              </div>
            </div>
          ) : null}
        </section>

        {notice ? (
          <div className="rounded-lg border border-line bg-white px-4 py-3 text-sm text-muted shadow-sm">
            {notice}
          </div>
        ) : null}

        <section className="grid gap-4 xl:grid-cols-3">
          {(Object.keys(boardLabels) as BoardStatus[]).map((status) => {
            const items = filteredInfluencers.filter((item) => item.contact_status === status);

            return (
              <div className="rounded-lg border border-line bg-white p-4 shadow-sm" key={status}>
                <div className="mb-4 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <h2 className="font-semibold text-ink">{boardLabels[status]}</h2>
                    <span
                      className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${boardStyles[status]}`}
                    >
                      {items.length}개
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      className="rounded-lg border border-line px-2.5 py-1.5 text-xs font-semibold text-ink hover:bg-[#f8fafc]"
                      type="button"
                      onClick={() => deleteSelectedInColumn(status)}
                    >
                      선택 삭제
                    </button>
                    <button
                      className="rounded-lg border border-rose-200 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                      type="button"
                      onClick={() => deleteAllInColumn(status)}
                    >
                      전체 삭제
                    </button>
                  </div>
                </div>
                <div className="space-y-3">
                  {items.length === 0 ? (
                    <div className="flex min-h-40 flex-col items-center justify-center rounded-lg border border-dashed border-line bg-[#f8fafc] p-6 text-center text-sm text-muted">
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
          <section className="rounded-lg border border-line bg-white p-5 shadow-soft">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <p className="text-sm font-medium text-brand">메일 초안</p>
                <h2 className="mt-1 text-lg font-semibold text-ink">{mailDraft.subject}</h2>
              </div>
              <button
                className="rounded-lg border border-line px-3 py-2 text-sm font-semibold text-ink hover:bg-[#f8fafc]"
                type="button"
                onClick={() => setMailDraft(null)}
              >
                닫기
              </button>
            </div>
            <div className="mt-4 rounded-lg border border-line bg-[#f8fafc] p-4">
              <p className="text-sm font-semibold text-muted">제목</p>
              <p className="mt-1 text-ink">{mailDraft.subject}</p>
              <p className="mt-4 text-sm font-semibold text-muted">본문</p>
              <pre className="mt-1 whitespace-pre-wrap font-sans text-sm leading-7 text-ink">
                {mailDraft.body}
              </pre>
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
  onToggleSelect,
  selected
}: {
  item: InfluencerWithKeyword;
  onCreateMailDraft: (draft: MailDraft) => void;
  onDelete: (id: string) => void;
  onMove: (id: string, status: BoardStatus) => void;
  onToggleSelect: (id: string, checked: boolean) => void;
  selected: boolean;
}) {
  const moveTargets = (Object.keys(boardLabels) as BoardStatus[]).filter(
    (status) => status !== item.contact_status
  );

  return (
    <article className="rounded-lg border border-line bg-white p-4 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <input
            className="mt-1 h-4 w-4 shrink-0 rounded border-line"
            type="checkbox"
            checked={selected}
            onChange={(event) => onToggleSelect(item.id, event.target.checked)}
            aria-label={`${item.channel_name} 선택`}
          />
          <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-[#eef6ff] px-2.5 py-1 text-xs font-semibold text-brand">
              {item.platform}
            </span>
            <p className="truncate font-semibold text-ink">{item.channel_name}</p>
          </div>
          <a
            className="mt-1 block truncate text-sm text-brand hover:underline"
            href={item.profile_url}
            rel="noreferrer"
            target="_blank"
          >
            {item.handle || item.profile_url}
          </a>
          </div>
        </div>
        <button
          className="shrink-0 text-muted hover:text-rose"
          type="button"
          onClick={() => onDelete(item.id)}
          aria-label={`${item.channel_name} 삭제`}
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
        <Info label="팔로워" value={`${(item.subscriber_count ?? 0).toLocaleString()}명`} />
        <Info label="이메일" value={item.email || "미확인"} icon={<Mail className="h-3.5 w-3.5" />} />
        <Info label="적합도" value={`${item.score}점`} />
      </div>

      {(item.instagram_url || item.website_url) ? (
        <div className="mt-3 flex flex-wrap gap-2">
          {item.instagram_url ? (
            <a
              className="rounded-lg border border-line px-2.5 py-1.5 text-xs font-semibold text-brand hover:bg-blue-50"
              href={item.instagram_url}
              rel="noreferrer"
              target="_blank"
            >
              Instagram
            </a>
          ) : null}
          {item.website_url ? (
            <a
              className="rounded-lg border border-line px-2.5 py-1.5 text-xs font-semibold text-ink hover:bg-[#f8fafc]"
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
          className="inline-flex items-center gap-1 rounded-lg bg-brand px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700"
          type="button"
          onClick={() => onCreateMailDraft(createMailDraft(item))}
        >
          <Send className="h-3.5 w-3.5" />
          메일 초안 생성
        </button>
        {moveTargets.map((status) => (
          <button
            className="inline-flex items-center gap-1 rounded-lg border border-line px-3 py-2 text-xs font-semibold text-ink hover:bg-[#f8fafc]"
            key={status}
            type="button"
            onClick={() => onMove(item.id, status)}
          >
            <Plus className="h-3.5 w-3.5" />
            {boardLabels[status]}로
          </button>
        ))}
      </div>
    </article>
  );
}

function createMailDraft(item: InfluencerWithKeyword): MailDraft {
  const brandName = window.prompt("브랜드명을 입력하세요.", "우리 브랜드")?.trim() || "우리 브랜드";
  const purpose =
    window.prompt("제안 목적을 입력하세요.", "제품 체험 및 콘텐츠 협업 제안")?.trim() ||
    "제품 체험 및 콘텐츠 협업 제안";
  const keyword = item.keywords?.name ?? "관심 주제";
  const handleText = item.handle ? ` (${item.handle})` : "";

  return {
    subject: `[협업 제안] ${brandName} x ${item.channel_name} 콘텐츠 협업 문의`,
    body: `안녕하세요, ${item.channel_name}${handleText} 운영자님.

${brandName} 담당자입니다.

${keyword} 관련 콘텐츠를 살펴보던 중 ${item.channel_name} 채널의 콘텐츠 방향과 시청자층이 저희가 준비 중인 캠페인과 잘 맞는다고 생각해 연락드립니다.

이번 제안 목적은 "${purpose}"입니다. 가능하시다면 ${brandName}의 서비스/제품을 기반으로 자연스럽고 진정성 있는 콘텐츠 협업을 논의해보고 싶습니다.

간단히 검토해보신 뒤 관심 있으시면 회신 부탁드립니다.
협업 방식, 일정, 비용 조건은 편하신 방향에 맞춰 조율드리겠습니다.

감사합니다.
${brandName} 드림`
  };
}

function Info({ label, value, icon }: { label: string; value: string; icon?: ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="text-xs font-medium text-muted">{label}</p>
      <p className="mt-0.5 flex min-w-0 items-center gap-1 truncate text-sm text-ink">
        {icon}
        <span className="truncate">{value}</span>
      </p>
    </div>
  );
}
