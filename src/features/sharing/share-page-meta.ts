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
  title: "Mapa compartilhado não encontrado · Traviz",
  description: "Este mapa compartilhado não está no Traviz.",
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
    description: `Visitados: ${counts.visited} · Quero ir: ${counts.want} · Sem interesse: ${counts.not_interested}. Faça seu próprio mapa no Traviz.`,
    pageUrl: new URL(shareLinkPath(share.id), origin).href,
    imageUrl: new URL(shareImageLinkPath(share.id), origin).href,
  };
}
