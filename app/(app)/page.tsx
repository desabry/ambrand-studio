"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowDownRight, ArrowUpRight, Plus, RefreshCw } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/components/admin/auth";
import { useI18n } from "@/components/admin/i18n";
import { Thumb } from "@/components/admin/MediaPicker";
import { Segmented, StatusPill } from "@/components/admin/ui";
import type { Status } from "@/lib/projects";
import { DesignerWork } from "@/components/admin/DesignerWork";
import { FollowUps } from "@/components/admin/FollowUps";
import { SalesPanel } from "@/components/documents/SalesPanel";
import { Shell } from "@/components/admin/Shell";
import { ViewsChart, type DayPoint } from "@/components/admin/ViewsChart";

type Overview = {
  days: number;
  views: number;
  visitors: number;
  views_prev: number;
  projects_total: number;
  projects_published: number;
  messages_new: number;
  messages_total: number;
  daily: DayPoint[];
  top_pages: { path: string; views: number }[];
};
type Activity = { id: number; action: string; entity: string; label: string | null; created_at: string };
type Message = { id: string; name: string; email: string; subject: string | null; status: string; created_at: string };
type Work = { id: string; title: string; title_ar: string | null; category: string | null; status: Status; cover_url: string | null };

const RANGES = [7, 30, 90] as const;
const nf = new Intl.NumberFormat("en-US");

const ACTION_TEXT: Record<string, string> = {
  "projects:insert": "Project created",
  "projects:update": "Project edited",
  "projects:delete": "Project deleted",
  "projects:published": "Project published",
  "projects:unpublished": "Project unpublished",
  "projects:status": "Project status changed",
  "messages:received": "New inquiry",
  "messages:read": "Inquiry marked read",
  "messages:replied": "Inquiry marked replied",
  "messages:archived": "Inquiry archived",
  "messages:delete": "Inquiry deleted",
  "profiles:role": "Role changed",
};

function Panel({ title, aside, children, className = "" }: { title: string; aside?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={"min-w-0 rounded-3xl border border-line bg-panel p-5 sm:p-6 " + className}>
      <div className="mb-5 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1"><h2 className="text-[17px] font-bold">{title}</h2>{aside}</div>
      {children}
    </section>
  );
}

/** A figure that doubles as the switch for what the chart shows. */
function Metric({ label, value, delta, note, on, onClick }: { label: string; value: string; delta?: number | null; note: string; on: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={on} className={"relative flex min-w-0 flex-1 flex-col items-start border-e border-line px-4 py-4 text-start transition-colors last:border-e-0 sm:px-6 sm:py-5 " + (on ? "bg-panel" : "bg-panel-2 hover:bg-panel")}>
      {on && <span className="absolute inset-x-0 top-0 h-[3px] bg-accent" aria-hidden="true" />}
      <span className={"block text-[14px] font-semibold " + (on ? "text-ink" : "text-muted")}>{label}</span>
      <span className="mt-1.5 block text-[32px] font-black leading-none tracking-[-0.02em] sm:text-[40px]">{value}</span>
      <span className="mt-2 flex flex-wrap items-center gap-x-1.5 text-[13px] text-muted">
        {delta != null && (
          <span className={"inline-flex items-center gap-0.5 font-bold " + (delta >= 0 ? "text-good" : "text-danger")}>
            {delta >= 0 ? <ArrowUpRight size={15} aria-hidden="true" /> : <ArrowDownRight size={15} aria-hidden="true" />}<bdi>{delta >= 0 ? "+" : "−"}{Math.abs(delta)}%</bdi>
          </span>
        )}
        {note}
      </span>
    </button>
  );
}

