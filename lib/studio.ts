import { createClient } from "@/lib/supabase/client";
import { num } from "@/lib/documents/form";
import type { Method } from "@/lib/documents/payments";

/** Every row of a table. The database answers at most 1,000 at a time. */
export async function fetchAll<T>(table: string, cols: string, order = "created_at"): Promise<T[]> {
  const out: T[] = [];
  for (;;) {
    const { data, error } = await createClient().from(table).select(cols).order(order).range(out.length, out.length + 999);
    if (error) throw new Error(error.message);
    out.push(...(data as T[]));
    if (data.length < 1000) return out;
  }
}

/* ---------- Leads ---------- */
export const LEAD_STAGES = ["new", "contacted", "quoted", "won", "lost"] as const;
export type LeadStage = (typeof LEAD_STAGES)[number];
export const LEAD_STAGE_LABEL: Record<LeadStage, string> = { new: "New lead", contacted: "Contacted", quoted: "Quotation sent", won: "Won", lost: "Lost" };
export const SOURCES = ["website", "whatsapp", "instagram", "facebook", "behance", "referral", "other"] as const;
export type Source = (typeof SOURCES)[number];
export const SOURCE_LABEL: Record<Source, string> = { website: "Website", whatsapp: "WhatsApp", instagram: "Instagram", facebook: "Facebook", behance: "Behance", referral: "Referral", other: "Other source" };
export type Lead = {
  id: string; name: string; contact: string | null; phone: string | null; email: string | null; source: Source; need: string | null; value: number; currency: string;
  stage: LeadStage; follow_on: string | null; lost_reason: string | null; notes: string | null; client_id: string | null; created_at: string; _pending?: boolean;
};
export const LEAD_COLS = "id,name,contact,phone,email,source,need,value,currency,stage,follow_on,lost_reason,notes,client_id,created_at";
export const isOpenLead = (l: Pick<Lead, "stage">) => l.stage !== "won" && l.stage !== "lost";

/* ---------- Expenses ---------- */
export const CATEGORIES = ["freelancer", "salary", "printing", "software", "ads", "transport", "rent", "tax", "other"] as const;
export type Category = (typeof CATEGORIES)[number];
export const CATEGORY_LABEL: Record<Category, string> = {
  freelancer: "Freelancer", salary: "Salaries", printing: "Printing", software: "Software and subscriptions", ads: "Ads", transport: "Transport", rent: "Rent and bills", tax: "Taxes and fees", other: "Other expense",
};
export type Expense = {
  id: string; title: string; amount: number; currency: string; spent_on: string; category: Category; method: Method | null; project_id: string | null; note: string | null; created_at: string; _pending?: boolean;
};
export const EXPENSE_COLS = "id,title,amount,currency,spent_on,category,method,project_id,note,created_at";

/* ---------- Tasks and revision rounds ---------- */
export type Task = { id: string; project_id: string; kind: "task" | "revision"; title: string; member_id: string | null; due_date: string | null; done: boolean; created_at: string; _pending?: boolean };
export const TASK_COLS = "id,project_id,kind,title,member_id,due_date,done,created_at";

/* ---------- Money by project ---------- */
export type MoneyDoc = { id: string; kind: string; status: string; number: string; client_name: string; currency: string; total: number; paid: number; quotation_id: string | null; data: { tax?: boolean; taxRate?: string; project?: string } | null };
export const MONEY_DOC_COLS = "id,kind,status,number,client_name,currency,total,paid,quotation_id,data";
/** VAT passes through the studio to the tax authority, so profit is counted without it. */
export const beforeVat = (amount: number, d: Pick<MoneyDoc, "data">) => {
  const rate = d.data?.tax ? num(String(d.data.taxRate ?? "")) || 0 : 0;
  return amount / (1 + rate / 100);
};
const round = (n: number) => Math.round(n * 100) / 100;
export function projectMoney(p: { id: string; quotation_id: string | null }, docs: MoneyDoc[], expenses: Expense[]) {
  const mine = p.quotation_id ? docs.filter((d) => d.kind === "invoice" && d.quotation_id === p.quotation_id && d.status !== "cancelled") : [];
  const quote = docs.find((d) => d.id === p.quotation_id);
  const spent = expenses.filter((e) => e.project_id === p.id);
  const currencies = [...new Set([...(quote ? [quote.currency] : []), ...mine.map((d) => d.currency), ...spent.map((e) => e.currency)])];
  return currencies.map((currency) => {
    const inv = mine.filter((d) => d.currency === currency);
    const received = round(inv.reduce((s, d) => s + beforeVat(Number(d.paid), d), 0));
    const cost = round(spent.filter((e) => e.currency === currency).reduce((s, e) => s + Number(e.amount), 0));
    return { currency, agreed: quote?.currency === currency ? round(beforeVat(Number(quote.total), quote)) : 0, received, cost, profit: round(received - cost) };
  });
}

/* ---------- Getting in touch ---------- */
/** Digits for wa.me with the country code. Egyptian mobiles written as 01… get +20. Empty when it can't be a full number. */
export function waDigits(phone: string | null | undefined) {
  const d = String(phone ?? "").replace(/[٠-٩]/g, (x) => String(x.charCodeAt(0) - 0x660)).replace(/\D/g, "").replace(/^00/, "").replace(/^0(?=1\d{9}$)/, "20");
  return d.length > 9 && !d.startsWith("0") ? d : "";
}
export const waLink = (phone: string | null | undefined, text = "") => `https://wa.me/${waDigits(phone)}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
