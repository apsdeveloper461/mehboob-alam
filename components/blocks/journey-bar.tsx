import { CheckIcon, CircleDotIcon, CircleIcon, MinusIcon, type LucideIcon } from "lucide-react";
import { cn } from "cn";
import type { Journey, StepState } from "@/lib/crm/journey";

const STATE_WORD: Record<StepState, string> = { done: "done", current: "current step", todo: "still to come", skipped: "not needed" };
const STATE_ICON: Record<StepState, LucideIcon> = { done: CheckIcon, current: CircleDotIcon, todo: CircleIcon, skipped: MinusIcon };

/** The eight steps in a row: a bar each, filled when done, with its name under it. */
export function JourneyBar({ steps }: { steps: Journey["steps"] }) {
  return (
    <ol aria-label="Client journey" className="grid grid-cols-4 gap-x-2 gap-y-4 sm:grid-cols-8">
      {steps.map((step) => {
        const Icon = STATE_ICON[step.state];
        return (
          <li key={step.key} aria-current={step.state === "current" ? "step" : undefined} className="flex min-w-0 flex-col gap-2">
            <span aria-hidden className={cn("h-1.5 rounded-full", step.state === "done" ? "bg-primary" : step.state === "current" ? "bg-primary/40" : "bg-muted")} />
            <span className={cn("flex items-start gap-1 text-xs leading-tight sm:text-sm", step.state === "current" ? "font-semibold" : step.state !== "done" && "text-muted-foreground")}>
              <Icon aria-hidden className="mt-px size-3.5 shrink-0" />
              <span>
                {step.label}
                <span className="sr-only">: {STATE_WORD[step.state]}</span>
              </span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}
