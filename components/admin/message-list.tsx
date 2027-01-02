"use client";

import { Inbox, Mail, MailOpen, Reply, Trash2 } from "lucide-react";
import { deleteMessage, markMessage } from "@/app/admin/actions";
import { ActionButton, ConfirmDialog } from "@/components/blocks/actions";
import { FilterBar, NoMatches, useListFilters, type ListFilters } from "@/components/blocks/list-filters";
import { EmptyState } from "@/components/blocks/page";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import type { InboxItem } from "@/lib/messages";
import { formatStamp } from "@/lib/site";

/** Messages from the contact form, newest first; unread ones are marked with a saffron edge and a badge. */
export function MessageList({ items }: { items: InboxItem[] }) {
  const services = [...new Set(items.map((m) => m.service).filter(Boolean))].sort().map((s) => ({ value: s, label: s }));
  const spec: ListFilters<InboxItem> = {
    search: { placeholder: "Search name, email or message", text: (m) => `${m.name} ${m.email} ${m.phone} ${m.service} ${m.message}` },
    status: {
      label: "Show",
      options: [
        { value: "all", label: "All messages" },
        { value: "unread", label: "Unread" },
        { value: "read", label: "Read" },
      ],
      initial: "all",
      test: (m, show) => show === "all" || (show === "read" ? m.read : !m.read),
    },
    picks: services.length > 1 ? [{ key: "about", label: "About", anyLabel: "About anything", options: services, test: (m, v) => m.service === v }] : [],
    date: { label: "Received", of: (m) => m.receivedAt.slice(0, 10) },
  };
  const filters = useListFilters(spec, items);
  if (items.length === 0) return <EmptyState icon={Inbox} title="No messages yet" description="When someone uses the contact form, it lands here." />;
  return (
    <div className="flex flex-col gap-4">
      <FilterBar spec={spec} state={filters} />
      {filters.shown.length === 0 && <NoMatches onClear={filters.clear} />}
      <ul className="flex flex-col gap-4">
      {filters.shown.map((m) => (
        <li key={m.id}>
          <Card className={m.read ? undefined : "shadow-[inset_4px_0_0_var(--color-saffron)]"}>
            <CardHeader>
              <CardTitle className="flex flex-wrap items-center gap-2 text-lg">
                {m.name}
                {!m.read && <Badge variant="warning">New</Badge>}
              </CardTitle>
              <CardDescription>
                {m.email}
                {m.phone && `, ${m.phone}`}
                {m.service && `, about ${m.service}`}
              </CardDescription>
              <CardAction>
                <time dateTime={m.receivedAt} className="text-sm text-muted-foreground">
                  {formatStamp(m.receivedAt)}
                </time>
              </CardAction>
            </CardHeader>
            <CardContent>
              <p className="max-w-[75ch] break-words whitespace-pre-wrap">{m.message}</p>
            </CardContent>
            <CardFooter className="flex flex-wrap gap-2">
              <Button asChild>
                <a href={`mailto:${m.email}?subject=${encodeURIComponent(`Re: ${m.service || "Your message"}`)}`}>
                  <Reply data-icon="inline-start" />
                  Reply by email
                </a>
              </Button>
              <ActionButton variant="outline" action={() => markMessage(m.key, !m.read)}>
                {m.read ? <Mail data-icon="inline-start" /> : <MailOpen data-icon="inline-start" />}
                {m.read ? "Mark as unread" : "Mark as read"}
              </ActionButton>
              <ConfirmDialog
                trigger={
                  <Button variant="ghost" className="text-destructive">
                    <Trash2 data-icon="inline-start" />
                    Delete
                  </Button>
                }
                title={`Delete the message from ${m.name}?`}
                description="It's removed for good and can't be brought back."
                confirmLabel="Delete message"
                onConfirm={() => deleteMessage(m.key)}
              />
            </CardFooter>
          </Card>
        </li>
      ))}
      </ul>
    </div>
  );
}
