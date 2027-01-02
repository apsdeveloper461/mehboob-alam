import Link from "next/link";
import { BadgeDollarSign, ChevronRight, FileClock, Hammer, Handshake, MailX, Signature, Wallet, type LucideIcon } from "lucide-react";
import { JourneyBar } from "@/components/blocks/journey-bar";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from "@/components/ui/item";
import { ATTENTION_KINDS, journeyLabel, type AttentionItem, type AttentionKind, type Journey } from "@/lib/crm/journey";

/* ------------------------------------------------------------ The journey */

/** Where a client is, and what's next with the button to do it. Used on the lead's page. */
export function JourneyCard({ journey, className }: { journey: Journey; className?: string }) {
  const { next } = journey;
  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle>{journey.current === "closed" ? "Closed" : `Next: ${journeyLabel(journey.current)}`}</CardTitle>
        <CardDescription>
          {next.text}
        </CardDescription>
        {next.action && (
          <CardAction>
            <Button asChild size="sm" variant={next.waiting ? "outline" : "default"}>
              <Link href={next.action.href}>{next.action.label}</Link>
            </Button>
          </CardAction>
        )}
      </CardHeader>
      <CardContent>
        <JourneyBar steps={journey.steps} />
      </CardContent>
    </Card>
  );
}

/* ------------------------------------------------------------ Needs attention */

const KIND_ICON: Record<AttentionKind, LucideIcon> = {
  says_paid: BadgeDollarSign,
  late_invoice: Wallet,
  unsigned: Signature,
  proposal_ending: FileClock,
  late_job: Hammer,
  partner_lead: Handshake,
  email_failed: MailX,
};

/** What's going wrong, grouped by kind, each linking to where you fix it. `limit` shows the first few. */
export function AttentionList({ items, limit }: { items: AttentionItem[]; limit?: number }) {
  if (!items.length) return <p className="text-muted-foreground">Nothing needs you right now: no late invoices, unsigned contracts, late jobs or failed emails.</p>;
  const shown = limit ? items.slice(0, limit) : items;
  return (
    <div className="flex flex-col gap-4">
      {ATTENTION_KINDS.map(([kind, heading]) => {
        const here = shown.filter((i) => i.kind === kind);
        if (!here.length) return null;
        const Icon = KIND_ICON[kind];
        const total = items.filter((i) => i.kind === kind).length;
        return (
          <section key={kind} aria-label={heading} className="flex flex-col gap-1">
            <h3 className="text-sm font-semibold">
              {heading} <span className="font-normal text-muted-foreground">({total})</span>
            </h3>
            <ItemGroup className="-mx-2">
              {here.map((item) => (
                <Item key={`${item.kind}-${item.href}-${item.title}`} asChild size="sm">
                  <Link href={item.href}>
                    <ItemMedia variant="icon">
                      <Icon aria-hidden />
                    </ItemMedia>
                    <ItemContent>
                      <ItemTitle>{item.title}</ItemTitle>
                      <ItemDescription>{item.detail}</ItemDescription>
                    </ItemContent>
                    <ItemActions>
                      <ChevronRight aria-hidden className="size-4 text-muted-foreground" />
                    </ItemActions>
                  </Link>
                </Item>
              ))}
            </ItemGroup>
          </section>
        );
      })}
      {limit && items.length > limit && <p className="text-sm text-muted-foreground">And {items.length - limit} more.</p>}
    </div>
  );
}
