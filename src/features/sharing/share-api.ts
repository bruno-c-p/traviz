import "server-only";
import type { MarksSnapshot } from "@/features/marks";
import { isSameOrigin } from "@/features/marks/server";
import { shareRequestSchema } from "@/features/sharing/schemas";
import type { StoredShare } from "@/features/sharing/services/shares";
import { encodeShareCreateResult } from "@/features/sharing/share-wire";
import type { ShareCreateResult, ShareFailure } from "@/features/sharing/share-wire";

export type ShareCreateDependencies = {
  readonly getUserId: () => Promise<string | null>;
  readonly readMarks: (userId: string) => Promise<MarksSnapshot>;
  readonly saveShare: (share: StoredShare) => Promise<void>;
  readonly createId: () => string;
  readonly now: () => Date;
  readonly logWriteError: (cause: unknown) => void;
};

const RESULT_STATUS: Record<"ok" | ShareFailure, number> = {
  ok: 200,
  "signed-out": 401,
  "other-account": 409,
  rejected: 400,
  unavailable: 503,
};

function answer(result: ShareCreateResult, status?: number): Response {
  return new Response(encodeShareCreateResult(result), {
    status: status ?? RESULT_STATUS[result.ok ? "ok" : result.reason],
    headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" },
  });
}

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

export async function answerShareCreate(
  request: Request,
  dependencies: ShareCreateDependencies,
): Promise<Response> {
  if (!isSameOrigin(request)) return answer({ ok: false, reason: "rejected" }, 403);

  const userId = await dependencies.getUserId();

  if (userId === null) return answer({ ok: false, reason: "signed-out" });

  const shareRequest = shareRequestSchema.safeParse(
    Object.fromEntries(new URLSearchParams(await request.text())),
  );

  if (!shareRequest.success) return answer({ ok: false, reason: "rejected" });

  if (shareRequest.data.owner !== userId) return answer({ ok: false, reason: "other-account" });

  return answer(await createShare(dependencies, userId));
}
