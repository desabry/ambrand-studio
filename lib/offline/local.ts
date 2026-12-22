/** The tables that keep working without a connection, and the few queries the dashboard asks of them. */
export const TABLES = ["clients", "client_projects", "documents", "document_payments", "leads", "project_tasks", "expenses", "document_messages", "contracts"] as const;
export type Table = (typeof TABLES)[number];
export const isTable = (s: string): s is Table => (TABLES as readonly string[]).includes(s);

export type Row = Record<string, unknown> & { id: string };
export type Mirror = Record<Table, Row[]>;
export type FieldChange = { field: string; base: unknown; value: unknown };
export type Change = { key: string; entity: Table; id: string; label: string; at: string; error?: string } & (
  | { op: "insert"; row: Row }
  | { op: "update"; fields: FieldChange[] }
  | { op: "delete" }
);

export const same = (a: unknown, b: unknown): boolean => {
  if (a === b || (a == null && b == null)) return true;
  if (typeof a !== "object" || typeof b !== "object" || !a || !b || Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a), kb = Object.keys(b);
  return ka.length === kb.length && ka.every((k) => k in b && same((a as Row)[k], (b as Row)[k]));
};

export const labelOf = (t: Table, r: Row) => String((t === "documents" ? r.number || r.client_name : t === "document_payments" ? r.number : t === "contracts" ? r.number || r.party_name : r.title ?? r.name) ?? "");

const DOC_CONTENT = ["lang", "issue_date", "client_name", "currency", "total"];
/** Splits a saved row into the fields the database compares one by one (see sync_view in stage 21). */
export function fieldsOf(t: Table, r: Row): Record<string, unknown> {
  if (t !== "documents") return r;
  const { paid: _paid, ...data } = (r.data ?? {}) as Record<string, unknown>;
  return { status: r.status, until_date: r.until_date, paid: Number(r.paid ?? 0), content: { ...Object.fromEntries(DOC_CONTENT.map((k) => [k, k === "total" ? Number(r[k]) : r[k]])), data } };
}
// The order matters: a new total first, then the status, then the amount received.
const DOC_ORDER = ["content", "status", "paid", "until_date"];

export function diff(t: Table, before: Row, after: Row): FieldChange[] {
  const a = fieldsOf(t, before), b = fieldsOf(t, after);
  return (t === "documents" ? DOC_ORDER : Object.keys(b)).filter((k) => !same(a[k], b[k])).map((field) => ({ field, base: a[field] ?? null, value: b[field] ?? null }));
}

/** Adds a change to the waiting list, folding it into an earlier one for the same record. */
export function enqueue(list: Change[], c: Change): Change[] {
  const prev = list.find((x) => x.entity === c.entity && x.id === c.id);
  if (!prev) return c.op === "update" && !c.fields.length ? list : [...list, c];
  const rest = list.filter((x) => x !== prev);
  if (c.op === "delete") return prev.op === "insert" ? rest : [...rest, c];
  if (c.op === "insert" || prev.op === "delete") return [...rest, c];
  if (prev.op === "insert") return list; // the caller replaces the row
  const fields = prev.fields.map((f) => ({ ...f }));
  for (const f of c.fields) {
    const was = fields.find((x) => x.field === f.field);
    if (was) was.value = f.value; else fields.push(f);
  }
  const kept = fields.filter((f) => !same(f.base, f.value));
  if (c.entity === "documents") kept.sort((x, y) => DOC_ORDER.indexOf(x.field) - DOC_ORDER.indexOf(y.field));
  return kept.length ? list.map((x) => (x === prev ? { ...prev, label: c.label, at: c.at, error: undefined, fields: kept } : x)) : rest;
}

