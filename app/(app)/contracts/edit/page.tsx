"use client";

import Link from "next/link";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Download, Plus, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/components/admin/auth";
import { useI18n } from "@/components/admin/i18n";
import { Shell } from "@/components/admin/Shell";
import { Button, Card, ConfirmDialog, Field, inputCls, Segmented, useToast } from "@/components/admin/ui";
import { PdfPreview } from "@/components/documents/PdfPreview";
import { buildPdf, DOC_COLS, downloadPdf, getDocSettings, getLetterhead } from "@/lib/documents/client";
import { sameName } from "@/lib/documents/clients";
import {
  clausesOf, CONTRACT_COLS, CONTRACT_STATUS_LABEL, CONTRACT_STATUSES, contractTotals, defaultClauses, fieldLabel, FIELDS, fillFromQuotation, fromContractRow, isTemplate, missing, newContract,
  switchContractLang, TEMPLATE, toContract, toContractRow, validateContract, type ContractForm, type ContractRow, type ContractStatus, type FieldKey,
} from "@/lib/documents/contracts";
import { CURRENCIES, emptyItem, fromRow, num, today, type DocRow, type DocSettings, type FormItem, type FormPart } from "@/lib/documents/form";
import { money } from "@/lib/documents/text";
import type { DocLang } from "@/lib/documents/types";
import { fetchAll } from "@/lib/studio";

type Client = { id: string; name: string; contact: string | null; phone: string | null; email: string | null; address: string | null; tax_number: string | null };

