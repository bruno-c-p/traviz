import { afterAll, afterEach, beforeEach, describe, expect, test } from "bun:test";
import { createClient, type Client } from "@libsql/client";
import { mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { answerMarkChange, answerMarksRead } from "@/features/marks/marks-api";
import { markRowSchema } from "@/features/marks/schemas";
import { createMarksTableSql } from "@/shared/server/marks-table";

const ORIGIN = "https://traviz.test";

const databaseDirectory = join(
  import.meta.dir,
  "..",
  "..",
  "..",
  ".data",
  `marks-api-test-${process.pid}`,
);

let databaseCount = 0;
let client: Client;

beforeEach(async () => {
  databaseCount += 1;
  mkdirSync(databaseDirectory, { recursive: true });
  client = createClient({ url: `file:${join(databaseDirectory, `marks-${databaseCount}.db`)}` });
  await client.execute(createMarksTableSql);
});

afterEach(() => {
  client.close();
});

afterAll(() => {
  rmSync(databaseDirectory, { recursive: true, force: true });
});

function post(path: string, body: string, origin: string | null = ORIGIN): Request {
  const headers = new Headers({ host: "traviz.test" });

  if (origin !== null) headers.set("origin", origin);

  return new Request(`${ORIGIN}${path}`, {
    method: "POST",
    body: new URLSearchParams(body),
    headers,
  });
}

function database() {
  return {
    client,
    logWriteError: () => {},
    logReadError: () => {},
  };
}

async function storedMarks(userId: string) {
  const result = await client.execute({
    sql: "SELECT code, state FROM marks WHERE user_id = ? ORDER BY code",
    args: [userId],
  });

  return result.rows.map((row) => markRowSchema.parse(row));
}

async function answer(response: Promise<Response>): Promise<[number, string]> {
  const settled = await response;

  return [settled.status, await settled.text()];
}

describe("the apply route", () => {
  const setZambia = "owner=user_a&kind=set&code=ZMB&state=want";

  test("a set, a clear and a reset each write the signed-in user's rows", async () => {
    const apply = (body: string) =>
      answer(answerMarkChange(post("/api/marks/apply", body), "user_a", database()));

    expect(await apply(setZambia)).toEqual([200, "ok"]);
    expect(await apply("owner=user_a&kind=set&code=FRA&state=visited")).toEqual([200, "ok"]);
    expect(await storedMarks("user_a")).toEqual([
      { code: "FRA", state: "visited" },
      { code: "ZMB", state: "want" },
    ]);

    expect(await apply("owner=user_a&kind=clear&code=ZMB")).toEqual([200, "ok"]);
    expect(await storedMarks("user_a")).toEqual([{ code: "FRA", state: "visited" }]);

    expect(await apply("owner=user_a&kind=reset")).toEqual([200, "ok"]);
    expect(await storedMarks("user_a")).toEqual([]);
  });

  test("a request from another origin, or with none, is refused before anything is read", async () => {
    const apply = (origin: string | null) =>
      answer(answerMarkChange(post("/api/marks/apply", setZambia, origin), "user_a", database()));

    expect(await apply("https://evil.test")).toEqual([403, "rejected"]);
    expect(await apply(null)).toEqual([403, "rejected"]);
    expect(await storedMarks("user_a")).toEqual([]);
  });

  test("a signed-out request is answered signed-out and writes nothing", async () => {
    expect(
      await answer(answerMarkChange(post("/api/marks/apply", setZambia), null, database())),
    ).toEqual([401, "signed-out"]);
    expect(
      await answer(answerMarkChange(post("/api/marks/apply", "nonsense"), null, database())),
    ).toEqual([401, "signed-out"]);
    expect(await storedMarks("user_a")).toEqual([]);
  });

  test("a change made for another account is refused and writes for neither", async () => {
    expect(
      await answer(answerMarkChange(post("/api/marks/apply", setZambia), "user_b", database())),
    ).toEqual([409, "other-account"]);
    expect(await storedMarks("user_a")).toEqual([]);
    expect(await storedMarks("user_b")).toEqual([]);
  });

  test("a reset from a tab still owned by user A is refused once the session is user B", async () => {
    await answerMarkChange(post("/api/marks/apply", setZambia), "user_a", database());

    expect(
      await answer(
        answerMarkChange(post("/api/marks/apply", "owner=user_a&kind=reset"), "user_b", database()),
      ),
    ).toEqual([409, "other-account"]);
    expect(await storedMarks("user_a")).toEqual([{ code: "ZMB", state: "want" }]);
  });

  test.each([
    "nonsense",
    "owner=user_a&kind=set&code=ZMB&state=loved",
    "owner=user_a&kind=set&code=XXX&state=want",
    "owner=user_a&kind=clear&code=",
  ])("the malformed change %p is rejected", async (body) => {
    expect(
      await answer(answerMarkChange(post("/api/marks/apply", body), "user_a", database())),
    ).toEqual([400, "rejected"]);
    expect(await storedMarks("user_a")).toEqual([]);
  });

  test("a database failure is answered unavailable", async () => {
    await client.execute("DROP TABLE marks");

    expect(
      await answer(answerMarkChange(post("/api/marks/apply", setZambia), "user_a", database())),
    ).toEqual([503, "unavailable"]);
  });
});

describe("the read route", () => {
  test("the signed-in owner reads a snapshot of their own marks", async () => {
    await answerMarkChange(
      post("/api/marks/apply", "owner=user_a&kind=set&code=ZMB&state=want"),
      "user_a",
      database(),
    );

    expect(
      await answer(answerMarksRead(post("/api/marks/read", "owner=user_a"), "user_a", database())),
    ).toEqual([200, "owner=user_a&status=ok&ZMB=want"]);
  });

  test("another account, a signed-out user and another origin get no marks", async () => {
    await answerMarkChange(
      post("/api/marks/apply", "owner=user_a&kind=set&code=ZMB&state=want"),
      "user_a",
      database(),
    );

    const read = (userId: string | null, origin: string | null = ORIGIN) =>
      answer(answerMarksRead(post("/api/marks/read", "owner=user_a", origin), userId, database()));

    expect(await read("user_b")).toEqual([409, "owner=user_a&status=failed"]);
    expect(await read(null)).toEqual([401, "owner=user_a&status=failed"]);
    expect(await read("user_a", "https://evil.test")).toEqual([403, ""]);
    expect(await read("user_a", null)).toEqual([403, ""]);
  });

  test("a read with no owner is refused", async () => {
    expect(
      await answer(answerMarksRead(post("/api/marks/read", ""), "user_a", database())),
    ).toEqual([400, ""]);
  });
});
