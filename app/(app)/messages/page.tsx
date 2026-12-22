"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Inbox, Mail, Phone, ArrowLeft, Archive, ArchiveRestore, Trash2, CheckCheck, Reply, Search } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/components/admin/auth";
import { Shell } from "@/components/admin/Shell";
import { Button, ConfirmDialog, Empty, inputCls, useToast } from "@/components/admin/ui";

type Status = "new" | "read" | "replied" | "archived";
type Msg = { id: string; name: string; email: string; phone: string | null; subject: string | null; message: string; status: Status; created_at: string; read_at: string | null };

const TABS: { key: "inbox" | Status; label: string }[] = [
  { key: "inbox", label: "Inbox" },
  { key: "new", label: "New" },
  { key: "replied", label: "Replied" },
  { key: "archived", label: "Archived" },
];

function when(iso: string) {
  const d = new Date(iso);
  const today = new Date();
  const same = d.toDateString() === today.toDateString();
  return same
    ? d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })
    : d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: d.getFullYear() === today.getFullYear() ? undefined : "numeric" });
}

export default function MessagesPage() {
  const supabase = createClient();
  const toast = useToast();
  const { profile } = useAuth();
  const isOwner = profile?.role === "owner";
  const [rows, setRows] = useState<Msg[] | null>(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<(typeof TABS)[number]["key"]>("inbox");
  const [q, setQ] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<Msg | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const { data, error } = await supabase.from("messages").select("id,name,email,phone,subject,message,status,created_at,read_at").order("created_at", { ascending: false }).limit(500);
    if (error) { setError(error.message); setRows([]); return; }
    setRows((data as Msg[]) ?? []);
  }, [supabase]);

  useEffect(() => { if (isOwner) load(); else setRows([]); }, [isOwner, load]);

  const counts = useMemo(() => {
    const c = { inbox: 0, new: 0, read: 0, replied: 0, archived: 0 };
    (rows || []).forEach((m) => { c[m.status]++; if (m.status !== "archived") c.inbox++; });
    return c;
  }, [rows]);

  const shown = useMemo(() => {
    const term = q.trim().toLowerCase();
    return (rows || []).filter((m) =>
      (tab === "inbox" ? m.status !== "archived" : m.status === tab) &&
      (!term || [m.name, m.email, m.subject, m.message].some((v) => String(v || "").toLowerCase().includes(term)))
    );
  }, [rows, tab, q]);

  const open = (rows || []).find((m) => m.id === openId) || null;

  async function setStatus(m: Msg, status: Status, quiet = false) {
    const patch: Partial<Msg> = { status };
    if (status === "read" && !m.read_at) patch.read_at = new Date().toISOString();
    const { error } = await supabase.from("messages").update(patch).eq("id", m.id);
    if (error) { toast("error", error.message); return; }
    setRows((xs) => (xs || []).map((x) => (x.id === m.id ? { ...x, ...patch } : x)));
    if (!quiet) toast("ok", status === "archived" ? "Archived." : status === "replied" ? "Marked as replied." : status === "read" ? "Marked as read." : "Moved back to inbox.");
  }

  function select(m: Msg) {
    setOpenId(m.id);
    if (m.status === "new") setStatus(m, "read", true);
  }

  async function confirmDelete() {
    if (!toDelete) return;
    setBusy(true);
    const { error } = await supabase.from("messages").delete().eq("id", toDelete.id);
    setBusy(false);
    if (error) { toast("error", error.message); return; }
    setRows((xs) => (xs || []).filter((x) => x.id !== toDelete.id));
    if (openId === toDelete.id) setOpenId(null);
    setToDelete(null);
    toast("ok", "Message deleted.");
  }

  if (profile && !isOwner) {
    return (
      <Shell title="Messages">
        <div className="mx-auto max-w-md rounded-3xl border border-line bg-panel p-8 text-center text-[15px] text-muted">Messages from the contact form are visible to the studio owner only.</div>
      </Shell>
    );
  }

  const mailto = (m: Msg) => `mailto:${m.email}?subject=${encodeURIComponent("Re: " + (m.subject || "Your message to Ambrand Studio"))}`;

  return (
    <Shell title="Messages" actions={counts.new > 0 ? <span className="rounded-full bg-accent px-2.5 py-1 text-[12px] font-semibold text-accent-ink">{counts.new} new</span> : undefined}>
      <div className="mx-auto grid max-w-[1200px] grid-cols-[minmax(0,1fr)] gap-4">
        <div className="flex min-w-0 flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div role="tablist" aria-label="Filter messages" className="flex min-w-0 max-w-full gap-1 overflow-x-auto rounded-xl border border-line bg-panel p-1">
            {TABS.map((t) => (
              <button key={t.key} role="tab" type="button" aria-selected={tab === t.key} onClick={() => setTab(t.key)}
                className={"h-8 shrink-0 rounded-lg px-3 text-[13px] font-medium transition-colors " + (tab === t.key ? "bg-ink text-bg" : "text-muted hover:text-ink")}>
                {t.label} <span className="ml-1 opacity-60">{counts[t.key]}</span>
              </button>
            ))}
          </div>
          <label className="relative md:w-72">
            <span className="sr-only">Search messages</span>
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, email or text" className={inputCls + " h-10 pl-9"} />
          </label>
        </div>

        {error && <p role="alert" className="rounded-xl bg-accent-soft px-4 py-3 text-[14px] text-accent">{error}</p>}

        {!rows ? (
          <div className="grid gap-3" aria-busy="true">{[0, 1, 2].map((i) => <div key={i} className="h-20 animate-pulse rounded-3xl bg-panel" />)}</div>
        ) : rows.length === 0 ? (
          <Empty icon={<Inbox size={22} />} title="No messages yet" body="When someone sends the contact form on your site, it shows up here." />
        ) : (
          <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
            <ul className={"min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-2 " + (open ? "hidden lg:grid" : "grid")}>
              {shown.length === 0 && <li className="rounded-3xl border border-line bg-panel px-6 py-10 text-center text-[14px] text-muted">Nothing here.</li>}
              {shown.map((m) => (
                <li key={m.id}>
                  <button type="button" onClick={() => select(m)} aria-current={openId === m.id}
                    className={"block w-full min-w-0 rounded-2xl border bg-panel p-4 text-left transition-colors " + (openId === m.id ? "border-ink" : "border-line hover:border-line-strong")}>
                    <div className="flex items-center gap-2">
                      {m.status === "new" && <span className="h-2 w-2 shrink-0 rounded-full bg-accent" aria-label="New" />}
                      <span className={"min-w-0 flex-1 truncate text-[15px] " + (m.status === "new" ? "font-bold" : "font-medium")}>{m.name}</span>
                      <span className="shrink-0 text-[12px] text-faint">{when(m.created_at)}</span>
                    </div>
                    <p className="mt-0.5 truncate text-[13px] font-medium">{m.subject || "(no subject)"}</p>
                    <p className="mt-0.5 truncate text-[13px] text-muted">{m.message}</p>
                  </button>
                </li>
              ))}
            </ul>

            {open ? (
              <article className="min-w-0 rounded-3xl border border-line bg-panel p-5 sm:p-6">
                <button type="button" onClick={() => setOpenId(null)} className="mb-3 inline-flex items-center gap-1.5 text-[13px] font-medium text-muted hover:text-ink lg:hidden"><ArrowLeft size={15} /> Back</button>
                <h2 className="break-words text-[20px] font-semibold tracking-[-0.01em]">{open.subject || "(no subject)"}</h2>
                <dl className="mt-4 grid gap-2 text-[14px]">
                  <div className="flex gap-2"><dt className="w-16 shrink-0 text-muted">From</dt><dd className="min-w-0 break-words font-medium">{open.name}</dd></div>
                  <div className="flex gap-2"><dt className="w-16 shrink-0 text-muted">Email</dt><dd className="min-w-0 break-all"><a className="inline-flex items-center gap-1.5 underline-offset-4 hover:underline" href={`mailto:${open.email}`}><Mail size={14} />{open.email}</a></dd></div>
                  {open.phone && <div className="flex gap-2"><dt className="w-16 shrink-0 text-muted">Phone</dt><dd><a className="inline-flex items-center gap-1.5 underline-offset-4 hover:underline" href={`tel:${open.phone}`}><Phone size={14} />{open.phone}</a></dd></div>}
                  <div className="flex gap-2"><dt className="w-16 shrink-0 text-muted">Sent</dt><dd>{new Date(open.created_at).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}</dd></div>
                </dl>
                <p dir="auto" className="mt-5 whitespace-pre-wrap break-words rounded-2xl bg-panel-2 p-4 text-[15px] leading-relaxed">{open.message}</p>
                <div className="mt-5 flex flex-wrap gap-2">
                  <a href={mailto(open)} onClick={() => open.status !== "replied" && setStatus(open, "replied", true)} className="inline-flex h-11 items-center gap-2 rounded-xl bg-accent px-4 text-[14px] font-semibold text-accent-ink hover:bg-[#BD1E24]"><Reply size={16} /> Reply by email</a>
                  {open.status !== "replied" && <Button onClick={() => setStatus(open, "replied")}><CheckCheck size={16} /> Mark replied</Button>}
                  {open.status === "archived"
                    ? <Button onClick={() => setStatus(open, "read")}><ArchiveRestore size={16} /> Move to inbox</Button>
                    : <Button onClick={() => setStatus(open, "archived")}><Archive size={16} /> Archive</Button>}
                  <Button variant="ghost" onClick={() => setToDelete(open)} className="ml-auto text-accent"><Trash2 size={16} /> Delete</Button>
                </div>
              </article>
            ) : (
              <div className="hidden place-items-center rounded-3xl border border-dashed border-line-strong p-10 text-[14px] text-muted lg:grid">Select a message to read it.</div>
            )}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={!!toDelete} title="Delete this message?"
        body={<>The message from {toDelete?.name} will be removed for good. Archive it instead if you may need it later.</>}
        confirmLabel="Delete message" busy={busy} onConfirm={confirmDelete} onCancel={() => setToDelete(null)}
      />
    </Shell>
  );
}
