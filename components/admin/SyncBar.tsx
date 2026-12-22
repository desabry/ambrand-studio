"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CloudOff, RefreshCw } from "lucide-react";
import { useNet } from "@/lib/offline/engine";
import { useI18n } from "./i18n";

/** One line under the header, only while there is something to say. */
export function SyncBar() {
  const { t } = useI18n();
  const { online, waiting, syncing } = useNet();
  const refused = waiting.filter((c) => c.error).length;
  const n = waiting.length - refused;
  // A normal save passes through here for a moment; only show it when it takes a while.
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!online || !n) { setSlow(false); return; }
    const id = setTimeout(() => setSlow(true), 1500);
    return () => clearTimeout(id);
  }, [online, n]);
  if (online && !refused && !slow) return null;
  const Icon = online ? RefreshCw : CloudOff;
  return (
    <div role="status" className="flex flex-wrap items-center gap-x-2.5 gap-y-1 bg-rail px-4 py-2.5 text-[14px] text-rail-ink sm:px-6 lg:px-8">
      <Icon size={17} aria-hidden="true" className={online && syncing ? "animate-spin" : ""} />
      {!online ? (
        <>
          <span className="font-semibold">{t("You are working offline")}</span>
          <span className="text-rail-muted">{n ? t("Changes saved on this device: {n}. They are sent by themselves when the connection is back.", { n }) : t("What you save stays on this device and is sent when the connection is back.")}</span>
        </>
      ) : refused ? (
        <><span className="font-semibold">{t("Changes that couldn't be sent: {n}", { n: refused })}</span><Link href="/sync/" className="underline underline-offset-4">{t("See why")}</Link></>
      ) : <span className="font-semibold">{t("Sending saved changes: {n}", { n })}</span>}
    </div>
  );
}

export function PendingTag({ show }: { show?: boolean }) {
  const { t } = useI18n();
  if (!show) return null;
  return <span className="ms-2 inline-block whitespace-nowrap rounded-full border border-dashed border-faint px-2 text-[12px] font-semibold text-muted">{t("Waiting to be sent")}</span>;
}
