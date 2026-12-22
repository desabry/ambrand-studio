"use client";

import { DOC_STATUS_LABEL, today, type DocStatus } from "@/lib/documents/form";
import type { DocKind } from "@/lib/documents/types";
import { useI18n } from "@/components/admin/i18n";

/** A mark plus a word, like the project statuses. A sent document past its date says so. */
export function DocStatusPill({ kind, status, until }: { kind: DocKind; status: DocStatus; until: string }) {
  const { t } = useI18n();
  const late = status === "sent" && until < today();
  const mark: Record<DocStatus, string> = {
    draft: "border-2 border-faint", sent: "border-[3px] border-ink", accepted: "bg-good", paid: "bg-good", rejected: "bg-line-strong", cancelled: "bg-line-strong",
  };
  return (
    <span className={"inline-flex items-center gap-2 whitespace-nowrap text-[13px] font-semibold " + (late ? "text-danger" : status === "rejected" || status === "cancelled" ? "text-faint" : "text-ink")}>
      <span className={"h-2.5 w-2.5 shrink-0 rounded-full " + (late ? "bg-accent" : mark[status])} aria-hidden="true" />
      {t(late ? (kind === "invoice" ? "Overdue" : "Expired") : DOC_STATUS_LABEL[status])}
    </span>
  );
}
