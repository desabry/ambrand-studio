"use client";

import Link from "next/link";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ExternalLink, Eye, EyeOff, Film, Grid2x2, ImagePlus, Image as ImageIcon, MousePointerClick, Paintbrush, Settings2, Trash2, Type, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/components/admin/auth";
import { Mark } from "@/components/admin/Mark";
import { MediaPicker, Thumb } from "@/components/admin/MediaPicker";
import { BlocksCanvas, newKey, stripKeys, withKeys, type Keyed, type Lang, type PickerReq } from "@/components/admin/BlocksEditor";
import { Button, ConfirmDialog, Field, StatusPill, inputCls, useToast } from "@/components/admin/ui";
import { CATEGORIES, EMPTY_PROJECT, PAGE_BGS, STATUSES, STATUS_LABEL, categoryKey, galleryFromBlocks, videoEmbed, type Block, type Project, type Status } from "@/lib/projects";

type Form = Omit<typeof EMPTY_PROJECT, "blocks"> & { blocks: Keyed[] };
type Errors = Partial<Record<keyof Form, string>>;
type Panel = "add" | "styles" | "settings";
type Pick = null | "cover" | "add-image" | "add-grid" | PickerReq;

const FIELDS = "id,title,title_ar,client,client_ar,category,year,status,services,services_ar,challenge,challenge_ar,solution,solution_ar,description,cover_url,gallery,blocks,page_bg,project_url,featured,sort_order,created_by";
const snap = (f: Form) => JSON.stringify({ ...f, blocks: stripKeys(f.blocks) });

function validate(f: Form): Errors {
  const e: Errors = {};
  if (!f.title.trim()) e.title = "Add a title.";
  else if (f.title.trim().length > 160) e.title = "Keep the title under 160 characters.";
  if (f.year && !/^\d{4}$/.test(f.year)) e.year = "Use a 4-digit year, like 2026.";
  if (f.project_url && !/^https?:\/\/\S+$/i.test(f.project_url)) e.project_url = "Use a full link starting with https://";
  if (f.blocks.some((b) => b.type === "video" && !videoEmbed(b.url))) e.blocks = "Fix the video link: use YouTube or Vimeo.";
  else if (f.blocks.some((b) => b.type === "button" && (!b.label.trim() || !/^https:\/\/\S+$/.test(b.url)))) e.blocks = "Every button needs a label and a link starting with https://";
  if (f.status === "published" && !f.cover_url) e.cover_url = "Add a cover image before publishing.";
  return e;
}

