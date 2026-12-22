"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, ChevronDown, ExternalLink, Plus } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { SITE_URL } from "@/lib/site";
import { useI18n } from "./i18n";
import { MESSAGES, OVERVIEW, isActive, navGroups, type NavGroup, type NavItem } from "./nav";

type Latest = { id: string; title: string | null; title_ar: string | null; cover_url: string | null };
// Each page mounts its own menu, so the newest project is asked for once per visit.
let latest: Promise<Latest | null> | null = null;
const getLatest = () => (latest ??= Promise.resolve(createClient().from("projects").select("id,title,title_ar,cover_url").not("cover_url", "is", null).order("created_at", { ascending: false }).limit(1).maybeSingle())
  .then(({ data, error }) => { if (error) latest = null; return (data as Latest) ?? null; }, () => { latest = null; return null; }));

const topCls = (on: boolean, open = false) =>
  "relative flex h-10 items-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 text-[15px] font-semibold transition-colors xl:px-3.5 " +
  (on ? "bg-rail-active text-rail-active-ink" : open ? "bg-rail-hover text-rail-ink" : "text-rail-ink hover:bg-rail-hover");

/** Desktop menu bar: each group opens a panel with link columns and a feature card. */
export function MegaMenu({ designer, unread }: { designer: boolean; unread: number }) {
  const { t } = useI18n();
  const pathname = usePathname();
  const [open, setOpen] = useState<NavGroup["id"] | null>(null);
  const root = useRef<HTMLElement>(null);
  const timer = useRef(0);
  const openedAt = useRef(0);
  const groups = navGroups(designer);

  const show = (id: NavGroup["id"] | null) => { window.clearTimeout(timer.current); if (id !== open) openedAt.current = Date.now(); setOpen(id); };
  const later = (id: NavGroup["id"] | null, ms: number) => { window.clearTimeout(timer.current); timer.current = window.setTimeout(() => show(id), ms); };
  const mouse = (fn: () => void) => (e: React.PointerEvent) => { if (e.pointerType === "mouse") fn(); };

  useEffect(() => () => window.clearTimeout(timer.current), []);
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(null); };
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (document.getElementById("mega-" + open)?.contains(document.activeElement)) document.getElementById("mega-top-" + open)?.focus();
      setOpen(null);
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", outside); document.removeEventListener("keydown", esc); };
  }, [open]);

  const direct = (x: NavItem, badge = 0) => (
    <li key={x.href} onPointerEnter={mouse(() => later(null, 120))}>
      <Link href={x.href} aria-current={isActive(pathname, x.href) ? "page" : undefined} className={topCls(isActive(pathname, x.href))}>
        {t(x.label)}
        {badge > 0 && <span className="grid h-[20px] min-w-[20px] place-items-center rounded-full bg-accent px-1.5 text-[12px] font-bold leading-none text-accent-ink">{badge}<span className="sr-only"> {t("New")}</span></span>}
      </Link>
    </li>
  );

  return (
    <nav
      ref={root} aria-label={t("Dashboard")} className="flex h-full items-center"
      onPointerLeave={mouse(() => later(null, 220))}
      onBlur={(e) => { if (open && e.relatedTarget && !root.current?.contains(e.relatedTarget)) setOpen(null); }}
    >
      <ul className="flex items-center gap-0.5 xl:gap-1">
        {direct(OVERVIEW)}
        {direct(MESSAGES, unread)}
        {groups.map((g) => {
          const items = g.cols.flatMap((c) => c.items);
          if (items.length === 1) return direct(items[0]);
          const on = items.some((x) => isActive(pathname, x.href));
          return (
            <li key={g.id}>
              <button
                type="button" id={"mega-top-" + g.id} aria-expanded={open === g.id} aria-controls={"mega-" + g.id} className={topCls(on, open === g.id)}
                onPointerEnter={mouse(() => later(g.id, open ? 60 : 90))}
                // A click that lands just after hover opened the panel must not close it again.
                onClick={() => { if (open !== g.id) show(g.id); else if (Date.now() - openedAt.current > 400) show(null); }}
                onKeyDown={(e) => {
                  if (e.key !== "ArrowDown") return;
                  e.preventDefault(); show(g.id);
                  // A link takes focus only once the panel has started to show.
                  window.setTimeout(() => document.querySelector<HTMLElement>("#mega-" + g.id + " a")?.focus(), 80);
                }}
              >
                {t(g.label)}<ChevronDown size={16} strokeWidth={2.2} aria-hidden="true" className={"transition-transform duration-200 " + (open === g.id ? "rotate-180" : "")} />
              </button>
            </li>
          );
        })}
      </ul>
      {groups.map((g) => (
        <Panel key={g.id} group={g} open={open === g.id} pathname={pathname} designer={designer} onEnter={mouse(() => window.clearTimeout(timer.current))} onPick={() => show(null)} />
      ))}
    </nav>
  );
}

