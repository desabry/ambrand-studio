"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { CheckCircle2, AlertCircle, Search, X } from "lucide-react";
import type { Status } from "@/lib/projects";
import { STATUS_LABEL } from "@/lib/projects";
import { useI18n } from "./i18n";

/* ---------- Buttons ---------- */
type BtnProps = React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "dark" | "ghost" | "outline" | "danger"; size?: "sm" | "md" };
export function Button({ variant = "outline", size = "md", className = "", ...rest }: BtnProps) {
  const v = {
    primary: "bg-accent text-accent-ink hover:bg-[#BD1E24]",
    dark: "bg-ink text-bg hover:opacity-90",
    ghost: "text-muted hover:bg-panel-2 hover:text-ink",
    outline: "border border-line-strong bg-panel text-ink hover:bg-panel-2",
    danger: "bg-accent text-accent-ink hover:bg-[#A31D21]",
  }[variant];
  const s = size === "sm" ? "h-9 px-3 text-[13px] rounded-lg" : "h-11 px-4 text-[14px] rounded-xl";
  return <button type="button" {...rest} className={`inline-flex shrink-0 items-center justify-center gap-2 font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${s} ${v} ${className}`} />;
}

/* ---------- Form fields ---------- */
export const inputCls =
  "w-full rounded-xl border border-line-strong bg-panel px-3.5 text-[15px] text-ink outline-none transition-colors placeholder:text-faint focus:border-ink";

export function Field({ label, hint, error, children, className = "", dir }: { label: string; hint?: string; error?: string; children: React.ReactNode; className?: string; dir?: "rtl" | "ltr" }) {
  return (
    <label className={"grid content-start gap-1.5 " + className} dir={dir}>
      <span className="text-[13px] font-medium">{label}</span>
      {children}
      {error ? <span className="text-[13px] font-medium text-danger">{error}</span> : hint ? <span className="text-[13px] text-muted">{hint}</span> : null}
    </label>
  );
}

