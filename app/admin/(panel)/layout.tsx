import { cookies } from "next/headers";
import { AppSidebar } from "@/components/admin/app-sidebar";
import { TopBar } from "@/components/admin/top-bar";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { requireAdmin } from "@/lib/auth";
import { storageMode } from "@/lib/content/storage";
import { PANEL_THEME_COOKIE, toPanelTheme } from "@/lib/panel-theme";
import { countUnread } from "@/lib/messages";

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  const [unread, jar] = await Promise.all([countUnread(), cookies()]);
  // The sidebar remembers whether it was folded to icons.
  const open = jar.get("sidebar_state")?.value !== "false";
  return (
    <SidebarProvider defaultOpen={open}>
      <AppSidebar unread={unread} />
      {/* min-w-0 lets the content column shrink to the space beside the sidebar instead of growing to its widest child. */}
      <SidebarInset className="min-w-0">
        <TopBar theme={toPanelTheme(jar.get(PANEL_THEME_COOKIE)?.value)} />
        <div className="w-full min-w-0 flex-1 px-4 py-6 md:px-8 md:py-8">
          {storageMode === "none" && (
            <Alert variant="destructive" className="mb-8">
              <AlertTitle>Changes can&rsquo;t be saved yet</AlertTitle>
              <AlertDescription>Run npm run admin:crm to connect Supabase, then redeploy.</AlertDescription>
            </Alert>
          )}
          {children}
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
