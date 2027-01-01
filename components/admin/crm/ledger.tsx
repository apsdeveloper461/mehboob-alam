import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import { lineKindLabel, money, percent, type Breakdown } from "@/lib/crm/money";
import { cn } from "@/lib/utils";

/**
 * A sale's money, line by line. Used on the admin sale page and, with other
 * people's names swapped for their roles, in a partner's portal.
 */

/* ---------------------------------------------------------- Breakdown */

function Row({ label, detail, value, strong, minus, className }: { label: React.ReactNode; detail?: React.ReactNode; value: number; strong?: boolean; minus?: boolean; className?: string }) {
  return (
    <div className={cn("flex items-baseline justify-between gap-4 py-1.5", className)}>
      <dt className={cn("min-w-0", strong ? "font-semibold" : "text-muted-foreground")}>
        {label}
        {detail && <span className="ml-2 text-sm text-muted-foreground">{detail}</span>}
      </dt>
      <dd className={cn("shrink-0 tabular-nums", strong && "text-lg font-semibold")}>{minus && value > 0 ? money(-value) : money(value)}</dd>
    </div>
  );
}

/** Sale price, each fee, tax and cost, then net profit and what's left for you. */
export function Ledger({ breakdown: b, paidCents, ownerLabel = "Your share" }: { breakdown: Breakdown; paidCents: number; /** The last line: what's left for the business. */ ownerLabel?: string }) {
  const received = b.price > 0 ? Math.min(1, paidCents / b.price) : 0;
  return (
    <div className="flex flex-col gap-4">
      <dl>
        <Row label="Sale price" value={b.price} strong />
        {b.lines.map((line, i) => (
          <Row key={line.id ?? i} label={line.label} detail={line.percent_bp != null ? `${percent(line.percent_bp)} of sale` : lineKindLabel(line.kind)} value={line.amount} minus />
        ))}
        {b.work.map((s, i) => (
          <Row key={`w${i}`} label={s.label} detail={s.detail?.toLowerCase() ?? "work"} value={s.amount} minus />
        ))}
        <Separator className="my-2" />
        <Row label="Net profit" value={b.net} strong />
        {b.commissions.map((s, i) => (
          <Row key={`c${i}`} label={s.label} detail={s.detail?.toLowerCase() ?? "commission"} value={s.amount} minus />
        ))}
        {b.commissions.length > 0 && <Separator className="my-2" />}
        <Row label={ownerLabel} detail={b.price > 0 ? `${Math.round(b.margin * 100)}% of the sale` : undefined} value={b.yours} strong className={b.yours < 0 ? "text-destructive" : undefined} />
      </dl>
      <div className="flex flex-col gap-2 rounded-lg bg-muted p-4">
        <div className="flex items-baseline justify-between gap-4 text-sm">
          <span className="font-medium">Received so far</span>
          <span className="tabular-nums">
            {money(paidCents)} of {money(b.price)}
          </span>
        </div>
        <Progress value={received * 100} aria-label="Part of the sale price received" />
      </div>
    </div>
  );
}
