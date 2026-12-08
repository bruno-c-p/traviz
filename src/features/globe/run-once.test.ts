import { describe, expect, test } from "bun:test";
import { runOnce } from "@/features/globe/run-once";

describe("runOnce", () => {
  test("runs the work on the first call only", () => {
    let runs = 0;

    const trigger = runOnce(() => {
      runs += 1;
    });

    trigger();
    trigger();
    trigger();

    expect(runs).toBe(1);
  });

  test("does nothing until called", () => {
    let runs = 0;

    runOnce(() => {
      runs += 1;
    });

    expect(runs).toBe(0);
  });
});
