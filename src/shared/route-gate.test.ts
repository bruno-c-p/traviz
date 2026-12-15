import { describe, expect, test } from "bun:test";
import {
  applyMarkChangePath,
  homePath,
  listFragmentPath,
  listPath,
  notFoundPath,
  readMarksPath,
  sharePath,
  ROUTES,
  signInPath,
  statsPath,
  welcomePath,
} from "@/paths";
import type { Route, RouteAccess } from "@/paths";
import { decideGate, gateRequest, redirectFor, routeAccess } from "@/shared/route-gate";
import type { GateAuth } from "@/shared/route-gate";

describe("routeAccess", () => {
  const cases: { pathname: string; access: RouteAccess }[] = [
    { pathname: homePath(), access: "signedIn" },
    { pathname: listPath(), access: "signedIn" },
    { pathname: statsPath(), access: "signedIn" },
    { pathname: signInPath(), access: "signedOut" },
    { pathname: welcomePath(), access: "signedOut" },
    { pathname: listFragmentPath(), access: "signedIn" },
    { pathname: applyMarkChangePath(), access: "anyone" },
    { pathname: readMarksPath(), access: "anyone" },
    { pathname: notFoundPath(), access: "anyone" },
    { pathname: "/unknown", access: "signedIn" },
    { pathname: "/sign-in/unknown", access: "signedIn" },
  ];

  test.each(cases)("$pathname is $access", ({ pathname, access }) => {
    expect(routeAccess(pathname)).toBe(access);
  });
});

describe("decideGate", () => {
  const cases: { access: RouteAccess; isAuthenticated: boolean; redirect: Route | undefined }[] = [
    { access: "signedIn", isAuthenticated: false, redirect: signInPath() },
    { access: "signedIn", isAuthenticated: true, redirect: undefined },
    { access: "signedOut", isAuthenticated: false, redirect: undefined },
    { access: "signedOut", isAuthenticated: true, redirect: homePath() },
    { access: "anyone", isAuthenticated: false, redirect: undefined },
    { access: "anyone", isAuthenticated: true, redirect: undefined },
  ];

  test.each(cases)(
    "$access with isAuthenticated=$isAuthenticated redirects to $redirect",
    ({ access, isAuthenticated, redirect }) => {
      expect(decideGate(access, isAuthenticated)).toBe(redirect);
    },
  );
});

describe("redirectFor", () => {
  const cases: { pathname: string; isAuthenticated: boolean; redirect: Route | undefined }[] = [
    { pathname: notFoundPath(), isAuthenticated: true, redirect: undefined },
    { pathname: notFoundPath(), isAuthenticated: false, redirect: undefined },
    { pathname: signInPath(), isAuthenticated: true, redirect: homePath() },
    { pathname: listPath(), isAuthenticated: false, redirect: signInPath() },
    { pathname: homePath(), isAuthenticated: false, redirect: welcomePath() },
    { pathname: homePath(), isAuthenticated: true, redirect: undefined },
    { pathname: welcomePath(), isAuthenticated: false, redirect: undefined },
    { pathname: welcomePath(), isAuthenticated: true, redirect: homePath() },
    { pathname: "/sign-in/unknown", isAuthenticated: false, redirect: signInPath() },
    { pathname: "/sign-in/unknown", isAuthenticated: true, redirect: undefined },
  ];

  test.each(cases)(
    "$pathname with isAuthenticated=$isAuthenticated redirects to $redirect",
    ({ pathname, isAuthenticated, redirect }) => {
      expect(redirectFor(pathname, isAuthenticated)).toBe(redirect);
    },
  );
});

