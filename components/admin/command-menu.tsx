"use client";

import { ExternalLink, FolderPlus, Search, UserPlus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from "@/components/ui/command";
import { Kbd, KbdGroup } from "@/components/ui/kbd";
import { NAV } from "./nav";

const ACTIONS = [
  { href: "/admin/crm/leads/new", label: "Add a lead", icon: UserPlus },
  { href: "/admin/projects/new", label: "Add a project", icon: FolderPlus },
];

/** Jump to any admin page or start a common task. Opens with Ctrl+K (⌘K on a Mac) or the search button. */
export function CommandMenu() {
  const [open, setOpen] = useState(false);
  const router = useRouter();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const go = (href: string) => {
    setOpen(false);
    router.push(href);
  };

  return (
    <>
      <Button
        variant="outline"
        onClick={() => setOpen(true)}
        className="min-w-0 flex-1 justify-start gap-2 text-muted-foreground sm:w-64 sm:flex-none"
        aria-keyshortcuts="Control+K Meta+K"
      >
        <Search data-icon="inline-start" />
        <span className="flex-1 text-left">Search the admin</span>
        <KbdGroup className="hidden sm:inline-flex">
          <Kbd>Ctrl</Kbd>
          <Kbd>K</Kbd>
        </KbdGroup>
      </Button>
      <CommandDialog
        open={open}
        onOpenChange={setOpen}
        title="Search the admin"
        description="Go to a page or start a task"
      >
        <Command>
          <CommandInput placeholder="Go to a page or start a task" />
          <CommandList>
            <CommandEmpty>
              Nothing matches. Try a page name such as Leads.
            </CommandEmpty>
            <CommandGroup heading="Start">
              {ACTIONS.map(({ href, label, icon: Icon }) => (
                <CommandItem key={href} value={label} onSelect={() => go(href)}>
                  <Icon aria-hidden="true" />
                  {label}
                </CommandItem>
              ))}
              <CommandItem
                value="Open the site"
                onSelect={() => {
                  setOpen(false);
                  window.open("/", "_blank", "noopener");
                }}
              >
                <ExternalLink aria-hidden="true" />
                Open the site
                <CommandShortcut>New tab</CommandShortcut>
              </CommandItem>
            </CommandGroup>
            {NAV.map((group) => (
              <div key={group.title ?? "top"}>
                <CommandSeparator />
                <CommandGroup heading={group.title ?? "Pages"}>
                  {group.items.map(({ href, label, icon: Icon, keywords }) => (
                    <CommandItem
                      key={href}
                      value={label}
                      keywords={keywords?.split(" ")}
                      onSelect={() => go(href)}
                    >
                      <Icon aria-hidden="true" />
                      {label}
                    </CommandItem>
                  ))}
                </CommandGroup>
              </div>
            ))}
          </CommandList>
        </Command>
      </CommandDialog>
    </>
  );
}
