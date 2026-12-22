"use client";

import Link from "next/link";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, Download } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/components/admin/auth";
import { useI18n } from "@/components/admin/i18n";
import { Shell } from "@/components/admin/Shell";
import { Button, Card, ConfirmDialog, Field, inputCls, Segmented, useToast } from "@/components/admin/ui";
import { PdfPreview } from "@/components/documents/PdfPreview";
import { buildPdf, DOC_COLS, downloadPdf, getDocSettings, getLetterhead } from "@/lib/documents/client";
import { clausesOf, contractNumber, DEFAULT_CLAUSES, toContract, type ContractForm } from "@/lib/documents/contract";
import { today, type DocRow, type DocSettings } from "@/lib/documents/form";

function Contract() {
  const supabase = createClient();
  const toast = useToast();
  const { t } = useI18n();
  const id = useSearchParams().get("id");
  const { profile } = useAuth();
  const isOwner = profile?.role === "owner";
  const allowed = isOwner || profile?.role === "finance";
  const [row, setRow] = useState<DocRow | null>(null);
  const [settings, setSettings] = useState<DocSettings | null>(null);
  const [sheet, setSheet] = useState<ArrayBuffer | null | undefined>(undefined);
  const [form, setForm] = useState<ContractForm | null>(null);
  const [saved, setSaved] = useState("");
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState("");
  const [view, setView] = useState<"edit" | "preview">("edit");
  const [confirm, setConfirm] = useState(false);

  useEffect(() => {
    if (!allowed) return;
    let live = true;
    (async () => {
      try {
        const [s, d] = await Promise.all([getDocSettings(), supabase.from("documents").select(DOC_COLS).eq("id", id ?? "").eq("kind", "quotation").maybeSingle()]);
        if (!live) return;
        if (d.error) throw new Error(d.error.message);
        if (!d.data) { setProblem("This document wasn't found. It may have been deleted."); return; }
        const r = d.data as unknown as DocRow;
        const c = r.data?.contract;
        setRow(r); setSettings(s); setSaved(c ? JSON.stringify(c) : "");
        setForm(c ?? { date: today(), duration: "", clientRep: r.data?.client?.contact ?? "", studioRep: "", clauses: s[`contract_${r.lang}`] ?? DEFAULT_CLAUSES[r.lang] });
      } catch (e) { if (live) setProblem(e instanceof Error ? e.message : "Something went wrong."); }
    })();
    getLetterhead().then((b) => live && setSheet(b), () => live && setSheet(null));
    return () => { live = false; };
  }, [allowed, id, supabase]);

  const dirty = !!form && JSON.stringify(form) !== saved;
  const quote = row?.number || t("Temporary number");
  const number = contractNumber(quote);
  const data = useMemo(() => (row && form ? toContract(row, { ...form, date: form.date || today() }, settings, quote) : null), [row, form, settings, quote]);
  const title = row ? t("Contract {x}", { x: number }) : t("Contract");

  if (profile && !allowed) return <Shell title={title}><p className="mx-auto max-w-md rounded-3xl border border-line bg-panel p-8 text-center text-[15px] text-muted">{t("Quotations and invoices are open to the studio owner and finance.")}</p></Shell>;
  if (problem) return <Shell title={title}><div className="mx-auto grid max-w-md gap-4 rounded-3xl border border-line bg-panel p-8 text-center text-[15px] text-muted"><p role="alert">{t(problem)}</p><Link href="/documents/" className="font-semibold text-ink underline">{t("Back to the list")}</Link></div></Shell>;
  if (!form || !data || !row) return <Shell title={title}><div className="mx-auto h-96 max-w-[1400px] animate-pulse rounded-3xl bg-panel" aria-busy="true" /></Shell>;

  const set = (k: keyof ContractForm, v: string) => setForm({ ...form, [k]: v });
  async function save() {
    if (!form || !row) return false;
    setBusy("save");
    // The quotation may have changed since this page opened: only the contract part is replaced.
    const now = await supabase.from("documents").select("data").eq("id", row.id).single();
    const res = now.error ? now : await supabase.from("documents").update({ data: { ...(now.data.data as object), contract: form } }).eq("id", row.id).select("id").single();
    setBusy("");
    if (res.error) { toast("error", res.error.message); return false; }
    setSaved(JSON.stringify(form));
    toast("ok", t("Contract saved."));
    return true;
  }
  async function download() {
    if (!sheet || !data || (dirty && !(await save()))) return;
    setBusy("pdf");
    try { downloadPdf(await buildPdf(data, sheet), `${number}.pdf`); } catch (e) { toast("error", e instanceof Error ? e.message : t("The PDF couldn't be made.")); }
    setBusy("");
  }
  async function saveTemplate() {
    if (!form || !row) return;
    setBusy("template");
    const { error } = await supabase.from("document_settings").update({ [`contract_${row.lang}`]: form.clauses.trim() || null }).eq("id", true).select("id").single();
    setBusy(""); setConfirm(false);
    if (error) toast("error", error.message); else toast("ok", t("New contracts start from this text."));
  }

  const dir = row.lang === "ar" ? "rtl" : "ltr";
  const inp = inputCls + " h-11";
  return (
    <Shell title={title} actions={
      <>
        <Link href={`/documents/edit/?id=${row.id}`} aria-label={t("Back to the quotation")} title={t("Back to the quotation")} className="grid h-10 w-10 place-items-center rounded-xl text-muted hover:bg-panel-2 hover:text-ink max-sm:hidden"><ArrowLeft size={19} className="rtl:-scale-x-100" /></Link>
        <Button size="sm" className="!h-10" disabled={!sheet || !!busy} onClick={download}><Download size={17} /><span className="max-sm:sr-only">{t("Download PDF")}</span></Button>
        <Button size="sm" variant="primary" className="!h-10" disabled={!dirty || !!busy} onClick={save}>{busy === "save" ? t("Working…") : t("Save")}</Button>
      </>
    }>
      <div className="mx-auto grid max-w-[1480px] grid-cols-[minmax(0,1fr)] gap-5">
        {sheet === null && <p role="alert" className="rounded-xl bg-accent-soft px-4 py-3 text-[14px] text-danger">{t("Add the official letterhead in Settings first.")}</p>}
        <Segmented label={t("View")} value={view} onChange={setView} className="w-fit xl:hidden" options={[{ value: "edit", label: t("Edit") }, { value: "preview", label: t("Preview") }]} />
        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,0.8fr)]">
          <form noValidate onSubmit={(e) => { e.preventDefault(); void save(); }} className={"grid min-w-0 gap-5 " + (view === "preview" ? "max-xl:hidden" : "")}>
            <Card title={t("Contract details")} description={t("The client, services, prices and payments come from quotation {x}. To change them, edit the quotation.", { x: quote })}>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={t("Contract date")}><input type="date" value={form.date} onChange={(e) => set("date", e.target.value)} className={inp} /></Field>
                <Field label={t("How long the work takes")} hint={t("For example: 30 working days.")}><input dir={dir} value={form.duration} onChange={(e) => set("duration", e.target.value)} maxLength={120} className={inp} /></Field>
                <Field label={t("Who signs for the studio")}><input dir={dir} value={form.studioRep} onChange={(e) => set("studioRep", e.target.value)} maxLength={120} className={inp} /></Field>
                <Field label={t("Who signs for the client")}><input dir={dir} value={form.clientRep} onChange={(e) => set("clientRep", e.target.value)} maxLength={120} className={inp} /></Field>
              </div>
            </Card>
            <Card title={t("Clauses")} description={t("Leave an empty line between clauses. The first line of each one is its title.")}>
              <p className="mb-4 rounded-xl bg-panel-2 px-4 py-3 text-[14px]">{t("This is a starting text, not legal advice. Have a lawyer review it before you use it with a client.")}</p>
              <textarea dir={dir} aria-label={t("Clauses")} value={form.clauses} onChange={(e) => set("clauses", e.target.value)} maxLength={20000} rows={24} className={inputCls + " py-3 leading-relaxed"} />
              <p className="mt-2 text-[13px] text-muted">{t("Clauses: {n}", { n: clausesOf(form.clauses).length })}</p>
              <div className="mt-4 flex flex-wrap gap-2">
                {isOwner && <Button size="sm" disabled={!!busy} onClick={() => setConfirm(true)}>{t("Use this text for new contracts")}</Button>}
                <Button size="sm" variant="ghost" disabled={form.clauses === DEFAULT_CLAUSES[row.lang]} onClick={() => set("clauses", DEFAULT_CLAUSES[row.lang])}>{t("Bring back the original text")}</Button>
              </div>
            </Card>
            <button type="submit" className="sr-only" tabIndex={-1}>{t("Save")}</button>
          </form>
          <section aria-label={t("Preview")} className={"min-w-0 xl:sticky xl:top-20 xl:max-h-[calc(100vh-6rem)] xl:overflow-y-auto xl:p-1 " + (view === "edit" ? "max-xl:hidden" : "")}>
            {sheet === undefined ? <div className="aspect-[210/297] w-full animate-pulse rounded-2xl bg-panel" /> : <PdfPreview data={data} letterhead={sheet} />}
          </section>
        </div>
      </div>
      <ConfirmDialog open={confirm} title={t("Use this text for new contracts?")} body={t("Every new contract in this language starts from it. Contracts you already saved don't change.")} confirmLabel={t("Use this text")} busy={busy === "template"} onConfirm={saveTemplate} onCancel={() => setConfirm(false)} />
    </Shell>
  );
}

export default function ContractPage() {
  return <Suspense fallback={null}><Contract /></Suspense>;
}
