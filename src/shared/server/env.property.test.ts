import { describe, expect, test } from "bun:test";
import fc from "fast-check";
import { z } from "zod";

const VARIABLES = [
  "TURSO_DATABASE_URL",
  "TURSO_AUTH_TOKEN",
  "TRAVIZ_FIXED_USER_ID",
  "TRAVIZ_DB_DELAY_MS",
  "PUBLIC_CLERK_PUBLISHABLE_KEY",
  "NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY",
] as const;

type Variables = Partial<Record<(typeof VARIABLES)[number], string>>;

const envModuleSchema = z.object({
  env: z.object({ PUBLIC_CLERK_PUBLISHABLE_KEY: z.string().optional() }),
});

let importCount = 0;

async function importWith(variables: Variables) {
  const saved = VARIABLES.map((name) => [name, process.env[name]] as const);

  for (const name of VARIABLES) {
    const value = variables[name];

    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }

  importCount += 1;

  try {
    const loaded: unknown = await import(`@/shared/server/env?property=${importCount}`);

    return { ok: true as const, env: envModuleSchema.parse(loaded).env };
  } catch (cause: unknown) {
    return { ok: false as const, message: cause instanceof Error ? cause.message : String(cause) };
  } finally {
    for (const [name, value] of saved) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
}

const textArbitrary = fc.option(fc.stringMatching(/^[A-Za-z0-9_]{0,12}$/), { nil: undefined });

describe("6a6a63a: a missing database URL is named, and only it", () => {
  test("an unset or empty URL fails with one message whatever else is set", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.constantFrom(undefined, ""),
        textArbitrary,
        textArbitrary,
        async (url, token, fixedUser) => {
          const result = await importWith({
            TURSO_DATABASE_URL: url,
            TURSO_AUTH_TOKEN: token,
            TRAVIZ_FIXED_USER_ID: fixedUser,
          });

          expect(result).toEqual({
            ok: false,
            message:
              "Invalid environment: TURSO_DATABASE_URL is required. For local work, run bun run setup, which writes .env.local. To build without a database, set TURSO_DATABASE_URL=libsql://ci-placeholder.turso.io and TURSO_AUTH_TOKEN=ci.",
          });
        },
      ),
      { numRuns: 40 },
    );
  });
});

describe("d03517c: the publishable key falls back to the name the Next app used", () => {
  test("the new name wins when set, the old one fills in, and empty counts as unset", async () => {
    await fc.assert(
      fc.asyncProperty(textArbitrary, textArbitrary, async (current, legacy) => {
        const result = await importWith({
          TURSO_DATABASE_URL: "file:.data/property.db",
          PUBLIC_CLERK_PUBLISHABLE_KEY: current,
          NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: legacy,
        });

        const expected = current || legacy || undefined;

        expect(result.ok && result.env.PUBLIC_CLERK_PUBLISHABLE_KEY).toBe(expected);
      }),
      { numRuns: 40 },
    );
  });
});
