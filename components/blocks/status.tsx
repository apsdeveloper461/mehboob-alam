import { CircleCheckIcon, CircleDashedIcon, CircleXIcon, ClockIcon, InfoIcon, TriangleAlertIcon, type LucideIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";

/** A status shown with an icon and a word, never colour alone. */
export type Tone = "success" | "warning" | "danger" | "info" | "neutral" | "pending";

const TONES: Record<Tone, { variant: "success" | "warning" | "destructive" | "info" | "secondary" | "outline"; icon: LucideIcon }> = {
  success: { variant: "success", icon: CircleCheckIcon },
  warning: { variant: "warning", icon: TriangleAlertIcon },
  danger: { variant: "destructive", icon: CircleXIcon },
  info: { variant: "info", icon: InfoIcon },
  neutral: { variant: "secondary", icon: CircleDashedIcon },
  pending: { variant: "outline", icon: ClockIcon },
};

export function StatusBadge({ tone, children, icon }: { tone: Tone; children: React.ReactNode; icon?: LucideIcon }) {
  const { variant, icon: Default } = TONES[tone];
  const Icon = icon ?? Default;
  return (
    <Badge variant={variant}>
      <Icon data-icon="inline-start" aria-hidden />
      {children}
    </Badge>
  );
}
