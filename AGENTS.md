# traviz

traviz is one Astro 7 app for marking countries on a globe as visited, want to go, or not interested. It renders every page on the server and ships hand-written TypeScript to the browser, with no client framework. Each Clerk user's marks are stored in a Turso (libSQL) database. Read this file before you change anything. `CLAUDE.md` is a symlink to it.

This file holds the map, the commands and the rules. The detail lives in `docs/`, and you read it when you work in that area:

- [docs/architecture.md](docs/architecture.md): how each part works, module by module, with the numbers and edge cases.
- [docs/performance.md](docs/performance.md): what `bun run check:bundle` measures and how `bun run perf` measures and reports.
- [docs/rule-enforcement.md](docs/rule-enforcement.md): which tool checks each rule below, and which rules only review checks.

When a change makes one of these files wrong, fix it in the same change.

## Map

- **Build.** `astro.config.ts` sets `output: "server"` and the `@astrojs/vercel` adapter, which production uses. `TRAVIZ_ADAPTER=node` selects `@astrojs/node`, which `build:node`, `start`, the bundle check, the verify scripts and the perf harness use, served by `scripts/serve-node.ts`. Every stylesheet is inlined into the HTML. `INLINE_SCRIPT_ENTRIES` lists the entries inlined as one chunk each, and the build fails when one contains an `import()`.
- **Routes.** `src/pages` holds one thin file per route. `ROUTES` in `paths.ts` gives each path `signedIn`, `signedOut` or `anyone`, and `src/middleware.ts` gates every request through `gateRequest` in `src/shared/route-gate.ts`. The match is exact, and a path with no row is `signedIn`. A new route needs a page under `src/pages`, a function and a row in `paths.ts`, and an entry in `NAVIGATION_ITEMS` in `src/features/app-shell/navigation.ts` if it is a tab. `src/shared/paths.test.ts` fails on a page with no row, on a dynamic route and on a route path spelled inline.
- **Auth** (`src/features/auth`). The server reads the Clerk session once per request in `authenticateRequest` and puts the user on `Astro.locals.userId`. `TRAVIZ_FIXED_USER_ID` signs every request in as that user, for local runs, and `src/shared/server/env.ts` refuses it unless the database URL starts with `file:`. `/sign-in` is a custom email and password form on clerk-js, with no Clerk UI bundle. The app pages load clerk-js after the page, through `clerkSession` in `clerk-session.ts`. The account menu is a prerendered fragment with its own inlined script, fetched on the first hover, focus or click.
- **App shell** (`src/features/app-shell`). `/`, `/list` and `/stats` share one document, `app-layout.astro`, and `startApp` starts everything. `startViewRouter` mounts each view once and switches tabs with `pushState`, fetching a view not in the document from `/fragments/<view>`. The router sets `innerHTML`, so a `<script>` in a fragment never runs.
- **Marks** (`src/features/marks`). Each page streams the user's marks into the HTML as a snapshot in form-encoded text (`marks-wire.ts`), because client code may not parse untyped JSON. `marksStore` in `marks-store.ts` shows pending changes over the server's marks and sends one change at a time. A failed change rolls back and leaves a problem that `markStatusText` describes. Changes go through `POST /api/marks/apply` and `/api/marks/read`, handled in `marks-api.ts`.
- **Views.** `/list` is `src/features/country-list`, `/stats` is `src/features/stats`, and `/` is `src/features/globe`. Each view module takes its host element and the stores it needs. No view reads another view's DOM.
- **Globe** (`src/features/globe`). The engine is a Canvas 2D globe drawn with `d3-geo`, in a lazy module graph of its own that `globe-engine-entry.ts` registers on `window.travizGlobeEngine`. That graph has its own copy of every module, so the view hands it the marks store and the selection store. `/list` and `/stats` load it only when the Globe tab first shows. The entry must stay a file of its own, and `bun run check:bundle` fails when it does not.
- **Country data.** `bun run gen:countries` writes `src/features/countries/countries.generated.ts`, the globe outlines in `country-topology.generated.ts` and the globe's names and centres in `globe-places.generated.ts`, from `scripts/build-countries.ts`. The globe engine reads only the last two, never `@/features/countries`.
- **Landing** (`src/features/landing`). `/welcome` is prerendered and the middleware skips it. Its code and the globe engine import other features only through `core`, so the app's stores stay out of its JS. `DESIGN.md` holds its concept and design system.
- **Theme** (`src/features/theme`). Every colour token is in `src/shared/styles/theme.css`, as a `light-dark()` pair or one value for both themes. `color-scheme` on `:root`, or `data-theme` on `<html>` when the user chose one, picks the side. Use `text-white` on a fill that stays the same in both themes (`bg-ink-deep`, `bg-want`, `bg-negative`), `bg-active text-on-active` for the selected nav item, and `text-negative-text` for error text. The canvas cannot read tokens, so `globe-palette.ts` repeats the globe's colours.
- **Fonts.** Instrument Sans for text and a Geist Mono subset for `font-mono`, written by `bun run gen:fonts`. To use another character in mono text, add its range to `CODE_POINT_RANGES` in `scripts/build-fonts.ts` and regenerate.
- **Icons.** Radix SVGs copied into `src/shared/icons`. To add one, copy its 15 px SVG from Radix Icons and add its name to `ICON_NAMES` in `icons.ts` (a CSS mask, with its `icon-<name>` utility in `icons.css`) or `INLINE_ICON_NAMES` (inline SVG, for the sign-in page and the account menu's own content). `icons.test.ts` fails when they disagree. Never install an icon package.
- **Server-only code.** Every feature's `server.ts`, `database.ts`, `env.ts` and `gzip-response.ts` in `src/shared/server`, and the modules in `src/features/auth` and `src/features/marks` that start with `import "server-only"`. Importing one from client code fails the build.
- **Deploy.** Vercel builds one Node function for every server route and serves `/welcome`, `/fragments/account-menu`, `public/` and `/_astro` as static files, without the middleware. `engines.node` in `package.json` pins the function's Node to 24.

## Commands

| Command                         | What it does                                                                           |
| ------------------------------- | -------------------------------------------------------------------------------------- |
| `bun run setup`                 | Write development values to `.env.local`, migrate `.data/dev.db`, create the dev user  |
| `bun run dev`                   | Astro dev server on port 4321                                                          |
| `bun run build`                 | Production build with the Vercel adapter, into `.vercel/output`                        |
| `bun run build:node`            | The same build with the Node adapter, into `dist`                                      |
| `bun run start`                 | Serve the Node build on `HOST` and `PORT`, by default `localhost:4321`                 |
| `bun run format`                | Format with oxfmt                                                                      |
| `bun run lint`                  | `astro sync`, then type-aware oxlint with the local `anti-slop` and `boundaries` rules |
| `bun run typecheck`             | `astro sync`, `astro check`, `tsc --noEmit`, then `tsconfig.pure.json`                 |
| `bun run test`                  | bun tests under `src`                                                                  |
| `bun run test:rules`            | Lint rule tests in `tools/oxlint`, run with Node 24                                    |
| `bun run check:docs`            | Fail when AGENTS.md, README.md or `docs/` names a missing path, script or link         |
| `bun run check:bundle`          | Compare each route's JS, HTML and preloads in the last Node build with its budget      |
| `bun run check:gates`           | Fail when a config change loosens a check                                              |
| `bun run check`                 | Every CI check but fallow, with both builds, in CI's order                             |
| `bun run fallow`                | Dead code, duplication and complexity                                                  |
| `bun run perf`                  | A/B HEAD against `--baseline <ref>` in a throttled browser. See `docs/performance.md`  |
| `bun run sign-in-token`         | Print a sign-in token for the dev test user                                            |
| `bun run verify:server`         | `start` or `stop` a build of this worktree for browser checks                          |
| `bun run verify:doctor`         | Check that the verify server is local, current and healthy                             |
| `bun run verify:shots`          | Signed-in screenshots of `/`, `/list` and `/stats` at 375, 768 and 1440 px             |
| `bun run verify:pixel-diff`     | Compare same-named screenshots in two directories                                      |
| `bun run verify:mark-from-list` | Mark a country from `/list`, check the database row, reload, clear                     |
| `bun run verify:globe-search`   | Spin, search fly-to, globe click and zoom on `/`                                       |
| `bun run db:migrate`            | Create the `marks` table                                                               |
| `bun run gen:countries`         | Regenerate the country dataset and globe files. `--check` fails when one is stale      |
| `bun run gen:fonts`             | Regenerate the Geist Mono subset. `--check` fails when it is stale                     |

Run `bun run setup` before `dev`, `build` or `start`. It writes Clerk development keys, `TURSO_DATABASE_URL=file:.data/dev.db` and the dev test user `agent+clerk_test@example.com`, and refuses a remote database, a database outside `.data/` and any non-development Clerk key. The server needs `TURSO_DATABASE_URL`, plus `TURSO_AUTH_TOKEN` unless the URL starts with `file:`, and `CLERK_SECRET_KEY` with `PUBLIC_CLERK_PUBLISHABLE_KEY`, or `TRAVIZ_FIXED_USER_ID` with a `file:` database. To build without a database, use `TURSO_DATABASE_URL=libsql://ci-placeholder.turso.io` and `TURSO_AUTH_TOKEN=ci`. To drive a signed-in page, use the `verify-traviz` skill in `.claude/skills/verify-traviz/SKILL.md`.

## Rules

Some older code still breaks these rules. Do not copy it. [docs/rule-enforcement.md](docs/rule-enforcement.md) says which rules a tool checks today.

- Use bun for every package and script command. Never use npm, pnpm or yarn.
- Import with the `@/` alias, never `../` or `./`. CSS imports and packages are the exception. `@/paths` resolves to `paths.ts` at the repo root, and `@/*` resolves to `src/*`.
- Import a feature from outside it only through `@/features/<name>` (its `index.ts`, safe on the client), `@/features/<name>/core` (its `core.ts`), `@/features/<name>/server` (its `server.ts`) or one of its `.astro` or `.css` files by path. A `core.ts` exports only code that needs no server module, and that imports other features only through their `core.ts`. The landing page's code and the globe engine import other features only through `core`, because an `index.ts` reaches the stores, which would put the app's code in the landing page's JS. Inside a feature, import a sibling as `@/features/<name>/<file>`. Every file under `src` sits in `pages`, `features/<name>` or `shared`, or is `middleware.ts` or `env.d.ts`. `src/shared` imports no feature.
- Write no client framework code. All browser behaviour is hand-written TypeScript: a view module takes its host element and the stores it needs as arguments, and keeps its pure logic in a separate module that `bun test` can run without a DOM.
- A `<script>` in an `.astro` file only loads an entry file, never code of its own: through `src`, such as `<script src="@/features/landing/landing-entry.ts">`, or inlined from `virtual:traviz-inline-script/<name>` once the entry is in `INLINE_SCRIPT_ENTRIES` in `astro.config.ts`. Inline an entry when its page needs it at once and it shares no chunk worth caching. Name the entry `<something>-entry.ts`, keep it to imports and one call, and list it in `"sideEffects"` in `package.json`. `fallow` cannot see imports inside a template's `<script>`, so it treats `src/features/*/*-entry.ts` as entry points. Use `is:inline` only for a script that must run before the first paint, and build its source from a tested function, as `EARLY_TAPS_SCRIPT` does.
- Never import a module only for its side effects, with a bare `import` or an `import {} from` that binds no name. `package.json` sets `"sideEffects"` to CSS files and the entry files, so the bundler drops any other local one. A bare import of CSS, `server-only` or `client-only` is fine.
- Build every route path with a function from `paths.ts`, such as `export const listPath = (): Route => "/list";`. Never write a route string inline. A path function that builds its result at runtime ends in `as Route`. None does today.
- Use `cn` from `@/shared/cn` for conditional class names in TypeScript, and `class:list` in a template.
- Never use a type assertion (`as`) outside `paths.ts`. Inside it, the only one allowed is `as Route` at the end of a path function that builds its result at runtime. Never use a non-null assertion (`!`) or `any`. `as const` is fine. Fix the type with narrowing, generics or `satisfies`. Parse an untyped value before you use it. On the server use zod. In client code, where zod must not load, write a decoder that returns typed values, as `marks-wire.ts` does. Never use `@ts-ignore`, `@ts-expect-error` or `@ts-nocheck`.
- Type the parameter of a `.catch` handler as `unknown`, as in `.catch((error: unknown) => ...)`, and narrow it with `instanceof`. Never type it as `Partial<Error>` or `any`. A helper that takes the caught value names its parameter `cause: unknown`, the name `anti-slop/no-unknown-parameters` exempts.
- Make every data change through an API route under `src/pages/api`, with one verb per file. The file exports only `POST` and only calls a `handle<Verb>` function from a feature's `server.ts`. Never change data from a page's frontmatter, from a `GET`, or from the middleware.
- Each handler refuses a request from another origin, takes the user from `locals`, validates its input with zod, and only changes rows the user owns.
- Keep the modules that import `server-only` out of client code. Import `zod`, `@libsql/client` and `@clerk/backend` only from a module that starts with `import "server-only"`. An `import type` of them is fine anywhere.
- A marks handler answers with its typed result only. It never redirects and never renders a page, because the client applies the result to the marks it already shows.
- Put one component in each `.astro` file. Name every file in kebab-case.
- Model each business operation once (single write path). Prefer one configurable component over near-copies, once a third copy appears.
- Change the country dataset and the globe outlines only in `scripts/build-countries.ts`, then run `bun run gen:countries`. Never edit `countries.generated.ts`, `country-topology.generated.ts` or `globe-places.generated.ts` by hand.
- Change the Geist Mono subset only in `scripts/build-fonts.ts`, then run `bun run gen:fonts`. Never edit `geist-mono.generated.css` or replace `geist-mono-subset.woff2` by hand.
- Write no comments. Use descriptive names instead of one-letter names, and use `T` for a single generic.
- Put tests next to the code they test, as `*.test.ts` under `src`, and run them with `bun run test`. `bun run test` only runs tests under `src`, so tests for `scripts` go in `src/shared/testing`. Tests can import modules that import `server-only`, because `bunfig.toml` preloads a stub for it. Run `bun run test:rules` after you change a rule in `tools/oxlint`. Bun's test runner cannot run those rule tests.
- Do not mock modules in tests. Pass dependencies in as arguments.
- Use Bun APIs, and imports from `bun` or `bun:*`, only in tests, `src/shared/testing` and `scripts`. The app runs on Node in production.
- A file listed in `files` in `tsconfig.pure.json` must not touch the DOM, Bun or Node, and everything it imports must be pure too. `bun run typecheck` compiles those files with only the ES2023 lib. To make a file pure, add it to `files` in `tsconfig.pure.json` and in that file's copy in `gates.json`.
- Keep each route's gzipped first-load JS, lazy JS and HTML within its entry in `bundle-budget.json`, plus 1% or 1 KB, whichever is larger. When a change needs more, run `bun run check`, which builds both adapters, then `bun run check:bundle --write`, copy the new `bundle-budget.json` into `bundleBudget` in `gates.json`, and commit both, so the growth shows in the diff. `--write` refuses a build with a bundle problem, and a budget file from an older format must be deleted first. A budget that only went down needs no change to `gates.json`. Never preload JS in a route's HTML that the route does not load at first, such as the lazy globe chunks. Do not preload a web font on the app pages: it measured as a later first paint on a slow link.
- Keep CSS inline and JS non-blocking. Never add a `<link rel="stylesheet">` or a script without `type="module"`, `async` or `defer` to a page's head, other than the inline head scripts.
- After a UI change, open every affected page and screenshot it at 375, 768 and 1440 px, with `bun run verify:shots` or in the dev server. Read `.claude/skills/verify-traviz/SKILL.md` first. It covers how to launch, sign in, drive and clean up. Fix layout breakage, overlap, clipped text and low contrast, then screenshot again. If you cannot run the server, say so instead of skipping this.
- Never loosen a check: no `continue-on-error`, no lint rule at `warn`, no higher `maxCrap`, no weaker `astro check`, no inline `oxlint-disable` or `eslint-disable`. A lint rule may be off only in a file-scoped override listed in `lint-exemptions.json`, with the reason and when to remove it. A new entry needs a reviewer's sign-off. `gates.json` holds a copy of the CI workflow, `tsconfig.json`, `tsconfig.pure.json`, `.oxlintrc.json`, `.fallowrc.json`, `.oxfmtrc.json`, `bunfig.toml`, the gate scripts, `devEngines` and the bundle budget, and `bun run check:gates` fails when they differ, or for the bundle budget when a number goes up, so a change that tightens a gate also updates `gates.json`.
- Before you report a task as done, run `bun run format`, then `bun run check`, then `bun run fallow`, and fix what they report.
