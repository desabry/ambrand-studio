"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { CalendarDays, ListChecks, FolderOpen, KanbanSquare, Pencil, Plus, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/components/admin/auth";
import { useI18n } from "@/components/admin/i18n";
import { Avatar } from "@/components/admin/Avatar";
import { ClientProjectDialog, initialsOf, type Quote } from "@/components/admin/ClientProjectDialog";
import { DesignerWork } from "@/components/admin/DesignerWork";
import { PendingTag } from "@/components/admin/SyncBar";
import { useSynced } from "@/lib/offline/engine";
import { Shell } from "@/components/admin/Shell";
import { Button, ConfirmDialog, Empty, SearchBox, Segmented, useToast } from "@/components/admin/ui";
import { today } from "@/lib/documents/form";
import { fetchAll, TASK_COLS, type Task } from "@/lib/studio";
import { byDue, isDone, isLate, listMembers, progressOf, PROJECT_COLS, STAGE_LABEL, STAGES, type ClientProject, type Member, type Stage } from "@/lib/clientProjects";

type View = "board" | "table";
const VIEW_KEY = "ambrand-admin-work-view";
const MARK: Record<Stage, string> = {
  waiting: "border-2 border-faint", in_progress: "border-[3px] border-accent", review: "border-[3px] border-ink", client: "border-2 border-dashed border-ink", completed: "bg-good", delivered: "bg-ink",
};

