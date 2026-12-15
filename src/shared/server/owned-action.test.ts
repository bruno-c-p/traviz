import { describe, expect, test } from "bun:test";
import { isSameOrigin } from "@/shared/server/owned-action";

const ORIGIN = "https://traviz.test";

function post(path: string, body: string, origin: string | null = ORIGIN): Request {
  const headers = new Headers({ host: "traviz.test" });

  if (origin !== null) headers.set("origin", origin);

  return new Request(`${ORIGIN}${path}`, { method: "POST", body, headers });
}

describe("isSameOrigin", () => {
  test("only an origin whose host is the request's host passes", () => {
    expect(isSameOrigin(post("/api/marks/apply", ""))).toBe(true);
    expect(isSameOrigin(post("/api/marks/apply", "", "http://traviz.test"))).toBe(true);
    expect(isSameOrigin(post("/api/marks/apply", "", "https://evil.test"))).toBe(false);
    expect(isSameOrigin(post("/api/marks/apply", "", "https://traviz.test.evil.test"))).toBe(false);
    expect(isSameOrigin(post("/api/marks/apply", "", null))).toBe(false);
    expect(isSameOrigin(post("/api/marks/apply", "", "null"))).toBe(false);
  });

  test("the host comes from the Host header, not from the URL the server built", () => {
    const request = new Request("http://localhost/api/marks/apply", {
      method: "POST",
      headers: { host: "127.0.0.1:4321", origin: "http://127.0.0.1:4321" },
    });

    expect(isSameOrigin(request)).toBe(true);
  });

  test("a browser that says the request is cross-site is refused even with a matching origin", () => {
    const withFetchSite = (fetchSite: string) =>
      new Request(`${ORIGIN}/api/marks/apply`, {
        method: "POST",
        headers: { host: "traviz.test", origin: ORIGIN, "sec-fetch-site": fetchSite },
      });

    expect(isSameOrigin(withFetchSite("same-origin"))).toBe(true);
    expect(isSameOrigin(withFetchSite("cross-site"))).toBe(false);
    expect(isSameOrigin(withFetchSite("same-site"))).toBe(false);
  });
});
