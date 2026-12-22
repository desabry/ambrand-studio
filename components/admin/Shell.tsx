"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  LayoutDashboard, FolderKanban, FileText, Images, Inbox, LineChart, Settings, ReceiptText, UsersRound, KanbanSquare, RefreshCw, PanelLeftClose, PanelLeftOpen,
  FileSignature, MessageSquareQuote, UserPlus, Wallet, CircleHelp, Package, Shapes, BookOpen, Palette, Users, Menu, X, ExternalLink, LogOut,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "./auth";
import { LangToggle, useI18n } from "./i18n";
import { ThemeToggle } from "./ThemeToggle";
import { Avatar } from "./Avatar";
import { SyncBar } from "./SyncBar";
import { ConfirmDialog } from "./ui";
import { useNet } from "@/lib/offline/engine";
import { SITE_URL } from "@/lib/site";

/** `money`: only the owner and finance can open it, so designers don't see it in the menu. */
type NavItem = { href: string; label: string; icon: typeof LayoutDashboard; money?: true };

const NAV: { label?: string; items: NavItem[] }[] = [
  { items: [
    { href: "/", label: "Overview", icon: LayoutDashboard },
    { href: "/messages/", label: "Messages", icon: Inbox },
    { href: "/analytics/", label: "Analytics", icon: LineChart },
  ] },
  { label: "Business", items: [
    { href: "/leads/", label: "Leads", icon: UserPlus, money: true },
    { href: "/documents/", label: "Quotations and invoices", icon: ReceiptText, money: true },
    { href: "/contracts/", label: "Contracts", icon: FileSignature, money: true },
    { href: "/clients/", label: "Clients", icon: UsersRound, money: true },
    { href: "/work/", label: "Client projects", icon: KanbanSquare },
    { href: "/expenses/", label: "Expenses and profit", icon: Wallet, money: true },
    { href: "/sync/", label: "Sync", icon: RefreshCw, money: true },
  ] },
  { label: "Portfolio", items: [
    { href: "/projects/", label: "Projects", icon: FolderKanban },
    { href: "/logos/", label: "Logo gallery", icon: Shapes },
    { href: "/media/", label: "Media", icon: Images },
  ] },
  { label: "Website", items: [
    { href: "/pages/", label: "Pages", icon: FileText },
    { href: "/packages/", label: "Packages", icon: Package },
    { href: "/reviews/", label: "Reviews", icon: MessageSquareQuote },
    { href: "/faq/", label: "FAQ", icon: CircleHelp },
    { href: "/team/", label: "Team", icon: Users },
    { href: "/profile/", label: "Company profile", icon: BookOpen },
    { href: "/appearance/", label: "Appearance", icon: Palette },
  ] },
  { items: [{ href: "/settings/", label: "Settings", icon: Settings }] },
];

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

function isActive(pathname: string, href: string) {
  const p = pathname.replace(/\/+$/, "") || "/";
  const h = href.replace(/\/+$/, "") || "/";
  return h === "/" ? p === "/" : p === h || p.startsWith(h + "/");
}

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

