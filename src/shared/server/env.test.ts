import { afterEach, expect, test } from "bun:test";
import { z } from "zod";

const envModulePath = "@/shared/server/env";
const originalDatabaseUrl = process.env.TURSO_DATABASE_URL;
const originalAuthToken = process.env.TURSO_AUTH_TOKEN;
const originalFixedUserId = process.env.TRAVIZ_FIXED_USER_ID;
const originalPublishableKey = process.env.PUBLIC_CLERK_PUBLISHABLE_KEY;
const originalLegacyPublishableKey = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
const originalRotaUrl = process.env.ROTA_URL;

const envModuleSchema = z.object({
  env: z.object({
    TURSO_DATABASE_URL: z.string(),
    TURSO_AUTH_TOKEN: z.string().optional(),
    TRAVIZ_FIXED_USER_ID: z.string().optional(),
    PUBLIC_CLERK_PUBLISHABLE_KEY: z.string().optional(),
    ROTA_URL: z.string().optional(),
  }),
});

function setVariable(name: string, value: string | undefined): void {
  if (value === undefined) delete process.env[name];
  else process.env[name] = value;
}

function useDatabase(databaseUrl: string | undefined, authToken: string | undefined): void {
  setVariable("TURSO_DATABASE_URL", databaseUrl);
  setVariable("TURSO_AUTH_TOKEN", authToken);
  setVariable("TRAVIZ_FIXED_USER_ID", undefined);
  setVariable("TRAVIZ_DB_DELAY_MS", undefined);
}

async function importEnv(caseName: string) {
  const loaded: unknown = await import(`${envModulePath}?case=${caseName}`);

  return envModuleSchema.parse(loaded).env;
}

async function importFailure(caseName: string): Promise<string> {
  return importEnv(caseName).then(
    () => "imported",
    (cause: unknown) => (cause instanceof Error ? cause.message : String(cause)),
  );
}

afterEach(() => {
  useDatabase(originalDatabaseUrl, originalAuthToken);
  setVariable("TRAVIZ_FIXED_USER_ID", originalFixedUserId);
  setVariable("PUBLIC_CLERK_PUBLISHABLE_KEY", originalPublishableKey);
  setVariable("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", originalLegacyPublishableKey);
  setVariable("ROTA_URL", originalRotaUrl);
});

test("a missing database URL fails at import", async () => {
  useDatabase(undefined, undefined);

  expect(await importFailure("missing")).toStartWith(
    "Invalid environment: TURSO_DATABASE_URL is required. For local work, run bun run setup",
  );
});

test("a file: database needs no auth token", async () => {
  useDatabase("file:.data/dev.db", undefined);

  expect(await importEnv("file")).toMatchObject({ TURSO_DATABASE_URL: "file:.data/dev.db" });
});

test("a remote database without an auth token fails at import", async () => {
  useDatabase("libsql://x.turso.io", undefined);

  expect(await importFailure("remote-without-token")).toStartWith(
    "Invalid environment: TURSO_AUTH_TOKEN is required unless TURSO_DATABASE_URL starts with file:. For local work, run bun run setup",
  );
});

test("a remote database with an auth token passes", async () => {
  useDatabase("libsql://x.turso.io", "token");

  expect(await importEnv("remote-with-token")).toMatchObject({
    TURSO_DATABASE_URL: "libsql://x.turso.io",
    TURSO_AUTH_TOKEN: "token",
  });
});

test("a fixed user is accepted with a file: database", async () => {
  useDatabase("file:.data/dev.db", undefined);
  setVariable("TRAVIZ_FIXED_USER_ID", "user_fixed");

  expect(await importEnv("fixed-user-file")).toMatchObject({ TRAVIZ_FIXED_USER_ID: "user_fixed" });
});

test("a fixed user with a remote database fails at import", async () => {
  useDatabase("libsql://x.turso.io", "token");
  setVariable("TRAVIZ_FIXED_USER_ID", "user_fixed");

  expect(await importFailure("fixed-user-remote")).toStartWith(
    "Invalid environment: TRAVIZ_FIXED_USER_ID is allowed only when TURSO_DATABASE_URL starts with file:. For local work, run bun run setup",
  );
});

test("an empty fixed user counts as unset", async () => {
  useDatabase("libsql://x.turso.io", "token");
  setVariable("TRAVIZ_FIXED_USER_ID", "");

  expect((await importEnv("fixed-user-empty")).TRAVIZ_FIXED_USER_ID).toBeUndefined();
});

test("a database delay is refused with a remote database", async () => {
  useDatabase("libsql://x.turso.io", "token");
  setVariable("TRAVIZ_DB_DELAY_MS", "250");

  expect(await importFailure("delay-remote")).toStartWith(
    "Invalid environment: TRAVIZ_DB_DELAY_MS is allowed only when TURSO_DATABASE_URL starts with file:. For local work, run bun run setup",
  );
});

test("the publishable key is still read from the name the Next app used", async () => {
  useDatabase("file:.data/dev.db", undefined);
  setVariable("PUBLIC_CLERK_PUBLISHABLE_KEY", undefined);
  setVariable("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "pk_test_old_name");

  expect(await importEnv("legacy-key")).toMatchObject({
    PUBLIC_CLERK_PUBLISHABLE_KEY: "pk_test_old_name",
  });
});

test("the new publishable key name wins over the old one", async () => {
  useDatabase("file:.data/dev.db", undefined);
  setVariable("PUBLIC_CLERK_PUBLISHABLE_KEY", "pk_test_new_name");
  setVariable("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "pk_test_old_name");

  expect(await importEnv("both-keys")).toMatchObject({
    PUBLIC_CLERK_PUBLISHABLE_KEY: "pk_test_new_name",
  });
});

test("a Rota address the plan-trip link could not open fails at import", async () => {
  useDatabase("file:.data/dev.db", undefined);

  for (const [caseName, rotaUrl] of [
    ["rota-no-scheme", "rota.example.com"],
    ["rota-script", "javascript:alert(1)"],
  ]) {
    setVariable("ROTA_URL", rotaUrl);

    expect(await importFailure(caseName)).toStartWith(
      "Invalid environment: ROTA_URL must be an http or https address.",
    );
  }
});

test("an https Rota address passes and an empty one counts as unset", async () => {
  useDatabase("file:.data/dev.db", undefined);
  setVariable("ROTA_URL", "https://rota.example.com/app");

  expect(await importEnv("rota-https")).toMatchObject({ ROTA_URL: "https://rota.example.com/app" });

  setVariable("ROTA_URL", "");

  expect((await importEnv("rota-empty")).ROTA_URL).toBeUndefined();
});
