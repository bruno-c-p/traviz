import { expect, test } from "bun:test";
import { Glob } from "bun";
import { readRepoFile, sourceDirectory } from "@/shared/testing/repo-files";

process.env["TURSO_DATABASE_URL"] ??= "file::memory:";

const { handleMarkChange, handleMarksRead } = await import("@/features/marks/server");
const { handleShareCreate } = await import("@/features/sharing/server");

const handlers = new Map([
  ["handleMarkChange", handleMarkChange],
  ["handleMarksRead", handleMarksRead],
  ["handleShareCreate", handleShareCreate],
]);

const declaredHandlers = (): string[] =>
  [...new Glob("features/*/server.ts").scanSync(sourceDirectory)].flatMap((file) =>
    [...readRepoFile(`src/${file}`).matchAll(/export (?:async )?function (handle[A-Z]\w*)/g)].map(
      (match) => match[1] ?? "",
    ),
  );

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

test("covers every handle* function a feature's server.ts declares", () => {
  expect(declaredHandlers().sort()).toEqual([...handlers.keys()].sort());
});

test("every handler refuses a request from another origin with 403 before it reads anything", async () => {
  for (const [name, handler] of handlers)
    expect([name, (await handler(foreignRequest(), "user_test")).status]).toEqual([name, 403]);
});
