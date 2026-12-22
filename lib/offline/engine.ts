"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { tr } from "@/lib/adminAr";
import { exclusive, get, put, savedSession, wipe } from "./store";
import {
  applyPayment, clientTotals, diff, enqueue, financeOverview, isTable, labelOf, linkClient, nameTaken, newRow, overpaid, query, TABLES,
  type Change, type Mirror, type Row, type Table,
} from "./local";

/* ---------- State the screens show ---------- */
export type NetState = { online: boolean; waiting: Change[]; syncing: boolean; savedAt: string | null };
let state: NetState = { online: true, waiting: [], syncing: false, savedAt: null };
const listeners = new Set<() => void>();
const set = (next: Partial<NetState>) => { state = { ...state, ...next }; listeners.forEach((f) => f()); };
const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
const SERVER: NetState = state;
export const useNet = () => useSyncExternalStore(subscribe, () => state, () => SERVER);

export const SYNCED = "ambrand:synced";
/** Runs when fresh data has arrived, so a list on screen can load again. */
export function useSynced(f: () => void) {
  const ref = useRef(f);
  useEffect(() => { ref.current = f; });
  useEffect(() => {
    const h = () => ref.current();
    window.addEventListener(SYNCED, h);
    return () => window.removeEventListener(SYNCED, h);
  }, []);
}

/* ---------- Network ---------- */
const TIMEOUT = 8000;
const RETRY_MS = 15000;
let failedAt = 0;
let client: SupabaseClient | null = null;
let baseUrl = "";
export const attach = (c: SupabaseClient, url: string) => { client = c; baseUrl = url; };

const lost = () => { failedAt = Date.now(); if (state.online) set({ online: false }); };
const back = () => { failedAt = 0; if (!state.online) { set({ online: true }); void sync(); } };
const maybeOnline = () => navigator.onLine && (state.online || Date.now() - failedAt > RETRY_MS);

const expired = (h: Headers) => {
  try { return JSON.parse(atob(h.get("Authorization")!.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).exp * 1000 < Date.now(); } catch { return false; }
};

/** The response, or null when there is no connection. A busy or blocked host counts as no connection. */
async function reach(url: string, init: RequestInit, force = false): Promise<Response | null> {
  if (!force && !maybeOnline()) { if (!navigator.onLine) lost(); return null; }
  try {
    const timer = AbortSignal.timeout(TIMEOUT);
    let r = await fetch(url, { ...init, signal: init.signal ? AbortSignal.any([init.signal, timer]) : timer });
    // The sign-in was stretched while offline (see offlineFetch), so the real token may have run out.
    if (r.status === 401 && client && expired(new Headers(init.headers))) {
      const { data } = await client.auth.refreshSession();
      if (data.session) {
        const h = new Headers(init.headers);
        h.set("Authorization", `Bearer ${data.session.access_token}`);
        r = await fetch(url, { ...init, headers: h, signal: AbortSignal.timeout(TIMEOUT) });
      }
    }
    if ([502, 503, 504, 520, 521, 522, 523, 524].includes(r.status)) { lost(); return null; }
    back();
    return r;
  } catch (e) {
    if (init.signal?.aborted) throw e;
    lost();
    return null;
  }
}

/* ---------- Data on this device ---------- */
const readMirror = () => get<Mirror>("mirror");
const readWaiting = async () => (await get<Change[]>("waiting")) ?? [];
const hasWaiting = async () => (await readWaiting().catch(() => [])).some((c) => !c.error);
const saveWaiting = async (w: Change[]) => { await put("waiting", w); set({ waiting: w }); };

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(status === 204 ? null : JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...headers } });
const failure = (message: string, status = 503, code = "offline") => json({ message, code, details: null, hint: null }, status);
const needsNet = () => failure(tr("This needs an internet connection. Try again when you are back online."));

function answer(rows: Row[], headers: Headers) {
  if (!(headers.get("accept") ?? "").includes("vnd.pgrst.object")) return json(rows, 200, { "Content-Range": `0-${Math.max(rows.length - 1, 0)}/${rows.length}` });
  return rows.length === 1 ? json(rows[0]) : failure("No rows", 406, "PGRST116");
}

