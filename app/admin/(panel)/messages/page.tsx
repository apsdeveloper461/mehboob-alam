import { MessageList } from "@/components/admin/message-list";
import { PageTitle } from "@/components/admin/panel";
import { requireAdmin } from "@/lib/auth";
import { listMessages } from "@/lib/messages";

export const metadata = { title: "Messages" };

export default async function MessagesPage() {
  await requireAdmin();
  return (
    <>
      <PageTitle title="Messages">Everything sent through the contact form.</PageTitle>
      <MessageList items={await listMessages()} />
    </>
  );
}
