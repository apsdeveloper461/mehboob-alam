import Link from "next/link";
import { PageTitle } from "@/components/admin/panel";
import { CrmSetup } from "@/components/admin/crm/bits";
import { JourneySettingsForm } from "@/components/admin/crm/journey-settings";
import { Section } from "@/components/blocks/page";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { requireAdmin } from "@/lib/auth";
import { getContent } from "@/lib/content";
import { crmConnected } from "@/lib/crm/db";
import { JOURNEY_STEPS, type JourneyStepKey } from "@/lib/crm/journey";
import { getJourneySettings } from "@/lib/crm/journey-steps";
import { mailReady } from "@/lib/crm/mail";

export const metadata = { title: "Automatic steps" };

/** When each step of the journey counts as done. */
const DONE_WHEN: Record<JourneyStepKey, string> = {
  lead: "They're in the CRM.",
  proposal: "They accept a proposal, or you record a sale (such as a Fiverr or Upwork order).",
  contract: "They sign the contract. Fiverr and Upwork orders skip it.",
  deposit: "You mark their first payment paid.",
  progress: "Every job on the sale is delivered, or the whole project is.",
  delivered: "You mark the project delivered.",
  paid: "Every payment is marked paid.",
  closed: "All of the above.",
};

export default async function AutomaticStepsPage() {
  await requireAdmin();
  if (!crmConnected()) return <CrmSetup />;
  const [settings, content] = await Promise.all([getJourneySettings(), getContent()]);
  return (
    <>
      <PageTitle
        title="Automatic steps"
        actions={
          <Button asChild variant="outline">
            <Link href="/admin/crm/clients">See clients</Link>
          </Button>
        }
      >
        What happens by itself as a client moves from proposal to final payment. Each step notes what it did in the lead&apos;s history. Switch off any you&apos;d rather do by hand.
      </PageTitle>
      {!mailReady() && (
        <Alert className="mb-6">
          <AlertTitle>Email isn&apos;t set up yet</AlertTitle>
          <AlertDescription>Until it is, the steps that send email note in the lead&apos;s history what to send yourself, and the morning list isn&apos;t sent.</AlertDescription>
        </Alert>
      )}
      <div className="grid items-start gap-6 lg:grid-cols-[3fr_2fr]">
        <Section title="Switches">
          <JourneySettingsForm settings={settings} alertFallback={content.profile.email} />
        </Section>
        <Section title="The journey" description="Every client goes through these steps. The Clients page shows where each one is.">
          <ol className="flex flex-col gap-3">
            {JOURNEY_STEPS.map(([key, label], i) => (
              <li key={key} className="grid grid-cols-[1.5rem_1fr] gap-x-2">
                <span className="text-sm font-semibold tabular-nums text-muted-foreground">{i + 1}</span>
                <span className="flex flex-col">
                  <span className="font-semibold">{label}</span>
                  <span className="text-sm text-muted-foreground">Done when: {DONE_WHEN[key].charAt(0).toLowerCase() + DONE_WHEN[key].slice(1)}</span>
                </span>
              </li>
            ))}
          </ol>
        </Section>
      </div>
    </>
  );
}
