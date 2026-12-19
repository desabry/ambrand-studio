"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Eye, EyeOff, ImagePlus, Pencil, Plus, Trash2, Users, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/components/admin/auth";
import { Shell } from "@/components/admin/Shell";
import { MediaPicker, Thumb } from "@/components/admin/MediaPicker";
import { Avatar } from "@/components/admin/Avatar";
import { Button, ConfirmDialog, Empty, Field, inputCls, useToast } from "@/components/admin/ui";

type Member = {
  id: string; name: string; name_ar: string | null; role: string | null; role_ar: string | null;
  location: string | null; location_ar: string | null; bio: string | null; bio_ar: string | null;
  photo_url: string | null; accent: string | null; published: boolean; sort_order: number;
};
type Form = Omit<Member, "id">;
const EMPTY: Form = { name: "", name_ar: "", role: "", role_ar: "", location: "", location_ar: "", bio: "", bio_ar: "", photo_url: "", accent: "", published: false, sort_order: 0 };
const COLS = "id,name,name_ar,role,role_ar,location,location_ar,bio,bio_ar,photo_url,accent,published,sort_order";
const SWATCHES = [
  { hex: "", label: "Automatic" },
  { hex: "#DA1F26", label: "Brand red" },
  { hex: "#010101", label: "Black" },
  { hex: "#545759", label: "Dark grey" },
  { hex: "#A5A4A7", label: "Light grey" },
  { hex: "#971C1F", label: "Deep red" },
];
const initials = (s: string) => s.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();

