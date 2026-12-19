"use client";

import { useCallback, useEffect, useState } from "react";
import { ArrowDownRight, ArrowUpRight, FolderKanban, Inbox, Eye, Users, RefreshCw } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/components/admin/auth";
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

const RANGES = [7, 30, 90] as const;
const nf = new Intl.NumberFormat("en-US");

function timeAgo(iso: string) {
  const s = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return "just now";
  const m = Math.round(s / 60); if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60); if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24); if (d < 30) return `${d} d ago`;
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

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

function Card({ title, children, className = "" }: { title?: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={"min-w-0 rounded-3xl border border-line bg-panel p-5 sm:p-6 " + className}>
      {title && <h2 className="mb-4 text-[15px] font-semibold">{title}</h2>}
      {children}
    </section>
  );
}

function Stat({ label, value, sub, icon: Icon, delta }: { label: string; value: string; sub?: string; icon: typeof Eye; delta?: number | null }) {
  return (
    <div className="min-w-0 rounded-3xl border border-line bg-panel p-4 sm:p-5">
      <div className="flex items-center justify-between text-muted">
        <span className="text-[13px] font-medium">{label}</span>
        <Icon size={17} strokeWidth={1.8} aria-hidden="true" />
      </div>
      <p className="mt-3 text-[26px] font-bold leading-none tracking-[-0.03em] sm:text-[34px]">{value}</p>
      <div className="mt-2 flex min-h-5 flex-wrap items-center gap-x-2 text-[12px] text-muted sm:text-[13px]">
        {delta != null && (
          <span className={"inline-flex items-center gap-0.5 font-semibold " + (delta >= 0 ? "text-good" : "text-accent dark:text-[#F0454B]")}>
            {delta >= 0 ? <ArrowUpRight size={14} /> : <ArrowDownRight size={14} />}
            {Math.abs(delta)}%
          </span>
        )}
        {sub && <span>{sub}</span>}
      </div>
    </div>
  );
}

