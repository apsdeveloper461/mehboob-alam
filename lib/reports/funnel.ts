/**
 * How far leads got: the funnel from new to won. Pure, so the worked examples in
 * scripts/test-reports.mts can check it. Lost is where a lead drops out, not a
 * step: a lead lost after a call still counts as having reached the call.
 */

export const LADDER = ["new", "contacted", "replied", "call_booked", "proposal_sent", "won"] as const;
export type Rung = (typeof LADDER)[number];

const rung = (stage: string) => LADDER.indexOf(stage as Rung);

/** The furthest step a lead reached: its stage now, or a later stage it passed before it was lost or moved back. */
export function furthest(stage: string, history: string[]): number {
  return Math.max(0, rung(stage), ...history.map(rung));
}

export type FunnelLead = {
  stage: string;
  /** Every stage it was moved to, from its history. */
  history: string[];
  created_at: string;
  /** When it was won, if it was. */
  won_at: string | null;
};

export type FunnelStep = {
  stage: Rung;
  reached: number;
  /** Of the leads at the step before, how many got here (0 to 1). Empty for the first step. */
  fromPrevious: number | null;
  /** Of all the leads, how many got here (0 to 1). */
  fromStart: number | null;
};

export type Funnel = { total: number; steps: FunnelStep[]; won: number; lost: number; open: number; winRate: number | null; avgDaysToWin: number | null };

const DAY = 86_400_000;

export function funnel(leads: FunnelLead[]): Funnel {
  const reached = LADDER.map(() => 0);
  let won = 0;
  let lost = 0;
  const days: number[] = [];
  for (const lead of leads) {
    const top = furthest(lead.stage, lead.history);
    for (let i = 0; i <= top; i++) reached[i] += 1;
    if (lead.stage === "won") {
      won += 1;
      if (lead.won_at) days.push(Math.max(0, (Date.parse(lead.won_at) - Date.parse(lead.created_at)) / DAY));
    } else if (lead.stage === "lost") lost += 1;
  }
  const total = leads.length;
  return {
    total,
    steps: LADDER.map((stage, i) => ({
      stage,
      reached: reached[i],
      fromPrevious: i === 0 ? null : reached[i - 1] ? reached[i] / reached[i - 1] : null,
      fromStart: total ? reached[i] / total : null,
    })),
    won,
    lost,
    open: total - won - lost,
    winRate: total ? won / total : null,
    avgDaysToWin: days.length ? Math.round((days.reduce((a, b) => a + b, 0) / days.length) * 10) / 10 : null,
  };
}

/** A part of a whole as a whole percentage: 0.4237 → "42%". Empty shows as a dash. */
export const share = (part: number | null) => (part == null ? "–" : `${Math.round(part * 100)}%`);
