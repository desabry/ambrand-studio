"use client";

import { useCallback, useEffect, useState } from "react";
import { ArrowDownRight, ArrowUpRight, Eye, Inbox, RefreshCw, Users } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/components/admin/auth";
import { useI18n } from "@/components/admin/i18n";
import { Shell } from "@/components/admin/Shell";
import { ViewsChart, type DayPoint } from "@/components/admin/ViewsChart";
import { Card, Segmented } from "@/components/admin/ui";

type Row = { views: number; visitors?: number };
type Report = {
  days: number; views: number; visitors: number; views_prev: number; visitors_prev: number; inquiries: number;
  daily: DayPoint[];
  pages: (Row & { path: string })[];
  referrers: (Row & { source: string })[];
  langs: (Row & { lang: string })[];
  projects: (Row & { title: string })[];
};

const RANGES = [7, 30, 90, 365] as const;
const nf = new Intl.NumberFormat("en-US");
const LANG: Record<string, string> = { en: "English", ar: "Arabic", unknown: "Unknown" };
const pctDelta = (now: number, prev: number) => (prev > 0 ? Math.round(((now - prev) / prev) * 100) : null);

function Delta({ v }: { v: number | null }) {
  if (v == null) return null;
  return (
    <span className={"inline-flex items-center gap-0.5 font-semibold " + (v >= 0 ? "text-good" : "text-accent dark:text-[#F0454B]")}>
      {v >= 0 ? <ArrowUpRight size={14} /> : <ArrowDownRight size={14} />}{Math.abs(v)}%
    </span>
  );
}

function Stat({ label, value, delta, sub, icon: Icon }: { label: string; value: string; delta?: number | null; sub?: string; icon: typeof Eye }) {
  return (
    <div className="min-w-0 rounded-3xl border border-line bg-panel p-4 sm:p-5">
      <div className="flex items-center justify-between text-muted"><span className="text-[13px] font-medium">{label}</span><Icon size={17} strokeWidth={1.8} aria-hidden="true" /></div>
      <p className="mt-3 text-[26px] font-bold leading-none tracking-[-0.03em] sm:text-[34px]">{value}</p>
      <div className="mt-2 flex min-h-5 flex-wrap items-center gap-x-2 text-[12px] text-muted sm:text-[13px]"><Delta v={delta ?? null} />{sub && <span>{sub}</span>}</div>
    </div>
  );
}

function Bars({ items, label }: { items: { name: string; value: number }[]; label: (n: string) => string }) {
  const { t } = useI18n();
  const max = Math.max(1, ...items.map((i) => i.value));
  if (!items.length) return <p className="text-[14px] text-muted">{t("No data in this period.")}</p>;
  return (
    <ol className="grid gap-3">
      {items.map((i) => (
        <li key={i.name} className="grid gap-1.5">
          <div className="flex items-baseline justify-between gap-3 text-[14px]"><bdi className="truncate font-medium">{label(i.name)}</bdi><span className="text-muted">{nf.format(i.value)}</span></div>
          <span className="h-1.5 overflow-hidden rounded-full bg-panel-2"><span className="block h-full rounded-full bg-[var(--chart)]" style={{ width: Math.round((i.value / max) * 100) + "%" }} /></span>
        </li>
      ))}
    </ol>
  );
}

export default function AnalyticsPage() {
  const { t } = useI18n();
  const supabase = createClient();
  const { profile } = useAuth();
  const isOwner = profile?.role === "owner";
  const [days, setDays] = useState<(typeof RANGES)[number]>(30);
  const [data, setData] = useState<Report | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!isOwner) { setLoading(false); return; }
    setLoading(true); setError("");
    const { data, error } = await supabase.rpc("analytics_report", { p_days: days });
    if (error) setError("Couldn't load analytics. If this keeps happening, the latest database update may not be applied yet.");
    else setData(data as Report);
    setLoading(false);
  }, [supabase, days, isOwner]);
  useEffect(() => { load(); }, [load]);

  if (profile && !isOwner) {
    return <Shell title={t("Analytics")}><Card><p className="text-[15px] text-muted">{t("Analytics is open to the studio owner only.")}</p></Card></Shell>;
  }

  const range = <Segmented label={t("Date range")} value={days} onChange={setDays} options={RANGES.map((r) => ({ value: r, label: r === 365 ? t("1 year") : r === 7 ? t("7 days") : t("{n} days", { n: r }) }))} />;
  const conv = data && data.visitors > 0 ? ((data.inquiries / data.visitors) * 100).toFixed(1) + "%" : "–";

  return (
    <Shell title={t("Analytics")} actions={<><div className="hidden md:block">{range}</div><button type="button" onClick={load} aria-label={t("Refresh")} className="grid h-10 w-10 place-items-center rounded-xl text-muted hover:bg-panel-2 hover:text-ink"><RefreshCw size={17} strokeWidth={1.8} className={loading ? "animate-spin" : ""} /></button></>}>
      <div className="mx-auto grid min-w-0 max-w-[1280px] grid-cols-[minmax(0,1fr)] gap-5">
        <div className="md:hidden">{range}</div>
        {error && <p role="alert" className="rounded-2xl bg-accent-soft px-4 py-3 text-[14px] text-accent dark:text-[#F0454B]">{t(error)}</p>}

        <div className={"grid grid-cols-2 gap-3 transition-opacity sm:gap-4 xl:grid-cols-4 " + (loading && data ? "opacity-60" : "")}>
          <Stat label={t("Page views")} icon={Eye} value={data ? nf.format(data.views) : "–"} delta={data ? pctDelta(data.views, data.views_prev) : null} sub={t("vs previous {n} days", { n: days })} />
          <Stat label={t("Visitors")} icon={Users} value={data ? nf.format(data.visitors) : "–"} delta={data ? pctDelta(data.visitors, data.visitors_prev) : null} sub={t("unique per day")} />
          <Stat label={t("Inquiries")} icon={Inbox} value={data ? nf.format(data.inquiries) : "–"} sub={t("contact form")} />
          <Stat label={t("Inquiry rate")} icon={Inbox} value={conv} sub={t("inquiries per visitor")} />
        </div>

        <Card title={t("Traffic over time")}>
          {data ? (
            <>
              {data.views === 0 && <p className="mb-3 rounded-2xl bg-panel-2 px-4 py-3 text-[13px] text-muted">{t("No visits recorded in this period yet. Visits are counted once the updated site is live.")}</p>}
              <ViewsChart data={data.daily} dimmed={loading} />
            </>
          ) : <div className="h-[240px] animate-pulse rounded-2xl bg-panel-2" />}
        </Card>

        <div className="grid min-w-0 gap-5 lg:grid-cols-2">
          <Card title={t("Top pages")}><Bars items={(data?.pages || []).map((p) => ({ name: p.path, value: p.views }))} label={(n) => (n === "/" ? t("Home") : n)} /></Card>
          <Card title={t("Top projects")}><Bars items={(data?.projects || []).map((p) => ({ name: p.title, value: p.views }))} label={(n) => n} /></Card>
          <Card title={t("Where visitors come from")}><Bars items={(data?.referrers || []).map((r) => ({ name: r.source, value: r.views }))} label={(n) => t(n)} /></Card>
          <Card title={t("Language")}><Bars items={(data?.langs || []).map((l) => ({ name: l.lang, value: l.views }))} label={(n) => t(LANG[n] ?? n)} /></Card>
        </div>
        <p className="text-[12px] text-faint">{t("Visitors are counted without storing IP addresses. Bots are excluded. The same person returning within 30 minutes counts as one view.")}</p>
      </div>
    </Shell>
  );
}