const NEW_ROW: Record<Table, Record<string, unknown>> = {
  clients: { contact: null, phone: null, phone2: null, email: null, address: null, activity: null, tax_number: null, notes: null },
  client_projects: { number: "", client_id: null, stage: "waiting", progress: 0, due_date: null, team: [], files_url: null, notes: null, quotation_id: null, revisions_included: 2 },
  documents: { number: "", quotation_id: null, client_id: null, paid: 0 },
  document_payments: { number: "", method: null, note: null },
  leads: { contact: null, phone: null, email: null, source: "other", need: null, value: 0, currency: "EGP", stage: "new", follow_on: null, lost_reason: null, notes: null, client_id: null, message_id: null },
  project_tasks: { kind: "task", member_id: null, due_date: null, done: false },
  expenses: { currency: "EGP", category: "other", method: null, project_id: null, note: null },
  document_messages: {},
  contracts: { number: "", status: "draft", start_date: null, end_date: null, amount: 0, currency: "EGP", client_id: null, data: {} },
};
export const newRow = (t: Table, body: Record<string, unknown>): Row => ({ ...NEW_ROW[t], created_at: new Date().toISOString(), ...body }) as unknown as Row;

const cents = (n: unknown) => Math.round(Number(n ?? 0) * 100);
/** A payment added (or taken away, below zero) changes its invoice the way the database does: see document_payments_total in stage 22. */
export function applyPayment(d: Row, amount: number): Row {
  const paid = (cents(d.paid) + cents(amount)) / 100, total = Number(d.total);
  const status = paid >= total && total > 0 && (d.status === "draft" || d.status === "sent") ? "paid" : paid < total && d.status === "paid" ? "sent" : paid > 0 && d.status === "draft" ? "sent" : d.status;
  return { ...d, paid, status, data: { ...(d.data as object), paid: paid ? String(paid) : "" } };
}
export const overpaid = (d: Row, amount: number) => cents(d.paid) + cents(amount) > cents(d.total);

const lower = (s: unknown) => String(s ?? "").trim().toLowerCase();
/** The database links documents to clients by name; the same here for clients already on this device. */
export function linkClient(m: Mirror, r: Row) {
  r.client_id = m.clients.find((c) => lower(c.name) === lower(r.client_name))?.id ?? null;
}
export const nameTaken = (m: Mirror, r: Row) => m.clients.some((c) => c.id !== r.id && lower(c.name) === lower(r.name));

/** Answers a PostgREST query string: equality filters, order and paging are all the dashboard uses. */
export function query(rows: Row[], params: URLSearchParams): Row[] {
  let out = [...rows];
  params.forEach((v, k) => {
    if (["select", "order", "limit", "offset", "columns"].includes(k)) return;
    if (!v.startsWith("eq.")) throw new Error(`Unsupported filter ${k}`);
    out = out.filter((r) => String(r[k]) === v.slice(3));
  });
  const [col, dir] = (params.get("order") ?? "").split(".");
  if (col) out.sort((a, b) => String(a[col] ?? "").localeCompare(String(b[col] ?? "")) * (dir === "desc" ? -1 : 1));
  const from = Number(params.get("offset")), limit = Number(params.get("limit"));
  return out.slice(from, limit ? from + limit : undefined);
}

/** What happens to other records when one is deleted, as the database does it: some go with it, the rest let go of it. */
export const LINKS: { from: Table; field: string; to: Table; goes?: true }[] = [
  { from: "documents", field: "client_id", to: "clients" },
  { from: "client_projects", field: "client_id", to: "clients" },
  { from: "leads", field: "client_id", to: "clients" },
  { from: "contracts", field: "client_id", to: "clients" },
  { from: "documents", field: "quotation_id", to: "documents" },
  { from: "client_projects", field: "quotation_id", to: "documents" },
  { from: "document_payments", field: "document_id", to: "documents", goes: true },
  { from: "document_messages", field: "document_id", to: "documents", goes: true },
  { from: "project_tasks", field: "project_id", to: "client_projects", goes: true },
  { from: "expenses", field: "project_id", to: "client_projects" },
];
/** Applies LINKS here and to the changes still waiting, which would otherwise point at a record that is gone. */
export function unlink(m: Mirror, waiting: Change[], table: Table, id: string): Change[] {
  for (const l of LINKS.filter((x) => x.to === table)) {
    const gone = new Set(l.goes ? m[l.from].filter((r) => r[l.field] === id).map((r) => r.id) : []);
    m[l.from] = l.goes ? m[l.from].filter((r) => r[l.field] !== id) : m[l.from].map((r) => (r[l.field] === id ? { ...r, [l.field]: null } : r));
    waiting = waiting.flatMap((c): Change[] => {
      if (c.entity !== l.from) return [c];
      if (gone.has(c.id)) return [];
      if (c.op === "insert" && c.row[l.field] === id) return [{ ...c, row: { ...c.row, [l.field]: null } }];
      if (c.op !== "update") return [c];
      const fields = c.fields.map((f) => (f.field === l.field && f.value === id ? { ...f, value: null } : f)).filter((f) => !same(f.base, f.value));
      return fields.length ? [{ ...c, fields }] : [];
    });
  }
  return waiting;
}

