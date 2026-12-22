"use client";

import { useCallback, useEffect, useState } from "react";
import { Copy, ExternalLink, RefreshCw } from "lucide-react";
import { createClient, SUPABASE_KEY, SUPABASE_URL } from "@/lib/supabase/client";
import { useAuth } from "@/components/admin/auth";
import { useI18n } from "@/components/admin/i18n";
import { Shell } from "@/components/admin/Shell";
import { Button, Card, ConfirmDialog, useToast } from "@/components/admin/ui";
import { DOC_STATUS_LABEL, type DocStatus } from "@/lib/documents/form";
import { CONTRACT_STATUS_LABEL, type ContractStatus } from "@/lib/documents/contracts";
import { STAGE_LABEL, type Stage } from "@/lib/clientProjects";
import { CATEGORY_LABEL, LEAD_STAGE_LABEL, SOURCE_LABEL, type Category, type LeadStage, type Source as LeadSource } from "@/lib/studio";
import { METHOD_LABEL, type Method } from "@/lib/documents/payments";
import { dropChange, retryChange, sync, useNet, useSynced } from "@/lib/offline/engine";
import { BASE } from "@/lib/site";

type Source = "dashboard" | "device" | "sheet";
type Link = { sheet_url: string | null; created_at: string; last_sync_at: string | null; last_backup_at: string | null };
type Conflict = { id: string; entity: string; label: string; field: string; current_value: unknown; current_source: Source; current_at: string | null; other_value: unknown; other_source: Source; other_at: string | null };
type Log = { id: number; at: string; source: Source; entity: string; label: string; field: string; value: unknown };

const SOURCE: Record<Source, string> = { dashboard: "Dashboard", device: "A device that was offline", sheet: "Google Sheet" };
const FIELD: Record<string, string> = {
  name: "Client or company name", contact: "Contact person", phone: "Phone", phone2: "Second phone", email: "Email", address: "Address", activity: "Line of business", tax_number: "Tax number", notes: "Notes",
  title: "Project name", client: "Client", client_id: "Client", stage: "Stage", progress: "Progress", due_date: "Delivery date", team: "Team", files_url: "Link to the files",
  status: "Status", paid: "Amount received", until_date: "Due date or validity", content: "Services and prices", number: "Number",
  source: "Came from", need: "What they need", value: "Possible value", currency: "Currency", follow_on: "Next follow-up", lost_reason: "Why it was lost", amount: "Amount", spent_on: "Date", category: "Type", method: "Payment method",
  project_id: "Project", note: "Note", quotation_id: "Its quotation", revisions_included: "Revision rounds in the price", member_id: "Who does it", done: "Task done", kind: "Type",
  party_name: "Second party", contract_date: "Contract date", start_date: "Start date", end_date: "End date", data: "Contract details and wording", template: "Type", lang: "Language",
};
const TITLE: Record<string, string> = { expenses: "Expense", project_tasks: "Task" };
const fieldOf = (entity: string, f: string) => (f === "title" && TITLE[entity]) || FIELD[f] || f;
const REASON: Record<string, string> = {
  duplicate: "A client with this name already exists.", paid_over: "This is more than the invoice total.", paid_partial: "A paid invoice needs the full amount. For part of it, keep the status on Sent to client.",
  forbidden: "Your account can't change this.", invalid: "The database didn't accept this value.",
};
const TABS = [
  { name: "Clients", what: "All details, and adding a client" },
  { name: "Quotations", what: "Status and validity date" },
  { name: "Invoices", what: "Status, amount received and due date" },
  { name: "Payments", what: "To read only. Record payments in the dashboard" },
  { name: "Client projects", what: "All details except the team and tasks, and adding a project" },
  { name: "Leads", what: "All details, and adding a lead" },
  { name: "Expenses", what: "All details except the project, and adding an expense" },
];

