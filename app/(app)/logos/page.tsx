"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Eye, EyeOff, ImagePlus, Pencil, Plus, Shapes, Trash2, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/components/admin/auth";
import { useI18n } from "@/components/admin/i18n";
import { Shell } from "@/components/admin/Shell";
import { MediaPicker, Thumb } from "@/components/admin/MediaPicker";
import { Button, ConfirmDialog, Empty, Field, inputCls, Segmented, useToast, VisibilityPill } from "@/components/admin/ui";

type Kind = "new" | "redesign";
type Item = {
  id: string; kind: Kind; title: string; title_ar: string | null; category: string | null; category_ar: string | null;
  image_url: string; before_url: string | null; bg: string | null; published: boolean; sort_order: number;
};
type Form = Omit<Item, "id">;
const EMPTY: Form = { kind: "new", title: "", title_ar: "", category: "", category_ar: "", image_url: "", before_url: "", bg: "", published: false, sort_order: 0 };
const COLS = "id,kind,title,title_ar,category,category_ar,image_url,before_url,bg,published,sort_order";
const BGS = [
  { v: "", label: "White" }, { v: "#F1F1F2", label: "Light grey" }, { v: "#010101", label: "Black" }, { v: "#DA1F26", label: "Brand red" }, { v: "#545759", label: "Dark grey" },
];

