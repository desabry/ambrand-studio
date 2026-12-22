"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { BookOpen, ExternalLink, FileUp, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/components/admin/auth";
import { useI18n } from "@/components/admin/i18n";
import { Shell } from "@/components/admin/Shell";
import { prettyBytes } from "@/lib/media";
import { Button, ConfirmDialog, Empty, Field, inputCls, useToast } from "@/components/admin/ui";
import { BASE, SITE_URL } from "@/lib/site";

type Profile = { id: string; title: string; pdf_url: string | null; pages: string[]; published: boolean };
const BUCKET = "uploads";
const MAX_PAGES = 120;
const MAX_PDF = 50 * 1024 * 1024;
const WIDTH = 1920; // rendered page width in px (a 1920 x 1080 deck gives 16:9 pages)

function pathOf(url: string) {
  const i = url.indexOf(`/${BUCKET}/`);
  return i < 0 ? null : decodeURIComponent(url.slice(i + BUCKET.length + 2).split("?")[0]);
}

export default function ProfilePage() {
  const { t } = useI18n();
  const supabase = createClient();
  const toast = useToast();
  const { profile } = useAuth();
  const isOwner = profile?.role === "owner";
  const [row, setRow] = useState<Profile | null | undefined>(undefined);
  const [error, setError] = useState("");
  const [title, setTitle] = useState("Company Profile");
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState("");
  const [progress, setProgress] = useState<{ step: string; done: number; total: number } | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    const { data, error } = await supabase.from("company_profile").select("id,title,pdf_url,pages,published").order("updated_at", { ascending: false }).limit(1);
    if (error) { setError(error.message); setRow(null); return; }
    const r = (data?.[0] as Profile | undefined) ?? null;
    setRow(r);
    if (r) setTitle(r.title);
  }, [supabase]);
  useEffect(() => { if (isOwner) load(); }, [isOwner, load]);

  function choose(f: File | null) {
    setFileError("");
    if (!f) { setFile(null); return; }
    if (f.type !== "application/pdf" && !/\.pdf$/i.test(f.name)) { setFileError("Choose a PDF file."); setFile(null); return; }
    if (f.size > MAX_PDF) { setFileError("The PDF is over 50 MB. Compress it and try again."); setFile(null); return; }
    setFile(f);
  }

  async function upload() {
    if (!file) return;
    const stamp = Date.now().toString(36);
    const folder = `profile/${stamp}`;
    const pageUrls: string[] = [];
    const newPaths: string[] = [];
    try {
      setProgress({ step: t("Reading the PDF"), done: 0, total: 1 });
      const pdfjs = await import("pdfjs-dist");
      pdfjs.GlobalWorkerOptions.workerSrc = BASE + "/pdf-worker/pdf.worker.min.js";
      const doc = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
      if (doc.numPages > MAX_PAGES) throw new Error(t("The PDF has {a} pages. The limit is {b}.", { a: doc.numPages, b: MAX_PAGES }));
      setProgress({ step: t("Uploading the PDF"), done: 0, total: doc.numPages + 1 });
      const pdfPath = `${folder}/profile.pdf`;
      const up = await supabase.storage.from(BUCKET).upload(pdfPath, file, { contentType: "application/pdf", cacheControl: "31536000" });
      if (up.error) throw new Error(up.error.message);
      newPaths.push(pdfPath);
      const pdfUrl = supabase.storage.from(BUCKET).getPublicUrl(pdfPath).data.publicUrl;
      for (let n = 1; n <= doc.numPages; n++) {
        setProgress({ step: t("Page {a} of {b}", { a: n, b: doc.numPages }), done: n, total: doc.numPages + 1 });
        const page = await doc.getPage(n);
        const base = page.getViewport({ scale: 1 });
        const vp = page.getViewport({ scale: WIDTH / base.width });
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(vp.width); canvas.height = Math.round(vp.height);
        const ctx = canvas.getContext("2d")!;
        ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvas, canvasContext: ctx, viewport: vp }).promise;
        const blob: Blob = await new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error(t("Couldn't render a page.")))), "image/jpeg", 0.82));
        const path = `${folder}/page-${String(n).padStart(3, "0")}.jpg`;
        const r = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: "image/jpeg", cacheControl: "31536000" });
        if (r.error) throw new Error(r.error.message);
        newPaths.push(path);
        pageUrls.push(supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl);
        page.cleanup();
      }
      const payload = { title: title.trim() || "Company Profile", pdf_url: pdfUrl, pages: pageUrls };
      const old = row;
      const res = old ? await supabase.from("company_profile").update(payload).eq("id", old.id) : await supabase.from("company_profile").insert({ ...payload, published: false });
      if (res.error) throw new Error(res.error.message);
      if (old) {
        const gone = [old.pdf_url, ...old.pages].map((u) => (u ? pathOf(u) : null)).filter((p): p is string => !!p && p.startsWith("profile/"));
        if (gone.length) await supabase.storage.from(BUCKET).remove(gone);
      }
      toast("ok", t(old?.published ? "Uploaded {n} pages." : "Uploaded {n} pages. Turn on “Show on the site” to publish.", { n: pageUrls.length }));
      setFile(null); if (input.current) input.current.value = "";
      load();
    } catch (e) {
      if (newPaths.length) await supabase.storage.from(BUCKET).remove(newPaths);
      toast("error", e instanceof Error ? e.message : t("The upload failed."));
    } finally {
      setProgress(null);
    }
  }

  async function togglePublish() {
    if (!row) return;
    const { error } = await supabase.from("company_profile").update({ published: !row.published }).eq("id", row.id);
    if (error) { toast("error", error.message); return; }
    setRow({ ...row, published: !row.published });
    toast("ok", row.published ? t("Hidden from the site.") : t("Now live on the Company Profile page."));
  }

  async function saveTitle() {
    if (!row) return;
    const name = title.trim() || "Company Profile";
    const { error } = await supabase.from("company_profile").update({ title: name }).eq("id", row.id);
    if (error) { toast("error", error.message); return; }
    setRow({ ...row, title: name });
    toast("ok", t("Title saved."));
  }

  async function remove() {
    if (!row) return;
    const paths = [row.pdf_url, ...row.pages].map((u) => (u ? pathOf(u) : null)).filter((p): p is string => !!p && p.startsWith("profile/"));
    const { error } = await supabase.from("company_profile").delete().eq("id", row.id);
    if (error) { toast("error", error.message); return; }
    if (paths.length) await supabase.storage.from(BUCKET).remove(paths);
    setConfirmRemove(false); setRow(null); setTitle("Company Profile");
    toast("ok", t("Company profile removed."));
  }

  if (profile && !isOwner) return <Shell title={t("Company profile")}><div className="mx-auto max-w-md rounded-3xl border border-line bg-panel p-8 text-center text-[15px] text-muted">{t("The company profile is managed by the studio owner.")}</div></Shell>;

  const inp = inputCls + " h-11";
  return (
    <Shell title={t("Company profile")}>
      <div className="mx-auto grid max-w-[900px] grid-cols-[minmax(0,1fr)] gap-4">
        <p className="max-w-2xl text-[14px] text-muted">{t("Upload your company profile as a PDF. Each page becomes a page of the flip-through magazine on the site, and visitors can download the PDF.")}</p>
        {error && <p role="alert" className="rounded-xl bg-accent-soft px-4 py-3 text-[14px] text-accent">{t(error)}</p>}

        <section className="grid gap-4 rounded-3xl border border-line bg-panel p-5 sm:p-6">
          <h2 className="text-[16px] font-semibold">{row ? t("Replace the PDF") : t("Upload the PDF")}</h2>
          <Field label={t("Title")} hint={t("Shown above the magazine.")}><input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} className={inp} /></Field>
          <div className="grid gap-2">
            <input ref={input} type="file" accept="application/pdf,.pdf" className="sr-only" id="pdf-input" onChange={(e) => choose(e.target.files?.[0] ?? null)} />
            <div className="flex flex-wrap items-center gap-3">
              <Button onClick={() => input.current?.click()} disabled={!!progress}><FileUp size={17} /> {file ? t("Choose another PDF") : t("Choose PDF")}</Button>
              {file && <bdi className="text-[14px] text-muted">{file.name} ({prettyBytes(file.size)})</bdi>}
            </div>
            {fileError && <p role="alert" className="text-[13px] text-accent">{t(fileError)}</p>}
            <p className="text-[12px] text-faint">{t("PDF up to 50 MB and 120 pages. Keep the pages the same size.")}</p>
          </div>
          {progress && (
            <div role="status" className="grid gap-2">
              <p className="text-[14px] font-medium">{progress.step}…</p>
              <div className="h-2 overflow-hidden rounded-full bg-panel-2"><div className="h-full bg-accent transition-[width]" style={{ width: `${Math.round((progress.done / progress.total) * 100)}%` }} /></div>
              <p className="text-[12px] text-faint">{t("Keep this tab open until it finishes.")}</p>
            </div>
          )}
          <div><Button variant="primary" onClick={upload} disabled={!file || !!progress}>{progress ? t("Working…") : row ? t("Replace and convert") : t("Upload and convert")}</Button></div>
        </section>

        {row === undefined ? (
          <div className="h-32 animate-pulse rounded-3xl bg-panel" />
        ) : !row ? (
          <Empty icon={<BookOpen size={22} />} title={t("No company profile yet")} body={t("Choose your PDF above. It is converted in your browser, so nothing is installed.")} />
        ) : (
          <section className="grid gap-4 rounded-3xl border border-line bg-panel p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-[16px] font-semibold">{row.title}</h2>
                <p className="text-[13px] text-muted">{t("{n} pages", { n: row.pages.length })}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <a href={SITE_URL + "/profile.html"} target="_blank" rel="noreferrer" className="inline-flex h-10 items-center gap-2 rounded-xl border border-line-strong px-4 text-[14px] font-medium hover:bg-panel-2"><ExternalLink size={16} />{t("View page")}</a>
                <Button variant="ghost" onClick={() => setConfirmRemove(true)}><Trash2 size={16} />{t("Remove")}</Button>
              </div>
            </div>
            <label className="flex items-center justify-between gap-3 rounded-2xl border border-line px-4 py-3">
              <span className="text-[14px] font-medium">{t("Show on the site")}</span>
              <input type="checkbox" checked={row.published} onChange={togglePublish} className="h-5 w-5 accent-[#DA1F26]" />
            </label>
            <div className="flex items-end gap-2">
              <div className="flex-1"><Field label={t("Title")}><input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} className={inp} /></Field></div>
              <Button onClick={saveTitle} disabled={title.trim() === row.title}>{t("Save title")}</Button>
            </div>
            <ul className="grid grid-cols-3 gap-3 sm:grid-cols-5 md:grid-cols-6">
              {row.pages.map((u, i) => (
                <li key={u} className="overflow-hidden rounded-lg border border-line bg-panel-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={u} alt={t("Page {n}", { n: i + 1 })} loading="lazy" className="aspect-[3/4] w-full object-cover" />
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
      <ConfirmDialog open={confirmRemove} title={t("Remove the company profile?")} body={t("The pages and the PDF are deleted for good and the page on the site goes empty.")} confirmLabel={t("Remove")} onConfirm={remove} onCancel={() => setConfirmRemove(false)} />
    </Shell>
  );
}
