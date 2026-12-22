"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Inbox, ArrowLeft, Archive, ArchiveRestore, Trash2, CheckCheck, Reply, UserPlus } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/components/admin/auth";
import { useI18n } from "@/components/admin/i18n";
import { addDays, today } from "@/lib/documents/form";
import { MESSAGES_CHANGED, Shell } from "@/components/admin/Shell";
import { Button, ConfirmDialog, Empty, SearchBox, Segmented, useToast } from "@/components/admin/ui";

type Status = "new" | "read" | "replied" | "archived";
type Msg = { id: string; name: string; email: string; phone: string | null; subject: string | null; message: string; status: Status; created_at: string; read_at: string | null };

const TABS: { key: "inbox" | Status; label: string }[] = [
  { key: "inbox", label: "Inbox" },
  { key: "new", label: "New" },
  { key: "replied", label: "Replied" },
  { key: "archived", label: "Archived" },
];

function when(iso: string, locale: string) {
  const d = new Date(iso);
  const today = new Date();
  const same = d.toDateString() === today.toDateString();
  return same
    ? d.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" })
    : d.toLocaleDateString(locale, { day: "numeric", month: "short", year: d.getFullYear() === today.getFullYear() ? undefined : "numeric" });
}

export default function MessagesPage() {
  const supabase = createClient();
  const toast = useToast();
  const { t, locale } = useI18n();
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
    window.dispatchEvent(new Event(MESSAGES_CHANGED));
    if (!quiet) toast("ok", t(status === "archived" ? "Archived." : status === "replied" ? "Marked as replied." : m.status === "archived" ? "Moved back to inbox." : "Marked as read."));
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
    window.dispatchEvent(new Event(MESSAGES_CHANGED));
    toast("ok", t("Message deleted."));
  }

  if (profile && !isOwner) {
    return (
      <Shell title={t("Messages")}>
        <div className="mx-auto max-w-md rounded-3xl border border-line bg-panel p-8 text-center text-[15px] text-muted">{t("Messages from the contact form are visible to the studio owner only.")}</div>
      </Shell>
    );
  }

  /** The message becomes a lead with a follow-up date. The database allows one lead per message. */
  async function follow(m: Msg) {
    setBusy(true);
    const { error } = await supabase.from("leads").insert({ name: m.name.trim().slice(0, 160), email: m.email.slice(0, 160), phone: m.phone, source: "website", need: [m.subject, m.message].filter(Boolean).join("\n").slice(0, 4000), follow_on: addDays(today(), 2), message_id: m.id }).select("id").single();
    setBusy(false);
    if (error && error.code !== "23505") { toast("error", error.message); return; }
    toast("ok", t(error ? "This message is already in your leads." : "Added to your leads, with a follow-up in two days."));
  }

  const mailto = (m: Msg) => `mailto:${m.email}?subject=${encodeURIComponent("Re: " + (m.subject || "Your message to Ambrand Studio"))}`;

  const act = "inline-flex h-10 items-center gap-2 rounded-xl px-3 text-[14px] font-semibold text-muted transition-colors hover:bg-panel-2 hover:text-ink";
  const initial = (n: string) => n.trim().slice(0, 1).toUpperCase() || "?";

  return (
    <Shell title={t("Messages")}>
      <div className="mx-auto grid max-w-[1320px] grid-cols-[minmax(0,1fr)] gap-4">
        <div className={"min-w-0 flex-col gap-3 md:flex md:flex-row md:items-center md:justify-between " + (open ? "hidden" : "flex")}>
          <Segmented label={t("Filter messages")} value={tab} onChange={setTab} options={TABS.map((x) => ({ value: x.key, label: t(x.label), count: counts[x.key] }))} />
          <SearchBox label={t("Search messages")} placeholder={t("Search name, email or text")} value={q} onChange={setQ} className="md:w-80" />
        </div>

        {error && <p role="alert" className="rounded-xl bg-accent-soft px-4 py-3 text-[14px] text-danger">{error}</p>}

        {!rows ? (
          <div className="grid gap-3 rounded-3xl border border-line bg-panel p-4" aria-busy="true">{[0, 1, 2, 3].map((i) => <div key={i} className="h-16 animate-pulse rounded-xl bg-panel-2" />)}</div>
        ) : rows.length === 0 ? (
          <Empty icon={<Inbox size={22} />} title={t("No messages yet")} body={t("When someone sends the contact form on your site, it shows up here.")} />
        ) : (
          <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] overflow-hidden rounded-3xl border border-line bg-panel lg:h-[calc(100vh-13rem)] lg:min-h-[460px] lg:grid-cols-[minmax(0,372px)_minmax(0,1fr)]">
            <ul className={"min-w-0 divide-y divide-line overflow-y-auto lg:block lg:border-e lg:border-line " + (open ? "hidden" : "block")}>
              {shown.length === 0 && <li className="px-6 py-12 text-center text-[15px] text-muted">{t("Nothing here.")}</li>}
              {shown.map((m) => {
                const isNew = m.status === "new";
                const on = openId === m.id;
                return (
                  <li key={m.id}>
                    <button type="button" onClick={() => select(m)} aria-current={on || undefined}
                      className={"relative block w-full min-w-0 px-5 py-4 text-start transition-colors focus-visible:-outline-offset-2 " + (on ? "bg-panel-2" : "hover:bg-panel-2/60")}>
                      {(isNew || on) && <span className={"absolute inset-y-0 start-0 w-1 " + (isNew ? "bg-accent" : "bg-ink")} aria-hidden="true" />}
                      <span className="flex items-baseline gap-2">
                        <span className={"bidi min-w-0 flex-1 truncate text-[15px] " + (isNew ? "font-black" : "font-semibold")}>{m.name}</span>
                        {isNew && <span className="text-[13px] font-bold text-danger">{t("New")}</span>}
                        <span className="shrink-0 text-[13px] text-faint">{when(m.created_at, locale)}</span>
                      </span>
                      <span className={"bidi mt-1 block truncate text-[14px] " + (isNew ? "font-bold" : "")}>{m.subject || t("(no subject)")}</span>
                      <span className="bidi mt-0.5 block truncate text-[14px] text-muted">{m.message}</span>
                    </button>
                  </li>
                );
              })}
            </ul>

            {open ? (
              <article className="flex min-w-0 flex-col overflow-y-auto">
                <div className="flex flex-wrap items-center gap-1 border-b border-line px-3 py-2 sm:px-5">
                  <button type="button" onClick={() => setOpenId(null)} aria-label={t("Back to messages")} className={act + " lg:hidden"}><ArrowLeft size={18} className="rtl:-scale-x-100" /></button>
                  {open.status !== "replied" && <button type="button" className={act} onClick={() => setStatus(open, "replied")}><CheckCheck size={17} aria-hidden="true" />{t("Mark replied")}</button>}
                  <button type="button" className={act} disabled={busy} onClick={() => follow(open)}><UserPlus size={17} aria-hidden="true" />{t("Add to leads")}</button>
                  {open.status === "archived"
                    ? <button type="button" className={act} onClick={() => setStatus(open, "read")}><ArchiveRestore size={17} aria-hidden="true" />{t("Move to inbox")}</button>
                    : <button type="button" className={act} onClick={() => setStatus(open, "archived")}><Archive size={17} aria-hidden="true" />{t("Archive")}</button>}
                  <button type="button" className={act + " ms-auto hover:!text-danger"} onClick={() => setToDelete(open)}><Trash2 size={17} aria-hidden="true" /><span className="max-sm:sr-only">{t("Delete")}</span></button>
                </div>
                <div className="flex-1 px-5 py-6 sm:px-8">
                  <h2 className="bidi break-words text-[24px] font-black leading-tight tracking-[-0.01em] sm:text-[28px]">{open.subject || t("(no subject)")}</h2>
                  <div className="mt-5 flex items-start gap-3">
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-ink text-[17px] font-bold text-bg" aria-hidden="true">{initial(open.name)}</span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[15px] font-bold"><bdi>{open.name}</bdi></p>
                      <p className="mt-0.5 flex flex-wrap gap-x-4 gap-y-1 text-[14px] text-muted">
                        <a className="break-all underline decoration-line-strong underline-offset-4 hover:text-ink" href={`mailto:${open.email}`} aria-label={`${t("Email")}: ${open.email}`}><bdi>{open.email}</bdi></a>
                        {open.phone && <a className="underline decoration-line-strong underline-offset-4 hover:text-ink" href={`tel:${open.phone}`} aria-label={`${t("Phone")}: ${open.phone}`}><bdi>{open.phone}</bdi></a>}
                      </p>
                    </div>
                    <time dateTime={open.created_at} className="hidden shrink-0 text-[13px] text-faint sm:block">{new Date(open.created_at).toLocaleString(locale, { dateStyle: "medium", timeStyle: "short" })}</time>
                  </div>
                  <p className="bidi mt-7 max-w-[68ch] whitespace-pre-wrap break-words text-[16px] leading-[1.75]">{open.message}</p>
                </div>
                <div className="border-t border-line px-5 py-4 sm:px-8">
                  <a href={mailto(open)} onClick={() => open.status !== "replied" && setStatus(open, "replied", true)} className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-accent px-6 text-[15px] font-bold text-accent-ink transition-colors hover:bg-[#BD1E24] sm:w-auto"><Reply size={18} className="rtl:-scale-x-100" aria-hidden="true" />{t("Reply by email")}</a>
                </div>
              </article>
            ) : (
              <div className="hidden place-content-center justify-items-center gap-1 p-10 text-center lg:grid">
                <p className="text-[17px] font-bold">{t("Select a message to read it")}</p>
                <p className="text-[14px] text-muted">{t("Opening a new message marks it as read.")}</p>
              </div>
            )}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={!!toDelete} title={t("Delete this message?")}
        body={t("The message from {x} will be removed for good. Archive it instead if you may need it later.", { x: toDelete?.name ?? "" })}
        confirmLabel={t("Delete message")} busy={busy} onConfirm={confirmDelete} onCancel={() => setToDelete(null)}
      />
    </Shell>
  );
}
