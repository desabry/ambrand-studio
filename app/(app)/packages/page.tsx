"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Eye, EyeOff, Package, Pencil, Plus, Star, Trash2, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/components/admin/auth";
import { useI18n } from "@/components/admin/i18n";
import { Shell } from "@/components/admin/Shell";
import { Button, ConfirmDialog, Empty, Field, inputCls, useToast, VisibilityPill } from "@/components/admin/ui";

type Pkg = {
  id: string; name: string; name_ar: string | null; description: string | null; description_ar: string | null;
  price: string | null; price_note: string | null; price_note_ar: string | null; features: string | null; features_ar: string | null;
  cta_label: string | null; cta_label_ar: string | null; cta_url: string | null; highlight: boolean; badge: string | null; badge_ar: string | null;
  published: boolean; sort_order: number;
};
type Form = Omit<Pkg, "id">;
const EMPTY: Form = { name: "", name_ar: "", description: "", description_ar: "", price: "", price_note: "", price_note_ar: "", features: "", features_ar: "", cta_label: "", cta_label_ar: "", cta_url: "", highlight: false, badge: "", badge_ar: "", published: false, sort_order: 0 };
const COLS = "id,name,name_ar,description,description_ar,price,price_note,price_note_ar,features,features_ar,cta_label,cta_label_ar,cta_url,highlight,badge,badge_ar,published,sort_order";
const URL_OK = /^(https:\/\/|mailto:|tel:|index\.html#)\S+$/;

export default function PackagesPage() {
  const { t } = useI18n();
  const supabase = createClient();
  const toast = useToast();
  const { profile } = useAuth();
  const isOwner = profile?.role === "owner";
  const [rows, setRows] = useState<Pkg[] | null>(null);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<{ id: string | null; form: Form } | null>(null);
  const [errors, setErrors] = useState<{ name?: string; cta_url?: string }>({});
  const [saving, setSaving] = useState(false);
  const [toDelete, setToDelete] = useState<Pkg | null>(null);
  const [busy, setBusy] = useState(false);
  const dlg = useRef<HTMLDialogElement>(null);

  const load = useCallback(async () => {
    const { data, error } = await supabase.from("packages").select(COLS).order("sort_order", { ascending: true }).order("created_at", { ascending: true });
    if (error) { setError(error.message); setRows([]); return; }
    setRows((data as Pkg[]) ?? []);
  }, [supabase]);
  useEffect(() => { if (isOwner) load(); }, [isOwner, load]);

  useEffect(() => {
    const d = dlg.current; if (!d) return;
    if (editing && !d.open) d.showModal();
    if (!editing && d.open) d.close();
  }, [editing]);

  const open = (r?: Pkg) => {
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
    if (!f.name.trim()) errs.name = t("Give the package a name.");
    const url = (f.cta_url ?? "").trim();
    if (url && !URL_OK.test(url)) errs.cta_url = t("Use a link that starts with https://, mailto:, tel: or index.html#");
    setErrors(errs);
    if (Object.keys(errs).length) return;
    const c = (s: string | null) => (s ?? "").trim() || null;
    const row = {
      name: f.name.trim(), name_ar: c(f.name_ar), description: c(f.description), description_ar: c(f.description_ar),
      price: c(f.price), price_note: c(f.price_note), price_note_ar: c(f.price_note_ar), features: c(f.features), features_ar: c(f.features_ar),
      cta_label: c(f.cta_label), cta_label_ar: c(f.cta_label_ar), cta_url: url || null, highlight: f.highlight, badge: c(f.badge), badge_ar: c(f.badge_ar),
      published: f.published, sort_order: Number(f.sort_order) || 0,
    };
    setSaving(true);
    const { error } = editing.id ? await supabase.from("packages").update(row).eq("id", editing.id) : await supabase.from("packages").insert(row);
    setSaving(false);
    if (error) { toast("error", error.message); return; }
    toast("ok", f.published ? t("Saved. It's live on the Packages page.") : t("Saved as hidden."));
    setEditing(null);
    load();
  }

  async function togglePublish(r: Pkg) {
    const { error } = await supabase.from("packages").update({ published: !r.published }).eq("id", r.id);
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
    const res = await Promise.all([i, j].map((k) => supabase.from("packages").update({ sort_order: withOrder[k].sort_order }).eq("id", withOrder[k].id)));
    const err = res.find((r) => r.error);
    if (err?.error) { toast("error", err.error.message); load(); }
  }

  async function confirmDelete() {
    if (!toDelete) return;
    setBusy(true);
    const { error } = await supabase.from("packages").delete().eq("id", toDelete.id);
    setBusy(false);
    if (error) { toast("error", error.message); return; }
    setRows((xs) => (xs || []).filter((x) => x.id !== toDelete.id));
    setToDelete(null);
    toast("ok", t("Package deleted."));
  }

  if (profile && !isOwner) return <Shell title={t("Packages")}><div className="mx-auto max-w-md rounded-3xl border border-line bg-panel p-8 text-center text-[15px] text-muted">{t("Packages are managed by the studio owner.")}</div></Shell>;

  const inp = inputCls + " h-11";
  const ta = inputCls + " min-h-[130px] py-3 leading-relaxed";
  const f = editing?.form;
  const iconBtn = "grid h-9 w-9 place-items-center rounded-lg text-muted hover:bg-panel-2 hover:text-ink disabled:opacity-30";

  return (
    <Shell title={t("Packages")} actions={<Button variant="primary" size="sm" onClick={() => open()} className="h-10"><Plus size={17} /><span className="max-sm:sr-only">{t("Add package")}</span></Button>}>
      <div className="mx-auto grid max-w-[1000px] grid-cols-[minmax(0,1fr)] gap-4">
        <p className="max-w-2xl text-[14px] text-muted">{t("These cards show on your Packages page. Until you publish one, the page says packages are coming soon. Prices are text, so write them the way you want them shown (for example “EGP 5,000”).")}</p>
        {error && <p role="alert" className="rounded-xl bg-accent-soft px-4 py-3 text-[14px] text-accent">{t(error)}</p>}
        {!rows ? (
          <div className="grid gap-3">{[0, 1].map((i) => <div key={i} className="h-24 animate-pulse rounded-3xl bg-panel" />)}</div>
        ) : rows.length === 0 ? (
          <Empty icon={<Package size={22} />} title={t("No packages yet")} body={t("Add your first package: a name, a price, and what is included.")} action={<Button variant="primary" onClick={() => open()}><Plus size={17} />{t("Add package")}</Button>} />
        ) : (
          <ul className="grid gap-3">
            {rows.map((r, i) => (
              <li key={r.id} className="flex min-w-0 flex-wrap sm:flex-nowrap items-start gap-3 rounded-3xl border border-line bg-panel p-4 sm:p-5">
                <div className="flex flex-col">
                  <button type="button" className={iconBtn} disabled={i === 0} onClick={() => move(i, -1)} aria-label={t("Move {x} up", { x: r.name })}><ArrowUp size={16} /></button>
                  <button type="button" className={iconBtn} disabled={i === rows.length - 1} onClick={() => move(i, 1)} aria-label={t("Move {x} down", { x: r.name })}><ArrowDown size={16} /></button>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 text-[16px] font-semibold">{r.name}{r.highlight && <Star size={15} className="text-accent" aria-label={t("Highlighted")} />}</p>
                  <p className="mt-1 text-[14px] text-muted">{r.price ? <bdi>{r.price}</bdi> : t("No price")}{r.price_note && <>{" · "}<bdi>{r.price_note}</bdi></>}</p>
                  <VisibilityPill published={r.published} className="mt-2" />
                </div>
                <div className="flex shrink-0 items-center gap-1 max-sm:w-full max-sm:justify-end max-sm:border-t max-sm:border-line max-sm:pt-2">
                  <button type="button" className={iconBtn} onClick={() => togglePublish(r)} aria-label={r.published ? t("Hide package") : t("Publish package")} title={r.published ? t("Hide") : t("Publish")}>{r.published ? <EyeOff size={16} /> : <Eye size={16} />}</button>
                  <button type="button" className={iconBtn} onClick={() => open(r)} aria-label={t("Edit package")} title={t("Edit")}><Pencil size={16} /></button>
                  <button type="button" onClick={() => setToDelete(r)} aria-label={t("Delete package")} title={t("Delete")} className="grid h-9 w-9 place-items-center rounded-lg text-muted hover:bg-accent-soft hover:text-accent"><Trash2 size={16} /></button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <dialog ref={dlg} onCancel={(e) => { e.preventDefault(); setEditing(null); }} className="m-auto max-h-[90vh] w-[min(94vw,760px)] overflow-hidden rounded-3xl border border-line bg-panel p-0 text-ink backdrop:bg-black/50 [&:not([open])]:hidden">
        {f && (
          <form onSubmit={save} noValidate className="flex max-h-[90vh] flex-col">
            <div className="flex items-center justify-between border-b border-line px-6 py-4">
              <h2 className="text-[17px] font-semibold">{editing?.id ? t("Edit package") : t("New package")}</h2>
              <button type="button" onClick={() => setEditing(null)} aria-label={t("Close")} className="grid h-9 w-9 place-items-center rounded-lg text-muted hover:bg-panel-2 hover:text-ink"><X size={18} /></button>
            </div>
            <div className="grid gap-4 overflow-y-auto p-6 sm:grid-cols-2">
              <Field label={t("Name (English)")} error={errors.name}><input dir="ltr" value={f.name} onChange={(e) => set("name", e.target.value)} maxLength={80} className={inp + (errors.name ? " !border-accent" : "")} /></Field>
              <Field label={t("Name (Arabic)")}><input dir="rtl" value={f.name_ar ?? ""} onChange={(e) => set("name_ar", e.target.value)} maxLength={80} className={inp} /></Field>
              <Field label={t("Short description (English)")}><input dir="ltr" value={f.description ?? ""} onChange={(e) => set("description", e.target.value)} maxLength={300} className={inp} /></Field>
              <Field label={t("Short description (Arabic)")}><input dir="rtl" value={f.description_ar ?? ""} onChange={(e) => set("description_ar", e.target.value)} maxLength={300} className={inp} /></Field>
              <Field label={t("Price")} hint={t("Written as you want it shown, e.g. EGP 5,000.")}><input value={f.price ?? ""} onChange={(e) => set("price", e.target.value)} maxLength={40} className={inp} /></Field>
              <Field label={t("Price note (English)")} hint={t("Optional, e.g. per project.")}><input dir="ltr" value={f.price_note ?? ""} onChange={(e) => set("price_note", e.target.value)} maxLength={40} className={inp} /></Field>
              <span className="hidden sm:block" />
              <Field label={t("Price note (Arabic)")}><input dir="rtl" value={f.price_note_ar ?? ""} onChange={(e) => set("price_note_ar", e.target.value)} maxLength={40} className={inp} /></Field>
              <Field label={t("What's included (English)")} hint={t("One item per line. Start a line with - to show it as not included.")}><textarea dir="ltr" value={f.features ?? ""} onChange={(e) => set("features", e.target.value)} maxLength={2000} className={ta} /></Field>
              <Field label={t("What's included (Arabic)")} hint={t("One item per line. Start a line with - to show it as not included.")}><textarea dir="rtl" value={f.features_ar ?? ""} onChange={(e) => set("features_ar", e.target.value)} maxLength={2000} className={ta} /></Field>
              <Field label={t("Button text (English)")} hint={t("Leave empty for “Get started”.")}><input dir="ltr" value={f.cta_label ?? ""} onChange={(e) => set("cta_label", e.target.value)} maxLength={40} className={inp} /></Field>
              <Field label={t("Button text (Arabic)")}><input dir="rtl" value={f.cta_label_ar ?? ""} onChange={(e) => set("cta_label_ar", e.target.value)} maxLength={40} className={inp} /></Field>
              <Field label={t("Button link")} hint={t("Empty goes to the contact form.")} error={errors.cta_url}><input dir="ltr" value={f.cta_url ?? ""} onChange={(e) => set("cta_url", e.target.value)} placeholder="https://… or mailto:…" className={inp + (errors.cta_url ? " !border-accent" : "")} /></Field>
              <Field label={t("Badge (English)")} hint={t("Optional label on the card, e.g. Most popular.")}><input dir="ltr" value={f.badge ?? ""} onChange={(e) => set("badge", e.target.value)} maxLength={30} className={inp} /></Field>
              <Field label={t("Badge (Arabic)")}><input dir="rtl" value={f.badge_ar ?? ""} onChange={(e) => set("badge_ar", e.target.value)} maxLength={30} className={inp} /></Field>
              <label className="flex items-center justify-between gap-3 rounded-2xl border border-line px-4 py-3">
                <span className="text-[14px] font-medium">{t("Highlight this card")}</span>
                <input type="checkbox" checked={f.highlight} onChange={(e) => set("highlight", e.target.checked)} className="h-5 w-5 accent-accent" />
              </label>
              <label className="flex items-center justify-between gap-3 rounded-2xl border border-line px-4 py-3">
                <span className="text-[14px] font-medium">{t("Show on the Packages page")}</span>
                <input type="checkbox" checked={f.published} onChange={(e) => set("published", e.target.checked)} className="h-5 w-5 accent-accent" />
              </label>
            </div>
            <div className="flex justify-end gap-2 border-t border-line px-6 py-4">
              <Button variant="ghost" onClick={() => setEditing(null)} disabled={saving}>{t("Cancel")}</Button>
              <Button type="submit" variant="primary" disabled={saving}>{saving ? t("Saving…") : t("Save package")}</Button>
            </div>
          </form>
        )}
      </dialog>
      <ConfirmDialog open={!!toDelete} title={t("Delete this package?")} body={t("\"{x}\" will be removed for good. Hide it instead if you may use it again.", { x: toDelete?.name ?? "" })} confirmLabel={t("Delete package")} busy={busy} onConfirm={confirmDelete} onCancel={() => setToDelete(null)} />
    </Shell>
  );
}
