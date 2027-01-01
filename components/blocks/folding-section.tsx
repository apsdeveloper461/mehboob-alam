"use client";

import { ChevronDownIcon } from "lucide-react";
import { cn } from "cn";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";

/**
 * A card whose body opens and closes, for long lists of things you edit one at
 * a time (templates, sequences). The whole header is the button.
 *
 *   <FoldingSection title="First contact" description="Subject: quick question">…</FoldingSection>
 */
export function FoldingSection({ title, description, defaultOpen = false, children, className }: { title: React.ReactNode; description?: React.ReactNode; defaultOpen?: boolean; children: React.ReactNode; className?: string }) {
  return (
    <Collapsible defaultOpen={defaultOpen} asChild>
      <Card className={cn("group/fold gap-0 py-0", className)}>
        <CollapsibleTrigger asChild>
          <button type="button" className="w-full rounded-xl text-left focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none">
            <CardHeader className="grid-cols-[1fr_auto] items-center py-5">
              <CardTitle>{title}</CardTitle>
              {description && <CardDescription className="col-start-1">{description}</CardDescription>}
              <ChevronDownIcon aria-hidden className="col-start-2 row-span-2 row-start-1 size-5 text-muted-foreground transition-transform group-data-[state=open]/fold:rotate-180 motion-reduce:transition-none" />
            </CardHeader>
          </button>
        </CollapsibleTrigger>
        <CollapsibleContent>
          <CardContent className="pb-6">{children}</CardContent>
        </CollapsibleContent>
      </Card>
    </Collapsible>
  );
}
