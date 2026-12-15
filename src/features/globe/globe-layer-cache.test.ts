import { describe, expect, test } from "bun:test";
import { deviceBounds } from "@/features/globe/globe-layer-cache";

describe("deviceBounds", () => {
  test("covers the circle in whole device pixels", () => {
    expect(deviceBounds([100.25, 50.5], 20.1, 2, { width: 400, height: 200 })).toEqual({
      x: 160,
      y: 60,
      width: 81,
      height: 82,
    });
  });

  test("stays inside the canvas", () => {
    expect(deviceBounds([10, 10], 50, 1, { width: 40, height: 30 })).toEqual({
      x: 0,
      y: 0,
      width: 40,
      height: 30,
    });
  });

  test("is empty when the circle is outside the canvas", () => {
    expect(deviceBounds([-100, -100], 10, 1, { width: 40, height: 30 }).width).toBe(0);
  });
});
