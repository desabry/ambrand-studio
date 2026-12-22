"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FilePlus2, Pencil, Plus, Trash2, UsersRound, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/components/admin/auth";
import { useI18n } from "@/components/admin/i18n";
import { Shell } from "@/components/admin/Shell";
import { Button, ConfirmDialog, Empty, Field, inputCls, SearchBox, Segmented, useToast } from "@/components/admin/ui";
import { PendingTag } from "@/components/admin/SyncBar";
import { useSynced } from "@/lib/offline/engine";
import { DocStatusPill } from "@/components/documents/DocStatusPill";
import { CLIENT_COLS, money, sameName, type Client, type ClientTotals } from "@/lib/documents/clients";
import type { DocRow } from "@/lib/documents/form";

type Filter = "all" | "active" | "lead";
type Form = Record<Exclude<keyof Client, "id" | "_pending">, string>;
type ClientDoc = Pick<DocRow, "id" | "kind" | "number" | "status" | "until_date" | "total" | "currency">;
const EMPTY: Form = { name: "", contact: "", phone: "", phone2: "", email: "", address: "", activity: "", tax_number: "", notes: "" };

export default function ClientsPage() {
  const supabase = createClient();
  const toast = useToast();
  const { t, lang } = useI18n();
  const { profile } = useAuth();
  const isOwner = profile?.role === "owner";
  const allowed = isOwner || profile?.role === "finance";
  const [rows, setRows] = useState<Client[] | null>(null);
  const [totals, setTotals] = useState<ClientTotals[]>([]);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<{ id: string | null; form: Form } | null>(null);
  const [docs, setDocs] = useState<ClientDoc[] | null>(null);
  const [errors, setErrors] = useState<{ name?: string; email?: string }>({});
  const [saving, setSaving] = useState(false);
  const [toDelete, setToDelete] = useState<Client | null>(null);
  const [deleting, setDeleting] = useState(false);
  const dlg = useRef<HTMLDialogElement>(null);

  const load = useCallback(async () => {
    const [c, s] = await Promise.all([
      supabase.from("clients").select(CLIENT_COLS).order("created_at", { ascending: false }),
      supabase.from("client_totals").select("client_id,currency,sales,collected,invoices,quotations"),
    ]);
    const err = c.error ?? s.error;
    if (err) { setError(err.message); setRows([]); return; }
    setError("");
    setTotals((s.data as ClientTotals[]) ?? []);
    setRows((c.data as Client[]) ?? []);
  }, [supabase]);
  useEffect(() => { if (allowed) load(); }, [allowed, load]);
  useSynced(() => { if (allowed) load(); });

  useEffect(() => {
    const d = dlg.current; if (!d) return;
    if (editing && !d.open) d.showModal();
    if (!editing && d.open) d.close();
  }, [editing]);

  const byClient = useMemo(() => {
    const m = new Map<string, ClientTotals[]>();
    for (const x of totals) m.set(x.client_id, [...(m.get(x.client_id) ?? []), x]);
    return m;
  }, [totals]);
  const isActive = useCallback((id: string) => (byClient.get(id) ?? []).some((x) => x.invoices > 0), [byClient]);
  const counts = useMemo(() => {
    const active = (rows ?? []).filter((r) => isActive(r.id)).length;
    return { all: rows?.length ?? 0, active, lead: (rows?.length ?? 0) - active };
  }, [rows, isActive]);
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (rows ?? []).filter((r) => (filter === "all" || isActive(r.id) === (filter === "active"))
      && (!s || [r.name, r.contact, r.phone, r.phone2, r.email, r.activity].join(" ").toLowerCase().includes(s)));
  }, [rows, filter, q, isActive]);

  function open(c?: Client) {
    setErrors({});
    setDocs(null);
    if (!c) { setEditing({ id: null, form: EMPTY }); return; }
    const { id, _pending, ...f } = c;
    setEditing({ id, form: Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v ?? ""])) as Form });
    supabase.from("documents").select("id,kind,number,status,until_date,total,currency").eq("client_id", id).order("created_at", { ascending: false }).limit(20)
      .then(({ data }) => setDocs((data as ClientDoc[]) ?? []));
  }
  const set = (k: keyof Form, v: string) => setEditing((e) => (e ? { ...e, form: { ...e.form, [k]: v } } : e));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    const f = editing.form;
    const errs: typeof errors = {};
    if (!f.name.trim()) errs.name = t("Add the client's name.");
    else if ((rows ?? []).some((r) => r.id !== editing.id && sameName(r.name, f.name))) errs.name = t("A client with this name already exists.");
    if (f.email.trim() && !/^\S+@\S+\.\S+$/.test(f.email.trim())) errs.email = t("Check this email address.");
    setErrors(errs);
    if (Object.keys(errs).length) return;
    const row = { ...Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v.trim() || null])), name: f.name.trim() };
    setSaving(true);
    const res = editing.id
      ? await supabase.from("clients").update(row).eq("id", editing.id).select(CLIENT_COLS).single()
      : await supabase.from("clients").insert(row).select(CLIENT_COLS).single();
    setSaving(false);
    if (res.error) { toast("error", res.error.code === "23505" ? t("A client with this name already exists.") : res.error.message); return; }
    const saved = res.data as Client;
    setRows((xs) => (editing.id ? (xs ?? []).map((x) => (x.id === saved.id ? saved : x)) : [saved, ...(xs ?? [])]));
    toast("ok", t("Client saved."));
    setEditing(null);
  }

  async function confirmDelete() {
    if (!toDelete) return;
    setDeleting(true);
    const { error } = await supabase.from("clients").delete().eq("id", toDelete.id);
    setDeleting(false);
    if (error) { toast("error", error.message); return; }
    setRows((xs) => (xs ?? []).filter((x) => x.id !== toDelete.id));
    toast("ok", t("Client deleted."));
    setToDelete(null);
  }

  if (profile && !allowed) return <Shell title={t("Clients")}><div className="mx-auto max-w-md rounded-3xl border border-line bg-panel p-8 text-center text-[15px] text-muted">{t("Clients are open to the studio owner and finance.")}</div></Shell>;

  const cols = "sm:grid sm:grid-cols-[minmax(0,1fr)_170px_auto] sm:items-center sm:gap-5 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1.2fr)_120px_170px_128px]";
  const iconBtn = "grid h-10 w-10 place-items-center rounded-xl text-muted transition-colors hover:bg-panel-2 hover:text-ink";
  const inp = inputCls + " h-11";
  const f = editing?.form;
  const add = <Button variant="primary" onClick={() => open()}><Plus size={18} aria-hidden="true" />{t("New client")}</Button>;

  const kindMark = (id: string) => {
    const on = isActive(id);
    return (
      <span className="inline-flex items-center gap-2 whitespace-nowrap text-[13px] font-semibold">
        <span className={"h-2.5 w-2.5 shrink-0 rounded-full " + (on ? "bg-good" : "border-2 border-faint")} aria-hidden="true" />{t(on ? "Active" : "Prospect")}
      </span>
    );
  };
  const sales = (id: string) => {
    const xs = (byClient.get(id) ?? []).filter((x) => x.sales > 0);
    if (!xs.length) return <span className="text-[14px] text-muted">{t("No sales yet")}</span>;
    return xs.map((x) => (
      <span key={x.currency} className="block text-[15px] font-semibold">
        <bdi>{money(x.sales, x.currency, lang)}</bdi>
        {x.sales - x.collected > 0.004 && <span className="block text-[13px] font-normal text-muted">{t("Left to pay")} <bdi>{money(x.sales - x.collected, x.currency, lang)}</bdi></span>}
      </span>
    ));
  };

  return (
    <Shell title={t("Clients")}>
      <div className="mx-auto grid max-w-[1320px] grid-cols-[minmax(0,1fr)] gap-5">
        <div className="flex min-w-0 flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <Segmented<Filter> label={t("Type of client")} value={filter} onChange={setFilter} className="self-start"
            options={[{ value: "all", label: t("All"), count: counts.all }, { value: "active", label: t("Active"), count: counts.active }, { value: "lead", label: t("Prospects"), count: counts.lead }]} />
          <div className="flex gap-2">
            <SearchBox label={t("Search clients")} placeholder={t("Name, phone or email")} value={q} onChange={setQ} className="min-w-0 flex-1 lg:w-64" />
            {add}
          </div>
        </div>
        <p className="text-[14px] text-muted">{t("A client is active once they have an invoice. New names on quotations and invoices are added here by themselves.")}</p>

        {error && <p role="alert" className="rounded-xl bg-accent-soft px-4 py-3 text-[14px] text-danger">{error}</p>}

        {!rows ? (
          <div className="grid gap-px overflow-hidden rounded-3xl border border-line bg-panel" aria-busy="true">{[0, 1, 2].map((i) => <div key={i} className="m-4 h-12 animate-pulse rounded-xl bg-panel-2" />)}</div>
        ) : error ? null : rows.length === 0 ? (
          <Empty icon={<UsersRound size={22} />} title={t("No clients yet")} body={t("Add your first client, or write a quotation and the client is added for you.")} action={add} />
        ) : shown.length === 0 ? (
          <p className="rounded-3xl border border-line bg-panel px-6 py-12 text-center text-[15px] text-muted">{t("No clients match this filter.")}</p>
        ) : (
          <div className="min-w-0 overflow-hidden rounded-3xl border border-line bg-panel">
            <div className={"hidden border-b border-line bg-panel-2 px-5 py-3 text-[13px] text-muted xl:!grid " + cols} aria-hidden="true">
              <span>{t("Client")}</span><span>{t("Contact")}</span><span>{t("Type")}</span><span>{t("Sales")}</span><span />
            </div>
            <ul className="divide-y divide-line">
              {shown.map((r) => (
                <li key={r.id} className={"px-4 py-3.5 transition-colors hover:bg-panel-2/60 sm:px-5 " + cols}>
                  <button type="button" onClick={() => open(r)} className="group block w-full min-w-0 text-start">
                    <span className="block truncate text-[16px] font-bold underline-offset-4 group-hover:underline"><bdi>{r.name}</bdi><PendingTag show={r._pending} /></span>
                    {(r.activity || r.contact) && <span className="mt-0.5 block truncate text-[13px] text-muted"><bdi>{r.activity || r.contact}</bdi></span>}
                  </button>
                  <div className="mt-1.5 min-w-0 text-[14px] sm:hidden xl:mt-0 xl:block">
                    {r.contact && r.activity && <span className="block truncate"><bdi>{r.contact}</bdi></span>}
                    {r.phone && <a href={`tel:${r.phone.replace(/[^\d+]/g, "")}`} className="block w-fit max-w-full truncate hover:underline"><bdi dir="ltr">{r.phone}</bdi></a>}
                    {r.email && <a href={`mailto:${r.email}`} className="block w-fit max-w-full truncate text-muted hover:underline"><bdi dir="ltr">{r.email}</bdi></a>}
                    {!r.contact && !r.phone && !r.email && <span className="hidden text-muted xl:inline">–</span>}
                  </div>
                  <span className="hidden xl:block">{kindMark(r.id)}</span>
                  <div className="mt-2 sm:mt-0">{sales(r.id)}<span className="mt-1 hidden sm:block xl:hidden">{kindMark(r.id)}</span></div>
                  <div className="mt-1 flex items-center justify-between sm:mt-0 sm:justify-end">
                    <span className="sm:hidden">{kindMark(r.id)}</span>
                    <div className="flex">
                      <Link href={`/documents/edit/?kind=quotation&client=${r.id}`} className={iconBtn} aria-label={t("New quotation for {x}", { x: r.name })} title={t("New quotation")}><FilePlus2 size={18} /></Link>
                      <button type="button" onClick={() => open(r)} className={iconBtn} aria-label={t("Edit {x}", { x: r.name })} title={t("Edit")}><Pencil size={17} /></button>
                      {isOwner && <button type="button" onClick={() => setToDelete(r)} className={iconBtn + " hover:!text-danger"} aria-label={t("Delete {x}", { x: r.name })} title={t("Delete")}><Trash2 size={17} /></button>}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <dialog ref={dlg} aria-labelledby="client-title" onCancel={(e) => { e.preventDefault(); if (!saving) setEditing(null); }} className="m-auto max-h-[90vh] w-[min(94vw,720px)] overflow-hidden rounded-3xl border border-line bg-panel p-0 text-ink backdrop:bg-black/50 [&:not([open])]:hidden">
        {f && editing && (
          <form onSubmit={save} noValidate className="flex max-h-[90vh] flex-col">
            <div className="flex items-center justify-between border-b border-line px-6 py-4">
              <h2 id="client-title" className="min-w-0 truncate text-[17px] font-semibold">{editing.id ? <bdi>{rows?.find((r) => r.id === editing.id)?.name}</bdi> : t("New client")}</h2>
              <button type="button" onClick={() => setEditing(null)} aria-label={t("Close")} className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-muted hover:bg-panel-2 hover:text-ink"><X size={18} /></button>
            </div>
            <div className="grid gap-4 overflow-y-auto p-6 sm:grid-cols-2">
              <Field label={t("Client or company name")} error={errors.name}><input dir="auto" value={f.name} onChange={(e) => set("name", e.target.value)} maxLength={160} className={inp + (errors.name ? " !border-accent" : "")} /></Field>
              <Field label={t("Contact person")}><input dir="auto" value={f.contact} onChange={(e) => set("contact", e.target.value)} maxLength={120} className={inp} /></Field>
              <Field label={t("Phone")}><input dir="ltr" type="tel" value={f.phone} onChange={(e) => set("phone", e.target.value)} maxLength={40} className={inp} /></Field>
              <Field label={t("Second phone")}><input dir="ltr" type="tel" value={f.phone2} onChange={(e) => set("phone2", e.target.value)} maxLength={40} className={inp} /></Field>
              <Field label={t("Email")} error={errors.email}><input dir="ltr" type="email" value={f.email} onChange={(e) => set("email", e.target.value)} maxLength={160} className={inp + (errors.email ? " !border-accent" : "")} /></Field>
              <Field label={t("Address")}><input dir="auto" value={f.address} onChange={(e) => set("address", e.target.value)} maxLength={200} className={inp} /></Field>
              <Field label={t("Line of business")}><input dir="auto" value={f.activity} onChange={(e) => set("activity", e.target.value)} maxLength={200} className={inp} /></Field>
              <Field label={t("Tax number")} hint={t("Optional. Shown on their quotations and invoices.")}><input dir="ltr" value={f.tax_number} onChange={(e) => set("tax_number", e.target.value)} maxLength={40} className={inp} /></Field>
              <Field label={t("Notes")} hint={t("Only the owner and finance see these.")} className="sm:col-span-2"><textarea dir="auto" value={f.notes} onChange={(e) => set("notes", e.target.value)} maxLength={2000} rows={3} className={inputCls + " py-2.5 leading-relaxed"} /></Field>
              {editing.id && (
                <section className="sm:col-span-2">
                  <h3 className="text-[15px] font-bold">{t("Quotations and invoices")}</h3>
                  {!docs ? <div className="mt-3 h-11 animate-pulse rounded-xl bg-panel-2" /> : docs.length === 0 ? <p className="mt-2 text-[14px] text-muted">{t("Nothing for this client yet.")}</p> : (
                    <ul className="mt-2 divide-y divide-line">
                      {docs.map((d) => (
                        <li key={d.id}>
                          <Link href={`/documents/edit/?id=${d.id}`} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2.5 text-[14px] hover:underline">
                            <span className="font-semibold"><bdi>{d.number || t("Temporary number")}</bdi></span>
                            <span className="flex items-center gap-5"><bdi>{money(d.total, d.currency, lang)}</bdi><DocStatusPill kind={d.kind} status={d.status} until={d.until_date} /></span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              )}
            </div>
            <div className="flex justify-end gap-2 border-t border-line px-6 py-4">
              <Button variant="ghost" onClick={() => setEditing(null)} disabled={saving}>{t("Cancel")}</Button>
              <Button type="submit" variant="primary" disabled={saving}>{saving ? t("Saving…") : t("Save client")}</Button>
            </div>
          </form>
        )}
      </dialog>
      <ConfirmDialog open={!!toDelete} title={t("Delete this client?")} body={t("{x} is removed from the client list for good. Their quotations and invoices stay.", { x: toDelete?.name ?? "" })}
        confirmLabel={t("Delete client")} busy={deleting} onConfirm={confirmDelete} onCancel={() => setToDelete(null)} />
    </Shell>
  );
}
