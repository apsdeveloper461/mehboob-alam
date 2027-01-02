import { ExternalLinkIcon, LinkIcon, UsersIcon } from "lucide-react";
import Link from "next/link";
import { JourneyBar } from "@/components/blocks/journey-bar";
import { EmptyState, PageHeader, Section, StatCard, StatGrid } from "@/components/blocks/page";
import { StatusBadge } from "@/components/blocks/status";
import { MoneyFold, PayoutTable, StageBadge } from "@/components/portal/blocks";
import { PartnerLeadForm } from "@/components/portal/portal-ui";
import { Button } from "@/components/ui/button";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "@/components/ui/item";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { money } from "@/lib/crm/money";
import { formatDay, usd } from "@/lib/crm/schema";
import { firstName } from "@/lib/emails";
import { BOOKING_URL } from "@/lib/offer";
import type { ClientProject, PartnerDashboard } from "@/lib/portal/data";
import { paymentState } from "@/lib/portal/view";

/** The portal dashboards as markup only: the pages load the data, so these can be previewed with made-up rows. */

export function PartnerView({ name, data }: { name: string; data: PartnerDashboard }) {
  const { leads, sales, money: mine } = data;
  const b = mine.balance;
  const won = leads.filter((l) => l.stage === "won").length;

  return (
    <>
      <PageHeader title={`Hi ${firstName(name)}`} description="The leads you sent, the sales they became, and what you earned from them." />
      <StatGrid>
        <StatCard label="Leads sent" value={leads.length} detail={`${won} became ${won === 1 ? "a client" : "clients"}`} />
        <StatCard label="Earned" value={money(b.earned)} detail="From every sale you brought, once the client pays in full" />
        <StatCard label="Owed to you now" value={money(b.toPay)} detail={b.toCome > 0 ? `${money(b.toCome)} more as clients pay` : "Earned so far, less what you were paid"} />
        <StatCard label="Paid to you" value={money(b.paid)} detail={`${mine.payouts.length} payout${mine.payouts.length === 1 ? "" : "s"}`} />
      </StatGrid>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <Section title="Send a lead" description="If we already know them, you'll be told, and they won't be added twice. The first to bring a lead gets the credit.">
          <PartnerLeadForm />
        </Section>
        <Section title="Your leads" description="Where each one is. Notes about them stay private.">
          {leads.length ? (
            <ItemGroup className="max-h-[32rem] overflow-y-auto">
              {leads.map((lead) => (
                <Item key={lead.id} size="sm">
                  <ItemContent>
                    <ItemTitle>{[lead.name, lead.business].filter(Boolean).join(", ")}</ItemTitle>
                    <ItemDescription>Sent {formatDay(lead.created_at.slice(0, 10))}</ItemDescription>
                  </ItemContent>
                  <ItemActions>
                    <StageBadge stage={lead.stage} />
                  </ItemActions>
                </Item>
              ))}
            </ItemGroup>
          ) : (
            <EmptyState icon={UsersIcon} title="No leads yet" description="Send your first one with the form." />
          )}
        </Section>
      </div>

      <Section title="Your sales" description="Each sale a lead of yours became, with every fee and cost, and your commission.">
        {sales.length ? (
          <div className="flex flex-col divide-y">
            {sales.map((sale) => (
              <div key={sale.id} className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
                  <div className="min-w-0">
                    <p className="font-semibold">{sale.title}</p>
                    <p className="text-sm text-muted-foreground">
                      {sale.lead_name}, closed {formatDay(sale.closed_on)}, {money(sale.price_cents)}
                    </p>
                  </div>
                  <p className="text-right">
                    <span className="block font-semibold tabular-nums">{money(sale.mine)} to you</span>
                    <span className="text-sm text-muted-foreground tabular-nums">{money(sale.owed)} owed so far</span>
                  </p>
                </div>
                <MoneyFold breakdown={sale.breakdown} paidCents={sale.paid_cents} />
              </div>
            ))}
          </div>
        ) : (
          <p className="text-muted-foreground">None yet. When a lead of yours buys, the sale shows here with your commission.</p>
        )}
      </Section>

      <Section title="Payouts" description="Money paid to you, each with its receipt and, when added, the proof of payment.">
        <PayoutTable payouts={mine.payouts} />
      </Section>
    </>
  );
}

