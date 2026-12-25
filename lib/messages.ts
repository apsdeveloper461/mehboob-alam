import "server-only";
import { messageSchema, type Message } from "./content/schema";
import { deleteFile, listFiles, readJson, writeJson } from "./content/storage";

/** Unread and read messages live in separate folders, so counting unread ones needs no file reads. */
const FOLDERS = { unread: "messages/new/", read: "messages/read/" } as const;

export type InboxItem = Message & { key: string };

const isKey = (key: string) => /^messages\/(new|read)\/[\w-]+\.json$/.test(key);

export const countUnread = async () => (await listFiles(FOLDERS.unread)).length;

export async function listMessages(limit = 200): Promise<InboxItem[]> {
  const files = [...(await listFiles(FOLDERS.unread)), ...(await listFiles(FOLDERS.read))]
    .sort((a, b) => b.key.split("/")[2].localeCompare(a.key.split("/")[2]))
    .slice(0, limit);
  const items = await Promise.all(
    files.map(async ({ key }) => {
      const parsed = messageSchema.safeParse(await readJson(key));
      return parsed.success ? { ...parsed.data, read: key.startsWith(FOLDERS.read), key } : null;
    }),
  );
  return items.filter((m) => m !== null);
}

export async function setMessageRead(key: string, read: boolean) {
  if (!isKey(key)) return;
  const target = key.replace(/^messages\/(new|read)\//, read ? FOLDERS.read : FOLDERS.unread);
  if (target === key) return;
  const message = await readJson(key);
  if (!message) return;
  await writeJson(target, message);
  await deleteFile(key);
}

export async function removeMessage(key: string) {
  if (isKey(key)) await deleteFile(key);
}
