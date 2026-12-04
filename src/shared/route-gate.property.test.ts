import { describe, expect, test } from "bun:test";
import fc from "fast-check";
import { ROUTES, welcomePath } from "@/paths";
import { gateRequest, redirectFor } from "@/shared/route-gate";
import { SIGNED_OUT_COOKIE } from "@/shared/signed-out-cookie";

const pathArbitrary = fc.oneof(
  fc.constantFrom(...ROUTES.map((route) => route.path)),
  fc.webPath().map((path) => (path.startsWith("/") ? path : `/${path}`)),
);

describe("5b4e411: the gate never sends a request round in a loop", () => {
  test("a redirect lands on a page the same visitor is let into", () => {
    fc.assert(
      fc.property(pathArbitrary, fc.boolean(), (path, isAuthenticated) => {
        const target = redirectFor(path, isAuthenticated);

        fc.pre(target !== undefined);

        expect(redirectFor(target ?? path, isAuthenticated)).toBeUndefined();
      }),
    );
  });

  test("a redirect to the landing page always carries the signed-out cookie, and no other does", async () => {
    await fc.assert(
      fc.asyncProperty(pathArbitrary, fc.option(fc.constant("user_a")), async (path, userId) => {
        const response = await gateRequest(
          new Request(`https://traviz.example${path}`),
          () => Promise.resolve({ kind: "resolved", userId, headers: new Headers() }),
          () => Promise.resolve(new Response("page")),
        );

        const location = response.headers.get("location");

        const setsSignedOut = (response.headers.get("set-cookie") ?? "").includes(
          `${SIGNED_OUT_COOKIE}=1`,
        );

        expect(setsSignedOut).toBe(location === welcomePath());
      }),
    );
  });
});
