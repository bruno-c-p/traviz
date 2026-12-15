import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { parseArgs } from "node:util";
import {
  accountMenuFragmentPath,
  globeFragmentPath,
  homePath,
  listPath,
  sharePath,
  signInPath,
  statsPath,
  welcomePath,
} from "@/paths";
import { pageRoutes, renderRoutes } from "@/shared/testing/bundle/render-routes";
import { renderBlockingProblems } from "@/shared/testing/bundle/render-blocking";
import { measureRoute, type RouteBundle } from "@/shared/testing/bundle/route-bundle";

const { values: options } = parseArgs({
  options: {
    root: { type: "string" },
    pages: { type: "string" },
    "production-static": { type: "string" },
  },
});

const repoRoot = join(import.meta.dirname, "..");
const buildRoot = resolve(options.root ?? repoRoot);
const clientRoot = join(buildRoot, "dist", "client");
const buildHint = "Run bun run build:node first.";

const routesWithModuleScript: string[] = [
  homePath(),
  listPath(),
  statsPath(),
  welcomePath(),
  signInPath(),
  sharePath(),
  accountMenuFragmentPath(),
];

const routesWithLazyScript: string[] = [
  homePath(),
  globeFragmentPath(),
  welcomePath(),
  sharePath(),
];

const sizeFields = ["firstLoadGzipBytes", "lazyGzipBytes", "htmlGzipBytes"] as const;

const sizeNames: Record<(typeof sizeFields)[number], string> = {
  firstLoadGzipBytes: "first-load JS gzip bytes",
  lazyGzipBytes: "lazy JS gzip bytes",
  htmlGzipBytes: "HTML gzip bytes",
};

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

function filesUnder(directory: string, extensions: readonly string[]): string[] {
  if (!existsSync(directory)) return [];

  return readdirSync(directory, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && extensions.some((ending) => entry.name.endsWith(ending)))
    .map((entry) => relative(directory, join(entry.parentPath, entry.name)).split(sep).join("/"))
    .toSorted();
}

function routeOfPageFile(pageFile: string): string {
  const name = pageFile.replace(/\.html$/, "");

  return name === "index" ? "/" : `/${name}`;
}

function readPagesDirectory(pagesDirectory: string): Map<string, string> {
  return new Map(
    filesUnder(pagesDirectory, [".html"]).map((pageFile) => [
      routeOfPageFile(pageFile),
      readFileSync(join(pagesDirectory, pageFile), "utf8"),
    ]),
  );
}

async function renderedPages(): Promise<Map<string, string>> {
  if (options.pages !== undefined) return readPagesDirectory(resolve(options.pages));

  return renderRoutes(buildRoot, pageRoutes()).catch((cause: unknown) =>
    fail(cause instanceof Error ? cause.message : String(cause)),
  );
}

if (!existsSync(clientRoot)) fail(`${clientRoot} not found. ${buildHint}`);

const chunkSources = new Map<string, string | null>();

function readChunk(chunkPath: string): string | null {
  const known = chunkSources.get(chunkPath);

  if (known !== undefined) return known;

  const absolutePath = resolve(clientRoot, chunkPath);
  const isInside = absolutePath.startsWith(clientRoot + sep);
  const source = isInside && existsSync(absolutePath) ? readFileSync(absolutePath, "utf8") : null;

  chunkSources.set(chunkPath, source);

  return source;
}

const pages = await renderedPages();

if (pages.size === 0) fail(`No page was rendered from ${buildRoot}. ${buildHint}`);

const bundles = new Map<string, RouteBundle>(
  [...pages].map(([route, html]) => [route, measureRoute(html, readChunk)]),
);

const failures: string[] = [];

for (const [route, bundle] of bundles) {
  for (const problem of bundle.problems) failures.push(`${route} ${problem}`);

  for (const problem of renderBlockingProblems(route, pages.get(route) ?? ""))
    failures.push(`${route} ${problem}`);

  if (routesWithModuleScript.includes(route) && !bundle.hasModuleScript)
    failures.push(
      `${route} runs no module script. A script that only imports for side effects is dropped unless package.json lists its entry in sideEffects.`,
    );

  if (routesWithLazyScript.includes(route) && !bundle.hasLazyScript)
    failures.push(
      `${route} names no lazy script file. The globe engine must stay a file of its own, which a view fetched as a fragment can load, and not be inlined into the page or dropped.`,
    );
}

function differingFiles(productionRoot: string): string[] {
  const extensions = [".js", ".mjs", ".html"];
  const local = filesUnder(clientRoot, extensions);
  const production = filesUnder(productionRoot, extensions);

  if (production.length === 0)
    return [`${productionRoot} holds no JS or HTML. Run bun run build first.`];

  return [...new Set([...local, ...production])].flatMap((file) => {
    const localPath = join(clientRoot, file);
    const productionPath = join(productionRoot, file);

    if (!existsSync(localPath))
      return [
        `${file} is in ${productionRoot} but not in the Node build, so this check never saw it`,
      ];

    if (!existsSync(productionPath))
      return [`${file} is in the Node build but not in ${productionRoot}`];

    return readFileSync(localPath).equals(readFileSync(productionPath))
      ? []
      : [`${file} differs between the Node build and ${productionRoot}`];
  });
}

if (options["production-static"] !== undefined)
  failures.push(...differingFiles(resolve(options["production-static"])));

console.log(["route", ...sizeFields.map((field) => sizeNames[field])].join("\t"));

for (const [route, bundle] of bundles)
  console.log([route, ...sizeFields.map((field) => bundle[field])].join("\t"));

if (failures.length > 0) fail(`\n${failures.length} bundle problems:\n${failures.join("\n")}`);

console.log(
  `\n${bundles.size} routes with no extra preloaded JS${options["production-static"] === undefined ? "" : ", and the production build serves the same JS and prerendered HTML"}`,
);