export default function OverviewPage() {
  const supabase = createClient();
  const { profile } = useAuth();
  const { t, lang, locale } = useI18n();
  const isOwner = profile?.role === "owner";
  const [days, setDays] = useState<(typeof RANGES)[number]>(30);
  const [metric, setMetric] = useState<"views" | "visitors">("views");
  const [data, setData] = useState<Overview | null>(null);
  const [activity, setActivity] = useState<Activity[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [work, setWork] = useState<Work[] | null>(null);
  const [refreshes, setRefreshes] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [greeting, setGreeting] = useState("Good morning, {name}");

  useEffect(() => {
    const h = new Date().getHours();
    setGreeting(h < 12 ? "Good morning, {name}" : h < 17 ? "Good afternoon, {name}" : "Good evening, {name}");
  }, []);

  const load = useCallback(async () => {
    if (!isOwner) { setLoading(false); return; }
    setLoading(true);
    setError(false);
    const [ov, act, msg, prj] = await Promise.all([
      supabase.rpc("dashboard_overview", { p_days: days }),
      supabase.from("activity_log").select("id, action, entity, label, created_at").order("created_at", { ascending: false }).limit(6),
      supabase.from("messages").select("id, name, email, subject, status, created_at").order("created_at", { ascending: false }).limit(5),
      supabase.from("projects").select("id, title, title_ar, category, status, cover_url").order("updated_at", { ascending: false }).limit(4),
    ]);
    if (ov.error) setError(true);
    else setData(ov.data as Overview);
    if (!act.error) setActivity((act.data as Activity[]) || []);
    if (!msg.error) setMessages((msg.data as Message[]) || []);
    setWork(prj.error ? [] : ((prj.data as Work[]) || []));
    setLoading(false);
  }, [supabase, days, isOwner]);

  useEffect(() => { load(); }, [load]);

  function timeAgo(iso: string) {
    const s = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
    if (s < 60) return t("just now");
    const m = Math.round(s / 60); if (m < 60) return t("{n} min ago", { n: m });
    const h = Math.round(m / 60); if (h < 24) return t("{n} h ago", { n: h });
    const d = Math.round(h / 24); if (d < 30) return t("{n} d ago", { n: d });
    return new Date(iso).toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" });
  }

  const delta = data && data.views_prev > 0 ? Math.round(((data.views - data.views_prev) / data.views_prev) * 100) : null;
  const waiting = messages.filter((m) => m.status === "new").slice(0, 3);
  const rangeLabel = (r: number) => (r === 7 ? t("7 days") : t("{n} days", { n: r }));

  if (profile?.role === "finance") return <Shell title={t("Overview")}><div className="mx-auto grid max-w-[1320px] grid-cols-[minmax(0,1fr)] gap-5"><FollowUps /><SalesPanel /></div></Shell>;
  if (profile?.role === "designer") return <Shell title={t("Overview")}><DesignerWork /></Shell>;
  if (!isOwner) {
    return (
      <Shell title={t("Overview")}>
        <Panel title={t("Overview")}><p className="max-w-[62ch] text-[15px] leading-relaxed text-muted">{t("The Overview shows traffic and inquiries, so it is open to the studio owner only. Use the menu to open your sections.")}</p></Panel>
      </Shell>
    );
  }

  const firstName = (profile?.full_name || "").trim().split(/\s+/)[0] || "Ambrand";

  return (
    <Shell title={t("Overview")}>
      <div className="mx-auto grid min-w-0 max-w-[1320px] grid-cols-[minmax(0,1fr)] gap-5">
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4 pb-1">
          <div>
            <p className="text-[28px] font-black leading-tight tracking-[-0.02em] sm:text-[36px]">{t(greeting, { name: firstName })}</p>
            <p className="mt-1 text-[15px] text-muted">{t("Here is what happened on the site in the last {n} days.", { n: days })}</p>
          </div>
          <div className="flex items-center gap-1">
            <Segmented label={t("Date range")} value={days} onChange={setDays} options={RANGES.map((r) => ({ value: r, label: rangeLabel(r) }))} />
            <button type="button" onClick={() => { load(); setRefreshes((n) => n + 1); }} aria-label={t("Refresh")} title={t("Refresh")} className="grid h-11 w-11 place-items-center rounded-xl text-muted hover:bg-panel hover:text-ink">
              <RefreshCw size={18} strokeWidth={1.9} className={loading ? "animate-spin" : ""} />
            </button>
          </div>
        </div>

        {error && <p role="alert" className="rounded-2xl bg-accent-soft px-4 py-3 text-[14px] text-danger">{t("Couldn't load the overview. Check your connection and try again.")}</p>}

        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-5 xl:grid-cols-[minmax(0,1fr)_348px]">
          <section aria-label={t("Website traffic")} className="min-w-0 overflow-hidden rounded-3xl border border-line bg-panel">
            <div className="flex border-b border-line">
              <Metric label={t("Page views")} value={data ? nf.format(data.views) : "–"} delta={delta} note={delta != null ? t("vs previous {n} days", { n: days }) : t("this period")} on={metric === "views"} onClick={() => setMetric("views")} />
              <Metric label={t("Visitors")} value={data ? nf.format(data.visitors) : "–"} note={t("unique per day")} on={metric === "visitors"} onClick={() => setMetric("visitors")} />
            </div>
            <div className="p-4 sm:p-6">
              {data ? (
                <>
                  {data.views === 0 && <p className="mb-4 rounded-2xl bg-panel-2 px-4 py-3 text-[14px] text-muted">{t("Visits are counted from 19 Dec 2026, once the updated site is live. The chart fills in as people visit.")}</p>}
                  <ViewsChart data={data.daily} dimmed={loading} metric={metric} />
                </>
              ) : <div className="h-[240px] animate-pulse rounded-2xl bg-panel-2" />}
            </div>
          </section>

          {/* The one loud block: brand red only while someone is waiting for an answer. */}
          <section className={"flex min-w-0 flex-col rounded-3xl p-5 sm:p-6 " + (data && data.messages_new > 0 ? "bg-accent text-accent-ink" : "border border-line bg-panel")}>
            {data && data.messages_new > 0 ? (
              <>
                <h2 className="text-[17px] font-bold">{t("New inquiries")}</h2>
                <p className="mt-2 flex items-end gap-3"><span className="text-[72px] font-black leading-[0.85] tracking-[-0.04em]">{nf.format(data.messages_new)}</span><span className="pb-0.5 text-[15px] font-semibold">{t("waiting for a reply")}</span></p>
                <ul className="mt-6 flex-1 divide-y divide-white/25 border-t border-white/25">
                  {waiting.map((m) => (
                    <li key={m.id} className="py-3">
                      <p className="flex items-baseline justify-between gap-3"><span className="bidi truncate text-[15px] font-bold">{m.name}</span><span className="shrink-0 text-[13px]">{timeAgo(m.created_at)}</span></p>
                      <p className="bidi truncate text-[14px]">{m.subject || m.email}</p>
                    </li>
                  ))}
                </ul>
                <Link href="/messages/" className="mt-4 flex h-12 items-center justify-center rounded-xl bg-white text-[15px] font-bold text-[#A31D21] transition-colors hover:bg-[#F1F1F2] focus-visible:outline-white">{t("Open messages")}</Link>
              </>
            ) : (
              <>
                <h2 className="text-[17px] font-bold">{t(data ? "No new inquiries" : "New inquiries")}</h2>
                {data && <p className="mt-2 flex-1 text-[15px] leading-relaxed text-muted">{t("Everything has been read. New messages from the contact form appear here.")}</p>}
                {data && <p className="mt-5 text-[14px] text-muted">{t("{n} in total", { n: data.messages_total })}</p>}
                <Link href="/messages/" className="mt-3 flex h-12 items-center justify-center rounded-xl border border-line-strong text-[15px] font-bold hover:bg-panel-2">{t("Open messages")}</Link>
              </>
            )}
          </section>
        </div>

        <FollowUps key={`f${refreshes}`} />

        <SalesPanel key={refreshes} />

        <Panel
          title={t("Recent work")}
          aside={<p className="flex flex-wrap items-baseline gap-x-4 text-[14px] text-muted">{data && <span>{t("{total} projects, {published} on the site", { total: data.projects_total, published: data.projects_published })}</span>}<Link href="/projects/" className="font-bold text-ink underline decoration-line-strong underline-offset-4 hover:decoration-ink">{t("All projects")}</Link></p>}
        >
          <ul className="grid grid-cols-2 gap-x-4 gap-y-6 md:grid-cols-3 xl:grid-cols-5">
            {!work && [0, 1, 2, 3].map((i) => <li key={i} className="aspect-[4/3] animate-pulse rounded-2xl bg-panel-2" />)}
            {(work || []).map((p) => (
              <li key={p.id} className="min-w-0">
                <Link href={`/projects/edit/?id=${p.id}`} className="group block">
                  <span className="block aspect-[4/3] overflow-hidden rounded-2xl bg-panel-2 ring-1 ring-line transition-shadow group-hover:ring-2 group-hover:ring-ink">
                    {p.cover_url ? <Thumb url={p.cover_url} className="h-full w-full" /> : <span className="grid h-full place-items-center text-[14px] text-muted">{t("No cover")}</span>}
                  </span>
                  <span className="mt-3 block truncate text-[15px] font-bold"><bdi>{(lang === "ar" && p.title_ar) || p.title}</bdi></span>
                </Link>
                <span className="mt-1 block"><StatusPill status={p.status} /></span>
              </li>
            ))}
            <li>
              <Link href="/projects/edit/" className="grid aspect-[4/3] place-items-center rounded-2xl border-2 border-dashed border-line-strong text-center text-[15px] font-bold transition-colors hover:border-ink">
                <span className="grid justify-items-center gap-2"><Plus size={24} aria-hidden="true" />{t("New project")}</span>
              </Link>
            </li>
          </ul>
        </Panel>

        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-2">
          <Panel title={t("Top pages")}>
            {data && data.top_pages.length ? (
              <ol className="grid gap-1.5">
                {data.top_pages.map((p) => (
                  <li key={p.path} className="relative flex h-10 items-center justify-between gap-3 overflow-hidden rounded-lg px-3 text-[14px]">
                    <span className="absolute inset-y-0 start-0 rounded-lg bg-ink/[0.07] dark:bg-ink/15" style={{ width: Math.round((p.views / Math.max(1, data.top_pages[0].views)) * 100) + "%" }} aria-hidden="true" />
                    <span className="relative truncate font-semibold"><bdi>{p.path === "/" ? t("Home") : p.path}</bdi></span>
                    <span className="relative font-bold">{nf.format(p.views)}</span>
                  </li>
                ))}
              </ol>
            ) : <p className="text-[14px] text-muted">{t("No page views yet in this period.")}</p>}
          </Panel>
          <Panel title={t("Recent activity")}>
            {activity.length ? (
              <ul className="divide-y divide-line">
                {activity.map((a) => (
                  <li key={a.id} className="flex items-baseline justify-between gap-4 py-2.5 text-[14px] first:pt-0 last:pb-0">
                    <p className="min-w-0 truncate"><span className="font-semibold">{t(ACTION_TEXT[`${a.entity}:${a.action}`] || `${a.entity} ${a.action}`)}</span>{a.label && <span className="ms-2 text-muted"><bdi>{a.label}</bdi></span>}</p>
                    <span className="shrink-0 text-[13px] text-faint">{timeAgo(a.created_at)}</span>
                  </li>
                ))}
              </ul>
            ) : <p className="text-[14px] text-muted">{t("Nothing yet. Project edits, new inquiries and role changes are logged here.")}</p>}
          </Panel>
        </div>
      </div>
    </Shell>
  );
}
