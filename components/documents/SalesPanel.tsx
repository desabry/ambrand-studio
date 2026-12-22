"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { SYNCED } from "@/lib/offline/engine";
import { useI18n } from "@/components/admin/i18n";
import { Segmented } from "@/components/admin/ui";
import { money } from "@/lib/documents/clients";
import { today } from "@/lib/documents/form";

type Month = { month: string; sales: number; collected: number };
type Figures = { currency: string; sales: number; collected: number; due: number; due_count: number; late: number; late_count: number; months: Month[] };
type Finance = { year: number; currencies: Figures[]; late: { id: string; number: string; client_name: string; currency: string; due: number; days: number }[]; quotes_waiting: number };

/** Sales, money received and late invoices, from the invoices themselves. */
export function SalesPanel() {
  const { t, lang } = useI18n();
  const [data, setData] = useState<Finance | null>(null);
  const [failed, setFailed] = useState(false);
  const [currency, setCurrency] = useState("");

  useEffect(() => {
    let live = true;
    const load = () => createClient().rpc("finance_overview", { p_today: today() }).then(({ data, error }) => {
      if (!live) return;
      if (error) setFailed(true); else setData(data as Finance);
    });
    load();
    window.addEventListener(SYNCED, load);
    return () => { live = false; window.removeEventListener(SYNCED, load); };
  }, []);

  const c = data?.currencies.find((x) => x.currency === currency) ?? data?.currencies[0];
  const m = (n: number) => money(n, c?.currency ?? "EGP", lang, 0);
  const link = "font-bold text-ink underline decoration-line-strong underline-offset-4 hover:decoration-ink";

  return (
    <section className="min-w-0 overflow-hidden rounded-3xl border border-line bg-panel">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 p-5 pb-4 sm:px-6">
        <h2 className="text-[17px] font-bold">{t("Sales")}</h2>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[14px] text-muted">
          {!!data?.quotes_waiting && <span>{t("Quotations waiting for an answer: {n}", { n: data.quotes_waiting })}</span>}
          {data && data.currencies.length > 1 && c && <Segmented label={t("Currency")} value={c.currency} onChange={setCurrency} options={data.currencies.map((x) => ({ value: x.currency, label: x.currency }))} />}
          <Link href="/documents/" className={link}>{t("All documents")}</Link>
        </div>
      </div>
      {failed ? <p role="alert" className="mx-5 mb-5 rounded-xl bg-accent-soft px-4 py-3 text-[14px] text-danger sm:mx-6">{t("Couldn't load the sales figures. Check your connection and try again.")}</p>
        : !data ? <div className="mx-5 mb-5 h-48 animate-pulse rounded-2xl bg-panel-2 sm:mx-6" />
        : !c ? <p className="px-5 pb-6 text-[15px] leading-relaxed text-muted sm:px-6">{t("The figures start with your first invoice that is marked as sent or paid.")}</p>
        : (
          <>
            <dl className="grid grid-cols-2 gap-px border-y border-line bg-line lg:grid-cols-4">
              <Figure label={t("Sales in {y}", { y: data.year })} value={m(c.sales)} note={t("VAT included")} />
              <Figure label={t("Received of that")} value={m(c.collected)} note={c.sales > 0 ? t("{n}% of sales", { n: Math.round((c.collected / c.sales) * 100) }) : ""} />
              <Figure label={t("Left to collect")} value={m(c.due)} note={t("Unpaid invoices: {n}", { n: c.due_count })} />
              <Figure label={t("Overdue")} value={m(c.late)} note={t("Late invoices: {n}", { n: c.late_count })} late={c.late_count > 0} />
            </dl>
            <div className="grid gap-x-10 gap-y-7 p-5 sm:p-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
              <MonthBars months={c.months} currency={c.currency} />
              <div className="min-w-0">
                <h3 className="text-[15px] font-bold">{t("Late invoices")}</h3>
                {data.late.length === 0 ? <p className="mt-2 text-[14px] text-muted">{t("No invoice is past its due date.")}</p> : (
                  <ul className="mt-1 divide-y divide-line">
                    {data.late.map((x) => (
                      <li key={x.id}>
                        <Link href={`/documents/edit/?id=${x.id}`} className="group flex items-center justify-between gap-4 py-2.5">
                          <span className="min-w-0"><span className="block truncate text-[15px] font-semibold underline-offset-4 group-hover:underline"><bdi>{x.client_name}</bdi></span><span className="block text-[13px] text-muted"><bdi dir="ltr">{x.number}</bdi></span></span>
                          <span className="shrink-0 text-end"><span className="block text-[15px] font-semibold"><bdi>{money(x.due, x.currency, lang, 0)}</bdi></span><span className="block text-[13px] font-semibold text-danger">{t("Days late: {n}", { n: x.days })}</span></span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </>
        )}
    </section>
  );
}

function Figure({ label, value, note, late = false }: { label: string; value: string; note: string; late?: boolean }) {
  return (
    <div className="min-w-0 bg-panel px-4 py-4 sm:px-6">
      <dt className="flex items-center gap-2 text-[14px] font-semibold text-muted">{late && <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-accent" aria-hidden="true" />}{label}</dt>
      <dd className={"mt-1.5 text-[20px] font-black leading-tight tracking-[-0.01em] sm:text-[26px] " + (late ? "text-danger" : "")}><bdi>{value}</bdi></dd>
      <dd className="mt-1 text-[13px] text-muted">{note}</dd>
    </div>
  );
}

/** Two bars a month on one scale: invoiced, and how much of it has been received. */
function MonthBars({ months, currency }: { months: Month[]; currency: string }) {
  const { t, lang, locale } = useI18n();
  const [on, setOn] = useState<number | null>(null);
  const max = Math.max(1, ...months.map((x) => x.sales));
  const name = (iso: string, long = false) => new Date(iso + "T00:00:00").toLocaleDateString(locale, long ? { month: "long", year: "numeric" } : { month: "short" });
  const m = (n: number) => money(n, currency, lang, 0);
  const bar = "w-full max-w-[22px] rounded-t-[4px] ";
  const h = (n: number) => (n > 0 ? `max(3px, ${(n / max) * 100}%)` : "0");
  const shown = on == null ? null : months[on];
  return (
    <div className="min-w-0">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 className="text-[15px] font-bold">{t("Last 6 months")}</h3>
        <p className="flex gap-4 text-[13px] text-muted">
          <span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-[3px] bg-ink" aria-hidden="true" />{t("Invoiced")}</span>
          <span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-[3px] bg-[#8A8B8F]" aria-hidden="true" />{t("Received")}</span>
        </p>
      </div>
      <p className="mt-2 min-h-5 text-[13px] text-muted" aria-live="polite">
        {shown ? <><b className="text-ink">{name(shown.month, true)}</b> · {t("Invoiced")} <bdi className="font-semibold text-ink">{m(shown.sales)}</bdi> · {t("Received")} <bdi className="font-semibold text-ink">{m(shown.collected)}</bdi></> : <>{t("Highest month")} <bdi>{m(Math.max(...months.map((x) => x.sales)))}</bdi></>}
      </p>
      <div dir="ltr" className="mt-3 grid grid-cols-6 border-b border-line-strong" onPointerLeave={() => setOn(null)}>
        {months.map((x, i) => (
          <button key={x.month} type="button" onPointerEnter={() => setOn(i)} onFocus={() => setOn(i)} onBlur={() => setOn(null)} onClick={() => setOn(i)}
            aria-label={`${name(x.month, true)}: ${t("Invoiced")} ${m(x.sales)}, ${t("Received")} ${m(x.collected)}`}
            className={"flex h-[168px] items-end justify-center gap-[2px] rounded-t-xl px-1 pt-2 transition-colors " + (on === i ? "bg-panel-2" : "")}>
            <span className={bar + "bg-ink"} style={{ height: h(x.sales) }} />
            <span className={bar + "bg-[#8A8B8F]"} style={{ height: h(x.collected) }} />
          </button>
        ))}
      </div>
      <div dir="ltr" className="mt-2 grid grid-cols-6 text-center text-[12px] text-muted sm:text-[13px]" aria-hidden="true">{months.map((x) => <span key={x.month} className="whitespace-nowrap">{name(x.month)}</span>)}</div>
      <details className="mt-3 text-[13px]">
        <summary className="cursor-pointer text-muted hover:text-ink">{t("Show as table")}</summary>
        <table className="mt-2 w-full">
          <thead className="text-muted"><tr><th className="py-1.5 text-start font-medium">{t("Month")}</th><th className="py-1.5 text-end font-medium">{t("Invoiced")}</th><th className="py-1.5 text-end font-medium">{t("Received")}</th></tr></thead>
          <tbody>{[...months].reverse().map((x) => <tr key={x.month} className="border-t border-line"><td className="py-1.5">{name(x.month, true)}</td><td className="py-1.5 text-end"><bdi>{m(x.sales)}</bdi></td><td className="py-1.5 text-end"><bdi>{m(x.collected)}</bdi></td></tr>)}</tbody>
        </table>
      </details>
    </div>
  );
}
