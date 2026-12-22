"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Download, FilePlus2, FileSignature, Pencil, Plus, Printer, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/components/admin/auth";
import { useI18n } from "@/components/admin/i18n";
import { FormDialog } from "@/components/admin/FormDialog";
import { Shell } from "@/components/admin/Shell";
import { PendingTag } from "@/components/admin/SyncBar";
import { Button, ConfirmDialog, Empty, SearchBox, Segmented, useToast } from "@/components/admin/ui";
import { buildPdf, downloadPdf, getDocSettings, getLetterhead } from "@/lib/documents/client";
import { CONTRACT_COLS, CONTRACT_STATUS_LABEL, CONTRACT_STATUSES, fromContractRow, newContract, TEMPLATE, TEMPLATES, toContract, type ContractRow, type ContractStatus, type TemplateKey } from "@/lib/documents/contracts";
import { addDays, today } from "@/lib/documents/form";
import type { DocLang } from "@/lib/documents/types";
import { useSynced } from "@/lib/offline/engine";
import { fetchAll } from "@/lib/studio";

type Filter = "all" | "client" | "person";
const MARK: Record<ContractStatus, string> = { draft: "border-2 border-faint", sent: "border-[3px] border-accent", signed: "bg-good", ended: "bg-line-strong" };
const GROUPS = [{ party: "client", label: "With clients" }, { party: "person", label: "With employees and freelancers" }] as const;

