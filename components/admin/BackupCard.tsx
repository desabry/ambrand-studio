"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Download, RotateCcw } from "lucide-react";
import { BACKUP_GROUPS, downloadBackup, readBackup, restoreBackup, type Backup } from "@/lib/backup";
import { sync } from "@/lib/offline/engine";
import { createClient } from "@/lib/supabase/client";
import { useI18n } from "./i18n";
import { Button, Card, ConfirmDialog, useToast } from "./ui";

/** Owner only: a copy to keep, a weekly copy in Google Drive, and the way back from either. */
export function BackupCard() {
  const { t, locale } = useI18n();
  const toast = useToast();
  const file = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<"" | "download" | "restore">("");
  const [progress, setProgress] = useState("");
  const [found, setFound] = useState<Backup | null>(null);
  const [weekly, setWeekly] = useState<{ last_backup_at: string | null } | null | undefined>(undefined);

  useEffect(() => {
    createClient().from("sheet_link").select("last_backup_at").maybeSingle().then(({ data }) => setWeekly(data as { last_backup_at: string | null } | null));
  }, []);

  const day = (iso: string) => new Date(iso).toLocaleDateString(locale, { day: "numeric", month: "long", year: "numeric" });
  const fail = (e: unknown) => toast("error", t(e instanceof Error ? e.message : "Something went wrong."));

  async function download() {
    setBusy("download");
    try { await downloadBackup(); toast("ok", t("Backup downloaded.")); } catch (e) { fail(e); }
    setBusy("");
  }
  async function pick(f: File | undefined) {
    if (!f) return;
    try { setFound(await readBackup(f)); } catch (e) { fail(e); }
  }
  async function restore() {
    if (!found) return;
    setBusy("restore");
    try {
      const { added, failed } = await restoreBackup(found, (n, of) => setProgress(`${Math.round((n / of) * 100)}%`));
      toast(failed ? "error" : "ok", failed ? t("Brought back: {n}. Couldn't bring back: {x}.", { n: added, x: failed }) : added ? t("Brought back: {n}.", { n: added }) : t("Nothing was missing."));
      setFound(null);
      void sync();
    } catch (e) { fail(e); }
    setBusy(""); setProgress("");
  }

  const late = weekly?.last_backup_at && Date.now() - Date.parse(weekly.last_backup_at) > 9 * 864e5;
  return (
    <Card id="backup" title={t("Backup")} description={t("One file with your clients, quotations, invoices, payments, contracts, expenses, leads, client projects, messages and website content. It holds private details, so keep it somewhere safe. Pictures and the letterhead aren't in it.")}>
      <div className="flex flex-wrap gap-2">
        <Button variant="dark" disabled={!!busy} onClick={download}><Download size={17} aria-hidden="true" />{busy === "download" ? t("Preparing…") : t("Download a copy")}</Button>
        <Button disabled={!!busy} onClick={() => file.current?.click()}><RotateCcw size={17} aria-hidden="true" />{t("Restore from a copy")}</Button>
        <input ref={file} type="file" accept="application/json,.json" className="sr-only" tabIndex={-1} aria-hidden="true" data-backup-file onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ""; }} />
      </div>
      <div className="mt-5 flex items-start gap-3 border-t border-line pt-4">
        <span className={"mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full " + (weekly?.last_backup_at && !late ? "bg-good" : "border-2 border-faint")} aria-hidden="true" />
        <div>
          <p className="text-[15px] font-bold">{t("Weekly copy in your Google Drive")}</p>
          <p className="mt-0.5 text-[14px] text-muted">
            {weekly === undefined ? t("Checking…") : weekly?.last_backup_at ? t(late ? "Stopped. The last copy was saved on {x}." : "Last copy saved on {x}.", { x: day(weekly.last_backup_at) })
              : weekly ? t("The first copy is saved soon after the Sheet's first sync.") : <>{t("It starts by itself once a Google Sheet is linked.")}{" "}<Link href="/sync/" className="font-semibold text-ink underline underline-offset-4">{t("Link a Google Sheet")}</Link></>}
          </p>
        </div>
      </div>
      <ConfirmDialog open={!!found} title={t("Restore the copy from {x}?", { x: found ? day(found.exported_at) : "" })} confirmLabel={t("Restore what is missing")} busy={busy === "restore"} onConfirm={restore} onCancel={() => setFound(null)}
        body={found && (
          <>
            <p>{t("Records that are missing here are added, also ones you deleted after this copy. What is here now doesn't change.")}</p>
            <dl className="mt-4 divide-y divide-line border-y border-line">
              {BACKUP_GROUPS.map((g) => <div key={g.label} className="flex justify-between py-2 text-ink"><dt>{t(g.label)}</dt><dd className="font-semibold">{g.tables.reduce((s, x) => s + (found[x]?.length ?? 0), 0)}</dd></div>)}
            </dl>
            {progress && <p role="status" className="mt-3">{t("Restoring: {x}", { x: progress })}</p>}
          </>
        )} />
    </Card>
  );
}
