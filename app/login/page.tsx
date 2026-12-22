"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, ArrowRight } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/components/admin/auth";
import { LangToggle, useI18n } from "@/components/admin/i18n";
import { Wordmark } from "@/components/admin/Mark";
import { ThemeToggle } from "@/components/admin/ThemeToggle";
import { BASE } from "@/lib/site";

export default function LoginPage() {
  const { t } = useI18n();
  const supabase = createClient();
  const router = useRouter();
  const { status } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [mode, setMode] = useState<"sign-in" | "forgot" | "sent">("sign-in");

  useEffect(() => {
    if (status === "ready" || status === "no-access") router.replace("/");
  }, [status, router]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!email.trim() || !password) {
      setError("Enter your email and password.");
      return;
    }
    setBusy(true);
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (error) {
      setError(error.message === "Invalid login credentials" ? "That email and password don't match an account." : error.message);
      return;
    }
    router.replace("/");
  }

  async function onForgot(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      setError("Enter the email of your account.");
      return;
    }
    setBusy(true);
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}${BASE}/reset-password/`,
    });
    setBusy(false);
    if (error) {
      setError(error.message);
      return;
    }
    setMode("sent");
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-[1fr_minmax(420px,520px)]">
      <section className="relative hidden overflow-hidden bg-accent p-10 text-white lg:flex lg:flex-col lg:justify-between">
        <p className="text-[14px] font-medium uppercase">{t("Studio admin")}</p>
        <p dir="ltr" className="select-none rtl:text-right text-[8.6vw] font-black uppercase leading-[0.8] tracking-[-0.05em]" aria-hidden="true">
          AMBRAND<sup className="text-[0.4em] align-[0.9em] font-bold tracking-normal">®</sup>
        </p>
      </section>

      <section className="flex flex-col px-6 py-6 sm:px-10">
        <div className="flex items-center justify-between">
          <Wordmark />
          <div className="flex items-center gap-1"><LangToggle /><ThemeToggle /></div>
        </div>
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-12">
          {mode === "sign-in" ? (
            <>
          <h1 className="text-[32px] font-bold leading-tight tracking-[-0.03em]">{t("Sign in")}</h1>
          <p className="mt-2 text-[15px] text-muted">{t("Manage projects, pages and messages for ambrandstudio.")}</p>

          <form onSubmit={onSubmit} noValidate className="mt-8 grid gap-4">
            <label className="grid gap-1.5">
              <span className="text-[13px] font-medium">{t("Email")}</span>
              <input
                type="email" dir="ltr" autoComplete="email" required value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="h-12 rounded-xl border border-line-strong bg-panel px-4 text-[15px] outline-none transition-colors focus:border-ink"
              />
            </label>
            <label className="grid gap-1.5">
              <span className="text-[13px] font-medium">{t("Password")}</span>
              <span className="relative">
                <input
                  type={show ? "text" : "password"} autoComplete="current-password" required value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="h-12 w-full rounded-xl border border-line-strong bg-panel px-4 pe-12 text-[15px] outline-none transition-colors focus:border-ink"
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
            <button type="button" onClick={() => { setError(""); setMode("forgot"); }} className="-mt-1 justify-self-end text-[13px] font-medium text-muted underline-offset-4 hover:text-ink hover:underline">
              {t("Forgot password?")}
            </button>
            {error && <p role="alert" className="rounded-xl bg-accent-soft px-4 py-3 text-[14px] text-accent dark:text-[#F0454B]">{t(error)}</p>}
            <button
              type="submit" disabled={busy}
              className="mt-2 flex h-12 items-center justify-center gap-2 rounded-xl bg-accent text-[15px] font-semibold text-accent-ink transition-colors hover:bg-[#BD1E24] disabled:opacity-60"
            >
              {busy ? t("Signing in…") : <>{t("Sign in")}<ArrowRight size={18} className="rtl:-scale-x-100" /></>}
            </button>
          </form>
            </>
          ) : (
            <>
          <h1 className="text-[32px] font-bold leading-tight tracking-[-0.03em]">{t("Reset password")}</h1>
          {mode === "sent" ? (
            <>
              <p className="mt-2 text-[15px] text-muted">
                {t("If {x} has an account, a reset link is on its way. Open the email and follow the link to set a new password.", { x: email.trim() })}
              </p>
              <button type="button" onClick={() => setMode("sign-in")} className="mt-8 h-12 w-full rounded-xl bg-ink text-[15px] font-semibold text-bg">
                {t("Back to sign in")}
              </button>
            </>
          ) : (
            <>
              <p className="mt-2 text-[15px] text-muted">{t("Enter your account email and we'll send you a link to set a new password.")}</p>
              <form onSubmit={onForgot} noValidate className="mt-8 grid gap-4">
                <label className="grid gap-1.5">
                  <span className="text-[13px] font-medium">{t("Email")}</span>
                  <input
                    type="email" dir="ltr" autoComplete="email" required value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="h-12 rounded-xl border border-line-strong bg-panel px-4 text-[15px] outline-none transition-colors focus:border-ink"
                  />
                </label>
                {error && <p role="alert" className="rounded-xl bg-accent-soft px-4 py-3 text-[14px] text-accent dark:text-[#F0454B]">{t(error)}</p>}
                <button
                  type="submit" disabled={busy}
                  className="mt-2 flex h-12 items-center justify-center gap-2 rounded-xl bg-accent text-[15px] font-semibold text-accent-ink transition-colors hover:bg-[#BD1E24] disabled:opacity-60"
                >
                  {busy ? t("Sending…") : <>{t("Send reset link")}<ArrowRight size={18} className="rtl:-scale-x-100" /></>}
                </button>
                <button type="button" onClick={() => { setError(""); setMode("sign-in"); }} className="text-[13px] font-medium text-muted hover:text-ink">
                  {t("Back to sign in")}
                </button>
              </form>
            </>
          )}
            </>
          )}
          <p className="mt-6 text-[13px] text-faint">{t("Accounts are created by the studio owner. New sign-ups are closed.")}</p>
        </div>
      </section>
    </div>
  );
}
