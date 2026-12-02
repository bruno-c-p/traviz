import { describe, expect, test } from "bun:test";
import {
  decodeShareCreateResult,
  decodeShareMarks,
  encodeShareCreateResult,
  encodeShareMarks,
  encodeShareRequest,
} from "@/features/sharing/share-wire";

describe("share wire", () => {
  test("create results round-trip", () => {
    expect(decodeShareCreateResult(encodeShareCreateResult({ ok: true, shareId: "abc" }))).toEqual({
      ok: true,
      shareId: "abc",
    });
    expect(
      decodeShareCreateResult(encodeShareCreateResult({ ok: false, reason: "signed-out" })),
    ).toEqual({ ok: false, reason: "signed-out" });
  });

  test("an unreadable answer counts as unavailable", () => {
    expect(decodeShareCreateResult("")).toEqual({ ok: false, reason: "unavailable" });
    expect(decodeShareCreateResult("status=ok")).toEqual({ ok: false, reason: "unavailable" });
    expect(decodeShareCreateResult("status=teapot")).toEqual({ ok: false, reason: "unavailable" });
  });

  test("the request carries only the owner", () => {
    expect(encodeShareRequest("user_a")).toBe("owner=user_a");
  });

  test("marks round-trip and unknown states are dropped", () => {
    expect(decodeShareMarks(encodeShareMarks({ FRA: "visited", JPN: "want" }))).toEqual({
      FRA: "visited",
      JPN: "want",
    });
    expect(decodeShareMarks("FRA=visited&JPN=loved")).toEqual({ FRA: "visited" });
  });
});
