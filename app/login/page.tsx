"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, ArrowRight } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/components/admin/auth";
import { Wordmark } from "@/components/admin/Mark";
import { ThemeToggle } from "@/components/admin/ThemeToggle";

export default function LoginPage() {
  const supabase = createClient();
  const router = useRouter();
  const { status } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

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

  return (
    <div className="grid min-h-screen lg:grid-cols-[1fr_minmax(420px,520px)]">
      <section className="relative hidden overflow-hidden bg-accent p-10 text-white lg:flex lg:flex-col lg:justify-between">
        <p className="text-[14px] font-medium uppercase">(Studio admin)</p>
        <p className="select-none text-[8.6vw] font-black uppercase leading-[0.8] tracking-[-0.05em]" aria-hidden="true">
          AMBRAND<sup className="text-[0.4em] align-[0.9em] font-bold tracking-normal">®</sup>
        </p>
      </section>

      <section className="flex flex-col px-6 py-6 sm:px-10">
        <div className="flex items-center justify-between">
          <Wordmark />
          <ThemeToggle />
        </div>
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-12">
          <h1 className="text-[32px] font-bold leading-tight tracking-[-0.03em]">Sign in</h1>
          <p className="mt-2 text-[15px] text-muted">Manage projects, pages and messages for ambrandstudio.</p>

          <form onSubmit={onSubmit} noValidate className="mt-8 grid gap-4">
            <label className="grid gap-1.5">
              <span className="text-[13px] font-medium">Email</span>
              <input
                type="email" autoComplete="email" required value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="h-12 rounded-xl border border-line-strong bg-panel px-4 text-[15px] outline-none transition-colors focus:border-ink"
              />
            </label>
            <label className="grid gap-1.5">
              <span className="text-[13px] font-medium">Password</span>
              <span className="relative">
                <input
                  type={show ? "text" : "password"} autoComplete="current-password" required value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="h-12 w-full rounded-xl border border-line-strong bg-panel px-4 pr-12 text-[15px] outline-none transition-colors focus:border-ink"
                />
                <button
                  type="button" onClick={() => setShow((v) => !v)}
                  aria-label={show ? "Hide password" : "Show password"}
                  className="absolute right-1 top-1 grid h-10 w-10 place-items-center rounded-lg text-muted hover:text-ink"
                >
                  {show ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </span>
            </label>
            {error && <p role="alert" className="rounded-xl bg-accent-soft px-4 py-3 text-[14px] text-accent dark:text-[#F0454B]">{error}</p>}
            <button
              type="submit" disabled={busy}
              className="mt-2 flex h-12 items-center justify-center gap-2 rounded-xl bg-accent text-[15px] font-semibold text-accent-ink transition-colors hover:bg-[#BD1E24] disabled:opacity-60"
            >
              {busy ? "Signing in…" : <>Sign in <ArrowRight size={18} /></>}
            </button>
          </form>
          <p className="mt-6 text-[13px] text-faint">Accounts are created by the studio owner. New sign-ups are closed.</p>
        </div>
      </section>
    </div>
  );
}
