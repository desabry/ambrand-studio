"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Copy, Download, FileCheck2, Plus, ReceiptText, Send, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/components/admin/auth";
import { useI18n } from "@/components/admin/i18n";
import { Shell } from "@/components/admin/Shell";
import { ConfirmDialog, Empty, SearchBox, Segmented, useToast } from "@/components/admin/ui";
import { PendingTag } from "@/components/admin/SyncBar";
import { useSynced } from "@/lib/offline/engine";
import { DocStatusPill } from "@/components/documents/DocStatusPill";
import { SendDialog } from "@/components/documents/SendDialog";
import { InvoiceDialog } from "@/components/documents/InvoiceDialog";
import { buildPdf, DOC_COLS, downloadPdf, getDocSettings, getLetterhead } from "@/lib/documents/client";
import { CURRENCIES, fromRow, instalmentInvoice, invoiceFrom, newForm, toDocData, toRow, type DocRow } from "@/lib/documents/form";
import type { DocKind } from "@/lib/documents/types";

const TAB_KEY = "ambrand-admin-docs-tab";

export default function DocumentsPage() {
  const supabase = createClient();
  const router = useRouter();
  const toast = useToast();
  const { t, lang, locale } = useI18n();
  const { profile } = useAuth();
  const allowed = profile?.role === "owner" || profile?.role === "finance";
  const [rows, setRows] = useState<DocRow[] | null>(null);
  const [error, setError] = useState("");
  const [kind, setKind] = useState<DocKind>("quotation");
  const [q, setQ] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<DocRow | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [invoicing, setInvoicing] = useState<DocRow | null>(null);
  const [sending, setSending] = useState<string | null>(null);

  useEffect(() => { try { if (sessionStorage.getItem(TAB_KEY) === "invoice") setKind("invoice"); } catch {} }, []);
  const pickKind = (k: DocKind) => { setKind(k); try { sessionStorage.setItem(TAB_KEY, k); } catch {} };

  const load = useCallback(async () => {
    const { data, error } = await supabase.from("documents").select(DOC_COLS).order("created_at", { ascending: false });
    if (error) { setError(error.message); setRows([]); return; }
    setError("");
    setRows((data as unknown as DocRow[]) ?? []);
  }, [supabase]);
  useEffect(() => { if (allowed) load(); }, [allowed, load]);
  useSynced(() => { if (allowed) load(); });
  // The database gives the number, so a document written offline waits for it.
  const num = (r: { number: string }) => r.number || t("Temporary number");

  const ofKind = useMemo(() => (rows ?? []).filter((r) => r.kind === kind), [rows, kind]);
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? ofKind.filter((r) => `${r.number} ${r.client_name} ${r.data?.project ?? ""}`.toLowerCase().includes(s)) : ofKind;
  }, [ofKind, q]);
  const count = (k: DocKind) => (rows ?? []).filter((r) => r.kind === k).length;

  async function download(r: DocRow) {
    setBusyId(r.id);
    try {
      const [sheet, settings] = await Promise.all([getLetterhead(), getDocSettings()]);
      if (!sheet) toast("error", t("Add the official letterhead in Settings first."));
      else downloadPdf(await buildPdf(toDocData(fromRow(r), num(r), settings), sheet), `${num(r)}.pdf`);
    } catch (e) { toast("error", e instanceof Error ? e.message : t("The PDF couldn't be made.")); }
    setBusyId(null);
  }

  /** Saves a new draft made from an existing document and opens it. */
  async function createFrom(r: DocRow, as: "copy" | "invoice", instalment: number | null = null) {
    setBusyId(r.id);
    let form = instalment == null ? invoiceFrom(r) : instalmentInvoice(r, instalment);
    if (as === "copy") {
      const fresh = newForm(r.kind, r.lang, 0);
      form = { ...fromRow(r), status: "draft", issueDate: fresh.issueDate, untilDate: fresh.untilDate, paid: "", reference: "", instalment: undefined, contract: undefined };
    }
    const { data, error } = await supabase.from("documents").insert({ ...toRow(form), quotation_id: as === "invoice" ? r.id : null, client_id: r.client_id }).select("id,number").single();
    setBusyId(null);
    if (error) { toast("error", error.message); return; }
    toast("ok", t("{x} created as a draft.", { x: num(data) }));
    router.push(`/documents/edit/?id=${data.id}`);
  }

  async function confirmDelete() {
    if (!toDelete) return;
    setDeleting(true);
    const { error } = await supabase.from("documents").delete().eq("id", toDelete.id);
    setDeleting(false);
    if (error) { toast("error", error.message); return; }
    setRows((xs) => (xs ?? []).filter((x) => x.id !== toDelete.id));
    toast("ok", t("{x} deleted.", { x: num(toDelete) }));
    setToDelete(null);
  }

  if (profile && !allowed) return <Shell title={t("Quotations and invoices")}><div className="mx-auto max-w-md rounded-3xl border border-line bg-panel p-8 text-center text-[15px] text-muted">{t("Quotations and invoices are open to the studio owner and finance.")}</div></Shell>;

  const cta = "inline-flex h-11 shrink-0 items-center gap-2 rounded-xl bg-accent px-4 text-[14px] font-bold text-accent-ink transition-colors hover:bg-[#BD1E24]";
  const cols = "sm:grid sm:grid-cols-[minmax(0,1fr)_150px_auto] sm:items-center sm:gap-5 xl:grid-cols-[minmax(0,1.6fr)_120px_120px_170px_110px_208px]";
  const iconBtn = "grid h-10 w-10 place-items-center rounded-xl text-muted transition-colors hover:bg-panel-2 hover:text-ink disabled:opacity-40";
  const date = (iso: string) => new Date(iso + "T00:00:00").toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" });
  const money = (r: DocRow) => `${Number(r.total).toLocaleString("en-US", { minimumFractionDigits: 2 })} ${CURRENCIES[r.currency]?.[lang] ?? r.currency}`;
  const newLink = <Link href={`/documents/edit/?kind=${kind}`} className={cta}><Plus size={18} aria-hidden="true" />{t(kind === "invoice" ? "New invoice" : "New quotation")}</Link>;

  return (
    <Shell title={t("Quotations and invoices")}>
      <div className="mx-auto grid max-w-[1320px] grid-cols-[minmax(0,1fr)] gap-5">
        <div className="flex min-w-0 flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <Segmented<DocKind> label={t("Document type")} value={kind} onChange={pickKind} className="self-start"
            options={[{ value: "quotation", label: t("Quotations"), count: count("quotation") }, { value: "invoice", label: t("Invoices"), count: count("invoice") }]} />
          <div className="flex gap-2">
            <SearchBox label={t("Search documents")} placeholder={t("Search number or client")} value={q} onChange={setQ} className="min-w-0 flex-1 lg:w-64" />
            {newLink}
          </div>
        </div>

        {error && <p role="alert" className="rounded-xl bg-accent-soft px-4 py-3 text-[14px] text-danger">{error}</p>}

        {!rows ? (
          <div className="grid gap-px overflow-hidden rounded-3xl border border-line bg-panel" aria-busy="true">{[0, 1, 2].map((i) => <div key={i} className="m-4 h-12 animate-pulse rounded-xl bg-panel-2" />)}</div>
        ) : error ? null : ofKind.length === 0 ? (
          <Empty icon={<ReceiptText size={22} />} title={t(kind === "invoice" ? "No invoices yet" : "No quotations yet")}
            body={t(kind === "invoice" ? "Create one from scratch, or turn a quotation into an invoice." : "Write your first quotation. It comes out as a PDF on the studio letterhead.")} action={newLink} />
        ) : shown.length === 0 ? (
          <p className="rounded-3xl border border-line bg-panel px-6 py-12 text-center text-[15px] text-muted">{t("Nothing matches this search.")}</p>
        ) : (
          <div className="min-w-0 overflow-hidden rounded-3xl border border-line bg-panel">
            <div className={"hidden border-b border-line bg-panel-2 px-5 py-3 text-[13px] text-muted xl:!grid " + cols} aria-hidden="true">
              <span>{t("Client")}</span><span>{t("Date")}</span><span>{t(kind === "invoice" ? "Due date" : "Valid until")}</span><span>{t("Total")}</span><span>{t("Status")}</span><span />
            </div>
            <ul className="divide-y divide-line">
              {shown.map((r) => (
                <li key={r.id} className={"px-4 py-3.5 transition-colors hover:bg-panel-2/60 sm:px-5 " + cols}>
                  <Link href={`/documents/edit/?id=${r.id}`} className="group block min-w-0">
                    <span className="block truncate text-[16px] font-bold underline-offset-4 group-hover:underline"><bdi>{r.client_name}</bdi></span>
                    <span className="mt-0.5 block truncate text-[13px] text-muted"><bdi>{num(r)}</bdi><PendingTag show={r._pending} />{r.data?.project ? <> · <bdi>{r.data.project}</bdi></> : null}</span>
                  </Link>
                  <span className="hidden text-[14px] text-muted xl:block">{date(r.issue_date)}</span>
                  <span className="hidden text-[14px] text-muted xl:block">{date(r.until_date)}</span>
                  <span className="mt-2 block text-[15px] font-semibold sm:mt-0"><bdi>{money(r)}</bdi><span className="mt-1 hidden sm:block xl:hidden"><DocStatusPill kind={r.kind} status={r.status} until={r.until_date} /></span></span>
                  <span className="hidden xl:block"><DocStatusPill kind={r.kind} status={r.status} until={r.until_date} /></span>
                  <div className="mt-1 flex items-center justify-between sm:mt-0 sm:justify-end">
                    <span className="sm:hidden"><DocStatusPill kind={r.kind} status={r.status} until={r.until_date} /></span>
                    <div className="flex">
                      <button type="button" disabled={busyId === r.id} onClick={() => setSending(r.id)} className={iconBtn} aria-label={t("Send {x}", { x: num(r) })} title={t("Send to the client")}><Send size={17} className="rtl:-scale-x-100" /></button>
                      {r.kind === "quotation" && <button type="button" disabled={busyId === r.id} onClick={() => (r.data?.schedule?.length || (rows ?? []).some((x) => x.quotation_id === r.id) ? setInvoicing(r) : createFrom(r, "invoice"))} className={iconBtn} aria-label={t("Turn {x} into an invoice", { x: num(r) })} title={t("Turn into invoice")}><FileCheck2 size={18} /></button>}
                      <button type="button" disabled={busyId === r.id} onClick={() => download(r)} className={iconBtn} aria-label={t("Download {x} as PDF", { x: num(r) })} title={t("Download PDF")}><Download size={18} /></button>
                      <button type="button" disabled={busyId === r.id} onClick={() => createFrom(r, "copy")} className={iconBtn} aria-label={t("Duplicate {x}", { x: num(r) })} title={t("Duplicate")}><Copy size={17} /></button>
                      <button type="button" disabled={busyId === r.id} onClick={() => setToDelete(r)} className={iconBtn + " hover:!text-danger"} aria-label={t("Delete {x}", { x: num(r) })} title={t("Delete")}><Trash2 size={17} /></button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
      <SendDialog id={sending} onClose={() => setSending(null)} onSent={load} />
      <InvoiceDialog quotation={invoicing} invoices={rows ?? []} busy={!!invoicing && busyId === invoicing.id} onClose={() => setInvoicing(null)} onCreate={(n) => createFrom(invoicing!, "invoice", n)} />
      <ConfirmDialog open={!!toDelete} title={t("Delete {x}?", { x: toDelete ? num(toDelete) : "" })}
        body={t("This can't be undone, and its number won't be used again. To keep a record, change its status instead.")}
        confirmLabel={t("Delete")} busy={deleting} onConfirm={confirmDelete} onCancel={() => setToDelete(null)} />
    </Shell>
  );
}
