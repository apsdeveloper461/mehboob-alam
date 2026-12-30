import { PageTitle } from "@/components/admin/panel";
import { Devices, TwoStep } from "@/components/admin/security-ui";
import { listSessions, requireAdmin } from "@/lib/auth";
import { twoStepStatus } from "@/lib/two-step";

export const metadata = { title: "Sign-in and devices" };

export default async function SecurityPage({ searchParams }: { searchParams: Promise<{ used?: string }> }) {
  await requireAdmin();
  const [sessions, status, { used }] = await Promise.all([listSessions(), twoStepStatus(), searchParams]);
  return (
    <>
      <PageTitle title="Sign-in and devices">Who can get into this CMS, and from where. Your password itself is changed on your computer with npm run admin:password, which also signs out every device.</PageTitle>
      <div className="flex flex-col gap-6">
        <TwoStep status={status} usedRecovery={used === "recovery"} />
        <Devices sessions={sessions} />
      </div>
    </>
  );
}
