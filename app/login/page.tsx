"use client";

import { FormEvent, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, LockKeyhole, Mail } from "lucide-react";
import { createClient } from "@/lib/supabase/browser";

export default function LoginPage() {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setMessage("");

    const auth =
      mode === "login"
        ? await supabase.auth.signInWithPassword({ email, password })
        : await supabase.auth.signUp({ email, password });

    setLoading(false);

    if (auth.error) {
      setMessage(auth.error.message);
      return;
    }

    if (mode === "signup") {
      setMessage("가입이 완료되었습니다. Supabase 설정에 따라 이메일 확인이 필요할 수 있습니다.");
      return;
    }

    router.replace("/dashboard");
  }

  return (
    <main className="min-h-screen bg-[#f5f7fb] px-5 py-8">
      <section className="mx-auto grid min-h-[calc(100vh-4rem)] w-full max-w-6xl items-center gap-8 lg:grid-cols-[1.05fr_0.95fr]">
        <div className="space-y-7">
          <div className="inline-flex items-center rounded-full border border-line bg-white px-3 py-1 text-sm font-medium text-muted shadow-sm">
            내부 마케팅팀용 MVP
          </div>
          <div className="space-y-4">
            <h1 className="max-w-2xl text-4xl font-semibold tracking-normal text-ink sm:text-5xl">
              인플루언서 발굴 현황을 한 화면에서 관리하세요
            </h1>
            <p className="max-w-xl text-lg leading-8 text-muted">
              키워드별 후보 채널, 연락처, 발송 상태를 간단한 업무용 대시보드로 정리하는 첫 버전입니다.
            </p>
          </div>
          <div className="grid max-w-2xl gap-4 sm:grid-cols-3">
            {[
              ["발굴함", "후보 채널 저장"],
              ["발송대기", "연락 준비"],
              ["제외", "비대상 관리"]
            ].map(([title, desc]) => (
              <div key={title} className="rounded-lg border border-line bg-white p-4 shadow-sm">
                <p className="text-sm font-semibold text-ink">{title}</p>
                <p className="mt-1 text-sm text-muted">{desc}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-lg border border-line bg-white p-6 shadow-soft">
          <div className="mb-6">
            <h2 className="text-2xl font-semibold text-ink">
              {mode === "login" ? "로그인" : "회원가입"}
            </h2>
            <p className="mt-2 text-sm text-muted">
              Supabase Auth 이메일 계정으로 접속합니다.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <label className="block">
              <span className="mb-2 block text-sm font-medium text-ink">이메일</span>
              <span className="flex items-center gap-2 rounded-lg border border-line bg-white px-3 py-3 focus-within:border-brand">
                <Mail className="h-5 w-5 text-muted" />
                <input
                  className="w-full outline-none"
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="name@company.com"
                  required
                />
              </span>
            </label>

            <label className="block">
              <span className="mb-2 block text-sm font-medium text-ink">비밀번호</span>
              <span className="flex items-center gap-2 rounded-lg border border-line bg-white px-3 py-3 focus-within:border-brand">
                <LockKeyhole className="h-5 w-5 text-muted" />
                <input
                  className="w-full outline-none"
                  type="password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="최소 6자리"
                  required
                />
              </span>
            </label>

            {message ? (
              <p className="rounded-lg border border-line bg-[#f8fafc] px-3 py-2 text-sm text-muted">
                {message}
              </p>
            ) : null}

            <button
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-brand px-4 py-3 font-semibold text-white transition hover:bg-blue-700 disabled:opacity-60"
              type="submit"
              disabled={loading}
            >
              {loading ? "처리 중..." : mode === "login" ? "로그인하기" : "가입하기"}
              <ArrowRight className="h-5 w-5" />
            </button>
          </form>

          <button
            className="mt-5 w-full rounded-lg border border-line px-4 py-3 text-sm font-semibold text-ink hover:bg-[#f8fafc]"
            type="button"
            onClick={() => {
              setMode(mode === "login" ? "signup" : "login");
              setMessage("");
            }}
          >
            {mode === "login" ? "계정이 없나요? 회원가입" : "이미 계정이 있나요? 로그인"}
          </button>
        </div>
      </section>
    </main>
  );
}
