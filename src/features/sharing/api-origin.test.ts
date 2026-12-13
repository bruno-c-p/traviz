import { expect, test } from "bun:test";
import { Glob } from "bun";
import { join } from "node:path";
import { z } from "zod";
import { sourceDirectory } from "@/shared/testing/repo-files";

process.env["TURSO_DATABASE_URL"] ??= "file::memory:";

const { handleAppVersion } = await import("@/features/app-shell/server");
const { handleMarkChange, handleMarksRead } = await import("@/features/marks/server");
const { handleShareCreate } = await import("@/features/sharing/server");

const handlers = new Map([
  ["handleAppVersion", handleAppVersion],
  ["handleMarkChange", handleMarkChange],
  ["handleMarksRead", handleMarksRead],
  ["handleShareCreate", handleShareCreate],
]);

const serverEntries = [...new Glob("features/*/server.ts").scanSync(sourceDirectory)];

const exportedHandlers = async (): Promise<string[]> => {
  const modules = await Promise.all(
    serverEntries.map(async (file) => {
      const loaded: unknown = await import(join(sourceDirectory, file));

      return Object.keys(z.record(z.string(), z.unknown()).parse(loaded));
    }),
  );

  return modules.flat().filter((name) => /^handle[A-Z]/.test(name));
};

const foreignRequest = (): Request =>
  new Request("https://traviz.example/api/any", {
    method: "POST",
    headers: {
      origin: "https://attacker.example",
      host: "traviz.example",
      "sec-fetch-site": "cross-site",
      "content-type": "application/x-www-form-urlencoded",
    },
    body: "ownerId=user_test",
  });

test("covers every handle* export of every feature's server.ts, however it is declared", async () => {
  expect(serverEntries.length).toBeGreaterThan(1);
  expect((await exportedHandlers()).sort()).toEqual([...handlers.keys()].sort());
});

test("every handler refuses a request from another origin with 403 before it reads anything", async () => {
  for (const [name, handler] of handlers)
    expect([name, (await handler(foreignRequest(), "user_test")).status]).toEqual([name, 403]);
});