async function localRead(name: string, params: URLSearchParams, headers: Headers) {
  const m = await readMirror().catch(() => undefined);
  if (!m) return needsNet();
  if (name === "client_totals") return json(clientTotals(m));
  if (!isTable(name)) return needsNet();
  const pending = new Set((await readWaiting()).map((c) => c.id));
  return answer(query(m[name], params).map((r) => (pending.has(r.id) ? { ...r, _pending: true } : r)), headers);
}

const localWrite = (table: Table, method: string, params: URLSearchParams, body: Record<string, unknown> | null, headers: Headers) =>
  exclusive("data", async () => {
    const m = await readMirror();
    if (!m) return needsNet();
    let waiting = await readWaiting();
    const at = new Date().toISOString();
    const rows = m[table];
    // An invoice that changed through a payment: here, and in the waiting list when it was written offline too.
    const payInvoice = (docId: unknown, amount: number) => {
      m.documents = m.documents.map((d) => (d.id === docId ? applyPayment(d, amount) : d));
      waiting = waiting.map((c) => (c.op === "insert" && c.entity === "documents" && c.id === docId ? { ...c, row: applyPayment(c.row, amount) } : c));
    };
    if (method === "POST" && body) {
      const row = newRow(table, body);
      if (table === "document_payments") {
        const invoice = m.documents.find((d) => d.id === row.document_id);
        if (!invoice || invoice.status === "cancelled") return failure("invalid", 400, "P0001");
        if (overpaid(invoice, Number(row.amount))) return failure("paid_over", 400, "P0001");
        payInvoice(invoice.id, Number(row.amount));
        const label = `${labelOf("documents", invoice)}: ${Number(row.amount).toLocaleString("en-US", { minimumFractionDigits: 2 })}`;
        m.document_payments = [row, ...rows.filter((r) => r.id !== row.id)];
        waiting = enqueue(waiting, { key: crypto.randomUUID(), op: "insert", entity: table, id: row.id, label, at, row });
        await put("mirror", m); await saveWaiting(waiting);
        return answer([{ ...row, _pending: true }], headers);
      }
      if (table === "documents" && !row.client_id) linkClient(m, row);
      if (table === "clients" && nameTaken(m, row)) return failure("duplicate key", 409, "23505");
      m[table] = [row, ...rows.filter((r) => r.id !== row.id)];
      waiting = enqueue(waiting, { key: crypto.randomUUID(), op: "insert", entity: table, id: row.id, label: labelOf(table, row), at, row });
      await put("mirror", m); await saveWaiting(waiting);
      return answer([{ ...row, _pending: true }], headers);
    }
    const id = params.get("id")?.replace(/^eq\./, "");
    const before = rows.find((r) => r.id === id);
    if (!id || !before) return answer([], headers);
    if (method === "DELETE") {
      m[table] = rows.filter((r) => r.id !== id);
      if (table === "clients") for (const t of ["documents", "client_projects"] as const) m[t] = m[t].map((r) => (r.client_id === id ? { ...r, client_id: null } : r));
      if (table === "document_payments") payInvoice(before.document_id, -Number(before.amount));
      if (table === "documents") {
        m.document_payments = m.document_payments.filter((p) => p.document_id !== id);
        waiting = waiting.filter((c) => !(c.op === "insert" && c.entity === "document_payments" && c.row.document_id === id));
      }
      waiting = enqueue(waiting, { key: crypto.randomUUID(), op: "delete", entity: table, id, label: labelOf(table, before), at });
      await put("mirror", m); await saveWaiting(waiting);
      return json(null, 204);
    }
    const after = { ...before, ...body } as Row;
    if (table === "clients" && nameTaken(m, after)) return failure("duplicate key", 409, "23505");
    if (table === "documents" && after.client_name !== before.client_name) linkClient(m, after);
    m[table] = rows.map((r) => (r.id === id ? after : r));
    waiting = waiting.map((c) => (c.op === "insert" && c.entity === table && c.id === id ? { ...c, row: after, label: labelOf(table, after), at, error: undefined } : c));
    waiting = enqueue(waiting, { key: crypto.randomUUID(), op: "update", entity: table, id, label: labelOf(table, after), at, fields: diff(table, before, after) });
    await put("mirror", m); await saveWaiting(waiting);
    return answer([{ ...after, _pending: true }], headers);
  });

