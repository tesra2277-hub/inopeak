"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, RefreshCw } from "lucide-react";
import { createClient } from "@/lib/supabase/browser";

type CollectionRun = {
  id: string;
  user_id: string;
  status: string;
  started_at: string;
  finished_at: string | null;
  keywords_processed: number;
  candidates_found: number;
  inserted_count: number;
  duplicate_count: number;
  error_message: string | null;
  details: Array<{
    keyword_id: string;
    keyword: string;
    candidates_found: number;
    inserted_count: number;
    duplicate_count: number;
    error_message?: string;
  }>;
};

export default function AdminPage() {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [runs, setRuns] = useState<CollectionRun[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    async function boot() {
      const { data } = await supabase.auth.getUser();

      if (!data.user) {
        router.replace("/login");
        return;
      }

      await loadRuns();
    }

    boot();
  }, [router, supabase]);

  async function loadRuns() {
    setLoading(true);
    const response = await fetch("/api/admin/collection-runs");
    const data = await response.json();

    if (!response.ok) {
      setNotice(data.error ?? "수집 결과를 불러오지 못했습니다.");
      setLoading(false);
      return;
    }

    setRuns(data.runs ?? []);
    setNotice("");
    setLoading(false);
  }

  return (
    <main className="min-h-screen bg-[#f5f7fb]">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-5 py-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-medium text-brand">Admin</p>
            <h1 className="mt-1 text-2xl font-semibold text-ink">자동 수집 실행 결과</h1>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              className="inline-flex items-center gap-2 rounded-lg border border-line bg-white px-4 py-2 text-sm font-semibold text-ink hover:bg-[#f8fafc]"
              type="button"
              onClick={() => router.push("/dashboard")}
            >
              <ArrowLeft className="h-4 w-4" />
              대시보드
            </button>
            <button
              className="inline-flex items-center gap-2 rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
              type="button"
              onClick={loadRuns}
            >
              <RefreshCw className="h-4 w-4" />
              새로고침
            </button>
          </div>
        </div>
      </header>

      <section className="mx-auto max-w-7xl space-y-4 px-5 py-6">
        {notice ? (
          <div className="rounded-lg border border-line bg-white px-4 py-3 text-sm text-muted shadow-sm">
            {notice}
          </div>
        ) : null}

        {loading ? (
          <div className="rounded-lg border border-line bg-white p-5 text-sm text-muted shadow-sm">
            실행 결과를 불러오는 중입니다...
          </div>
        ) : null}

        {!loading && runs.length === 0 ? (
          <div className="rounded-lg border border-line bg-white p-5 text-sm text-muted shadow-sm">
            아직 자동 수집 실행 결과가 없습니다.
          </div>
        ) : null}

        <div className="space-y-4">
          {runs.map((run) => (
            <article className="rounded-lg border border-line bg-white p-5 shadow-sm" key={run.id}>
              <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full border border-line bg-[#f8fafc] px-2.5 py-1 text-xs font-semibold text-ink">
                      {run.status}
                    </span>
                    <p className="text-sm text-muted">{formatDate(run.started_at)}</p>
                  </div>
                  <p className="mt-2 text-sm text-muted">User ID: {run.user_id}</p>
                </div>
                <div className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
                  <Metric label="키워드" value={run.keywords_processed} />
                  <Metric label="발견" value={run.candidates_found} />
                  <Metric label="신규" value={run.inserted_count} />
                  <Metric label="중복" value={run.duplicate_count} />
                </div>
              </div>

              {run.error_message ? (
                <p className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
                  {run.error_message}
                </p>
              ) : null}

              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[640px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-line text-muted">
                      <th className="py-2 pr-3 font-semibold">키워드</th>
                      <th className="py-2 pr-3 font-semibold">발견</th>
                      <th className="py-2 pr-3 font-semibold">신규</th>
                      <th className="py-2 pr-3 font-semibold">중복</th>
                      <th className="py-2 pr-3 font-semibold">오류</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(run.details ?? []).map((detail) => (
                      <tr className="border-b border-line last:border-0" key={detail.keyword_id}>
                        <td className="py-2 pr-3 text-ink">{detail.keyword}</td>
                        <td className="py-2 pr-3 text-muted">{detail.candidates_found}</td>
                        <td className="py-2 pr-3 text-muted">{detail.inserted_count}</td>
                        <td className="py-2 pr-3 text-muted">{detail.duplicate_count}</td>
                        <td className="py-2 pr-3 text-muted">{detail.error_message ?? "-"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}

function Metric({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg border border-line bg-[#f8fafc] px-3 py-2">
      <p className="text-xs font-medium text-muted">{label}</p>
      <p className="mt-1 font-semibold text-ink">{value.toLocaleString()}</p>
    </div>
  );
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("ko-KR", {
    dateStyle: "medium",
    timeStyle: "short"
  }).format(new Date(value));
}
