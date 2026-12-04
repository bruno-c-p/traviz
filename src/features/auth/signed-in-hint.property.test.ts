import { describe, expect, test } from "bun:test";
import { runInNewContext } from "node:vm";
import fc from "fast-check";
import {
  clientCookieName,
  isSignedInVisitor,
  signedInHintScript,
} from "@/features/auth/signed-in-hint";
import { SIGNED_OUT_COOKIE } from "@/shared/signed-out-cookie";

const suffixArbitrary = fc.stringMatching(/^[A-Za-z0-9]{4,12}$/);
const timeArbitrary = fc.integer({ min: 1, max: 2_000_000_000 }).map(String);
const cookieValueArbitrary = fc.stringMatching(/^[A-Za-z0-9._-]{0,16}$/);

const otherCookieArbitrary = fc.tuple(
  fc.oneof(
    fc.constant("__client_uat"),
    suffixArbitrary.map((suffix) => `__client_uat_${suffix}`),
    fc.constantFrom("theme", "__session", "__clerk_db_jwt"),
  ),
  fc.oneof(timeArbitrary, cookieValueArbitrary),
);

const jar = (entries: readonly (readonly [string, string])[]) =>
  entries.map(([name, value]) => `${name}=${value}`).join("; ");

const runHintScript = (script: string, cookie: string) => {
  const destinations: string[] = [];
  runInNewContext(script, {
    document: { cookie },
    location: { replace: (destination: string) => destinations.push(destination) },
  });

  return destinations;
};

const foreignJar = (ownSuffix: string) =>
  fc
    .array(otherCookieArbitrary, { maxLength: 6 })
    .map((entries) => entries.filter(([name]) => name !== clientCookieName(ownSuffix)));

describe("5b4e411: the landing page's hint never bounces on another app's cookies", () => {
  test("another Clerk app's client cookies never send a visitor home", () => {
    fc.assert(
      fc.property(
        suffixArbitrary.chain((suffix) => fc.tuple(fc.constant(suffix), foreignJar(suffix))),
        ([suffix, entries]) => {
          expect(isSignedInVisitor(jar(entries), clientCookieName(suffix), SIGNED_OUT_COOKIE)).toBe(
            false,
          );
          expect(runHintScript(signedInHintScript("/", suffix), jar(entries))).toEqual([]);
        },
      ),
    );
  });

  test("this app's signed-in cookie sends a visitor home wherever it sits in the jar", () => {
    fc.assert(
      fc.property(
        suffixArbitrary.chain((suffix) =>
          fc.tuple(fc.constant(suffix), foreignJar(suffix), foreignJar(suffix), timeArbitrary),
        ),
        ([suffix, before, after, time]) => {
          const cookie = jar([...before, [clientCookieName(suffix), time], ...after]);

          expect(runHintScript(signedInHintScript("/", suffix), cookie)).toEqual(["/"]);
        },
      ),
    );
  });

  test("the signed-out cookie the gate sets always stops the hint", () => {
    fc.assert(
      fc.property(
        suffixArbitrary.chain((suffix) =>
          fc.tuple(fc.constant(suffix), foreignJar(suffix), timeArbitrary, fc.boolean()),
        ),
        ([suffix, others, time, signedOutFirst]) => {
          const own: [string, string] = [clientCookieName(suffix), time];
          const signedOut: [string, string] = [SIGNED_OUT_COOKIE, "1"];

          const cookie = jar(
            signedOutFirst ? [signedOut, ...others, own] : [own, ...others, signedOut],
          );

          expect(runHintScript(signedInHintScript("/", suffix), cookie)).toEqual([]);
        },
      ),
    );
  });
});
