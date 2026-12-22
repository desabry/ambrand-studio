"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import { listMembers } from "@/lib/clientProjects";
import { getDocSettings, getLetterhead } from "@/lib/documents/client";
import { forget, start } from "@/lib/offline/engine";
import { BASE } from "@/lib/site";

export type Role = "owner" | "finance" | "designer" | "pending";
export type Profile = { id: string; email: string | null; full_name: string | null; role: Role; avatar_url?: string | null };
type Status = "loading" | "signed-out" | "no-access" | "ready";

const STAFF: Role[] = ["owner", "designer", "finance"];

type AuthValue = {
  status: Status;
  session: Session | null;
  profile: Profile | null;
  signOut: () => Promise<void>;
  setAvatar: (url: string | null) => void;
};

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const supabase = createClient();
  const [status, setStatus] = useState<Status>("loading");
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);

  const load = useCallback(
    async (s: Session | null) => {
      setSession(s);
      if (!s) {
        setProfile(null);
        setStatus("signed-out");
        return;
      }
      const { data, error } = await supabase
        .from("profiles")
        .select("id, email, full_name, role, avatar_url")
        .eq("id", s.user.id)
        .maybeSingle();
      if (error || !data || !STAFF.includes(data.role as Role)) {
        setProfile((data as Profile) ?? null);
        setStatus("no-access");
        return;
      }
      setProfile(data as Profile);
      setStatus("ready");
    },
    [supabase]
  );

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => load(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      if (event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "USER_UPDATED") load(s);
      else setSession(s);
    });
    return () => sub.subscription.unsubscribe();
  }, [supabase, load]);

  // The dashboard's files are kept on the device, so it opens without a connection.
  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) navigator.serviceWorker.register(BASE + "/sw.js", { scope: BASE + "/", updateViaCache: "none" }).catch(() => {});
  }, []);

  const role = profile?.role;
  useEffect(() => {
    if (status === "ready" && (role === "owner" || role === "finance")) return start(() => Promise.all([getDocSettings(), getLetterhead(), listMembers()]));
  }, [status, role]);

  const signOut = useCallback(async () => {
    await forget();
    await supabase.auth.signOut();
  }, [supabase]);

  const setAvatar = useCallback((url: string | null) => {
    setProfile((p) => (p ? { ...p, avatar_url: url } : p));
  }, []);

  const value = useMemo(() => ({ status, session, profile, signOut, setAvatar }), [status, session, profile, signOut, setAvatar]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
