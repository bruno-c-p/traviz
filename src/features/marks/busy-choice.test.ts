import { expect, test } from "bun:test";
import { busyChoice } from "@/features/marks/busy-choice";

test("the tapped choice is busy while its country saves", () => {
  expect(busyChoice({ code: "JPN", state: "want" }, "JPN", ["JPN"])).toBe("want");
  expect(busyChoice({ code: "JPN", state: "visited" }, "JPN", "all")).toBe("visited");
});

test("no choice is busy once the country has saved", () => {
  expect(busyChoice({ code: "JPN", state: "want" }, "JPN", [])).toBeUndefined();
  expect(busyChoice({ code: "JPN", state: "want" }, "JPN", ["FRA"])).toBeUndefined();
});

test("a choice tapped on another country is not busy on the shown one", () => {
  expect(busyChoice({ code: "FRA", state: "want" }, "JPN", ["FRA", "JPN"])).toBeUndefined();
});

test("a save that nobody tapped here shows no busy choice", () => {
  expect(busyChoice(null, "JPN", ["JPN"])).toBeUndefined();
});
