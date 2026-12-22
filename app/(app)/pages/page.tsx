"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { RotateCcw } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/components/admin/auth";
import { useI18n } from "@/components/admin/i18n";
import { Shell } from "@/components/admin/Shell";
import { Button, Card, inputCls, SearchBox, Segmented, useToast } from "@/components/admin/ui";
import { SITE_TEXTS } from "@/lib/siteTexts";

type Pair = { en: string; ar: string };
const GROUPS = Array.from(new Set(SITE_TEXTS.map((s) => s.group)));
const DEFAULTS: Record<string, Pair> = Object.fromEntries(SITE_TEXTS.map((s) => [s.key, { en: s.en, ar: s.ar }]));

const eq = (a: Pair, b: Pair) => a.en === b.en && a.ar === b.ar;
function rowsFor(len: number) { return Math.min(8, Math.max(1, Math.ceil(len / 60))); }

export default function PagesEditor() {
  const { t } = useI18n();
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
    const cur: Record<string, Pair> = Object.fromEntries(SITE_TEXTS.map((s) => [s.key, { ...DEFAULTS[s.key] }]));
    (data || []).forEach((r: { key: string; en: string | null; ar: string | null }) => {
      if (!cur[r.key]) return;
      if (r.en) cur[r.key].en = r.en;
      if (r.ar) cur[r.key].ar = r.ar;
    });
    setSaved(cur); setVals(JSON.parse(JSON.stringify(cur)));
  }, [supabase]);
  useEffect(() => { if (isOwner) load(); }, [isOwner, load]);

  const dirtyKeys = useMemo(() => (saved ? SITE_TEXTS.filter((s) => vals[s.key] && !eq(vals[s.key], saved[s.key])).map((s) => s.key) : []), [vals, saved]);
  useEffect(() => {
    if (!dirtyKeys.length) return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirtyKeys.length]);

  const shown = useMemo(() => {
    const term = q.trim().toLowerCase();
    return SITE_TEXTS.filter((s) => (term ? [s.key, s.en, s.ar].some((v) => v.toLowerCase().includes(term)) : s.group === group));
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
    toast("ok", t("Texts saved: {n}. The site shows them on the next page load.", { n: dirtyKeys.length }));
  }

  if (profile && !isOwner) {
    return <Shell title={t("Pages")}><Card><p className="text-[15px] text-muted">{t("Editing site texts is open to the studio owner only.")}</p></Card></Shell>;
  }

  return (
    <Shell title={t("Pages")}>
      <div className="mx-auto grid min-w-0 max-w-[1100px] grid-cols-[minmax(0,1fr)] gap-5">
        <p className="max-w-2xl text-[14px] text-muted">{t("Change the words on your public pages, in English and Arabic. Clear a box or press the reset arrow to go back to the original text. Project cards and gallery images are edited under Projects.")}</p>
        <div className="flex min-w-0 flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <Segmented label={t("Page")} value={q ? "" : group} onChange={(g) => { setQ(""); setGroup(g); }} options={GROUPS.map((g) => ({ value: g, label: t(g), count: SITE_TEXTS.filter((s) => s.group === g).length }))} />
          <SearchBox className="md:w-72" label={t("Search texts")} placeholder={t("Search all texts")} value={q} onChange={setQ} />
        </div>

        {error && <p role="alert" className="rounded-xl bg-accent-soft px-4 py-3 text-[14px] text-accent">{t(error)}</p>}
        {!saved ? (
          <div className="grid gap-3">{[0, 1, 2].map((i) => <div key={i} className="h-28 animate-pulse rounded-3xl bg-panel" />)}</div>
        ) : (
          <ul className="grid gap-3">
            {shown.map((s) => {
              const v = vals[s.key]; if (!v) return null;
              const d = DEFAULTS[s.key];
              const edited = !eq(v, d);
              return (
                <li key={s.key} className="min-w-0 rounded-3xl border border-line bg-panel p-4 sm:p-5">
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <span className="flex min-w-0 items-center gap-2">
                      <code dir="ltr" className="truncate rounded-md bg-panel-2 px-2 py-0.5 text-[12px] text-muted">{s.key}</code>
                      {q && <span className="truncate text-[12px] text-faint">{t(s.group)}</span>}
                      {edited && <span className="shrink-0 rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-semibold text-accent dark:text-[#F0454B]">{t("Changed")}</span>}
                    </span>
                    {edited && <button type="button" onClick={() => setVals((x) => ({ ...x, [s.key]: { ...d } }))} className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2 text-[13px] font-medium text-muted hover:bg-panel-2 hover:text-ink" title={t("Back to the original text")}><RotateCcw size={14} />{t("Reset")}</button>}
                  </div>
                  <div className="grid gap-3 md:grid-cols-2">
                    <label className="grid gap-1.5"><span className="text-[12px] font-medium text-muted">{t("English")}</span>
                      <textarea dir="ltr" value={v.en} rows={rowsFor(Math.max(v.en.length, d.en.length))} onChange={(e) => set(s.key, "en", e.target.value)} className={inputCls + " field-sizing-content min-h-11 resize-y py-2.5 leading-relaxed"} />
                    </label>
                    <label className="grid gap-1.5"><span className="text-[12px] font-medium text-muted">{t("Arabic")}</span>
                      <textarea value={v.ar} dir="rtl" rows={rowsFor(Math.max(v.ar.length, d.ar.length))} onChange={(e) => set(s.key, "ar", e.target.value)} className={inputCls + " field-sizing-content min-h-11 resize-y py-2.5 leading-relaxed"} />
                    </label>
                  </div>
                  {s.html && <p className="mt-2 text-[13px] text-muted">{t("This text uses formatting tags such as {tag}. Keep them in place.", { tag: "<strong>" })}</p>}
                </li>
              );
            })}
            {shown.length === 0 && <li className="rounded-3xl border border-line bg-panel px-6 py-10 text-center text-[14px] text-muted">{t("No texts match.")}</li>}
          </ul>
        )}

        <div className="sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 -mx-4 border-t border-line bg-bg/90 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6 lg:bottom-0 lg:-mx-8 lg:px-8">
          <div className="flex items-center justify-end gap-2">
            <span className="me-auto text-[13px] text-muted" role="status">{saving ? t("Saving…") : dirtyKeys.length ? t("Unsaved changes: {n}", { n: dirtyKeys.length }) : t("All changes saved")}</span>
            <Button variant="ghost" disabled={!dirtyKeys.length || saving} onClick={() => saved && setVals(JSON.parse(JSON.stringify(saved)))}>{t("Discard")}</Button>
            <Button variant="primary" disabled={!dirtyKeys.length || saving} onClick={save}>{t("Save changes")}</Button>
          </div>
        </div>
      </div>
    </Shell>
  );
}