function NavList({ collapsed, unread, designer, onNavigate }: { designer: boolean; collapsed: boolean; unread: number; onNavigate?: () => void }) {
  const pathname = usePathname();
  const { t } = useI18n();
  return (
    <div className="grid gap-5">
      {NAV.map((g, gi) => (
        <div key={gi}>
          {g.label && (collapsed ? <hr className="mx-3 mb-3 border-rail-line" /> : <p className="mb-1.5 px-3 text-[13px] text-rail-muted">{t(g.label)}</p>)}
          <ul className="grid gap-0.5">
            {g.items.filter((x) => !designer || !x.money).map(({ href, label, icon: Icon }) => {
              const active = isActive(pathname, href);
              const badge = href === "/messages/" && unread > 0;
              return (
                <li key={href}>
                  <Link
                    href={href} onClick={onNavigate} aria-current={active ? "page" : undefined} title={collapsed ? t(label) : undefined}
                    className={"relative flex h-10 items-center gap-3 rounded-xl px-3 text-[15px] font-semibold transition-colors " + (collapsed ? "justify-center " : "") +
                      (active ? "bg-rail-active text-rail-active-ink" : "text-rail-ink hover:bg-rail-hover")}
                  >
                    <Icon size={18} strokeWidth={1.9} className="shrink-0" aria-hidden="true" />
                    <span className={collapsed ? "sr-only" : "min-w-0 flex-1 truncate"}>{t(label)}</span>
                    {badge && (collapsed
                      ? <span className="absolute end-2.5 top-2 h-2 w-2 rounded-full bg-accent"><span className="sr-only">{t("{n} new", { n: unread })}</span></span>
                      : <span className="grid h-[22px] min-w-[22px] place-items-center rounded-full bg-accent px-1.5 text-[13px] font-bold text-accent-ink">{unread}<span className="sr-only"> {t("New")}</span></span>)}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}

/** Light logo on brand red: one of the two official logo pairings. */
function LogoBlock({ collapsed = false }: { collapsed?: boolean }) {
  return (
    <div className={"flex h-16 shrink-0 items-center bg-[var(--logo-bg,var(--accent))] " + (collapsed ? "justify-center" : "px-6")}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {collapsed ? <img src="/images/brand/mark-512.png" alt="Ambrand Studio" width={40} height={40} /> : <img src="/images/brand/cases/ambrand-horizontal-light.svg" alt="Ambrand Studio" width={133} height={29} className="h-[29px] w-auto" />}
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
  const [collapsed, setCollapsed] = useState(false);
  const [drawer, setDrawer] = useState(false);

  useEffect(() => {
    try { setCollapsed(localStorage.getItem("ambrand-admin-sidebar") === "collapsed"); } catch {}
  }, []);
  useEffect(() => {
    if (!drawer) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setDrawer(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drawer]);

  const toggleCollapsed = () => {
    const next = !collapsed;
    setCollapsed(next);
    try { localStorage.setItem("ambrand-admin-sidebar", next ? "collapsed" : "open"); } catch {}
  };

  const name = profile?.full_name || profile?.email || "";
  const initials = name.split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("");
  const railBtn = "grid h-10 w-10 shrink-0 place-items-center rounded-xl text-rail-muted transition-colors hover:bg-rail-hover hover:text-rail-ink";
  const Collapse = collapsed ? PanelLeftOpen : PanelLeftClose;

  const account = (small: boolean) => (
    <div className={"flex shrink-0 items-center gap-3 border-t border-rail-line p-3 " + (small ? "flex-col" : "")}>
      <Avatar url={profile?.avatar_url} initials={initials} name={name} size={38} onRail />
      {!small && (
        <div className="min-w-0 flex-1">
          <p className="truncate bidi text-[14px] font-semibold text-rail-ink">{name}</p>
          <p className="text-[13px] text-rail-muted">{profile ? t(ROLE_LABEL[profile.role]) : ""}</p>
        </div>
      )}
      <button type="button" onClick={leave} aria-label={t("Sign out")} title={t("Sign out")} className={railBtn}><LogOut size={18} strokeWidth={1.9} className="rtl:-scale-x-100" /></button>
    </div>
  );

  return (
    <div className="flex min-h-screen">
      {/* Desktop sidebar */}
      <aside className={"sticky top-0 hidden h-screen shrink-0 flex-col border-e border-rail-line bg-rail transition-[width] duration-200 ease-out lg:flex " + (collapsed ? "w-[72px]" : "w-[252px]")}>
        <LogoBlock collapsed={collapsed} />
        <nav aria-label={t("Dashboard")} className="flex-1 overflow-y-auto px-3 py-4 [scrollbar-width:thin]">
          <NavList collapsed={collapsed} unread={unread} designer={designer} />
        </nav>
        {account(collapsed)}
      </aside>

      {/* Mobile drawer */}
      <div className={"fixed inset-0 z-40 bg-black/50 transition-opacity lg:hidden " + (drawer ? "opacity-100" : "pointer-events-none opacity-0")} onClick={() => setDrawer(false)} aria-hidden="true" />
      <aside
        className={"fixed inset-y-0 start-0 z-50 flex w-[288px] flex-col bg-rail transition-[transform,visibility] duration-200 ease-out lg:hidden " + (drawer ? "visible translate-x-0" : "invisible -translate-x-full rtl:translate-x-full")}
        aria-hidden={!drawer}
      >
        <div className="relative">
          <LogoBlock />
          <button type="button" onClick={() => setDrawer(false)} aria-label={t("Close menu")} className="absolute end-2 top-2.5 grid h-11 w-11 place-items-center rounded-xl text-white hover:bg-white/15"><X size={20} /></button>
        </div>
        <nav aria-label={t("Dashboard")} className="flex-1 overflow-y-auto px-3 py-4">
          <NavList collapsed={false} unread={unread} designer={designer} onNavigate={() => setDrawer(false)} />
        </nav>
        {account(false)}
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-1 border-b border-line bg-panel px-4 sm:px-6 lg:ps-4 lg:pe-8">
          <button type="button" onClick={toggleCollapsed} aria-label={t(collapsed ? "Expand menu" : "Collapse menu")} title={t(collapsed ? "Expand menu" : "Collapse menu")} className="hidden h-10 w-10 place-items-center rounded-xl text-muted hover:bg-panel-2 hover:text-ink lg:grid">
            <Collapse size={19} strokeWidth={1.8} className="rtl:-scale-x-100" />
          </button>
          <h1 className="min-w-0 flex-1 truncate text-[20px] font-bold tracking-[-0.01em] lg:ps-2">{title}</h1>
          {actions && <div className="me-2 flex items-center gap-2">{actions}</div>}
          <a href={SITE_URL + "/"} target="_blank" rel="noopener" className="hidden h-10 items-center gap-2 rounded-xl px-3 text-[14px] font-semibold text-muted hover:bg-panel-2 hover:text-ink md:flex">
            <ExternalLink size={17} strokeWidth={1.9} className="rtl:-scale-x-100" aria-hidden="true" /> {t("View site")}
          </a>
          <LangToggle />
          <ThemeToggle />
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
