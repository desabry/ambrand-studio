"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { FolderKanban, Plus, Search, Pencil, Trash2, Eye, EyeOff, Star } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/components/admin/auth";
import { Shell } from "@/components/admin/Shell";
import { Thumb } from "@/components/admin/MediaPicker";
import { Button, ConfirmDialog, Empty, StatusPill, inputCls, useToast } from "@/components/admin/ui";
import { STATUSES, STATUS_LABEL, categoryLabel, type Project, type Status } from "@/lib/projects";

const COLS = "id,title,title_ar,client,category,year,status,cover_url,featured,sort_order,updated_at,created_at,created_by";

export default function ProjectsPage() {
  const supabase = createClient();
  const toast = useToast();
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
    toast("ok", publish ? `"${p.title}" is live on the site.` : `"${p.title}" is hidden from the site.`);
  }

  async function confirmDelete() {
    if (!toDelete) return;
    setBusy(true);
    const { error } = await supabase.from("projects").delete().eq("id", toDelete.id);
    setBusy(false);
    if (error) { toast("error", error.message); return; }
    setRows((xs) => (xs || []).filter((x) => x.id !== toDelete.id));
    toast("ok", `"${toDelete.title}" deleted.`);
    setToDelete(null);
  }

  return (
    <Shell
      title="Projects"
      actions={
        <Link href="/projects/edit/" className="hidden h-10 items-center gap-2 rounded-xl bg-accent px-4 text-[14px] font-semibold text-accent-ink hover:bg-[#BD1E24] sm:flex">
          <Plus size={17} /> New project
        </Link>
      }
    >
      <div className="mx-auto grid max-w-[1200px] grid-cols-[minmax(0,1fr)] gap-5">
        <div className="flex min-w-0 flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div role="tablist" aria-label="Filter by status" className="flex min-w-0 max-w-full gap-1 overflow-x-auto rounded-xl border border-line bg-panel p-1">
            {(["all", ...STATUSES] as const).map((s) => (
              <button
                key={s} role="tab" type="button" aria-selected={status === s} onClick={() => setStatus(s)}
                className={"h-8 shrink-0 rounded-lg px-3 text-[13px] font-medium transition-colors " + (status === s ? "bg-ink text-bg" : "text-muted hover:text-ink")}
              >
                {s === "all" ? "All" : STATUS_LABEL[s]} <span className="ml-1 opacity-60">{counts[s] ?? 0}</span>
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <label className="relative flex-1 md:w-72 md:flex-none">
              <span className="sr-only">Search projects</span>
              <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search title or client" className={inputCls + " h-10 pl-9"} />
            </label>
            <Link href="/projects/edit/" className="flex h-10 items-center gap-2 rounded-xl bg-accent px-4 text-[14px] font-semibold text-accent-ink sm:hidden">
              <Plus size={17} /> New
            </Link>
          </div>
        </div>

        {error && <p role="alert" className="rounded-xl bg-accent-soft px-4 py-3 text-[14px] text-accent">{error}</p>}

        {!rows ? (
          <div className="grid gap-3" aria-busy="true">
            {[0, 1, 2].map((i) => <div key={i} className="h-24 animate-pulse rounded-3xl bg-panel" />)}
          </div>
        ) : rows.length === 0 ? (
          <Empty
            icon={<FolderKanban size={22} />}
            title="No projects yet"
            body="Add your first case study. It stays private until you publish it."
            action={<Link href="/projects/edit/" className="inline-flex h-11 items-center gap-2 rounded-xl bg-accent px-4 text-[14px] font-semibold text-accent-ink"><Plus size={17} /> New project</Link>}
          />
        ) : shown.length === 0 ? (
          <p className="rounded-3xl border border-line bg-panel px-6 py-10 text-center text-[14px] text-muted">No projects match this filter.</p>
        ) : (
          <ul className="grid gap-3">
            {shown.map((p) => (
              <li key={p.id} className="flex min-w-0 items-center gap-4 rounded-3xl border border-line bg-panel p-3 pr-4 sm:p-4">
                <Link href={`/projects/edit/?id=${p.id}`} className="block h-16 w-20 shrink-0 overflow-hidden rounded-2xl bg-panel-2 sm:h-20 sm:w-28">
                  {p.cover_url ? <Thumb url={p.cover_url} className="h-full w-full" /> : <span className="grid h-full w-full place-items-center text-[20px] font-black text-faint">{p.title.slice(0, 1).toUpperCase()}</span>}
                </Link>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <Link href={`/projects/edit/?id=${p.id}`} className="truncate text-[16px] font-semibold hover:underline">{p.title}</Link>
                    {p.featured && <Star size={14} className="shrink-0 fill-current text-accent" aria-label="Featured" />}
                  </div>
                  <p className="mt-0.5 truncate text-[13px] text-muted">
                    {[categoryLabel(p.category), p.client, p.year].filter(Boolean).join(" / ")}
                  </p>
                  <div className="mt-2 sm:hidden"><StatusPill status={p.status} /></div>
                </div>
                <div className="hidden sm:block"><StatusPill status={p.status} /></div>
                <div className="flex shrink-0 items-center gap-1">
                  {isOwner && (p.status === "published" ? (
                    <Button size="sm" variant="ghost" onClick={() => setPublished(p, false)} title="Hide from site" aria-label={`Unpublish ${p.title}`}><EyeOff size={16} /><span className="hidden lg:inline">Unpublish</span></Button>
                  ) : (
                    <Button size="sm" variant="ghost" onClick={() => setPublished(p, true)} title="Show on site" aria-label={`Publish ${p.title}`}><Eye size={16} /><span className="hidden lg:inline">Publish</span></Button>
                  ))}
                  <Link href={`/projects/edit/?id=${p.id}`} className="grid h-9 w-9 place-items-center rounded-lg text-muted hover:bg-panel-2 hover:text-ink" aria-label={`Edit ${p.title}`} title="Edit"><Pencil size={16} /></Link>
                  {isOwner && <button type="button" onClick={() => setToDelete(p)} className="grid h-9 w-9 place-items-center rounded-lg text-muted hover:bg-accent-soft hover:text-accent" aria-label={`Delete ${p.title}`} title="Delete"><Trash2 size={16} /></button>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <ConfirmDialog
        open={!!toDelete}
        title="Delete this project?"
        body={<>&quot;{toDelete?.title}&quot; will be removed from the dashboard and the site. This can&apos;t be undone. Its images stay in Media.</>}
        confirmLabel="Delete project"
        busy={busy}
        onConfirm={confirmDelete}
        onCancel={() => setToDelete(null)}
      />
    </Shell>
  );
}
