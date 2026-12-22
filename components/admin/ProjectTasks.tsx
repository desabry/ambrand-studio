"use client";

import { useState } from "react";
import { CalendarDays, Plus, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { Member } from "@/lib/clientProjects";
import { today } from "@/lib/documents/form";
import { TASK_COLS, type Task } from "@/lib/studio";
import { useI18n } from "./i18n";
import { Button, inputCls, useToast } from "./ui";

type Draft = { title: string; member_id: string; due_date: string };
const EMPTY: Draft = { title: "", member_id: "", due_date: "" };

/** One task as a line with a tick. Shared by the project window and the designer's page. */
export function TaskLine({ task, who, busy, onToggle, children }: { task: Pick<Task, "title" | "due_date" | "done">; who?: string; busy?: boolean; onToggle: (done: boolean) => void; children?: React.ReactNode }) {
  const { t, locale } = useI18n();
  const late = !task.done && !!task.due_date && task.due_date < today();
  return (
    <li className="flex items-start gap-3 py-2.5">
      <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-3">
        <input type="checkbox" checked={task.done} disabled={busy} onChange={(e) => onToggle(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--ink)]" />
        <span className="min-w-0">
          <span className={"block text-[15px] leading-snug [overflow-wrap:anywhere] " + (task.done ? "text-muted line-through" : "font-semibold")}><bdi>{task.title}</bdi></span>
          {(who || task.due_date) && (
            <span className={"mt-0.5 flex flex-wrap items-center gap-x-2 text-[13px] " + (late ? "font-semibold text-danger" : "text-muted")}>
              {who && <bdi>{who}</bdi>}
              {task.due_date && <span className="inline-flex items-center gap-1"><CalendarDays size={14} aria-hidden="true" />{late && <>{t("Late")} · </>}{new Date(task.due_date + "T00:00:00").toLocaleDateString(locale, { day: "numeric", month: "short" })}</span>}
            </span>
          )}
        </span>
      </label>
      {children}
    </li>
  );
}

/** Tasks and revision rounds of a saved project. Each change is saved right away, apart from the project's own form around it. */
export function ProjectTasks({ projectId, tasks, included, members, onChange }: { projectId: string; tasks: Task[]; included: number; members: Member[]; onChange: (tasks: Task[]) => void }) {
  const supabase = createClient();
  const toast = useToast();
  const { t, lang } = useI18n();
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [round, setRound] = useState("");
  const [busy, setBusy] = useState("");
  const nameOf = (id: string | null) => { const m = members.find((x) => x.id === id); return m && ((lang === "ar" && m.name_ar) || m.name); };
  const work = tasks.filter((x) => x.kind === "task"), rounds = tasks.filter((x) => x.kind === "revision");

  async function add(kind: Task["kind"]) {
    const title = (kind === "task" ? draft.title : round).trim();
    if (!title) return;
    setBusy(kind);
    const row = { project_id: projectId, kind, title, member_id: (kind === "task" && draft.member_id) || null, due_date: (kind === "task" && draft.due_date) || null };
    const { data, error } = await supabase.from("project_tasks").insert(row).select(TASK_COLS).single();
    setBusy("");
    if (error) { toast("error", error.message); return; }
    onChange([...tasks, data as unknown as Task]);
    if (kind === "task") setDraft(EMPTY); else setRound("");
  }
  async function toggle(x: Task, done: boolean) {
    setBusy(x.id);
    const { error } = await supabase.from("project_tasks").update({ done }).eq("id", x.id).select("id").single();
    setBusy("");
    if (error) { toast("error", error.message); return; }
    onChange(tasks.map((y) => (y.id === x.id ? { ...y, done } : y)));
  }
  async function remove(x: Task) {
    setBusy(x.id);
    const { error } = await supabase.from("project_tasks").delete().eq("id", x.id);
    setBusy("");
    if (error) { toast("error", error.message); return; }
    onChange(tasks.filter((y) => y.id !== x.id));
  }

  // The project's form is around these boxes: Enter adds the line instead of saving the project.
  const onEnter = (f: () => void) => (e: React.KeyboardEvent) => { if (e.key === "Enter") { e.preventDefault(); f(); } };
  const inp = inputCls + " h-11";
  const del = (x: Task) => <button type="button" disabled={busy === x.id} onClick={() => remove(x)} aria-label={t("Delete {x}", { x: x.title.slice(0, 60) })} title={t("Delete")} className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-muted hover:bg-panel-2 hover:text-danger"><Trash2 size={15} /></button>;
  const over = rounds.length > included;

  return (
    <div className="grid gap-6 border-t border-line pt-5 sm:col-span-2">
      <section aria-label={t("Tasks")}>
        <h3 className="flex items-baseline gap-2 text-[15px] font-bold">{t("Tasks")}{work.length > 0 && <span className="text-[13px] font-semibold text-muted">{t("{a} of {b} done", { a: work.filter((x) => x.done).length, b: work.length })}</span>}</h3>
        {work.length > 0 && <ul className="mt-1 divide-y divide-line">{work.map((x) => <TaskLine key={x.id} task={x} who={nameOf(x.member_id)} busy={busy === x.id} onToggle={(d) => toggle(x, d)}>{del(x)}</TaskLine>)}</ul>}
        <div className="mt-3 grid gap-2 sm:grid-cols-[minmax(0,1fr)_150px_150px_auto]" onKeyDown={onEnter(() => add("task"))}>
          <input dir="auto" aria-label={t("New task")} placeholder={t("New task")} value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} maxLength={300} className={inp} />
          <select aria-label={t("Who does it")} value={draft.member_id} onChange={(e) => setDraft({ ...draft, member_id: e.target.value })} className={inp}><option value="">{t("Anyone")}</option>{members.map((m) => <option key={m.id} value={m.id}>{nameOf(m.id)}</option>)}</select>
          <input type="date" aria-label={t("Task date")} value={draft.due_date} onChange={(e) => setDraft({ ...draft, due_date: e.target.value })} className={inp} />
          <Button onClick={() => add("task")} disabled={!draft.title.trim() || !!busy}><Plus size={17} aria-hidden="true" />{t("Add")}</Button>
        </div>
      </section>
      <section aria-label={t("Revision rounds")}>
        <h3 className="flex items-baseline gap-2 text-[15px] font-bold">{t("Revision rounds")}<span className={"text-[13px] font-semibold " + (over ? "text-danger" : "text-muted")}>{t("{a} of {b} included", { a: rounds.length, b: included })}</span></h3>
        {over && <p className="mt-2 rounded-xl bg-accent-soft px-4 py-3 text-[14px] text-danger">{t("The client has used more rounds than the price includes. Quote the extra ones separately.")}</p>}
        {rounds.length > 0 && <ul className="mt-1 divide-y divide-line">{rounds.map((x, i) => <TaskLine key={x.id} task={x} who={t("Round {n}", { n: i + 1 })} busy={busy === x.id} onToggle={(d) => toggle(x, d)}>{del(x)}</TaskLine>)}</ul>}
        <div className="mt-3 grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]" onKeyDown={onEnter(() => add("revision"))}>
          <input dir="auto" aria-label={t("What the client asked to change")} placeholder={t("What the client asked to change")} value={round} onChange={(e) => setRound(e.target.value)} maxLength={1000} className={inp} />
          <Button onClick={() => add("revision")} disabled={!round.trim() || !!busy}><Plus size={17} aria-hidden="true" />{t("Add round")}</Button>
        </div>
      </section>
    </div>
  );
}
