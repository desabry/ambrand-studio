"use client";

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { useI18n } from "./i18n";
import { Button } from "./ui";

/** A window with a form: title, scrolling body, buttons. Placed on the page itself, so it can open from inside another form. */
export function FormDialog({ open, title, width = 720, busy = false, submitLabel, onSubmit, onClose, footer, children }: {
  open: boolean; title: React.ReactNode; width?: number; busy?: boolean; submitLabel?: string; onSubmit?: () => void; onClose: () => void; footer?: React.ReactNode; children: React.ReactNode;
}) {
  const { t } = useI18n();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (open && d && !d.open) d.showModal();
  }, [open]);
  if (!open) return null;
  return createPortal(
    <dialog ref={ref} aria-labelledby="form-dialog-title" onCancel={(e) => { e.preventDefault(); if (!busy) onClose(); }} style={{ width: `min(94vw, ${width}px)` }}
      className="m-auto max-h-[90vh] overflow-hidden rounded-3xl border border-line bg-panel p-0 text-ink outline-none backdrop:bg-black/50">
      <form noValidate className="flex max-h-[90vh] flex-col" onSubmit={(e) => { e.preventDefault(); e.stopPropagation(); onSubmit?.(); }}>
        <div className="flex items-center justify-between gap-3 border-b border-line px-6 py-4">
          <h2 id="form-dialog-title" className="min-w-0 truncate text-[17px] font-semibold">{title}</h2>
          <button type="button" onClick={onClose} disabled={busy} aria-label={t("Close")} className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-muted hover:bg-panel-2 hover:text-ink"><X size={18} /></button>
        </div>
        <div className="min-h-0 overflow-y-auto p-6">{children}</div>
        {(footer || onSubmit) && <div className="flex flex-wrap justify-end gap-2 border-t border-line px-6 py-4">
          {footer}
          {onSubmit && <><Button variant="ghost" onClick={onClose} disabled={busy}>{t("Cancel")}</Button><Button type="submit" variant="primary" disabled={busy}>{busy ? t("Saving…") : submitLabel ?? t("Save")}</Button></>}
        </div>}
      </form>
    </dialog>, document.body);
}
