"use client";

import { useRef, useState } from "react";
import { ArrowDown, ArrowUp, Eye, Film, Grid2x2, Image as ImageIcon, Pencil, Plus, Trash2, Type, X } from "lucide-react";
import { MediaPicker, Thumb } from "./MediaPicker";
import { Button, Field, inputCls } from "./ui";
import { videoEmbed, type Block } from "@/lib/projects";

type Keyed = Block & { k: number };
const LABEL = { image: "Image", grid: "Image grid", text: "Text", video: "Video" } as const;

let counter = 1;
export const withKeys = (b: Block[]): Keyed[] => b.map((x) => ({ ...x, k: counter++ }));
export const stripKeys = (b: Keyed[]): Block[] => b.map(({ k, ...rest }) => { void k; return rest as Block; });

export function BlocksEditor({ value, onChange, bg }: { value: Block[]; onChange: (b: Block[]) => void; bg: string }) {
  const keyed = useRef<Keyed[]>(withKeys(value));
  // Keep keys stable across renders; re-key only when the array length/identity changes externally.
  if (keyed.current.length !== value.length || keyed.current.some((k, i) => JSON.stringify(stripKeys([k])[0]) !== JSON.stringify(value[i]))) {
    keyed.current = value.map((b, i) => ({ ...b, k: keyed.current[i]?.k ?? counter++ }));
  }
  const items = keyed.current;
  const [picker, setPicker] = useState<null | { mode: "image" | "grid" | { replace: number } | { grid: number } }>(null);
  const [preview, setPreview] = useState(false);
  const inp = inputCls + " h-11";
  const ta = inputCls + " min-h-[110px] py-3 leading-relaxed";

  const commit = (next: Keyed[]) => { keyed.current = next; onChange(stripKeys(next)); };
  const update = (i: number, patch: Partial<Block>) => commit(items.map((b, j) => (j === i ? ({ ...b, ...patch } as Keyed) : b)));
  const move = (i: number, d: -1 | 1) => { const j = i + d; if (j < 0 || j >= items.length) return; const n = [...items]; [n[i], n[j]] = [n[j], n[i]]; commit(n); };
  const del = (i: number) => commit(items.filter((_, j) => j !== i));
  const add = (b: Block) => commit([...items, { ...b, k: counter++ } as Keyed]);

  function picked(urls: string[]) {
    const m = picker?.mode;
    if (!m) return;
    if (m === "image") urls.forEach((u) => add({ type: "image", url: u }));
    else if (m === "grid") add({ type: "grid", cols: urls.length === 2 ? 2 : 3, urls });
    else if ("replace" in m) update(m.replace, { url: urls[0] } as Partial<Block>);
    else if ("grid" in m) {
      const b = items[m.grid];
      if (b.type === "grid") update(m.grid, { urls: [...b.urls, ...urls.filter((u) => !b.urls.includes(u))] } as Partial<Block>);
    }
  }

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" onClick={() => setPicker({ mode: "image" })}><ImageIcon size={16} /> Image</Button>
        <Button size="sm" onClick={() => setPicker({ mode: "grid" })}><Grid2x2 size={16} /> Image grid</Button>
        <Button size="sm" onClick={() => add({ type: "text", heading: "", heading_ar: "", body: "", body_ar: "" })}><Type size={16} /> Text</Button>
        <Button size="sm" onClick={() => add({ type: "video", url: "" })}><Film size={16} /> Video</Button>
        <Button size="sm" variant="ghost" className="ml-auto" onClick={() => setPreview((v) => !v)}>{preview ? <><Pencil size={16} /> Edit</> : <><Eye size={16} /> Preview</>}</Button>
      </div>

      {items.length === 0 ? (
        <p className="rounded-2xl border-2 border-dashed border-line-strong px-6 py-10 text-center text-[14px] text-muted">Build the project page: add images, a grid, text or a video. They show in this order.</p>
      ) : preview ? (
        <div className="grid gap-4 rounded-2xl p-4 sm:p-6" style={{ background: bg || "transparent", color: bg && bg !== "#F1F1F2" ? "#fff" : undefined }}>
          {items.map((b) => (
            <div key={b.k}>
              {b.type === "image" && <Thumb url={b.url} className="w-full rounded-lg" />}
              {b.type === "grid" && <div className={"grid gap-3 " + (b.cols === 2 ? "grid-cols-2" : "grid-cols-3")}>{b.urls.map((u) => <Thumb key={u} url={u} className="aspect-[4/3] w-full rounded-lg" />)}</div>}
              {b.type === "text" && <div className="mx-auto max-w-xl py-4">{b.heading && <h3 className="mb-2 text-[22px] font-bold">{b.heading}</h3>}<p className="whitespace-pre-line text-[15px] leading-relaxed opacity-80">{b.body}</p></div>}
              {b.type === "video" && <div className="grid aspect-video place-items-center rounded-lg bg-black/60 text-[13px] text-white">{videoEmbed(b.url) ? "Video: " + b.url : "Add a YouTube or Vimeo link"}</div>}
            </div>
          ))}
        </div>
      ) : (
        <ol className="grid gap-3">
          {items.map((b, i) => (
            <li key={b.k} className="rounded-2xl border border-line bg-panel-2/40 p-3 sm:p-4">
              <div className="mb-3 flex items-center gap-2">
                <span className="text-[13px] font-semibold">{i + 1}. {LABEL[b.type]}</span>
                <span className="ml-auto flex gap-1">
                  <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Move block ${i + 1} up`} className="grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-panel hover:text-ink disabled:opacity-30"><ArrowUp size={15} /></button>
                  <button type="button" onClick={() => move(i, 1)} disabled={i === items.length - 1} aria-label={`Move block ${i + 1} down`} className="grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-panel hover:text-ink disabled:opacity-30"><ArrowDown size={15} /></button>
                  <button type="button" onClick={() => del(i)} aria-label={`Delete block ${i + 1}`} className="grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-accent-soft hover:text-accent"><Trash2 size={15} /></button>
                </span>
              </div>
              {b.type === "image" && (
                <div className="flex items-center gap-3">
                  <Thumb url={b.url} className="h-24 w-36 rounded-lg" />
                  <Button size="sm" onClick={() => setPicker({ mode: { replace: i } })}>Replace image</Button>
                </div>
              )}
              {b.type === "grid" && (
                <div className="grid gap-3">
                  <div className="flex items-center gap-3">
                    <label className="text-[13px] text-muted" htmlFor={`cols-${b.k}`}>Columns</label>
                    <select id={`cols-${b.k}`} value={b.cols} onChange={(e) => update(i, { cols: Number(e.target.value) as 2 | 3 } as Partial<Block>)} className={inputCls + " h-9 w-20"}><option value={2}>2</option><option value={3}>3</option></select>
                    <Button size="sm" onClick={() => setPicker({ mode: { grid: i } })}><Plus size={15} /> Add images</Button>
                  </div>
                  <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                    {b.urls.map((u, j) => (
                      <li key={u + j} className="relative"><Thumb url={u} className="aspect-[4/3] w-full rounded-lg" />
                        <button type="button" onClick={() => update(i, { urls: b.urls.filter((_, x) => x !== j) } as Partial<Block>)} aria-label={`Remove image ${j + 1}`} className="absolute right-1 top-1 grid h-7 w-7 place-items-center rounded-full bg-panel text-accent"><X size={14} /></button></li>
                    ))}
                  </ul>
                </div>
              )}
              {b.type === "text" && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Heading (optional)"><input value={b.heading} maxLength={120} onChange={(e) => update(i, { heading: e.target.value } as Partial<Block>)} className={inp} /></Field>
                  <Field label="العنوان (اختياري)" dir="rtl"><input value={b.heading_ar} maxLength={120} onChange={(e) => update(i, { heading_ar: e.target.value } as Partial<Block>)} className={inp} /></Field>
                  <Field label="Text"><textarea value={b.body} maxLength={3000} onChange={(e) => update(i, { body: e.target.value } as Partial<Block>)} className={ta} /></Field>
                  <Field label="النص" dir="rtl"><textarea value={b.body_ar} maxLength={3000} onChange={(e) => update(i, { body_ar: e.target.value } as Partial<Block>)} className={ta} /></Field>
                </div>
              )}
              {b.type === "video" && (
                <Field label="YouTube or Vimeo link" hint="For example https://youtu.be/… or https://vimeo.com/…" error={b.url && !videoEmbed(b.url) ? "Use a YouTube or Vimeo link starting with https://" : undefined}>
                  <input type="url" value={b.url} onChange={(e) => update(i, { url: e.target.value } as Partial<Block>)} placeholder="https://" className={inp + (b.url && !videoEmbed(b.url) ? " !border-accent" : "")} />
                </Field>
              )}
            </li>
          ))}
        </ol>
      )}

      <MediaPicker open={picker !== null} multiple={!(picker && typeof picker.mode === "object" && "replace" in picker.mode)} onClose={() => setPicker(null)} onPick={picked} />
    </div>
  );
}
