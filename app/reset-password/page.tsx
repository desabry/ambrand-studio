"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, ArrowRight } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Wordmark } from "@/components/admin/Mark";
import { LangToggle, useI18n } from "@/components/admin/i18n";
import { ThemeToggle } from "@/components/admin/ThemeToggle";
import { BASE } from "@/lib/site";

type Stage = "checking" | "form" | "invalid" | "done";

export default function ResetPasswordPage() {
  const { t } = useI18n();
  const supabase = createClient();
  const router = useRouter();
  const [stage, setStage] = useState<Stage>("checking");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    // The recovery link carries tokens (or an error) in the URL hash.
    const hash = new URLSearchParams(window.location.hash.slice(1));
    if (hash.get("error")) {
      setStage("invalid");
      return;
    }
    let settled = false;
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      if (s && (event === "PASSWORD_RECOVERY" || event === "SIGNED_IN" || event === "INITIAL_SESSION")) {
        settled = true;
        setStage("form");
      }
    });
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) {
        settled = true;
        setStage("form");
      }
    });
    const timer = window.setTimeout(() => {
      if (!settled) setStage("invalid");
    }, 4000);
    return () => {
      sub.subscription.unsubscribe();
      window.clearTimeout(timer);
    };
  }, [supabase]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (password.length < 8) {
      setError("Use at least 8 characters.");
      return;
    }
    if (password !== confirm) {
      setError("The two passwords don't match.");
      return;
    }
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) {
      setError(error.message);
      return;
    }
    setStage("done");
    window.setTimeout(() => router.replace("/"), 1500);
  }

  const field =
    "h-12 w-full rounded-xl border border-line-strong bg-panel px-4 text-[15px] outline-none transition-colors focus:border-ink";

  return (
    <div className="flex min-h-screen flex-col px-6 py-6 sm:px-10">
      <div className="flex items-center justify-between">
        <Wordmark />
        <div className="flex items-center gap-1"><LangToggle /><ThemeToggle /></div>
      </div>
      <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-12">
        <h1 className="text-[32px] font-bold leading-tight tracking-[-0.03em]">{t("Set a new password")}</h1>

        {stage === "checking" && (
          <p className="mt-4 text-[15px] text-muted" role="status">{t("Checking your reset link…")}</p>
        )}

        {stage === "invalid" && (
          <>
            <p className="mt-4 text-[15px] text-muted">
              {t("This reset link has expired or was already used. Request a new one from the sign-in page.")}
            </p>
            <a href={BASE + "/login/"} className="mt-6 flex h-12 items-center justify-center rounded-xl bg-ink text-[15px] font-semibold text-bg">
              {t("Back to sign in")}
            </a>
          </>
        )}

        {stage === "done" && (
          <p className="mt-4 rounded-xl bg-panel px-4 py-3 text-[15px]" role="status">
            {t("Password updated. Opening your dashboard…")}
          </p>
        )}

        {stage === "form" && (
          <form onSubmit={onSubmit} noValidate className="mt-8 grid gap-4">
            <label className="grid gap-1.5">
              <span className="text-[13px] font-medium">{t("New password")}</span>
              <span className="relative">
                <input
                  type={show ? "text" : "password"} autoComplete="new-password" value={password}
                  onChange={(e) => setPassword(e.target.value)} className={`${field} pe-12`}
                />
                <button
                  type="button" onClick={() => setShow((v) => !v)}
                  aria-label={show ? t("Hide password") : t("Show password")}
                  className="absolute end-1 top-1 grid h-10 w-10 place-items-center rounded-lg text-muted hover:text-ink"
                >
                  {show ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </span>
            </label>
            <label className="grid gap-1.5">
              <span className="text-[13px] font-medium">{t("Repeat new password")}</span>
              <input
                type={show ? "text" : "password"} autoComplete="new-password" value={confirm}
                onChange={(e) => setConfirm(e.target.value)} className={field}
              />
            </label>
            {error && <p role="alert" className="rounded-xl bg-accent-soft px-4 py-3 text-[14px] text-accent dark:text-[#F0454B]">{t(error)}</p>}
            <button
              type="submit" disabled={busy}
              className="mt-2 flex h-12 items-center justify-center gap-2 rounded-xl bg-accent text-[15px] font-semibold text-accent-ink transition-colors hover:bg-[#BD1E24] disabled:opacity-60"
            >
              {busy ? t("Saving…") : <>{t("Save password")}<ArrowRight size={18} className="rtl:-scale-x-100" /></>}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
