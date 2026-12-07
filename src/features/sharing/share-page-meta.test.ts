import { describe, expect, test } from "bun:test";
import { requestOrigin, sharePageMeta } from "@/features/sharing/share-page-meta";

const share = { id: "abc_DEF-123", marks: { FRA: "visited", JPN: "want" } } as const;

function request(headers: Record<string, string>): Request {
  return new Request("http://localhost:4321/share?id=abc_DEF-123", { headers });
}

describe("share page meta", () => {
  test("absolute links use the host the visitor asked for", () => {
    expect(
      sharePageMeta(share, request({ host: "traviz.app", "x-forwarded-proto": "https" })),
    ).toEqual({
      title: "1 país visitado · Traviz",
      description:
        "Visitados: 1 · Quero ir: 1 · Sem interesse: 0. Faça seu próprio mapa no Traviz.",
      pageUrl: "https://traviz.app/share?id=abc_DEF-123",
      imageUrl: "https://traviz.app/share/image?id=abc_DEF-123",
    });
  });

  test("without a forwarded protocol the request's own protocol is kept", () => {
    expect(requestOrigin(request({ host: "127.0.0.1:59269" }))).toBe("http://127.0.0.1:59269");
  });

  test("an odd protocol header or an unusable host falls back to the request URL", () => {
    expect(requestOrigin(request({ host: "traviz.app", "x-forwarded-proto": "javascript" }))).toBe(
      "http://traviz.app",
    );
    expect(requestOrigin(request({ host: "bad host/" }))).toBe("http://localhost:4321");
  });

  test("a missing share has no links and a plain title", () => {
    expect(sharePageMeta(null, request({ host: "traviz.app" }))).toEqual({
      title: "Mapa compartilhado não encontrado · Traviz",
      description: "Este mapa compartilhado não está no Traviz.",
      pageUrl: null,
      imageUrl: null,
    });
  });
});
