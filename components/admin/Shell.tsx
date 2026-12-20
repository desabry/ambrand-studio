"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  LayoutDashboard, FolderKanban, FileText, Images, Inbox, LineChart, Settings,
  PanelLeftClose, PanelLeftOpen, MessageSquareQuote, CircleHelp, Package, Shapes, BookOpen, Palette, Users, Menu, X, ExternalLink, LogOut,
} from "lucide-react";
import { useAuth } from "./auth";
import { ThemeToggle } from "./ThemeToggle";
import { Mark, Wordmark } from "./Mark";
import { Avatar } from "./Avatar";

type NavItem = { href: string; label: string; icon: typeof LayoutDashboard; ready: boolean; stage?: number };

// Modules arrive stage by stage; ones not built yet are shown but not clickable.
export const NAV: NavItem[] = [
  { href: "/", label: "Overview", icon: LayoutDashboard, ready: true },
  { href: "/projects/", label: "Projects", icon: FolderKanban, ready: true },
  { href: "/media/", label: "Media", icon: Images, ready: true },
  { href: "/messages/", label: "Messages", icon: Inbox, ready: true },
  { href: "/reviews/", label: "Reviews", icon: MessageSquareQuote, ready: true },
  { href: "/faq/", label: "FAQ", icon: CircleHelp, ready: true },
  { href: "/logos/", label: "Logos", icon: Shapes, ready: true },
  { href: "/team/", label: "Team", icon: Users, ready: true },
  { href: "/packages/", label: "Packages", icon: Package, ready: true },
  { href: "/profile/", label: "Profile", icon: BookOpen, ready: true },
  { href: "/appearance/", label: "Appearance", icon: Palette, ready: true },
  { href: "/pages/", label: "Pages", icon: FileText, ready: true },
  { href: "/analytics/", label: "Analytics", icon: LineChart, ready: true },
  { href: "/settings/", label: "Settings", icon: Settings, ready: true },
];

function isActive(pathname: string, href: string) {
  const p = pathname.replace(/\/+$/, "") || "/";
  const h = href.replace(/\/+$/, "") || "/";
  return h === "/" ? p === "/" : p.startsWith(h);
}

function NavList({ collapsed, onNavigate }: { collapsed: boolean; onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <ul className="grid gap-1">
      {NAV.map(({ href, label, icon: Icon, ready, stage }) => {
        const active = ready && isActive(pathname, href);
        const base = "group relative flex h-10 items-center gap-3 rounded-xl px-3 text-[14px] font-medium transition-colors";
        if (!ready) {
          return (
            <li key={href}>
              <span
                className={base + " cursor-default text-faint"}
                title={`${label}: coming in stage ${stage}`}
                aria-disabled="true"
              >
                <Icon size={18} strokeWidth={1.8} className="shrink-0" />
                {!collapsed && (
                  <>
                    <span className="flex-1 truncate">{label}</span>
                    <span className="rounded-md border border-line px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide">Soon</span>
                  </>
                )}
              </span>
            </li>
          );
        }
        return (
          <li key={href}>
            <Link
              href={href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              title={collapsed ? label : undefined}
              className={
                base +
                (active
                  ? " bg-ink text-bg"
                  : " text-muted hover:bg-panel-2 hover:text-ink")
              }
            >
              <Icon size={18} strokeWidth={1.8} className="shrink-0" />
              {!collapsed && <span className="truncate">{label}</span>}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export function Shell({ title, actions, children }: { title: string; actions?: React.ReactNode; children: React.ReactNode }) {
  const { profile, signOut } = useAuth();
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

  return (
    <div className="flex min-h-screen">
      {/* Desktop sidebar */}
      <aside
        className={
          "sticky top-0 hidden h-screen shrink-0 flex-col border-r border-line bg-panel transition-[width] duration-300 ease-out lg:flex " +
          (collapsed ? "w-[76px]" : "w-[248px]")
        }
      >
        <div className={"flex h-16 items-center " + (collapsed ? "justify-center" : "justify-between px-5")}>
          {collapsed ? <Mark size={30} /> : <Wordmark />}
        </div>
        <nav aria-label="Dashboard" className="flex-1 overflow-y-auto px-3 py-3">
          <NavList collapsed={collapsed} />
        </nav>
        <div className="border-t border-line p-3">
          <button
            type="button"
            onClick={toggleCollapsed}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className={"flex h-10 w-full items-center gap-3 rounded-xl px-3 text-[14px] font-medium text-muted transition-colors hover:bg-panel-2 hover:text-ink " + (collapsed ? "justify-center" : "")}
          >
            {collapsed ? <PanelLeftOpen size={18} strokeWidth={1.8} /> : <PanelLeftClose size={18} strokeWidth={1.8} />}
            {!collapsed && <span>Collapse</span>}
          </button>
        </div>
      </aside>

      {/* Mobile drawer */}
      <div
        className={"fixed inset-0 z-40 bg-black/40 transition-opacity lg:hidden " + (drawer ? "opacity-100" : "pointer-events-none opacity-0")}
        onClick={() => setDrawer(false)}
        aria-hidden="true"
      />
      <aside
        className={
          "fixed inset-y-0 left-0 z-50 flex w-[272px] flex-col bg-panel shadow-2xl transition-transform duration-300 ease-out lg:hidden " +
          (drawer ? "visible translate-x-0" : "invisible -translate-x-full")
        }
        aria-hidden={!drawer}
      >
        <div className="flex h-16 items-center justify-between px-5">
          <Wordmark />
          <button type="button" onClick={() => setDrawer(false)} aria-label="Close menu" className="grid h-10 w-10 place-items-center rounded-xl text-muted hover:bg-panel-2 hover:text-ink">
            <X size={18} />
          </button>
        </div>
        <nav aria-label="Dashboard" className="flex-1 overflow-y-auto px-3 py-3">
          <NavList collapsed={false} onNavigate={() => setDrawer(false)} />
        </nav>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-line bg-bg/85 px-4 backdrop-blur sm:px-6 lg:px-8">
          <button type="button" onClick={() => setDrawer(true)} aria-label="Open menu" className="grid h-10 w-10 place-items-center rounded-xl text-muted hover:bg-panel-2 hover:text-ink lg:hidden">
            <Menu size={20} />
          </button>
          <h1 className="min-w-0 flex-1 truncate text-[18px] font-semibold tracking-[-0.01em]">{title}</h1>
          {actions}
          <a href="/" target="_blank" rel="noopener" className="hidden h-10 items-center gap-2 rounded-xl px-3 text-[14px] font-medium text-muted hover:bg-panel-2 hover:text-ink sm:flex">
            <ExternalLink size={16} strokeWidth={1.8} /> View site
          </a>
          <ThemeToggle />
          <div className="flex items-center gap-2 border-l border-line pl-3">
            <Avatar url={profile?.avatar_url} initials={initials} name={name} size={36} />
            <button type="button" onClick={signOut} aria-label="Sign out" title="Sign out" className="grid h-10 w-10 place-items-center rounded-xl text-muted hover:bg-panel-2 hover:text-ink">
              <LogOut size={17} strokeWidth={1.8} />
            </button>
          </div>
        </header>
        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</main>
      </div>
    </div>
  );
}
