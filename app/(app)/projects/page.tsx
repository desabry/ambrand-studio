"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { FolderKanban, Plus, Pencil, Trash2, Eye, EyeOff, Star } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/components/admin/auth";
import { useI18n } from "@/components/admin/i18n";
import { Shell } from "@/components/admin/Shell";
import { Thumb } from "@/components/admin/MediaPicker";
import { Button, ConfirmDialog, Empty, SearchBox, Segmented, StatusPill, useToast } from "@/components/admin/ui";
import { STATUSES, STATUS_LABEL, categoryLabel, type Project, type Status } from "@/lib/projects";

const COLS = "id,title,title_ar,client,category,year,status,cover_url,featured,sort_order,updated_at,created_at,created_by";

export default function ProjectsPage() {
  const supabase = createClient();
  const toast = useToast();
  const { t, lang } = useI18n();
  const { profile } = useAuth();
  const isOwner = profile?.role === "owner";
  const [rows, setRows] = useState<Project[] | null>(null);
  const [error, setError] = useState("");
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<"all" | Status>("all");
  const [toDelete, setToDelete] = useState<Project | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setError("");
    const { data, error } = await supabase.from("projects").select(COLS).order("sort_order", { ascending: true }).order("created_at", { ascending: false });
    if (error) { setError(error.message); setRows([]); return; }
    setRows((data as unknown as Project[]) ?? []);
  }, [supabase]);

  useEffect(() => { load(); }, [load]);

  const shown = useMemo(() => {
    const term = q.trim().toLowerCase();
    return (rows || []).filter((p) =>
      (status === "all" || p.status === status) &&
      (!term || [p.title, p.title_ar, p.client, p.category].some((v) => String(v || "").toLowerCase().includes(term)))
    );
  }, [rows, q, status]);

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: rows?.length ?? 0 };
    (rows || []).forEach((p) => { c[p.status] = (c[p.status] ?? 0) + 1; });
    return c;
  }, [rows]);

  async function setPublished(p: Project, publish: boolean) {
    const next: Status = publish ? "published" : "draft";
    const { error } = await supabase.from("projects").update({ status: next }).eq("id", p.id);
    if (error) { toast("error", error.message); return; }
    setRows((xs) => (xs || []).map((x) => (x.id === p.id ? { ...x, status: next } : x)));
    toast("ok", t(publish ? '"{x}" is live on the site.' : '"{x}" is hidden from the site.', { x: p.title }));
  }

  async function confirmDelete() {
    if (!toDelete) return;
    setBusy(true);
    const { error } = await supabase.from("projects").delete().eq("id", toDelete.id);
    setBusy(false);
    if (error) { toast("error", error.message); return; }
    setRows((xs) => (xs || []).filter((x) => x.id !== toDelete.id));
    toast("ok", t('"{x}" deleted.', { x: toDelete.title }));
    setToDelete(null);
  }

  const cta = "inline-flex h-11 shrink-0 items-center gap-2 rounded-xl bg-accent px-4 text-[14px] font-bold text-accent-ink transition-colors hover:bg-[#BD1E24]";
  const cols = "sm:grid sm:grid-cols-[minmax(0,1fr)_130px_auto] sm:items-center sm:gap-5 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)_64px_130px_216px]";
  const iconBtn = "grid h-10 w-10 place-items-center rounded-xl text-muted transition-colors hover:bg-panel-2 hover:text-ink";

  return (
    <Shell title={t("Projects")}>
      <div className="mx-auto grid max-w-[1320px] grid-cols-[minmax(0,1fr)] gap-5">
        <div className="flex min-w-0 flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <Segmented label={t("Filter by status")} value={status} onChange={setStatus}
            options={(["all", ...STATUSES] as const).map((s) => ({ value: s, label: s === "all" ? t("All") : t(STATUS_LABEL[s]), count: counts[s] ?? 0 }))} />
          <div className="flex gap-2">
            <SearchBox label={t("Search projects")} placeholder={t("Search title or client")} value={q} onChange={setQ} className="min-w-0 flex-1 xl:w-64" />
            <Link href="/projects/edit/" className={cta}><Plus size={18} aria-hidden="true" />{t("New project")}</Link>
          </div>
        </div>

        {error && <p role="alert" className="rounded-xl bg-accent-soft px-4 py-3 text-[14px] text-danger">{error}</p>}

        {!rows ? (
          <div className="grid gap-px overflow-hidden rounded-3xl border border-line bg-panel" aria-busy="true">
            {[0, 1, 2, 3].map((i) => <div key={i} className="m-4 h-16 animate-pulse rounded-xl bg-panel-2" />)}
          </div>
        ) : rows.length === 0 ? (
          <Empty icon={<FolderKanban size={22} />} title={t("No projects yet")} body={t("Add your first case study. It stays private until you publish it.")}
            action={<Link href="/projects/edit/" className={cta}><Plus size={18} aria-hidden="true" />{t("New project")}</Link>} />
        ) : shown.length === 0 ? (
          <p className="rounded-3xl border border-line bg-panel px-6 py-12 text-center text-[15px] text-muted">{t("No projects match this filter.")}</p>
        ) : (
          <div className="min-w-0 overflow-hidden rounded-3xl border border-line bg-panel">
            <div className={"hidden border-b border-line bg-panel-2 px-5 py-3 text-[13px] text-muted xl:!grid " + cols} aria-hidden="true">
              <span>{t("Project")}</span><span>{t("Client")}</span><span>{t("Year")}</span><span>{t("Status")}</span><span />
            </div>
            <ul className="divide-y divide-line">
              {shown.map((p) => {
                const name = (lang === "ar" && p.title_ar) || p.title;
                return (
                  <li key={p.id} className={"px-3 py-3 transition-colors hover:bg-panel-2/60 sm:px-5 " + cols}>
                    <Link href={`/projects/edit/?id=${p.id}`} className="group flex min-w-0 items-center gap-4">
                      <span className="block h-[66px] w-[88px] shrink-0 overflow-hidden rounded-xl bg-panel-2 ring-1 ring-line">
                        {p.cover_url ? <Thumb url={p.cover_url} className="h-full w-full" /> : <span className="grid h-full w-full place-items-center text-[20px] font-black text-faint">{p.title.slice(0, 1).toUpperCase()}</span>}
                      </span>
                      <span className="min-w-0">
                        <span className="flex items-center gap-2"><bdi className="truncate text-[16px] font-bold underline-offset-4 group-hover:underline">{name}</bdi>{p.featured && <Star size={15} className="shrink-0 fill-current text-accent" aria-label={t("Featured")} />}</span>
                        <span className="mt-0.5 block truncate text-[14px] text-muted">{t(categoryLabel(p.category))}</span>
                      </span>
                    </Link>
                    <span className="hidden truncate text-[14px] xl:block"><bdi>{p.client || "–"}</bdi></span>
                    <span className="hidden text-[14px] text-muted xl:block">{p.year || "–"}</span>
                    <div className="mt-2 flex items-center justify-between sm:contents">
                      <StatusPill status={p.status} />
                      <div className="flex items-center justify-end">
                        {isOwner && (p.status === "published" ? (
                          <Button size="sm" variant="ghost" className="!h-10" onClick={() => setPublished(p, false)} title={t("Hide from site")} aria-label={t("Unpublish {x}", { x: name })}><EyeOff size={17} /><span className="hidden xl:inline">{t("Unpublish")}</span></Button>
                        ) : (
                          <Button size="sm" variant="ghost" className="!h-10" onClick={() => setPublished(p, true)} title={t("Show on site")} aria-label={t("Publish {x}", { x: name })}><Eye size={17} /><span className="hidden xl:inline">{t("Publish")}</span></Button>
                        ))}
                        <Link href={`/projects/edit/?id=${p.id}`} className={iconBtn} aria-label={t("Edit {x}", { x: name })} title={t("Edit")}><Pencil size={17} /></Link>
                        {isOwner && <button type="button" onClick={() => setToDelete(p)} className={iconBtn + " hover:!text-danger"} aria-label={t("Delete {x}", { x: name })} title={t("Delete")}><Trash2 size={17} /></button>}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={!!toDelete}
        title={t("Delete this project?")}
        body={t('"{x}" will be removed from the dashboard and the site. This can\'t be undone. Its images stay in Media.', { x: toDelete?.title ?? "" })}
        confirmLabel={t("Delete project")}
        busy={busy}
        onConfirm={confirmDelete}
        onCancel={() => setToDelete(null)}
      />
    </Shell>
  );
}