/* ---------- Bringing the device and the database together ---------- */
type Sent = { n: number; op: Change["op"]; entity: Table; id: string; at: string; field?: string; base?: unknown; value?: unknown; row?: Row };
/** Within one send: new records, then new totals, then payments (which must fit the total), then the other edits, deletions last. */
const step = (c: Sent) => (c.op === "delete" ? 4 : c.op === "update" ? (c.field === "content" ? 1 : 3) : c.entity === "document_payments" ? 2 : 0);
type Result = { n: number; status: "ok" | "conflict" | "error"; code?: string; existing?: string };

/** Sends what is waiting. True when nothing is left to send. Changes the database refuses stay, with the reason. */
const flush = () => exclusive("flush", async () => {
  const waiting = (await readWaiting()).filter((c) => !c.error);
  if (!waiting.length || !client) return true;
  // New clients first: other records point at them. New records go before edits, deletions last.
  const rank = (c: Change) => (c.op === "insert" ? (c.entity === "clients" ? 0 : 1) : c.op === "update" ? 2 : 3);
  const order = [...waiting].sort((a, b) => rank(a) - rank(b) || a.at.localeCompare(b.at));
  const send = async (list: Change[]) => {
    // Payments waiting on their own: a new invoice goes up without them, or they would count twice.
    const queued = (docId: string) => waiting.reduce((s, c) => (c.op === "insert" && c.entity === "document_payments" && c.row.document_id === docId ? s + Number(c.row.amount) : s), 0);
    const rowOf = (c: Change & { op: "insert" }) => (c.entity === "documents" && queued(c.id) ? { ...c.row, paid: Math.round((Number(c.row.paid) - queued(c.id)) * 100) / 100 } : c.row);
    const flat = list.flatMap((c, n): Sent[] => c.op === "update" ? c.fields.map((f) => ({ n, op: c.op, entity: c.entity, id: c.id, at: c.at, ...f })) : [{ n, op: c.op, entity: c.entity, id: c.id, at: c.at, ...(c.op === "insert" ? { row: rowOf(c) } : {}) }])
      .sort((a, b) => step(a) - step(b));
    const { data, error } = await client!.rpc("device_sync", { p_changes: flat });
    if (error) throw new Error(error.message);
    return data as Result[];
  };
  const done = new Map<string, string | null>(); // change key -> reason it was refused
  const renamed = new Map<string, string>();     // a client that already existed under this name
  const point = (v: unknown) => renamed.get(String(v)) ?? v;
  const repoint = (c: Change): Change =>
    c.op === "insert" && c.row.client_id ? { ...c, row: { ...c.row, client_id: point(c.row.client_id) } }
      : c.op === "update" ? { ...c, fields: c.fields.map((f) => (f.field === "client_id" ? { ...f, value: point(f.value) } : f)) } : c;
  const settle = (list: Change[], results: Result[]) => {
    list.forEach((c, n) => {
      const mine = results.filter((r) => r.n === n);
      const bad = mine.find((r) => r.status === "error");
      if (bad?.code === "duplicate" && bad.existing && c.op === "insert") { renamed.set(c.id, bad.existing); done.set(c.key, null); }
      else if (bad?.code === "gone") done.set(c.key, null);
      else done.set(c.key, bad ? bad.code ?? "invalid" : null);
    });
  };
  try {
    const first = order.filter((c) => rank(c) === 0);
    if (first.length) settle(first, await send(first));
    const rest = order.filter((c) => rank(c) > 0).map(repoint);
    if (rest.length) settle(rest, await send(rest));
  } catch { if (!done.size) return false; }
  await exclusive("data", async () => {
    const sent = new Map(waiting.map((c) => [c.key, c]));
    // A record edited again while it was being sent has a newer time: keep that edit.
    await saveWaiting((await readWaiting()).flatMap((c): Change[] => {
      if (!done.has(c.key)) return [repoint(c)];
      const reason = done.get(c.key);
      if (reason) return [{ ...c, error: reason }];
      const was = sent.get(c.key)!;
      if (was.at === c.at) return [];
      if (c.op === "insert" && was.op === "insert") {
        const fields = diff(c.entity, was.row, c.row).filter((f) => f.field !== "id");
        return fields.length ? [{ key: c.key, op: "update", entity: c.entity, id: c.id, label: c.label, at: c.at, fields }] : [];
      }
      return [c];
    }));
  });
  return !(await readWaiting()).length;
});

