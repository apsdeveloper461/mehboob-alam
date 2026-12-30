import { SearchXIcon } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/blocks/page";
import { Button } from "@/components/ui/button";

/** A lead or project that was deleted, or an address typed wrong. */
export default function AdminNotFound() {
  return (
    <EmptyState
      icon={SearchXIcon}
      title="That isn't here"
      description="It may have been deleted, or the address is wrong. History can bring back a deleted project."
      action={
        <Button asChild>
          <Link href="/admin">Back to the overview</Link>
        </Button>
      }
      className="min-h-96"
    />
  );
}
