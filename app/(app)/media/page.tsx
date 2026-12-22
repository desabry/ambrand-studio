"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Images, Copy, Trash2 } from "lucide-react";
import { useAuth } from "@/components/admin/auth";
import { useI18n } from "@/components/admin/i18n";
import { Shell } from "@/components/admin/Shell";
import { Dropzone, Thumb } from "@/components/admin/MediaPicker";
import { ConfirmDialog, Empty, SearchBox, Segmented, useToast } from "@/components/admin/ui";
import { deleteMedia, displayName, isVideo, listMedia, prettyBytes, type MediaItem } from "@/lib/media";
import { createClient } from "@/lib/supabase/client";

type Kind = "all" | "image" | "video";

export default function MediaPage() {
  const toast = useToast();
  const { t } = useI18n();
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
      toast("ok", t("File deleted."));
      setToDelete(null);
    } catch (e) {
      toast("error", e instanceof Error ? e.message : t("Couldn't delete the file."));
    }
    setBusy(false);
  }

  async function copy(url: string) {
    try { await navigator.clipboard.writeText(url); toast("ok", t("Link copied.")); }
    catch { toast("error", t("Couldn't copy. Select the link manually.")); }
  }

  const grid = "grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5";
  const total = (items || []).reduce((n, m) => n + (m.size || 0), 0);

  return (
    <Shell title={t("Media")}>
      <div className="mx-auto grid max-w-[1320px] grid-cols-[minmax(0,1fr)] gap-5">
        <Dropzone onUploaded={(up) => setItems((xs) => [...up, ...(xs || [])])} />

        <div className="flex flex-col gap-3 md:flex-row md:items-center">
          <Segmented<Kind> label={t("Filter by type")} value={kind} onChange={setKind} className="self-start"
            options={[{ value: "all", label: t("All") }, { value: "image", label: t("Images") }, { value: "video", label: t("Videos") }]} />
          {items && <p className="flex-1 text-[14px] text-muted">{t("{n} files, {size}", { n: items.length, size: "\u2066" + prettyBytes(total) + "\u2069" })}</p>}
          <SearchBox label={t("Search files")} placeholder={t("Search file name")} value={q} onChange={setQ} className="md:w-72" />
        </div>

        {error && <p role="alert" className="rounded-xl bg-accent-soft px-4 py-3 text-[14px] text-danger">{error}</p>}

        {!items ? (
          <div className={grid} aria-busy="true">{Array.from({ length: 10 }).map((_, i) => <div key={i} className="aspect-[4/3] animate-pulse rounded-2xl bg-panel" />)}</div>
        ) : items.length === 0 ? (
          <Empty icon={<Images size={22} />} title={t("No media yet")} body={t("Upload images and videos here, then use them as project covers and galleries.")} />
        ) : shown.length === 0 ? (
          <p className="rounded-3xl border border-line bg-panel px-6 py-12 text-center text-[15px] text-muted">{t("No files match.")}</p>
        ) : (
          <ul className={grid}>
            {shown.map((m) => (
              <li key={m.path} className="min-w-0">
                <a href={m.url} target="_blank" rel="noopener" className="block aspect-[4/3] overflow-hidden rounded-2xl bg-panel ring-1 ring-line transition-shadow hover:ring-2 hover:ring-ink">
                  <Thumb url={m.url} alt={displayName(m.name)} className="h-full w-full" />
                </a>
                <div className="mt-1.5 flex items-center">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[14px] font-semibold" title={displayName(m.name)}><bdi>{displayName(m.name)}</bdi></p>
                    <p className="text-[13px] text-muted"><bdi>{m.size ? prettyBytes(m.size) : ""}</bdi></p>
                  </div>
                  <button type="button" onClick={() => copy(m.url)} aria-label={t("Copy link to {x}", { x: displayName(m.name) })} title={t("Copy link")} className="grid h-10 w-9 shrink-0 place-items-center rounded-lg text-muted hover:bg-panel hover:text-ink"><Copy size={16} /></button>
                  {canDelete && <button type="button" onClick={() => askDelete(m)} aria-label={t("Delete {x}", { x: displayName(m.name) })} title={t("Delete")} className="grid h-10 w-9 shrink-0 place-items-center rounded-lg text-muted hover:bg-panel hover:text-danger"><Trash2 size={16} /></button>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <ConfirmDialog
        open={!!toDelete}
        title={t("Delete this file?")}
        body={
          <>
            <span className="block">{t("{x} will be deleted permanently.", { x: toDelete ? displayName(toDelete.name) : "" })}</span>
            {usedBy.length > 0 && <span className="mt-2 block font-semibold text-danger">{t("It's still used by: {x}. Those pages will show an empty space.", { x: usedBy.join(", ") })}</span>}
          </>
        }
        confirmLabel={t("Delete file")}
        busy={busy}
        onConfirm={confirmDelete}
        onCancel={() => setToDelete(null)}
      />
    </Shell>
  );
}