type Doc = Row & { kind: string; status: string; currency: string; total: number; paid: number; client_id: string | null; client_name: string; issue_date: string; until_date: string; number: string };
const sum = (xs: Doc[], f: (d: Doc) => number) => Math.round(xs.reduce((s, x) => s + f(x), 0) * 100) / 100;
const sold = (d: Doc) => d.kind === "invoice" && (d.status === "sent" || d.status === "paid");

/** Same as the client_totals view. */
export function clientTotals(m: Mirror) {
  const groups = new Map<string, Doc[]>();
  for (const d of m.documents as Doc[]) if (d.client_id) groups.set(d.client_id + d.currency, [...(groups.get(d.client_id + d.currency) ?? []), d]);
  return [...groups.values()].map((ds) => {
    const inv = ds.filter(sold);
    return { client_id: ds[0].client_id, currency: ds[0].currency, sales: sum(inv, (d) => d.total), collected: sum(inv, (d) => d.paid), invoices: inv.length, quotations: ds.filter((d) => d.kind === "quotation").length };
  });
}

/** Same as the finance_overview function. */
export function financeOverview(m: Mirror, today: string) {
  const docs = m.documents as Doc[];
  const inv = docs.filter(sold);
  const [y, mo] = today.split("-").map(Number);
  const months = [5, 4, 3, 2, 1, 0].map((i) => new Date(Date.UTC(y, mo - 1 - i, 1)).toISOString().slice(0, 7));
  const byCur = new Map<string, Doc[]>();
  for (const d of inv) byCur.set(d.currency, [...(byCur.get(d.currency) ?? []), d]);
  const days = (a: string, b: string) => Math.round((Date.parse(a) - Date.parse(b)) / 864e5);
  const isLate = (d: Doc) => d.status === "sent" && d.until_date < today;
  return {
    year: y,
    currencies: [...byCur.entries()].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0])).map(([currency, ds]) => {
      const year = ds.filter((d) => d.issue_date.startsWith(String(y))), due = ds.filter((d) => d.status === "sent"), late = ds.filter(isLate);
      return {
        currency, sales: sum(year, (d) => d.total), collected: sum(year, (d) => d.paid), due: sum(due, (d) => d.total - d.paid), due_count: due.length,
        late: sum(late, (d) => d.total - d.paid), late_count: late.length,
        months: months.map((k) => { const x = ds.filter((d) => d.issue_date.startsWith(k)); return { month: `${k}-01`, sales: sum(x, (d) => d.total), collected: sum(x, (d) => d.paid) }; }),
      };
    }),
    late: inv.filter(isLate).sort((a, b) => a.until_date.localeCompare(b.until_date)).slice(0, 5)
      .map((d) => ({ id: d.id, number: d.number, client_name: d.client_name, currency: d.currency, due: d.total - d.paid, days: days(today, d.until_date) })),
    quotes_waiting: docs.filter((d) => d.kind === "quotation" && d.status === "sent" && d.until_date >= today).length,
  };
}
