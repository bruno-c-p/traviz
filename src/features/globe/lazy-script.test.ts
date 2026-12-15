import { describe, expect, test } from "bun:test";
import { needsLazyScript } from "@/features/globe/lazy-script";

describe("needsLazyScript", () => {
  test("a page without the script needs it", () => {
    expect(needsLazyScript([])).toBe(true);
  });

  test("a script that is loading or has run is left alone", () => {
    expect(needsLazyScript([false])).toBe(false);
    expect(needsLazyScript([true, false])).toBe(false);
  });

  test("a script that failed to download is tried again", () => {
    expect(needsLazyScript([true])).toBe(true);
  });
});
