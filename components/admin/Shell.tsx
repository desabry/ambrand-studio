"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { FolderKanban, Images, Inbox, KanbanSquare, LayoutDashboard, Settings, Shapes, ChevronDown, Menu, X, ExternalLink, LogOut } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "./auth";
import { LangToggle, useI18n } from "./i18n";
import { ThemeToggle } from "./ThemeToggle";
import { Avatar } from "./Avatar";
import { MegaMenu } from "./MegaMenu";
import { MESSAGES, OVERVIEW, isActive, navGroups, type NavItem } from "./nav";
import { SyncBar } from "./SyncBar";
import { ConfirmDialog } from "./ui";
import { useNet } from "@/lib/offline/engine";
import { SITE_URL } from "@/lib/site";

// The four most used places sit in the thumb bar on phones; the rest is under More.
const TABS: NavItem[] = [
  { href: "/", label: "Overview", icon: LayoutDashboard },
  { href: "/projects/", label: "Projects", icon: FolderKanban },
  { href: "/messages/", label: "Messages", icon: Inbox },
  { href: "/media/", label: "Media", icon: Images },
];
const DESIGNER_TABS: NavItem[] = [
  { href: "/work/", label: "Client projects", icon: KanbanSquare },
  { href: "/projects/", label: "Projects", icon: FolderKanban },
  { href: "/logos/", label: "Logo gallery", icon: Shapes },
  { href: "/media/", label: "Media", icon: Images },
];

/** Fired by the Messages page so the unread count in the menu stays right. */
export const MESSAGES_CHANGED = "ambrand:messages";

const ROLE_LABEL = { owner: "Owner", designer: "Designer", finance: "Finance", pending: "No access" } as const;

function useUnread(enabled: boolean) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    const load = () => createClient().from("messages").select("id", { count: "exact", head: true }).eq("status", "new")
      .then(({ count, error }) => { if (!error) setN(count ?? 0); });
    load();
    window.addEventListener(MESSAGES_CHANGED, load);
    return () => window.removeEventListener(MESSAGES_CHANGED, load);
  }, [enabled]);
  return n;
}

const SETTINGS: NavItem = { href: "/settings/", label: "Settings", icon: Settings };

/** Phone and tablet menu: the same groups as the desktop bar, opened one at a time. */
function NavList({ unread, designer, onNavigate }: { designer: boolean; unread: number; onNavigate: () => void }) {
  const pathname = usePathname();
  const { t } = useI18n();
  const groups = navGroups(designer);
  const [open, setOpen] = useState<string | null>(() => groups.find((g) => g.cols.some((c) => c.items.some((x) => isActive(pathname, x.href))))?.id ?? null);
  const row = ({ href, label, icon: Icon }: NavItem) => {
    const active = isActive(pathname, href);
    return (
      <li key={href}>
        <Link href={href} onClick={onNavigate} aria-current={active ? "page" : undefined}
          className={"flex h-11 items-center gap-3 rounded-xl px-3 text-[15px] font-semibold transition-colors " + (active ? "bg-rail-active text-rail-active-ink" : "text-rail-ink hover:bg-rail-hover")}>
          <Icon size={18} strokeWidth={1.9} className="shrink-0" aria-hidden="true" />
          <span className="min-w-0 flex-1 truncate">{t(label)}</span>
          {href === "/messages/" && unread > 0 && <span className="grid h-[22px] min-w-[22px] place-items-center rounded-full bg-accent px-1.5 text-[13px] font-bold text-accent-ink">{unread}<span className="sr-only"> {t("New")}</span></span>}
        </Link>
      </li>
    );
  };
  return (
    <ul className="grid gap-1">
      {row(OVERVIEW)}
      {row(MESSAGES)}
      {groups.map((g) => {
        const items = g.cols.flatMap((c) => c.items);
        if (items.length === 1) return row(items[0]);
        const on = open === g.id;
        return (
          <li key={g.id} className="border-t border-rail-line pt-1">
            <button type="button" aria-expanded={on} aria-controls={"drawer-" + g.id} onClick={() => setOpen(on ? null : g.id)} className="flex h-12 w-full items-center justify-between rounded-xl px-3 text-start text-[17px] font-bold text-rail-ink hover:bg-rail-hover">
              {t(g.label)}<ChevronDown size={20} aria-hidden="true" className={"text-rail-muted transition-transform duration-200 " + (on ? "rotate-180" : "")} />
            </button>
            <div id={"drawer-" + g.id} hidden={!on} className="pb-2">
              {g.cols.map((c) => (
                <div key={c.label}>
                  {g.cols.length > 1 && <p className="px-3 pb-1 pt-2 text-[13px] text-rail-muted">{t(c.label)}</p>}
                  <ul className="grid gap-0.5">{c.items.map(row)}</ul>
                </div>
              ))}
            </div>
          </li>
        );
      })}
      <li className="border-t border-rail-line pt-1"><ul>{row(SETTINGS)}</ul></li>
    </ul>
  );
}