export default function ContractsPage() {
  const supabase = createClient();
  const toast = useToast();
  const { t, lang, locale } = useI18n();
  const { profile } = useAuth();
  const allowed = profile?.role === "owner" || profile?.role === "finance";
  const [rows, setRows] = useState<ContractRow[] | null>(null);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState("");
  const [choosing, setChoosing] = useState(false);
  const [toDelete, setToDelete] = useState<ContractRow | null>(null);

  const load = useCallback(async () => {
    try { setRows((await fetchAll<ContractRow>("contracts", CONTRACT_COLS)).sort((a, b) => b.created_at.localeCompare(a.created_at))); setError(""); } catch (e) { setError((e as Error).message); setRows([]); }
  }, []);
  useEffect(() => { if (allowed) load(); }, [allowed, load]);
  useSynced(() => { if (allowed) load(); });

  const found = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (rows ?? []).filter((r) => !s || [r.party_name, r.number, TEMPLATE[r.template].title.ar, TEMPLATE[r.template].title.en].join(" ").toLowerCase().includes(s));
  }, [rows, q]);
  const shown = found.filter((r) => filter === "all" || TEMPLATE[r.template].party === filter);
  const day = (iso: string) => new Date(iso + "T00:00:00").toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" });

  /** A saved contract, or an empty form to print and fill in by hand. */
  async function pdf(key: string, name: string, make: () => Promise<Parameters<typeof buildPdf>[0]>) {
    setBusy(key);
    try {
      const sheet = await getLetterhead();
      if (!sheet) throw new Error(t("Add the official letterhead in Settings first."));
      downloadPdf(await buildPdf(await make(), sheet), name);
    } catch (e) { toast("error", e instanceof Error ? e.message : t("The PDF couldn't be made.")); }
    setBusy("");
  }
  const blank = (k: TemplateKey, l: DocLang) => pdf(`${k}_${l}`, `${TEMPLATE[k].title[l]}.pdf`, async () => {
    const s = await getDocSettings();
    return toContract({ ...newContract(k, l, s) }, "", s, true);
  });

  async function move(r: ContractRow, status: ContractStatus) {
    const { error } = await supabase.from("contracts").update({ status }).eq("id", r.id).select("id").single();
    if (error) { toast("error", error.message); return; }
    setRows((xs) => (xs ?? []).map((x) => (x.id === r.id ? { ...x, status } : x)));
  }
  async function remove() {
    if (!toDelete) return;
    setBusy("delete");
    const { error } = await supabase.from("contracts").delete().eq("id", toDelete.id);
    setBusy("");
    if (error) { toast("error", error.message); return; }
    setRows((xs) => (xs ?? []).filter((x) => x.id !== toDelete.id));
    setToDelete(null);
    toast("ok", t("Contract deleted."));
  }

  if (profile && !allowed) return <Shell title={t("Contracts")}><p className="mx-auto max-w-md rounded-3xl border border-line bg-panel p-8 text-center text-[15px] text-muted">{t("Contracts are open to the studio owner and finance.")}</p></Shell>;

  const iconBtn = "grid h-10 w-10 shrink-0 place-items-center rounded-xl text-muted transition-colors hover:bg-panel-2 hover:text-ink disabled:opacity-40";
  const cols = "lg:grid lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_170px_180px_128px] lg:items-center lg:gap-5";
  const add = <Button variant="primary" onClick={() => setChoosing(true)}><Plus size={18} aria-hidden="true" />{t("New contract")}</Button>;

  return (
    <Shell title={t("Contracts")}>
      <div className="mx-auto grid max-w-[1320px] grid-cols-[minmax(0,1fr)] gap-5">
        <div className="flex min-w-0 flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <Segmented<Filter> label={t("Contracts")} value={filter} onChange={setFilter} className="self-start"
            options={[{ value: "all" as Filter, label: t("All"), count: found.length }, ...GROUPS.map((g) => ({ value: g.party as Filter, label: t(g.label), count: found.filter((r) => TEMPLATE[r.template].party === g.party).length }))]} />
          <div className="flex gap-2"><SearchBox label={t("Search contracts")} placeholder={t("Name or number")} value={q} onChange={setQ} className="min-w-0 flex-1 lg:w-60" />{add}</div>
        </div>
        {error && <p role="alert" className="rounded-xl bg-accent-soft px-4 py-3 text-[14px] text-danger">{error}</p>}

        {!rows ? <div className="h-56 animate-pulse rounded-3xl bg-panel" aria-busy="true" /> : error ? null : rows.length === 0 ? (
          <Empty icon={<FileSignature size={22} />} title={t("No contracts yet")} body={t("Choose a template, fill in the details, then download it on the letterhead and sign it.")} action={add} />
        ) : shown.length === 0 ? <p className="rounded-3xl border border-line bg-panel px-6 py-12 text-center text-[15px] text-muted">{t("No contracts match this filter.")}</p> : (
          <div className="min-w-0 overflow-hidden rounded-3xl border border-line bg-panel">
            <div className={"hidden border-b border-line bg-panel-2 px-5 py-3 text-[13px] text-muted lg:!grid " + cols} aria-hidden="true">
              <span>{t("Second party")}</span><span>{t("Contract")}</span><span>{t("Date")}</span><span>{t("Status")}</span><span />
            </div>
            <ul className="divide-y divide-line">
              {shown.map((r) => {
                const ending = r.status === "signed" && r.end_date && r.end_date <= addDays(today(), 30);
                return (
                  <li key={r.id} className={"grid gap-3 px-4 py-4 transition-colors hover:bg-panel-2/60 sm:px-5 " + cols}>
                    <Link href={`/contracts/edit/?id=${r.id}`} className="group min-w-0">
                      <span className="flex min-w-0 items-center gap-2.5"><span className={"h-2.5 w-2.5 shrink-0 rounded-full " + MARK[r.status]} aria-hidden="true" /><span className="truncate text-[16px] font-bold underline-offset-4 group-hover:underline"><bdi>{r.party_name}</bdi></span><PendingTag show={r._pending} /></span>
                      <span className="mt-1 block text-[13px] text-muted"><bdi>{r.number || t("Temporary number")}</bdi></span>
                    </Link>
                    <span className="min-w-0 truncate text-[15px]">{TEMPLATE[r.template].title[lang]}</span>
                    <span className="text-[14px]">{day(r.contract_date)}{r.end_date && <span className={"block text-[13px] " + (ending ? "font-semibold text-danger" : "text-muted")}>{t("Ends {x}", { x: day(r.end_date) })}</span>}</span>
                    <select aria-label={t("Status of {x}", { x: r.number || r.party_name })} value={r.status} onChange={(e) => move(r, e.target.value as ContractStatus)} className="h-10 w-full max-w-[200px] rounded-lg border border-line-strong bg-panel px-2 text-[13px] font-semibold text-ink">
                      {CONTRACT_STATUSES.map((s) => <option key={s} value={s}>{t(CONTRACT_STATUS_LABEL[s])}</option>)}
                    </select>
                    <div className="-ms-2 flex lg:ms-0 lg:justify-end">
                      <button type="button" className={iconBtn} disabled={!!busy} onClick={() => pdf(r.id, `${r.number || r.party_name}.pdf`, async () => toContract(fromContractRow(r), r.number || t("Temporary number"), await getDocSettings()))} aria-label={t("Download {x}", { x: r.number || r.party_name })} title={t("Download PDF")}><Download size={17} /></button>
                      <Link href={`/contracts/edit/?id=${r.id}`} className={iconBtn} aria-label={t("Edit {x}", { x: r.number || r.party_name })} title={t("Edit")}><Pencil size={16} /></Link>
                      <button type="button" className={iconBtn + " hover:!text-danger"} onClick={() => setToDelete(r)} aria-label={t("Delete {x}", { x: r.number || r.party_name })} title={t("Delete")}><Trash2 size={16} /></button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        <section aria-labelledby="templates" className="mt-3 grid gap-5">
          <div>
            <h2 id="templates" className="text-[19px] font-bold">{t("Contract templates")}</h2>
            <p className="mt-1 max-w-[70ch] text-[14px] text-muted">{t("Starting texts, not legal advice. Have a lawyer review each template once before you use it.")}</p>
          </div>
          <div className="grid gap-5 xl:grid-cols-2">
            {GROUPS.map((g) => (
              <div key={g.party} className="min-w-0 overflow-hidden rounded-3xl border border-line bg-panel">
                <h3 className="border-b border-line bg-panel-2 px-5 py-3.5 text-[15px] font-bold">{t(g.label)}</h3>
                <ul className="divide-y divide-line">
                  {TEMPLATES.filter((k) => TEMPLATE[k].party === g.party).map((k) => {
                    const x = TEMPLATE[k];
                    return (
                      <li key={k} className="grid gap-3 px-5 py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
                        <div className="min-w-0"><p className="text-[16px] font-bold">{x.title[lang]}</p><p className="mt-0.5 text-[14px] text-muted">{x.use[lang]}</p></div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {x.langs.map((l) => (
                            <button key={l} type="button" disabled={!!busy} onClick={() => blank(k, l)} title={t("Print an empty copy")} aria-label={t("Empty copy of {x}", { x: x.title[l] })}
                              className="inline-flex h-10 items-center gap-1.5 rounded-xl px-2.5 text-[13px] font-semibold text-muted hover:bg-panel-2 hover:text-ink disabled:opacity-40"><Printer size={16} aria-hidden="true" />{x.langs.length > 1 ? (l === "ar" ? "ع" : "EN") : t("Empty copy")}</button>
                          ))}
                          <Link href={`/contracts/edit/?new=${k}`} aria-label={t("Write: {x}", { x: x.title[lang] })} className="inline-flex h-10 items-center gap-2 rounded-xl border border-line-strong px-3.5 text-[14px] font-semibold hover:border-ink"><FilePlus2 size={16} aria-hidden="true" />{t("Write")}</Link>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        </section>
      </div>

      <FormDialog open={choosing} title={t("New contract")} onClose={() => setChoosing(false)}>
        <div className="grid gap-6">
          {GROUPS.map((g) => (
            <div key={g.party}>
              <h3 className="mb-2.5 text-[14px] font-semibold text-muted">{t(g.label)}</h3>
              <ul className="grid gap-2.5 sm:grid-cols-2">
                {TEMPLATES.filter((k) => TEMPLATE[k].party === g.party).map((k) => (
                  <li key={k}><Link href={`/contracts/edit/?new=${k}`} className="block h-full rounded-2xl border border-line-strong p-4 transition-colors hover:border-ink hover:bg-panel-2"><span className="block text-[15px] font-bold">{TEMPLATE[k].title[lang]}</span><span className="mt-1 block text-[13px] leading-relaxed text-muted">{TEMPLATE[k].use[lang]}</span></Link></li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </FormDialog>
      <ConfirmDialog open={!!toDelete} title={t("Delete this contract?")} body={t("{x} is removed for good. If it was signed, mark it as ended instead.", { x: toDelete ? `${toDelete.number} ${toDelete.party_name}`.trim() : "" })}
        confirmLabel={t("Delete contract")} busy={busy === "delete"} onConfirm={remove} onCancel={() => setToDelete(null)} />
    </Shell>
  );
}