export default function WorkPage() {
  const supabase = createClient();
  const toast = useToast();
  const { t, lang, locale } = useI18n();
  const { profile } = useAuth();
  const allowed = profile?.role === "owner" || profile?.role === "finance";
  const [rows, setRows] = useState<ClientProject[] | null>(null);
  const [clients, setClients] = useState<{ id: string; name: string }[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [from, setFrom] = useState<Quote | undefined>();
  const [error, setError] = useState("");
  const [view, setView] = useState<View>("board");
  const [stage, setStage] = useState<Stage | "all">("all");
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<ClientProject | "new" | null>(null);
  const [drag, setDrag] = useState<string | null>(null);
  const [over, setOver] = useState<Stage | null>(null);
  const [toDelete, setToDelete] = useState<ClientProject | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => { try { if (localStorage.getItem(VIEW_KEY) === "table") setView("table"); } catch {} }, []);
  const pickView = (v: View) => { setView(v); try { localStorage.setItem(VIEW_KEY, v); } catch {} };

  const load = useCallback(async () => {
    const [p, c, m, d, k] = await Promise.all([
      supabase.from("client_projects").select(PROJECT_COLS),
      supabase.from("clients").select("id,name").order("name"),
      listMembers(),
      supabase.from("documents").select("id,number,client_id,client_name,status,data").eq("kind", "quotation").order("created_at", { ascending: false }),
      fetchAll<Task>("project_tasks", TASK_COLS).catch(() => []),
    ]);
    const err = p.error ?? c.error; // without the team list the board still works
    if (err) { setError(err.message); setRows([]); return; }
    setError("");
    setClients(c.data ?? []);
    setMembers((m.data as Member[]) ?? []);
    const qs = ((d.data ?? []) as (Omit<Quote, "project"> & { data: { project?: string } | null })[]).map(({ data, ...x }) => ({ ...x, project: data?.project?.trim() ?? "" }));
    setQuotes(qs);
    setTasks(k);
    const list = (p.data as ClientProject[]) ?? [];
    setRows(list);
    // Opened from another page: /work/?project=… shows a project, /work/?quote=… starts one from a quotation, or shows the one it already has.
    const link = new URLSearchParams(window.location.search), quote = link.get("quote");
    if (link.has("project") || quote) {
      window.history.replaceState(null, "", window.location.pathname);
      const hit = list.find((x) => (quote ? x.quotation_id === quote : x.id === link.get("project")));
      if (!hit && quote) setFrom(qs.find((x) => x.id === quote));
      if (hit || quote) setEditing(hit ?? "new");
    }
  }, [supabase]);
  useEffect(() => { if (allowed) load(); }, [allowed, load]);
  useSynced(() => { if (allowed) load(); });

  const now = today();
  const clientName = useMemo(() => new Map(clients.map((c) => [c.id, c.name])), [clients]);
  const memberOf = useMemo(() => new Map(members.map((m) => [m.id, { ...m, label: (lang === "ar" && m.name_ar) || m.name }])), [members, lang]);
  const teamOf = (p: ClientProject) => p.team.flatMap((id) => memberOf.get(id) ?? []);

  const found = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (rows ?? []).filter((r) => !s || `${r.title} ${r.number} ${clientName.get(r.client_id ?? "") ?? ""}`.toLowerCase().includes(s)).sort(byDue);
  }, [rows, q, clientName]);
  const listed = stage === "all" ? found : found.filter((r) => r.stage === stage);
  const n = (f: (p: ClientProject) => boolean) => (rows ?? []).filter(f).length;

  async function move(p: ClientProject, to: Stage) {
    if (p.stage === to) return;
    const put = (s: Stage) => setRows((xs) => (xs ?? []).map((x) => (x.id === p.id ? { ...x, stage: s } : x)));
    put(to);
    const { error } = await supabase.from("client_projects").update({ stage: to }).eq("id", p.id).select("id").single();
    if (error) { put(p.stage); toast("error", error.message); return; }
    toast("ok", t("{x} moved to {stage}.", { x: p.title, stage: t(STAGE_LABEL[to]) }));
  }

  async function confirmDelete() {
    if (!toDelete) return;
    setDeleting(true);
    const { error } = await supabase.from("client_projects").delete().eq("id", toDelete.id);
    setDeleting(false);
    if (error) { toast("error", error.message); return; }
    setRows((xs) => (xs ?? []).filter((x) => x.id !== toDelete.id));
    toast("ok", t("Project deleted."));
    setToDelete(null);
  }

  if (profile?.role === "designer") return <Shell title={t("Client projects")}><DesignerWork /></Shell>;
  if (profile && !allowed) return <Shell title={t("Client projects")}><div className="mx-auto max-w-md rounded-3xl border border-line bg-panel p-8 text-center text-[15px] text-muted">{t("Client projects are open to the studio owner and finance.")}</div></Shell>;

  const iconBtn = "grid h-10 w-10 shrink-0 place-items-center rounded-xl text-muted transition-colors hover:bg-panel-2 hover:text-ink";
  const add = <Button variant="primary" onClick={() => { setFrom(undefined); setEditing("new"); }}><Plus size={18} aria-hidden="true" />{t("New project")}</Button>;
  const mark = (s: Stage) => <span className={"h-2.5 w-2.5 shrink-0 rounded-full " + MARK[s]} aria-hidden="true" />;

  const due = (p: ClientProject) => {
    if (!p.due_date) return <span className="text-[13px] text-muted">{t("No date")}</span>;
    const late = isLate(p, now);
    return (
      <span className={"inline-flex items-center gap-1.5 whitespace-nowrap text-[13px] font-semibold " + (late ? "text-danger" : "text-muted")}>
        <CalendarDays size={15} aria-hidden="true" />{late && <>{t("Late")} · </>}{new Date(p.due_date + "T00:00:00").toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" })}
      </span>
    );
  };
  const bar = (p: ClientProject) => {
    const v = progressOf(p);
    return (
      <span className="flex items-center gap-3">
        <span role="progressbar" aria-label={t("Progress")} aria-valuenow={v} aria-valuemin={0} aria-valuemax={100} className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-line-strong">
          <span className={"block h-full rounded-full " + (isDone(p.stage) ? "bg-good" : "bg-ink")} style={{ width: `${v}%` }} />
        </span>
        <span className="w-10 text-end text-[13px] font-semibold tabular-nums">{v}%</span>
      </span>
    );
  };
  const team = (p: ClientProject) => {
    const xs = teamOf(p);
    return (
      <span className="flex -space-x-2 rtl:space-x-reverse">
        {xs.slice(0, 4).map((m) => <span key={m.id} className="relative block rounded-full ring-2 ring-panel"><Avatar url={m.photo_url} initials={initialsOf(m.label)} name={m.label} size={30} /></span>)}
        {xs.length > 4 && <span className="grid h-[30px] w-[30px] place-items-center rounded-full bg-panel-2 text-[12px] font-bold ring-2 ring-panel">+{xs.length - 4}</span>}
      </span>
    );
  };
  const stageSelect = (p: ClientProject, cls = "") => (
    <select aria-label={t("Stage of {x}", { x: p.title })} value={p.stage} onChange={(e) => move(p, e.target.value as Stage)}
      className={"h-10 min-w-0 rounded-lg border border-line-strong bg-panel px-2 text-[13px] font-semibold text-ink " + cls}>
      {STAGES.map((s) => <option key={s} value={s}>{t(STAGE_LABEL[s])}</option>)}
    </select>
  );
  const tools = (p: ClientProject) => (
    <span className="flex shrink-0">
      {p.files_url && <a href={p.files_url} target="_blank" rel="noopener noreferrer" className={iconBtn} aria-label={t("Files of {x}", { x: p.title })} title={t("Files")}><FolderOpen size={17} /></a>}
      <button type="button" onClick={() => setEditing(p)} className={iconBtn} aria-label={t("Edit {x}", { x: p.title })} title={t("Edit")}><Pencil size={16} /></button>
      <button type="button" onClick={() => setToDelete(p)} className={iconBtn + " hover:!text-danger"} aria-label={t("Delete {x}", { x: p.title })} title={t("Delete")}><Trash2 size={16} /></button>
    </span>
  );
  const heading = (p: ClientProject) => (
    <button type="button" onClick={() => setEditing(p)} className="group block w-full min-w-0 text-start">
      <span className="block text-[16px] font-bold leading-snug underline-offset-4 [overflow-wrap:anywhere] group-hover:underline"><bdi>{p.title}</bdi></span>
      <span className="mt-1 block truncate text-[13px] text-muted">{clientName.has(p.client_id ?? "") ? <bdi>{clientName.get(p.client_id!)}</bdi> : t("No client")} · <bdi>{p.number || t("Temporary number")}</bdi><PendingTag show={p._pending} /></span>
    </button>
  );

  const taskInfo = (p: ClientProject) => {
    const xs = tasks.filter((x) => x.project_id === p.id), work = xs.filter((x) => x.kind === "task"), rounds = xs.length - work.length;
    if (!xs.length) return null;
    return (
      <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-muted">
        {work.length > 0 && <span className="inline-flex items-center gap-1.5"><ListChecks size={15} aria-hidden="true" />{t("{a} of {b} done", { a: work.filter((x) => x.done).length, b: work.length })}</span>}
        {rounds > 0 && <span className={rounds > p.revisions_included ? "font-semibold text-danger" : ""}>{t("Revisions: {a} of {b}", { a: rounds, b: p.revisions_included })}</span>}
      </span>
    );
  };

  const lateCount = n((p) => isLate(p, now));
  const figures = [
    { label: "In production", value: n((p) => p.stage === "in_progress") },
    { label: "In review or with the client", value: n((p) => p.stage === "review" || p.stage === "client") },
    { label: "Past the delivery date", value: lateCount, alert: lateCount > 0 },
    { label: "Finished or delivered", value: n((p) => isDone(p.stage)) },
  ];
  const cols = "lg:grid lg:grid-cols-[minmax(0,1.6fr)_150px_minmax(0,1fr)_112px_170px_128px] lg:items-center lg:gap-5";

  return (
    <Shell title={t("Client projects")}>
      <div className="mx-auto grid max-w-[1320px] grid-cols-[minmax(0,1fr)] gap-5">
        {!!rows?.length && (
          <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-3xl border border-line bg-line lg:grid-cols-4">
            {figures.map((f) => (
              <div key={f.label} className="flex flex-col-reverse justify-end bg-panel px-5 py-4">
                <dt className="mt-1 text-[14px] text-muted">{t(f.label)}</dt>
                <dd className={"text-[28px] font-bold leading-none " + (f.alert ? "text-danger" : "")}>{f.value}</dd>
              </div>
            ))}
          </dl>
        )}

        <div className="flex min-w-0 flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <Segmented<View> label={t("View")} value={view} onChange={pickView} className="self-start" options={[{ value: "board", label: t("Board") }, { value: "table", label: t("List") }]} />
          <div className="flex gap-2">
            <SearchBox label={t("Search client projects")} placeholder={t("Project or client")} value={q} onChange={setQ} className="min-w-0 flex-1 lg:w-64" />
            {add}
          </div>
        </div>

        {view === "table" && !!rows?.length && (
          <Segmented<Stage | "all"> label={t("Stage")} value={stage} onChange={setStage} className="self-start justify-self-start"
            options={[{ value: "all", label: t("All"), count: found.length }, ...STAGES.map((s) => ({ value: s, label: t(STAGE_LABEL[s]), count: found.filter((r) => r.stage === s).length }))]} />
        )}

        {error && <p role="alert" className="rounded-xl bg-accent-soft px-4 py-3 text-[14px] text-danger">{error}</p>}

        {!rows ? (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-busy="true">{[0, 1, 2].map((i) => <div key={i} className="h-56 animate-pulse rounded-3xl bg-panel" />)}</div>
        ) : error ? null : rows.length === 0 ? (
          <Empty icon={<KanbanSquare size={22} />} title={t("No client projects yet")} body={t("Add the work you are doing for a client and follow it from start to delivery.")} action={add} />
        ) : (view === "table" ? listed : found).length === 0 ? (
          <p className="rounded-3xl border border-line bg-panel px-6 py-12 text-center text-[15px] text-muted">{t("No projects match this filter.")}</p>
        ) : view === "board" ? (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {STAGES.map((s) => {
              const xs = found.filter((r) => r.stage === s);
              return (
                <section key={s} aria-labelledby={`stage-${s}`} data-stage={s}
                  onDragOver={(e) => { if (drag) { e.preventDefault(); e.dataTransfer.dropEffect = "move"; setOver(s); } }}
                  onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(null); }}
                  onDrop={(e) => { e.preventDefault(); const p = rows.find((r) => r.id === drag); setDrag(null); setOver(null); if (p) move(p, s); }}
                  className={"min-w-0 rounded-3xl border p-3 transition-colors " + (over === s ? "border-ink bg-panel" : "border-line bg-panel-2") + (xs.length ? "" : " hidden sm:block")}>
                  <h2 id={`stage-${s}`} className="flex items-center gap-2.5 px-2 pb-3 pt-1 text-[15px] font-bold">{mark(s)}{t(STAGE_LABEL[s])}<span className="ms-auto text-[14px] font-semibold text-muted">{xs.length}</span></h2>
                  {xs.length === 0 ? <p className="rounded-2xl border border-dashed border-line-strong px-3 py-6 text-center text-[13px] text-muted">{t("Nothing here.")}</p> : (
                    <ul className="grid gap-3">
                      {xs.map((p) => (
                        <li key={p.id} draggable onDragStart={(e) => { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", p.number); setDrag(p.id); }} onDragEnd={() => { setDrag(null); setOver(null); }}
                          className={"grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3 rounded-2xl border border-line bg-panel p-4 lg:cursor-grab " + (drag === p.id ? "opacity-50" : "")}>
                          {heading(p)}
                          {bar(p)}
                          {taskInfo(p)}
                          <div className="flex min-h-[30px] items-center justify-between gap-2">{due(p)}{team(p)}</div>
                          <div className="-mb-1.5 flex items-center justify-between gap-2 border-t border-line pt-2.5">{stageSelect(p, "w-full max-w-[150px]")}{tools(p)}</div>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              );
            })}
          </div>
        ) : (
          <div className="min-w-0 overflow-hidden rounded-3xl border border-line bg-panel">
            <div className={"hidden border-b border-line bg-panel-2 px-5 py-3 text-[13px] text-muted lg:!grid " + cols} aria-hidden="true">
              <span>{t("Project")}</span><span>{t("Stage")}</span><span>{t("Progress")}</span><span>{t("Team")}</span><span>{t("Delivery date")}</span><span />
            </div>
            <ul className="divide-y divide-line">
              {listed.map((p) => (
                <li key={p.id} className={"grid gap-3 px-4 py-3.5 transition-colors hover:bg-panel-2/60 sm:px-5 " + cols}>
                  {heading(p)}
                  {stageSelect(p, "w-full max-w-[200px]")}
                  <div className="grid gap-1.5">{bar(p)}{taskInfo(p)}</div>
                  <div className="hidden lg:block">{team(p)}</div>
                  <div className="hidden lg:block">{due(p)}</div>
                  <div className="hidden justify-end lg:flex">{tools(p)}</div>
                  <div className="flex items-center justify-between gap-2 lg:hidden">{due(p)}<span className="flex items-center gap-2">{team(p)}{tools(p)}</span></div>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <ClientProjectDialog project={editing} clients={clients} members={members} from={from} quotes={quotes} tasks={editing && editing !== "new" ? tasks.filter((x) => x.project_id === editing.id) : []}
        onTasks={(id, xs) => setTasks((all) => [...all.filter((x) => x.project_id !== id), ...xs])} onClose={() => setEditing(null)}
        onSaved={(p, c) => {
          const isNew = editing === "new";
          if (c) setClients((xs) => [...xs, c]);
          setRows((xs) => (xs?.some((x) => x.id === p.id) ? xs.map((x) => (x.id === p.id ? p : x)) : [...(xs ?? []), p]));
          setEditing(isNew ? p : null); // a new project stays open for its tasks
        }} />
      <ConfirmDialog open={!!toDelete} title={t("Delete this project?")} body={t("{x} is removed for good. Its tasks go with it. The client and their invoices stay.", { x: toDelete?.title ?? "" })}
        confirmLabel={t("Delete project")} busy={deleting} onConfirm={confirmDelete} onCancel={() => setToDelete(null)} />
    </Shell>
  );
}
