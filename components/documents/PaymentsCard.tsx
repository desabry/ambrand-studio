"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Download, Plus, Trash2, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useI18n } from "@/components/admin/i18n";
import { PendingTag } from "@/components/admin/SyncBar";
import { Button, Card, ConfirmDialog, Field, inputCls, useToast } from "@/components/admin/ui";
import { useSynced } from "@/lib/offline/engine";
import { buildPdf, downloadPdf } from "@/lib/documents/client";
import { formTotals, num, today, toDocData, type DocForm, type DocSettings } from "@/lib/documents/form";
import { byDate, METHOD_LABEL, METHODS, PAYMENT_COLS, type Method, type Payment } from "@/lib/documents/payments";

type Form = { amount: string; paid_on: string; method: Method; note: string };
const REASON: Record<string, string> = { paid_over: "This is more than what is left to pay.", invalid: "A cancelled invoice can't take payments." };

/** The payments of a saved invoice. The database adds them up; `onChanged` reads the new amount and status back. */
export function PaymentsCard({ id, number, saved, settings, sheet, money, onChanged }: {
  id: string; number: string; saved: DocForm; settings: DocSettings | null; sheet: ArrayBuffer | null | undefined; money: (n: number) => string; onChanged: () => Promise<void>;
}) {
  const supabase = createClient();
  const toast = useToast();
  const { t, locale } = useI18n();
  const dlg = useRef<HTMLDialogElement>(null);
  const [rows, setRows] = useState<Payment[] | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [toDelete, setToDelete] = useState<Payment | null>(null);

  const load = useCallback(async () => {
    const { data, error } = await supabase.from("document_payments").select(PAYMENT_COLS).eq("document_id", id).order("created_at");
    if (error) toast("error", error.message);
    setRows(((data as unknown as Payment[]) ?? []).sort(byDate));
  }, [supabase, id, toast]);
  // The amount received can also change when the invoice itself is saved.
  useEffect(() => { load(); }, [load, saved.paid]);
  useSynced(() => { void load(); void onChanged(); });

  useEffect(() => {
    const d = dlg.current; if (!d) return;
    if (form && !d.open) d.showModal();
    if (!form && d.open) d.close();
  }, [form]);

  const sums = useMemo(() => formTotals(saved), [saved]);
  const date = (iso: string) => new Date(iso + "T00:00:00").toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" });
  const open = () => { setError(""); setForm({ amount: String(sums.due), paid_on: today(), method: "bank", note: "" }); };

  async function save(e: React.FormEvent) {
    e.preventDefault();
    e.stopPropagation(); // the card sits inside the invoice's own form
    if (!form) return;
    const amount = Math.round(num(form.amount) * 100) / 100;
    if (!(amount > 0)) { setError(t("Use a number above 0.")); return; }
    if (amount > sums.due) { setError(t(REASON.paid_over)); return; }
    setBusy("save");
    const { error } = await supabase.from("document_payments").insert({ document_id: id, amount, paid_on: form.paid_on || today(), method: form.method, note: form.note.trim() || null }).select("id").single();
    setBusy("");
    if (error) { setError(t(REASON[error.message] ?? error.message)); return; }
    setForm(null);
    toast("ok", t("Payment recorded."));
    await Promise.all([load(), onChanged()]);
  }

  async function remove() {
    if (!toDelete) return;
    setBusy("delete");
    const { error } = await supabase.from("document_payments").delete().eq("id", toDelete.id);
    setBusy("");
    setToDelete(null);
    if (error) { toast("error", error.message); return; }
    toast("ok", t("Payment deleted."));
    await Promise.all([load(), onChanged()]);
  }

  async function receipt(p: Payment) {
    if (!sheet || !rows) return;
    setBusy(p.id);
    try {
      const doc = toDocData(saved, number, settings);
      const before = rows.slice(0, rows.indexOf(p)).reduce((s, x) => s + Number(x.amount), 0);
      const no = p.number || t("Temporary number");
      downloadPdf(await buildPdf({
        kind: "receipt", lang: doc.lang, number: no, date: p.paid_on, invoice: number, client: doc.client, taxNumber: doc.taxNumber, project: doc.project, currency: doc.currency,
        amount: Number(p.amount), method: p.method, note: p.note ?? undefined, total: sums.total, before,
      }, sheet), `${no}.pdf`);
    } catch (e) { toast("error", e instanceof Error ? e.message : t("The PDF couldn't be made.")); }
    setBusy("");
  }

  const inp = inputCls + " h-11";
  const iconBtn = "grid h-10 w-10 shrink-0 place-items-center rounded-xl text-muted transition-colors hover:bg-panel-2 hover:text-ink disabled:opacity-40";
  const canAdd = sums.due > 0 && saved.status !== "cancelled";

  return (
    <Card title={t("Payments")} description={t("Each payment has its own receipt on the letterhead.")} actions={canAdd ? <Button size="sm" variant="dark" onClick={open}><Plus size={16} aria-hidden="true" />{t("Record a payment")}</Button> : undefined}>
      <dl className="grid grid-cols-3 gap-3 border-b border-line pb-4">
        {([["Total", sums.total], ["Amount received", sums.paid], ["Left to pay", sums.due]] as const).map(([label, n]) => (
          <div key={label} className="min-w-0"><dt className="text-[13px] text-muted">{t(label)}</dt><dd className="mt-0.5 text-[15px] font-bold sm:text-[17px]"><bdi>{money(n)}</bdi></dd></div>
        ))}
      </dl>
      {!rows ? <div className="mt-4 h-14 animate-pulse rounded-xl bg-panel-2" aria-busy="true" /> : rows.length === 0 ? <p className="mt-4 text-[14px] text-muted">{t("No payments yet.")}</p> : (
        <ul className="divide-y divide-line">
          {rows.map((p) => {
            const name = p.number || t("Temporary number");
            return (
              <li key={p.id} className="flex items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="text-[15px] font-bold"><bdi dir="ltr">{Number(p.amount) < 0 ? "−" : ""}</bdi><bdi>{money(Math.abs(Number(p.amount)))}</bdi><PendingTag show={p._pending} /></p>
                  <p className="mt-0.5 text-[13px] text-muted [overflow-wrap:anywhere]">
                    <bdi>{date(p.paid_on)}</bdi> · {t(Number(p.amount) < 0 ? "Correction" : p.method ? METHOD_LABEL[p.method] : "Method not recorded")} · <bdi className="whitespace-nowrap">{name}</bdi>{p.note && <> · <bdi>{p.note}</bdi></>}
                  </p>
                </div>
                <div className="flex shrink-0">
                  {Number(p.amount) > 0 && <button type="button" className={iconBtn} disabled={!sheet || busy === p.id} onClick={() => receipt(p)} aria-label={t("Download receipt {x}", { x: name })} title={t("Download receipt")}><Download size={18} /></button>}
                  <button type="button" className={iconBtn + " hover:!text-danger"} onClick={() => setToDelete(p)} aria-label={t("Delete payment {x}", { x: name })} title={t("Delete")}><Trash2 size={17} /></button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {createPortal(<dialog ref={dlg} aria-labelledby="pay-title" onCancel={(e) => { e.preventDefault(); if (!busy) setForm(null); }} className="m-auto w-[min(94vw,520px)] rounded-3xl border border-line bg-panel p-0 text-ink backdrop:bg-black/50 [&:not([open])]:hidden">
        {form && (
          <form onSubmit={save} noValidate>
            <div className="flex items-center justify-between gap-3 border-b border-line px-6 py-4">
              <h2 id="pay-title" className="text-[17px] font-semibold">{t("Record a payment")}</h2>
              <button type="button" onClick={() => setForm(null)} disabled={!!busy} aria-label={t("Close")} className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-muted hover:bg-panel-2 hover:text-ink"><X size={18} /></button>
            </div>
            <div className="grid gap-4 p-6 sm:grid-cols-2">
              <Field label={t("Amount")} error={error} hint={t("Left to pay: {x}", { x: money(sums.due) })}><input dir="ltr" inputMode="decimal" value={form.amount} onChange={(e) => { setForm({ ...form, amount: e.target.value }); setError(""); }} maxLength={16} className={inp + (error ? " !border-accent" : "")} /></Field>
              <Field label={t("Payment date")}><input type="date" value={form.paid_on} onChange={(e) => setForm({ ...form, paid_on: e.target.value })} className={inp} /></Field>
              <Field label={t("Payment method")} className="sm:col-span-2"><select value={form.method} onChange={(e) => setForm({ ...form, method: e.target.value as Method })} className={inp}>{METHODS.map((m) => <option key={m} value={m}>{t(METHOD_LABEL[m])}</option>)}</select></Field>
              <Field label={t("Note")} hint={t("Optional. Shown on the receipt, for example the transfer number.")} className="sm:col-span-2"><input dir="auto" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} maxLength={300} className={inp} /></Field>
            </div>
            <div className="flex justify-end gap-2 border-t border-line px-6 py-4">
              <Button variant="ghost" onClick={() => setForm(null)} disabled={!!busy}>{t("Cancel")}</Button>
              <Button type="submit" variant="primary" disabled={!!busy}>{busy ? t("Saving…") : t("Save payment")}</Button>
            </div>
          </form>
        )}
      </dialog>, document.body)}
      <ConfirmDialog open={!!toDelete} title={t("Delete this payment?")} body={t("{x} is taken off the amount received, and its receipt number isn't used again.", { x: toDelete ? money(Number(toDelete.amount)) : "" })}
        confirmLabel={t("Delete payment")} busy={busy === "delete"} onConfirm={remove} onCancel={() => setToDelete(null)} />
    </Card>
  );
}
