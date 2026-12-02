import { afterAll, afterEach, beforeEach, describe, expect, test } from "bun:test";
import { createClient, type Client } from "@libsql/client";
import { mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import type { Marks } from "@/features/marks/core";
import { answerShareCreate } from "@/features/sharing/share-api";
import type { ShareCreateDependencies } from "@/features/sharing/share-api";
import { createShareId, insertShare, readShare } from "@/features/sharing/services/shares";
import { createSharesTableSql, createSharesUserIndexSql } from "@/shared/server/shares-table";

const ORIGIN = "https://traviz.test";
const SHARE_ID = "AAAAAAAAAAAAAAAAAAAAAA";
const CREATED_AT = new Date("2026-03-04T05:06:07.000Z");

const databaseDirectory = join(
  import.meta.dir,
  "..",
  "..",
  "..",
  ".data",
  `share-api-test-${process.pid}`,
);

let databaseCount = 0;
let client: Client;

beforeEach(async () => {
  databaseCount += 1;
  mkdirSync(databaseDirectory, { recursive: true });
  client = createClient({ url: `file:${join(databaseDirectory, `shares-${databaseCount}.db`)}` });
  await client.execute(createSharesTableSql);
  await client.execute(createSharesUserIndexSql);
});

afterEach(() => {
  client.close();
});

afterAll(() => {
  rmSync(databaseDirectory, { recursive: true, force: true });
});

function post(body: string, origin: string | null = ORIGIN): Request {
  const headers = new Headers({ host: "traviz.test" });

  if (origin !== null) headers.set("origin", origin);

  return new Request(`${ORIGIN}/api/shares/create`, {
    method: "POST",
    body: new URLSearchParams(body),
    headers,
  });
}

const ownMarks: Marks = { FRA: "visited", JPN: "want", ATA: "not_interested" };

function signedInAs(userId: string | null): ShareCreateDependencies {
  return {
    getUserId: () => Promise.resolve(userId),
    readMarks: (ownerId) => Promise.resolve({ ok: true, ownerId, marks: ownMarks }),
    saveShare: (share) => insertShare(client, share),
    createId: () => SHARE_ID,
    now: () => CREATED_AT,
    logWriteError: () => {},
  };
}

async function answer(response: Promise<Response>): Promise<[number, string]> {
  const settled = await response;

  return [settled.status, await settled.text()];
}

async function shareCount(): Promise<number> {
  const result = await client.execute("SELECT id FROM shares");

  return result.rows.length;
}

describe("the create route", () => {
  test("the signed-in owner gets a link to a frozen copy of their own marks", async () => {
    expect(await answer(answerShareCreate(post("owner=user_a"), signedInAs("user_a")))).toEqual([
      200,
      `status=ok&id=${SHARE_ID}`,
    ]);

    expect(await readShare(client, SHARE_ID)).toEqual({
      id: SHARE_ID,
      marks: ownMarks,
      createdAt: CREATED_AT.toISOString(),
    });

    const stored = await client.execute("SELECT user_id FROM shares");

    expect(stored.rows[0]?.["user_id"]).toBe("user_a");
  });

  test("marks sent in the body are ignored in favour of the stored ones", async () => {
    await answerShareCreate(post("owner=user_a&FRA=want&USA=visited"), signedInAs("user_a"));

    expect((await readShare(client, SHARE_ID))?.marks).toEqual(ownMarks);
  });

  test("a request from another origin, or with none, is refused before anything is read", async () => {
    let sessionReads = 0;

    const dependencies = {
      ...signedInAs("user_a"),
      getUserId: () => {
        sessionReads += 1;

        return Promise.resolve("user_a");
      },
    };

    expect(
      await answer(answerShareCreate(post("owner=user_a", "https://evil.test"), dependencies)),
    ).toEqual([403, "status=rejected"]);
    expect(await answer(answerShareCreate(post("owner=user_a", null), dependencies))).toEqual([
      403,
      "status=rejected",
    ]);
    expect(sessionReads).toBe(0);
    expect(await shareCount()).toBe(0);
  });

  test("a signed-out request is answered signed-out and stores nothing", async () => {
    expect(await answer(answerShareCreate(post("owner=user_a"), signedInAs(null)))).toEqual([
      401,
      "status=signed-out",
    ]);
    expect(await shareCount()).toBe(0);
  });

  test("a share asked for another account is refused", async () => {
    expect(await answer(answerShareCreate(post("owner=user_a"), signedInAs("user_b")))).toEqual([
      409,
      "status=other-account",
    ]);
    expect(await shareCount()).toBe(0);
  });

  test("a request with no owner is rejected", async () => {
    expect(await answer(answerShareCreate(post(""), signedInAs("user_a")))).toEqual([
      400,
      "status=rejected",
    ]);
  });

  test("marks that cannot be read are answered unavailable and store nothing", async () => {
    const dependencies: ShareCreateDependencies = {
      ...signedInAs("user_a"),
      readMarks: (ownerId) => Promise.resolve({ ok: false, ownerId }),
    };

    expect(await answer(answerShareCreate(post("owner=user_a"), dependencies))).toEqual([
      503,
      "status=unavailable",
    ]);
    expect(await shareCount()).toBe(0);
  });

  test("a database failure is answered unavailable", async () => {
    await client.execute("DROP TABLE shares");

    expect(await answer(answerShareCreate(post("owner=user_a"), signedInAs("user_a")))).toEqual([
      503,
      "status=unavailable",
    ]);
  });
});

describe("reading a share", () => {
  test("an unknown or malformed id finds nothing", async () => {
    expect(await readShare(client, SHARE_ID)).toBeNull();
    expect(await readShare(client, "x' OR 1=1 --")).toBeNull();
    expect(await readShare(client, "")).toBeNull();
  });

  test("stored marks for unknown countries or states are dropped", async () => {
    await client.execute({
      sql: "INSERT INTO shares (id, user_id, marks, created_at) VALUES (?, ?, ?, ?)",
      args: [SHARE_ID, "user_a", "FRA=visited&XXX=visited&JPN=loved", CREATED_AT.toISOString()],
    });

    expect((await readShare(client, SHARE_ID))?.marks).toEqual({ FRA: "visited" });
  });

  test("new ids are 22 url-safe characters and do not repeat", () => {
    const ids = new Set(Array.from({ length: 200 }, () => createShareId()));

    expect(ids.size).toBe(200);

    for (const id of ids) expect(id).toMatch(/^[A-Za-z0-9_-]{22}$/);
  });
});
