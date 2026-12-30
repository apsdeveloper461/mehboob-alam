"use client";

import { History } from "lucide-react";
import { restoreVersion } from "@/app/admin/actions";
import { ConfirmDialog } from "@/components/blocks/actions";
import { EmptyState } from "@/components/blocks/page";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Item, ItemActions, ItemContent, ItemGroup, ItemSeparator, ItemTitle } from "@/components/ui/item";
import { formatStamp } from "@/lib/site";

/** Earlier saves of the site's content; any one can be brought back. */
export function HistoryList({ versions }: { versions: { version: number; savedAt: string }[] }) {
  if (versions.length === 0) return <EmptyState icon={History} title="No earlier versions yet" description="They start with your first save." />;
  return (
    <Card className="py-2">
      <ItemGroup>
        {versions.map((v, i) => (
          <div key={v.version}>
            {i > 0 && <ItemSeparator />}
            <Item>
              <ItemContent>
                <ItemTitle className="font-normal">
                  As it was until <strong className="font-semibold">{formatStamp(v.savedAt)}</strong>
                </ItemTitle>
              </ItemContent>
              <ItemActions>
                <ConfirmDialog
                  trigger={
                    <Button variant="outline" size="sm">
                      Restore
                    </Button>
                  }
                  title="Go back to this version?"
                  description={`The live site shows the text and settings as they were until ${formatStamp(v.savedAt)}. Today's version stays in History, so you can come back to it.`}
                  confirmLabel="Go back to this version"
                  cancelLabel="Cancel"
                  destructive={false}
                  onConfirm={async () => {
                    const result = await restoreVersion(v.version);
                    return result.ok ? { ok: true, message: "Done. The site shows that version now." } : result;
                  }}
                />
              </ItemActions>
            </Item>
          </div>
        ))}
      </ItemGroup>
    </Card>
  );
}
