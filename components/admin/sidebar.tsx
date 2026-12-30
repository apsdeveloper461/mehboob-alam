"use client";

import { BriefcaseBusiness, Kanban, Target, UsersRound, ChartColumn, ExternalLink, FolderGit2, GitBranchPlus, History, House, Images, Inbox, Layers, LogOut, Menu, Search, Type, UserRound, Wrench, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { logout } from "@/app/admin/actions";
import { StarMark } from "@/components/site/star-mark";

const LINKS = [
  ["/admin", "Overview", House],
  ["/admin/crm", "Sales today", Target],
  ["/admin/crm/pipeline", "Pipeline", Kanban],
  ["/admin/crm/leads", "Leads", UsersRound],
  ["/admin/projects", "Projects", FolderGit2],
  ["/admin/import", "Import from GitHub", GitBranchPlus],
  ["/admin/profile", "Profile and contact", UserRound],
  ["/admin/experience", "Experience", BriefcaseBusiness],
  ["/admin/skills", "Skills", Layers],
  ["/admin/services", "Services", Wrench],
  ["/admin/text", "Headings and text", Type],
  ["/admin/seo", "Search and sharing", Search],
  ["/admin/media", "Files", Images],
  ["/admin/messages", "Messages", Inbox],
  ["/admin/history", "History", History],
] as const;

export function Sidebar({ unread }: { unread: number }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const item = "flex min-h-11 w-full items-center gap-3 rounded-md px-3 text-base font-medium transition-colors";
  return (
    <div className="bg-night text-white lg:fixed lg:inset-y-0 lg:left-0 lg:w-64 lg:overflow-y-auto">
      <div className="flex items-center justify-between px-5 py-4 lg:px-6 lg:pt-7">
        <Link href="/admin" className="flex items-center gap-2.5 text-lg font-bold">
          <StarMark className="size-6 text-saffron" /> Portfolio CMS
        </Link>
        <button type="button" className="flex size-11 items-center justify-center lg:hidden" aria-expanded={open} aria-controls="admin-menu" onClick={() => setOpen(!open)}>
          {open ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
          <span className="sr-only">{open ? "Close menu" : "Open menu"}</span>
        </button>
      </div>
      <nav id="admin-menu" aria-label="CMS" className={`${open ? "block" : "hidden"} px-3 pb-6 lg:block`}>
        <ul className="space-y-0.5">
          {LINKS.map(([href, label, Icon]) => {
            const current = href === "/admin" || href === "/admin/crm" ? pathname === href : pathname.startsWith(href);
            return (
              <li key={href}>
                <Link href={href} onClick={() => setOpen(false)} aria-current={current ? "page" : undefined} className={`${item} ${current ? "bg-white text-ink" : "hover:bg-white/10"}`}>
                  <Icon size={18} aria-hidden="true" />
                  <span className="flex-1">{label}</span>
                  {href === "/admin/messages" && unread > 0 && (
                    <span className="rounded-full bg-saffron px-2 text-sm font-bold text-ink">
                      {unread}
                      <span className="sr-only"> unread</span>
                    </span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
        <div className="mt-5 space-y-0.5 border-t border-white/20 pt-5">
          <a href="/" target="_blank" className={`${item} hover:bg-white/10`}>
            <ExternalLink size={18} aria-hidden="true" /> Open the site
          </a>
          <form action={logout}>
            <button className={`${item} hover:bg-white/10`}>
              <LogOut size={18} aria-hidden="true" /> Sign out
            </button>
          </form>
        </div>
      </nav>
    </div>
  );
}
