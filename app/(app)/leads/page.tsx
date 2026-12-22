"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarClock, FilePlus2, Mail, MessageCircle, Pencil, Phone, Plus, Trash2, UserPlus } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/components/admin/auth";
import { useI18n } from "@/components/admin/i18n";
import { FormDialog } from "@/components/admin/FormDialog";
import { Shell } from "@/components/admin/Shell";
import { PendingTag } from "@/components/admin/SyncBar";
import { Button, ConfirmDialog, Empty, Field, inputCls, SearchBox, Segmented, useToast } from "@/components/admin/ui";
import { useSynced } from "@/lib/offline/engine";
import { money, sameName } from "@/lib/documents/clients";
import { addDays, CURRENCIES, num, today } from "@/lib/documents/form";
import { fetchAll, isOpenLead, LEAD_COLS, LEAD_STAGE_LABEL, LEAD_STAGES, SOURCE_LABEL, SOURCES, waDigits, waLink, type Lead, type LeadStage, type Source } from "@/lib/studio";

type Filter = "open" | LeadStage;
type Form = { name: string; contact: string; phone: string; email: string; source: Source; need: string; value: string; currency: string; stage: LeadStage; follow_on: string; lost_reason: string; notes: string };
const MARK: Record<LeadStage, string> = { new: "border-[3px] border-accent", contacted: "border-2 border-faint", quoted: "border-[3px] border-ink", won: "bg-good", lost: "bg-line-strong" };