export default function SyncPage() {
  const supabase = createClient();
  const toast = useToast();
  const { t, locale } = useI18n();
  const { profile } = useAuth();
  const isOwner = profile?.role === "owner";
  const allowed = isOwner || profile?.role === "finance";
  const net = useNet();
  const [link, setLink] = useState<Link | null | undefined>(undefined);
  const [conflicts, setConflicts] = useState<Conflict[]>([]);
  const [log, setLog] = useState<Log[] | null>(null);
  const [script, setScript] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<"new" | "remove" | null>(null);

  const load = useCallback(async () => {
    const [l, c, g] = await Promise.all([
      supabase.from("sheet_link").select("sheet_url,created_at,last_sync_at,last_backup_at").maybeSingle(),
      supabase.from("sync_conflicts").select("*").order("created_at"),
      supabase.from("sync_log").select("id,at,source,entity,label,field,value").order("id", { ascending: false }).limit(12),
    ]);
    setLink(l.error ? null : (l.data as Link | null));
    setConflicts((c.data as Conflict[]) ?? []);
    setLog((g.data as Log[]) ?? []);
  }, [supabase]);
  useEffect(() => { if (allowed) load(); }, [allowed, load, net.savedAt]);
  useSynced(load);

  const time = (iso: string) => {
    const d = new Date(iso);
    const day = d.toDateString() === new Date().toDateString() ? {} : ({ day: "numeric", month: "short" } as const);
    return d.toLocaleString(locale, { ...day, hour: "numeric", minute: "2-digit" });
  };
  const show = (entity: string, field: string, v: unknown): string => {
    if (v == null || v === "") return t("Empty");
    if (field === "content") return t("Total {n}", { n: Number(typeof v === "object" ? (v as { total?: number }).total : v).toLocaleString("en-US", { minimumFractionDigits: 2 }) });
    if (field === "status") return t((entity === "contracts" ? CONTRACT_STATUS_LABEL[v as ContractStatus] : DOC_STATUS_LABEL[v as DocStatus]) ?? String(v));
    if (field === "stage") return t(STAGE_LABEL[v as Stage] ?? LEAD_STAGE_LABEL[v as LeadStage] ?? String(v));
    if (field === "source") return t(SOURCE_LABEL[v as LeadSource] ?? String(v));
    if (field === "category") return t(CATEGORY_LABEL[v as Category] ?? String(v));
    if (field === "method") return t(METHOD_LABEL[v as Method] ?? String(v));
    if (field === "done") return t(v ? "Yes" : "No");
    if (field === "paid" || field === "amount" || field === "value") return Number(v).toLocaleString("en-US", { minimumFractionDigits: 2 });
    if (field === "progress") return `${v}%`;
    if (["until_date", "due_date", "follow_on", "spent_on", "contract_date", "start_date", "end_date"].includes(field)) return new Date(`${v}T00:00:00`).toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" });
    if (["client_id", "team", "project_id", "quotation_id", "member_id", "data", "template", "lang"].includes(field)) return t("Changed");
    return String(v);
  };

  async function syncNow() {
    const ok = await sync();
    await load();
    toast(ok ? "ok" : "error", t(ok ? "Everything on this device is up to date." : "No connection. Your changes stay on this device."));
  }

  async function choose(c: Conflict, other: boolean) {
    setBusy(true);
    const { error } = await supabase.rpc("resolve_conflict", { p_id: c.id, p_use_other: other });
    setBusy(false);
    if (error) { toast("error", t(REASON[error.message] ?? error.message)); return; }
    toast("ok", t("Saved."));
    setConflicts((xs) => xs.filter((x) => x.id !== c.id));
    void sync();
  }

  async function makeLink() {
    setConfirm(null);
    setBusy(true);
    try {
      const text = await (await fetch(BASE + "/google-sheet-script.txt")).text();
      if (!text.includes("__TOKEN__")) throw new Error(t("The script couldn't be loaded. Try again."));
      const { data, error } = await supabase.rpc("create_sheet_link");
      if (error) throw new Error(error.message);
      setScript(text.replace("__URL__", SUPABASE_URL).replace("__API_KEY__", SUPABASE_KEY).replace("'__TOKEN__'", `'${data}'`));
      await load();
    } catch (e) { toast("error", e instanceof Error ? e.message : t("Something went wrong.")); }
    setBusy(false);
  }
  async function removeLink() {
    setBusy(true);
    const { error } = await supabase.rpc("remove_sheet_link");
    setBusy(false);
    setConfirm(null);
    if (error) { toast("error", error.message); return; }
    setScript("");
    toast("ok", t("The Sheet is no longer linked."));
    load();
  }
  async function copy() {
    try { await navigator.clipboard.writeText(script); toast("ok", t("Script copied.")); }
    catch { toast("error", t("Couldn't copy. Select the script and copy it by hand.")); }
  }

  if (profile && !allowed) return <Shell title={t("Sync")}><div className="mx-auto max-w-md rounded-3xl border border-line bg-panel p-8 text-center text-[15px] text-muted">{t("Sync is open to the studio owner and finance.")}</div></Shell>;

  const linked = !!link?.last_sync_at;
  const quiet = linked && Date.now() - Date.parse(link!.last_sync_at!) > 30 * 60000;
  const sending = net.waiting.filter((c) => !c.error).length;
  const refused = net.waiting.filter((c) => c.error);
  const tiles = [
    { name: "This device", ok: !!net.savedAt, value: net.savedAt ? "Ready to work offline" : "Not ready yet", note: net.savedAt ? t("Last copy saved {x}", { x: time(net.savedAt) }) : t("Open this page once with a connection.") },
    { name: "Database", ok: net.online && !sending, value: net.online ? "Connected" : "No connection", note: sending ? t("Changes waiting: {n}", { n: sending }) : t("Nothing is waiting to be sent.") },
    { name: "Google Sheet", ok: linked && !quiet, value: link === undefined ? "Checking…" : !link ? "Not linked" : !linked ? "Waiting for its first sync" : quiet ? "Quiet for a while" : "Connected", note: linked ? t("Last sync {x}", { x: time(link!.last_sync_at!) }) : t("Follow the steps below to link it.") },
  ];

  return (
    <Shell title={t("Sync")}>
      <div className="mx-auto grid max-w-[1320px] grid-cols-[minmax(0,1fr)] gap-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="max-w-[62ch] text-[15px] text-muted">{t("Changes here appear in the Google Sheet, and changes in the Sheet appear here, within about 5 minutes.")}</p>
          <div className="flex shrink-0 gap-2">
            {link?.sheet_url && <a href={link.sheet_url} target="_blank" rel="noopener noreferrer" className="inline-flex h-11 items-center gap-2 rounded-xl border border-line-strong bg-panel px-4 text-[14px] font-semibold hover:bg-panel-2"><ExternalLink size={17} aria-hidden="true" className="rtl:-scale-x-100" />{t("Open the Sheet")}</a>}
            <Button variant="primary" onClick={syncNow} disabled={net.syncing}><RefreshCw size={17} aria-hidden="true" className={net.syncing ? "animate-spin" : ""} />{t(net.syncing ? "Syncing…" : "Sync now")}</Button>
          </div>
        </div>

        <dl className="grid gap-px overflow-hidden rounded-3xl border border-line bg-line sm:grid-cols-3">
          {tiles.map((x) => (
            <div key={x.name} className="bg-panel px-5 py-4">
              <dt className="text-[14px] text-muted">{t(x.name)}</dt>
              <dd className="mt-1.5"><span className="flex items-center gap-2.5 text-[18px] font-bold"><span className={"h-2.5 w-2.5 shrink-0 rounded-full " + (x.ok ? "bg-good" : "border-2 border-faint")} aria-hidden="true" />{t(x.value)}</span><span className="mt-1 block text-[13px] text-muted">{x.note}</span></dd>
            </div>
          ))}
        </dl>

        {conflicts.length > 0 && (
          <section className="grid gap-5 rounded-3xl border border-accent bg-panel p-5 sm:p-6">
            <div><h2 className="text-[17px] font-bold">{t("Changes that need your decision: {n}", { n: conflicts.length })}</h2><p className="mt-1 text-[14px] text-muted">{t("The same value was changed in two places. Pick the right one.")}</p></div>
            {conflicts.map((c) => (
              <div key={c.id} role="group" aria-label={`${c.label} ${t(fieldOf(c.entity, c.field))}`} className="grid gap-3 border-t border-line pt-4">
                <h3 className="text-[15px] font-bold"><bdi>{c.label}</bdi> · {t(fieldOf(c.entity, c.field))}</h3>
                <div className="grid gap-3 sm:grid-cols-2">
                  {[{ v: c.current_value, s: c.current_source, at: c.current_at, other: false }, { v: c.other_value, s: c.other_source, at: c.other_at, other: true }].map((o) => (
                    <div key={String(o.other)} className="grid content-between gap-3 rounded-2xl border border-line-strong p-4">
                      <div><p className="text-[13px] text-muted"><bdi>{t(SOURCE[o.s])}</bdi>{o.at && <> · <bdi>{time(o.at)}</bdi></>}</p><p className="mt-1 text-[18px] font-bold [overflow-wrap:anywhere]"><bdi>{show(c.entity, c.field, o.v)}</bdi></p></div>
                      <Button onClick={() => choose(c, o.other)} disabled={busy} className="justify-self-start">{t("Use this value")}</Button>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </section>
        )}

        {net.waiting.length > 0 && (
          <Card title={t("On this device, not sent yet")}>
            <ul className="divide-y divide-line">
              {net.waiting.map((c) => (
                <li key={c.key} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="min-w-0"><p className="text-[15px] font-semibold"><bdi>{c.label}</bdi></p>
                    <p className={"text-[13px] " + (c.error ? "text-danger" : "text-muted")}>{c.error ? t(REASON[c.error] ?? REASON.invalid) : <>{t(c.op === "insert" ? "Added" : c.op === "delete" ? "Deleted" : "Edited")} · <bdi>{time(c.at)}</bdi></>}</p></div>
                  {c.error && <div className="flex gap-2"><Button size="sm" onClick={() => retryChange(c.key)}>{t("Try again")}</Button><Button size="sm" variant="ghost" onClick={() => dropChange(c.key)}>{t("Discard this change")}</Button></div>}
                </li>
              ))}
            </ul>
            {refused.length > 0 && <p className="mt-2 text-[13px] text-muted">{t("Discarding keeps the value that is in the database.")}</p>}
          </Card>
        )}

        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
          <Card title={t("Google Sheet")} description={t("What you can change from each page of the Sheet. The other columns are protected and update by themselves.")}>
            <ul className="divide-y divide-line border-y border-line">
              {TABS.map((x) => <li key={x.name} className="grid gap-0.5 py-3 text-[14px] sm:grid-cols-[200px_minmax(0,1fr)] sm:gap-4"><span className="text-[15px] font-bold">{t(x.name)}</span><span className="text-muted">{t(x.what)}</span></li>)}
            </ul>
            <p className="mt-4 text-[14px] text-muted">{t("The linked Sheet also emails you each new site message, a morning list of what needs attention, and saves a weekly backup in your Google Drive.")}</p>
            {isOwner && (
              <div className="mt-5">
                {script ? (
                  <>
                    <h3 className="text-[15px] font-bold">{t("Link the Sheet in 4 steps")}</h3>
                    <ol className="mt-2 grid list-decimal gap-2 ps-5 text-[14px] leading-relaxed">
                      <li>{t("Copy the script. It is shown only now, and its key opens your client data, so don't share it.")}</li>
                      <li><a href="https://sheets.new" target="_blank" rel="noopener noreferrer" className="font-semibold underline underline-offset-4">{t("Open a new Google Sheet")}</a>{t(", then choose Extensions, then Apps Script.")}</li>
                      <li>{t("Delete what is there, paste the script and save. Choose setup at the top and press Run.")}</li>
                      <li>{t("Google asks for permission the first time. The script is yours, so choose Advanced, then continue and allow it.")}</li>
                    </ol>
                    <textarea readOnly dir="ltr" value={script} rows={6} aria-label={t("The script")} onFocus={(e) => e.target.select()} className="mt-4 w-full rounded-xl border border-line-strong bg-panel-2 p-3 font-mono text-[12px]" />
                    <Button variant="dark" className="mt-3" onClick={copy}><Copy size={17} aria-hidden="true" />{t("Copy the script")}</Button>
                  </>
                ) : link ? (
                  <div className="flex flex-wrap gap-2"><Button onClick={() => setConfirm("new")} disabled={busy}>{t("Get a new script")}</Button><Button variant="ghost" onClick={() => setConfirm("remove")} disabled={busy}>{t("Unlink the Sheet")}</Button></div>
                ) : <Button variant="dark" onClick={makeLink} disabled={busy || !net.online || link === undefined}>{busy ? t("Working…") : t("Link a Google Sheet")}</Button>}
              </div>
            )}
          </Card>
          <Card title={t("Latest changes")}>
            {!log ? <div className="h-24 animate-pulse rounded-xl bg-panel-2" /> : log.length === 0 ? <p className="text-[14px] text-muted">{t("Nothing here.")}</p> : (
              <ul className="divide-y divide-line">
                {log.map((g) => (
                  <li key={g.id} className="py-3 text-[14px]">
                    <p className="font-semibold [overflow-wrap:anywhere]"><bdi>{g.label}</bdi>: {g.field === "added" ? t("Added") : g.field === "deleted" ? t("Deleted") : <>{t(fieldOf(g.entity, g.field))} · <bdi>{show(g.entity, g.field, g.value)}</bdi></>}</p>
                    <p className="mt-0.5 text-[13px] text-muted"><bdi>{t(SOURCE[g.source])}</bdi> · <bdi>{time(g.at)}</bdi></p>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
      <ConfirmDialog open={confirm === "new"} title={t("Get a new script?")} body={t("The script in your current Sheet stops working until you replace it with the new one.")} confirmLabel={t("Get a new script")} busy={busy} onConfirm={makeLink} onCancel={() => setConfirm(null)} />
      <ConfirmDialog open={confirm === "remove"} title={t("Unlink the Sheet?")} body={t("The Sheet keeps its data but stops updating. Nothing is deleted from the dashboard.")} confirmLabel={t("Unlink the Sheet")} busy={busy} onConfirm={removeLink} onCancel={() => setConfirm(null)} />
    </Shell>
  );
}
