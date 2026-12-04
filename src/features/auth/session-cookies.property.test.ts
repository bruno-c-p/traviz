import { describe, expect, test } from "bun:test";
import fc from "fast-check";
import { hasSessionChanged, sessionOwner } from "@/features/auth/session-cookies";

const decodeBase64 = (text: string) => Buffer.from(text, "base64").toString("utf8");

const encodeClaims = (claims: string) => Buffer.from(claims, "utf8").toString("base64url");

const sessionToken = (subject: string) =>
  `${encodeClaims(JSON.stringify({ alg: "RS256" }))}.${encodeClaims(JSON.stringify({ sub: subject }))}.signature`;

const userArbitrary = fc.stringMatching(/^user_[A-Za-z0-9]{1,24}$/);
const suffixArbitrary = fc.stringMatching(/^[A-Za-z0-9]{4,12}$/);
const activeClient = "__client_uat=1795555245";

const noiseArbitrary = fc.array(
  fc.tuple(fc.constantFrom("theme", "a", "__clerk_db_jwt"), fc.stringMatching(/^[a-z0-9]{0,8}$/)),
  { maxLength: 4 },
);

const jar = (entries: readonly (readonly [string, string])[]) =>
  entries.map(([name, value]) => `${name}=${value}`).join("; ");

describe("1a5fc38: a tab follows a session that changed in another tab", () => {
  test("reloads exactly when the session cookie names another user", () => {
    fc.assert(
      fc.property(
        userArbitrary,
        userArbitrary,
        fc.option(suffixArbitrary),
        noiseArbitrary,
        (owner, signedIn, suffix, noise) => {
          const sessionName = suffix === null ? "__session" : `__session_${suffix}`;

          const cookie = jar([
            ["__client_uat", "1795555245"],
            ...noise,
            [sessionName, sessionToken(signedIn)],
          ]);

          expect(hasSessionChanged(cookie, owner, decodeBase64)).toBe(owner !== signedIn);
        },
      ),
    );
  });

  test("a plain session cookie another instance left behind never outvotes the suffixed one", () => {
    fc.assert(
      fc.property(
        userArbitrary,
        userArbitrary,
        suffixArbitrary,
        fc.boolean(),
        (owner, stale, suffix, staleFirst) => {
          const plain: [string, string] = ["__session", sessionToken(stale)];
          const suffixed: [string, string] = [`__session_${suffix}`, sessionToken(owner)];
          const cookie = jar(staleFirst ? [plain, suffixed] : [suffixed, plain]);

          expect(sessionOwner(cookie, owner, decodeBase64)).toBe("same");
          expect(sessionOwner(cookie, stale, decodeBase64)).toBe(
            stale === owner ? "same" : "other",
          );
          expect(hasSessionChanged(`${activeClient}; ${cookie}`, stale, decodeBase64)).toBe(
            stale !== owner,
          );
        },
      ),
    );
  });

  test("a signed-out client always reloads, whatever session cookie is left", () => {
    fc.assert(
      fc.property(
        userArbitrary,
        fc.option(userArbitrary),
        noiseArbitrary,
        (owner, leftover, noise) => {
          const entries: [string, string][] = [["__client_uat", "0"], ...noise];

          if (leftover !== null) entries.push(["__session", sessionToken(leftover)]);

          expect(hasSessionChanged(jar(entries), owner, decodeBase64)).toBe(true);
        },
      ),
    );
  });
});
