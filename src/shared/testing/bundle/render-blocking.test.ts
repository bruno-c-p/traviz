import { expect, test } from "bun:test";
import { listPath, welcomePath } from "@/paths";
import { renderBlockingProblems } from "@/shared/testing/bundle/render-blocking";

const page = (head: string): string =>
  `<!DOCTYPE html><html><head>${head}</head><body></body></html>`;

test("passes inline CSS, module scripts, async and deferred scripts", () => {
  expect(
    renderBlockingProblems(
      listPath(),
      page(
        [
          "<style>body{}</style>",
          "<script>document.documentElement.dataset.theme='dark'</script>",
          '<script type="module" src="/_astro/app.js"></script>',
          '<script async src="/_astro/a.js"></script>',
          '<script defer src="/_astro/b.js"></script>',
          '<link rel="modulepreload" href="/_astro/app.js">',
        ].join(""),
      ),
    ),
  ).toEqual([]);
});

test("fails on a linked stylesheet", () => {
  const problems = renderBlockingProblems(
    listPath(),
    page('<link rel="stylesheet" href="/_astro/app.css">'),
  );

  expect(problems).toHaveLength(1);
  expect(problems[0]).toContain("loads the stylesheet /_astro/app.css");
});

test("fails on a classic script with a src", () => {
  const problems = renderBlockingProblems(
    listPath(),
    page('<script src="/_astro/app.js"></script>'),
  );

  expect(problems).toHaveLength(1);
  expect(problems[0]).toContain("blocks parsing");
});

test("fails on a font preload on a signed-in page and allows it on the landing page", () => {
  const fontPreload = page(
    '<link rel="preload" as="font" type="font/woff2" href="/_astro/sans.woff2" crossorigin>',
  );

  const problems = renderBlockingProblems(listPath(), fontPreload);

  expect(problems).toHaveLength(1);
  expect(problems[0]).toContain("preloads the web font /_astro/sans.woff2");
  expect(renderBlockingProblems(welcomePath(), fontPreload)).toEqual([]);
});
