"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { RotateCcw, Search } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/components/admin/auth";
import { Shell } from "@/components/admin/Shell";
import { Button, Card, inputCls, useToast } from "@/components/admin/ui";
import { SITE_TEXTS } from "@/lib/siteTexts";

type Pair = { en: string; ar: string };
const GROUPS = Array.from(new Set(SITE_TEXTS.map((t) => t.group)));
const DEFAULTS: Record<string, Pair> = Object.fromEntries(SITE_TEXTS.map((t) => [t.key, { en: t.en, ar: t.ar }]));

const eq = (a: Pair, b: Pair) => a.en === b.en && a.ar === b.ar;
function rowsFor(len: number) { return Math.min(8, Math.max(1, Math.ceil(len / 60))); }

export default function PagesEditor() {
  const supabase = createClient();
  const toast = useToast();
  const { profile } = useAuth();
  const isOwner = profile?.role === "owner";
  const [group, setGroup] = useState<string>(GROUPS.includes("Home") ? "Home" : GROUPS[0]);
  const [q, setQ] = useState("");
  const [saved, setSaved] = useState<Record<string, Pair> | null>(null); // what the site currently shows
  const [vals, setVals] = useState<Record<string, Pair>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const { data, error } = await supabase.from("site_content").select("key,en,ar");
    if (error) {
      setError(error.message.includes("site_content") ? "The site texts table isn't set up yet. The latest database update still needs to be applied." : error.message);
      setSaved({}); return;
    }
    const cur: Record<string, Pair> = Object.fromEntries(SITE_TEXTS.map((t) => [t.key, { ...DEFAULTS[t.key] }]));
    (data || []).forEach((r: { key: string; en: string | null; ar: string | null }) => {
      if (!cur[r.key]) return;
      if (r.en) cur[r.key].en = r.en;
      if (r.ar) cur[r.key].ar = r.ar;
    });
    setSaved(cur); setVals(JSON.parse(JSON.stringify(cur)));
  }, [supabase]);
  useEffect(() => { if (isOwner) load(); }, [isOwner, load]);

  const dirtyKeys = useMemo(() => (saved ? SITE_TEXTS.filter((t) => vals[t.key] && !eq(vals[t.key], saved[t.key])).map((t) => t.key) : []), [vals, saved]);
  useEffect(() => {
    if (!dirtyKeys.length) return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirtyKeys.length]);

  const shown = useMemo(() => {
    const term = q.trim().toLowerCase();
    return SITE_TEXTS.filter((t) => (term ? [t.key, t.en, t.ar].some((v) => v.toLowerCase().includes(term)) : t.group === group));
  }, [group, q]);

  const set = (key: string, lang: "en" | "ar", v: string) => setVals((x) => ({ ...x, [key]: { ...x[key], [lang]: v } }));

  async function save() {
    if (!saved) return;
    setSaving(true);
    const upserts: { key: string; en: string | null; ar: string | null }[] = [];
    const removals: string[] = [];
    for (const key of dirtyKeys) {
      const v = vals[key]; const d = DEFAULTS[key];
      const en = v.en.trim() === d.en ? null : v.en.trim() || null;
      const ar = v.ar.trim() === d.ar ? null : v.ar.trim() || null;
      if (!en && !ar) removals.push(key); else upserts.push({ key, en, ar });
    }
    let err = "";
    if (upserts.length) { const r = await supabase.from("site_content").upsert(upserts, { onConflict: "key" }); if (r.error) err = r.error.message; }
    if (!err && removals.length) { const r = await supabase.from("site_content").delete().in("key", removals); if (r.error) err = r.error.message; }
    setSaving(false);
    if (err) { toast("error", err); return; }
    setSaved(JSON.parse(JSON.stringify(vals)));
    toast("ok", `${dirtyKeys.length} text${dirtyKeys.length === 1 ? "" : "s"} saved. The site shows them on the next page load.`);
  }

  if (profile && !isOwner) {
    return <Shell title="Pages"><Card><p className="text-[15px] text-muted">Editing site texts is open to the studio owner only.</p></Card></Shell>;
  }

  return (
    <Shell title="Pages">
      <div className="mx-auto grid min-w-0 max-w-[1100px] grid-cols-[minmax(0,1fr)] gap-5">
        <p className="max-w-2xl text-[14px] text-muted">Change the words on your public pages, in English and Arabic. Clear a box or press the reset arrow to go back to the original text. Project cards and gallery images are edited under Projects.</p>
        <div className="flex min-w-0 flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div role="tablist" aria-label="Page" className="flex min-w-0 max-w-full gap-1 overflow-x-auto rounded-xl border border-line bg-panel p-1">
            {GROUPS.map((g) => (
              <button key={g} role="tab" type="button" aria-selected={!q && group === g} onClick={() => { setQ(""); setGroup(g); }}
                className={"h-8 shrink-0 whitespace-nowrap rounded-lg px-3 text-[13px] font-medium transition-colors " + (!q && group === g ? "bg-ink text-bg" : "text-muted hover:text-ink")}>
                {g} <span className="ms-1 opacity-60">{SITE_TEXTS.filter((t) => t.group === g).length}</span>
              </button>
            ))}
          </div>
          <label className="relative md:w-72">
            <span className="sr-only">Search texts</span>
            <Search size={16} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-faint" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search all texts" className={inputCls + " h-10 ps-9"} />
          </label>
        </div>

        {error && <p role="alert" className="rounded-xl bg-accent-soft px-4 py-3 text-[14px] text-accent">{error}</p>}
        {!saved ? (
          <div className="grid gap-3">{[0, 1, 2].map((i) => <div key={i} className="h-28 animate-pulse rounded-3xl bg-panel" />)}</div>
        ) : (
          <ul className="grid gap-3">
            {shown.map((t) => {
              const v = vals[t.key]; if (!v) return null;
              const d = DEFAULTS[t.key];
              const edited = !eq(v, d);
              return (
                <li key={t.key} className="min-w-0 rounded-3xl border border-line bg-panel p-4 sm:p-5">
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <span className="flex min-w-0 items-center gap-2">
                      <code className="truncate rounded-md bg-panel-2 px-2 py-0.5 text-[12px] text-muted">{t.key}</code>
                      {q && <span className="truncate text-[12px] text-faint">{t.group}</span>}
                      {edited && <span className="shrink-0 rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-semibold text-accent dark:text-[#F0454B]">Changed</span>}
                    </span>
                    {edited && <button type="button" onClick={() => setVals((x) => ({ ...x, [t.key]: { ...d } }))} className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2 text-[13px] font-medium text-muted hover:bg-panel-2 hover:text-ink" title="Back to the original text"><RotateCcw size={14} /> Reset</button>}
                  </div>
                  <div className="grid gap-3 md:grid-cols-2">
                    <label className="grid gap-1.5"><span className="text-[12px] font-medium text-muted">English</span>
                      <textarea value={v.en} rows={rowsFor(Math.max(v.en.length, d.en.length))} onChange={(e) => set(t.key, "en", e.target.value)} className={inputCls + " resize-y py-2.5 leading-relaxed"} />
                    </label>
                    <label className="grid gap-1.5" dir="rtl"><span className="text-[12px] font-medium text-muted">العربية</span>
                      <textarea value={v.ar} dir="rtl" rows={rowsFor(Math.max(v.ar.length, d.ar.length))} onChange={(e) => set(t.key, "ar", e.target.value)} className={inputCls + " resize-y py-2.5 leading-relaxed"} />
                    </label>
                  </div>
                  {t.html && <p className="mt-2 text-[12px] text-faint">This text uses formatting tags such as &lt;strong&gt;. Keep them in place.</p>}
                </li>
              );
            })}
            {shown.length === 0 && <li className="rounded-3xl border border-line bg-panel px-6 py-10 text-center text-[14px] text-muted">No texts match.</li>}
          </ul>
        )}

        <div className="sticky bottom-0 z-20 -mx-4 border-t border-line bg-bg/90 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
          <div className="flex items-center justify-end gap-2">
            <span className="me-auto text-[13px] text-muted" role="status">{saving ? "Saving…" : dirtyKeys.length ? `${dirtyKeys.length} unsaved change${dirtyKeys.length === 1 ? "" : "s"}` : "All changes saved"}</span>
            <Button variant="ghost" disabled={!dirtyKeys.length || saving} onClick={() => saved && setVals(JSON.parse(JSON.stringify(saved)))}>Discard</Button>
            <Button variant="primary" disabled={!dirtyKeys.length || saving} onClick={save}>Save changes</Button>
          </div>
        </div>
      </div>
    </Shell>
  );
}
