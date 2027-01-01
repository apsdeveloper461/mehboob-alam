"use client";

import { ChevronDown, ExternalLink, LogOut } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useFormStatus } from "react-dom";
import { logout } from "@/app/admin/actions";
import { StarMark } from "@/components/site/star-mark";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from "@/components/ui/sidebar";
import { Spinner } from "@/components/ui/spinner";
import { findPage, isCurrent, NAV } from "./nav";

/** Groups you folded away, kept in this browser. */
const FOLDED = "admin-menu-folded";

/** The admin menu: shadcn's sidebar in the night blue of the brand. It folds to icons (Ctrl+B) and opens as a sheet on phones. */
export function AppSidebar({ unread }: { unread: number }) {
  const pathname = usePathname();
  const { isMobile, setOpenMobile, state } = useSidebar();
  const close = () => isMobile && setOpenMobile(false);
  // Read after the first paint, so the server and the browser draw the same menu.
  const [folded, setFolded] = useState<string[]>([]);
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(FOLDED) ?? "[]");
      if (Array.isArray(saved)) setFolded(saved.filter((t): t is string => typeof t === "string"));
    } catch {
      // A damaged value just means every group starts open.
    }
  }, []);
  // The group of the page you're on opens, even if you folded it away before.
  const here = findPage(pathname)?.group.title;
  useEffect(() => {
    if (here) setFolded((list) => (list.includes(here) ? list.filter((t) => t !== here) : list));
  }, [here]);
  const fold = (title: string, open: boolean) =>
    setFolded((list) => {
      const next = open ? list.filter((t) => t !== title) : [...new Set([...list, title])];
      try {
        localStorage.setItem(FOLDED, JSON.stringify(next));
      } catch {
        // Private windows can refuse; the menu still folds for now.
      }
      return next;
    });
  // Folded to icons, every group shows, as there are no headings to open.
  const iconsOnly = state === "collapsed" && !isMobile;

  return (
    <Sidebar collapsible="icon" aria-label="Admin">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton asChild size="lg" tooltip="Overview">
              <Link href="/admin" onClick={close}>
                <span className="flex aspect-square size-8 items-center justify-center">
                  <StarMark className="size-6 text-sidebar-primary" />
                </span>
                <span className="text-base font-bold">Portfolio CMS</span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        {NAV.map((group) => {
          const title = group.title;
          const open = iconsOnly || !title || !folded.includes(title);
          return (
            <Collapsible key={title ?? "top"} open={open} onOpenChange={(next) => title && fold(title, next)} className="group/collapsible">
              <SidebarGroup>
                {title && (
                  <SidebarGroupLabel asChild>
                    <CollapsibleTrigger className="w-full cursor-pointer hover:bg-sidebar-accent hover:text-sidebar-accent-foreground">
                      {title}
                      <ChevronDown aria-hidden="true" className="ml-auto transition-transform group-data-[state=closed]/collapsible:-rotate-90" />
                    </CollapsibleTrigger>
                  </SidebarGroupLabel>
                )}
                <CollapsibleContent>
                  <SidebarGroupContent>
                    <SidebarMenu>
                      {group.items.map(({ href, label, icon: Icon }) => {
                        const current = isCurrent(href, pathname);
                        return (
                          <SidebarMenuItem key={href}>
                            <SidebarMenuButton asChild isActive={current} tooltip={label}>
                              <Link href={href} onClick={close} aria-current={current ? "page" : undefined}>
                                <Icon aria-hidden="true" />
                                <span>{label}</span>
                              </Link>
                            </SidebarMenuButton>
                            {href === "/admin/messages" && unread > 0 && (
                              <SidebarMenuBadge className="bg-sidebar-primary text-sidebar-primary-foreground peer-hover/menu-button:text-sidebar-primary-foreground peer-data-active/menu-button:text-sidebar-primary-foreground">
                                {unread}
                                <span className="sr-only"> unread</span>
                              </SidebarMenuBadge>
                            )}
                          </SidebarMenuItem>
                        );
                      })}
                    </SidebarMenu>
                  </SidebarGroupContent>
                </CollapsibleContent>
              </SidebarGroup>
            </Collapsible>
          );
        })}
      </SidebarContent>

      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton asChild tooltip="Open the site">
              <a href="/" target="_blank" rel="noopener">
                <ExternalLink aria-hidden="true" />
                <span>Open the site</span>
              </a>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <form action={logout}>
              <SignOutButton />
            </form>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}

/** Sign out, greyed out with a spinner until the server has ended the session. */
function SignOutButton() {
  const { pending } = useFormStatus();
  return (
    <SidebarMenuButton type="submit" tooltip="Sign out" disabled={pending} aria-busy={pending || undefined}>
      {pending ? <Spinner aria-hidden="true" /> : <LogOut aria-hidden="true" />}
      <span>{pending ? "Signing out" : "Sign out"}</span>
    </SidebarMenuButton>
  );
}
