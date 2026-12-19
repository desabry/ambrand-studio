"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Images, Copy, Trash2, Search } from "lucide-react";
import { useAuth } from "@/components/admin/auth";
import { Shell } from "@/components/admin/Shell";
import { Dropzone, Thumb } from "@/components/admin/MediaPicker";
import { ConfirmDialog, Empty, inputCls, useToast } from "@/components/admin/ui";
import { deleteMedia, displayName, isVideo, listMedia, prettyBytes, type MediaItem } from "@/lib/media";
import { createClient } from "@/lib/supabase/client";

type Kind = "all" | "image" | "video";

export default function MediaPage() {
  const toast = useToast();
  const { profile } = useAuth();
  const canDelete = profile?.role === "owner";
  const [items, setItems] = useState<MediaItem[] | null>(null);
  const [error, setError] = useState("");
  const [kind, setKind] = useState<Kind>("all");
  const [q, setQ] = useState("");
  const [toDelete, setToDelete] = useState<MediaItem | null>(null);
  const [usedBy, setUsedBy] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    listMedia().then(setItems).catch((e) => { setError(e.message); setItems([]); });
  }, []);
  useEffect(() => { load(); }, [load]);

  const shown = useMemo(() => {
    const term = q.trim().toLowerCase();
    return (items || []).filter((m) =>
      (kind === "all" || (kind === "video" ? isVideo(m.type || m.url) : !isVideo(m.type || m.url))) &&
      (!term || m.name.toLowerCase().includes(term))
    );
  }, [items, kind, q]);

  async function askDelete(m: MediaItem) {
    setToDelete(m);
    setUsedBy([]);
    // Warn if a project still points at this file.
    const { data } = await createClient().from("projects").select("title,cover_url,gallery");
    const hits = (data || []).filter((p: { cover_url: string | null; gallery: string[] | null }) => p.cover_url === m.url || (p.gallery || []).includes(m.url)).map((p: { title: string }) => p.title);
    setUsedBy(hits);
  }

  async function confirmDelete() {
    if (!toDelete) return;
    setBusy(true);
    try {
      await deleteMedia(toDelete.path);
      setItems((xs) => (xs || []).filter((x) => x.path !== toDelete.path));
      toast("ok", "File deleted.");
      setToDelete(null);
    } catch (e) {
      toast("error", e instanceof Error ? e.message : "Couldn't delete the file.");
    }
    setBusy(false);
  }

  async function copy(url: string) {
    try { await navigator.clipboard.writeText(url); toast("ok", "Link copied."); }
    catch { toast("error", "Couldn't copy. Select the link manually."); }
  }

  const total = (items || []).reduce((n, m) => n + (m.size || 0), 0);

  return (
    <Shell title="Media">
      <div className="mx-auto grid max-w-[1200px] grid-cols-[minmax(0,1fr)] gap-5">
        <Dropzone onUploaded={(up) => setItems((xs) => [...up, ...(xs || [])])} />

        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-3">
            <div role="tablist" aria-label="Filter by type" className="flex gap-1 rounded-xl border border-line bg-panel p-1">
              {(["all", "image", "video"] as Kind[]).map((k) => (
                <button key={k} role="tab" type="button" aria-selected={kind === k} onClick={() => setKind(k)}
                  className={"h-8 rounded-lg px-3 text-[13px] font-medium capitalize transition-colors " + (kind === k ? "bg-ink text-bg" : "text-muted hover:text-ink")}>
                  {k === "all" ? "All" : k + "s"}
                </button>
              ))}
            </div>
            {items && <span className="text-[13px] text-muted">{items.length} files / {prettyBytes(total)}</span>}
          </div>
          <label className="relative md:w-72">
            <span className="sr-only">Search files</span>
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search file name" className={inputCls + " h-10 pl-9"} />
          </label>
        </div>

        {error && <p role="alert" className="rounded-xl bg-accent-soft px-4 py-3 text-[14px] text-accent">{error}</p>}

        {!items ? (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4" aria-busy="true">
            {Array.from({ length: 8 }).map((_, i) => <div key={i} className="aspect-square animate-pulse rounded-3xl bg-panel" />)}
          </div>
        ) : items.length === 0 ? (
          <Empty icon={<Images size={22} />} title="No media yet" body="Upload images and videos here, then use them as project covers and galleries." />
        ) : shown.length === 0 ? (
          <p className="rounded-3xl border border-line bg-panel px-6 py-10 text-center text-[14px] text-muted">No files match.</p>
        ) : (
          <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {shown.map((m) => (
              <li key={m.path} className="min-w-0 overflow-hidden rounded-3xl border border-line bg-panel">
                <a href={m.url} target="_blank" rel="noopener" className="block aspect-square bg-panel-2">
                  <Thumb url={m.url} alt={displayName(m.name)} className="h-full w-full" />
                </a>
                <div className="flex items-center gap-2 p-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-medium" title={displayName(m.name)}>{displayName(m.name)}</p>
                    <p className="text-[12px] text-faint">{m.size ? prettyBytes(m.size) : ""}</p>
                  </div>
                  <button type="button" onClick={() => copy(m.url)} aria-label={`Copy link to ${displayName(m.name)}`} title="Copy link" className="grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-panel-2 hover:text-ink"><Copy size={15} /></button>
                  {canDelete && <button type="button" onClick={() => askDelete(m)} aria-label={`Delete ${displayName(m.name)}`} title="Delete" className="grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-accent-soft hover:text-accent"><Trash2 size={15} /></button>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <ConfirmDialog
        open={!!toDelete}
        title="Delete this file?"
        body={
          <>
            <span className="block">{toDelete ? displayName(toDelete.name) : ""} will be deleted permanently.</span>
            {usedBy.length > 0 && <span className="mt-2 block font-medium text-accent">It&apos;s still used by: {usedBy.join(", ")}. Those pages will show an empty space.</span>}
          </>
        }
        confirmLabel="Delete file"
        busy={busy}
        onConfirm={confirmDelete}
        onCancel={() => setToDelete(null)}
      />
    </Shell>
  );
}