export default function LogosPage() {
  const { t } = useI18n();
  const supabase = createClient();
  const toast = useToast();
  const { profile } = useAuth();
  const isOwner = profile?.role === "owner";
  const [tab, setTab] = useState<Kind>("new");
  const [rows, setRows] = useState<Item[] | null>(null);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<{ id: string | null; form: Form } | null>(null);
  const [errors, setErrors] = useState<{ title?: string; image_url?: string; before_url?: string }>({});
  const [saving, setSaving] = useState(false);
  const [toDelete, setToDelete] = useState<Item | null>(null);
  const [busy, setBusy] = useState(false);
  const [picker, setPicker] = useState<null | "image_url" | "before_url">(null);
  const dlg = useRef<HTMLDialogElement>(null);

  const load = useCallback(async () => {
    const { data, error } = await supabase.from("logo_items").select(COLS).order("sort_order", { ascending: true }).order("created_at", { ascending: true });
    if (error) { setError(error.message); setRows([]); return; }
    setRows((data as Item[]) ?? []);
  }, [supabase]);
  useEffect(() => { if (isOwner) load(); }, [isOwner, load]);

  useEffect(() => {
    const d = dlg.current; if (!d) return;
    if (editing && !d.open) d.showModal();
    if (!editing && d.open) d.close();
  }, [editing]);

  const list = (rows || []).filter((r) => r.kind === tab);
  const open = (r?: Item) => {
    setErrors({});
    if (r) { const { id, ...f } = r; setEditing({ id, form: { ...EMPTY, ...Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v ?? ""])) } as Form }); }
    else setEditing({ id: null, form: { ...EMPTY, kind: tab, sort_order: (rows?.length ?? 0) + 1 } });
  };
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setEditing((e) => (e ? { ...e, form: { ...e.form, [k]: v } } : e));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    const f = editing.form;
    const errs: typeof errors = {};
    if (!f.title.trim()) errs.title = t("Give the logo a title.");
    if (!f.image_url) errs.image_url = f.kind === "redesign" ? t("Add the new (after) logo.") : t("Add the logo image.");
    if (f.kind === "redesign" && !f.before_url) errs.before_url = t("Add the old (before) logo.");
    setErrors(errs);
    if (Object.keys(errs).length) return;
    const c = (s: string | null) => (s ?? "").trim() || null;
    const row = {
      kind: f.kind, title: f.title.trim(), title_ar: c(f.title_ar), category: c(f.category), category_ar: c(f.category_ar),
      image_url: f.image_url, before_url: f.kind === "redesign" ? f.before_url : null, bg: c(f.bg), published: f.published, sort_order: Number(f.sort_order) || 0,
    };
    setSaving(true);
    const { error } = editing.id ? await supabase.from("logo_items").update(row).eq("id", editing.id) : await supabase.from("logo_items").insert(row);
    setSaving(false);
    if (error) { toast("error", error.message); return; }
    toast("ok", f.published ? t("Saved. It's live in the Logo Gallery.") : t("Saved as hidden."));
    setEditing(null);
    load();
  }

  async function togglePublish(r: Item) {
    const { error } = await supabase.from("logo_items").update({ published: !r.published }).eq("id", r.id);
    if (error) { toast("error", error.message); return; }
    setRows((xs) => (xs || []).map((x) => (x.id === r.id ? { ...x, published: !r.published } : x)));
    toast("ok", r.published ? t("Hidden from the site.") : t("Now live on the site."));
  }

  async function move(i: number, dir: -1 | 1) {
    const j = i + dir;
    if (j < 0 || j >= list.length) return;
    const next = [...list];
    [next[i], next[j]] = [next[j], next[i]];
    const res = await Promise.all(next.map((r, k) => supabase.from("logo_items").update({ sort_order: k + 1 }).eq("id", r.id)));
    const err = res.find((r) => r.error);
    if (err?.error) toast("error", err.error.message);
    load();
  }

  async function confirmDelete() {
    if (!toDelete) return;
    setBusy(true);
    const { error } = await supabase.from("logo_items").delete().eq("id", toDelete.id);
    setBusy(false);
    if (error) { toast("error", error.message); return; }
    setRows((xs) => (xs || []).filter((x) => x.id !== toDelete.id));
    setToDelete(null);
    toast("ok", t("Logo deleted."));
  }

  if (profile && !isOwner) return <Shell title={t("Logo gallery")}><div className="mx-auto max-w-md rounded-3xl border border-line bg-panel p-8 text-center text-[15px] text-muted">{t("The logo gallery is managed by the studio owner.")}</div></Shell>;

  const inp = inputCls + " h-11";
  const f = editing?.form;
  const iconBtn = "grid h-9 w-9 place-items-center rounded-lg text-muted hover:bg-panel-2 hover:text-ink disabled:opacity-30";
  const pickBox = (label: string, key: "image_url" | "before_url", err?: string) => (
    <div className="grid gap-2">
      <span className="text-[13px] font-medium">{label}</span>
      <div className="flex items-center gap-3">
        <div className="h-20 w-28 shrink-0 overflow-hidden rounded-2xl border border-line bg-panel-2">
          {f?.[key] ? <Thumb url={f[key] as string} className="h-full w-full object-contain" /> : <span className="grid h-full w-full place-items-center text-faint"><ImagePlus size={22} /></span>}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => setPicker(key)}>{f?.[key] ? t("Change image") : t("Choose image")}</Button>
          {f?.[key] && <Button size="sm" variant="ghost" onClick={() => set(key, "")}>{t("Remove")}</Button>}
        </div>
      </div>
      {err && <p role="alert" className="text-[13px] font-medium text-danger">{err}</p>}
    </div>
  );

  return (
    <Shell title={t("Logo gallery")} actions={<Button variant="primary" size="sm" onClick={() => open()} className="h-10"><Plus size={17} /><span className="max-sm:sr-only">{t("Add logo")}</span></Button>}>
      <div className="mx-auto grid max-w-[1000px] grid-cols-[minmax(0,1fr)] gap-4">
        <p className="max-w-2xl text-[14px] text-muted">{t("Logos show in the Logo Gallery. New logos open in a popup. Redesigns need a before and an after image and show a drag-to-compare slider. Until you publish your own, the page shows Ambrand's own logos.")}</p>
        <Segmented className="w-fit" label={t("Logo type")} value={tab} onChange={setTab} options={[{ value: "new", label: t("New logos") }, { value: "redesign", label: t("Redesigns") }]} />
        {error && <p role="alert" className="rounded-xl bg-accent-soft px-4 py-3 text-[14px] text-accent">{t(error)}</p>}
        {!rows ? (
          <div className="grid gap-3">{[0, 1].map((i) => <div key={i} className="h-24 animate-pulse rounded-3xl bg-panel" />)}</div>
        ) : list.length === 0 ? (
          <Empty icon={<Shapes size={22} />} title={tab === "new" ? t("No new logos yet") : t("No redesigns yet")} body={tab === "new" ? t("Add a logo image and it appears in the gallery.") : t("Add the old and the new logo to show a before and after slider.")} action={<Button variant="primary" onClick={() => open()}><Plus size={17} />{t("Add logo")}</Button>} />
        ) : (
          <ul className="grid gap-3">
            {list.map((r, i) => (
              <li key={r.id} className="flex min-w-0 flex-wrap sm:flex-nowrap items-center gap-3 rounded-3xl border border-line bg-panel p-4">
                <div className="flex flex-col">
                  <button type="button" className={iconBtn} disabled={i === 0} onClick={() => move(i, -1)} aria-label={t("Move {x} up", { x: r.title })}><ArrowUp size={16} /></button>
                  <button type="button" className={iconBtn} disabled={i === list.length - 1} onClick={() => move(i, 1)} aria-label={t("Move {x} down", { x: r.title })}><ArrowDown size={16} /></button>
                </div>
                <div className="h-16 w-24 shrink-0 overflow-hidden rounded-xl border border-line" style={{ background: r.bg || "#fff" }}><Thumb url={r.image_url} className="h-full w-full object-contain p-2" /></div>
                <div className="min-w-0 flex-1">
                  <p className="bidi truncate text-[16px] font-semibold">{r.title}</p>
                  <p className="truncate text-[13px] text-muted">{r.category || (r.kind === "redesign" ? t("Before and after") : "—")}</p>
                  <VisibilityPill published={r.published} className="mt-2" />
                </div>
                <div className="flex shrink-0 items-center gap-1 max-sm:w-full max-sm:justify-end max-sm:border-t max-sm:border-line max-sm:pt-2">
                  <button type="button" className={iconBtn} onClick={() => togglePublish(r)} aria-label={r.published ? t("Hide logo") : t("Publish logo")} title={r.published ? t("Hide") : t("Publish")}>{r.published ? <EyeOff size={16} /> : <Eye size={16} />}</button>
                  <button type="button" className={iconBtn} onClick={() => open(r)} aria-label={t("Edit logo")} title={t("Edit")}><Pencil size={16} /></button>
                  <button type="button" onClick={() => setToDelete(r)} aria-label={t("Delete logo")} title={t("Delete")} className="grid h-9 w-9 place-items-center rounded-lg text-muted hover:bg-accent-soft hover:text-accent"><Trash2 size={16} /></button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <dialog ref={dlg} onCancel={(e) => { e.preventDefault(); setEditing(null); }} className="m-auto max-h-[90vh] w-[min(94vw,680px)] overflow-hidden rounded-3xl border border-line bg-panel p-0 text-ink backdrop:bg-black/50 [&:not([open])]:hidden">
        {f && (
          <form onSubmit={save} noValidate className="flex max-h-[90vh] flex-col">
            <div className="flex items-center justify-between border-b border-line px-6 py-4">
              <h2 className="text-[17px] font-semibold">{editing?.id ? t("Edit logo") : t("New logo")}</h2>
              <button type="button" onClick={() => setEditing(null)} aria-label={t("Close")} className="grid h-9 w-9 place-items-center rounded-lg text-muted hover:bg-panel-2 hover:text-ink"><X size={18} /></button>
            </div>
            <div className="grid gap-4 overflow-y-auto p-6 sm:grid-cols-2">
              <Field label={t("Type")}>
                <select value={f.kind} onChange={(e) => set("kind", e.target.value as Kind)} className={inp}><option value="new">{t("New logo")}</option><option value="redesign">{t("Redesign (before and after)")}</option></select>
              </Field>
              <Field label={t("Image background")} hint={t("Pick a colour that makes the logo readable.")}>
                <select value={f.bg ?? ""} onChange={(e) => set("bg", e.target.value)} className={inp}>{BGS.map((b) => <option key={b.v} value={b.v}>{t(b.label)}</option>)}</select>
              </Field>
              {f.kind === "redesign" ? (<>{pickBox(t("Before (old logo)"), "before_url", errors.before_url)}{pickBox(t("After (new logo)"), "image_url", errors.image_url)}</>) : <div className="sm:col-span-2">{pickBox(t("Logo image"), "image_url", errors.image_url)}</div>}
              <Field label={t("Title (English)")} error={errors.title}><input dir="ltr" value={f.title} onChange={(e) => set("title", e.target.value)} maxLength={120} className={inp + (errors.title ? " !border-accent" : "")} /></Field>
              <Field label={t("Title (Arabic)")}><input dir="rtl" value={f.title_ar ?? ""} onChange={(e) => set("title_ar", e.target.value)} maxLength={120} className={inp} /></Field>
              <Field label={t("Category (English)")} hint={t("For example, Real estate.")}><input dir="ltr" value={f.category ?? ""} onChange={(e) => set("category", e.target.value)} maxLength={60} className={inp} /></Field>
              <Field label={t("Category (Arabic)")}><input dir="rtl" value={f.category_ar ?? ""} onChange={(e) => set("category_ar", e.target.value)} maxLength={60} className={inp} /></Field>
              <label className="flex items-center justify-between gap-3 rounded-2xl border border-line px-4 py-3">
                <span className="text-[14px] font-medium">{t("Show in the Logo Gallery")}</span>
                <input type="checkbox" checked={f.published} onChange={(e) => set("published", e.target.checked)} className="h-5 w-5 accent-accent" />
              </label>
              <Field label={t("Order")} hint={t("Lower numbers show first.")}><input type="number" value={f.sort_order} onChange={(e) => set("sort_order", Number(e.target.value))} className={inp} /></Field>
            </div>
            <div className="flex justify-end gap-2 border-t border-line px-6 py-4">
              <Button variant="ghost" onClick={() => setEditing(null)} disabled={saving}>{t("Cancel")}</Button>
              <Button type="submit" variant="primary" disabled={saving}>{saving ? t("Saving…") : t("Save logo")}</Button>
            </div>
          </form>
        )}
      </dialog>

      <MediaPicker open={!!picker} onClose={() => setPicker(null)} onPick={(u) => { if (picker) set(picker, u[0]); setPicker(null); }} />
      <ConfirmDialog open={!!toDelete} title={t("Delete this logo?")} body={t("\"{x}\" will be removed for good. Hide it instead if you may use it again.", { x: toDelete?.title ?? "" })} confirmLabel={t("Delete logo")} busy={busy} onConfirm={confirmDelete} onCancel={() => setToDelete(null)} />
    </Shell>
  );
}