export default function OverviewPage() {
  const supabase = createClient();
  const { profile } = useAuth();
  const isOwner = profile?.role === "owner";
  const [days, setDays] = useState<(typeof RANGES)[number]>(30);
  const [data, setData] = useState<Overview | null>(null);
  const [activity, setActivity] = useState<Activity[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!isOwner) { setLoading(false); return; }
    setLoading(true);
    setError("");
    const [ov, act, msg] = await Promise.all([
      supabase.rpc("dashboard_overview", { p_days: days }),
      supabase.from("activity_log").select("id, action, entity, label, created_at").order("created_at", { ascending: false }).limit(8),
      supabase.from("messages").select("id, name, email, subject, status, created_at").order("created_at", { ascending: false }).limit(5),
    ]);
    if (ov.error) setError("Couldn't load the overview. Check your connection and try again.");
    else setData(ov.data as Overview);
    if (!act.error) setActivity((act.data as Activity[]) || []);
    if (!msg.error) setMessages((msg.data as Message[]) || []);
    setLoading(false);
  }, [supabase, days, isOwner]);

  useEffect(() => { load(); }, [load]);

  const delta = data && data.views_prev > 0 ? Math.round(((data.views - data.views_prev) / data.views_prev) * 100) : null;
  const noTraffic = data && data.views === 0;

  const rangePicker = (
    <div role="group" aria-label="Date range" className="hidden rounded-xl border border-line bg-panel p-1 sm:flex">
      {RANGES.map((r) => (
        <button
          key={r} type="button" onClick={() => setDays(r)} aria-pressed={days === r}
          className={"h-8 rounded-lg px-3 text-[13px] font-medium transition-colors " + (days === r ? "bg-ink text-bg" : "text-muted hover:text-ink")}
        >
          {r} days
        </button>
      ))}
    </div>
  );

  if (!isOwner) {
    return (
      <Shell title="Overview">
        <Card><p className="text-[15px] text-muted">The Overview shows traffic and inquiries, so it is open to the studio owner only. Your modules will appear in the sidebar as they are added.</p></Card>
      </Shell>
    );
  }

  return (
    <Shell title="Overview" actions={rangePicker}>
      <div className="mx-auto grid min-w-0 max-w-[1280px] gap-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-[14px] text-muted">Welcome back{profile?.full_name ? `, ${profile.full_name.split(" ")[0]}` : ""}.</p>
            <p className="text-[22px] font-semibold tracking-[-0.02em]">Last {days} days at a glance</p>
          </div>
          <div className="flex items-center gap-2">
            <div role="group" aria-label="Date range" className="flex rounded-xl border border-line bg-panel p-1 sm:hidden">
              {RANGES.map((r) => (
                <button key={r} type="button" onClick={() => setDays(r)} aria-pressed={days === r}
                  className={"h-8 rounded-lg px-3 text-[13px] font-medium " + (days === r ? "bg-ink text-bg" : "text-muted")}>{r}d</button>
              ))}
            </div>
            <button type="button" onClick={load} aria-label="Refresh" className="grid h-10 w-10 place-items-center rounded-xl text-muted hover:bg-panel hover:text-ink">
              <RefreshCw size={17} strokeWidth={1.8} className={loading ? "animate-spin" : ""} />
            </button>
          </div>
        </div>

        {error && <p role="alert" className="rounded-2xl bg-accent-soft px-4 py-3 text-[14px] text-accent dark:text-[#F0454B]">{error}</p>}

        <div className={"grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4 transition-opacity " + (loading && data ? "opacity-60" : "")}>
          <Stat label="Page views" icon={Eye} value={data ? nf.format(data.views) : "–"} delta={delta} sub={delta != null ? `vs previous ${days} days` : "this period"} />
          <Stat label="Visitors" icon={Users} value={data ? nf.format(data.visitors) : "–"} sub="unique per day" />
          <Stat label="Projects" icon={FolderKanban} value={data ? nf.format(data.projects_total) : "–"} sub={data ? `${data.projects_published} published` : undefined} />
          <Stat label="New inquiries" icon={Inbox} value={data ? nf.format(data.messages_new) : "–"} sub={data ? `${data.messages_total} in total` : undefined} />
        </div>

        <div className="grid min-w-0 gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
          <Card title="Website traffic">
            {data ? (
              <>
                {noTraffic && (
                  <p className="mb-3 rounded-2xl bg-panel-2 px-4 py-3 text-[13px] text-muted">
                    Visits are counted from 19 Dec 2026, once the updated site is live. The chart fills in as people visit.
                  </p>
                )}
                <ViewsChart data={data.daily} dimmed={loading} />
              </>
            ) : (
              <div className="h-[240px] animate-pulse rounded-2xl bg-panel-2" />
            )}
          </Card>
          <Card title="Top pages">
            {data && data.top_pages.length ? (
              <ol className="grid gap-3">
                {data.top_pages.map((p) => {
                  const pct = Math.round((p.views / Math.max(1, data.top_pages[0].views)) * 100);
                  return (
                    <li key={p.path} className="grid gap-1.5">
                      <div className="flex items-baseline justify-between gap-3 text-[14px]">
                        <span className="truncate font-medium">{p.path === "/" ? "Home" : p.path}</span>
                        <span className="text-muted">{nf.format(p.views)}</span>
                      </div>
                      <span className="h-1.5 overflow-hidden rounded-full bg-panel-2"><span className="block h-full rounded-full bg-[var(--chart)]" style={{ width: pct + "%" }} /></span>
                    </li>
                  );
                })}
              </ol>
            ) : (
              <p className="text-[14px] text-muted">No page views yet in this period.</p>
            )}
          </Card>
        </div>

        <div className="grid min-w-0 gap-5 lg:grid-cols-2">
          <Card title="Latest inquiries">
            {messages.length ? (
              <ul className="divide-y divide-line">
                {messages.map((m) => (
                  <li key={m.id} className="flex items-start justify-between gap-4 py-3 first:pt-0 last:pb-0">
                    <div className="min-w-0">
                      <p className="truncate text-[14px] font-semibold">{m.name}</p>
                      <p className="truncate text-[13px] text-muted">{m.subject || m.email}</p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      {m.status === "new" ? (
                        <span className="rounded-full bg-accent px-2 py-0.5 text-[11px] font-semibold text-accent-ink">New</span>
                      ) : (
                        <span className="rounded-full border border-line px-2 py-0.5 text-[11px] font-medium capitalize text-muted">{m.status}</span>
                      )}
                      <span className="text-[12px] text-faint">{timeAgo(m.created_at)}</span>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[14px] text-muted">No inquiries yet. Messages from the contact form on the site appear here.</p>
            )}
          </Card>
          <Card title="Recent activity">
            {activity.length ? (
              <ul className="grid gap-3">
                {activity.map((a) => (
                  <li key={a.id} className="flex items-start gap-3 text-[14px]">
                    <span className={"mt-1.5 h-2 w-2 shrink-0 rounded-full " + (a.entity === "messages" ? "bg-accent" : "bg-ink")} aria-hidden="true" />
                    <div className="min-w-0 flex-1">
                      <p><span className="font-medium">{ACTION_TEXT[`${a.entity}:${a.action}`] || `${a.entity} ${a.action}`}</span>{a.label ? <span className="text-muted">: {a.label}</span> : null}</p>
                    </div>
                    <span className="shrink-0 text-[12px] text-faint">{timeAgo(a.created_at)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[14px] text-muted">Nothing yet. Project edits, new inquiries and role changes are logged here.</p>
            )}
          </Card>
        </div>
      </div>
    </Shell>
  );
}