/** Marks a request that must come from the database, never from this device. Removed before it is sent. */
const PULL = "x-ambrand-pull";

async function pull() {
  if (!client) return;
  const fresh = {} as Mirror;
  for (const t of TABLES) {
    fresh[t] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await client.from(t).select("*").order("created_at", { ascending: false }).order("id").range(from, from + 999).setHeader(PULL, "1");
      if (error) throw new Error(error.message);
      fresh[t].push(...(data as Row[]));
      if (data.length < 1000) break;
    }
  }
  await exclusive("data", async () => {
    // Something was saved here in the meantime: this copy would hide it. The next round brings a new one.
    if ((await readWaiting()).some((c) => !c.error)) return;
    await put("mirror", fresh);
    const savedAt = new Date().toISOString();
    await put("savedAt", savedAt);
    set({ savedAt });
  });
}

let running: Promise<boolean> | null = null;
/** Sends what is waiting, then takes a fresh copy. False without a connection. */
export function sync(): Promise<boolean> {
  running ??= (async () => {
    set({ syncing: true });
    try {
      if (!navigator.onLine) { lost(); return false; }
      failedAt = 0;
      const had = (await readWaiting()).some((c) => !c.error);
      await flush();
      await pull();
      if (had) window.dispatchEvent(new Event(SYNCED));
      return state.online;
    } catch { return false; } finally { set({ syncing: false }); }
  })();
  // Cleared here, not inside: offline the work above ends before `running` is even set, and would block every later round.
  const mine = running;
  void mine.finally(() => { if (running === mine) running = null; });
  return mine;
}

let soon: ReturnType<typeof setTimeout> | undefined;
const pullSoon = () => { clearTimeout(soon); soon = setTimeout(() => void sync(), 1500); };

/** Drops a change the database refused. The next copy shows the database's own value. */
export async function dropChange(key: string) {
  await exclusive("data", async () => saveWaiting((await readWaiting()).filter((c) => c.key !== key)));
  if (await sync()) window.dispatchEvent(new Event(SYNCED));
}

export async function retryChange(key: string) {
  await exclusive("data", async () => saveWaiting((await readWaiting()).map((c) => (c.key === key ? { ...c, error: undefined } : c))));
  if (await sync()) window.dispatchEvent(new Event(SYNCED));
}

/** Called once someone with access to these tables is signed in. `warm` asks once for the rest a person needs offline, so those answers are kept too. */
export function start(warm: () => Promise<unknown>) {
  (async () => { try { set({ waiting: await readWaiting(), savedAt: (await get<string>("savedAt")) ?? null }); } catch {}
    if (await sync()) await warm().catch(() => {});
  })();
  const on = () => { failedAt = 0; void sync(); };
  const off = () => lost();
  const timer = setInterval(() => { if (document.visibilityState === "visible" && navigator.onLine) void sync(); }, 120000);
  const probe = setInterval(() => { if (!state.online && navigator.onLine) void sync(); }, RETRY_MS);
  window.addEventListener("online", on);
  window.addEventListener("offline", off);
  if (!navigator.onLine) lost();
  // Ask the browser not to clear the saved work when the disk runs low.
  navigator.storage?.persist?.().catch(() => {});
  return () => { clearInterval(timer); clearInterval(probe); window.removeEventListener("online", on); window.removeEventListener("offline", off); };
}

