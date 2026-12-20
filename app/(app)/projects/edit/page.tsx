"use client";

import Link from "next/link";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ImagePlus, X, ExternalLink, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/components/admin/auth";
import { Shell } from "@/components/admin/Shell";
import { MediaPicker, Thumb } from "@/components/admin/MediaPicker";
import { Button, Card, ConfirmDialog, Field, StatusPill, inputCls, useToast } from "@/components/admin/ui";
import { BlocksEditor } from "@/components/admin/BlocksEditor";
import { CATEGORIES, EMPTY_PROJECT, PAGE_BGS, STATUSES, STATUS_LABEL, categoryKey, galleryFromBlocks, videoEmbed, type Block, type Project, type Status } from "@/lib/projects";

type Form = typeof EMPTY_PROJECT;
type Errors = Partial<Record<keyof Form, string>>;

const FIELDS = "id,title,title_ar,client,client_ar,category,year,status,services,services_ar,challenge,challenge_ar,solution,solution_ar,description,cover_url,gallery,blocks,page_bg,project_url,featured,sort_order,created_by";

function validate(f: Form): Errors {
  const e: Errors = {};
  if (!f.title.trim()) e.title = "Add a title.";
  else if (f.title.trim().length > 160) e.title = "Keep the title under 160 characters.";
  if (f.year && !/^\d{4}$/.test(f.year)) e.year = "Use a 4-digit year, like 2026.";
  if (f.project_url && !/^https?:\/\/\S+$/i.test(f.project_url)) e.project_url = "Use a full link starting with https://";
  if ((f.blocks ?? []).some((b) => b.type === "video" && !videoEmbed(b.url))) e.blocks = "Fix the video link: use YouTube or Vimeo.";
  if (f.status === "published" && !f.cover_url) e.cover_url = "Add a cover image before publishing.";
  return e;
}

