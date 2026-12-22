"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/admin/auth";
import { useI18n } from "@/components/admin/i18n";
import { Mark } from "@/components/admin/Mark";

export default function ProtectedLayout({ children }: { children: React.ReactNode }) {
  const { t } = useI18n();
  const { status, profile, signOut } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (status === "signed-out") router.replace("/login/");
  }, [status, router]);

  if (status === "ready") return <>{children}</>;

  if (status === "no-access") {
    return (
      <div className="grid min-h-screen place-items-center px-6">
        <div className="w-full max-w-sm rounded-3xl border border-line bg-panel p-8 text-center">
          <div className="mx-auto mb-5 w-fit"><Mark size={40} /></div>
          <h1 className="text-[20px] font-semibold">{t("No dashboard access yet")}</h1>
          <p className="mt-2 text-[14px] text-muted">
            {profile?.email && <bdi className="block font-medium text-ink">{profile.email}</bdi>}
            {t("You are signed in, but the studio owner hasn't given this account a role. Ask the owner to grant access.")}
          </p>
          <button type="button" onClick={signOut} className="mt-6 h-11 w-full rounded-xl bg-ink text-[14px] font-semibold text-bg">{t("Sign out")}</button>
        </div>
      </div>
    );
  }

  return (
    <div className="grid min-h-screen place-items-center" role="status" aria-live="polite">
      <span className="sr-only">{t("Checking your session")}</span>
      <div className="h-6 w-6 animate-spin rounded-full border-2 border-line-strong border-t-ink" />
    </div>
  );
}
