"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Eye, EyeOff, ImagePlus, MessageSquareQuote, Pencil, Plus, Trash2, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/components/admin/auth";
import { Shell } from "@/components/admin/Shell";
import { MediaPicker, Thumb } from "@/components/admin/MediaPicker";
import { Avatar } from "@/components/admin/Avatar";
import { Button, ConfirmDialog, Empty, Field, inputCls, useToast } from "@/components/admin/ui";

type Review = {
  id: string; client_name: string; client_name_ar: string | null; role: string | null; role_ar: string | null;
  company: string | null; company_ar: string | null; review: string | null; review_ar: string | null;
  photo_url: string | null; published: boolean; sort_order: number;
};
type Form = Omit<Review, "id">;
const EMPTY: Form = { client_name: "", client_name_ar: "", role: "", role_ar: "", company: "", company_ar: "", review: "", review_ar: "", photo_url: "", published: false, sort_order: 0 };
const COLS = "id,client_name,client_name_ar,role,role_ar,company,company_ar,review,review_ar,photo_url,published,sort_order";
const initials = (s: string) => s.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();

export default function ReviewsPage() {
  const supabase = createClient();
  const toast = useToast();
  const { profile } = useAuth();
  const isOwner = profile?.role === "owner";
  const [rows, setRows] = useState<Review[] | null>(null);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<{ id: string | null; form: Form } | null>(null);
  const [errors, setErrors] = useState<Partial<Record<keyof Form, string>>>({});
  const [saving, setSaving] = useState(false);
  const [picker, setPicker] = useState(false);
  const [toDelete, setToDelete] = useState<Review | null>(null);
  const [busy, setBusy] = useState(false);
  const dlg = useRef<HTMLDialogElement>(null);

  const load = useCallback(async () => {
    const { data, error } = await supabase.from("testimonials").select(COLS).order("sort_order", { ascending: true }).order("created_at", { ascending: false });
    if (error) { setError(error.message); setRows([]); return; }
    setRows((data as Review[]) ?? []);
  }, [supabase]);
  useEffect(() => { if (isOwner) load(); }, [isOwner, load]);

  useEffect(() => {
    const d = dlg.current; if (!d) return;
    if (editing && !d.open) d.showModal();
    if (!editing && d.open) d.close();
  }, [editing]);

  const open = (r?: Review) => {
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
    if (!f.client_name.trim()) errs.client_name = "Add the client's name.";
    if (!(f.review ?? "").trim() && !(f.review_ar ?? "").trim()) errs.review = "Write the review in English or Arabic.";
    if ((f.review ?? "").length > 1200 || (f.review_ar ?? "").length > 1200) errs.review = "Keep each review under 1,200 characters.";
    setErrors(errs);
    if (Object.keys(errs).length) return;
    const c = (s: string | null) => (s ?? "").trim() || null;
    const row = {
      client_name: f.client_name.trim(), client_name_ar: c(f.client_name_ar), role: c(f.role), role_ar: c(f.role_ar),
      company: c(f.company), company_ar: c(f.company_ar), review: c(f.review), review_ar: c(f.review_ar),
      photo_url: c(f.photo_url), published: f.published, sort_order: Number(f.sort_order) || 0,
    };
    setSaving(true);
    const { error } = editing.id ? await supabase.from("testimonials").update(row).eq("id", editing.id) : await supabase.from("testimonials").insert(row);
    setSaving(false);
    if (error) { toast("error", error.message); return; }
    toast("ok", f.published ? "Saved. It's live on the home page." : "Saved as hidden.");
    setEditing(null);
    load();
  }

  async function togglePublish(r: Review) {
    const { error } = await supabase.from("testimonials").update({ published: !r.published }).eq("id", r.id);
    if (error) { toast("error", error.message); return; }
    setRows((xs) => (xs || []).map((x) => (x.id === r.id ? { ...x, published: !r.published } : x)));
    toast("ok", r.published ? "Hidden from the site." : "Now live on the site.");
  }

  async function confirmDelete() {
    if (!toDelete) return;
    setBusy(true);
    const { error } = await supabase.from("testimonials").delete().eq("id", toDelete.id);
    setBusy(false);
    if (error) { toast("error", error.message); return; }
    setRows((xs) => (xs || []).filter((x) => x.id !== toDelete.id));
    setToDelete(null);
    toast("ok", "Review deleted.");
  }

  if (profile && !isOwner) return <Shell title="Reviews"><div className="mx-auto max-w-md rounded-3xl border border-line bg-panel p-8 text-center text-[15px] text-muted">Client reviews are managed by the studio owner.</div></Shell>;

  const inp = inputCls + " h-11";
  const ta = inputCls + " min-h-[110px] py-3 leading-relaxed";
  const f = editing?.form;
  const publishedCount = (rows || []).filter((r) => r.published).length;

  return (
    <Shell
      title="Reviews"
      actions={<Button variant="primary" size="sm" onClick={() => open()} className="h-10"><Plus size={17} /> Add review</Button>}
    >
      <div className="mx-auto grid max-w-[1000px] grid-cols-[minmax(0,1fr)] gap-4">
        <p className="max-w-2xl text-[14px] text-muted">These cards appear in the Client reviews section on your home page. {rows && publishedCount === 0 ? "Until you publish one, the site shows three sample quotes. Replace them with real client words." : ""}</p>
        {error && <p role="alert" className="rounded-xl bg-accent-soft px-4 py-3 text-[14px] text-accent">{error}</p>}
        {!rows ? (
          <div className="grid gap-3">{[0, 1].map((i) => <div key={i} className="h-28 animate-pulse rounded-3xl bg-panel" />)}</div>
        ) : rows.length === 0 ? (
          <Empty icon={<MessageSquareQuote size={22} />} title="No reviews yet" body="Add a real client review with their name, role and photo. It shows on the home page once you publish it."
            action={<Button variant="primary" onClick={() => open()}><Plus size={17} /> Add review</Button>} />
        ) : (
          <ul className="grid gap-3">
            {rows.map((r) => (
              <li key={r.id} className="flex min-w-0 items-start gap-4 rounded-3xl border border-line bg-panel p-4 sm:p-5">
                <Avatar url={r.photo_url} initials={initials(r.client_name)} name={r.client_name} size={52} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2">
                    <p className="text-[16px] font-semibold">{r.client_name}</p>
                    <span className="text-[13px] text-muted">{[r.role, r.company].filter(Boolean).join(", ")}</span>
                  </div>
                  <p className="mt-1 line-clamp-2 text-[14px] text-muted" dir="auto">{r.review || r.review_ar}</p>
                  <span className={"mt-2 inline-flex h-6 items-center rounded-full px-2.5 text-[12px] font-semibold " + (r.published ? "bg-ink text-bg" : "border border-line-strong text-muted")}>{r.published ? "Published" : "Hidden"}</span>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <Button size="sm" variant="ghost" onClick={() => togglePublish(r)} aria-label={r.published ? `Hide ${r.client_name}` : `Publish ${r.client_name}`} title={r.published ? "Hide" : "Publish"}>{r.published ? <EyeOff size={16} /> : <Eye size={16} />}</Button>
                  <button type="button" onClick={() => open(r)} aria-label={`Edit ${r.client_name}`} title="Edit" className="grid h-9 w-9 place-items-center rounded-lg text-muted hover:bg-panel-2 hover:text-ink"><Pencil size={16} /></button>
                  <button type="button" onClick={() => setToDelete(r)} aria-label={`Delete ${r.client_name}`} title="Delete" className="grid h-9 w-9 place-items-center rounded-lg text-muted hover:bg-accent-soft hover:text-accent"><Trash2 size={16} /></button>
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
              <h2 className="text-[17px] font-semibold">{editing?.id ? "Edit review" : "New review"}</h2>
              <button type="button" onClick={() => setEditing(null)} aria-label="Close" className="grid h-9 w-9 place-items-center rounded-lg text-muted hover:bg-panel-2 hover:text-ink"><X size={18} /></button>
            </div>
            <div className="grid gap-4 overflow-y-auto p-6 sm:grid-cols-2">
              <div className="flex items-center gap-4 sm:col-span-2">
                <div className="h-20 w-20 shrink-0 overflow-hidden rounded-full bg-panel-2">
                  {f.photo_url ? <Thumb url={f.photo_url} className="h-full w-full" /> : <span className="grid h-full w-full place-items-center text-faint"><ImagePlus size={22} /></span>}
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" onClick={() => setPicker(true)}>{f.photo_url ? "Change photo" : "Add photo"}</Button>
                  {f.photo_url && <Button size="sm" variant="ghost" onClick={() => set("photo_url", "")}>Remove</Button>}
                  <p className="w-full text-[12px] text-faint">Optional. A square headshot or logo.</p>
                </div>
              </div>
              <Field label="Client name" error={errors.client_name}><input value={f.client_name} onChange={(e) => set("client_name", e.target.value)} maxLength={120} className={inp + (errors.client_name ? " !border-accent" : "")} /></Field>
              <Field label="اسم العميل (عربي)" dir="rtl"><input value={f.client_name_ar ?? ""} onChange={(e) => set("client_name_ar", e.target.value)} maxLength={120} className={inp} /></Field>
              <Field label="Role, e.g. Founder"><input value={f.role ?? ""} onChange={(e) => set("role", e.target.value)} maxLength={80} className={inp} /></Field>
              <Field label="المنصب (عربي)" dir="rtl"><input value={f.role_ar ?? ""} onChange={(e) => set("role_ar", e.target.value)} maxLength={80} className={inp} /></Field>
              <Field label="Company"><input value={f.company ?? ""} onChange={(e) => set("company", e.target.value)} maxLength={80} className={inp} /></Field>
              <Field label="الشركة (عربي)" dir="rtl"><input value={f.company_ar ?? ""} onChange={(e) => set("company_ar", e.target.value)} maxLength={80} className={inp} /></Field>
              <Field label="Review" error={errors.review}><textarea value={f.review ?? ""} onChange={(e) => set("review", e.target.value)} className={ta + (errors.review ? " !border-accent" : "")} /></Field>
              <Field label="التقييم (عربي)" dir="rtl"><textarea value={f.review_ar ?? ""} onChange={(e) => set("review_ar", e.target.value)} className={ta} /></Field>
              <label className="flex items-center justify-between gap-3 rounded-2xl border border-line px-4 py-3 sm:col-span-1">
                <span className="text-[14px] font-medium">Show on the home page</span>
                <input type="checkbox" checked={f.published} onChange={(e) => set("published", e.target.checked)} className="h-5 w-5 accent-[#DA1F26]" />
              </label>
              <Field label="Order" hint="Lower numbers show first."><input type="number" value={f.sort_order} onChange={(e) => set("sort_order", Number(e.target.value))} className={inp} /></Field>
            </div>
            <div className="flex justify-end gap-2 border-t border-line px-6 py-4">
              <Button variant="ghost" onClick={() => setEditing(null)} disabled={saving}>Cancel</Button>
              <Button type="submit" variant="primary" disabled={saving}>{saving ? "Saving…" : "Save review"}</Button>
            </div>
          </form>
        )}
      </dialog>

      <MediaPicker open={picker} onClose={() => setPicker(false)} onPick={(u) => set("photo_url", u[0])} />
      <ConfirmDialog open={!!toDelete} title="Delete this review?" body={<>The review from {toDelete?.client_name} will be removed for good. Hide it instead if you may use it again.</>} confirmLabel="Delete review" busy={busy} onConfirm={confirmDelete} onCancel={() => setToDelete(null)} />
    </Shell>
  );
}
