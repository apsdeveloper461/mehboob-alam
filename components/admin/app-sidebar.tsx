"use client";

import { ChevronDown, ExternalLink, LogOut } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type PointerEvent } from "react";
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

/** How long the mouse rests on a group before it opens, and how long after it leaves the menu before they close. */
const OPEN_AFTER = 150;
const CLOSE_AFTER = 250;

/** The admin menu: shadcn's sidebar in the night blue of the brand. It folds to icons (Ctrl+B) and opens as a sheet on phones. */
export function AppSidebar({ unread }: { unread: number }) {
  const pathname = usePathname();
  const { isMobile, setOpenMobile, state } = useSidebar();
  const close = () => isMobile && setOpenMobile(false);
  // A group opens when the mouse rests on it. Groups opened that way stay open while the mouse
  // is in the menu, so nothing jumps up under it, and close together when it leaves the menu.
  // The group holding this page stays open, so after you click a page its group stays put.
  // Clicking a heading keeps that group open or closed until you go to another page: that is
  // also how keyboards and touch screens, which have no hover, open a group.
  const here = findPage(pathname)?.group.title ?? null;
  const [hovered, setHovered] = useState<string[]>([]);
  const [pins, setPins] = useState<{ path: string; open: Record<string, boolean> }>({ path: pathname, open: {} });
  const pinned = pins.path === pathname ? pins.open : {};
  const pin = (title: string, open: boolean | null) =>
    setPins((p) => {
      const list = p.path === pathname ? { ...p.open } : {};
      if (open === null) delete list[title];
      else list[title] = open;
      return { path: pathname, open: list };
    });

  // Folded to icons, every group shows, as there are no headings to open.
  const iconsOnly = state === "collapsed" && !isMobile;
  const hoverable = !isMobile && !iconsOnly;
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const later = (run: () => void, ms: number) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(run, ms);
  };
  const enter = (title: string) => (event: PointerEvent) => {
    if (!hoverable || event.pointerType !== "mouse") return;
    later(() => {
      setHovered((list) => (list.includes(title) ? list : [...list, title]));
      // A group you closed by clicking opens again the next time the mouse comes back to it.
      if (pinned[title] === false) pin(title, null);
    }, OPEN_AFTER);
  };
  const leaveMenu = (event: PointerEvent) => {
    if (event.pointerType !== "mouse") return;
    later(() => setHovered([]), CLOSE_AFTER);
  };
  const choose = (title: string, open: boolean) => {
    clearTimeout(timer.current);
    if (!open) setHovered((list) => list.filter((t) => t !== title));
    pin(title, open);
  };
  const isOpen = (title: string | null) => iconsOnly || !title || (pinned[title] ?? (title === here || (hoverable && hovered.includes(title))));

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

      <SidebarContent onPointerLeave={leaveMenu}>
        {NAV.map((group) => {
          const title = group.title;
          return (
            <Collapsible
              key={title ?? "top"}
              open={isOpen(title)}
              onOpenChange={(next) => title && choose(title, next)}
              onPointerEnter={title ? enter(title) : undefined}
              className="group/collapsible"
            >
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
                              <Link
                                href={href}
                                onClick={() => {
                                  close();
                                  // Its group stays open while the page loads, and after that because the page is in it.
                                  if (title) pin(title, true);
                                }}
                                aria-current={current ? "page" : undefined}
                              >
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