export default function TeamPage() {
  const supabase = createClient();
  const toast = useToast();
  const { profile } = useAuth();
  const isOwner = profile?.role === "owner";
  const [rows, setRows] = useState<Member[] | null>(null);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<{ id: string | null; form: Form } | null>(null);
  const [errors, setErrors] = useState<{ name?: string; bio?: string }>({});
  const [saving, setSaving] = useState(false);
  const [picker, setPicker] = useState(false);
  const [toDelete, setToDelete] = useState<Member | null>(null);
  const [busy, setBusy] = useState(false);
  const dlg = useRef<HTMLDialogElement>(null);

  const load = useCallback(async () => {
    const { data, error } = await supabase.from("team_members").select(COLS).order("sort_order", { ascending: true }).order("created_at", { ascending: true });
    if (error) { setError(error.message); setRows([]); return; }
    setRows((data as Member[]) ?? []);
  }, [supabase]);
  useEffect(() => { if (isOwner) load(); }, [isOwner, load]);

  useEffect(() => {
    const d = dlg.current; if (!d) return;
    if (editing && !d.open) d.showModal();
    if (!editing && d.open) d.close();
  }, [editing]);

  const open = (r?: Member) => {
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
    if (!f.name.trim()) errs.name = "Add the person's name.";
    if ((f.bio ?? "").length > 400 || (f.bio_ar ?? "").length > 400) errs.bio = "Keep each bio under 400 characters so it fits the badge.";
    setErrors(errs);
    if (Object.keys(errs).length) return;
    const c = (s: string | null) => (s ?? "").trim() || null;
    const row = {
      name: f.name.trim(), name_ar: c(f.name_ar), role: c(f.role), role_ar: c(f.role_ar), location: c(f.location), location_ar: c(f.location_ar),
      bio: c(f.bio), bio_ar: c(f.bio_ar), photo_url: c(f.photo_url), accent: c(f.accent), published: f.published, sort_order: Number(f.sort_order) || 0,
    };
    setSaving(true);
    const { error } = editing.id ? await supabase.from("team_members").update(row).eq("id", editing.id) : await supabase.from("team_members").insert(row);
    setSaving(false);
    if (error) { toast("error", error.message); return; }
    toast("ok", f.published ? "Saved. The badge is on the Our Team page." : "Saved as hidden.");
    setEditing(null);
    load();
  }

  async function togglePublish(r: Member) {
    const { error } = await supabase.from("team_members").update({ published: !r.published }).eq("id", r.id);
    if (error) { toast("error", error.message); return; }
    setRows((xs) => (xs || []).map((x) => (x.id === r.id ? { ...x, published: !r.published } : x)));
    toast("ok", r.published ? "Hidden from the site." : "Now on the Our Team page.");
  }

  async function move(i: number, dir: -1 | 1) {
    if (!rows) return;
    const j = i + dir;
    if (j < 0 || j >= rows.length) return;
    const next = [...rows];
    [next[i], next[j]] = [next[j], next[i]];
    const w = next.map((r, k) => ({ ...r, sort_order: k + 1 }));
    setRows(w);
    const res = await Promise.all([i, j].map((k) => supabase.from("team_members").update({ sort_order: w[k].sort_order }).eq("id", w[k].id)));
    const err = res.find((r) => r.error);
    if (err?.error) { toast("error", err.error.message); load(); }
  }

  async function confirmDelete() {
    if (!toDelete) return;
    setBusy(true);
    const { error } = await supabase.from("team_members").delete().eq("id", toDelete.id);
    setBusy(false);
    if (error) { toast("error", error.message); return; }
    setRows((xs) => (xs || []).filter((x) => x.id !== toDelete.id));
    setToDelete(null);
    toast("ok", "Team member deleted.");
  }

  if (profile && !isOwner) return <Shell title="Team"><div className="mx-auto max-w-md rounded-3xl border border-line bg-panel p-8 text-center text-[15px] text-muted">The team page is managed by the studio owner.</div></Shell>;

  const inp = inputCls + " h-11";
  const ta = inputCls + " min-h-[96px] py-3 leading-relaxed";
  const f = editing?.form;
  const iconBtn = "grid h-9 w-9 place-items-center rounded-lg text-muted hover:bg-panel-2 hover:text-ink disabled:opacity-30";

  return (
    <Shell title="Team" actions={<Button variant="primary" size="sm" onClick={() => open()} className="h-10"><Plus size={17} /> Add member</Button>}>
      <div className="mx-auto grid max-w-[1000px] grid-cols-[minmax(0,1fr)] gap-4">
        <p className="max-w-2xl text-[14px] text-muted">Each published person hangs as a badge on the Our Team page. Until you publish someone, the page says the team is coming soon.</p>
        {error && <p role="alert" className="rounded-xl bg-accent-soft px-4 py-3 text-[14px] text-accent">{error}</p>}
        {!rows ? (
          <div className="grid gap-3">{[0, 1].map((i) => <div key={i} className="h-24 animate-pulse rounded-3xl bg-panel" />)}</div>
        ) : rows.length === 0 ? (
          <Empty icon={<Users size={22} />} title="No team members yet" body="Add a real person with their photo, role and a short bio. Publish them to show their badge."
            action={<Button variant="primary" onClick={() => open()}><Plus size={17} /> Add member</Button>} />
        ) : (
          <ul className="grid gap-3">
            {rows.map((r, i) => (
              <li key={r.id} className="flex min-w-0 items-center gap-3 rounded-3xl border border-line bg-panel p-4 sm:p-5">
                <div className="flex flex-col">
                  <button type="button" className={iconBtn} disabled={i === 0} onClick={() => move(i, -1)} aria-label={`Move ${r.name} up`}><ArrowUp size={16} /></button>
                  <button type="button" className={iconBtn} disabled={i === rows.length - 1} onClick={() => move(i, 1)} aria-label={`Move ${r.name} down`}><ArrowDown size={16} /></button>
                </div>
                <Avatar url={r.photo_url} initials={initials(r.name)} name={r.name} size={52} />
                <div className="min-w-0 flex-1">
                  <p className="text-[16px] font-semibold">{r.name}</p>
                  <p className="text-[13px] text-muted">{[r.role, r.location].filter(Boolean).join(" · ") || "No role yet"}</p>
                  <span className={"mt-2 inline-flex h-6 items-center rounded-full px-2.5 text-[12px] font-semibold " + (r.published ? "bg-ink text-bg" : "border border-line-strong text-muted")}>{r.published ? "Published" : "Hidden"}</span>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button type="button" className={iconBtn} onClick={() => togglePublish(r)} aria-label={r.published ? `Hide ${r.name}` : `Publish ${r.name}`} title={r.published ? "Hide" : "Publish"}>{r.published ? <EyeOff size={16} /> : <Eye size={16} />}</button>
                  <button type="button" className={iconBtn} onClick={() => open(r)} aria-label={`Edit ${r.name}`} title="Edit"><Pencil size={16} /></button>
                  <button type="button" onClick={() => setToDelete(r)} aria-label={`Delete ${r.name}`} title="Delete" className="grid h-9 w-9 place-items-center rounded-lg text-muted hover:bg-accent-soft hover:text-accent"><Trash2 size={16} /></button>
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
              <h2 className="text-[17px] font-semibold">{editing?.id ? "Edit team member" : "New team member"}</h2>
              <button type="button" onClick={() => setEditing(null)} aria-label="Close" className="grid h-9 w-9 place-items-center rounded-lg text-muted hover:bg-panel-2 hover:text-ink"><X size={18} /></button>
            </div>
            <div className="grid gap-4 overflow-y-auto p-6 sm:grid-cols-2">
              <div className="flex items-center gap-4 sm:col-span-2">
                <div className="h-20 w-20 shrink-0 overflow-hidden rounded-2xl bg-panel-2">
                  {f.photo_url ? <Thumb url={f.photo_url} className="h-full w-full" /> : <span className="grid h-full w-full place-items-center text-faint"><ImagePlus size={22} /></span>}
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" onClick={() => setPicker(true)}>{f.photo_url ? "Change photo" : "Add photo"}</Button>
                  {f.photo_url && <Button size="sm" variant="ghost" onClick={() => set("photo_url", "")}>Remove</Button>}
                  <p className="w-full text-[12px] text-faint">A square portrait works best. Without one, the badge shows initials.</p>
                </div>
              </div>
              <Field label="Name" error={errors.name}><input value={f.name} onChange={(e) => set("name", e.target.value)} maxLength={120} className={inp + (errors.name ? " !border-accent" : "")} /></Field>
              <Field label="الاسم (عربي)" dir="rtl"><input value={f.name_ar ?? ""} onChange={(e) => set("name_ar", e.target.value)} maxLength={120} className={inp} /></Field>
              <Field label="Role, e.g. Art Director"><input value={f.role ?? ""} onChange={(e) => set("role", e.target.value)} maxLength={100} className={inp} /></Field>
              <Field label="الوظيفة (عربي)" dir="rtl"><input value={f.role_ar ?? ""} onChange={(e) => set("role_ar", e.target.value)} maxLength={100} className={inp} /></Field>
              <Field label="Location, e.g. Cairo"><input value={f.location ?? ""} onChange={(e) => set("location", e.target.value)} maxLength={60} className={inp} /></Field>
              <Field label="المكان (عربي)" dir="rtl"><input value={f.location_ar ?? ""} onChange={(e) => set("location_ar", e.target.value)} maxLength={60} className={inp} /></Field>
              <Field label="Short bio (back of the badge)" error={errors.bio}><textarea value={f.bio ?? ""} onChange={(e) => set("bio", e.target.value)} className={ta + (errors.bio ? " !border-accent" : "")} /></Field>
              <Field label="نبذة (عربي)" dir="rtl"><textarea value={f.bio_ar ?? ""} onChange={(e) => set("bio_ar", e.target.value)} className={ta} /></Field>
              <fieldset className="sm:col-span-2">
                <legend className="mb-2 text-[13px] font-medium text-muted">Badge colour</legend>
                <div className="flex flex-wrap gap-2">
                  {SWATCHES.map((s) => (
                    <button key={s.hex || "auto"} type="button" onClick={() => set("accent", s.hex)} aria-pressed={(f.accent ?? "") === s.hex}
                      className={"flex h-10 items-center gap-2 rounded-full border px-3 text-[13px] " + ((f.accent ?? "") === s.hex ? "border-ink bg-panel-2 font-semibold" : "border-line text-muted hover:text-ink")}>
                      <span className="h-4 w-4 rounded-full border border-line-strong" style={{ background: s.hex || "conic-gradient(#DA1F26,#010101,#545759,#DA1F26)" }} />{s.label}
                    </button>
                  ))}
                </div>
              </fieldset>
              <label className="flex items-center justify-between gap-3 rounded-2xl border border-line px-4 py-3">
                <span className="text-[14px] font-medium">Show on the Our Team page</span>
                <input type="checkbox" checked={f.published} onChange={(e) => set("published", e.target.checked)} className="h-5 w-5 accent-[#DA1F26]" />
              </label>
              <Field label="Order" hint="Lower numbers show first."><input type="number" value={f.sort_order} onChange={(e) => set("sort_order", Number(e.target.value))} className={inp} /></Field>
            </div>
            <div className="flex justify-end gap-2 border-t border-line px-6 py-4">
              <Button variant="ghost" onClick={() => setEditing(null)} disabled={saving}>Cancel</Button>
              <Button type="submit" variant="primary" disabled={saving}>{saving ? "Saving…" : "Save member"}</Button>
            </div>
          </form>
        )}
      </dialog>

      <MediaPicker open={picker} onClose={() => setPicker(false)} onPick={(u) => set("photo_url", u[0])} />
      <ConfirmDialog open={!!toDelete} title="Delete this team member?" body={<>{toDelete?.name} will be removed for good. Hide them instead if they may come back.</>} confirmLabel="Delete member" busy={busy} onConfirm={confirmDelete} onCancel={() => setToDelete(null)} />
    </Shell>
  );
}
