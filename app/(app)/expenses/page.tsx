"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Pencil, Plus, Trash2, Wallet } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/components/admin/auth";
import { useI18n } from "@/components/admin/i18n";
import { FormDialog } from "@/components/admin/FormDialog";
import { Shell } from "@/components/admin/Shell";
import { PendingTag } from "@/components/admin/SyncBar";
import { Button, ConfirmDialog, Empty, Field, inputCls, Segmented, useToast } from "@/components/admin/ui";
import { useSynced } from "@/lib/offline/engine";
import { money } from "@/lib/documents/clients";
import { CURRENCIES, num, today } from "@/lib/documents/form";
import { METHOD_LABEL, METHODS, type Method } from "@/lib/documents/payments";
import { beforeVat, CATEGORIES, CATEGORY_LABEL, EXPENSE_COLS, fetchAll, MONEY_DOC_COLS, projectMoney, type Category, type Expense, type MoneyDoc } from "@/lib/studio";

type Project = { id: string; number: string; title: string; quotation_id: string | null };
type Pay = { document_id: string; amount: number; paid_on: string };
type Range = "month" | "year" | "all";
type Form = { title: string; amount: string; currency: string; spent_on: string; category: Category; method: Method; project_id: string; note: string };

export default function ExpensesPage() {
  const supabase = createClient();
  const toast = useToast();
  const { t, lang, locale } = useI18n();
  const { profile } = useAuth();
  const allowed = profile?.role === "owner" || profile?.role === "finance";
  const [rows, setRows] = useState<Expense[] | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [docs, setDocs] = useState<MoneyDoc[]>([]);
  const [pays, setPays] = useState<Pay[]>([]);
  const [error, setError] = useState("");
  const [view, setView] = useState<"expenses" | "projects">("expenses");
  const [range, setRange] = useState<Range>("month");
  const [currency, setCurrency] = useState("EGP");
  const [editing, setEditing] = useState<{ id: string | null; form: Form } | null>(null);
  const [errors, setErrors] = useState<{ title?: string; amount?: string }>({});
  const [busy, setBusy] = useState("");
  const [toDelete, setToDelete] = useState<Expense | null>(null);

  const load = useCallback(async () => {
    try {
      const [e, p, d, m] = await Promise.all([
        fetchAll<Expense>("expenses", EXPENSE_COLS), fetchAll<Project>("client_projects", "id,number,title,quotation_id"),
        fetchAll<MoneyDoc>("documents", MONEY_DOC_COLS), fetchAll<Pay>("document_payments", "document_id,amount,paid_on"),
      ]);
      setProjects(p); setDocs(d); setPays(m); setRows(e); setError("");
    } catch (e) { setError((e as Error).message); setRows([]); }
  }, []);
  useEffect(() => { if (allowed) load(); }, [allowed, load]);
  useSynced(() => { if (allowed) load(); });

  const from = range === "all" ? "" : today().slice(0, range === "month" ? 7 : 4);
  const byId = useMemo(() => new Map(docs.map((d) => [d.id, d])), [docs]);
  const currencies = useMemo(() => [...new Set(["EGP", ...(rows ?? []).map((r) => r.currency), ...pays.flatMap((p) => byId.get(p.document_id)?.currency ?? [])])], [rows, pays, byId]);
  const shown = useMemo(() => (rows ?? []).filter((r) => r.spent_on.startsWith(from) && r.currency === currency).sort((a, b) => b.spent_on.localeCompare(a.spent_on) || b.created_at.localeCompare(a.created_at)), [rows, from, currency]);
  const spent = shown.reduce((s, r) => s + Number(r.amount), 0);
  const received = pays.reduce((s, p) => { const d = byId.get(p.document_id); return d && d.currency === currency && p.paid_on.startsWith(from) ? s + beforeVat(Number(p.amount), d) : s; }, 0);
  const byCategory = CATEGORIES.map((c) => ({ c, n: shown.filter((r) => r.category === c).reduce((s, r) => s + Number(r.amount), 0) })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n);
  const jobs = useMemo(() => projects.map((p) => ({ p, sums: projectMoney(p, docs, rows ?? []) })).reverse(), [projects, docs, rows]);
  const m = (n: number, cur = currency) => money(n, cur, lang);
  const projectOf = (id: string | null) => projects.find((p) => p.id === id);

  function open(r?: Expense) {
    setErrors({});
    setEditing(r ? { id: r.id, form: { title: r.title, amount: String(r.amount), currency: r.currency, spent_on: r.spent_on, category: r.category, method: r.method ?? "other", project_id: r.project_id ?? "", note: r.note ?? "" } }
      : { id: null, form: { title: "", amount: "", currency, spent_on: today(), category: "freelancer", method: "cash", project_id: "", note: "" } });
  }
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setEditing((e) => (e ? { ...e, form: { ...e.form, [k]: v } } : e));

  async function save() {
    if (!editing) return;
    const f = editing.form, amount = Math.round(num(f.amount) * 100) / 100, errs: typeof errors = {};
    if (!f.title.trim()) errs.title = t("Write what it was for.");
    if (!(amount > 0)) errs.amount = t("Use a number above 0.");
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy("save");
    const row = { title: f.title.trim(), amount, currency: f.currency, spent_on: f.spent_on || today(), category: f.category, method: f.method, project_id: f.project_id || null, note: f.note.trim() || null };
    const res = editing.id ? await supabase.from("expenses").update(row).eq("id", editing.id).select(EXPENSE_COLS).single() : await supabase.from("expenses").insert(row).select(EXPENSE_COLS).single();
    setBusy("");
    if (res.error) { toast("error", res.error.message); return; }
    const saved = res.data as unknown as Expense;
    setRows((xs) => (editing.id ? (xs ?? []).map((x) => (x.id === saved.id ? saved : x)) : [...(xs ?? []), saved]));
    setEditing(null);
    toast("ok", t("Expense saved."));
  }
  async function remove() {
    if (!toDelete) return;
    setBusy("delete");
    const { error } = await supabase.from("expenses").delete().eq("id", toDelete.id);
    setBusy("");
    if (error) { toast("error", error.message); return; }
    setRows((xs) => (xs ?? []).filter((x) => x.id !== toDelete.id));
    setToDelete(null);
    toast("ok", t("Expense deleted."));
  }

  if (profile && !allowed) return <Shell title={t("Expenses and profit")}><p className="mx-auto max-w-md rounded-3xl border border-line bg-panel p-8 text-center text-[15px] text-muted">{t("Expenses are open to the studio owner and finance.")}</p></Shell>;

  const iconBtn = "grid h-10 w-10 shrink-0 place-items-center rounded-xl text-muted transition-colors hover:bg-panel-2 hover:text-ink";
  const inp = inputCls + " h-11";
  const add = <Button variant="primary" onClick={() => open()}><Plus size={18} aria-hidden="true" />{t("Add expense")}</Button>;
  const f = editing?.form;
  const net = received - spent;
  const jobCols = "lg:grid lg:grid-cols-[minmax(0,1.5fr)_repeat(4,minmax(0,1fr))] lg:items-center lg:gap-5";

  return (
    <Shell title={t("Expenses and profit")}>
      <div className="mx-auto grid max-w-[1320px] grid-cols-[minmax(0,1fr)] gap-5">
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-3">
          <Segmented label={t("View")} value={view} onChange={setView} options={[{ value: "expenses", label: t("Expenses") }, { value: "projects", label: t("Profit by project") }]} />
          <div className="flex min-w-0 flex-wrap gap-2">
            {view === "expenses" && currencies.length > 1 && <Segmented label={t("Currency")} value={currency} onChange={setCurrency} options={currencies.map((c) => ({ value: c, label: c }))} />}
            {view === "expenses" && <Segmented<Range> label={t("Period")} value={range} onChange={setRange} options={[{ value: "month", label: t("This month") }, { value: "year", label: t("This year") }, { value: "all", label: t("All time") }]} />}
            {add}
          </div>
        </div>
        {error && <p role="alert" className="rounded-xl bg-accent-soft px-4 py-3 text-[14px] text-danger">{error}</p>}

        {!rows ? <div className="h-56 animate-pulse rounded-3xl bg-panel" aria-busy="true" /> : error ? null : view === "expenses" ? (
          <>
            <dl className="grid gap-px overflow-hidden rounded-3xl border border-line bg-line sm:grid-cols-3">
              {([["Received, before VAT", received, false], ["Spent", spent, false], ["What is left", net, net < 0]] as const).map(([label, n, bad]) => (
                <div key={label} className="bg-panel px-5 py-4 sm:px-6">
                  <dt className="text-[14px] font-semibold text-muted">{t(label)}</dt>
                  <dd className={"mt-1.5 text-[24px] font-black leading-tight tracking-[-0.01em] " + (bad ? "text-danger" : "")}><bdi dir="ltr">{n < -0.004 ? "−" : ""}</bdi><bdi>{m(Math.abs(n))}</bdi></dd>
                </div>
              ))}
            </dl>
            {rows.length === 0 ? <Empty icon={<Wallet size={22} />} title={t("No expenses yet")} body={t("Add what the studio pays for, and tie it to a project to see what that project really earned.")} action={add} />
              : shown.length === 0 ? <p className="rounded-3xl border border-line bg-panel px-6 py-12 text-center text-[15px] text-muted">{t("No expenses in this period.")}</p> : (
              <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
                <ul className="min-w-0 divide-y divide-line overflow-hidden rounded-3xl border border-line bg-panel">
                  {shown.map((r) => (
                    <li key={r.id} className="flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-panel-2/60 sm:px-5">
                      <button type="button" onClick={() => open(r)} className="group min-w-0 flex-1 text-start">
                        <span className="block truncate text-[15px] font-bold underline-offset-4 group-hover:underline"><bdi>{r.title}</bdi><PendingTag show={r._pending} /></span>
                        <span className="mt-0.5 block text-[13px] text-muted">{new Date(r.spent_on + "T00:00:00").toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" })} · {t(CATEGORY_LABEL[r.category])}{projectOf(r.project_id) && <> · <bdi>{projectOf(r.project_id)!.title}</bdi></>}</span>
                      </button>
                      <span className="shrink-0 text-[15px] font-semibold"><bdi>{m(Number(r.amount))}</bdi></span>
                      <span className="flex shrink-0 max-sm:hidden">
                        <button type="button" className={iconBtn} onClick={() => open(r)} aria-label={t("Edit {x}", { x: r.title })} title={t("Edit")}><Pencil size={16} /></button>
                        <button type="button" className={iconBtn + " hover:!text-danger"} onClick={() => setToDelete(r)} aria-label={t("Delete {x}", { x: r.title })} title={t("Delete")}><Trash2 size={16} /></button>
                      </span>
                    </li>
                  ))}
                </ul>
                <section className="rounded-3xl border border-line bg-panel p-5 sm:p-6">
                  <h2 className="text-[17px] font-bold">{t("Where it went")}</h2>
                  <ul className="mt-4 grid gap-4">
                    {byCategory.map(({ c, n }) => (
                      <li key={c}>
                        <p className="flex items-baseline justify-between gap-3 text-[14px]"><span className="font-semibold">{t(CATEGORY_LABEL[c])}</span><bdi className="text-muted">{m(n)}</bdi></p>
                        <span className="mt-1.5 block h-2 overflow-hidden rounded-[4px] bg-panel-2"><span className="block h-full rounded-[4px] bg-ink" style={{ width: `${(n / byCategory[0].n) * 100}%` }} /></span>
                      </li>
                    ))}
                  </ul>
                </section>
              </div>
            )}
          </>
        ) : jobs.length === 0 ? <Empty icon={<Wallet size={22} />} title={t("No client projects yet")} body={t("Add the work you are doing for a client and follow it from start to delivery.")} /> : (
          <>
            <p className="max-w-[72ch] text-[14px] leading-relaxed text-muted">{t("Profit is the money received for a project, before VAT, minus its expenses. Income comes from the invoices of the quotation linked to the project.")}</p>
            <div className="min-w-0 overflow-hidden rounded-3xl border border-line bg-panel">
              <div className={"hidden border-b border-line bg-panel-2 px-5 py-3 text-[13px] text-muted lg:!grid " + jobCols} aria-hidden="true">
                <span>{t("Project")}</span><span>{t("Agreed price")}</span><span>{t("Received")}</span><span>{t("Expenses")}</span><span>{t("Profit so far")}</span>
              </div>
              <ul className="divide-y divide-line">
                {jobs.flatMap(({ p, sums }) => (sums.length ? sums : [null]).map((s, i) => (
                  <li key={p.id + i} className={"grid grid-cols-2 gap-x-4 gap-y-2.5 px-4 py-4 sm:px-5 " + jobCols}>
                    <div className="min-w-0 max-lg:col-span-2">
                      <p className="truncate text-[15px] font-bold"><bdi>{p.title}</bdi></p>
                      <p className="mt-0.5 text-[13px] text-muted"><bdi>{p.number || t("Temporary number")}</bdi>{!p.quotation_id && <> · <Link href={`/work/?project=${p.id}`} className="font-semibold text-ink underline underline-offset-4">{t("Link its quotation")}</Link></>}</p>
                    </div>
                    {s ? ([["Agreed price", s.agreed], ["Received", s.received], ["Expenses", s.cost], ["Profit so far", s.profit]] as const).map(([label, n]) => (
                      <p key={label} className={"text-[15px] font-semibold " + (label === "Profit so far" && n < 0 ? "text-danger" : "")}><span className="block text-[13px] font-normal text-muted lg:hidden">{t(label)}</span><bdi dir="ltr">{n < 0 ? "−" : ""}</bdi><bdi>{m(Math.abs(n), s.currency)}</bdi></p>
                    )) : <p className="text-[14px] text-muted max-lg:col-span-2 lg:col-span-4">{t("No money recorded for this project yet.")}</p>}
                  </li>
                )))}
              </ul>
            </div>
          </>
        )}
      </div>

      <FormDialog open={!!editing} title={editing?.id ? t("Edit expense") : t("Add expense")} width={620} busy={busy === "save"} submitLabel={t("Save expense")} onSubmit={save} onClose={() => setEditing(null)}
        footer={editing?.id ? <Button variant="ghost" className="me-auto hover:!text-danger sm:hidden" onClick={() => { setToDelete(rows?.find((r) => r.id === editing.id) ?? null); setEditing(null); }}>{t("Delete")}</Button> : undefined}>
        {f && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("What was it for?")} error={errors.title} className="sm:col-span-2"><input dir="auto" value={f.title} onChange={(e) => set("title", e.target.value)} maxLength={160} className={inp + (errors.title ? " !border-accent" : "")} /></Field>
            <div className="grid grid-cols-[minmax(0,1fr)_110px] gap-2">
              <Field label={t("Amount")} error={errors.amount}><input dir="ltr" inputMode="decimal" value={f.amount} onChange={(e) => set("amount", e.target.value)} maxLength={16} className={inp + (errors.amount ? " !border-accent" : "")} /></Field>
              <Field label={t("Currency")}><select value={f.currency} onChange={(e) => set("currency", e.target.value)} className={inp}>{Object.entries(CURRENCIES).map(([k, v]) => <option key={k} value={k}>{lang === "ar" ? v.ar : k}</option>)}</select></Field>
            </div>
            <Field label={t("Date")}><input type="date" value={f.spent_on} onChange={(e) => set("spent_on", e.target.value)} className={inp} /></Field>
            <Field label={t("Type")}><select value={f.category} onChange={(e) => set("category", e.target.value as Category)} className={inp}>{CATEGORIES.map((c) => <option key={c} value={c}>{t(CATEGORY_LABEL[c])}</option>)}</select></Field>
            <Field label={t("Payment method")}><select value={f.method} onChange={(e) => set("method", e.target.value as Method)} className={inp}>{METHODS.map((x) => <option key={x} value={x}>{t(METHOD_LABEL[x])}</option>)}</select></Field>
            <Field label={t("Project")} hint={t("Optional. Counts against this project's profit.")} className="sm:col-span-2"><select value={f.project_id} onChange={(e) => set("project_id", e.target.value)} className={inp}><option value="">{t("General studio expense")}</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.title}{p.number ? ` (${p.number})` : ""}</option>)}</select></Field>
            <Field label={t("Note")} className="sm:col-span-2"><input dir="auto" value={f.note} onChange={(e) => set("note", e.target.value)} maxLength={1000} className={inp} /></Field>
          </div>
        )}
      </FormDialog>
      <ConfirmDialog open={!!toDelete} title={t("Delete this expense?")} body={t("{x} is removed for good.", { x: toDelete?.title ?? "" })} confirmLabel={t("Delete expense")} busy={busy === "delete"} onConfirm={remove} onCancel={() => setToDelete(null)} />
    </Shell>
  );
}
