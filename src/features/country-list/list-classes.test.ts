import { expect, test } from "bun:test";
import { countClass, fullCountStyle } from "@/features/country-list/list-classes";

test("a chip count keeps room for its widest value, every country marked", () => {
  expect(fullCountStyle(59)).toBe("min-width:5ch");
  expect(fullCountStyle(250)).toBe("min-width:7ch");
});

test("a count keeps three digits of room and fixed-width digits, active or not", () => {
  for (const isActive of [true, false]) {
    expect(countClass(isActive)).toContain("min-w-[3ch]");
    expect(countClass(isActive)).toContain("tabular-nums");
  }
});
