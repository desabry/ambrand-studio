"use client";

import { useEffect, useRef, useState } from "react";
import { FileCheck2, Upload } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { getDocSettings, getLetterhead, saveLetterhead } from "@/lib/documents/client";
import { num } from "@/lib/documents/form";
import { useI18n } from "@/components/admin/i18n";
import { Button, Card, Field, inputCls, useToast } from "@/components/admin/ui";

const FIELDS = [
  { key: "account_name", label: "Account name", max: 160, dir: undefined },
  { key: "bank", label: "Bank", max: 160, dir: undefined },
  { key: "account_number", label: "Account number or IBAN", max: 60, dir: "ltr" },
  { key: "instapay", label: "InstaPay address", max: 80, dir: "ltr" },
  { key: "tax_number", label: "The studio's tax number", max: 40, dir: "ltr" },
] as const;

export function DocumentSettingsCard() {
  const { t } = useI18n();
  const toast = useToast();
  const file = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState<Record<string, string> | null>(null);
  const [sheet, setSheet] = useState<"loading" | "none" | "ready">("loading");
  const [taxError, setTaxError] = useState("");
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    getDocSettings().then((s) => setForm({ account_name: s.account_name ?? "", bank: s.bank ?? "", account_number: s.account_number ?? "", instapay: s.instapay ?? "", tax_number: s.tax_number ?? "", tax_rate: String(s.tax_rate) }), (e) => setProblem(e.message));
    getLetterhead().then((b) => setSheet(b ? "ready" : "none"), () => setSheet("none"));
  }, []);

  async function upload(f: File | undefined) {
    if (!f) return;
    setBusy(true);
    try { await saveLetterhead(f); setSheet("ready"); toast("ok", t("Letterhead saved. New PDFs use it.")); }
    catch (e) { toast("error", t(e instanceof Error ? e.message : "Something went wrong.")); }
    setBusy(false);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!form) return;
    const rate = num(form.tax_rate);
    if (!Number.isFinite(rate) || rate > 100) { setTaxError(t("Use a number from 0 to 100.")); return; }
    setBusy(true);
    const row = { ...Object.fromEntries(FIELDS.map(({ key }) => [key, form[key].trim() || null])), tax_rate: rate, updated_at: new Date().toISOString() };
    const { error } = await createClient().from("document_settings").update(row).eq("id", true).select("id").single();
    setBusy(false);
    if (error) toast("error", error.message); else toast("ok", t("Saved. Quotations and invoices use these from now on."));
  }

  const inp = inputCls + " h-11";
  return (
    <Card id="documents" title={t("Quotations and invoices")} description={t("Payment details appear on every invoice, and the tax number on every document. Only the owner and finance can see them here, and empty boxes are left out.")}>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line p-4">
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-[14px] font-semibold">{sheet === "ready" && <FileCheck2 size={17} className="text-good" aria-hidden="true" />}{t("Official letterhead")}</p>
          <p className="mt-0.5 text-[13px] text-muted">{t(sheet === "ready" ? "Uploaded. Page 1 goes under every PDF page, unchanged." : sheet === "none" ? "Not uploaded yet. Choose the A4 letterhead PDF." : "Checking…")}</p>
        </div>
        <input ref={file} type="file" accept="application/pdf" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ""; }} />
        <Button size="sm" disabled={busy || sheet === "loading"} onClick={() => file.current?.click()}><Upload size={16} />{t(sheet === "ready" ? "Replace" : "Upload PDF")}</Button>
      </div>
      {problem ? <p role="alert" className="rounded-xl bg-accent-soft px-4 py-3 text-[14px] text-danger">{problem}</p> : (
        <form onSubmit={save} noValidate className="grid gap-4 sm:grid-cols-2">
          {FIELDS.map(({ key, label, max, dir }) => (
            <Field key={key} label={t(label)}><input dir={dir} value={form?.[key] ?? ""} disabled={!form} onChange={(e) => setForm({ ...form!, [key]: e.target.value })} maxLength={max} autoComplete="off" className={inp} /></Field>
          ))}
          <Field label={t("Default VAT (%)")} error={taxError} hint={t("Used for new documents. Write 0 to leave VAT off. You can change it in each one.")}><input dir="ltr" inputMode="decimal" value={form?.tax_rate ?? ""} disabled={!form} onChange={(e) => { setForm({ ...form!, tax_rate: e.target.value }); setTaxError(""); }} maxLength={6} className={inp + (taxError ? " !border-accent" : "")} /></Field>
          <div className="sm:col-span-2"><Button type="submit" variant="dark" disabled={busy || !form}>{busy ? t("Saving…") : t("Save payment details")}</Button></div>
        </form>
      )}
    </Card>
  );
}
