import { shareCounts, visitedHeadline } from "@/features/sharing/share-model";
import type { Marks } from "@/features/marks/core";
import { shareImageLinkPath, shareLinkPath } from "@/paths";

export type SharePageMeta = {
  readonly title: string;
  readonly description: string;
  readonly pageUrl: string | null;
  readonly imageUrl: string | null;
};

const MISSING_META: SharePageMeta = {
  title: "Shared map not found · Traviz",
  description: "This shared map is not on Traviz.",
  pageUrl: null,
  imageUrl: null,
};

function requestProtocol(request: Request): string {
  const forwardedProtocol = request.headers.get("x-forwarded-proto");

  if (forwardedProtocol === "http" || forwardedProtocol === "https") return `${forwardedProtocol}:`;

  return new URL(request.url).protocol;
}

export function requestOrigin(request: Request): string {
  const host = request.headers.get("host");

  const origin = `${requestProtocol(request)}//${host ?? ""}`;

  return host !== null && URL.canParse(origin)
    ? new URL(origin).origin
    : new URL(request.url).origin;
}

export function sharePageMeta(
  share: { readonly id: string; readonly marks: Marks } | null,
  request: Request,
): SharePageMeta {
  if (share === null) return MISSING_META;

  const counts = shareCounts(share.marks);
  const origin = requestOrigin(request);

  return {
    title: `${visitedHeadline(counts.visited)} · Traviz`,
    description: `${counts.visited} visited, ${counts.want} on the wish list, ${counts.not_interested} not interested. Make your own map on Traviz.`,
    pageUrl: new URL(shareLinkPath(share.id), origin).href,
    imageUrl: new URL(shareImageLinkPath(share.id), origin).href,
  };
}