describe("gateRequest", () => {
  const origin = "https://traviz.test";

  const answers =
    (userId: string | null, headers: Headers = new Headers()) =>
    (): Promise<GateAuth> =>
      Promise.resolve({ kind: "resolved", userId, headers });

  const page = (userId: string | null) =>
    Promise.resolve(new Response(`page for ${userId ?? "nobody"}`, { status: 200 }));

  const neverRendered = () => Promise.reject(new Error("The gate rendered a page."));

  test("a signed-out visitor sent to the landing page carries the cookie that stops it bouncing back", async () => {
    const clerkHeaders = new Headers();
    clerkHeaders.append("set-cookie", "__client_uat=0; Path=/");

    const response = await gateRequest(
      new Request(`${origin}${homePath()}`),
      () => Promise.resolve({ kind: "resolved", userId: null, headers: clerkHeaders }),
      neverRendered,
    );

    expect(response.headers.getSetCookie()).toEqual([
      "__client_uat=0; Path=/",
      "traviz-signed-out=1; Max-Age=10; Path=/; SameSite=Lax",
    ]);
  });

  test("a redirect to the sign-in page sets no such cookie", async () => {
    const response = await gateRequest(
      new Request(`${origin}${listPath()}`),
      answers(null),
      neverRendered,
    );

    expect(response.headers.getSetCookie()).toEqual([]);
  });

  const signedOutCases: { pathname: string; location: Route }[] = [
    { pathname: homePath(), location: welcomePath() },
    { pathname: listPath(), location: signInPath() },
    { pathname: statsPath(), location: signInPath() },
    { pathname: listFragmentPath(), location: signInPath() },
    { pathname: "/unknown", location: signInPath() },
  ];

  test.each(signedOutCases)(
    "a signed-out request to $pathname is sent to $location",
    async ({ pathname, location }) => {
      const response = await gateRequest(
        new Request(`${origin}${pathname}`),
        answers(null),
        neverRendered,
      );

      expect(response.status).toBe(307);
      expect(response.headers.get("location")).toBe(location);
    },
  );

  test.each([welcomePath(), signInPath(), notFoundPath(), applyMarkChangePath()])(
    "a signed-out request to %s is rendered with no user",
    async (pathname) => {
      const response = await gateRequest(new Request(`${origin}${pathname}`), answers(null), page);

      expect(response.status).toBe(200);
      expect(await response.text()).toBe("page for nobody");
    },
  );

  test.each([homePath(), listPath(), statsPath(), notFoundPath(), readMarksPath()])(
    "a signed-in request to %s is rendered for its user",
    async (pathname) => {
      const response = await gateRequest(
        new Request(`${origin}${pathname}`),
        answers("user_a"),
        page,
      );

      expect(await response.text()).toBe("page for user_a");
    },
  );

  test.each([welcomePath(), signInPath()])(
    "a signed-in request to %s is sent home",
    async (pathname) => {
      const response = await gateRequest(
        new Request(`${origin}${pathname}`),
        answers("user_a"),
        neverRendered,
      );

      expect(response.status).toBe(307);
      expect(response.headers.get("location")).toBe(homePath());
    },
  );

  test("the query string does not change the route that is gated", async () => {
    const response = await gateRequest(
      new Request(`${origin}${listPath()}?continent=Europe`),
      answers(null),
      neverRendered,
    );

    expect(response.headers.get("location")).toBe(signInPath());
  });

  test("a redirect the session asks for is answered before any page renders, with its cookies", async () => {
    const headers = new Headers();

    headers.append("set-cookie", "__clerk_db_jwt=one; Path=/");
    headers.append("set-cookie", "__client_uat=0; Path=/");

    const response = await gateRequest(
      new Request(`${origin}${listPath()}`),
      () =>
        Promise.resolve({
          kind: "redirect",
          location: "https://clerk.example/v1/client/handshake",
          headers,
        }),
      neverRendered,
    );

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("https://clerk.example/v1/client/handshake");
    expect(response.headers.getSetCookie()).toEqual([
      "__clerk_db_jwt=one; Path=/",
      "__client_uat=0; Path=/",
    ]);
  });

  test("the session's headers ride on the rendered page and on a gate redirect", async () => {
    const headers = new Headers({ "set-cookie": "__session=fresh; Path=/" });

    const rendered = await gateRequest(
      new Request(`${origin}${listPath()}`),
      answers("user_a", headers),
      page,
    );

    const redirected = await gateRequest(
      new Request(`${origin}${listPath()}`),
      answers(null, headers),
      neverRendered,
    );

    expect(rendered.status).toBe(200);
    expect(rendered.headers.getSetCookie()).toEqual(["__session=fresh; Path=/"]);
    expect(await rendered.text()).toBe("page for user_a");
    expect(redirected.headers.getSetCookie()).toEqual(["__session=fresh; Path=/"]);
  });
});

describe("the gate over every route and both sign-in states", () => {
  const unknownPath = "/no-such-page";
  const pathnames = [...ROUTES.map((route) => route.path), unknownPath];

  test("a redirect lands on a route the same visitor is let into, so no redirect chain or loop exists", () => {
    for (const isAuthenticated of [false, true]) {
      for (const pathname of pathnames) {
        const target = redirectFor(pathname, isAuthenticated);

        if (target === undefined) continue;

        expect({ pathname, isAuthenticated, next: redirectFor(target, isAuthenticated) }).toEqual({
          pathname,
          isAuthenticated,
          next: undefined,
        });
        expect(ROUTES.map((route) => route.path)).toContain(target);
      }
    }
  });

  test("a route that lets a visitor through lets them through whatever else is gated", () => {
    for (const pathname of pathnames) {
      const letsBoth = [false, true].every(
        (signedIn) => redirectFor(pathname, signedIn) === undefined,
      );

      expect({ pathname, letsBoth }).toEqual({
        pathname,
        letsBoth: ["anyone", "public"].includes(routeAccess(pathname)),
      });
    }
  });
});

describe("a public route", () => {
  test("renders signed out without reading the session, so its response carries no session cookie", async () => {
    let authenticated = false;

    const response = await gateRequest(
      new Request(`https://traviz.example${sharePath()}?id=abc`),
      () => {
        authenticated = true;

        return Promise.resolve({
          kind: "resolved",
          userId: "user_a",
          headers: new Headers({ "set-cookie": "__session=fresh; Path=/" }),
        });
      },
      (userId) => Promise.resolve(new Response(`page for ${String(userId)}`)),
    );

    expect(authenticated).toBe(false);
    expect(await response.text()).toBe("page for null");
    expect(response.headers.getSetCookie()).toEqual([]);
  });
});