function Editor() {
  const supabase = createClient();
  const router = useRouter();
  const toast = useToast();
  const params = useSearchParams();
  const id = params.get("id");
  const { profile, session } = useAuth();
  const isOwner = profile?.role === "owner";

  const [form, setForm] = useState<Form>(EMPTY_PROJECT);
  const [saved, setSaved] = useState<string>(JSON.stringify(EMPTY_PROJECT));
  const [loading, setLoading] = useState(!!id);
  const [notFound, setNotFound] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);
  const [picker, setPicker] = useState<null | "cover">(null);
  const [confirmDel, setConfirmDel] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!id) return;
    (async () => {
      const { data, error } = await supabase.from("projects").select(FIELDS).eq("id", id).maybeSingle();
      if (error || !data) { setNotFound(true); setLoading(false); return; }
      const p = data as unknown as Project;
      const f: Form = {
        ...EMPTY_PROJECT,
        ...Object.fromEntries(Object.entries(p).map(([k, v]) => [k, v ?? (EMPTY_PROJECT as Record<string, unknown>)[k] ?? ""])),
        category: categoryKey(p.category),
        // Older rows kept their story in "description".
        challenge: p.challenge || p.description || "",
        gallery: Array.isArray(p.gallery) ? p.gallery : [],
        // Older projects only have a gallery: show it as image blocks (saved when you save).
        blocks: Array.isArray(p.blocks) && p.blocks.length ? p.blocks : (Array.isArray(p.gallery) ? p.gallery : []).map((url) => ({ type: "image", url })),
        page_bg: p.page_bg || "",
      } as Form;
      setForm(f);
      setSaved(JSON.stringify(f));
      setLoading(false);
    })();
  }, [id, supabase]);

  const dirty = useMemo(() => JSON.stringify(form) !== saved, [form, saved]);
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);

  const set = <K extends keyof Form>(k: K, v: Form[K]) => {
    setForm((f) => ({ ...f, [k]: v }));
    if (errors[k]) setErrors((e) => ({ ...e, [k]: undefined }));
  };
  const txt = (k: keyof Form) => ({ value: String(form[k] ?? ""), onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => set(k, e.target.value as never) });

  async function save(nextStatus?: Status) {
    const f = { ...form, status: nextStatus ?? form.status };
    const errs = validate(f);
    setErrors(errs);
    if (Object.keys(errs).length) { toast("error", "Check the highlighted fields."); return; }
    setSaving(true);
    const clean = (s: string | null) => (s ?? "").trim() || null;
    const row = {
      title: f.title.trim(), title_ar: clean(f.title_ar), client: clean(f.client), client_ar: clean(f.client_ar),
      category: f.category, year: clean(f.year), status: isOwner ? f.status : "draft",
      services: clean(f.services), services_ar: clean(f.services_ar),
      challenge: clean(f.challenge), challenge_ar: clean(f.challenge_ar),
      solution: clean(f.solution), solution_ar: clean(f.solution_ar),
      description: clean(f.challenge), cover_url: clean(f.cover_url), gallery: galleryFromBlocks(f.blocks ?? []), blocks: f.blocks ?? [], page_bg: clean(f.page_bg),
      project_url: clean(f.project_url), featured: f.featured, sort_order: Number(f.sort_order) || 0,
      date: f.year ? `${f.year}-01-01` : null,
    };
    const res = id
      ? await supabase.from("projects").update(row).eq("id", id).select("id").single()
      : await supabase.from("projects").insert({ ...row, created_by: session?.user.id }).select("id").single();
    setSaving(false);
    if (res.error) { toast("error", res.error.message); return; }
    setForm(f);
    setSaved(JSON.stringify(f));
    toast("ok", f.status === "published" ? "Saved. It's live on the site." : "Saved.");
    if (!id) router.replace(`/projects/edit/?id=${res.data.id}`);
  }

  async function remove() {
    if (!id) return;
    setDeleting(true);
    const { error } = await supabase.from("projects").delete().eq("id", id);
    setDeleting(false);
    if (error) { toast("error", error.message); return; }
    setSaved(JSON.stringify(form));
    toast("ok", "Project deleted.");
    router.replace("/projects/");
  }

  if (notFound) {
    return (
      <Shell title="Project not found">
        <div className="mx-auto max-w-md rounded-3xl border border-line bg-panel p-8 text-center">
          <p className="text-[15px] text-muted">This project doesn&apos;t exist or you don&apos;t have access to it.</p>
          <Link href="/projects/" className="mt-5 inline-flex h-11 items-center rounded-xl bg-ink px-4 text-[14px] font-semibold text-bg">Back to projects</Link>
        </div>
      </Shell>
    );
  }

  const ta = inputCls + " min-h-[120px] py-3 leading-relaxed";
  const inp = inputCls + " h-11";
  const err = (k: keyof Form) => (errors[k] ? " !border-accent" : "");

  return (
    <Shell
      title={loading ? "Loading…" : id ? form.title || "Untitled project" : "New project"}
      actions={<Link href="/projects/" className="hidden h-10 items-center gap-2 rounded-xl px-3 text-[14px] font-medium text-muted hover:bg-panel-2 hover:text-ink md:flex"><ArrowLeft size={16} /> All projects</Link>}
    >
      {loading ? (
        <div className="mx-auto grid max-w-[1200px] gap-4" aria-busy="true">{[0, 1, 2].map((i) => <div key={i} className="h-40 animate-pulse rounded-3xl bg-panel" />)}</div>
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); save(); }} noValidate className="mx-auto grid max-w-[1200px] gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="grid min-w-0 content-start gap-5">
            <Card title="Basics">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Title (English)" error={errors.title}><input {...txt("title")} className={inp + err("title")} maxLength={160} required /></Field>
                <Field label="العنوان (عربي)" dir="rtl"><input {...txt("title_ar")} className={inp} maxLength={160} /></Field>
                <Field label="Client (English)"><input {...txt("client")} className={inp} maxLength={120} /></Field>
                <Field label="العميل (عربي)" dir="rtl"><input {...txt("client_ar")} className={inp} maxLength={120} /></Field>
                <Field label="Category">
                  <select {...txt("category")} className={inp}>
                    {CATEGORIES.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
                  </select>
                </Field>
                <Field label="Year" error={errors.year}><input {...txt("year")} inputMode="numeric" maxLength={4} placeholder="2026" className={inp + err("year")} /></Field>
              </div>
            </Card>

            <Card title="Case study" description="Shown on the project page. Leave Arabic empty to show English on the Arabic site.">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Services" hint="Separate with commas, e.g. Logo Design, Packaging"><input {...txt("services")} className={inp} /></Field>
                <Field label="الخدمات" dir="rtl" hint="افصل بفاصلة"><input {...txt("services_ar")} className={inp} /></Field>
                <Field label="The challenge"><textarea {...txt("challenge")} className={ta} /></Field>
                <Field label="التحدي" dir="rtl"><textarea {...txt("challenge_ar")} className={ta} /></Field>
                <Field label="Our solution"><textarea {...txt("solution")} className={ta} /></Field>
                <Field label="الحل" dir="rtl"><textarea {...txt("solution_ar")} className={ta} /></Field>
              </div>
            </Card>

            <Card title="Project page" description="Build the page like Behance: add blocks and put them in order. Images here appear on the site below the case study.">
              <BlocksEditor value={form.blocks as Block[]} onChange={(b) => set("blocks", b as never)} bg={form.page_bg ?? ""} />
              {errors.blocks && <p className="mt-2 text-[12px] font-medium text-accent">{errors.blocks}</p>}
            </Card>
          </div>

          <aside className="grid min-w-0 content-start gap-5 lg:sticky lg:top-24">
            <Card title="Publishing">
              <div className="grid gap-4">
                <div className="flex items-center justify-between"><span className="text-[13px] text-muted">Current</span><StatusPill status={form.status} /></div>
                {isOwner ? (
                  <Field label="Status" hint="Only Published projects appear on the site.">
                    <select {...txt("status")} className={inp}>{STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}</select>
                  </Field>
                ) : (
                  <p className="text-[13px] text-muted">Designers save drafts. The owner publishes.</p>
                )}
                <label className="flex items-center justify-between gap-3">
                  <span className="text-[14px] font-medium">Feature on home page</span>
                  <input type="checkbox" checked={form.featured} onChange={(e) => set("featured", e.target.checked)} className="h-5 w-5 accent-[#DA1F26]" />
                </label>
                <Field label="Order" hint="Lower numbers show first."><input type="number" value={form.sort_order} onChange={(e) => set("sort_order", Number(e.target.value))} className={inp} /></Field>
                <Field label="External link (optional)" error={errors.project_url} hint="Use this if the project lives on Behance or a live site."><input {...txt("project_url")} type="url" placeholder="https://" className={inp + err("project_url")} /></Field>
              </div>
            </Card>

            <Card title="Page background" description="Colour behind the blocks on the project page.">
              <div className="flex flex-wrap gap-2">
                {PAGE_BGS.map((c) => (
                  <button key={c.hex || "d"} type="button" onClick={() => set("page_bg", c.hex)} aria-pressed={(form.page_bg ?? "") === c.hex}
                    className={"flex h-10 items-center gap-2 rounded-full border px-3 text-[13px] " + ((form.page_bg ?? "") === c.hex ? "border-ink bg-panel-2 font-semibold" : "border-line text-muted hover:text-ink")}>
                    <span className="h-4 w-4 rounded-full border border-line-strong" style={{ background: c.hex || "transparent" }} />{c.label}
                  </button>
                ))}
              </div>
            </Card>

            <Card title="Cover image" description="Shown on the home and work pages.">
              {form.cover_url ? (
                <div className="relative overflow-hidden rounded-2xl bg-panel-2">
                  <Thumb url={form.cover_url} className="aspect-[4/3] w-full" />
                  <div className="absolute inset-x-2 bottom-2 flex justify-end gap-1">
                    <Button size="sm" onClick={() => setPicker("cover")}>Replace</Button>
                    <button type="button" onClick={() => set("cover_url", "")} aria-label="Remove cover" className="grid h-9 w-9 place-items-center rounded-lg bg-panel text-accent"><X size={16} /></button>
                  </div>
                </div>
              ) : (
                <button type="button" onClick={() => setPicker("cover")} className={"grid aspect-[4/3] w-full place-items-center rounded-2xl border-2 border-dashed text-[14px] text-muted hover:border-ink hover:text-ink " + (errors.cover_url ? "border-accent" : "border-line-strong")}>
                  <span className="grid justify-items-center gap-2"><ImagePlus size={22} /> Choose cover</span>
                </button>
              )}
              {errors.cover_url && <p className="mt-2 text-[12px] font-medium text-accent">{errors.cover_url}</p>}
            </Card>

            {id && isOwner && (
              <div className="flex items-center justify-between gap-2 px-1">
                {form.status === "published" && (
                  <a href={`/work-details.html?id=${id}`} target="_blank" rel="noopener" className="inline-flex items-center gap-1.5 text-[13px] font-medium text-muted hover:text-ink"><ExternalLink size={14} /> View on site</a>
                )}
                <button type="button" onClick={() => setConfirmDel(true)} className="ml-auto inline-flex items-center gap-1.5 text-[13px] font-medium text-accent hover:underline"><Trash2 size={14} /> Delete project</button>
              </div>
            )}
          </aside>

          <div className="sticky bottom-0 z-20 -mx-4 border-t border-line bg-bg/90 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6 lg:col-span-2 lg:-mx-8 lg:px-8">
            <div className="flex items-center justify-end gap-2">
              <span className="mr-auto text-[13px] text-muted" role="status">{saving ? "Saving…" : dirty ? "Unsaved changes" : id ? "All changes saved" : ""}</span>
              <Button type="submit" variant="outline" disabled={saving || (!dirty && !!id)}>Save</Button>
              {isOwner && form.status !== "published" && (
                <Button variant="primary" disabled={saving} onClick={() => save("published")}>Save and publish</Button>
              )}
            </div>
          </div>
        </form>
      )}

      <MediaPicker open={picker !== null} onClose={() => setPicker(null)} onPick={(urls) => set("cover_url", urls[0])} />
      <ConfirmDialog
        open={confirmDel}
        title="Delete this project?"
        body={<>&quot;{form.title}&quot; will be removed from the dashboard and the site. This can&apos;t be undone.</>}
        confirmLabel="Delete project"
        busy={deleting}
        onConfirm={remove}
        onCancel={() => setConfirmDel(false)}
      />
    </Shell>
  );
}

export default function EditProjectPage() {
  return (
    <Suspense fallback={null}>
      <Editor />
    </Suspense>
  );
}
