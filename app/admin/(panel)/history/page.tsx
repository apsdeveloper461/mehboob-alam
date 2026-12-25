import { HistoryList } from "@/components/admin/history-list";
import { PageTitle } from "@/components/admin/panel";
import { requireAdmin } from "@/lib/auth";
import { listVersions } from "@/lib/content";

export const metadata = { title: "History" };

export default async function HistoryPage() {
  await requireAdmin();
  return (
    <>
      <PageTitle title="History">Every save keeps the version before it, up to the last 30. Going back is itself a save, so you can undo that too.</PageTitle>
      <HistoryList versions={await listVersions()} />
    </>
  );
}
