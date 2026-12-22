"use client";

import { useCallback, useEffect, useState } from "react";
import { CalendarDays, FolderOpen, KanbanSquare } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { isDone, isLate, STAGE_LABEL, type Stage } from "@/lib/clientProjects";
import { today } from "@/lib/documents/form";
import { useI18n } from "./i18n";
import { TaskLine } from "./ProjectTasks";
import { Empty, Segmented, useToast } from "./ui";

type Work = {
  id: string; number: string; title: string; client: string | null; stage: Stage; progress: number; due_date: string | null; files_url: string | null; revisions_included: number;
  tasks: { id: string; kind: "task" | "revision"; title: string; due_date: string | null; done: boolean; mine: boolean }[];
};
/** Sending work to the client and closing it stay with the owner. */
const MINE: Stage[] = ["waiting", "in_progress", "review"];

/** A designer's own projects and tasks. The database sends no amounts, private notes or contact details. */
export function DesignerWork() {
  const supabase = createClient();
  const toast = useToast();
  const { t, locale } = useI18n();
  const [data, setData] = useState<{ linked: boolean; projects: Work[] } | null>(null);
  const [error, setError] = useState(false);
  const [view, setView] = useState<"open" | "done">("open");
  const [busy, setBusy] = useState("");

  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc("designer_work");
    setError(!!error);
    if (!error) setData(data as { linked: boolean; projects: Work[] });
  }, [supabase]);
  useEffect(() => { load(); }, [load]);

  const patch = (id: string, f: (p: Work) => Work) => setData((d) => d && { ...d, projects: d.projects.map((p) => (p.id === id ? f(p) : p)) });
  async function tick(p: Work, id: string, done: boolean) {
    setBusy(id);
    const { error } = await supabase.rpc("designer_task_done", { p_id: id, p_done: done });
    setBusy("");
    if (error) { toast("error", t("This couldn't be saved. Try again.")); load(); return; }
    patch(p.id, (x) => ({ ...x, tasks: x.tasks.map((k) => (k.id === id ? { ...k, done } : k)) }));
  }
  async function update(p: Work, next: Partial<Pick<Work, "stage" | "progress">>) {
    const x = { ...p, ...next };
    setBusy(p.id);
    const { error } = await supabase.rpc("designer_set_project", { p_id: p.id, p_stage: x.stage, p_progress: x.progress });
    setBusy("");
    if (error) { toast("error", t("This couldn't be saved. Try again.")); load(); return; }
    patch(p.id, () => x);
    toast("ok", t("Saved."));
  }

  if (error) return <p role="alert" className="mx-auto max-w-[1000px] rounded-xl bg-accent-soft px-4 py-3 text-[14px] text-danger">{t("Couldn't load your projects. Check your connection and try again.")}</p>;
  if (!data) return <div className="mx-auto h-56 max-w-[1000px] animate-pulse rounded-3xl bg-panel" aria-busy="true" />;
  if (!data.projects.length) return <div className="mx-auto max-w-[1000px]"><Empty icon={<KanbanSquare size={22} />} title={t("No projects for you yet")} body={t(data.linked ? "Projects appear here once the owner adds you to them." : "Your account isn't linked to a person on the team yet. Ask the owner to link it in Settings.")} /></div>;

  const shown = data.projects.filter((p) => isDone(p.stage) === (view === "done"));
  return (
    <div className="mx-auto grid max-w-[1000px] grid-cols-[minmax(0,1fr)] gap-5">
      <Segmented label={t("View")} value={view} onChange={setView} className="self-start justify-self-start"
        options={[{ value: "open", label: t("Open projects"), count: data.projects.filter((p) => !isDone(p.stage)).length }, { value: "done", label: t("Finished"), count: data.projects.filter((p) => isDone(p.stage)).length }]} />
      {shown.length === 0 && <p className="rounded-3xl border border-line bg-panel px-6 py-12 text-center text-[15px] text-muted">{t("Nothing here.")}</p>}
      {shown.map((p) => {
        const editable = MINE.includes(p.stage), late = isLate(p, today());
        const mine = p.tasks.filter((k) => k.kind === "task" && k.mine), rest = p.tasks.filter((k) => k.kind === "task" && !k.mine), rounds = p.tasks.filter((k) => k.kind === "revision");
        return (
          <article key={p.id} aria-labelledby={`w-${p.id}`} className="min-w-0 rounded-3xl border border-line bg-panel p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 id={`w-${p.id}`} className="text-[19px] font-bold leading-snug [overflow-wrap:anywhere]"><bdi>{p.title}</bdi></h2>
                <p className="mt-1 text-[14px] text-muted">{p.client && <><bdi>{p.client}</bdi> · </>}<bdi>{p.number}</bdi></p>
              </div>
              {p.due_date && <span className={"inline-flex items-center gap-1.5 text-[14px] font-semibold " + (late ? "text-danger" : "text-muted")}><CalendarDays size={16} aria-hidden="true" />{late && <>{t("Late")} · </>}{new Date(p.due_date + "T00:00:00").toLocaleDateString(locale, { day: "numeric", month: "long" })}</span>}
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              {editable ? (
                <>
                  <select aria-label={t("Stage of {x}", { x: p.title })} value={p.stage} disabled={busy === p.id} onChange={(e) => update(p, { stage: e.target.value as Stage })} className="h-11 rounded-xl border border-line-strong bg-panel px-3 text-[14px] font-semibold">{MINE.map((s) => <option key={s} value={s}>{t(STAGE_LABEL[s])}</option>)}</select>
                  <label className="flex min-w-[220px] flex-1 items-center gap-3 text-[14px] font-semibold">
                    <span className="sr-only">{t("Progress")}</span>
                    <input type="range" min={0} max={100} step={5} value={p.progress} disabled={busy === p.id} onChange={(e) => patch(p.id, (x) => ({ ...x, progress: Number(e.target.value) }))} onPointerUp={(e) => update(p, { progress: Number(e.currentTarget.value) })} onKeyUp={(e) => update(p, { progress: Number(e.currentTarget.value) })} className="h-11 w-full accent-[var(--ink)]" />
                    <span className="w-11 text-end tabular-nums">{p.progress}%</span>
                  </label>
                </>
              ) : <p className="text-[14px] font-semibold">{t(STAGE_LABEL[p.stage])}</p>}
              {p.files_url && <a href={p.files_url} target="_blank" rel="noopener noreferrer" className="inline-flex h-11 items-center gap-2 rounded-xl border border-line-strong px-4 text-[14px] font-semibold hover:bg-panel-2"><FolderOpen size={17} aria-hidden="true" />{t("Files")}</a>}
            </div>
            {([["Your tasks", mine], ["Other tasks", rest], ["Revision rounds", rounds]] as const).map(([label, xs]) => xs.length > 0 && (
              <section key={label} className="mt-5 border-t border-line pt-4">
                <h3 className="text-[15px] font-bold">{t(label)}{label === "Revision rounds" && <span className="ms-2 text-[13px] font-semibold text-muted">{t("{a} of {b} included", { a: xs.length, b: p.revisions_included })}</span>}</h3>
                <ul className="mt-1 divide-y divide-line">{xs.map((k) => <TaskLine key={k.id} task={k} busy={busy === k.id} onToggle={(d) => tick(p, k.id, d)} />)}</ul>
              </section>
            ))}
          </article>
        );
      })}
    </div>
  );
}
