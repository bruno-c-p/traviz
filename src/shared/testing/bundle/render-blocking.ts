import { ROUTES } from "@/paths";
import { attributeOf, hasAttribute, tagsIn } from "@/shared/testing/bundle/page-scripts";

const relTokensOf = (tag: string): string[] =>
  attributeOf(tag, "rel")?.toLowerCase().split(/\s+/) ?? [];

const signedInRoutes = new Set<string>(
  ROUTES.filter((route) => route.access === "signedIn").map((route) => route.path),
);

export function renderBlockingProblems(route: string, html: string): string[] {
  const links = tagsIn(html, "link");

  const stylesheets = links.flatMap((tag) =>
    relTokensOf(tag).includes("stylesheet")
      ? [
          `loads the stylesheet ${attributeOf(tag, "href") ?? "(no href)"}. Keep every stylesheet inline, as inlineStylesheets: "always" does`,
        ]
      : [],
  );

  const blockingScripts = tagsIn(html, "script").flatMap((tag) => {
    const source = attributeOf(tag, "src");
    const type = attributeOf(tag, "type")?.toLowerCase() ?? "";

    const isDeferred =
      type === "module" || hasAttribute(tag, "async") || hasAttribute(tag, "defer");

    return source === undefined || isDeferred
      ? []
      : [`loads ${source} as a classic script that blocks parsing. Load it as type="module"`];
  });

  const fontPreloads = signedInRoutes.has(route)
    ? links.flatMap((tag) =>
        relTokensOf(tag).includes("preload") && attributeOf(tag, "as")?.toLowerCase() === "font"
          ? [
              `preloads the web font ${attributeOf(tag, "href") ?? "(no href)"}. A font preload measured as a later first paint on a slow link, so a signed-in page never preloads one`,
            ]
          : [],
      )
    : [];

  return [...stylesheets, ...blockingScripts, ...fontPreloads];
}
