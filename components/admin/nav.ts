import {
  Blocks,
  BriefcaseBusiness,
  ChartColumn,
  FileText,
  FolderGit2,
  GitBranchPlus,
  HandCoins,
  Handshake,
  BadgePercent,
  History,
  House,
  Images,
  Inbox,
  Kanban,
  Layers,
  ListOrdered,
  Mail,
  Percent,
  Receipt,
  MailCheck,
  Search,
  Send,
  ShieldCheck,
  Tag,
  Target,
  Type,
  Upload,
  UserRound,
  UsersRound,
  Wallet,
  Wrench,
  type LucideIcon,
} from "lucide-react";

export type NavItem = { href: string; label: string; icon: LucideIcon; keywords?: string };
export type NavGroup = { title: string | null; items: NavItem[] };

/** The admin menu in groups: winning clients, the site itself, and looking back. Used by the sidebar, the search menu and the breadcrumbs. */
export const NAV: NavGroup[] = [
  { title: null, items: [{ href: "/admin", label: "Overview", icon: House, keywords: "home dashboard" }] },
  {
    title: "Sales",
    items: [
      { href: "/admin/crm", label: "Sales today", icon: Target, keywords: "crm follow-ups due" },
      { href: "/admin/crm/pipeline", label: "Pipeline", icon: Kanban, keywords: "deals board stages" },
      { href: "/admin/crm/sales", label: "Sales and profit", icon: Receipt, keywords: "money net profit share fees tax costs deals closed" },
      { href: "/admin/crm/payments", label: "Payments", icon: Wallet, keywords: "invoices money paid late" },
      { href: "/admin/crm/people", label: "Team and partners", icon: Handshake, keywords: "partners salespeople developers helpers platforms fiverr upwork commission people team" },
      { href: "/admin/crm/payouts", label: "Payouts", icon: HandCoins, keywords: "pay partners commission owed team money" },
      { href: "/admin/crm/pay-rules", label: "Pay rules", icon: BadgePercent, keywords: "commission percentage steps fixed amount partner salesperson developer" },
      { href: "/admin/crm/leads", label: "Leads", icon: UsersRound, keywords: "clients people contacts" },
      { href: "/admin/crm/inbox", label: "Approve emails", icon: MailCheck, keywords: "drafts queue" },
      { href: "/admin/crm/import", label: "Add leads faster", icon: Upload, keywords: "csv import paste" },
      { href: "/admin/crm/money", label: "Money settings", icon: Percent, keywords: "fees tax payoneer wise paypal withdrawal transaction payment methods" },
      { href: "/admin/crm/email", label: "Email", icon: Mail, keywords: "settings resend sending" },
      { href: "/admin/crm/sequences", label: "Sequences", icon: ListOrdered, keywords: "follow-up steps" },
      { href: "/admin/crm/templates", label: "Templates", icon: FileText, keywords: "email text" },
      { href: "/admin/emails", label: "Emails", icon: Send, keywords: "email look logo colours brand preview automatic thank you booking html" },
      { href: "/admin/messages", label: "Messages", icon: Inbox, keywords: "contact form inbox" },
    ],
  },
  {
    title: "Site",
    items: [
      { href: "/admin/projects", label: "Projects", icon: FolderGit2, keywords: "work portfolio" },
      { href: "/admin/import", label: "Import from GitHub", icon: GitBranchPlus, keywords: "repo" },
      { href: "/admin/profile", label: "Profile and contact", icon: UserRound, keywords: "name about cv" },
      { href: "/admin/experience", label: "Experience", icon: BriefcaseBusiness, keywords: "jobs education" },
      { href: "/admin/skills", label: "Skills", icon: Layers, keywords: "tools stack" },
      { href: "/admin/services", label: "Services", icon: Wrench, keywords: "offers home page" },
      { href: "/admin/prices", label: "Packages and prices", icon: Tag, keywords: "hire pricing offer plans faq" },
      { href: "/admin/text", label: "Headings and text", icon: Type, keywords: "copy words" },
      { href: "/admin/seo", label: "Search and sharing", icon: Search, keywords: "seo google social" },
      { href: "/admin/media", label: "Files", icon: Images, keywords: "pictures uploads media" },
    ],
  },
  {
    title: "Insights",
    items: [
      { href: "/admin/analytics", label: "Analytics", icon: ChartColumn, keywords: "visitors views" },
      { href: "/admin/history", label: "History", icon: History, keywords: "changes undo" },
      { href: "/admin/kit", label: "Component kit", icon: Blocks, keywords: "ui design system" },
      { href: "/admin/security", label: "Sign-in and devices", icon: ShieldCheck, keywords: "security two-step 2fa authenticator sessions sign out everywhere" },
    ],
  },
];

/** Pages whose address starts another page's, so they only light up on their own address. */
const EXACT = new Set(["/admin", "/admin/crm"]);

export const isCurrent = (href: string, pathname: string) => (EXACT.has(href) ? pathname === href : pathname === href || pathname.startsWith(`${href}/`));

/** The menu entry a page belongs to: the longest address that matches. */
export function findPage(pathname: string): { group: NavGroup; item: NavItem } | null {
  let best: { group: NavGroup; item: NavItem } | null = null;
  for (const group of NAV) {
    for (const item of group.items) {
      const hit = pathname === item.href || (item.href !== "/admin" && pathname.startsWith(`${item.href}/`));
      if (hit && (!best || item.href.length > best.item.href.length)) best = { group, item };
    }
  }
  return best;
}

export type Crumb = { label: string; href?: string };

/** Where this page sits: its group, its menu entry, then "New" or "Details" for a page under it. */
export function crumbsFor(pathname: string): Crumb[] {
  const found = findPage(pathname);
  if (!found) return [{ label: "Overview", href: "/admin" }];
  const crumbs: Crumb[] = [];
  if (found.group.title) crumbs.push({ label: found.group.title });
  const deeper = pathname !== found.item.href;
  crumbs.push({ label: found.item.label, href: deeper ? found.item.href : undefined });
  if (deeper) {
    const rest = pathname.slice(found.item.href.length + 1).split("/")[0];
    crumbs.push({ label: rest === "new" ? "New" : "Details" });
  }
  return crumbs;
}
