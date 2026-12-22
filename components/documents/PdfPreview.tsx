"use client";

import { useEffect, useRef, useState } from "react";
import { buildPdf } from "@/lib/documents/client";
import type { ContractData } from "@/lib/documents/contracts";
import type { DocData } from "@/lib/documents/types";
import { useI18n } from "@/components/admin/i18n";
import { BASE } from "@/lib/site";

/** Draws the real PDF, page by page, a moment after the last change. */
export function PdfPreview({ data, letterhead }: { data: DocData | ContractData; letterhead: ArrayBuffer | null }) {
  const { t } = useI18n();
  const [pages, setPages] = useState<string[]>([]);
  const [busy, setBusy] = useState(true);
  const [failed, setFailed] = useState(false);
  const run = useRef(0);
  const key = JSON.stringify(data);

  useEffect(() => {
    const mine = ++run.current;
    setBusy(true);
    const timer = setTimeout(async () => {
      try {
        const bytes = await buildPdf(JSON.parse(key) as DocData | ContractData, letterhead);
        if (mine !== run.current) return;
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = BASE + "/pdf-worker/pdf.worker.min.js";
        const doc = await pdfjs.getDocument({ data: bytes }).promise;
        const out: string[] = [];
        for (let n = 1; n <= doc.numPages; n++) {
          const page = await doc.getPage(n);
          const viewport = page.getViewport({ scale: 2 });
          const canvas = document.createElement("canvas");
          canvas.width = Math.round(viewport.width);
          canvas.height = Math.round(viewport.height);
          await page.render({ canvas, canvasContext: canvas.getContext("2d")!, viewport }).promise;
          if (mine !== run.current) { doc.loadingTask.destroy(); return; }
          out.push(canvas.toDataURL("image/png"));
        }
        doc.loadingTask.destroy();
        setPages(out); setFailed(false); setBusy(false);
      } catch (e) {
        console.error(e);
        if (mine === run.current) { setFailed(true); setBusy(false); }
      }
    }, 500);
    return () => { clearTimeout(timer); run.current++; };
  }, [key, letterhead]);

  return (
    <div className="grid gap-4" aria-busy={busy}>
      {failed && <p role="alert" className="rounded-xl bg-accent-soft px-4 py-3 text-[14px] text-danger">{t("The preview couldn't be made. Check your connection and change any field to try again.")}</p>}
      {pages.length === 0 && !failed && <div className="aspect-[210/297] w-full animate-pulse rounded-2xl bg-panel-2" />}
      {pages.map((src, i) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={i} src={src} alt={t("Page {a} of {b}", { a: i + 1, b: pages.length })} className={"w-full rounded-lg shadow-[0_1px_10px_rgba(1,1,1,0.12)] ring-1 ring-line transition-opacity " + (busy ? "opacity-60" : "")} />
      ))}
    </div>
  );
}
