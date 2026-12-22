import { createClient } from "@/lib/supabase/client";

export const STAGES = ["waiting", "in_progress", "review", "client", "completed", "delivered"] as const;
export type Stage = (typeof STAGES)[number];
export const STAGE_LABEL: Record<Stage, string> = {
  waiting: "Not started", in_progress: "In production", review: "In review", client: "With the client", completed: "Finished", delivered: "Delivered",
};

export type ClientProject = {
  id: string; number: string; title: string; client_id: string | null; stage: Stage; progress: number;
  due_date: string | null; team: string[]; files_url: string | null; notes: string | null; quotation_id: string | null; revisions_included: number;
  _pending?: boolean; // saved on this device, not sent yet
};
export const PROJECT_COLS = "id,number,title,client_id,stage,progress,due_date,team,files_url,notes,quotation_id,revisions_included";

export type Member = { id: string; name: string; name_ar: string | null; photo_url: string | null };
export const listMembers = () => createClient().from("team_members").select("id,name,name_ar,photo_url").order("sort_order");

export const isDone = (s: Stage) => s === "completed" || s === "delivered";
/** Finished work always reads 100%. The saved figure is kept, so moving a card back restores it. */
export const progressOf = (p: Pick<ClientProject, "stage" | "progress">) => (isDone(p.stage) ? 100 : p.progress);
export const isLate = (p: Pick<ClientProject, "stage" | "due_date">, today: string) => !isDone(p.stage) && !!p.due_date && p.due_date < today;

/** Open work first by nearest date; no date goes last. */
export const byDue = (a: ClientProject, b: ClientProject) => Number(isDone(a.stage)) - Number(isDone(b.stage)) || (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999") || a.number.localeCompare(b.number);
