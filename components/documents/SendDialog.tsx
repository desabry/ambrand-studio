"use client";

import { useEffect, useState } from "react";
import { Copy, Download, Mail, MessageCircle, Share2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useI18n } from "@/components/admin/i18n";
import { FormDialog } from "@/components/admin/FormDialog";
import { Field, inputCls, Segmented, useToast } from "@/components/admin/ui";
import { buildPdf, DOC_COLS, downloadPdf, getDocSettings, getLetterhead } from "@/lib/documents/client";
import { fromRow, toDocData, today, type DocRow } from "@/lib/documents/form";
import { CHANNEL_LABEL, messageFor, type Channel, type SendKind, type SentMessage } from "@/lib/documents/messages";
import { waDigits, waLink } from "@/lib/studio";

/** Opens WhatsApp, the mail app or the phone's share sheet with the message ready, and keeps a note of when it was sent. The person presses send there. */
export function SendDialog({ id, onClose, onSent }: { id: string | null; onClose: () => void; onSent: () => void }) {
  const supabase = createClient();
  const toast = useToast();
  const { t, locale } = useI18n();
  const [row, setRow] = useState<DocRow | null>(null);
  const [log, setLog] = useState<SentMessage[]>([]);
  const [kind, setKind] = useState<SendKind>("sent");
  const [text, setText] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [canShare, setCanShare] = useState(false);

  useEffect(() => {
    setRow(null); setFile(null); setLog([]);
    if (!id) return;
    let live = true;
    (async () => {
      const [d, m] = await Promise.all([supabase.from("documents").select(DOC_COLS).eq("id", id).single(), supabase.from("document_messages").select("id,document_id,kind,channel,created_at").eq("document_id", id).order("created_at", { ascending: false })]);
      if (!live) return;
      if (d.error) { toast("error", d.error.message); onClose(); return; }
      const r = d.data as unknown as DocRow, k: SendKind = r.status === "draft" ? "sent" : "reminder";
      setRow(r); setKind(k); setText(messageFor(r, k, today()).text); setPhone(r.data?.client?.phone ?? ""); setEmail(r.data?.client?.email ?? "");
      setLog((m.data as SentMessage[]) ?? []);
      // Made now: sharing has to start right at the tap.
      const [sheet, settings] = await Promise.all([getLetterhead(), getDocSettings()]);
      if (!sheet || !live || !r.number) return;
      const pdf = new File([await buildPdf(toDocData(fromRow(r), r.number, settings), sheet)], `${r.number}.pdf`, { type: "application/pdf" });
      if (live) { setFile(pdf); setCanShare(!!navigator.canShare?.({ files: [pdf] })); }
    })().catch((e) => live && toast("error", e instanceof Error ? e.message : String(e)));
    return () => { live = false; };
    // Only another document starts this again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  if (!id) return null;
  const pick = (k: SendKind) => { setKind(k); if (row) setText(messageFor(row, k, today()).text); };

  async function record(channel: Channel) {
    if (!row) return;
    const { data, error } = await supabase.from("document_messages").insert({ document_id: row.id, kind, channel }).select("id,document_id,kind,channel,created_at").single();
    if (error) { toast("error", error.message); return; }
    setLog((xs) => [data as SentMessage, ...xs]);
    if (row.status === "draft") {
      const { error } = await supabase.from("documents").update({ status: "sent" }).eq("id", row.id).select("id").single();
      if (error) { toast("error", error.message); return; }
      setRow({ ...row, status: "sent" });
      toast("ok", t("{x} is now marked as sent to the client.", { x: row.number || t("Temporary number") }));
    }
    onSent();
  }
  async function share() {
    if (!file) return;
    try { await navigator.share({ files: [file], text }); await record("share"); } catch (e) { if ((e as Error).name !== "AbortError") toast("error", t("Couldn't share the file. Download it instead.")); }
  }
  async function copy() {
    try { await navigator.clipboard.writeText(text); toast("ok", t("Message copied.")); } catch { toast("error", t("Couldn't copy. Select the text and copy it by hand.")); }
  }

  const act = "inline-flex h-12 items-center justify-center gap-2 rounded-xl px-4 text-[15px] font-bold transition-colors aria-disabled:pointer-events-none aria-disabled:opacity-40 disabled:opacity-40";
  const outline = act + " border border-line-strong hover:bg-panel-2";
  const mailOk = /^\S+@\S+\.\S+$/.test(email.trim());
  const subject = row ? messageFor(row, kind, today()).subject : "";
  const settled = row && ["paid", "cancelled", "rejected"].includes(row.status);
  return (
    <FormDialog open title={row ? t("Send {x}", { x: row.number || t("Temporary number") }) : t("Send to the client")} width={620} onClose={onClose}>
      {!row ? <div className="h-64 animate-pulse rounded-2xl bg-panel-2" aria-busy="true" /> : (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
          {!row.number && <p role="alert" className="rounded-xl bg-accent-soft px-4 py-3 text-[14px] text-danger">{t("This document gets its number once you are back online. Send it after that.")}</p>}
          {settled && <p className="rounded-xl bg-panel-2 px-4 py-3 text-[14px]">{t("This document is closed, so it doesn't need a reminder.")}</p>}
          <Segmented<SendKind> label={t("Message type")} value={kind} onChange={pick} className="self-start justify-self-start" options={[{ value: "sent", label: t("Send the document") }, { value: "reminder", label: t("Reminder") }]} />
          <Field label={t("Message")} hint={t("You can change the text before sending.")}><textarea dir={row.lang === "ar" ? "rtl" : "ltr"} value={text} onChange={(e) => setText(e.target.value)} rows={9} maxLength={3000} className={inputCls + " py-3 leading-relaxed"} /></Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("Phone")} hint={phone && !waDigits(phone) ? t("Write the number with its country code.") : undefined}><input dir="ltr" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={40} className={inputCls + " h-11"} /></Field>
            <Field label={t("Email")}><input dir="ltr" type="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={160} className={inputCls + " h-11"} /></Field>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <a href={waLink(phone, text)} target="_blank" rel="noopener noreferrer" aria-disabled={!waDigits(phone) || !row.number} tabIndex={waDigits(phone) && row.number ? undefined : -1} onClick={() => record("whatsapp")} className={act + " bg-ink text-bg hover:opacity-90"}><MessageCircle size={19} aria-hidden="true" />{t("Open WhatsApp")}</a>
            <a href={`mailto:${email.trim()}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`} aria-disabled={!mailOk || !row.number} tabIndex={mailOk && row.number ? undefined : -1} onClick={() => record("email")} className={outline}><Mail size={18} aria-hidden="true" />{t("Open email")}</a>
            {canShare && <button type="button" onClick={share} className={outline}><Share2 size={18} aria-hidden="true" />{t("Share the PDF")}</button>}
            <button type="button" disabled={!file} onClick={async () => file && downloadPdf(new Uint8Array(await file.arrayBuffer()), file.name)} className={outline}><Download size={18} aria-hidden="true" />{t("Download PDF")}</button>
            <button type="button" onClick={copy} className={outline}><Copy size={17} aria-hidden="true" />{t("Copy the message")}</button>
          </div>
          <p className="text-[14px] leading-relaxed text-muted">{t("WhatsApp and email open with the text ready, but without the file. Download the PDF, attach it there and press send.")}</p>
          {log.length > 0 && (
            <div className="border-t border-line pt-4">
              <h3 className="text-[15px] font-bold">{t("Sent before")}</h3>
              <ul className="mt-1 grid gap-1 text-[14px] text-muted">{log.slice(0, 5).map((m) => <li key={m.id}>{t(m.kind === "sent" ? "Document" : "Reminder")} · {t(CHANNEL_LABEL[m.channel])} · {new Date(m.created_at).toLocaleString(locale, { day: "numeric", month: "long", hour: "numeric", minute: "2-digit" })}</li>)}</ul>
            </div>
          )}
        </div>
      )}
    </FormDialog>
  );
}
