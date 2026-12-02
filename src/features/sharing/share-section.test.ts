import { describe, expect, test } from "bun:test";
import {
  CREATE_LINK_LABEL,
  CREATE_NEW_LINK_LABEL,
  CREATING_LINK_LABEL,
  createLinkLabel,
  createShareSection,
} from "@/features/sharing/share-section";
import type { ShareSectionView } from "@/features/sharing/share-section";
import type { ShareCreateResult } from "@/features/sharing/share-wire";

function harness(options: { saving?: boolean; results?: ShareCreateResult[] } = {}) {
  const views: ShareSectionView[] = [];
  const results = [...(options.results ?? [{ ok: true, shareId: "first" }])];
  let creates = 0;

  const section = createShareSection({
    isSaving: () => options.saving ?? false,
    create: () => {
      creates += 1;
      const result = results.shift();

      return result === undefined ? Promise.reject(new Error("offline")) : Promise.resolve(result);
    },
    show: (view) => views.push(view),
  });

  return { section, views, creates: () => creates };
}

describe("the share section", () => {
  test("creating a link shows progress, then the new link", async () => {
    const { section, views } = harness();

    await section.createLink();

    expect(views).toEqual([
      { isCreating: true, shareId: null, problem: null },
      { isCreating: false, shareId: "first", problem: null },
    ]);
  });

  test("a second press while one is in flight sends nothing more", async () => {
    const { section, creates } = harness();

    const first = section.createLink();
    await section.createLink();
    await first;

    expect(creates()).toBe(1);
  });

  test("while marks are saving, no link is made and the person is told why", async () => {
    const { section, views, creates } = harness({ saving: true });

    await section.createLink();

    expect(creates()).toBe(0);
    expect(views).toEqual([{ isCreating: false, shareId: null, problem: "saving" }]);
  });

  test("a refusal keeps the previous link and says what went wrong", async () => {
    const { section } = harness({
      results: [
        { ok: true, shareId: "first" },
        { ok: false, reason: "signed-out" },
      ],
    });

    await section.createLink();
    await section.createLink();

    expect(section.view()).toEqual({ isCreating: false, shareId: "first", problem: "signed-out" });

    section.forgetProblem();

    expect(section.view().problem).toBeNull();
  });

  test("a network error counts as unavailable", async () => {
    const { section } = harness({ results: [] });

    await section.createLink();

    expect(section.view().problem).toBe("unavailable");
  });

  test("the button names what it will do next", () => {
    expect(createLinkLabel({ isCreating: false, shareId: null, problem: null })).toBe(
      CREATE_LINK_LABEL,
    );
    expect(createLinkLabel({ isCreating: true, shareId: null, problem: null })).toBe(
      CREATING_LINK_LABEL,
    );
    expect(createLinkLabel({ isCreating: false, shareId: "first", problem: null })).toBe(
      CREATE_NEW_LINK_LABEL,
    );
  });
});
