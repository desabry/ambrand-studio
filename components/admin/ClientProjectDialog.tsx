"use client";

import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useI18n } from "./i18n";
import { Avatar } from "./Avatar";
import { Button, Field, inputCls, useToast } from "./ui";
import { ProjectTasks } from "./ProjectTasks";
import { sameName } from "@/lib/documents/clients";
import { num } from "@/lib/documents/form";
import type { Task } from "@/lib/studio";
import { isDone, PROJECT_COLS, STAGE_LABEL, STAGES, type ClientProject, type Member, type Stage } from "@/lib/clientProjects";

type Client = { id: string; name: string };
/** A quotation a project can be tied to. */
export type Quote = { id: string; number: string; client_id: string | null; client_name: string; status: string; project: string };
type Form = { title: string; client: string; stage: Stage; progress: number; due_date: string; team: string[]; files_url: string; notes: string; quotation_id: string; revisions: string };

export const initialsOf = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join(" ");

/** `project` is null while closed, "new" for a new one, which can start from a quotation. */
export function ClientProjectDialog({ project, from, clients, members, quotes, tasks, onTasks, onClose, onSaved }: {
  from?: Quote; quotes: Quote[]; tasks: Task[]; onTasks: (projectId: string, tasks: Task[]) => void;
  project: ClientProject | "new" | null; clients: Client[]; members: Member[]; onClose: () => void; onSaved: (p: ClientProject, newClient?: Client) => void;
}) {
  const supabase = createClient();
  const toast = useToast();
  const { t, lang } = useI18n();
  const dlg = useRef<HTMLDialogElement>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [errors, setErrors] = useState<{ title?: string; files_url?: string; revisions?: string }>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const d = dlg.current; if (!d) return;
    if (!project) { if (d.open) d.close(); setForm(null); return; }
    const p = project === "new" ? null : project;
    setErrors({});
    setForm({
      title: p?.title ?? from?.project ?? "", client: clients.find((c) => c.id === p?.client_id)?.name ?? (p ? "" : from?.client_name ?? ""), stage: p?.stage ?? "waiting", progress: p?.progress ?? 0,
      due_date: p?.due_date ?? "", team: p?.team ?? [], files_url: p?.files_url ?? "", notes: p?.notes ?? "",
      quotation_id: p ? p.quotation_id ?? "" : from?.id ?? "", revisions: String(p?.revisions_included ?? 2),
    });
    if (!d.open) d.showModal();
    // The client list can grow while the dialog is open; the form is only filled when another project opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project]);

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => (f ? { ...f, [k]: v } : f));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!form || !project) return;
    const url = form.files_url.trim();
    const errs: typeof errors = {};
    if (!form.title.trim()) errs.title = t("Add the project's name.");
    if (url && !/^https:\/\/\S+\.\S+/.test(url)) errs.files_url = t("The link has to start with https://");
    const revisions = num(form.revisions);
    if (!Number.isInteger(revisions) || revisions > 50) errs.revisions = t("Use a whole number from 0 to 50.");
    setErrors(errs);
    if (Object.keys(errs).length) return;

    setSaving(true);
    const name = form.client.trim();
    let client = name ? clients.find((c) => sameName(c.name, name)) : undefined;
    let added: Client | undefined;
    if (name && !client) {
      const { data, error } = await supabase.from("clients").insert({ name }).select("id,name").single();
      if (error) { setSaving(false); toast("error", error.message); return; }
      client = added = data as Client;
    }
    const row = {
      title: form.title.trim(), client_id: client?.id ?? null, stage: form.stage, progress: form.progress,
      due_date: form.due_date || null, team: form.team, files_url: url || null, notes: form.notes.trim() || null,
      quotation_id: form.quotation_id || null, revisions_included: revisions,
    };
    const res = project === "new"
      ? await supabase.from("client_projects").insert(row).select(PROJECT_COLS).single()
      : await supabase.from("client_projects").update(row).eq("id", project.id).select(PROJECT_COLS).single();
    setSaving(false);
    if (res.error) { toast("error", res.error.message); return; }
    toast("ok", t("Project saved."));
    onSaved(res.data as ClientProject, added);
  }

  const inp = inputCls + " h-11";
  const done = !!form && isDone(form.stage);
  // This client's quotations first; the linked one always shows.
  const mine = form ? quotes.filter((x) => sameName(x.client_name, form.client) || x.id === form.quotation_id) : [];
  const listed = mine.length || form?.client.trim() ? mine : quotes;
  const isNewClient = !!form?.client.trim() && !clients.some((c) => sameName(c.name, form.client));

  return (
    <dialog ref={dlg} aria-labelledby="work-title" onCancel={(e) => { e.preventDefault(); if (!saving) onClose(); }} className="m-auto max-h-[90vh] w-[min(94vw,720px)] overflow-hidden rounded-3xl border border-line bg-panel p-0 text-ink outline-none backdrop:bg-black/50 [&:not([open])]:hidden">
      {form && project && (
        <form onSubmit={save} noValidate className="flex max-h-[90vh] flex-col">
          <div className="flex items-center justify-between gap-3 border-b border-line px-6 py-4">
            <h2 id="work-title" className="min-w-0 truncate text-[17px] font-semibold">
              {project === "new" ? t("New client project") : <><bdi>{project.title}</bdi> <span className="ms-2 text-[13px] font-normal text-muted"><bdi>{project.number || t("Temporary number")}</bdi></span></>}
            </h2>
            <button type="button" onClick={onClose} disabled={saving} aria-label={t("Close")} className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-muted hover:bg-panel-2 hover:text-ink"><X size={18} /></button>
          </div>
          <div className="grid gap-4 overflow-y-auto p-6 sm:grid-cols-2">
            <Field label={t("Project name")} error={errors.title} className="sm:col-span-2"><input dir="auto" value={form.title} onChange={(e) => set("title", e.target.value)} maxLength={160} className={inp + (errors.title ? " !border-accent" : "")} /></Field>
            <Field label={t("Client")} hint={isNewClient ? t("New client. They are added to Clients when you save.") : t("Choose a saved client or write a new name.")}>
              <input dir="auto" list="work-clients" autoComplete="off" value={form.client} onChange={(e) => set("client", e.target.value)} maxLength={160} className={inp} />
              <datalist id="work-clients">{clients.map((c) => <option key={c.id} value={c.name} />)}</datalist>
            </Field>
            <Field label={t("Delivery date")}><input type="date" value={form.due_date} onChange={(e) => set("due_date", e.target.value)} className={inp} /></Field>
            <Field label={t("Stage")}>
              <select value={form.stage} onChange={(e) => set("stage", e.target.value as Stage)} className={inp}>{STAGES.map((s) => <option key={s} value={s}>{t(STAGE_LABEL[s])}</option>)}</select>
            </Field>
            <Field label={t("Progress: {n}%", { n: done ? 100 : form.progress })} hint={done ? t("Finished work counts as 100%.") : undefined}>
              <input type="range" min={0} max={100} step={5} value={done ? 100 : form.progress} disabled={done} onChange={(e) => set("progress", Number(e.target.value))} className="h-11 w-full accent-[var(--ink)] disabled:opacity-50" />
            </Field>
            <Field label={t("Its quotation")} hint={t("Links the money: invoices from this quotation count as the project's income.")}>
              <select value={form.quotation_id} onChange={(e) => set("quotation_id", e.target.value)} className={inp}><option value="">{t("None")}</option>{listed.map((x) => <option key={x.id} value={x.id}>{[x.number || t("Temporary number"), x.project || x.client_name].join(" · ")}</option>)}</select>
            </Field>
            <Field label={t("Revision rounds in the price")} error={errors.revisions}><input dir="ltr" inputMode="numeric" value={form.revisions} onChange={(e) => set("revisions", e.target.value)} maxLength={3} className={inp + (errors.revisions ? " !border-accent" : "")} /></Field>
            <fieldset className="sm:col-span-2">
              <legend className="text-[13px] font-medium">{t("Who works on it")}</legend>
              {members.length === 0 ? <p className="mt-1.5 text-[14px] text-muted">{t("Add people on the Team page and they show here.")}</p> : (
                <div className="mt-2 flex flex-wrap gap-2">
                  {members.map((m) => {
                    const on = form.team.includes(m.id);
                    const name = (lang === "ar" && m.name_ar) || m.name;
                    return (
                      <button key={m.id} type="button" aria-pressed={on} onClick={() => set("team", on ? form.team.filter((x) => x !== m.id) : [...form.team, m.id])}
                        className={"flex h-11 items-center gap-2 rounded-full border pe-4 ps-1.5 text-[14px] font-semibold transition-colors " + (on ? "border-ink bg-ink text-bg" : "border-line-strong text-ink hover:bg-panel-2")}>
                        <Avatar url={m.photo_url} initials={initialsOf(name)} size={32} /><bdi>{name}</bdi>
                      </button>
                    );
                  })}
                </div>
              )}
            </fieldset>
            <Field label={t("Link to the files")} hint={t("For example a Google Drive or Figma link.")} error={errors.files_url} className="sm:col-span-2"><input dir="ltr" type="url" value={form.files_url} onChange={(e) => set("files_url", e.target.value)} maxLength={500} placeholder="https://" className={inp + (errors.files_url ? " !border-accent" : "")} /></Field>
            <Field label={t("Notes")} hint={t("Only the owner and finance see these.")} className="sm:col-span-2"><textarea dir="auto" value={form.notes} onChange={(e) => set("notes", e.target.value)} maxLength={4000} rows={4} className={inputCls + " py-2.5 leading-relaxed"} /></Field>
            {project === "new" ? <p className="text-[14px] text-muted sm:col-span-2">{t("Save the project first, then add its tasks and revision rounds.")}</p>
              : <ProjectTasks projectId={project.id} tasks={tasks} included={num(form.revisions) || 0} members={members} onChange={(xs) => onTasks(project.id, xs)} />}
          </div>
          <div className="flex justify-end gap-2 border-t border-line px-6 py-4">
            <Button variant="ghost" onClick={onClose} disabled={saving}>{t("Cancel")}</Button>
            <Button type="submit" variant="primary" disabled={saving}>{saving ? t("Saving…") : t("Save project")}</Button>
          </div>
        </form>
      )}
    </dialog>
  );
}
