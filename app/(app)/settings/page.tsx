"use client";

import { useCallback, useEffect, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useAuth, type Role } from "@/components/admin/auth";
import { Shell } from "@/components/admin/Shell";
import { Button, Card, Field, inputCls, useToast } from "@/components/admin/ui";

type Person = { id: string; email: string | null; full_name: string | null; role: Role; created_at: string | null };
const ROLES: { key: Role; label: string; hint: string }[] = [
  { key: "owner", label: "Owner", hint: "Full control" },
  { key: "designer", label: "Designer", hint: "Drafts projects, uploads media" },
  { key: "finance", label: "Finance", hint: "Invoices (coming later)" },
  { key: "pending", label: "No access", hint: "Signed up, not approved" },
];

export default function SettingsPage() {
  const supabase = createClient();
  const toast = useToast();
  const { profile, session } = useAuth();
  const isOwner = profile?.role === "owner";
  const [name, setName] = useState("");
  const [savingName, setSavingName] = useState(false);
  const [pw, setPw] = useState({ next: "", again: "" });
  const [showPw, setShowPw] = useState(false);
  const [pwErr, setPwErr] = useState("");
  const [savingPw, setSavingPw] = useState(false);
  const [people, setPeople] = useState<Person[] | null>(null);

  useEffect(() => { setName(profile?.full_name ?? ""); }, [profile]);

  const loadPeople = useCallback(async () => {
    const { data, error } = await supabase.from("profiles").select("id,email,full_name,role,created_at").order("created_at", { ascending: true });
    if (error) { toast("error", error.message); setPeople([]); return; }
    setPeople((data as Person[]) ?? []);
  }, [supabase, toast]);
  useEffect(() => { if (isOwner) loadPeople(); }, [isOwner, loadPeople]);

  async function saveName(e: React.FormEvent) {
    e.preventDefault();
    if (!session) return;
    setSavingName(true);
    const { error } = await supabase.from("profiles").update({ full_name: name.trim() || null }).eq("id", session.user.id);
    setSavingName(false);
    if (error) toast("error", error.message); else toast("ok", "Name saved. It shows after you reload.");
  }

  async function savePassword(e: React.FormEvent) {
    e.preventDefault();
    setPwErr("");
    if (pw.next.length < 8) return setPwErr("Use at least 8 characters.");
    if (pw.next !== pw.again) return setPwErr("The two passwords don't match.");
    setSavingPw(true);
    const { error } = await supabase.auth.updateUser({ password: pw.next });
    setSavingPw(false);
    if (error) return setPwErr(error.message);
    setPw({ next: "", again: "" });
    toast("ok", "Password changed.");
  }

  async function changeRole(p: Person, role: Role) {
    const { error } = await supabase.from("profiles").update({ role }).eq("id", p.id);
    if (error) { toast("error", error.message); return; }
    setPeople((xs) => (xs || []).map((x) => (x.id === p.id ? { ...x, role } : x)));
    toast("ok", `${p.email ?? "User"} is now ${ROLES.find((r) => r.key === role)?.label}.`);
  }

  const inp = inputCls + " h-11";
  return (
    <Shell title="Settings">
      <div className="mx-auto grid min-w-0 max-w-[900px] grid-cols-[minmax(0,1fr)] gap-5">
        <Card title="Your profile">
          <form onSubmit={saveName} className="grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
            <div className="grid gap-4">
              <Field label="Email"><input value={profile?.email ?? ""} readOnly className={inp + " bg-panel-2 text-muted"} /></Field>
              <Field label="Display name"><input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} className={inp} /></Field>
            </div>
            <Button type="submit" variant="dark" disabled={savingName}>{savingName ? "Saving…" : "Save name"}</Button>
          </form>
        </Card>

        <Card title="Change password" description="Use a long password you don't use anywhere else.">
          <form onSubmit={savePassword} noValidate className="grid max-w-md gap-4">
            <Field label="New password">
              <span className="relative">
                <input type={showPw ? "text" : "password"} autoComplete="new-password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} className={inp + " pr-12"} />
                <button type="button" onClick={() => setShowPw((v) => !v)} aria-label={showPw ? "Hide password" : "Show password"} className="absolute right-1 top-1 grid h-9 w-9 place-items-center rounded-lg text-muted hover:text-ink">{showPw ? <EyeOff size={18} /> : <Eye size={18} />}</button>
              </span>
            </Field>
            <Field label="Repeat new password"><input type={showPw ? "text" : "password"} autoComplete="new-password" value={pw.again} onChange={(e) => setPw({ ...pw, again: e.target.value })} className={inp} /></Field>
            {pwErr && <p role="alert" className="rounded-xl bg-accent-soft px-4 py-3 text-[14px] text-accent dark:text-[#F0454B]">{pwErr}</p>}
            <div><Button type="submit" variant="dark" disabled={savingPw || !pw.next}>{savingPw ? "Saving…" : "Change password"}</Button></div>
          </form>
        </Card>

        {isOwner && (
          <Card title="Team and access" description="New accounts can't see anything until you give them a role. Sign-ups are closed, so accounts are created in Supabase Authentication.">
            {!people ? <div className="h-24 animate-pulse rounded-2xl bg-panel-2" /> : (
              <ul className="divide-y divide-line">
                {people.map((p) => {
                  const me = p.id === session?.user.id;
                  return (
                    <li key={p.id} className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0">
                        <p className="truncate text-[15px] font-medium">{p.full_name || p.email}{me && <span className="ml-2 rounded-md border border-line px-1.5 py-0.5 text-[11px] font-semibold text-muted">You</span>}</p>
                        {p.full_name && <p className="truncate text-[13px] text-muted">{p.email}</p>}
                      </div>
                      <label className="shrink-0">
                        <span className="sr-only">Role for {p.email}</span>
                        <select value={p.role} disabled={me} onChange={(e) => changeRole(p, e.target.value as Role)} className={inputCls + " h-10 min-w-[200px] disabled:opacity-60"} title={me ? "You can't change your own role" : undefined}>
                          {ROLES.map((r) => <option key={r.key} value={r.key}>{r.label} - {r.hint}</option>)}
                        </select>
                      </label>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        )}
      </div>
    </Shell>
  );
}
