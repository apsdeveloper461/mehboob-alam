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

/** The groups you opened or closed yourself, kept in this browser. */
const CHOSEN = "admin-menu-groups";

/** The admin menu: shadcn's sidebar in the night blue of the brand. It folds to icons (Ctrl+B) and opens as a sheet on phones. */
export function AppSidebar({ unread }: { unread: number }) {
  const pathname = usePathname();
  const { isMobile, setOpenMobile, state } = useSidebar();
  const close = () => isMobile && setOpenMobile(false);
  // Groups start closed. The one holding this page opens whenever you arrive in it, and a
  // group you opened or closed yourself stays that way. Your choices are read after the
  // first paint, so the server and the browser draw the same menu.
  const [chosen, setChosen] = useState<Record<string, boolean>>({});
  useEffect(() => {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(CHOSEN) ?? "{}");
      if (saved && typeof saved === "object" && !Array.isArray(saved)) {
        setChosen(Object.fromEntries(Object.entries(saved).filter((e): e is [string, boolean] => typeof e[1] === "boolean")));
      }
    } catch {
      // A damaged value just means the groups start closed.
    }
  }, []);
  const here = findPage(pathname)?.group.title ?? null;
  // Closing the group you're in lasts until you go to a page in another group.
  const [closedHere, setClosedHere] = useState(false);
  useEffect(() => setClosedHere(false), [here]);
  const choose = (title: string, open: boolean) => {
    if (title === here) setClosedHere(!open);
    setChosen((list) => {
      const next = { ...list, [title]: open };
      try {
        localStorage.setItem(CHOSEN, JSON.stringify(next));
      } catch {
        // Private windows can refuse; the group still opens or closes for now.
      }
      return next;
    });
  };
  // Folded to icons, every group shows, as there are no headings to open.
  const iconsOnly = state === "collapsed" && !isMobile;
  const isOpen = (title: string | null) => iconsOnly || !title || (title === here ? !closedHere : chosen[title] === true);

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
          return (
            <Collapsible key={title ?? "top"} open={isOpen(title)} onOpenChange={(next) => title && choose(title, next)} className="group/collapsible">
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
