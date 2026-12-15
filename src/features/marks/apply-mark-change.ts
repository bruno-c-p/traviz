import "server-only";
import type { Client } from "@libsql/client";
import type { MarkChange, MarkChangeResult } from "@/features/marks/marks-sync";
import { writeMarkChange } from "@/features/marks/services/marks";

export type MarkWriter = {
  readonly client: Client;
  readonly logWriteError: (cause: unknown) => void;
};

export async function applyMarkChange(
  writer: MarkWriter,
  ownerId: string,
  change: MarkChange,
): Promise<MarkChangeResult> {
  try {
    await writeMarkChange(writer.client, ownerId, change);
  } catch (cause: unknown) {
    writer.logWriteError(cause);

    return { ok: false, reason: "unavailable" };
  }

  return { ok: true };
}
