import { describe, expect, test } from "bun:test";
import { createLatestRequest } from "@/shared/latest-request";

describe("createLatestRequest", () => {
  test("only the newest request stays the latest", () => {
    const requests = createLatestRequest();
    const first = requests.begin();
    const second = requests.begin();

    expect(first.isLatest()).toBe(false);
    expect(second.isLatest()).toBe(true);
  });

  test("superseding leaves no request the latest", () => {
    const requests = createLatestRequest();
    const ticket = requests.begin();

    requests.supersede();

    expect(ticket.isLatest()).toBe(false);
  });
});
