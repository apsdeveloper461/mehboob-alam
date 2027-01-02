import { ChevronDownIcon } from "lucide-react";
import { Ledger } from "@/components/admin/crm/ledger";
import { StatusBadge, type Tone } from "@/components/blocks/status";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { Breakdown } from "@/lib/crm/money";
import { money } from "@/lib/crm/money";
import type { Payout } from "@/lib/crm/people";
import { formatDay, stageLabel } from "@/lib/crm/schema";

/** Pieces shared by the portal dashboards. */

const STAGE_TONE: Record<string, Tone> = { new: "pending", contacted: "pending", replied: "info", call_booked: "info", proposal_sent: "info", won: "success", lost: "neutral" };

export function StageBadge({ stage }: { stage: string }) {
  return <StatusBadge tone={STAGE_TONE[stage] ?? "neutral"}>{stageLabel(stage)}</StatusBadge>;
}

/** A sale's full money, folded away until asked for. */
export function MoneyFold({ breakdown, paidCents, label = "See the money on this sale" }: { breakdown: Breakdown; paidCents: number; label?: string }) {
  return (
    <Collapsible>
      <CollapsibleTrigger asChild>
        <Button variant="link" className="group h-auto p-0">
          {label}
          <ChevronDownIcon data-icon="inline-end" className="transition-transform group-data-[state=open]:rotate-180" />
        </Button>
      </CollapsibleTrigger>
      <CollapsibleContent className="pt-4">
        <Ledger breakdown={breakdown} paidCents={paidCents} ownerLabel="Kept by the business" />
      </CollapsibleContent>
    </Collapsible>
  );
}

export function PayoutTable({ payouts }: { payouts: Payout[] }) {
  if (!payouts.length) return <p className="text-muted-foreground">No payouts yet.</p>;
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Paid on</TableHead>
          <TableHead>Through</TableHead>
          <TableHead>Receipt</TableHead>
          <TableHead className="text-right">Amount</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {payouts.map((p) => (
          <TableRow key={p.id}>
            <TableCell className="whitespace-nowrap">{formatDay(p.paid_on)}</TableCell>
            <TableCell>{p.method || "—"}</TableCell>
            <TableCell>
              <span className="flex flex-wrap gap-x-3 gap-y-1">
                <a href={`/payout/${p.token}`} className="font-medium underline underline-offset-4">
                  {p.receipt_no ?? "Receipt"}
                </a>
                {p.proof_path && (
                  <a href={`/portal/payouts/${p.id}/proof`} target="_blank" rel="noopener" className="underline underline-offset-4">
                    Proof
                  </a>
                )}
              </span>
            </TableCell>
            <TableCell className="text-right tabular-nums">{money(p.amount_cents)}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
