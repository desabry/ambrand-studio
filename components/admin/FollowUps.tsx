"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { isDone, type Stage } from "@/lib/clientProjects";
import { money } from "@/lib/documents/clients";
import { addDays, today } from "@/lib/documents/form";
import { useSynced } from "@/lib/offline/engine";
import { fetchAll, isOpenLead, LEAD_COLS, TASK_COLS, type Lead, type Task } from "@/lib/studio";
import { useI18n } from "./i18n";

type Doc = { id: string; kind: string; status: string; number: string; client_name: string; currency: string; total: number; paid: number; until_date: string };
type Project = { id: string; number: string; title: string; stage: Stage; due_date: string | null };
type Contract = { id: string; number: string; status: string; party_name: string; end_date: string | null };
type Item = { key: string; href: string; what: string; name: string; note: string; on: string };
const SHOWN = 6;

/** What needs a call, a reminder or a push today, the most overdue first. Quiet when there is nothing. */
export function FollowUps() {
  const { t, lang, locale } = useI18n();
  const [items, setItems] = useState<Item[] | null>(null);
  const [all, setAll] = useState(false);

  const load = useCallback(async () => {
    const now = today(), soon = addDays(now, 3);
    const supabase = createClient();
    try {
      const [docs, leads, projects, tasks, contracts] = await Promise.all([
        supabase.from("documents").select("id,kind,status,number,client_name,currency,total,paid,until_date").eq("status", "sent").then(({ data, error }) => { if (error) throw error; return data as Doc[]; }),
        fetchAll<Lead>("leads", LEAD_COLS), fetchAll<Project>("client_projects", "id,number,title,stage,due_date"), fetchAll<Task>("project_tasks", TASK_COLS), fetchAll<Contract>("contracts", "id,number,status,party_name,end_date"),
      ]);
      const open = new Map(projects.filter((p) => !isDone(p.stage)).map((p) => [p.id, p]));
      setItems([
        ...docs.filter((d) => d.kind === "invoice" && d.until_date < now).map((d) => ({ key: d.id, href: `/documents/edit/?id=${d.id}&send=1`, what: "Late invoice", name: d.client_name, note: `${d.number} · ${money(Number(d.total) - Number(d.paid), d.currency, lang)}`, on: d.until_date })),
        ...docs.filter((d) => d.kind === "quotation" && d.until_date >= now && d.until_date <= soon).map((d) => ({ key: d.id, href: `/documents/edit/?id=${d.id}&send=1`, what: "Quotation about to expire", name: d.client_name, note: d.number, on: d.until_date })),
        ...leads.filter((l) => isOpenLead(l) && l.follow_on && l.follow_on <= now).map((l) => ({ key: l.id, href: "/leads/", what: "Follow up with a lead", name: l.name, note: l.need ?? "", on: l.follow_on! })),
        ...[...open.values()].filter((p) => p.due_date && p.due_date <= addDays(now, 2)).map((p) => ({ key: p.id, href: `/work/?project=${p.id}`, what: "Project delivery", name: p.title, note: p.number, on: p.due_date! })),
        ...tasks.filter((x) => !x.done && x.due_date && x.due_date <= now && open.has(x.project_id)).map((x) => ({ key: x.id, href: `/work/?project=${x.project_id}`, what: "Task", name: x.title, note: open.get(x.project_id)!.title, on: x.due_date! })),
        ...contracts.filter((c) => c.status === "signed" && c.end_date && c.end_date <= addDays(now, 30)).map((c) => ({ key: c.id, href: `/contracts/edit/?id=${c.id}`, what: "Contract ending", name: c.party_name, note: c.number, on: c.end_date! })),
      ].sort((a, b) => a.on.localeCompare(b.on)));
    } catch { setItems([]); } // the panels below say when there is no connection
  }, [lang]);
  useEffect(() => { load(); }, [load]);
  useSynced(load);

  if (!items?.length) return null;
  const now = today();
  return (
    <section className="min-w-0 rounded-3xl border border-line bg-panel p-5 sm:p-6">
      <h2 className="flex items-baseline gap-2.5 text-[17px] font-bold">{t("Needs your attention")}<span className="text-[15px] font-semibold text-muted">{items.length}</span></h2>
      <ul className="mt-2 divide-y divide-line">
        {(all ? items : items.slice(0, SHOWN)).map((x) => (
          <li key={x.key}>
            <Link href={x.href} className="group grid gap-x-5 gap-y-0.5 py-3 sm:grid-cols-[190px_minmax(0,1fr)_auto] sm:items-baseline">
              <span className="text-[13px] text-muted sm:text-[14px]">{t(x.what)}</span>
              <span className="min-w-0 truncate text-[15px]"><bdi className="font-bold underline-offset-4 group-hover:underline">{x.name}</bdi>{x.note && x.note.split(" · ").map((part) => <span key={part} className="text-muted"> · <bdi>{part}</bdi></span>)}</span>
              <span className={"text-[13px] font-semibold sm:text-[14px] " + (x.on < now ? "text-danger" : "text-muted")}>{x.on === now ? t("Today") : <>{x.on < now && <>{t("Since")} </>}{new Date(x.on + "T00:00:00").toLocaleDateString(locale, { day: "numeric", month: "long" })}</>}</span>
            </Link>
          </li>
        ))}
      </ul>
      {items.length > SHOWN && <button type="button" onClick={() => setAll(!all)} className="mt-2 h-10 text-[14px] font-bold underline decoration-line-strong underline-offset-4 hover:decoration-ink">{all ? t("Show less") : t("Show all {n}", { n: items.length })}</button>}
    </section>
  );
}
