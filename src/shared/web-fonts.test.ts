import { expect, test } from "bun:test";
import {
  WEB_FONTS_AFTER_LOAD_SCRIPT,
  WEB_FONTS_STORAGE_KEY,
  useWebFontsAfterLoad,
} from "@/shared/web-fonts";
import type { FontsRoot } from "@/shared/web-fonts";

function fakePage(stored: Map<string, string>) {
  const root: FontsRoot = { dataset: {} };
  const loadListeners: (() => void)[] = [];

  const page = {
    localStorage: {
      getItem: (key: string) => stored.get(key) ?? null,
      setItem: (key: string, value: string) => {
        stored.set(key, value);
      },
    },
    addEventListener: (_type: "load", listener: () => void) => {
      loadListeners.push(listener);
    },
  };

  useWebFontsAfterLoad(root, page, WEB_FONTS_STORAGE_KEY);

  return { root, fireLoad: () => loadListeners.forEach((listener) => listener()) };
}

test("a first visit waits for the load event before using the web fonts", () => {
  const stored = new Map<string, string>();
  const { root, fireLoad } = fakePage(stored);

  expect(root.dataset.webFonts).toBeUndefined();

  fireLoad();

  expect(root.dataset.webFonts).toBe("");
  expect(stored.get(WEB_FONTS_STORAGE_KEY)).toBe("1");
});

test("a visit after the fonts were fetched uses them at once", () => {
  const { root } = fakePage(new Map([[WEB_FONTS_STORAGE_KEY, "1"]]));

  expect(root.dataset.webFonts).toBe("");
});

test("the inline script runs the tested function on the page's root", () => {
  expect(
    WEB_FONTS_AFTER_LOAD_SCRIPT.endsWith(
      `)(document.documentElement,window,"${WEB_FONTS_STORAGE_KEY}")`,
    ),
  ).toBe(true);
  expect(WEB_FONTS_AFTER_LOAD_SCRIPT).not.toContain("import");
});
