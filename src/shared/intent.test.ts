import { expect, test } from "bun:test";
import { createPrefetcher } from "@/shared/intent";

test("a URL is prefetched once however often the pointer comes back", () => {
  const added: string[] = [];

  const prefetch = createPrefetcher(
    (url) => added.push(url),
    () => false,
  );

  prefetch("https://clerk.example/clerk.browser.js");
  prefetch("https://clerk.example/clerk.browser.js");
  prefetch("https://clerk.example/other.js");

  expect(added).toEqual([
    "https://clerk.example/clerk.browser.js",
    "https://clerk.example/other.js",
  ]);
});

test("nothing is prefetched while the reader saves data, and a later intent still can", () => {
  const added: string[] = [];
  let savesData = true;

  const prefetch = createPrefetcher(
    (url) => added.push(url),
    () => savesData,
  );

  prefetch("https://clerk.example/clerk.browser.js");
  expect(added).toEqual([]);

  savesData = false;
  prefetch("https://clerk.example/clerk.browser.js");
  expect(added).toEqual(["https://clerk.example/clerk.browser.js"]);
});
