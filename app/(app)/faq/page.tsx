"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, CircleHelp, Download, Eye, EyeOff, Pencil, Plus, Trash2, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/components/admin/auth";
import { useI18n } from "@/components/admin/i18n";
import { Shell } from "@/components/admin/Shell";
import { Button, ConfirmDialog, Empty, Field, inputCls, useToast, VisibilityPill } from "@/components/admin/ui";
import { SITE_TEXTS_FAQ } from "@/lib/faqDefaults";

type Faq = { id: string; question: string; question_ar: string | null; answer: string; answer_ar: string | null; published: boolean; sort_order: number };
type Form = Omit<Faq, "id">;
const EMPTY: Form = { question: "", question_ar: "", answer: "", answer_ar: "", published: true, sort_order: 0 };
const COLS = "id,question,question_ar,answer,answer_ar,published,sort_order";

export default function FaqPage() {
  const { t } = useI18n();
  const supabase = createClient();
  const toast = useToast();
  const { profile } = useAuth();
  const isOwner = profile?.role === "owner";
  const [rows, setRows] = useState<Faq[] | null>(null);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<{ id: string | null; form: Form } | null>(null);
  const [errors, setErrors] = useState<{ question?: string; answer?: string }>({});
  const [saving, setSaving] = useState(false);
  const [toDelete, setToDelete] = useState<Faq | null>(null);
  const [busy, setBusy] = useState(false);
  const dlg = useRef<HTMLDialogElement>(null);

  const load = useCallback(async () => {
    const { data, error } = await supabase.from("faqs").select(COLS).order("sort_order", { ascending: true }).order("created_at", { ascending: true });
    if (error) { setError(error.message); setRows([]); return; }
    setRows((data as Faq[]) ?? []);
  }, [supabase]);
  useEffect(() => { if (isOwner) load(); }, [isOwner, load]);

  useEffect(() => {
    const d = dlg.current; if (!d) return;
    if (editing && !d.open) d.showModal();
    if (!editing && d.open) d.close();
  }, [editing]);

  const open = (r?: Faq) => {
    setErrors({});
    if (r) { const { id, ...f } = r; setEditing({ id, form: { ...EMPTY, ...Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v ?? ""])) } as Form }); }
    else setEditing({ id: null, form: { ...EMPTY, sort_order: (rows?.length ?? 0) + 1 } });
  };
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setEditing((e) => (e ? { ...e, form: { ...e.form, [k]: v } } : e));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    const f = editing.form;
    const errs: typeof errors = {};
    if (!f.question.trim()) errs.question = t("Write the question.");
    if (f.question.length > 300) errs.question = t("Keep the question under 300 characters.");
    if (!f.answer.trim()) errs.answer = t("Write the answer.");
    if (f.answer.length > 3000 || (f.answer_ar ?? "").length > 3000) errs.answer = t("Keep each answer under 3,000 characters.");
    setErrors(errs);
    if (Object.keys(errs).length) return;
    const c = (s: string | null) => (s ?? "").trim() || null;
    const row = { question: f.question.trim(), question_ar: c(f.question_ar), answer: f.answer.trim(), answer_ar: c(f.answer_ar), published: f.published, sort_order: Number(f.sort_order) || 0 };
    setSaving(true);
    const { error } = editing.id ? await supabase.from("faqs").update(row).eq("id", editing.id) : await supabase.from("faqs").insert(row);
    setSaving(false);
    if (error) { toast("error", error.message); return; }
    toast("ok", f.published ? t("Saved. It's live in the FAQ.") : t("Saved as hidden."));
    setEditing(null);
    load();
  }

  async function togglePublish(r: Faq) {
    const { error } = await supabase.from("faqs").update({ published: !r.published }).eq("id", r.id);
    if (error) { toast("error", error.message); return; }
    setRows((xs) => (xs || []).map((x) => (x.id === r.id ? { ...x, published: !r.published } : x)));
    toast("ok", r.published ? t("Hidden from the site.") : t("Now live on the site."));
  }

  async function move(i: number, dir: -1 | 1) {
    if (!rows) return;
    const j = i + dir;
    if (j < 0 || j >= rows.length) return;
    const next = [...rows];
    [next[i], next[j]] = [next[j], next[i]];
    const withOrder = next.map((r, k) => ({ ...r, sort_order: k + 1 }));
    setRows(withOrder);
    const res = await Promise.all([i, j].map((k) => supabase.from("faqs").update({ sort_order: withOrder[k].sort_order }).eq("id", withOrder[k].id)));
    const err = res.find((r) => r.error);
    if (err?.error) { toast("error", err.error.message); load(); }
  }

  async function importDefaults() {
    setBusy(true);
    const { error } = await supabase.from("faqs").insert(SITE_TEXTS_FAQ.map((q, k) => ({ ...q, published: true, sort_order: k + 1 })));
    setBusy(false);
    if (error) { toast("error", error.message); return; }
    toast("ok", t("Imported the 5 current questions."));
    load();
  }

  async function confirmDelete() {
    if (!toDelete) return;
    setBusy(true);
    const { error } = await supabase.from("faqs").delete().eq("id", toDelete.id);
    setBusy(false);
    if (error) { toast("error", error.message); return; }
    setRows((xs) => (xs || []).filter((x) => x.id !== toDelete.id));
    setToDelete(null);
    toast("ok", t("Question deleted."));
  }

  if (profile && !isOwner) return <Shell title={t("FAQ")}><div className="mx-auto max-w-md rounded-3xl border border-line bg-panel p-8 text-center text-[15px] text-muted">{t("The FAQ is managed by the studio owner.")}</div></Shell>;

  const inp = inputCls + " h-11";
  const ta = inputCls + " min-h-[110px] py-3 leading-relaxed";
  const f = editing?.form;
  const live = (rows || []).filter((r) => r.published).length;
  const iconBtn = "grid h-9 w-9 place-items-center rounded-lg text-muted hover:bg-panel-2 hover:text-ink disabled:opacity-30";

  return (
    <Shell title={t("FAQ")} actions={<Button variant="primary" size="sm" onClick={() => open()} className="h-10"><Plus size={17} /><span className="max-sm:sr-only">{t("Add question")}</span></Button>}>
      <div className="mx-auto grid max-w-[1000px] grid-cols-[minmax(0,1fr)] gap-4">
        <p className="max-w-2xl text-[14px] text-muted">{t("These questions show on the FAQ page.")}{" "}{rows && live === 0 ? t("Until you publish one, the site shows its built-in 5 questions.") : ""}</p>
        {error && <p role="alert" className="rounded-xl bg-accent-soft px-4 py-3 text-[14px] text-accent">{t(error)}</p>}
        {!rows ? (
          <div className="grid gap-3">{[0, 1].map((i) => <div key={i} className="h-24 animate-pulse rounded-3xl bg-panel" />)}</div>
        ) : rows.length === 0 ? (
          <Empty icon={<CircleHelp size={22} />} title={t("No questions yet")} body={t("Import the 5 questions now on the site and edit them, or add your own.")}
            action={<div className="flex flex-wrap justify-center gap-2"><Button variant="primary" onClick={importDefaults} disabled={busy}><Download size={17} />{t("Import current questions")}</Button><Button onClick={() => open()}><Plus size={17} />{t("Add question")}</Button></div>} />
        ) : (
          <ul className="grid gap-3">
            {rows.map((r, i) => (
              <li key={r.id} className="flex min-w-0 flex-wrap sm:flex-nowrap items-start gap-3 rounded-3xl border border-line bg-panel p-4 sm:p-5">
                <div className="flex flex-col">
                  <button type="button" className={iconBtn} disabled={i === 0} onClick={() => move(i, -1)} aria-label={t("Move {x} up", { x: r.question })}><ArrowUp size={16} /></button>
                  <button type="button" className={iconBtn} disabled={i === rows.length - 1} onClick={() => move(i, 1)} aria-label={t("Move {x} down", { x: r.question })}><ArrowDown size={16} /></button>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="bidi text-[16px] font-semibold">{r.question}</p>
                  <p className="mt-1 bidi line-clamp-2 text-[14px] text-muted">{r.answer}</p>
                  <VisibilityPill published={r.published} className="mt-2" />
                </div>
                <div className="flex shrink-0 items-center gap-1 max-sm:w-full max-sm:justify-end max-sm:border-t max-sm:border-line max-sm:pt-2">
                  <button type="button" className={iconBtn} onClick={() => togglePublish(r)} aria-label={r.published ? t("Hide question") : t("Publish question")} title={r.published ? t("Hide") : t("Publish")}>{r.published ? <EyeOff size={16} /> : <Eye size={16} />}</button>
                  <button type="button" className={iconBtn} onClick={() => open(r)} aria-label={t("Edit question")} title={t("Edit")}><Pencil size={16} /></button>
                  <button type="button" onClick={() => setToDelete(r)} aria-label={t("Delete question")} title={t("Delete")} className="grid h-9 w-9 place-items-center rounded-lg text-muted hover:bg-accent-soft hover:text-accent"><Trash2 size={16} /></button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <dialog ref={dlg} onCancel={(e) => { e.preventDefault(); setEditing(null); }} className="m-auto max-h-[90vh] w-[min(94vw,720px)] overflow-hidden rounded-3xl border border-line bg-panel p-0 text-ink backdrop:bg-black/50 [&:not([open])]:hidden">
        {f && (
          <form onSubmit={save} noValidate className="flex max-h-[90vh] flex-col">
            <div className="flex items-center justify-between border-b border-line px-6 py-4">
              <h2 className="text-[17px] font-semibold">{editing?.id ? t("Edit question") : t("New question")}</h2>
              <button type="button" onClick={() => setEditing(null)} aria-label={t("Close")} className="grid h-9 w-9 place-items-center rounded-lg text-muted hover:bg-panel-2 hover:text-ink"><X size={18} /></button>
            </div>
            <div className="grid gap-4 overflow-y-auto p-6 sm:grid-cols-2">
              <Field label={t("Question (English)")} error={errors.question}><input dir="ltr" value={f.question} onChange={(e) => set("question", e.target.value)} maxLength={300} className={inp + (errors.question ? " !border-accent" : "")} /></Field>
              <Field label={t("Question (Arabic)")}><input dir="rtl" value={f.question_ar ?? ""} onChange={(e) => set("question_ar", e.target.value)} maxLength={300} className={inp} /></Field>
              <Field label={t("Answer (English)")} error={errors.answer}><textarea dir="ltr" value={f.answer} onChange={(e) => set("answer", e.target.value)} className={ta + (errors.answer ? " !border-accent" : "")} /></Field>
              <Field label={t("Answer (Arabic)")}><textarea dir="rtl" value={f.answer_ar ?? ""} onChange={(e) => set("answer_ar", e.target.value)} className={ta} /></Field>
              <label className="flex items-center justify-between gap-3 rounded-2xl border border-line px-4 py-3">
                <span className="text-[14px] font-medium">{t("Show on the FAQ page")}</span>
                <input type="checkbox" checked={f.published} onChange={(e) => set("published", e.target.checked)} className="h-5 w-5 accent-accent" />
              </label>
              <Field label={t("Order")} hint={t("Lower numbers show first.")}><input type="number" value={f.sort_order} onChange={(e) => set("sort_order", Number(e.target.value))} className={inp} /></Field>
            </div>
            <div className="flex justify-end gap-2 border-t border-line px-6 py-4">
              <Button variant="ghost" onClick={() => setEditing(null)} disabled={saving}>{t("Cancel")}</Button>
              <Button type="submit" variant="primary" disabled={saving}>{saving ? t("Saving…") : t("Save question")}</Button>
            </div>
          </form>
        )}
      </dialog>
      <ConfirmDialog open={!!toDelete} title={t("Delete this question?")} body={t("\"{x}\" will be removed for good. Hide it instead if you may use it again.", { x: toDelete?.question ?? "" })} confirmLabel={t("Delete question")} busy={busy} onConfirm={confirmDelete} onCancel={() => setToDelete(null)} />
    </Shell>
  );
}
