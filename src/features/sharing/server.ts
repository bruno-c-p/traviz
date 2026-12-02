import "server-only";
import { loadUserMarks } from "@/features/marks/server";
import { answerShareCreate } from "@/features/sharing/share-api";
import { renderSharePng } from "@/features/sharing/services/share-image";
import { createShareId, insertShare, readShare } from "@/features/sharing/services/shares";
import { shareImageSvg } from "@/features/sharing/share-image-svg";
import type { Share } from "@/features/sharing/services/shares";
import { turso } from "@/shared/server/database";

export type { Share } from "@/features/sharing/services/shares";

export { sharePageMeta } from "@/features/sharing/share-page-meta";

const SHARE_PAGE_CACHE = "public, max-age=300";
const SHARE_IMAGE_CACHE = "public, max-age=31536000, immutable";

export function shareCacheControl(share: Share | null): string {
  return share === null ? "no-store" : SHARE_PAGE_CACHE;
}

function logWriteError(cause: unknown): void {
  console.error("The share could not be written.", cause);
}

export function handleShareCreate(request: Request, userId: string | null): Promise<Response> {
  return answerShareCreate(request, {
    getUserId: () => Promise.resolve(userId),
    readMarks: async (ownerId) => (await loadUserMarks(ownerId)) ?? { ok: false, ownerId },
    saveShare: (share) => insertShare(turso, share),
    createId: createShareId,
    now: () => new Date(),
    logWriteError,
  });
}

export async function loadShare(shareId: string | null): Promise<Share | null> {
  if (shareId === null) return null;

  try {
    return await readShare(turso, shareId);
  } catch (cause: unknown) {
    console.error("The share could not be read.", cause);

    return null;
  }
}

export async function shareImageResponse(url: URL): Promise<Response> {
  const share = await loadShare(url.searchParams.get("id"));

  if (share === null)
    return new Response("No shared map has this id.", {
      status: 404,
      headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" },
    });

  const headers = new Headers({ "content-type": "image/png", "cache-control": SHARE_IMAGE_CACHE });

  if (url.searchParams.get("download") === "1")
    headers.set("content-disposition", `attachment; filename="traviz-map-${share.id}.png"`);

  return new Response(Buffer.from(renderSharePng(shareImageSvg(share))), { headers });
}
