import { createClient } from "@/lib/supabase/client";

/** In the order they go back: a record comes after the ones it points at. Accounts are never restored from a file. */
const RESTORED = ["clients", "projects", "packages", "team_members", "testimonials", "faqs", "logo_items", "logos", "company_profile", "site_content", "messages", "articles", "invoices",
  "documents", "document_payments", "client_projects", "project_tasks", "expenses", "leads", "contracts", "document_messages", "document_settings"] as const;
type Table = (typeof RESTORED)[number];
type Row = Record<string, unknown>;
export type Backup = Partial<Record<Table, Row[]>> & { exported_at: string };
/** What the restore dialog lists. The rest is counted together as website content. */
export const BACKUP_GROUPS: { label: string; tables: Table[] }[] = [
  { label: "Clients", tables: ["clients"] },
  { label: "Quotations and invoices", tables: ["documents"] },
  { label: "Payments", tables: ["document_payments"] },
  { label: "Client projects and tasks", tables: ["client_projects", "project_tasks"] },
  { label: "Expenses", tables: ["expenses"] },
  { label: "Leads", tables: ["leads"] },
  { label: "Contracts", tables: ["contracts"] },
  { label: "Messages", tables: ["messages"] },
  { label: "Website content", tables: ["projects", "packages", "team_members", "testimonials", "faqs", "logo_items", "logos", "company_profile", "site_content", "articles"] },
];

export async function downloadBackup() {
  const supabase = createClient();
  const { data, error } = await supabase.rpc("export_backup");
  if (error) throw new Error(error.message);
  const out = data as Row;
  // The two logs can be long, so they come in pages. They are for reading only and are not restored.
  for (const table of ["activity_log", "page_views"]) {
    const rows: unknown[] = [];
    for (;;) {
      const { data, error } = await supabase.from(table).select("*").order("id").range(rows.length, rows.length + 999);
      if (error) throw new Error(error.message);
      rows.push(...data);
      if (data.length < 1000) break;
    }
    out[table] = rows;
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify(out, null, 1)], { type: "application/json" }));
  a.download = `ambrand-backup-${new Date().toLocaleDateString("en-CA")}.json`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

export async function readBackup(file: File): Promise<Backup> {
  let b: Backup;
  try { b = JSON.parse(await file.text()); } catch { throw new Error("This file isn't a backup from this dashboard."); }
  if (!b || typeof b.exported_at !== "string" || Number.isNaN(Date.parse(b.exported_at)) || !Array.isArray(b.clients) || RESTORED.some((t) => b[t] != null && !Array.isArray(b[t]))) throw new Error("This file isn't a backup from this dashboard.");
  return b;
}

/** Adds what is missing. Nothing that is already in the database changes. */
export async function restoreBackup(b: Backup, onStep: (done: number, of: number) => void) {
  const supabase = createClient();
  const steps = RESTORED.flatMap((table) => {
    // Quotations before invoices: an invoice points at its quotation.
    const rows = table === "documents" ? [...(b[table] ?? [])].sort((x, y) => String(y.kind).localeCompare(String(x.kind))) : b[table] ?? [];
    return Array.from({ length: Math.ceil(rows.length / 200) }, (_, i) => ({ table: table as string, rows: rows.slice(i * 200, i * 200 + 200) }));
  });
  steps.push({ table: "finish", rows: [] });
  let added = 0, failed = 0;
  for (const [i, s] of steps.entries()) {
    onStep(i, steps.length);
    const { data, error } = await supabase.rpc("restore_backup", { p_table: s.table, p_rows: s.rows });
    if (error) throw new Error(error.message);
    added += (data as { added: number }).added;
    failed += (data as { failed: number }).failed;
  }
  return { added, failed };
}