export function Card({ id, title, description, actions, children, className = "" }: { id?: string; title?: string; description?: string; actions?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section id={id} className={"min-w-0 scroll-mt-24 lg:scroll-mt-40 rounded-3xl border border-line bg-panel p-5 sm:p-6 " + className}>
      {(title || actions) && (
        <div className="mb-5 flex items-start justify-between gap-3">
          <div>
            {title && <h2 className="text-[17px] font-bold">{title}</h2>}
            {description && <p className="mt-1 max-w-[62ch] text-[14px] leading-relaxed text-muted">{description}</p>}
          </div>
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}

/* ---------- Status: a mark plus a word, never colour alone ---------- */
export function StatusPill({ status }: { status: Status }) {
  const { t } = useI18n();
  const mark: Record<Status, string> = {
    published: "bg-good",
    draft: "border-2 border-faint",
    idea: "border-2 border-dashed border-faint",
    "in progress": "border-[3px] border-accent",
    completed: "bg-ink",
    archived: "bg-line-strong",
  };
  return (
    <span className={"inline-flex items-center gap-2 whitespace-nowrap text-[13px] font-semibold " + (status === "archived" ? "text-faint" : "text-ink")}>
      <span className={"h-2.5 w-2.5 shrink-0 rounded-full " + (mark[status] ?? mark.draft)} aria-hidden="true" />
      {t(STATUS_LABEL[status] ?? status)}
    </span>
  );
}

/* ---------- Visibility: on the site or hidden ---------- */
export function VisibilityPill({ published, className = "" }: { published: boolean; className?: string }) {
  const { t } = useI18n();
  return (
    <span className={"flex w-fit items-center gap-2 whitespace-nowrap text-[13px] font-semibold " + (published ? "text-ink" : "text-muted") + " " + className}>
      <span className={"h-2.5 w-2.5 shrink-0 rounded-full " + (published ? "bg-good" : "border-2 border-faint")} aria-hidden="true" />
      {published ? t("Published") : t("Hidden")}
    </span>
  );
}

/* ---------- Segmented control: filters and ranges ---------- */
export function Segmented<T extends string | number>({ label, value, options, onChange, className = "" }: { label: string; value: T; options: { value: T; label: string; count?: number }[]; onChange: (v: T) => void; className?: string }) {
  return (
    <div role="group" aria-label={label} className={"flex min-w-0 max-w-full gap-0.5 overflow-x-auto rounded-xl border border-line bg-panel p-1 " + className}>
      {options.map((o) => (
        <button
          key={o.value} type="button" aria-pressed={value === o.value} onClick={() => onChange(o.value)}
          className={"h-9 shrink-0 whitespace-nowrap rounded-lg px-3 text-[14px] font-semibold transition-colors " + (value === o.value ? "bg-ink text-bg" : "text-muted hover:bg-panel-2 hover:text-ink")}
        >
          {o.label}{o.count != null && <span className="ms-1.5 opacity-65">{o.count}</span>}
        </button>
      ))}
    </div>
  );
}

/* ---------- Search box ---------- */
export function SearchBox({ label, placeholder, value, onChange, className = "" }: { label: string; placeholder: string; value: string; onChange: (v: string) => void; className?: string }) {
  return (
    <label className={"relative block " + className}>
      <span className="sr-only">{label}</span>
      <Search size={17} aria-hidden="true" className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-faint" />
      <input type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className={inputCls + " h-11 ps-10"} />
    </label>
  );
}

/* ---------- Confirm dialog ---------- */
export function ConfirmDialog({ open, title, body, confirmLabel, busy, onConfirm, onCancel }: { open: boolean; title: string; body: React.ReactNode; confirmLabel: string; busy?: boolean; onConfirm: () => void; onCancel: () => void }) {
  const { t } = useI18n();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      onCancel={(e) => { e.preventDefault(); onCancel(); }}
      className="m-auto w-[min(92vw,420px)] rounded-3xl border border-line bg-panel p-6 text-ink backdrop:bg-black/50"
    >
      <h2 className="text-[18px] font-semibold">{title}</h2>
      <div className="mt-2 text-[14px] text-muted">{body}</div>
      <div className="mt-6 flex justify-end gap-2">
        <Button variant="ghost" onClick={onCancel} disabled={busy}>{t("Cancel")}</Button>
        <Button variant="danger" onClick={onConfirm} disabled={busy}>{busy ? t("Working…") : confirmLabel}</Button>
      </div>
    </dialog>
  );
}

/* ---------- Toasts ---------- */
type Toast = { id: number; kind: "ok" | "error"; text: string };
const ToastCtx = createContext<(kind: Toast["kind"], text: string) => void>(() => {});
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const { t: tr } = useI18n();
  const [items, setItems] = useState<Toast[]>([]);
  const push = useCallback((kind: Toast["kind"], text: string) => {
    const id = Date.now() + Math.random();
    setItems((xs) => [...xs, { id, kind, text }]);
    window.setTimeout(() => setItems((xs) => xs.filter((t) => t.id !== id)), kind === "error" ? 7000 : 3500);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed bottom-20 end-4 z-[60] grid w-[min(92vw,380px)] gap-2" aria-live="polite">
        {items.map((t) => (
          <div key={t.id} role={t.kind === "error" ? "alert" : "status"} className="pointer-events-auto flex items-start gap-3 rounded-2xl bg-ink px-4 py-3 text-[14px] text-bg shadow-xl">
            {t.kind === "ok" ? <CheckCircle2 size={18} className="mt-0.5 shrink-0" /> : <AlertCircle size={18} className="mt-0.5 shrink-0 text-[#F0454B]" />}
            <span className="flex-1">{t.text}</span>
            <button type="button" aria-label={tr("Dismiss")} onClick={() => setItems((xs) => xs.filter((x) => x.id !== t.id))} className="opacity-70 hover:opacity-100"><X size={16} /></button>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

/* ---------- Empty state ---------- */
export function Empty({ icon, title, body, action }: { icon: React.ReactNode; title: string; body: string; action?: React.ReactNode }) {
  return (
    <div className="grid place-items-center rounded-3xl border border-dashed border-line-strong bg-panel px-6 py-16 text-center">
      <div className="grid h-12 w-12 place-items-center rounded-2xl bg-panel-2 text-muted">{icon}</div>
      <h2 className="mt-4 text-[17px] font-semibold">{title}</h2>
      <p className="mt-1 max-w-sm text-[14px] text-muted">{body}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
