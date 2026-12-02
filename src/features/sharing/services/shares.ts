import "server-only";
import type { Client } from "@libsql/client";
import type { Marks } from "@/features/marks/core";
import {
  SHARE_ID_BYTES,
  sharedMarkSchema,
  shareIdSchema,
  shareRowSchema,
} from "@/features/sharing/schemas";
import { encodeShareMarks } from "@/features/sharing/share-wire";

export type Share = {
  readonly id: string;
  readonly marks: Marks;
  readonly createdAt: string;
};

export type StoredShare = Share & { readonly userId: string };

export function createShareId(): string {
  return Buffer.from(crypto.getRandomValues(new Uint8Array(SHARE_ID_BYTES))).toString("base64url");
}

export async function insertShare(client: Client, share: StoredShare): Promise<void> {
  await client.execute({
    sql: "INSERT INTO shares (id, user_id, marks, created_at) VALUES (?, ?, ?, ?)",
    args: [share.id, share.userId, encodeShareMarks(share.marks), share.createdAt],
  });
}

function parseSharedMarks(text: string): Marks {
  const marks: Marks = {};

  for (const [code, state] of new URLSearchParams(text)) {
    const mark = sharedMarkSchema.safeParse({ code, state });

    if (mark.success) marks[mark.data.code] = mark.data.state;
  }

  return marks;
}

export async function readShare(client: Client, shareId: string): Promise<Share | null> {
  if (!shareIdSchema.safeParse(shareId).success) return null;

  const result = await client.execute({
    sql: "SELECT id, marks, created_at FROM shares WHERE id = ?",
    args: [shareId],
  });

  const row = shareRowSchema.safeParse(result.rows[0]);

  if (!row.success) return null;

  return {
    id: row.data.id,
    marks: parseSharedMarks(row.data.marks),
    createdAt: row.data.created_at,
  };
}
