import "server-only";
import { applyMarkChange } from "@/features/marks/apply-mark-change";
import type { MarkWriter } from "@/features/marks/apply-mark-change";
import { encodeMarkChangeResult, encodeMarksSnapshot } from "@/features/marks/marks-wire";
import { markChangeRequestSchema } from "@/features/marks/schemas";
import { loadMarksSnapshot } from "@/features/marks/services/marks";
import type { MarksReader } from "@/features/marks/services/marks";
import { answerOwnedAction, ownerRequestSchema } from "@/shared/server/owned-action";

export function answerMarkChange(
  request: Request,
  userId: string | null,
  writer: MarkWriter,
): Promise<Response> {
  return answerOwnedAction(request, userId, {
    input: markChangeRequestSchema,
    refusal: (failure) => encodeMarkChangeResult({ ok: false, reason: failure }),
    run: async (ownerId, change) => {
      const result = await applyMarkChange(writer, ownerId, change);

      return { body: encodeMarkChangeResult(result), failure: result.ok ? null : result.reason };
    },
  });
}

export function answerMarksRead(
  request: Request,
  userId: string | null,
  reader: MarksReader,
): Promise<Response> {
  return answerOwnedAction(request, userId, {
    input: ownerRequestSchema,
    refusal: (_failure, requestedOwner) =>
      requestedOwner === null ? "" : encodeMarksSnapshot({ ok: false, ownerId: requestedOwner }),
    run: async (ownerId) => {
      const snapshot = await loadMarksSnapshot(reader, ownerId);

      return { body: encodeMarksSnapshot(snapshot), failure: snapshot.ok ? null : "unavailable" };
    },
  });
}
