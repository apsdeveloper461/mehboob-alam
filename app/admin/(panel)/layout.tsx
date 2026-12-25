import { Sidebar } from "@/components/admin/sidebar";
import { requireAdmin } from "@/lib/auth";
import { storageMode } from "@/lib/content/storage";
import { countUnread } from "@/lib/messages";

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  return (
    <>
      <Sidebar unread={await countUnread()} />
      <main className="min-h-dvh px-5 py-8 md:px-10 md:py-10 lg:ml-64">
        {storageMode === "none" && (
          <p role="alert" className="mb-8 rounded-md bg-pomegranate px-5 py-4 font-semibold text-white">
            Changes can&rsquo;t be saved yet. Connect a Blob store to this project in Vercel, then redeploy.
          </p>
        )}
        {children}
      </main>
    </>
  );
}