function Builder() {
  const supabase = createClient();
  const router = useRouter();
  const toast = useToast();
  const params = useSearchParams();
  const id = params.get("id");
  const { profile, session } = useAuth();
  const isOwner = profile?.role === "owner";

  const blank = (): Form => ({ ...EMPTY_PROJECT, blocks: [] });
  const [form, setForm] = useState<Form>(blank);
  const [saved, setSaved] = useState<string>(() => snap(blank()));
  const [loading, setLoading] = useState(!!id);
  const [notFound, setNotFound] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);
  const [pick, setPick] = useState<Pick>(null);
  const [panel, setPanel] = useState<Panel>("add");
  const [lang, setLang] = useState<Lang>("en");
  const [preview, setPreview] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const [confirmDel, setConfirmDel] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const formRef = useRef(form);
  formRef.current = form;

  useEffect(() => {
    if (!id) return;
    (async () => {
      const { data, error } = await supabase.from("projects").select(FIELDS).eq("id", id).maybeSingle();
      if (error || !data) { setNotFound(true); setLoading(false); return; }
      const p = data as unknown as Project;
      const gallery = Array.isArray(p.gallery) ? p.gallery : [];
      const blocks: Block[] = Array.isArray(p.blocks) && p.blocks.length ? p.blocks : gallery.map((url) => ({ type: "image", url }));
      const f: Form = {
        ...EMPTY_PROJECT,
        ...Object.fromEntries(Object.entries(p).map(([k, v]) => [k, v ?? (EMPTY_PROJECT as Record<string, unknown>)[k] ?? ""])),
        category: categoryKey(p.category),
        challenge: p.challenge || p.description || "",
        gallery,
        page_bg: p.page_bg || "",
        blocks: withKeys(blocks),
      } as Form;
      setForm(f);
      setSaved(snap(f));
      setLoading(false);
    })();
  }, [id, supabase]);

  const dirty = useMemo(() => snap(form) !== saved, [form, saved]);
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

  /* ---- adding content: inserted after the selected block, otherwise at the end ---- */
  function insertAt(blocks: Block[]) {
    setForm((f) => {
      const at = selected === null ? f.blocks.length : f.blocks.findIndex((b) => b.k === selected) + 1;
      const add = blocks.map((b) => ({ ...b, k: newKey() }) as Keyed);
      const next = [...f.blocks.slice(0, at), ...add, ...f.blocks.slice(at)];
      if (add.length) setTimeout(() => setSelected(add[add.length - 1].k), 0);
      return { ...f, blocks: next };
    });
  }
  function onPicked(urls: string[]) {
    const p = pick;
    if (!p) return;
    if (p === "cover") set("cover_url", urls[0]);
    else if (p === "add-image") insertAt(urls.map((url) => ({ type: "image", url }) as Block));
    else if (p === "add-grid") insertAt([{ type: "grid", cols: urls.length === 2 ? 2 : 3, urls }]);
    else {
      const f = formRef.current;
      const b = f.blocks[p.index];
      if (!b) return;
      if (p.mode === "replace" && b.type === "image") set("blocks", f.blocks.map((x, j) => (j === p.index ? ({ ...x, url: urls[0] } as Keyed) : x)));
      if (p.mode === "grid-add" && b.type === "grid") set("blocks", f.blocks.map((x, j) => (j === p.index && x.type === "grid" ? ({ ...x, urls: [...x.urls, ...urls.filter((u) => !x.urls.includes(u))] } as Keyed) : x)));
    }
  }

  async function save(nextStatus?: Status) {
    const f = { ...form, status: nextStatus ?? form.status };
    const errs = validate(f);
    setErrors(errs);
    if (Object.keys(errs).length) {
      toast("error", errs.blocks ?? "Check the highlighted fields.");
      if (errs.title || errs.year || errs.project_url || errs.cover_url) setPanel("settings");
      return;
    }
    setSaving(true);
    const clean = (s: string | null) => (s ?? "").trim() || null;
    const blocks = stripKeys(f.blocks);
    const row = {
      title: f.title.trim(), title_ar: clean(f.title_ar), client: clean(f.client), client_ar: clean(f.client_ar),
      category: f.category, year: clean(f.year), status: isOwner ? f.status : "draft",
      services: clean(f.services), services_ar: clean(f.services_ar),
      challenge: clean(f.challenge), challenge_ar: clean(f.challenge_ar),
      solution: clean(f.solution), solution_ar: clean(f.solution_ar),
      description: clean(f.challenge), cover_url: clean(f.cover_url), gallery: galleryFromBlocks(blocks), blocks, page_bg: clean(f.page_bg),
      project_url: clean(f.project_url), featured: f.featured, sort_order: Number(f.sort_order) || 0,
      date: f.year ? `${f.year}-01-01` : null,
    };
    const res = id
      ? await supabase.from("projects").update(row).eq("id", id).select("id").single()
      : await supabase.from("projects").insert({ ...row, created_by: session?.user.id }).select("id").single();
    setSaving(false);
    if (res.error) { toast("error", res.error.message); return; }
    setForm(f);
    setSaved(snap(f));
    toast("ok", f.status === "published" ? "Saved. It's live on the site." : "Saved.");
    if (!id) router.replace(`/projects/edit/?id=${res.data.id}`);
  }

  async function remove() {
    if (!id) return;
    setDeleting(true);
    const { error } = await supabase.from("projects").delete().eq("id", id);
    setDeleting(false);
    if (error) { toast("error", error.message); return; }
    setSaved(snap(form));
    toast("ok", "Project deleted.");
    router.replace("/projects/");
  }

  if (notFound) {
    return (
      <div className="grid min-h-screen place-items-center px-6">
        <div className="max-w-md rounded-3xl border border-line bg-panel p-8 text-center">
          <p className="text-[15px] text-muted">This project doesn&apos;t exist or you don&apos;t have access to it.</p>
          <Link href="/projects/" className="mt-5 inline-flex h-11 items-center rounded-xl bg-ink px-4 text-[14px] font-semibold text-bg">Back to projects</Link>
        </div>
      </div>
    );
  }

  const inp = inputCls + " h-11";
  const ta = inputCls + " min-h-[96px] py-3 leading-relaxed";
  const err = (k: keyof Form) => (errors[k] ? " !border-accent" : "");
  const live = form.status === "published";
  const tile = "flex h-[64px] flex-col items-center justify-center gap-1 border-line text-[12px] text-muted transition-colors hover:bg-panel-2 hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#DA1F26] lg:h-[78px] lg:gap-1.5 lg:border-b lg:border-r lg:text-[13px]";

  return (
    <div className="flex h-screen flex-col bg-bg">
      {/* Top bar */}
      <header className="flex h-14 shrink-0 items-center gap-2 border-b border-line bg-panel px-3 sm:px-5">
        <Link href="/projects/" aria-label="Back to projects" className="grid h-9 w-9 place-items-center rounded-full border border-line-strong text-muted hover:text-ink"><ArrowLeft size={16} /></Link>
        <span className="hidden sm:block"><Mark size={26} /></span>
        <span className="hidden max-w-[34vw] truncate text-[15px] font-semibold sm:block">{loading ? "Loading…" : form.title || "Untitled project"}</span>
        <span className="hidden sm:block"><StatusPill status={form.status} /></span>
        <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
          <div role="group" aria-label="Editing language" className="hidden h-9 items-center rounded-lg border border-line-strong p-0.5 text-[13px] font-semibold sm:flex">
            {(["en", "ar"] as const).map((l) => (
              <button key={l} type="button" onClick={() => setLang(l)} aria-pressed={lang === l} className={"h-8 rounded-md px-2.5 " + (lang === l ? "bg-ink text-bg" : "text-muted")}>{l === "en" ? "EN" : "عربي"}</button>
            ))}
          </div>
          <span className="hidden text-[13px] text-muted md:block" role="status">{saving ? "Saving…" : dirty ? "Unsaved changes" : id ? "All changes saved" : ""}</span>
          <Button size="sm" variant="ghost" onClick={() => { setPreview((v) => !v); setSelected(null); }}>{preview ? <><EyeOff size={16} /> Edit</> : <><Eye size={16} /> Preview</>}</Button>
          <Button size="sm" variant="outline" disabled={saving || loading || (!dirty && !!id)} onClick={() => save()}>Save</Button>
          {isOwner && !live && <Button size="sm" variant="primary" disabled={saving || loading} onClick={() => save("published")}>Publish</Button>}
          {isOwner && live && <Button size="sm" variant="primary" disabled={saving || loading || !dirty} onClick={() => save()}><span className="sm:hidden">Update</span><span className="hidden sm:inline">Update project</span></Button>}
        </div>
      </header>

      {loading ? (
        <div className="grid flex-1 place-items-center"><div className="h-6 w-6 animate-spin rounded-full border-2 border-line-strong border-t-ink" /></div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden">
          {/* Canvas */}
          <main className="min-w-0 flex-1 bg-panel-2/60 p-3 sm:p-6 lg:overflow-y-auto" onClick={() => setSelected(null)}>
            {errors.blocks && <p role="alert" className="mx-auto mb-3 max-w-[1100px] rounded-xl bg-accent-soft px-4 py-3 text-[14px] text-accent">{errors.blocks}</p>}
            <BlocksCanvas blocks={form.blocks} onChange={(b) => set("blocks", b)} lang={lang} preview={preview} selected={selected} onSelect={setSelected} onPicker={(r) => setPick(r)} bg={form.page_bg ?? ""} />
          </main>

          {/* Right panel */}
          {!preview && (
            <aside className="order-first w-full shrink-0 border-b border-line bg-bg p-3 lg:order-none lg:w-[320px] lg:overflow-y-auto lg:border-b-0 lg:border-l lg:p-4">
              {panel === "add" && (
                <div className="grid gap-4">
                  <section className="overflow-hidden rounded-2xl border border-line bg-panel">
                    <h2 className="border-b border-line bg-panel-2/60 px-4 py-2.5 text-[12px] font-semibold uppercase tracking-wide text-muted">Add content</h2>
                    <div className="grid grid-cols-5 lg:grid-cols-2">
                      <button type="button" className={tile} onClick={() => setPick("add-image")}><ImageIcon size={22} />Image</button>
                      <button type="button" className={tile + " lg:border-r-0"} onClick={() => { insertAt([{ type: "text", heading: "", heading_ar: "", body: "", body_ar: "" }]); }}><Type size={22} />Text</button>
                      <button type="button" className={tile} onClick={() => setPick("add-grid")}><Grid2x2 size={22} />Photo grid</button>
                      <button type="button" className={tile + " lg:border-r-0"} onClick={() => insertAt([{ type: "video", url: "" }])}><Film size={22} />Video</button>
                      <button type="button" className={tile + " lg:border-b-0"} onClick={() => insertAt([{ type: "button", label: "", label_ar: "", url: "" }])}><MousePointerClick size={22} />Button</button>
                    </div>
                  </section>
                  <section className="overflow-hidden rounded-2xl border border-line bg-panel">
                    <h2 className="border-b border-line bg-panel-2/60 px-4 py-2.5 text-[12px] font-semibold uppercase tracking-wide text-muted">Edit project</h2>
                    <div className="grid grid-cols-2">
                      <button type="button" className={tile + " lg:border-b-0"} onClick={() => setPanel("styles")}><Paintbrush size={22} />Styles</button>
                      <button type="button" className={tile + " lg:border-b-0 lg:border-r-0"} onClick={() => setPanel("settings")}><Settings2 size={22} />Settings</button>
                    </div>
                  </section>
                  <p className="hidden px-1 text-[12px] text-faint lg:block">New content goes after the block you selected, or at the end. Click a block to select it.</p>
                </div>
              )}

              {panel === "styles" && (
                <div className="grid gap-4">
                  <button type="button" onClick={() => setPanel("add")} className="inline-flex items-center gap-1.5 text-[13px] font-medium text-muted hover:text-ink"><ArrowLeft size={14} /> Add content</button>
                  <section className="rounded-2xl border border-line bg-panel p-4">
                    <h2 className="text-[15px] font-semibold">Page background</h2>
                    <p className="mt-0.5 text-[13px] text-muted">Colour behind the blocks on the project page.</p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {PAGE_BGS.map((c) => (
                        <button key={c.hex || "d"} type="button" onClick={() => set("page_bg", c.hex)} aria-pressed={(form.page_bg ?? "") === c.hex}
                          className={"flex h-10 items-center gap-2 rounded-full border px-3 text-[13px] " + ((form.page_bg ?? "") === c.hex ? "border-ink bg-panel-2 font-semibold" : "border-line text-muted hover:text-ink")}>
                          <span className="h-4 w-4 rounded-full border border-line-strong" style={{ background: c.hex || "transparent" }} />{c.label}
                        </button>
                      ))}
                    </div>
                  </section>
                </div>
              )}

              {panel === "settings" && (
                <div className="grid gap-4">
                  <button type="button" onClick={() => setPanel("add")} className="inline-flex items-center gap-1.5 text-[13px] font-medium text-muted hover:text-ink"><ArrowLeft size={14} /> Add content</button>
                  <section className="grid gap-3 rounded-2xl border border-line bg-panel p-4">
                    <h2 className="text-[15px] font-semibold">Project details</h2>
                    <Field label="Title (English)" error={errors.title}><input {...txt("title")} className={inp + err("title")} maxLength={160} /></Field>
                    <Field label="العنوان (عربي)" dir="rtl"><input {...txt("title_ar")} className={inp} maxLength={160} /></Field>
                    <Field label="Client"><input {...txt("client")} className={inp} maxLength={120} /></Field>
                    <Field label="العميل (عربي)" dir="rtl"><input {...txt("client_ar")} className={inp} maxLength={120} /></Field>
                    <div className="grid grid-cols-2 gap-3">
                      <Field label="Category"><select {...txt("category")} className={inp}>{CATEGORIES.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}</select></Field>
                      <Field label="Year" error={errors.year}><input {...txt("year")} inputMode="numeric" maxLength={4} placeholder="2026" className={inp + err("year")} /></Field>
                    </div>
                    <Field label="Services" hint="Separate with commas"><input {...txt("services")} className={inp} /></Field>
                    <Field label="الخدمات" dir="rtl"><input {...txt("services_ar")} className={inp} /></Field>
                  </section>
                  <section className="grid gap-3 rounded-2xl border border-line bg-panel p-4">
                    <h2 className="text-[15px] font-semibold">Case study text</h2>
                    <Field label="The challenge"><textarea {...txt("challenge")} className={ta} /></Field>
                    <Field label="التحدي" dir="rtl"><textarea {...txt("challenge_ar")} className={ta} /></Field>
                    <Field label="Our solution"><textarea {...txt("solution")} className={ta} /></Field>
                    <Field label="الحل" dir="rtl"><textarea {...txt("solution_ar")} className={ta} /></Field>
                  </section>
                  <section className="rounded-2xl border border-line bg-panel p-4">
                    <h2 className="text-[15px] font-semibold">Cover image</h2>
                    <p className="mt-0.5 text-[13px] text-muted">Shown on the home and work pages.</p>
                    <div className="mt-3">
                      {form.cover_url ? (
                        <div className="relative overflow-hidden rounded-2xl bg-panel-2">
                          <Thumb url={form.cover_url} className="aspect-[4/3] w-full" />
                          <div className="absolute inset-x-2 bottom-2 flex justify-end gap-1">
                            <Button size="sm" onClick={() => setPick("cover")}>Replace</Button>
                            <button type="button" onClick={() => set("cover_url", "")} aria-label="Remove cover" className="grid h-9 w-9 place-items-center rounded-lg bg-panel text-accent"><X size={16} /></button>
                          </div>
                        </div>
                      ) : (
                        <button type="button" onClick={() => setPick("cover")} className={"grid aspect-[4/3] w-full place-items-center rounded-2xl border-2 border-dashed text-[14px] text-muted hover:border-ink hover:text-ink " + (errors.cover_url ? "border-accent" : "border-line-strong")}>
                          <span className="grid justify-items-center gap-2"><ImagePlus size={22} /> Choose cover</span>
                        </button>
                      )}
                      {errors.cover_url && <p className="mt-2 text-[12px] font-medium text-accent">{errors.cover_url}</p>}
                    </div>
                  </section>
                  <section className="grid gap-3 rounded-2xl border border-line bg-panel p-4">
                    <h2 className="text-[15px] font-semibold">Publishing</h2>
                    {isOwner ? (
                      <Field label="Status" hint="Only Published projects appear on the site.">
                        <select {...txt("status")} className={inp}>{STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}</select>
                      </Field>
                    ) : <p className="text-[13px] text-muted">Designers save drafts. The owner publishes.</p>}
                    <label className="flex items-center justify-between gap-3"><span className="text-[14px] font-medium">Feature on home page</span><input type="checkbox" checked={form.featured} onChange={(e) => set("featured", e.target.checked)} className="h-5 w-5 accent-[#DA1F26]" /></label>
                    <Field label="Order" hint="Lower numbers show first."><input type="number" value={form.sort_order} onChange={(e) => set("sort_order", Number(e.target.value))} className={inp} /></Field>
                    <Field label="External link (optional)" error={errors.project_url} hint="If the project also lives on Behance or a live site."><input {...txt("project_url")} type="url" placeholder="https://" className={inp + err("project_url")} /></Field>
                  </section>
                  {id && isOwner && (
                    <div className="flex items-center justify-between gap-2 px-1">
                      {live && <a href={`/work-details.html?id=${id}`} target="_blank" rel="noopener" className="inline-flex items-center gap-1.5 text-[13px] font-medium text-muted hover:text-ink"><ExternalLink size={14} /> View on site</a>}
                      <button type="button" onClick={() => setConfirmDel(true)} className="ml-auto inline-flex items-center gap-1.5 text-[13px] font-medium text-accent hover:underline"><Trash2 size={14} /> Delete project</button>
                    </div>
                  )}
                </div>
              )}
            </aside>
          )}
        </div>
      )}

      <MediaPicker
        open={pick !== null}
        multiple={pick !== "cover" && !(typeof pick === "object" && pick !== null && pick.mode === "replace")}
        onClose={() => setPick(null)}
        onPick={onPicked}
      />
      <ConfirmDialog open={confirmDel} title="Delete this project?" body={<>&quot;{form.title}&quot; will be removed from the dashboard and the site. This can&apos;t be undone.</>} confirmLabel="Delete project" busy={deleting} onConfirm={remove} onCancel={() => setConfirmDel(false)} />
    </div>
  );
}

export default function EditProjectPage() {
  return (
    <Suspense fallback={null}>
      <Builder />
    </Suspense>
  );
}
