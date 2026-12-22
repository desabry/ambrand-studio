import {
  LayoutDashboard, FolderKanban, FileText, Images, Inbox, LineChart, ReceiptText, UsersRound, KanbanSquare, RefreshCw,
  FileSignature, MessageSquareQuote, UserPlus, Wallet, CircleHelp, Package, Shapes, BookOpen, Palette, Users,
} from "lucide-react";

/** `money`: only the owner and finance can open it, so designers don't see it in the menu. */
export type NavItem = { href: string; label: string; icon: typeof LayoutDashboard; hint?: string; money?: true };
export type NavGroup = { id: "business" | "portfolio" | "website"; label: string; cols: { label: string; items: NavItem[] }[] };

export const OVERVIEW: NavItem = { href: "/", label: "Overview", icon: LayoutDashboard };
export const MESSAGES: NavItem = { href: "/messages/", label: "Messages", icon: Inbox };

const GROUPS: NavGroup[] = [
  { id: "business", label: "Business", cols: [
    { label: "Sales", items: [
      { href: "/leads/", label: "Leads", icon: UserPlus, hint: "People asking about work", money: true },
      { href: "/documents/", label: "Quotations and invoices", icon: ReceiptText, hint: "On the company letterhead", money: true },
      { href: "/contracts/", label: "Contracts", icon: FileSignature, hint: "For clients and staff", money: true },
    ] },
    { label: "Clients and work", items: [
      { href: "/clients/", label: "Clients", icon: UsersRound, hint: "Details and history", money: true },
      { href: "/work/", label: "Client projects", icon: KanbanSquare, hint: "Stages, tasks and delivery dates" },
    ] },
    { label: "Money and data", items: [
      { href: "/expenses/", label: "Expenses and profit", icon: Wallet, hint: "What came in and went out", money: true },
      { href: "/sync/", label: "Sync", icon: RefreshCw, hint: "Offline work and Google Sheet", money: true },
    ] },
  ] },
  { id: "portfolio", label: "Portfolio", cols: [
    { label: "Work on the site", items: [
      { href: "/projects/", label: "Projects", icon: FolderKanban, hint: "Project pages on the site" },
      { href: "/logos/", label: "Logo gallery", icon: Shapes, hint: "New logos and redesigns" },
      { href: "/media/", label: "Media", icon: Images, hint: "Uploaded images and videos" },
    ] },
  ] },
  { id: "website", label: "Website", cols: [
    { label: "Content", items: [
      { href: "/pages/", label: "Pages", icon: FileText },
      { href: "/packages/", label: "Packages", icon: Package },
      { href: "/reviews/", label: "Reviews", icon: MessageSquareQuote },
      { href: "/faq/", label: "FAQ", icon: CircleHelp },
    ] },
    { label: "The studio", items: [
      { href: "/team/", label: "Team", icon: Users },
      { href: "/profile/", label: "Company profile", icon: BookOpen },
    ] },
    { label: "Look and visits", items: [
      { href: "/appearance/", label: "Appearance", icon: Palette },
      { href: "/analytics/", label: "Analytics", icon: LineChart },
    ] },
  ] },
];

/** The groups this person can open. Columns with nothing left are dropped. */
export function navGroups(designer: boolean): NavGroup[] {
  if (!designer) return GROUPS;
  return GROUPS.map((g) => ({ ...g, cols: g.cols.map((c) => ({ ...c, items: c.items.filter((x) => !x.money) })).filter((c) => c.items.length) })).filter((g) => g.cols.length);
}

export function isActive(pathname: string, href: string) {
  const p = pathname.replace(/\/+$/, "") || "/";
  const h = href.replace(/\/+$/, "") || "/";
  return h === "/" ? p === "/" : p === h || p.startsWith(h + "/");
}
