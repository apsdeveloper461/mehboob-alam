import type { PortalRole } from "./auth";

/** Each role's dashboard, in the order the tabs show them. */
export const PORTAL_PAGES: Partial<Record<PortalRole, { href: string; label: string; description: string }>> = {
  partner: { href: "/portal/partner", label: "Partner", description: "Leads you sent, the sales they became, and what you earned." },
  salesperson: { href: "/portal/sales", label: "Sales", description: "Leads given to you, what's due today, and your commission." },
  developer: { href: "/portal/work", label: "Work", description: "Your projects, what to deliver by when, and your pay." },
  client: { href: "/portal/project", label: "Your project", description: "Where your project stands, your payments and your links." },
};

export const portalPages = (roles: PortalRole[]) => roles.flatMap((role) => (PORTAL_PAGES[role] ? [PORTAL_PAGES[role]] : []));