/** Light logo on brand red: one of the two official logo pairings. */
function LogoBlock() {
  return (
    <div className="flex h-16 shrink-0 items-center bg-[var(--logo-bg,var(--accent))] px-6 lg:px-5 xl:px-6">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/images/brand/cases/ambrand-horizontal-light.svg" alt="Ambrand Studio" width={133} height={29} className="h-[29px] w-auto lg:h-[25px] xl:h-[29px]" />
    </div>
  );
}

export function Shell({ title, actions, children }: { title: string; actions?: React.ReactNode; children: React.ReactNode }) {
  const { profile, signOut } = useAuth();
  const { t } = useI18n();
  const { waiting } = useNet();
  const [leaving, setLeaving] = useState(false);
  const leave = () => (waiting.length ? setLeaving(true) : signOut());
  const pathname = usePathname();
  const designer = profile?.role === "designer";
  const unread = useUnread(profile?.role === "owner");
  const [drawer, setDrawer] = useState(false);

  useEffect(() => {
    if (!drawer) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setDrawer(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drawer]);

  const name = profile?.full_name || profile?.email || "";
  const initials = name.split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("");
  const railBtn = "grid h-10 w-10 shrink-0 place-items-center rounded-xl text-rail-muted transition-colors hover:bg-rail-hover hover:text-rail-ink";

  const signOutBtn = <button type="button" onClick={leave} aria-label={t("Sign out")} title={t("Sign out")} className={railBtn}><LogOut size={18} strokeWidth={1.9} className="rtl:-scale-x-100" /></button>;
  const role = profile ? t(ROLE_LABEL[profile.role]) : "";
  const inSettings = isActive(pathname, SETTINGS.href);

  return (
    <div className="flex min-h-screen flex-col">
      {/* Desktop menu bar */}
      <div className="sticky top-0 z-40 hidden h-16 items-center bg-rail lg:flex">
        <Link href="/" aria-label={t("Overview")} className="shrink-0"><LogoBlock /></Link>
        <div className="flex h-full min-w-0 flex-1 items-center justify-center px-2"><MegaMenu designer={designer} unread={unread} /></div>
        <div className="flex shrink-0 items-center gap-0.5 pe-4 xl:gap-1 xl:pe-6">
          <LangToggle onRail />
          <ThemeToggle onRail />
          <Link href={SETTINGS.href} aria-label={t("Settings")} title={t("Settings")} aria-current={inSettings ? "page" : undefined} className={inSettings ? "grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-rail-active text-rail-active-ink" : railBtn}><Settings size={18} strokeWidth={1.9} /></Link>
          {signOutBtn}
          <span title={`${name} (${role})`} className="ms-1.5"><Avatar url={profile?.avatar_url} initials={initials} name={name} size={36} onRail /></span>
        </div>
      </div>

      {/* Mobile drawer */}
      <div className={"fixed inset-0 z-40 bg-black/50 transition-opacity lg:hidden " + (drawer ? "opacity-100" : "pointer-events-none opacity-0")} onClick={() => setDrawer(false)} aria-hidden="true" />
      <aside
        className={"fixed inset-y-0 start-0 z-50 flex w-[min(320px,86vw)] flex-col bg-rail transition-[transform,visibility] duration-200 ease-out lg:hidden " + (drawer ? "visible translate-x-0" : "invisible -translate-x-full rtl:translate-x-full")}
        aria-hidden={!drawer}
      >
        <div className="relative">
          <LogoBlock />
          <button type="button" onClick={() => setDrawer(false)} aria-label={t("Close menu")} className="absolute end-2 top-2.5 grid h-11 w-11 place-items-center rounded-xl text-white hover:bg-white/15"><X size={20} /></button>
        </div>
        <nav aria-label={t("Dashboard")} className="flex-1 overflow-y-auto px-3 py-4">
          <NavList unread={unread} designer={designer} onNavigate={() => setDrawer(false)} />
        </nav>
        <div className="flex shrink-0 items-center gap-3 border-t border-rail-line p-3">
          <Avatar url={profile?.avatar_url} initials={initials} name={name} size={38} onRail />
          <div className="min-w-0 flex-1">
            <p className="truncate bidi text-[14px] font-semibold text-rail-ink">{name}</p>
            <p className="text-[13px] text-rail-muted">{role}</p>
          </div>
          {signOutBtn}
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-1 border-b border-line bg-panel px-4 sm:px-6 lg:top-16 lg:px-8">
          <h1 className="min-w-0 flex-1 truncate text-[20px] font-bold tracking-[-0.01em]">{title}</h1>
          {actions && <div className="me-2 flex items-center gap-2">{actions}</div>}
          <a href={SITE_URL + "/"} target="_blank" rel="noopener" className="hidden h-10 items-center gap-2 rounded-xl px-3 text-[14px] font-semibold text-muted hover:bg-panel-2 hover:text-ink md:flex">
            <ExternalLink size={17} strokeWidth={1.9} className="rtl:-scale-x-100" aria-hidden="true" /> {t("View site")}
          </a>
          <div className="flex items-center gap-1 lg:hidden"><LangToggle /><ThemeToggle /></div>
        </header>
        <SyncBar />
        <main className="flex-1 px-4 pb-28 pt-5 sm:px-6 lg:px-8 lg:py-8">{children}</main>
      </div>

      <ConfirmDialog open={leaving} title={t("Sign out and lose unsent changes?")} body={t("Changes waiting on this device: {n}. Signing out deletes them. Connect to the internet first to keep them.", { n: waiting.length })}
        confirmLabel={t("Sign out")} onConfirm={() => { setLeaving(false); signOut(); }} onCancel={() => setLeaving(false)} />

      {/* Phone tab bar */}
      <nav aria-label={t("Dashboard")} className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-panel pb-[env(safe-area-inset-bottom)] lg:hidden">
        <ul className="grid grid-cols-5">
          {(designer ? DESIGNER_TABS : TABS).map(({ href, label, icon: Icon }) => {
            const active = isActive(pathname, href);
            return (
              <li key={href}>
                <Link href={href} aria-current={active ? "page" : undefined} className={"relative flex h-16 flex-col items-center justify-center gap-1 text-[12px] font-semibold " + (active ? "text-ink" : "text-muted")}>
                  {active && <span className="absolute inset-x-5 top-0 h-[3px] bg-accent" aria-hidden="true" />}
                  <span className="relative">
                    <Icon size={21} strokeWidth={active ? 2.3 : 1.8} aria-hidden="true" />
                    {href === "/messages/" && unread > 0 && <span className="absolute -end-2.5 -top-1.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-accent px-1 text-[12px] font-bold leading-none text-accent-ink">{unread}</span>}
                  </span>
                  {t(label)}
                </Link>
              </li>
            );
          })}
          <li>
            <button type="button" onClick={() => setDrawer(true)} aria-expanded={drawer} className="flex h-16 w-full flex-col items-center justify-center gap-1 text-[12px] font-semibold text-muted">
              <Menu size={21} strokeWidth={1.8} aria-hidden="true" />{t("More")}
            </button>
          </li>
        </ul>
      </nav>
    </div>
  );
}
