"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Film, Upload, X } from "lucide-react";
import { ACCEPT, isVideo, listMedia, uploadFile, type MediaItem } from "@/lib/media";
import { useI18n } from "./i18n";
import { Button, useToast } from "./ui";

/** Drop zone + file input that uploads to the media library. */
export function Dropzone({ onUploaded, compact = false }: { onUploaded: (items: MediaItem[]) => void; compact?: boolean }) {
  const { t } = useI18n();
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);

  const handle = useCallback(
    async (files: FileList | File[]) => {
      const list = Array.from(files);
      if (!list.length) return;
      setProgress({ done: 0, total: list.length });
      const ok: MediaItem[] = [];
      for (const f of list) {
        try {
          ok.push(await uploadFile(f));
        } catch (e) {
          toast("error", e instanceof Error ? e.message : `Couldn't upload ${f.name}.`);
        }
        setProgress((p) => (p ? { ...p, done: p.done + 1 } : p));
      }
      setProgress(null);
      if (ok.length) {
        toast("ok", ok.length === 1 ? t("File uploaded.") : t("{n} files uploaded.", { n: ok.length }));
        onUploaded(ok);
      }
    },
    [onUploaded, toast, t]
  );

  return (
    <div
      onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); handle(e.dataTransfer.files); }}
      className={
        "flex flex-col items-center gap-x-4 gap-y-3 rounded-3xl border-2 border-dashed px-5 text-center transition-colors sm:flex-row sm:text-start " +
        (compact ? "py-4 " : "py-5 ") +
        (over ? "border-accent bg-accent-soft" : "border-line-strong bg-panel")
      }
    >
      <input ref={input} type="file" multiple accept={ACCEPT.join(",")} className="sr-only" tabIndex={-1} onChange={(e) => { if (e.target.files) handle(e.target.files); e.target.value = ""; }} />
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-panel-2 text-ink"><Upload size={20} aria-hidden="true" /></span>
      {progress ? (
        <p className="flex-1 text-[15px] font-semibold" role="status">{t("Uploading {a} of {b}…", { a: Math.min(progress.done + 1, progress.total), b: progress.total })}</p>
      ) : (
        <>
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-semibold">{t("Drop files here to add them to the library")}</p>
            <p className="mt-0.5 text-[13px] text-muted">{t("JPG, PNG, WebP, AVIF, GIF, MP4 or WebM, up to 50 MB each")}</p>
          </div>
          <Button variant={compact ? "outline" : "primary"} onClick={() => input.current?.click()}>{t("Choose files")}</Button>
        </>
      )}
    </div>
  );
}

export function Thumb({ url, alt = "", className = "" }: { url: string; alt?: string; className?: string }) {
  if (isVideo(url)) {
    return (
      <span className={"relative block bg-ink " + className}>
        <video src={url} muted playsInline preload="metadata" className="h-full w-full object-cover" />
        <Film size={14} className="absolute start-2 top-2 text-white drop-shadow" />
      </span>
    );
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={url} alt={alt} loading="lazy" className={"object-cover " + className} />;
}

/** Modal that lets you pick one or several files from the library (or upload new ones). */
export function MediaPicker({ open, multiple = false, onClose, onPick }: { open: boolean; multiple?: boolean; onClose: () => void; onPick: (urls: string[]) => void }) {
  const { t } = useI18n();
  const ref = useRef<HTMLDialogElement>(null);
  const [items, setItems] = useState<MediaItem[] | null>(null);
  const [error, setError] = useState("");
  const [picked, setPicked] = useState<string[]>([]);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      d.showModal();
      setPicked([]);
      setError("");
      listMedia().then(setItems).catch((e) => setError(e.message));
    }
    if (!open && d.open) d.close();
  }, [open]);

  const toggle = (url: string) => {
    if (!multiple) { setPicked([url]); return; }
    setPicked((p) => (p.includes(url) ? p.filter((u) => u !== url) : [...p, url]));
  };

  return (
    <dialog
      ref={ref}
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      className="m-auto flex max-h-[88vh] w-[min(94vw,960px)] flex-col overflow-hidden rounded-3xl border border-line bg-panel p-0 text-ink backdrop:bg-black/50 [&:not([open])]:hidden"
    >
      <div className="flex items-center justify-between border-b border-line px-6 py-4">
        <h2 className="text-[17px] font-semibold">{t(multiple ? "Choose images" : "Choose an image")}</h2>
        <button type="button" onClick={onClose} aria-label={t("Close")} className="grid h-9 w-9 place-items-center rounded-lg text-muted hover:bg-panel-2 hover:text-ink"><X size={18} /></button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-6">
        <Dropzone compact onUploaded={(up) => { setItems((xs) => [...up, ...(xs || [])]); setPicked((p) => (multiple ? [...p, ...up.map((u) => u.url)] : [up[0].url])); }} />
        {error && <p role="alert" className="mt-4 rounded-xl bg-accent-soft px-4 py-3 text-[14px] text-accent">{error}</p>}
        {!items && !error && <p className="mt-6 text-[14px] text-muted" role="status">{t("Loading your media…")}</p>}
        {items && items.length === 0 && <p className="mt-6 text-[14px] text-muted">{t("Your library is empty. Upload a file above.")}</p>}
        {items && items.length > 0 && (
          <ul className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
            {items.map((m) => {
              const on = picked.includes(m.url);
              const n = picked.indexOf(m.url) + 1;
              return (
                <li key={m.path}>
                  <button
                    type="button" onClick={() => toggle(m.url)} aria-pressed={on}
                    className={"relative block aspect-square w-full overflow-hidden rounded-2xl border-2 bg-panel-2 transition-colors " + (on ? "border-accent" : "border-transparent hover:border-line-strong")}
                  >
                    <Thumb url={m.url} className="h-full w-full" />
                    {on && <span className="absolute end-2 top-2 grid h-6 min-w-6 place-items-center rounded-full bg-accent px-1.5 text-[12px] font-bold text-white">{multiple ? n : <Check size={14} />}</span>}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      <div className="flex items-center justify-between gap-3 border-t border-line px-6 py-4">
        <span className="text-[13px] text-muted">{picked.length ? t("{n} selected", { n: picked.length }) : t("Nothing selected")}</span>
        <div className="flex gap-2">
          <Button variant="ghost" onClick={onClose}>{t("Cancel")}</Button>
          <Button variant="primary" disabled={!picked.length} onClick={() => { onPick(picked); onClose(); }}>
            {t(multiple ? "Add to gallery" : "Use this image")}
          </Button>
        </div>
      </div>
    </dialog>
  );
}
