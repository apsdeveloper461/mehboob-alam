import Link from "next/link";
import { StatusBadge, type Tone } from "@/components/blocks/status";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { journeyLabel, type Journey } from "@/lib/crm/journey";
import type { ClientRow } from "@/lib/crm/journey-steps";
import { money } from "@/lib/crm/money";
import { formatDay, usd } from "@/lib/crm/schema";

const CONTRACT: Record<Journey["contract"], [Tone, string]> = {
  signed: ["success", "Signed"],
  sent: ["pending", "Waiting to sign"],
  draft: ["neutral", "Draft"],
  none: ["neutral", "None yet"],
  "not needed": ["neutral", "Not needed"],
};

/** Each client with their step, contract, what they still owe and what's next. */
export function ClientsTable({ clients }: { clients: ClientRow[] }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead className="pl-6">Client</TableHead>
          <TableHead>Next step</TableHead>
          <TableHead>Contract</TableHead>
          <TableHead className="text-right">Still to pay</TableHead>
          <TableHead className="pr-6">What to do</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {clients.map((c) => (
          <ClientLine key={c.lead.id} client={c} />
        ))}
      </TableBody>
    </Table>
  );
}

function ClientLine({ client: { lead, journey, title, price_cents, lastPaid } }: { client: ClientRow }) {
  const [tone, word] = CONTRACT[journey.contract];
  const closed = journey.current === "closed";
  return (
    <TableRow>
      <TableCell className="pl-6 align-top">
        <Link href={`/admin/crm/leads/${lead.id}`} className="font-semibold underline-offset-4 hover:underline">
          {lead.name}
        </Link>
        <span className="block max-w-[28ch] truncate text-sm text-muted-foreground">{[lead.business, title].filter(Boolean).join(": ") || "No sale recorded yet"}</span>
        {price_cents > 0 && <span className="block text-sm text-muted-foreground tabular-nums">{money(price_cents)}</span>}
      </TableCell>
      <TableCell className="align-top">
        <StatusBadge tone={closed ? "success" : journey.next.waiting ? "pending" : "info"}>{closed ? "Closed" : journeyLabel(journey.current)}</StatusBadge>
      </TableCell>
      <TableCell className="align-top">
        <StatusBadge tone={tone}>{word}</StatusBadge>
      </TableCell>
      <TableCell className="text-right align-top tabular-nums">
        {usd(journey.due)}
        {lastPaid && <span className="block text-sm text-muted-foreground">Last paid {formatDay(lastPaid)}</span>}
      </TableCell>
      <TableCell className="min-w-64 pr-6 align-top whitespace-normal">
        <p className="text-sm">{journey.next.text}</p>
        {journey.next.action && (
          <Button asChild size="sm" variant={journey.next.waiting ? "ghost" : "outline"} className="mt-2">
            <Link href={journey.next.action.href}>{journey.next.action.label}</Link>
          </Button>
        )}
      </TableCell>
    </TableRow>
  );
}
