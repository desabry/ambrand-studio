"use client";

import Link from "next/link";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowDown, ArrowLeft, ArrowUp, Download, FileSignature, KanbanSquare, Plus, Send, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/components/admin/auth";
import { useI18n } from "@/components/admin/i18n";
import { Shell } from "@/components/admin/Shell";
import { Button, Card, Field, inputCls, Segmented, useToast } from "@/components/admin/ui";
import { useSynced } from "@/lib/offline/engine";
import { PaymentsCard } from "@/components/documents/PaymentsCard";
import { SendDialog } from "@/components/documents/SendDialog";
import { PdfPreview } from "@/components/documents/PdfPreview";
import { buildPdf, DOC_COLS, downloadPdf, getDocSettings, getLetterhead } from "@/lib/documents/client";
import {
  CURRENCIES, DOC_STATUS_LABEL, emptyItem, formTotals, fromRow, newForm, num, STATUSES, switchLang, toDocData, toRow, validateForm,
  type DocForm, type DocRow, type DocSettings, type DocStatus, type FormItem, type FormPart,
} from "@/lib/documents/form";
import { CLIENT_COLS, sameName, type Client } from "@/lib/documents/clients";
import type { DocLang } from "@/lib/documents/types";

const contactOf = (c: Client): DocForm["client"] => ({ name: c.name, contact: c.contact ?? "", phone: c.phone ?? "", email: c.email ?? "", address: c.address ?? "", taxNumber: c.tax_number ?? "" });

