import "server-only";
import type { MarksSnapshot } from "@/features/marks";
import type { StoredShare } from "@/features/sharing/services/shares";
import { encodeShareCreateResult } from "@/features/sharing/share-wire";
import type { ShareCreateResult } from "@/features/sharing/share-wire";
import { answerOwnedAction, ownerRequestSchema } from "@/shared/server/owned-action";

export type ShareCreateDependencies = {
  readonly readMarks: (userId: string) => Promise<MarksSnapshot>;
  readonly saveShare: (share: StoredShare) => Promise<void>;
  readonly createId: () => string;
  readonly now: () => Date;
  readonly logWriteError: (cause: unknown) => void;
};

async function createShare(
  dependencies: ShareCreateDependencies,
  userId: string,
): Promise<ShareCreateResult> {
  const snapshot = await dependencies.readMarks(userId);

  if (!snapshot.ok) return { ok: false, reason: "unavailable" };

  const share: StoredShare = {
    id: dependencies.createId(),
    userId,
    marks: snapshot.marks,
    createdAt: dependencies.now().toISOString(),
  };

  try {
    await dependencies.saveShare(share);
  } catch (cause: unknown) {
    dependencies.logWriteError(cause);

    return { ok: false, reason: "unavailable" };
  }

  return { ok: true, shareId: share.id };
}

export function answerShareCreate(
  request: Request,
  userId: string | null,
  dependencies: ShareCreateDependencies,
): Promise<Response> {
  return answerOwnedAction(request, userId, {
    input: ownerRequestSchema,
    refusal: (failure) => encodeShareCreateResult({ ok: false, reason: failure }),
    run: async (ownerId) => {
      const result = await createShare(dependencies, ownerId);

      return { body: encodeShareCreateResult(result), failure: result.ok ? null : result.reason };
    },
  });
}
