"use client";

import { useEffect, useRef } from "react";
import { ArrowDown, ArrowUp, ImagePlus, Plus, Replace, Trash2, X } from "lucide-react";
import { videoEmbed, type Block } from "@/lib/projects";
import { useI18n } from "./i18n";
import { Thumb } from "./MediaPicker";

export type Keyed = Block & { k: number };
export type Lang = "en" | "ar";
export type PickerReq = { mode: "replace" | "grid-add"; index: number };

let counter = 1;
export const newKey = () => counter++;
export const withKeys = (b: Block[]): Keyed[] => b.map((x) => ({ ...x, k: counter++ }));
export const stripKeys = (b: Keyed[]): Block[] => b.map(({ k, ...rest }) => { void k; return rest as Block; });

function AutoTA({ value, onChange, placeholder, className, dir, maxLength, readOnly }: { value: string; onChange: (v: string) => void; placeholder?: string; className?: string; dir?: "rtl" | "ltr"; maxLength?: number; readOnly?: boolean }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { const t = ref.current; if (t) { t.style.height = "0px"; t.style.height = t.scrollHeight + "px"; } }, [value]);
  return <textarea ref={ref} rows={1} value={value} dir={dir} maxLength={maxLength} readOnly={readOnly} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} className={"block w-full resize-none overflow-hidden bg-transparent outline-none placeholder:opacity-40 " + (className ?? "")} />;
}

type Props = {
  blocks: Keyed[];
  onChange: (b: Keyed[]) => void;
  lang: Lang;
  preview: boolean;
  selected: number | null;
  onSelect: (k: number | null) => void;
  onPicker: (r: PickerReq) => void;
  bg: string;
};