function Editor() {
  const supabase = createClient();
  const router = useRouter();
  const toast = useToast();
  const { t, lang: uiLang } = useI18n();
  const params = useSearchParams();
  const id = params.get("id");
  const forClient = params.get("client");
  const kind = params.get("kind") === "invoice" ? "invoice" : "quotation";
  const { profile } = useAuth();
  const allowed = profile?.role === "owner" || profile?.role === "finance";

  const [form, setForm] = useState<DocForm | null>(null);
  const [clients, setClients] = useState<Client[]>([]);
  const [number, setNumber] = useState("");
  const [saved, setSaved] = useState("");
  const [settings, setSettings] = useState<DocSettings | null>(null);
  const [sheet, setSheet] = useState<ArrayBuffer | null | undefined>(undefined);
  const [problem, setProblem] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [sending, setSending] = useState(params.has("send"));
  const [view, setView] = useState<"edit" | "preview">("edit");

  useEffect(() => {
    if (!allowed) return;
    let live = true;
    (async () => {
      try {
        const [s, c] = await Promise.all([getDocSettings(), supabase.from("clients").select(CLIENT_COLS).order("name")]);
        if (!live) return;
        const known = (c.data as Client[]) ?? [];
        setSettings(s);
        setClients(known);
        if (id) {
          const { data, error } = await supabase.from("documents").select(DOC_COLS).eq("id", id).maybeSingle();
          if (!live) return;
          if (error) throw new Error(error.message);
          if (!data) { setProblem("This document wasn't found. It may have been deleted."); return; }
          const row = data as unknown as DocRow;
          const f = fromRow(row);
          setForm(f); setSaved(JSON.stringify(f)); setNumber(row.number);
        } else {
          const f = newForm(kind, document.documentElement.lang === "ar" ? "ar" : "en", Number(s.tax_rate));
          const picked = known.find((x) => x.id === forClient);
          if (picked) f.client = contactOf(picked);
          setForm(f); setSaved(JSON.stringify(f)); setNumber("");
        }
      } catch (e) { if (live) setProblem(e instanceof Error ? e.message : "Something went wrong."); }
    })();
    getLetterhead().then((b) => live && setSheet(b), (e) => { if (live) { setSheet(null); toast("error", e.message); } });
    return () => { live = false; };
  }, [allowed, id, kind, forClient, supabase, toast]);

  // Saved offline: pick up the real number once it has one.
  useSynced(() => {
    if (id && !number) supabase.from("documents").select("number").eq("id", id).maybeSingle().then(({ data }) => data?.number && setNumber(data.number));
  });
  const shownNumber = number || (id ? t("Temporary number") : "");

  const dirty = !!form && JSON.stringify(form) !== saved;
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);

  const savedForm = useMemo(() => (saved ? (JSON.parse(saved) as DocForm) : null), [saved]);
  const savedName = savedForm?.client.name ?? "";
  const savedStatus = useRef(savedForm?.status);
  useEffect(() => { savedStatus.current = savedForm?.status; });
  /** Payments change the invoice's amount received and status in the database. Text being written stays as it is. */
  const refreshPaid = useCallback(async () => {
    if (!id) return;
    const { data } = await supabase.from("documents").select("status,data").eq("id", id).maybeSingle();
    if (!data) return;
    const next = { status: data.status as DocStatus, paid: String((data.data as { paid?: string })?.paid ?? "") };
    // A status chosen here but not saved yet stays chosen.
    setForm((f) => (f ? { ...f, ...(savedStatus.current === f.status ? next : { paid: f.status === "paid" ? f.paid : next.paid }) } : f));
    setSaved((s) => (s ? JSON.stringify({ ...JSON.parse(s), ...next }) : s));
  }, [id, supabase]);
  const invoice = (form?.kind ?? kind) === "invoice";
  const title = shownNumber || t(invoice ? "New invoice" : "New quotation");
  const data = useMemo(() => (form ? toDocData(form, shownNumber || "—", settings) : null), [form, shownNumber, settings]);

  if (profile && !allowed) return <Shell title={title}><p className="mx-auto max-w-md rounded-3xl border border-line bg-panel p-8 text-center text-[15px] text-muted">{t("Quotations and invoices are open to the studio owner and finance.")}</p></Shell>;
  if (problem) return <Shell title={title}><div className="mx-auto grid max-w-md gap-4 rounded-3xl border border-line bg-panel p-8 text-center text-[15px] text-muted"><p role="alert">{t(problem)}</p><Link href="/documents/" className="font-semibold text-ink underline">{t("Back to the list")}</Link></div></Shell>;
  if (!form || !data) return <Shell title={title}><div className="mx-auto grid max-w-[1400px] gap-5 xl:grid-cols-2" aria-busy="true"><div className="h-96 animate-pulse rounded-3xl bg-panel" /><div className="h-96 animate-pulse rounded-3xl bg-panel" /></div></Shell>;

  const change = (next: Partial<DocForm>, ...clear: string[]) => {
    setForm((f) => {
      const n = f && { ...f, ...next };
      // Being marked Paid: the amount received follows the total while the prices change.
      return n && n.kind === "invoice" && n.status === "paid" && savedForm?.status !== "paid" ? { ...n, paid: String(formTotals(n).total) } : n;
    });
    if (clear.some((k) => errors[k])) setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !clear.includes(k))));
  };
  const setClient = (k: keyof DocForm["client"], v: string) => change({ client: { ...form.client, [k]: v } });
  // Choosing a saved client fills the boxes from their record; moving off them takes those details away again.
  const setClientName = (name: string) => {
    const hit = clients.find((c) => sameName(c.name, name));
    const was = clients.find((c) => sameName(c.name, form.client.name));
    const from = hit && contactOf(hit);
    const old = was && contactOf(was);
    const pick = (k: "contact" | "phone" | "email" | "address" | "taxNumber") => (!form.client[k].trim() || form.client[k] === old?.[k] ? from?.[k] ?? "" : form.client[k]);
    change({ client: { name, contact: pick("contact"), phone: pick("phone"), email: pick("email"), address: pick("address"), taxNumber: pick("taxNumber") } }, "client");
  };
  const isNewClient = !!form.client.name.trim() && !clients.some((c) => sameName(c.name, form.client.name)) && !(id && sameName(form.client.name, savedName));
  const setItem = (i: number, next: Partial<FormItem>) => change({ items: form.items.map((x, n) => (n === i ? { ...x, ...next } : x)) }, ...Object.keys(next).map((k) => `item.${i}.${k}`));
  const setItems = (items: FormItem[]) => { change({ items: items.length ? items : [emptyItem()] }); setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !k.startsWith("item.")))); };
  const moveItem = (i: number, to: number) => { const next = [...form.items]; [next[i], next[to]] = [next[to], next[i]]; setItems(next); };
  const setPart = (i: number, next: Partial<FormPart>) => change({ schedule: form.schedule.map((x, n) => (n === i ? { ...x, ...next } : x)) }, "schedule");
  // A paid invoice has nothing left to pay (see change); any other status goes back to what was really received.
  const setStatus = (status: DocStatus) => change({ status, paid: savedForm?.paid ?? "" }, "paid", "status");

  async function save(): Promise<boolean> {
    if (!form) return false;
    const errs = validateForm(form);
    setErrors(errs);
    if (Object.keys(errs).length) {
      setView("edit");
      toast("error", t("Check the highlighted fields."));
      return false;
    }
    setSaving(true);
    const { paid, ...row } = toRow(form);
    // The payments decide the amount received. It is only sent when the invoice is marked Paid, and becomes a payment for the rest.
    const writes = !id || form.status === "paid" ? { ...row, paid } : row;
    const res = id
      ? await supabase.from("documents").update(writes).eq("id", id).select("id,number").single()
      : await supabase.from("documents").insert(writes).select("id,number").single();
    setSaving(false);
    if (res.error) { toast("error", res.error.message); return false; }
    setSaved(JSON.stringify(form));
    setNumber(res.data.number);
    toast("ok", t("{x} saved.", { x: res.data.number || t("Temporary number") }));
    if (!id) router.replace(`/documents/edit/?id=${res.data.id}`);
    return true;
  }

  async function download() {
    if (!form || !sheet) return;
    setSaving(true);
    try { downloadPdf(await buildPdf(toDocData(form, shownNumber, settings), sheet), `${shownNumber}.pdf`); }
    catch (e) { toast("error", e instanceof Error ? e.message : t("The PDF couldn't be made.")); }
    setSaving(false);
  }

  const sums = formTotals(form);
  const cur = CURRENCIES[form.currency]?.[uiLang] ?? form.currency;
  const money = (n: number) => `${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${cur}`;
  const dir = form.lang === "ar" ? "rtl" : "ltr";
  const inp = inputCls + " h-11";
  const cls = (k: string) => inp + (errors[k] ? " !border-accent" : "");
  const err = (k: string) => errors[k] && t(errors[k]);
  const iconBtn = "grid h-9 w-9 shrink-0 place-items-center rounded-lg text-muted hover:bg-panel-2 hover:text-ink disabled:opacity-30";
  const next = "inline-flex h-11 items-center gap-2 rounded-xl border border-line-strong bg-panel px-4 text-[14px] font-semibold hover:bg-panel-2";
  const canDownload = !!id && !dirty && !!sheet;
  const noPayment = invoice && settings && !data.paymentDetails?.length;

  return (
    <Shell title={title} actions={
      <>
        <Link href="/documents/" aria-label={t("Back to the list")} title={t("Back to the list")} className="grid h-10 w-10 place-items-center rounded-xl text-muted hover:bg-panel-2 hover:text-ink max-sm:hidden"><ArrowLeft size={19} className="rtl:-scale-x-100" /></Link>
        <Button size="sm" className="!h-10" disabled={!canDownload || saving} onClick={download} title={dirty || !id ? t("Save first, then download.") : undefined}><Download size={17} /><span className="max-sm:sr-only">{t("Download PDF")}</span></Button>
        <Button size="sm" className="!h-10" disabled={!id || dirty || saving} onClick={() => setSending(true)} title={dirty || !id ? t("Save first, then send.") : undefined}><Send size={16} className="rtl:-scale-x-100" /><span className="max-sm:sr-only">{t("Send")}</span></Button>
        <Button size="sm" variant="primary" className="!h-10" disabled={saving || (!dirty && !!id)} onClick={save}>{saving ? t("Working…") : t("Save")}</Button>
      </>
    }>
      <div className="mx-auto grid max-w-[1480px] grid-cols-[minmax(0,1fr)] gap-5">
        {sheet === null && <p role="alert" className="rounded-xl bg-accent-soft px-4 py-3 text-[14px] text-danger">{t("The official letterhead isn't uploaded yet, so PDFs can't be downloaded.")}{" "}{profile?.role === "owner" ? <Link href="/settings/#documents" className="font-semibold underline">{t("Add it in Settings")}</Link> : t("Ask the owner to add it in Settings.")}</p>}
        <Segmented label={t("View")} value={view} onChange={setView} className="w-fit xl:hidden" options={[{ value: "edit", label: t("Edit") }, { value: "preview", label: t("Preview") }]} />

        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,0.8fr)]">
          <form className={"grid min-w-0 gap-5 " + (view === "preview" ? "max-xl:hidden" : "")} noValidate onSubmit={(e) => { e.preventDefault(); save(); }}>
            <Card title={t("Document")}>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <Field label={t("Language of the PDF")}>
                  <select value={form.lang} onChange={(e) => change(switchLang(form, e.target.value as DocLang))} className={inp}><option value="ar">{t("Arabic")}</option><option value="en">{t("English")}</option></select>
                </Field>
                <Field label={t("Status")}><select value={form.status} onChange={(e) => setStatus(e.target.value as DocStatus)} className={inp}>{STATUSES[form.kind].map((s) => <option key={s} value={s}>{t(DOC_STATUS_LABEL[s])}</option>)}</select></Field>
                <Field label={t("Currency")}><select value={form.currency} onChange={(e) => change({ currency: e.target.value })} className={inp}>{Object.entries(CURRENCIES).map(([k, v]) => <option key={k} value={k}>{uiLang === "ar" ? `${v.ar} (${k})` : k}</option>)}</select></Field>
                <Field label={t("Date")} error={err("issueDate")}><input type="date" value={form.issueDate} onChange={(e) => change({ issueDate: e.target.value }, "issueDate", "untilDate")} className={cls("issueDate")} /></Field>
                <Field label={t(invoice ? "Due date" : "Valid until")} error={err("untilDate")}><input type="date" value={form.untilDate} onChange={(e) => change({ untilDate: e.target.value }, "untilDate")} className={cls("untilDate")} /></Field>
                {invoice && <Field label={t("Quotation number")} hint={t("Optional")}><input dir="ltr" value={form.reference} onChange={(e) => change({ reference: e.target.value })} maxLength={40} className={inp} /></Field>}
              </div>
            </Card>

            <Card title={t("Client")}>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={t("Client name")} error={err("client")} hint={t(isNewClient ? "New client. They are added to Clients when you save." : "Choose a saved client or write a new name.")}>
                  <input dir={dir} list="saved-clients" autoComplete="off" value={form.client.name} onChange={(e) => setClientName(e.target.value)} maxLength={160} className={cls("client")} />
                  <datalist id="saved-clients">{clients.map((c) => <option key={c.id} value={c.name}>{c.contact ?? ""}</option>)}</datalist>
                </Field>
                <Field label={t("Project")}><input dir={dir} value={form.project} onChange={(e) => change({ project: e.target.value })} maxLength={160} className={inp} /></Field>
                <Field label={t("Contact person")}><input dir={dir} value={form.client.contact} onChange={(e) => setClient("contact", e.target.value)} maxLength={120} className={inp} /></Field>
                <Field label={t("Address")}><input dir={dir} value={form.client.address} onChange={(e) => setClient("address", e.target.value)} maxLength={200} className={inp} /></Field>
                <Field label={t("Phone")}><input dir="ltr" type="tel" value={form.client.phone} onChange={(e) => setClient("phone", e.target.value)} maxLength={40} className={inp} /></Field>
                <Field label={t("Email")}><input dir="ltr" type="email" value={form.client.email} onChange={(e) => setClient("email", e.target.value)} maxLength={160} className={inp} /></Field>
                <Field label={t("Tax number")} hint={t("Optional")}><input dir="ltr" value={form.client.taxNumber} onChange={(e) => setClient("taxNumber", e.target.value)} maxLength={40} className={inp} /></Field>
              </div>
            </Card>

            <Card title={t("Services and prices")}>
              <ul className="grid gap-4">
                {form.items.map((it, i) => (
                  <li key={i} className="grid gap-3 rounded-2xl border border-line p-3 sm:p-4">
                    <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_80px_130px]">
                      <Field label={t("Service")} error={err(`item.${i}.title`)}><input dir={dir} value={it.title} onChange={(e) => setItem(i, { title: e.target.value })} maxLength={160} className={cls(`item.${i}.title`)} /></Field>
                      <Field label={t("Quantity")} error={err(`item.${i}.quantity`)}><input dir="ltr" inputMode="decimal" value={it.quantity} onChange={(e) => setItem(i, { quantity: e.target.value })} maxLength={10} className={cls(`item.${i}.quantity`)} /></Field>
                      <Field label={t("Unit price")} error={err(`item.${i}.unitPrice`)}><input dir="ltr" inputMode="decimal" value={it.unitPrice} onChange={(e) => setItem(i, { unitPrice: e.target.value })} maxLength={16} className={cls(`item.${i}.unitPrice`)} /></Field>
                    </div>
                    <Field label={t("Description")}><textarea dir={dir} value={it.description} onChange={(e) => setItem(i, { description: e.target.value })} maxLength={600} rows={2} className={inputCls + " py-2.5 leading-relaxed"} /></Field>
                    <div className="flex items-center justify-between">
                      <span className="text-[14px] font-semibold"><bdi>{money((num(it.quantity) || 0) * (num(it.unitPrice) || 0))}</bdi></span>
                      <div className="flex">
                        <button type="button" className={iconBtn} disabled={i === 0} onClick={() => moveItem(i, i - 1)} aria-label={t("Move service {n} up", { n: i + 1 })}><ArrowUp size={16} /></button>
                        <button type="button" className={iconBtn} disabled={i === form.items.length - 1} onClick={() => moveItem(i, i + 1)} aria-label={t("Move service {n} down", { n: i + 1 })}><ArrowDown size={16} /></button>
                        <button type="button" className={iconBtn + " hover:!text-danger"} onClick={() => setItems(form.items.filter((_, n) => n !== i))} aria-label={t("Remove service {n}", { n: i + 1 })}><Trash2 size={16} /></button>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
              <Button className="mt-4" onClick={() => change({ items: [...form.items, emptyItem()] })}><Plus size={17} />{t("Add service")}</Button>

              <div className="mt-6 grid gap-4 border-t border-line pt-5 sm:grid-cols-3">
                <Field label={t("Discount (amount)")} error={err("discount")}><input dir="ltr" inputMode="decimal" value={form.discount} onChange={(e) => change({ discount: e.target.value }, "discount")} placeholder="0" maxLength={16} className={cls("discount")} /></Field>
                <div className="grid content-start gap-1.5">
                  <label className="flex items-center gap-2 text-[13px] font-medium"><input type="checkbox" checked={form.tax} onChange={(e) => change({ tax: e.target.checked }, "taxRate")} className="h-4 w-4 accent-accent" />{t("Add VAT (%)")}</label>
                  <input aria-label={t("VAT percentage")} dir="ltr" inputMode="decimal" value={form.taxRate} disabled={!form.tax} onChange={(e) => change({ taxRate: e.target.value }, "taxRate")} maxLength={6} className={cls("taxRate") + " disabled:opacity-50"} />
                  {err("taxRate") && <span className="text-[13px] font-medium text-danger">{err("taxRate")}</span>}
                </div>
              </div>
              <dl className="mt-5 grid gap-1.5 text-[14px]">
                {[[t("Subtotal"), sums.subtotal], ...(sums.discount ? [[t("Discount"), sums.discount]] : []), ...(form.tax ? [[t("VAT"), sums.tax]] : []), ...(sums.paid ? [[t("Total"), sums.total], [t("Amount received"), sums.paid]] : [])].map(([label, n]) => (
                  <div key={String(label)} className="flex justify-between gap-3 text-muted"><dt>{label}</dt><dd><bdi>{money(Number(n))}</bdi></dd></div>
                ))}
                <div className="flex justify-between gap-3 border-t border-line pt-2.5 text-[17px] font-bold"><dt>{t(sums.paid ? "Amount due" : "Total")}</dt><dd><bdi>{money(sums.paid ? sums.due : sums.total)}</bdi></dd></div>
              </dl>
              {err("paid") && <p role="alert" className="mt-3 text-[13px] font-medium text-danger">{err("paid")}</p>}
              {invoice && form.status === "paid" && savedForm?.status !== "paid" && <p className="mt-3 text-[14px] text-muted">{t("When you save, what is left is recorded as a payment dated today. To set its date and method, record the payment instead.")}</p>}
              {invoice && !id && <p className="mt-3 text-[14px] text-muted">{t("Save the invoice, then record its payments here.")}</p>}
            </Card>

            {invoice && id && savedForm && <PaymentsCard id={id} number={shownNumber} saved={savedForm} settings={settings} sheet={sheet} money={money} onChanged={refreshPaid} />}

            <Card title={t("Payment schedule")} description={t("Splits the total into payments. Remove every line to leave it out of the PDF.")}>
              <ul className="grid gap-2">
                {form.schedule.map((p, i) => (
                  <li key={i} className="flex items-center gap-2">
                    <input aria-label={t("Payment {n}", { n: i + 1 })} dir={dir} value={p.label} onChange={(e) => setPart(i, { label: e.target.value })} maxLength={120} className={cls("schedule") + " min-w-0 flex-1"} />
                    <span className="relative w-[84px] shrink-0"><input aria-label={t("Percentage of payment {n}", { n: i + 1 })} dir="ltr" inputMode="decimal" value={p.percent} onChange={(e) => setPart(i, { percent: e.target.value })} maxLength={5} className={cls("schedule") + " pe-8"} /><span className="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-[14px] text-muted" aria-hidden="true">%</span></span>
                    <button type="button" className={iconBtn + " hover:!text-danger"} onClick={() => change({ schedule: form.schedule.filter((_, n) => n !== i) }, "schedule")} aria-label={t("Remove payment {n}", { n: i + 1 })}><Trash2 size={16} /></button>
                  </li>
                ))}
              </ul>
              {err("schedule") && <p className="mt-2 text-[13px] font-medium text-danger">{err("schedule")}</p>}
              <Button size="sm" className="mt-3" onClick={() => change({ schedule: [...form.schedule, { label: "", percent: "" }] }, "schedule")}><Plus size={16} />{t("Add payment")}</Button>
            </Card>

            <Card title={t("Terms")}>
              <Field label={t("One term per line")}><textarea dir={dir} value={form.terms} onChange={(e) => change({ terms: e.target.value })} maxLength={4000} rows={7} className={inputCls + " py-3 leading-relaxed"} /></Field>
              {!invoice && <label className="mt-4 flex items-center gap-2.5 text-[14px] font-medium"><input type="checkbox" checked={form.acceptance} onChange={(e) => change({ acceptance: e.target.checked })} className="h-5 w-5 accent-accent" />{t("Add a place for the client to sign")}</label>}
              {noPayment && <p className="mt-4 rounded-xl bg-panel-2 px-4 py-3 text-[14px] text-muted">{t("Payment details are empty, so this invoice doesn't say where to pay.")}{" "}{profile?.role === "owner" && <Link href="/settings/#documents" className="font-semibold text-ink underline">{t("Add them in Settings")}</Link>}</p>}
            </Card>
            {!invoice && id && (
              <Card title={t("After the client agrees")}>
                <div className="flex flex-wrap gap-2">
                  <Link href={`/documents/contract/?id=${id}`} className={next}><FileSignature size={17} aria-hidden="true" />{t(savedForm?.contract ? "Open the contract" : "Write the contract")}</Link>
                  <Link href={`/work/?quote=${id}`} className={next}><KanbanSquare size={17} aria-hidden="true" />{t("Open its project")}</Link>
                </div>
                <p className="mt-3 text-[14px] text-muted">{t("The contract and the project start from the saved quotation.")}</p>
              </Card>
            )}
            <button type="submit" className="sr-only" tabIndex={-1}>{t("Save")}</button>
          </form>

          <section aria-label={t("Preview")} className={"min-w-0 xl:sticky xl:top-20 xl:max-h-[calc(100vh-6rem)] xl:overflow-y-auto xl:p-1 " + (view === "edit" ? "max-xl:hidden" : "")}>
            {sheet === undefined ? <div className="aspect-[210/297] w-full animate-pulse rounded-2xl bg-panel" /> : <PdfPreview data={data} letterhead={sheet} />}
          </section>
        </div>
      </div>
      <SendDialog id={sending ? id : null} onClose={() => setSending(false)} onSent={refreshPaid} />
    </Shell>
  );
}

export default function DocumentEditPage() {
  return <Suspense fallback={null}><Editor /></Suspense>;
}
