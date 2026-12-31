"use client";

import { Inbox, Mail, MailOpen, Reply, Trash2 } from "lucide-react";
import { deleteMessage, markMessage } from "@/app/admin/actions";
import { ActionButton, ConfirmDialog } from "@/components/blocks/actions";
import { EmptyState } from "@/components/blocks/page";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import type { InboxItem } from "@/lib/messages";
import { formatStamp } from "@/lib/site";

/** Messages from the contact form, newest first; unread ones are marked with a saffron edge and a badge. */
export function MessageList({ items }: { items: InboxItem[] }) {
  if (items.length === 0) return <EmptyState icon={Inbox} title="No messages yet" description="When someone uses the contact form, it lands here." />;
  return (
    <ul className="flex flex-col gap-4">
      {items.map((m) => (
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
  );
}