/** WYSIWYG canvas: blocks look like the public page; tools appear on hover or when selected. */
export function BlocksCanvas({ blocks, onChange, lang, preview, selected, onSelect, onPicker, bg }: Props) {
  const { t } = useI18n();
  const ar = lang === "ar";
  const dark = !!bg && bg !== "#F1F1F2";
  const patch = (i: number, p: Partial<Block>) => onChange(blocks.map((b, j) => (j === i ? ({ ...b, ...p } as Keyed) : b)));
  const move = (i: number, d: -1 | 1) => { const j = i + d; if (j < 0 || j >= blocks.length) return; const n = [...blocks]; [n[i], n[j]] = [n[j], n[i]]; onChange(n); };
  const del = (i: number) => { onChange(blocks.filter((_, j) => j !== i)); onSelect(null); };
  const tool = "grid h-9 w-9 place-items-center rounded-lg text-white hover:bg-white/20 disabled:opacity-30";

  return (
    <div className="mx-auto w-full max-w-[1100px] overflow-hidden rounded-xl shadow-sm" style={{ background: bg || "var(--panel, #fff)", color: dark ? "#fff" : "#010101" }}>
      {blocks.length === 0 && (
        <p className="grid min-h-[360px] place-items-center px-6 text-center text-[15px] opacity-60">{t("Your page starts here. Add an image, text, photo grid, video or button from the panel.")}</p>
      )}
      {blocks.map((b, i) => {
        const sel = !preview && selected === b.k;
        return (
          <div key={b.k} tabIndex={preview ? -1 : 0} onFocus={() => !preview && onSelect(b.k)} className={"group relative focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#DA1F26] " + (sel ? "z-10 outline outline-2 -outline-offset-2 outline-[#DA1F26]" : "")} onClick={() => !preview && onSelect(b.k)}>
            {!preview && (
              <div className={"absolute end-3 top-3 z-20 flex items-center gap-0.5 rounded-xl bg-black/80 p-1 ring-1 ring-white/30 backdrop-blur " + (sel ? "" : "opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100")}>
                {b.type === "grid" && (
                  <select aria-label={t("Columns")} value={b.cols} onClick={(e) => e.stopPropagation()} onChange={(e) => patch(i, { cols: Number(e.target.value) as 2 | 3 } as Partial<Block>)} className="h-8 rounded-lg bg-transparent px-1 text-[12px] text-white outline-none"><option className="text-black" value={2}>{t("2 cols")}</option><option className="text-black" value={3}>{t("3 cols")}</option></select>
                )}
                {b.type === "grid" && <button type="button" className={tool} aria-label={t("Add images")} title={t("Add images")} onClick={(e) => { e.stopPropagation(); onPicker({ mode: "grid-add", index: i }); }}><Plus size={16} /></button>}
                {b.type === "image" && <button type="button" className={tool} aria-label={t("Replace image")} title={t("Replace image")} onClick={(e) => { e.stopPropagation(); onPicker({ mode: "replace", index: i }); }}><Replace size={16} /></button>}
                <button type="button" className={tool} disabled={i === 0} aria-label={t("Move up")} onClick={(e) => { e.stopPropagation(); move(i, -1); }}><ArrowUp size={16} /></button>
                <button type="button" className={tool} disabled={i === blocks.length - 1} aria-label={t("Move down")} onClick={(e) => { e.stopPropagation(); move(i, 1); }}><ArrowDown size={16} /></button>
                <button type="button" className={tool + " hover:!bg-[#DA1F26]"} aria-label={t("Delete block")} onClick={(e) => { e.stopPropagation(); del(i); }}><Trash2 size={16} /></button>
              </div>
            )}

            {b.type === "image" && <Thumb url={b.url} className="block w-full" />}

            {b.type === "grid" && (
              <div className={"grid gap-1 " + (b.cols === 2 ? "grid-cols-2" : "grid-cols-3")}>
                {b.urls.map((u, j) => (
                  <div key={u + j} className="relative">
                    <Thumb url={u} className="aspect-[4/3] w-full" />
                    {!preview && <button type="button" aria-label={`Remove image ${j + 1}`} onClick={(e) => { e.stopPropagation(); patch(i, { urls: b.urls.filter((_, x) => x !== j) } as Partial<Block>); }} className="absolute start-2 top-2 grid h-7 w-7 place-items-center rounded-full bg-black/70 text-white opacity-0 transition-opacity group-hover:opacity-100"><X size={14} /></button>}
                  </div>
                ))}
                {b.urls.length === 0 && <button type="button" onClick={(e) => { e.stopPropagation(); onPicker({ mode: "grid-add", index: i }); }} className="col-span-full grid min-h-[200px] place-items-center text-[14px] opacity-60"><span className="grid justify-items-center gap-2"><ImagePlus size={22} /> {t("Add images")}</span></button>}
              </div>
            )}

            {b.type === "text" && (
              <div className="mx-auto max-w-[760px] px-6 py-10 sm:px-10" dir={ar ? "rtl" : "ltr"}>
                {preview ? (
                  <>
                    {((ar && b.heading_ar) || b.heading) && <h3 className="mb-3 text-[clamp(1.6rem,3.4vw,2.4rem)] font-bold leading-tight">{(ar && b.heading_ar) || b.heading}</h3>}
                    <p className="whitespace-pre-line text-[16px] leading-[1.8] opacity-85">{(ar && b.body_ar) || b.body}</p>
                  </>
                ) : (
                  <>
                    <AutoTA value={ar ? b.heading_ar : b.heading} dir={ar ? "rtl" : "ltr"} maxLength={120} placeholder={ar ? "العنوان (اختياري)" : "Heading (optional)"} onChange={(v) => patch(i, (ar ? { heading_ar: v } : { heading: v }) as Partial<Block>)} className="mb-3 text-[clamp(1.6rem,3.4vw,2.4rem)] font-bold leading-tight" />
                    <AutoTA value={ar ? b.body_ar : b.body} dir={ar ? "rtl" : "ltr"} maxLength={3000} placeholder={ar ? "اكتب النص هنا" : "Write your text"} onChange={(v) => patch(i, (ar ? { body_ar: v } : { body: v }) as Partial<Block>)} className="text-[16px] leading-[1.8] opacity-85" />
                  </>
                )}
              </div>
            )}

            {b.type === "video" && (
              <div>
                {videoEmbed(b.url) ? (
                  <div className="relative aspect-video bg-black">{preview || sel ? <iframe src={videoEmbed(b.url)!} title="Video" loading="lazy" className="absolute inset-0 h-full w-full border-0" allowFullScreen /> : <div className="absolute inset-0 grid place-items-center text-[14px] text-white/80">Video: {b.url}</div>}</div>
                ) : (
                  <div className="grid aspect-video place-items-center bg-black/80 px-6 text-center text-[14px] text-white/80">{t("Paste a YouTube or Vimeo link below")}</div>
                )}
                {!preview && (
                  <input type="url" value={b.url} onClick={(e) => e.stopPropagation()} onChange={(e) => patch(i, { url: e.target.value } as Partial<Block>)} placeholder="https://youtu.be/… or https://vimeo.com/…" aria-label={t("Video link")}
                    className={"block w-full border-t border-black/10 bg-white px-4 py-3 text-[14px] text-black outline-none " + (b.url && !videoEmbed(b.url) ? "!bg-red-50 text-[#DA1F26]" : "")} />
                )}
              </div>
            )}

            {b.type === "button" && (
              <div className="grid justify-items-center gap-3 px-6 py-10" dir={ar ? "rtl" : "ltr"}>
                <span className="inline-flex h-12 items-center rounded-full bg-[#DA1F26] px-7 text-[15px] font-semibold text-white">{(ar ? b.label_ar || b.label : b.label) || (ar ? "نص الزر" : "Button label")}</span>
                {!preview && (
                  <div className="grid w-full max-w-md gap-2" onClick={(e) => e.stopPropagation()}>
                    <input value={ar ? b.label_ar : b.label} maxLength={40} onChange={(e) => patch(i, (ar ? { label_ar: e.target.value } : { label: e.target.value }) as Partial<Block>)} placeholder={ar ? "نص الزر" : "Button label"} dir={ar ? "rtl" : "ltr"} aria-label="Button label" className="h-10 rounded-lg border border-black/15 bg-white px-3 text-[14px] text-black outline-none" />
                    <input type="url" value={b.url} onChange={(e) => patch(i, { url: e.target.value } as Partial<Block>)} placeholder="https://" aria-label={t("Button link")} className={"h-10 rounded-lg border bg-white px-3 text-[14px] text-black outline-none " + (b.url && !/^https:\/\/\S+$/.test(b.url) ? "border-[#DA1F26]" : "border-black/15")} />
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
