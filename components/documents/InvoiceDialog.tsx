"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { X } from "lucide-react";
import { useI18n } from "@/components/admin/i18n";
import { Button } from "@/components/admin/ui";
import { money } from "@/lib/documents/clients";
import { instalmentsOf, type DocRow } from "@/lib/documents/form";

/** Asks what the invoice made from a quotation is for: one payment of its schedule, or the full amount. */
export function InvoiceDialog({ quotation, invoices, busy, onCreate, onClose }: {
  quotation: DocRow | null; invoices: DocRow[]; busy: boolean; onCreate: (instalment: number | null) => void; onClose: () => void;
}) {
  const { t, lang } = useI18n();
  const dlg = useRef<HTMLDialogElement>(null);
  const parts = useMemo(() => (quotation ? instalmentsOf(quotation) : []), [quotation]);
  const made = useMemo(() => invoices.filter((r) => quotation && r.quotation_id === quotation.id && r.status !== "cancelled"), [invoices, quotation]);
  const whole = made.find((r) => r.data?.instalment == null);
  const forPart = (i: number) => made.find((r) => r.data?.instalment === i);
  const [picked, setPicked] = useState<number | null>(null);

  useEffect(() => {
    const d = dlg.current; if (!d) return;
    if (quotation && !d.open) { setPicked(parts.find((p) => !forPart(p.index))?.index ?? null); d.showModal(); }
    if (!quotation && d.open) d.close();
    // The choice starts at the next payment without an invoice, each time the dialog opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quotation]);

  const num = (r: DocRow) => r.number || t("Temporary number");
  const choices = quotation ? [
    ...parts.map((p) => ({ value: p.index as number | null, title: p.label, note: `${p.percent}%`, amount: p.total, invoice: forPart(p.index) })),
    { value: null, title: t("The full amount"), note: "", amount: Number(quotation.total), invoice: whole },
  ] : [];
  const chosen = choices.find((c) => c.value === picked);
  const twice = chosen?.invoice ? t("There is already an invoice for this: {x}.", { x: num(chosen.invoice) })
    : whole && picked != null ? t("The full amount already has an invoice: {x}.", { x: num(whole) })
    : picked == null && made.length ? t("Some payments already have invoices, so the full amount would be asked for twice.") : "";

  return (
    <dialog ref={dlg} aria-labelledby="inv-title" onCancel={(e) => { e.preventDefault(); if (!busy) onClose(); }} className="m-auto max-h-[90vh] w-[min(94vw,560px)] overflow-hidden rounded-3xl border border-line bg-panel p-0 text-ink backdrop:bg-black/50 [&:not([open])]:hidden">
      {quotation && (
        <div className="flex max-h-[90vh] flex-col">
          <div className="flex items-center justify-between gap-3 border-b border-line px-6 py-4">
            <h2 id="inv-title" className="min-w-0 truncate text-[17px] font-semibold">{t("Invoice from {x}", { x: num(quotation) })}</h2>
            <button type="button" onClick={onClose} disabled={busy} aria-label={t("Close")} className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-muted hover:bg-panel-2 hover:text-ink"><X size={18} /></button>
          </div>
          <fieldset className="grid gap-2 overflow-y-auto p-6">
            <legend className="sr-only">{t("What is this invoice for?")}</legend>
            {choices.map((c) => (
              <label key={String(c.value)} className={"flex cursor-pointer items-center gap-3 rounded-2xl border p-4 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ink " + (picked === c.value ? "border-ink bg-panel-2" : "border-line-strong hover:bg-panel-2/60")}>
                <input type="radio" name="instalment" checked={picked === c.value} onChange={() => setPicked(c.value)} className="h-5 w-5 shrink-0 accent-[var(--ink)]" />
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-bold"><bdi>{c.title}</bdi>{c.note && <span className="ms-2 text-[13px] font-normal text-muted"><bdi>{c.note}</bdi></span>}</span>
                  {c.invoice && <span className="mt-0.5 block text-[13px] text-muted">{t("Invoice made")}: <Link href={`/documents/edit/?id=${c.invoice.id}`} className="font-semibold text-ink underline underline-offset-4"><bdi>{num(c.invoice)}</bdi></Link></span>}
                </span>
                <span className="shrink-0 text-[15px] font-semibold"><bdi>{money(c.amount, quotation.currency, lang)}</bdi></span>
              </label>
            ))}
            {twice && <p role="status" className="mt-1 text-[14px] font-medium text-danger">{twice}</p>}
          </fieldset>
          <div className="flex justify-end gap-2 border-t border-line px-6 py-4">
            <Button variant="ghost" onClick={onClose} disabled={busy}>{t("Cancel")}</Button>
            <Button variant="primary" onClick={() => onCreate(picked)} disabled={busy}>{busy ? t("Working…") : t("Create invoice")}</Button>
          </div>
        </div>
      )}
    </dialog>
  );
}