function Panel({ group, open, pathname, designer, onEnter, onPick }: { group: NavGroup; open: boolean; pathname: string; designer: boolean; onEnter: (e: React.PointerEvent) => void; onPick: () => void }) {
  const { t } = useI18n();
  return (
    // The strip above the cards belongs to the panel, so the pointer never leaves the menu on its way down.
    <div
      id={"mega-" + group.id} role="group" aria-labelledby={"mega-top-" + group.id} inert={!open} onPointerEnter={onEnter}
      onClick={(e) => { if ((e.target as HTMLElement).closest("a")) onPick(); }}
      className={"absolute inset-x-0 top-full mx-auto flex w-[min(1126px,calc(100vw-48px))] gap-3 pt-3 transition-[opacity,visibility] duration-200 " + (open ? "visible opacity-100" : "pointer-events-none invisible opacity-0")}
    >
      <div className="relative z-10 flex min-h-[300px] shrink-0 gap-5 rounded-[20px] border border-line bg-panel p-6 text-ink shadow-[0_24px_60px_-20px_rgba(1,1,1,0.35)]">
        {group.cols.map((c) => (
          <div key={c.label} className={group.cols.length > 1 ? "w-[clamp(186px,17.4vw,214px)]" : "w-[300px]"}>
            <p className="px-2.5 pb-2 text-[17px] font-extrabold">{t(c.label)}</p>
            <ul className="grid gap-0.5">
              {c.items.map(({ href, label, hint, icon: Icon }) => {
                const active = isActive(pathname, href);
                return (
                  <li key={href}>
                    <Link href={href} aria-current={active ? "page" : undefined} className={"group flex gap-3 rounded-xl px-2.5 py-2.5 transition-colors hover:bg-panel-2 " + (active ? "bg-panel-2" : "")}>
                      <Icon size={19} strokeWidth={1.9} aria-hidden="true" className={"mt-0.5 shrink-0 " + (active ? "text-accent" : "text-muted group-hover:text-accent")} />
                      <span className="min-w-0">
                        <span className="block text-[15px] font-semibold leading-snug">{t(label)}</span>
                        {hint && <span className="mt-0.5 block text-[13px] leading-snug text-muted">{t(hint)}</span>}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
      {group.id === "business" && !designer && <QuickCard />}
      {group.id === "portfolio" && <LatestCard open={open} />}
      {group.id === "website" && <SiteCard />}
    </div>
  );
}

const cardCls = "relative flex min-w-0 flex-1 flex-col justify-end overflow-hidden rounded-[20px] p-6 shadow-[0_24px_60px_-20px_rgba(1,1,1,0.35)] ";

function QuickCard() {
  const { t } = useI18n();
  const actions = [["/documents/edit/?kind=quotation", "New quotation"], ["/documents/edit/?kind=invoice", "New invoice"], ["/contracts/", "New contract"]];
  return (
    <div className={cardCls + "bg-accent text-accent-ink"}>
      <p className="mb-auto text-[24px] font-extrabold leading-tight">{t("Start something new")}</p>
      <ul className="mt-6 grid gap-2">
        {actions.map(([href, label]) => (
          <li key={href}>
            <Link href={href} className="flex h-11 items-center gap-2 rounded-xl bg-white px-3.5 text-[15px] font-semibold text-[#010101] transition-colors hover:bg-[#010101] hover:text-white focus-visible:outline-white"><Plus size={17} aria-hidden="true" />{t(label)}</Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

function LatestCard({ open }: { open: boolean }) {
  const { t, lang } = useI18n();
  const [p, setP] = useState<Latest | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => { if (open) getLatest().then(setP); }, [open]);
  const img = p?.cover_url && !failed ? p.cover_url : null;
  return (
    <Link href={p ? `/projects/edit/?id=${p.id}` : "/projects/edit/"} className={cardCls + "group bg-rail text-white"}>
      {img && (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={img} alt="" onError={() => setFailed(true)} className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" />
          <span className="absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-black/90 to-transparent" aria-hidden="true" />
        </>
      )}
      <span className="absolute end-5 top-5 rounded-full bg-white px-3.5 py-1.5 text-[13px] font-bold text-[#010101]">{t(p ? "Latest project" : "New project")}</span>
      <span className="relative text-[24px] font-extrabold leading-tight"><bdi>{p ? (lang === "ar" && p.title_ar) || p.title || p.title_ar || t("Untitled project") : t("Add a project to the site")}</bdi></span>
      <span className="relative mt-1.5 flex items-center gap-2 text-[15px] font-medium">{t(p ? "Edit the project page" : "Start with a cover image")}<ArrowRight size={17} aria-hidden="true" className="rtl:-scale-x-100" /></span>
    </Link>
  );
}

function SiteCard() {
  const { t } = useI18n();
  return (
    <a href={SITE_URL + "/"} target="_blank" rel="noopener" className={cardCls + "bg-accent text-accent-ink"}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/images/brand/cases/ambrand-horizontal-light.svg" alt="" width={148} height={32} className="mb-auto h-8 w-auto self-start" />
      <span className="text-[24px] font-extrabold leading-tight">{t("See the site as visitors do")}</span>
      <span className="mt-1.5 flex items-center gap-2 text-[15px] font-medium">{t("View site")}<ExternalLink size={17} aria-hidden="true" className="rtl:-scale-x-100" /></span>
    </a>
  );
}