export async function forget() { await wipe().catch(() => {}); set({ waiting: [], savedAt: null }); }

/* ---------- The fetch Supabase uses ---------- */
export async function offlineFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
  const method = (init.method ?? "GET").toUpperCase();
  const headers = new Headers(init.headers);
  const path = url.href.startsWith(baseUrl) ? url.pathname : "";

  if (path === "/auth/v1/token" && url.searchParams.get("grant_type") === "refresh_token") {
    const r = await reach(url.href, init, navigator.onLine);
    if (r) return r;
    // No connection: keep the person signed in on this device. The database still checks the real token later.
    const s = savedSession();
    if (!s?.user) return failure("Failed to fetch");
    return json({ ...s, expires_in: 120, expires_at: undefined });
  }
  if (path === "/auth/v1/logout") return (await reach(url.href, init)) ?? json(null, 204);

  const rest = path.match(/^\/rest\/v1\/(rpc\/)?([\w-]+)$/);
  if (rest) {
    const [, rpc, name] = rest;
    if (!rpc && isTable(name) && method !== "GET" && method !== "HEAD") {
      let body = typeof init.body === "string" ? (JSON.parse(init.body) as Record<string, unknown>) : null;
      // The record's id is chosen here, so sending it twice can't add it twice.
      if (method === "POST" && body && !Array.isArray(body)) {
        body = { id: crypto.randomUUID(), ...body };
        init = { ...init, body: JSON.stringify(body) };
      }
      const queued = await readWaiting().catch(() => []);
      if (queued.some((c) => c.id === (body?.id ?? url.searchParams.get("id")?.slice(3))) || (queued.some((c) => !c.error) && !(maybeOnline() && (await flush())))) {
        const res = await localWrite(name, method, url.searchParams, body, headers);
        if (maybeOnline()) pullSoon();
        return res;
      }
      const r = await reach(url.href, init);
      if (r) { if (r.ok) pullSoon(); return r; }
      return localWrite(name, method, url.searchParams, body, headers);
    }
    if (!rpc && (isTable(name) || name === "client_totals")) {
      if (headers.has(PULL)) {
        headers.delete(PULL);
        return (await reach(url.href, { ...init, headers })) ?? needsNet();
      }
      if (await hasWaiting()) return localRead(name, url.searchParams, headers);
      return (await reach(url.href, init)) ?? localRead(name, url.searchParams, headers);
    }
    if (rpc && name === "device_sync") return (await reach(url.href, init)) ?? needsNet();
    if (rpc && name === "finance_overview") {
      const today = (JSON.parse(String(init.body ?? "{}")) as { p_today?: string }).p_today ?? new Date().toLocaleDateString("en-CA");
      const r = (await hasWaiting()) ? null : await reach(url.href, init);
      if (r) return r;
      const m = await readMirror().catch(() => undefined);
      return m ? json(financeOverview(m, today)) : needsNet();
    }
  }

  // Everything else reads the last answer when there is no connection. Client messages are not kept on the device.
  const reads = (rest && !rest[1] && method === "GET" && rest[2] !== "messages") || (rest?.[1] && rest[2] === "dashboard_overview")
    || path.startsWith("/storage/v1/object/list/stationery") || (method === "GET" && path.includes("/stationery/"));
  if (reads) {
    const key = `cache:${url.pathname}${url.search}|${headers.get("accept") ?? ""}`;
    const r = await reach(url.href, init);
    if (r) {
      if (r.ok) {
        const copy = r.clone();
        void copy.arrayBuffer().then((body) => put(key, { body, type: copy.headers.get("content-type") ?? "" })).catch(() => {});
      }
      return r;
    }
    const kept = await get<{ body: ArrayBuffer; type: string }>(key).catch(() => undefined);
    return kept ? new Response(kept.body, { status: 200, headers: { "Content-Type": kept.type } }) : needsNet();
  }
  if (path && !navigator.onLine) return needsNet();
  return fetch(input, init);
}
