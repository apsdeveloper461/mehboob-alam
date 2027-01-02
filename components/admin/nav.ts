import {
  BadgePercent,
  Blocks,
  BriefcaseBusiness,
  Building2,
  ChartColumn,
  CircleDollarSign,
  Contact,
  CreditCard,
  FilePen,
  FileSignature,
  Signature,
  FileText,
  FolderGit2,
  Funnel,
  GitBranchPlus,
  Globe,
  Hammer,
  HandCoins,
  Handshake,
  ShoppingBag,
  History,
  House,
  Images,
  Inbox,
  Kanban,
  Layers,
  ListOrdered,
  Mail,
  MailCheck,
  MapPinned,
  Megaphone,
  PaintbrushVertical,
  Palette,
  Percent,
  Receipt,
  Search,
  Send,
  ShieldCheck,
  Signpost,
  Tag,
  Target,
  Type,
  Upload,
  UserRound,
  UserRoundCheck,
  Users,
  UsersRound,
  Wallet,
  Workflow,
  Wrench,
  type LucideIcon,
} from "lucide-react";

export type NavItem = { href: string; label: string; icon: LucideIcon; keywords?: string };
export type NavGroup = { title: string | null; items: NavItem[] };

/**
 * The admin menu, one job per group: the daily sales work, finding leads, the
 * documents clients get, money, the people you work with, reports, the website,
 * and settings you set once. Used by the sidebar, the search menu and the
 * breadcrumbs. Each label is also its page's title.
 */
export const NAV: NavGroup[] = [
  { title: null, items: [{ href: "/admin", label: "Overview", icon: House, keywords: "home dashboard" }] },
  {
    title: "Sales",
    items: [
      { href: "/admin/crm", label: "Today", icon: Target, keywords: "sales today crm follow-ups due calls" },
      { href: "/admin/crm/pipeline", label: "Pipeline", icon: Kanban, keywords: "deals board stages" },
      { href: "/admin/crm/leads", label: "Leads", icon: UsersRound, keywords: "people contacts prospects" },
      { href: "/admin/crm/clients", label: "Clients", icon: UserRoundCheck, keywords: "customers journey won deals contract signed deposit balance due next step delivered paid in full" },
      { href: "/admin/crm/inbox", label: "Approve emails", icon: MailCheck, keywords: "drafts queue" },
      { href: "/admin/messages", label: "Messages", icon: Inbox, keywords: "contact form inbox" },
    ],
  },
  {
    title: "Find leads",
    items: [
      { href: "/admin/crm/streams/website", label: "Website", icon: Globe, keywords: "forms bookings cal.com unfinished stream" },
      { href: "/admin/crm/streams/outreach", label: "Your outreach", icon: Megaphone, keywords: "cold email linkedin stream lead finder" },
      { href: "/admin/crm/finder", label: "Lead finder", icon: MapPinned, keywords: "google maps places search businesses dentists clinics find new leads" },
      { href: "/admin/crm/import", label: "Add leads", icon: Upload, keywords: "csv import paste bookmarklet" },
      { href: "/admin/crm/streams/partner", label: "Partner leads", icon: Handshake, keywords: "partners fiverr upwork platforms stream" },
      { href: "/admin/crm/orders", label: "Log an order", icon: ShoppingBag, keywords: "fiverr upwork order buyer gig platform sale" },
    ],
  },
  {
    title: "Documents",
    items: [
      { href: "/admin/crm/proposals", label: "Proposals", icon: FileSignature, keywords: "proposal quote offer accept pdf send client" },
      { href: "/admin/crm/contracts", label: "Contracts", icon: Signature, keywords: "contract agreement sign signature signed esign pdf client" },
      { href: "/admin/crm/invoices", label: "Invoices", icon: Wallet, keywords: "invoice payments money paid late receipt due overdue how to pay" },
      { href: "/admin/documents/templates", label: "Document templates", icon: FilePen, keywords: "words text proposal contract agreement terms email template placeholders" },
    ],
  },
  {
    title: "Money",
    items: [
      { href: "/admin/crm/sales", label: "Sales and profit", icon: Receipt, keywords: "money net profit share fees tax costs deals closed" },
      { href: "/admin/crm/costs", label: "Business costs", icon: CreditCard, keywords: "tools subscriptions software ads expenses spending" },
    ],
  },
  {
    title: "People",
    items: [
      { href: "/admin/crm/people", label: "Team and partners", icon: Contact, keywords: "partners salespeople developers helpers platforms fiverr upwork commission people team" },
      { href: "/admin/crm/pay-rules", label: "Pay rules", icon: BadgePercent, keywords: "commission percentage steps fixed amount partner salesperson developer" },
      { href: "/admin/crm/payouts", label: "Payouts", icon: HandCoins, keywords: "pay partners commission owed team money" },
      { href: "/admin/crm/work", label: "Work in progress", icon: Hammer, keywords: "projects jobs developers delivery due delivered" },
    ],
  },
  {
    title: "Reports",
    items: [
      { href: "/admin/reports/money", label: "Money", icon: CircleDollarSign, keywords: "report profit margin received fees taxes costs share package csv" },
      { href: "/admin/reports/funnel", label: "Funnel", icon: Funnel, keywords: "report conversion stages win rate days to close csv" },
      { href: "/admin/reports/sources", label: "Sources", icon: Signpost, keywords: "report streams partners where leads come from csv" },
      { href: "/admin/reports/outreach", label: "Outreach", icon: Send, keywords: "report sent replies reply rate sequences templates csv" },
      { href: "/admin/reports/people", label: "People", icon: Users, keywords: "report team partners earned paid owed delivered csv" },
      { href: "/admin/analytics", label: "Site traffic", icon: ChartColumn, keywords: "analytics visitors views vercel" },
    ],
  },
  {
    title: "Website",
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
    title: "Settings",
    items: [
      { href: "/admin/crm/automatic", label: "Automatic steps", icon: Workflow, keywords: "automation journey switches contract draft first invoice deposit team start delivered final invoice receipt thank you needs attention daily email alerts" },
      { href: "/admin/crm/money", label: "Money settings", icon: Percent, keywords: "fees tax payoneer wise paypal withdrawal transaction payment methods" },
      { href: "/admin/documents/details", label: "Business details", icon: Building2, keywords: "your details name address reply email invoice number prefix how to pay payment instructions footer documents" },
      { href: "/admin/documents", label: "Document look", icon: PaintbrushVertical, keywords: "documents pdf proposal invoice contract logo colours brand paper footer" },
      { href: "/admin/emails", label: "Email look", icon: Palette, keywords: "emails logo colours brand preview automatic thank you booking html" },
      { href: "/admin/crm/templates", label: "Email templates", icon: FileText, keywords: "email text templates" },
      { href: "/admin/crm/sequences", label: "Sequences", icon: ListOrdered, keywords: "follow-up steps" },
      { href: "/admin/crm/email", label: "Email sending", icon: Mail, keywords: "email settings resend sending domain" },
      { href: "/admin/security", label: "Sign-in and devices", icon: ShieldCheck, keywords: "security two-step 2fa authenticator sessions sign out everywhere" },
      { href: "/admin/history", label: "History", icon: History, keywords: "changes undo" },
      { href: "/admin/kit", label: "Component kit", icon: Blocks, keywords: "ui design system" },
    ],
  },
];

/** Pages whose address starts another page's, so they only light up on their own address. */
const EXACT = new Set(["/admin", "/admin/crm", "/admin/documents"]);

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