export function ClientView({ projects, today }: { projects: ClientProject[]; today: string }) {
  return (
    <>
      {projects.map((p, i) => {
        const total = p.payments.reduce((sum, x) => sum + x.amount_usd, 0);
        const paid = p.payments.filter((x) => x.status === "paid").reduce((sum, x) => sum + x.amount_usd, 0);
        return (
          <div key={p.id} className="flex flex-col gap-6">
            {i > 0 && <hr className="my-4" />}
            <PageHeader title={p.business || p.name} description={p.sales.map((s) => s.title).join(", ") || "Your project"} />
            <Section
              title="Where your project is"
              description={p.journey.next.text}
              action={
                p.journey.next.action && (
                  <Button asChild size="sm">
                    <Link href={p.journey.next.action.href}>{p.journey.next.action.label}</Link>
                  </Button>
                )
              }
            >
              <JourneyBar steps={p.journey.steps} />
            </Section>
            <StatGrid>
              <StatCard
                label="Where it stands"
                value={<StatusBadge tone={p.status.tone}>{p.status.label}</StatusBadge>}
                detail={p.deliveredOn ? `Delivered ${formatDay(p.deliveredOn)}` : "I'll email you at each step"}
              />
              <StatCard
                label="Price"
                value={money(p.sales.reduce((sum, s) => sum + s.price_cents, 0))}
                detail={p.sales.length === 1 ? p.sales[0].package || "Fixed price" : `${p.sales.length} parts`}
              />
              <StatCard label="Paid" value={usd(paid)} progress={total ? (paid / total) * 100 : undefined} detail={total ? `of ${usd(total)}` : "Nothing due yet"} />
              <StatCard label="Still to pay" value={usd(Math.max(0, total - paid))} detail="Only as each part is ready" />
            </StatGrid>

            <div className="grid items-start gap-6 lg:grid-cols-2">
              <Section title="Payments" description="Each part of the price, and when it's due. Open an invoice to see how to pay; once it's paid, it's your receipt.">
                {p.payments.length ? (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Part</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="text-right">Amount</TableHead>
                        <TableHead>
                          <span className="sr-only">Invoice</span>
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {p.payments.map((pay) => {
                        const state = paymentState(pay, today, formatDay);
                        return (
                          <TableRow key={pay.id}>
                            <TableCell>{pay.label}</TableCell>
                            <TableCell>
                              <StatusBadge tone={state.tone}>{state.label}</StatusBadge>
                            </TableCell>
                            <TableCell className="text-right tabular-nums">{usd(pay.amount_usd)}</TableCell>
                            <TableCell className="text-right">
                              {pay.token && (
                                <Link href={`/invoice/${pay.token}`} className="whitespace-nowrap font-medium underline underline-offset-4">
                                  {pay.status === "paid" ? "Receipt" : "Invoice"}
                                  <span className="sr-only"> {pay.invoice_no}</span>
                                </Link>
                              )}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                ) : (
                  <p className="text-muted-foreground">No payments yet.</p>
                )}
              </Section>

              <Section title="Your links" description="Your site, your files, and anything else delivered.">
                {p.links.length ? (
                  <ItemGroup>
                    {p.links.map((link) => (
                      <Item key={link.id} size="sm" asChild>
                        <a href={link.url} target="_blank" rel="noopener noreferrer">
                          <ItemContent>
                            <ItemTitle>{link.label}</ItemTitle>
                            <ItemDescription className="truncate">{link.url.replace(/^https?:\/\/(www\.)?/, "")}</ItemDescription>
                          </ItemContent>
                          <ItemActions>
                            <ExternalLinkIcon aria-hidden className="size-4" />
                          </ItemActions>
                        </a>
                      </Item>
                    ))}
                  </ItemGroup>
                ) : (
                  <EmptyState icon={LinkIcon} title="Nothing here yet" description="Links to your site and files show here as the work is delivered." />
                )}
              </Section>
            </div>

            <Section
              title="What you agreed"
              description={
                p.contracts.some((c) => c.status === "sent")
                  ? "Your agreement is ready to sign. Read it through, then sign on its page."
                  : p.proposals.length || p.contracts.length
                    ? "The proposal you accepted and your signed agreement, with the full scope."
                    : undefined
              }
            >
              <div className="flex flex-wrap gap-3">
                {p.contracts.map((contract) =>
                  contract.status === "sent" ? (
                    <Button key={contract.token} asChild>
                      <Link href={`/contract/${contract.token}`}>Read and sign “{contract.title}”</Link>
                    </Button>
                  ) : (
                    <Button key={contract.token} variant="outline" asChild>
                      <Link href={`/contract/${contract.token}`}>Signed agreement: “{contract.title}”</Link>
                    </Button>
                  ),
                )}
                {p.proposals.map((proposal) => (
                  <Button key={proposal.token} variant="outline" asChild>
                    <Link href={`/proposal/${proposal.token}`}>Read “{proposal.title}”</Link>
                  </Button>
                ))}
                <Button asChild>
                  <a href={BOOKING_URL} target="_blank" rel="noopener">
                    Book a call about it
                  </a>
                </Button>
              </div>
              <p className="mt-4 text-muted-foreground">Questions any time: reply to any email from me.</p>
            </Section>
          </div>
        );
      })}
      {!projects.length && <PageHeader title="Your project" description="Nothing to show yet." />}
    </>
  );
}
