import { describe, expect, test } from "bun:test";
import { escapeClearsSelection } from "@/features/globe/globe-escape";
import type { EscapePress } from "@/features/globe/globe-escape";

const UNHANDLED: EscapePress = { key: "Escape", wasHandled: false, isInsideModal: false };

describe("escapeClearsSelection", () => {
  test("an Escape nothing else used clears the shown country", () => {
    expect(escapeClearsSelection(UNHANDLED, true, true)).toBe(true);
  });

  test("an Escape that closed the search list leaves the country selected", () => {
    expect(escapeClearsSelection({ ...UNHANDLED, wasHandled: true }, true, true)).toBe(false);
  });

  test("an Escape that closes a modal dialog leaves the country selected", () => {
    expect(escapeClearsSelection({ ...UNHANDLED, isInsideModal: true }, true, true)).toBe(false);
  });

  test("other keys, a hidden globe or no selection change nothing", () => {
    expect(escapeClearsSelection({ ...UNHANDLED, key: "Enter" }, true, true)).toBe(false);
    expect(escapeClearsSelection(UNHANDLED, false, true)).toBe(false);
    expect(escapeClearsSelection(UNHANDLED, true, false)).toBe(false);
  });
});