export default function LeadsPage() {
  const supabase = createClient();
  const router = useRouter();
  const toast = useToast();
  const { t, lang, locale } = useI18n();
  const { profile } = useAuth();
  const allowed = profile?.role === "owner" || profile?.role === "finance";
  const [rows, setRows] = useState<Lead[] | null>(null);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<Filter>("open");
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<{ id: string | null; form: Form } | null>(null);
  const [errors, setErrors] = useState<Partial<Record<keyof Form, string>>>({});
  const [busy, setBusy] = useState("");
  const [toDelete, setToDelete] = useState<Lead | null>(null);

  const load = useCallback(async () => {
    try { setRows(await fetchAll<Lead>("leads", LEAD_COLS)); setError(""); } catch (e) { setError((e as Error).message); setRows([]); }
  }, []);
  useEffect(() => { if (allowed) load(); }, [allowed, load]);
  useSynced(() => { if (allowed) load(); });

  const now = today();
  const found = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (rows ?? []).filter((r) => !s || [r.name, r.contact, r.phone, r.email, r.need].join(" ").toLowerCase().includes(s))
      .sort((a, b) => (a.follow_on ?? "9999").localeCompare(b.follow_on ?? "9999") || b.created_at.localeCompare(a.created_at));
  }, [rows, q]);
  const inFilter = (r: Lead, f: Filter) => (f === "open" ? isOpenLead(r) : r.stage === f);
  const shown = found.filter((r) => inFilter(r, filter));
  const dueCount = (rows ?? []).filter((r) => isOpenLead(r) && r.follow_on && r.follow_on <= now).length;

  function open(r?: Lead) {
    setErrors({});
    setEditing(r ? { id: r.id, form: {
      name: r.name, contact: r.contact ?? "", phone: r.phone ?? "", email: r.email ?? "", source: r.source, need: r.need ?? "", value: Number(r.value) ? String(r.value) : "", currency: r.currency,
      stage: r.stage, follow_on: r.follow_on ?? "", lost_reason: r.lost_reason ?? "", notes: r.notes ?? "" } }
      : { id: null, form: { name: "", contact: "", phone: "", email: "", source: "whatsapp", need: "", value: "", currency: "EGP", stage: "new", follow_on: addDays(now, 2), lost_reason: "", notes: "" } });
  }
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setEditing((e) => (e ? { ...e, form: { ...e.form, [k]: v } } : e));

  async function save() {
    if (!editing) return;
    const f = editing.form, errs: typeof errors = {}, text = (s: string) => s.trim() || null, value = num(f.value);
    if (!f.name.trim()) errs.name = t("Add a name.");
    if (f.email.trim() && !/^\S+@\S+\.\S+$/.test(f.email.trim())) errs.email = t("Check this email address.");
    if (!Number.isFinite(value)) errs.value = t("Use a number.");
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy("save");
    const row = {
      name: f.name.trim(), contact: text(f.contact), phone: text(f.phone), email: text(f.email), source: f.source, need: text(f.need), value, currency: f.currency, stage: f.stage,
      follow_on: f.stage === "won" || f.stage === "lost" ? null : f.follow_on || null, lost_reason: f.stage === "lost" ? text(f.lost_reason) : null, notes: text(f.notes),
    };
    const res = editing.id ? await supabase.from("leads").update(row).eq("id", editing.id).select(LEAD_COLS).single() : await supabase.from("leads").insert(row).select(LEAD_COLS).single();
    setBusy("");
    if (res.error) { toast("error", res.error.message); return; }
    const saved = res.data as unknown as Lead;
    setRows((xs) => (editing.id ? (xs ?? []).map((x) => (x.id === saved.id ? saved : x)) : [saved, ...(xs ?? [])]));
    setEditing(null);
    toast("ok", t("Lead saved."));
  }

  async function move(r: Lead, stage: LeadStage) {
    if (stage === "lost") { open({ ...r, stage }); return; } // asks for the reason
    const patch = { stage, ...(stage === "won" ? { follow_on: null } : {}) };
    const { error } = await supabase.from("leads").update(patch).eq("id", r.id).select("id").single();
    if (error) { toast("error", error.message); return; }
    setRows((xs) => (xs ?? []).map((x) => (x.id === r.id ? { ...x, ...patch } : x)));
  }

  /** The lead becomes a client (or is matched to one with the same name), then a quotation opens for them. */
  async function quote(r: Lead) {
    setBusy(r.id);
    const fail = (m: string) => { setBusy(""); toast("error", m); };
    const known = await supabase.from("clients").select("id,name");
    if (known.error) return fail(known.error.message);
    let id = (known.data as { id: string; name: string }[]).find((c) => c.id === r.client_id || sameName(c.name, r.name))?.id;
    if (!id) {
      const c = await supabase.from("clients").insert({ name: r.name.trim(), contact: r.contact, phone: r.phone, email: r.email }).select("id").single();
      if (c.error) return fail(c.error.message);
      id = c.data.id as string;
    }
    const up = await supabase.from("leads").update({ client_id: id, stage: isOpenLead(r) ? "quoted" : r.stage }).eq("id", r.id).select("id").single();
    if (up.error) return fail(up.error.message);
    router.push(`/documents/edit/?kind=quotation&client=${id}`);
  }

  async function remove() {
    if (!toDelete) return;
    setBusy("delete");
    const { error } = await supabase.from("leads").delete().eq("id", toDelete.id);
    setBusy("");
    if (error) { toast("error", error.message); return; }
    setRows((xs) => (xs ?? []).filter((x) => x.id !== toDelete.id));
    setToDelete(null);
    toast("ok", t("Lead deleted."));
  }

  if (profile && !allowed) return <Shell title={t("Leads")}><p className="mx-auto max-w-md rounded-3xl border border-line bg-panel p-8 text-center text-[15px] text-muted">{t("Leads are open to the studio owner and finance.")}</p></Shell>;

  const iconBtn = "grid h-10 w-10 shrink-0 place-items-center rounded-xl text-muted transition-colors hover:bg-panel-2 hover:text-ink disabled:opacity-40";
  const inp = inputCls + " h-11";
  const add = <Button variant="primary" onClick={() => open()}><Plus size={18} aria-hidden="true" />{t("Add lead")}</Button>;
  const f = editing?.form;
  const cols = "lg:grid lg:grid-cols-[minmax(0,1.5fr)_150px_150px_160px_auto] lg:items-center lg:gap-5";
  const follow = (r: Lead) => {
    if (!isOpenLead(r)) return <span className="text-[13px] text-muted">{r.stage === "lost" && r.lost_reason ? <bdi>{r.lost_reason}</bdi> : "–"}</span>;
    if (!r.follow_on) return <span className="text-[13px] text-muted">{t("No date")}</span>;
    return (
      <span className={"inline-flex items-center gap-1.5 whitespace-nowrap text-[13px] font-semibold " + (r.follow_on <= now ? "text-danger" : "text-muted")}>
        <CalendarClock size={15} aria-hidden="true" />{r.follow_on === now ? t("Today") : r.follow_on < now ? <>{t("Late")} · {new Date(r.follow_on + "T00:00:00").toLocaleDateString(locale, { day: "numeric", month: "short" })}</> : new Date(r.follow_on + "T00:00:00").toLocaleDateString(locale, { day: "numeric", month: "short" })}
      </span>
    );
  };

  return (
    <Shell title={t("Leads")}>
      <div className="mx-auto grid max-w-[1320px] grid-cols-[minmax(0,1fr)] gap-5">
        <div className="flex min-w-0 flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <Segmented<Filter> label={t("Stage")} value={filter} onChange={setFilter} className="self-start"
            options={[{ value: "open" as Filter, label: t("Open leads"), count: found.filter(isOpenLead).length }, ...LEAD_STAGES.map((s) => ({ value: s as Filter, label: t(LEAD_STAGE_LABEL[s]), count: found.filter((r) => r.stage === s).length }))]} />
          <div className="flex gap-2"><SearchBox label={t("Search leads")} placeholder={t("Name, phone or need")} value={q} onChange={setQ} className="min-w-0 flex-1 xl:w-64" />{add}</div>
        </div>
        {dueCount > 0 && <p className="text-[15px] font-semibold text-danger">{t("Follow-ups due today or earlier: {n}", { n: dueCount })}</p>}
        {error && <p role="alert" className="rounded-xl bg-accent-soft px-4 py-3 text-[14px] text-danger">{error}</p>}

        {!rows ? <div className="h-56 animate-pulse rounded-3xl bg-panel" aria-busy="true" /> : error ? null : rows.length === 0 ? (
          <Empty icon={<UserPlus size={22} />} title={t("No leads yet")} body={t("Add everyone who asks about your work, and set a day to follow up. Site messages can be added from the Messages page.")} action={add} />
        ) : shown.length === 0 ? <p className="rounded-3xl border border-line bg-panel px-6 py-12 text-center text-[15px] text-muted">{t("No leads match this filter.")}</p> : (
          <div className="min-w-0 overflow-hidden rounded-3xl border border-line bg-panel">
            <div className={"hidden border-b border-line bg-panel-2 px-5 py-3 text-[13px] text-muted lg:!grid " + cols} aria-hidden="true">
              <span>{t("Lead")}</span><span>{t("Next follow-up")}</span><span>{t("Possible value")}</span><span>{t("Stage")}</span><span className="w-[200px]" />
            </div>
            <ul className="divide-y divide-line">
              {shown.map((r) => (
                <li key={r.id} className={"grid gap-3 px-4 py-4 transition-colors hover:bg-panel-2/60 sm:px-5 " + cols}>
                  <button type="button" onClick={() => open(r)} className="group min-w-0 text-start">
                    <span className="flex min-w-0 items-center gap-2.5"><span className={"h-2.5 w-2.5 shrink-0 rounded-full " + MARK[r.stage]} aria-hidden="true" /><span className="truncate text-[16px] font-bold underline-offset-4 group-hover:underline"><bdi>{r.name}</bdi></span><PendingTag show={r._pending} /></span>
                    <span className="mt-1 block truncate text-[13px] text-muted">{t(SOURCE_LABEL[r.source])}{r.need && <> · <bdi>{r.need}</bdi></>}</span>
                  </button>
                  <div>{follow(r)}</div>
                  <span className="text-[15px] font-semibold max-lg:hidden">{Number(r.value) ? <bdi>{money(r.value, r.currency, lang, 0)}</bdi> : <span className="font-normal text-muted">–</span>}</span>
                  <select aria-label={t("Stage of {x}", { x: r.name })} value={r.stage} onChange={(e) => move(r, e.target.value as LeadStage)} className="h-10 w-full max-w-[200px] rounded-lg border border-line-strong bg-panel px-2 text-[13px] font-semibold text-ink">
                    {LEAD_STAGES.map((s) => <option key={s} value={s}>{t(LEAD_STAGE_LABEL[s])}</option>)}
                  </select>
                  <div className="-ms-2 flex lg:ms-0 lg:w-[200px] lg:justify-end">
                    {waDigits(r.phone) ? <a href={waLink(r.phone)} target="_blank" rel="noopener noreferrer" className={iconBtn} aria-label={t("WhatsApp {x}", { x: r.name })} title={t("WhatsApp")}><MessageCircle size={18} /></a>
                      : r.phone ? <a href={`tel:${r.phone.replace(/[^\d+]/g, "")}`} className={iconBtn} aria-label={t("Call {x}", { x: r.name })} title={t("Call")}><Phone size={17} /></a>
                      : r.email ? <a href={`mailto:${r.email}`} className={iconBtn} aria-label={t("Email {x}", { x: r.name })} title={t("Email")}><Mail size={17} /></a> : null}
                    <button type="button" className={iconBtn} disabled={busy === r.id} onClick={() => quote(r)} aria-label={t("New quotation for {x}", { x: r.name })} title={t("New quotation")}><FilePlus2 size={18} /></button>
                    <button type="button" className={iconBtn} onClick={() => open(r)} aria-label={t("Edit {x}", { x: r.name })} title={t("Edit")}><Pencil size={16} /></button>
                    <button type="button" className={iconBtn + " hover:!text-danger"} onClick={() => setToDelete(r)} aria-label={t("Delete {x}", { x: r.name })} title={t("Delete")}><Trash2 size={16} /></button>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <FormDialog open={!!editing} title={editing?.id ? <bdi>{rows?.find((r) => r.id === editing.id)?.name}</bdi> : t("Add lead")} busy={busy === "save"} submitLabel={t("Save lead")} onSubmit={save} onClose={() => setEditing(null)}>
        {f && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("Name or company")} error={errors.name}><input dir="auto" value={f.name} onChange={(e) => set("name", e.target.value)} maxLength={160} className={inp + (errors.name ? " !border-accent" : "")} /></Field>
            <Field label={t("Contact person")}><input dir="auto" value={f.contact} onChange={(e) => set("contact", e.target.value)} maxLength={120} className={inp} /></Field>
            <Field label={t("Phone")}><input dir="ltr" type="tel" value={f.phone} onChange={(e) => set("phone", e.target.value)} maxLength={40} className={inp} /></Field>
            <Field label={t("Email")} error={errors.email}><input dir="ltr" type="email" value={f.email} onChange={(e) => set("email", e.target.value)} maxLength={160} className={inp + (errors.email ? " !border-accent" : "")} /></Field>
            <Field label={t("What they need")} className="sm:col-span-2"><textarea dir="auto" value={f.need} onChange={(e) => set("need", e.target.value)} maxLength={4000} rows={3} className={inputCls + " py-2.5 leading-relaxed"} /></Field>
            <Field label={t("Came from")}><select value={f.source} onChange={(e) => set("source", e.target.value as Source)} className={inp}>{SOURCES.map((s) => <option key={s} value={s}>{t(SOURCE_LABEL[s])}</option>)}</select></Field>
            <div className="grid grid-cols-[minmax(0,1fr)_110px] gap-2">
              <Field label={t("Possible value")} error={errors.value}><input dir="ltr" inputMode="decimal" value={f.value} onChange={(e) => set("value", e.target.value)} maxLength={16} className={inp + (errors.value ? " !border-accent" : "")} /></Field>
              <Field label={t("Currency")}><select value={f.currency} onChange={(e) => set("currency", e.target.value)} className={inp}>{Object.entries(CURRENCIES).map(([k, v]) => <option key={k} value={k}>{lang === "ar" ? v.ar : k}</option>)}</select></Field>
            </div>
            <Field label={t("Stage")}><select value={f.stage} onChange={(e) => set("stage", e.target.value as LeadStage)} className={inp}>{LEAD_STAGES.map((s) => <option key={s} value={s}>{t(LEAD_STAGE_LABEL[s])}</option>)}</select></Field>
            {f.stage === "lost" ? <Field label={t("Why it was lost")}><input dir="auto" value={f.lost_reason} onChange={(e) => set("lost_reason", e.target.value)} maxLength={300} className={inp} /></Field>
              : f.stage === "won" ? <span /> : <Field label={t("Next follow-up")}><input type="date" value={f.follow_on} onChange={(e) => set("follow_on", e.target.value)} className={inp} /></Field>}
            <Field label={t("Notes")} className="sm:col-span-2"><textarea dir="auto" value={f.notes} onChange={(e) => set("notes", e.target.value)} maxLength={4000} rows={3} className={inputCls + " py-2.5 leading-relaxed"} /></Field>
          </div>
        )}
      </FormDialog>
      <ConfirmDialog open={!!toDelete} title={t("Delete this lead?")} body={t("{x} is removed for good. If you may need it later, mark it as lost instead.", { x: toDelete?.name ?? "" })}
        confirmLabel={t("Delete lead")} busy={busy === "delete"} onConfirm={remove} onCancel={() => setToDelete(null)} />
    </Shell>
  );
}