function Editor() {
  const supabase = createClient();
  const router = useRouter();
  const toast = useToast();
  const { t, lang: ui } = useI18n();
  const params = useSearchParams();
  const id = params.get("id"), fresh = params.get("new");
  const { profile } = useAuth();
  const isOwner = profile?.role === "owner";
  const allowed = isOwner || profile?.role === "finance";
  const [form, setForm] = useState<ContractForm | null>(null);
  const [saved, setSaved] = useState("");
  const [number, setNumber] = useState("");
  const [settings, setSettings] = useState<DocSettings | null>(null);
  const [sheet, setSheet] = useState<ArrayBuffer | null | undefined>(undefined);
  const [clients, setClients] = useState<Client[]>([]);
  const [quotes, setQuotes] = useState<DocRow[]>([]);
  const [problem, setProblem] = useState("");
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState("");
  const [view, setView] = useState<"edit" | "preview">("edit");
  const [confirm, setConfirm] = useState(false);

  useEffect(() => {
    if (!allowed) return;
    let live = true;
    (async () => {
      try {
        const [s, rows, people, docs] = await Promise.all([
          getDocSettings(), fetchAll<ContractRow>("contracts", CONTRACT_COLS), fetchAll<Client>("clients", "id,name,contact,phone,email,address,tax_number,created_at"),
          fetchAll<DocRow>("documents", DOC_COLS + ",created_at"),
        ]);
        if (!live) return;
        setSettings(s); setClients(people); setQuotes(docs.filter((d) => d.kind === "quotation").reverse());
        if (id) {
          const r = rows.find((x) => x.id === id);
          if (!r) { setProblem("This contract wasn't found. It may have been deleted."); return; }
          const f = fromContractRow(r);
          setNumber(r.number); setForm(f); setSaved(JSON.stringify(f));
        } else if (isTemplate(fresh)) {
          // The same person usually signs for the studio.
          const last = [...rows].sort((a, b) => b.created_at.localeCompare(a.created_at)).find((r) => r.data?.studioRep);
          setForm({ ...newContract(fresh, "ar", s), studioRep: last?.data.studioRep ?? "" });
        } else setProblem("Choose a template from the contracts page.");
      } catch (e) { if (live) setProblem(e instanceof Error ? e.message : "Something went wrong."); }
    })();
    getLetterhead().then((b) => live && setSheet(b), () => live && setSheet(null));
    return () => { live = false; };
  }, [allowed, id, fresh]);

  const dirty = !!form && JSON.stringify(form) !== saved;
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const shownNumber = number || t(id ? "Temporary number" : "New");
  const data = useMemo(() => (form ? toContract({ ...form, date: form.date || today() }, shownNumber, settings) : null), [form, shownNumber, settings]);
  const x = form ? TEMPLATE[form.template] : null;
  const title = x ? `${x.title[ui]}${number ? ` ${number}` : ""}` : t("Contract");

  if (profile && !allowed) return <Shell title={t("Contracts")}><p className="mx-auto max-w-md rounded-3xl border border-line bg-panel p-8 text-center text-[15px] text-muted">{t("Contracts are open to the studio owner and finance.")}</p></Shell>;
  if (problem) return <Shell title={t("Contracts")}><div className="mx-auto grid max-w-md gap-4 rounded-3xl border border-line bg-panel p-8 text-center text-[15px] text-muted"><p role="alert">{t(problem)}</p><Link href="/contracts/" className="font-semibold text-ink underline">{t("Back to contracts")}</Link></div></Shell>;
  if (!form || !data || !x) return <Shell title={title}><div className="mx-auto h-96 max-w-[1400px] animate-pulse rounded-3xl bg-panel" aria-busy="true" /></Shell>;

  const change = (p: Partial<ContractForm>) => setForm({ ...form, ...p });
  const setField = (k: FieldKey, v: string) => setForm({ ...form, fields: { ...form.fields, [k]: v } });
  const errors = tried ? validateContract(form) : {};
  const err = (k: string) => (errors[k] ? t(errors[k]) : undefined);

  function setName(name: string) {
    const c = x!.party === "client" ? clients.find((y) => sameName(y.name, name)) : undefined;
    if (!c) { change({ name, clientId: null }); return; }
    const f = form!.fields, keep = (now: string | undefined, theirs: string | null) => now?.trim() || (theirs ?? "");
    change({ name, clientId: c.id, fields: { ...f, rep: keep(f.rep, c.contact), phone: keep(f.phone, c.phone), email: keep(f.email, c.email), address: keep(f.address, c.address), taxNumber: keep(f.taxNumber, c.tax_number) } });
  }

  async function save(): Promise<string | null> {
    if (!form) return null;
    setTried(true);
    const wrong = Object.values(validateContract(form));
    if (wrong.length) { setView("edit"); toast("error", t(wrong[0])); return null; }
    setBusy("save");
    const row = toContractRow(form);
    const res = id ? await supabase.from("contracts").update(row).eq("id", id).select(CONTRACT_COLS).single() : await supabase.from("contracts").insert(row).select(CONTRACT_COLS).single();
    setBusy("");
    if (res.error) { toast("error", res.error.message); return null; }
    const r = res.data as unknown as ContractRow;
    setSaved(JSON.stringify(form)); setNumber(r.number);
    toast("ok", t("Contract saved."));
    if (!id) router.replace(`/contracts/edit/?id=${r.id}`);
    return r.number || t("Temporary number");
  }
  async function download() {
    if (!sheet || !form) return;
    const n = dirty ? await save() : shownNumber;
    if (!n) return;
    setBusy("pdf");
    try { downloadPdf(await buildPdf(toContract(form, n, settings), sheet), `${n}.pdf`); } catch (e) { toast("error", e instanceof Error ? e.message : t("The PDF couldn't be made.")); }
    setBusy("");
  }
  async function saveTemplate() {
    if (!form) return;
    setBusy("template");
    const now = await supabase.from("document_settings").select("contract_texts").single();
    const texts = { ...((now.data?.contract_texts as Record<string, string>) ?? {}), [`${form.template}_${form.lang}`]: form.clauses.trim() };
    const { error } = now.error ? now : await supabase.from("document_settings").update({ contract_texts: texts }).eq("id", true).select("id").single();
    setBusy(""); setConfirm(false);
    if (error) { toast("error", error.message); return; }
    if (settings) setSettings({ ...settings, contract_texts: texts });
    toast("ok", t("New contracts start from this text."));
  }

  const dir = form.lang === "ar" ? "rtl" : "ltr";
  const inp = inputCls + " h-11";
  const cls = (k: string) => inp + (errors[k] ? " !border-accent" : "");
  const iconBtn = "grid h-10 w-10 shrink-0 place-items-center rounded-xl text-muted transition-colors hover:bg-panel-2 hover:text-ink";
  const field = (k: FieldKey) => {
    const type = FIELDS[k].type, hint = x.hints?.[k]?.[ui], label = fieldLabel(form.template, k, ui), value = form.fields[k] ?? "";
    if (type === "area") return <Field key={k} label={label} hint={hint} className="sm:col-span-2"><textarea dir={dir} value={value} onChange={(e) => setField(k, e.target.value)} maxLength={4000} rows={4} className={inputCls + " py-2.5 leading-relaxed"} /></Field>;
    if (type === "money") return (
      <div key={k} className="grid grid-cols-[minmax(0,1fr)_110px] items-start gap-2">
        <Field label={label} hint={hint} error={err(k)}><input dir="ltr" inputMode="decimal" value={value} onChange={(e) => setField(k, e.target.value)} maxLength={16} className={cls(k)} /></Field>
        <Field label={t("Currency")}>{currency}</Field>
      </div>
    );
    return <Field key={k} label={label} hint={hint} error={err(k)}><input type={type === "date" ? "date" : "text"} dir={type === "ltr" || type === "date" ? "ltr" : dir} value={value} onChange={(e) => setField(k, e.target.value)} maxLength={400} className={cls(k)} /></Field>;
  };
  const currency = <select value={form.currency} onChange={(e) => change({ currency: e.target.value })} className={inp}>{Object.entries(CURRENCIES).map(([k, v]) => <option key={k} value={k}>{ui === "ar" ? v.ar : k}</option>)}</select>;
  const setItem = (i: number, p: Partial<FormItem>) => change({ items: form.items.map((y, n) => (n === i ? { ...y, ...p } : y)) });
  const setPart = (i: number, p: Partial<FormPart>) => change({ schedule: form.schedule.map((y, n) => (n === i ? { ...y, ...p } : y)) });
  const sums = contractTotals(form);
  const empty = missing(form, ui);
  const original = defaultClauses(form.template, form.lang);

  return (
    <Shell title={title} actions={
      <>
        <Link href="/contracts/" aria-label={t("Back to contracts")} title={t("Back to contracts")} className="grid h-10 w-10 place-items-center rounded-xl text-muted hover:bg-panel-2 hover:text-ink max-sm:hidden"><ArrowLeft size={19} className="rtl:-scale-x-100" /></Link>
        <Button size="sm" className="!h-10" disabled={!sheet || !!busy} onClick={download}><Download size={17} /><span className="max-sm:sr-only">{t("Download PDF")}</span></Button>
        <Button size="sm" variant="primary" className="!h-10" disabled={!dirty || !!busy} onClick={() => void save()}>{busy === "save" ? t("Working…") : t("Save")}</Button>
      </>
    }>
      <div className="mx-auto grid max-w-[1480px] grid-cols-[minmax(0,1fr)] gap-5">
        {sheet === null && <p role="alert" className="rounded-xl bg-accent-soft px-4 py-3 text-[14px] text-danger">{t("Add the official letterhead in Settings first.")}</p>}
        <Segmented label={t("View")} value={view} onChange={setView} className="w-fit xl:hidden" options={[{ value: "edit", label: t("Edit") }, { value: "preview", label: t("Preview") }]} />
        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,0.8fr)]">
          <form noValidate onSubmit={(e) => { e.preventDefault(); void save(); }} className={"grid min-w-0 gap-5 " + (view === "preview" ? "max-xl:hidden" : "")}>
            <Card title={x.title[ui]} description={x.use[ui]}>
              {x.note && <p className="mb-4 rounded-xl bg-panel-2 px-4 py-3 text-[14px] leading-relaxed">{x.note[ui]}</p>}
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={t("Contract date")} error={err("date")}><input type="date" value={form.date} onChange={(e) => change({ date: e.target.value })} className={cls("date")} /></Field>
                <Field label={t("Status")}><select value={form.status} onChange={(e) => change({ status: e.target.value as ContractStatus })} className={inp}>{CONTRACT_STATUSES.map((s) => <option key={s} value={s}>{t(CONTRACT_STATUS_LABEL[s])}</option>)}</select></Field>
                {x.langs.length > 1 && <Field label={t("Language of the PDF")}><select value={form.lang} onChange={(e) => setForm(switchContractLang(form, e.target.value as DocLang, settings))} className={inp}><option value="ar">{t("Arabic")}</option><option value="en">{t("English")}</option></select></Field>}
                <Field label={t("Who signs for the studio")}><input dir={dir} value={form.studioRep} onChange={(e) => change({ studioRep: e.target.value })} maxLength={120} className={inp} /></Field>
                {x.services && quotes.length > 0 && (
                  <Field label={t("Fill in from a quotation")} hint={t("Copies the client, services and prices. Later changes to the quotation don't reach the contract.")} className="sm:col-span-2">
                    <select value="" onChange={(e) => { const q = quotes.find((y) => y.id === e.target.value); if (q) setForm(fillFromQuotation(form, fromRow(q), q.client_id)); }} className={inp}>
                      <option value="">{t("Choose a quotation")}</option>
                      {quotes.map((q) => <option key={q.id} value={q.id}>{[q.number || t("Temporary number"), q.client_name, q.data?.project].filter(Boolean).join(" · ")}</option>)}
                    </select>
                  </Field>
                )}
              </div>
            </Card>

            <Card title={t(x.party === "client" ? "Client" : "Second party")}>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={t(x.party === "client" ? "Client name" : "Full name")} error={err("name")} hint={x.party === "client" ? t("Choose a saved client or write a new name.") : t("As written on the ID.")}>
                  <input dir={dir} list={x.party === "client" ? "contract-clients" : undefined} autoComplete="off" value={form.name} onChange={(e) => setName(e.target.value)} maxLength={160} className={cls("name")} />
                  {x.party === "client" && <datalist id="contract-clients">{clients.map((c) => <option key={c.id} value={c.name} />)}</datalist>}
                </Field>
                {x.second.map(field)}
              </div>
            </Card>

            <Card title={t("Details")}><div className="grid gap-4 sm:grid-cols-2">{x.details.map(field)}</div></Card>

            {x.services && (
              <Card title={t("Services and prices")}>
                <ul className="grid gap-4">
                  {form.items.map((it, i) => (
                    <li key={i} className="grid gap-3 rounded-2xl border border-line p-3 sm:p-4">
                      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_80px_130px_auto] sm:items-end">
                        <Field label={t("Service")}><input dir={dir} value={it.title} onChange={(e) => setItem(i, { title: e.target.value })} maxLength={160} className={cls("items")} /></Field>
                        <Field label={t("Quantity")}><input dir="ltr" inputMode="decimal" value={it.quantity} onChange={(e) => setItem(i, { quantity: e.target.value })} maxLength={10} className={inp} /></Field>
                        <Field label={t("Unit price")}><input dir="ltr" inputMode="decimal" value={it.unitPrice} onChange={(e) => setItem(i, { unitPrice: e.target.value })} maxLength={16} className={inp} /></Field>
                        <button type="button" className={iconBtn + " hover:!text-danger"} onClick={() => change({ items: form.items.length > 1 ? form.items.filter((_, n) => n !== i) : [emptyItem()] })} aria-label={t("Remove service {n}", { n: i + 1 })}><Trash2 size={16} /></button>
                      </div>
                      <Field label={t("Description")}><textarea dir={dir} value={it.description} onChange={(e) => setItem(i, { description: e.target.value })} maxLength={600} rows={2} className={inputCls + " py-2.5 leading-relaxed"} /></Field>
                    </li>
                  ))}
                </ul>
                {err("items") && <p className="mt-2 text-[13px] font-medium text-danger">{err("items")}</p>}
                <Button className="mt-4" onClick={() => change({ items: [...form.items, emptyItem()] })}><Plus size={17} />{t("Add service")}</Button>
                <div className="mt-6 grid gap-4 border-t border-line pt-5 sm:grid-cols-3">
                  <Field label={t("Discount (amount)")} error={err("discount")}><input dir="ltr" inputMode="decimal" value={form.discount} onChange={(e) => change({ discount: e.target.value })} placeholder="0" maxLength={16} className={cls("discount")} /></Field>
                  <div className="grid content-start gap-1.5">
                    <label className="flex items-center gap-2 text-[13px] font-medium"><input type="checkbox" checked={form.tax} onChange={(e) => change({ tax: e.target.checked })} className="h-4 w-4 accent-accent" />{t("Add VAT (%)")}</label>
                    <input aria-label={t("VAT percentage")} dir="ltr" inputMode="decimal" value={form.taxRate} disabled={!form.tax} onChange={(e) => change({ taxRate: e.target.value })} maxLength={6} className={cls("taxRate") + " disabled:opacity-50"} />
                    {err("taxRate") && <span className="text-[13px] font-medium text-danger">{err("taxRate")}</span>}
                  </div>
                  <Field label={t("Currency")}>{currency}</Field>
                </div>
                <p className="mt-5 flex justify-between gap-3 border-t border-line pt-3 text-[17px] font-bold"><span>{t("Total")}</span><bdi>{money(sums.total)}</bdi></p>
                <h3 className="mb-2 mt-6 text-[14px] font-bold">{t("Payment schedule")}</h3>
                <ul className="grid gap-2">
                  {form.schedule.map((p, i) => (
                    <li key={i} className="flex items-center gap-2">
                      <input aria-label={t("Payment {n}", { n: i + 1 })} dir={dir} value={p.label} onChange={(e) => setPart(i, { label: e.target.value })} maxLength={120} className={cls("schedule") + " min-w-0 flex-1"} />
                      <span className="relative w-[84px] shrink-0"><input aria-label={t("Percentage of payment {n}", { n: i + 1 })} dir="ltr" inputMode="decimal" value={p.percent} onChange={(e) => setPart(i, { percent: e.target.value })} maxLength={5} className={cls("schedule") + " pe-8"} /><span className="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-[14px] text-muted" aria-hidden="true">%</span></span>
                      <button type="button" className={iconBtn + " hover:!text-danger"} onClick={() => change({ schedule: form.schedule.filter((_, n) => n !== i) })} aria-label={t("Remove payment {n}", { n: i + 1 })}><Trash2 size={16} /></button>
                    </li>
                  ))}
                </ul>
                {err("schedule") && <p className="mt-2 text-[13px] font-medium text-danger">{err("schedule")}</p>}
                <Button size="sm" className="mt-3" onClick={() => change({ schedule: [...form.schedule, { label: "", percent: String(Math.max(0, 100 - form.schedule.reduce((s, p) => s + (num(p.percent) || 0), 0)) || "") }] })}><Plus size={16} />{t("Add payment")}</Button>
              </Card>
            )}

            {empty.length > 0 && (
              <div className="rounded-3xl border border-line bg-panel p-5 sm:p-6">
                <h2 className="text-[15px] font-bold">{t("Still empty before signing")}</h2>
                <p className="mt-1.5 text-[14px] leading-relaxed text-muted">{empty.join(ui === "ar" ? "، " : ", ")}</p>
                <p className="mt-1.5 text-[14px] text-muted">{t("Empty details print as a blank to fill in by hand.")}</p>
              </div>
            )}

            <Card title={t("Clauses")} description={t("Leave an empty line between clauses. The first line of each one is its title.")}>
              <p className="mb-4 rounded-xl bg-panel-2 px-4 py-3 text-[14px]">{t("This is a starting text, not legal advice. Have a lawyer review it before anyone signs.")}</p>
              <textarea dir={dir} aria-label={t("Clauses")} value={form.clauses} onChange={(e) => change({ clauses: e.target.value })} maxLength={20000} rows={22} className={inputCls + " py-3 leading-relaxed"} />
              <p className="mt-2 text-[13px] text-muted">{t("Clauses: {n}", { n: clausesOf(form.clauses).length })}</p>
              <div className="mt-4 flex flex-wrap gap-2">
                {isOwner && <Button size="sm" disabled={!!busy} onClick={() => setConfirm(true)}>{t("Use this text for new contracts")}</Button>}
                <Button size="sm" variant="ghost" disabled={form.clauses === original} onClick={() => change({ clauses: original })}>{t("Bring back the original text")}</Button>
              </div>
            </Card>
            <button type="submit" className="sr-only" tabIndex={-1}>{t("Save")}</button>
          </form>
          <section aria-label={t("Preview")} className={"min-w-0 xl:sticky xl:top-36 xl:max-h-[calc(100vh-10rem)] xl:overflow-y-auto xl:p-1 " + (view === "edit" ? "max-xl:hidden" : "")}>
            {sheet === undefined ? <div className="aspect-[210/297] w-full animate-pulse rounded-2xl bg-panel" /> : <PdfPreview data={data} letterhead={sheet} />}
          </section>
        </div>
      </div>
      <ConfirmDialog open={confirm} title={t("Use this text for new contracts?")} body={t("New contracts from this template start from it. Contracts you already saved don't change.")} confirmLabel={t("Use this text")} busy={busy === "template"} onConfirm={saveTemplate} onCancel={() => setConfirm(false)} />
    </Shell>
  );
}

export default function ContractEditPage() {
  return <Suspense><Editor /></Suspense>;
}
