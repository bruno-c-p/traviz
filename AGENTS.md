# traviz

traviz is one Astro 7 app, rendered on the server with no client framework, for marking countries on a globe as visited, want to go or not interested. Clerk signs users in and Turso (libSQL) stores each user's marks. `CLAUDE.md` is a symlink to this file.

CI runs `bun run check` and `bun run fallow`. The lints, the type checks, the tests, `check:gates` and `check:bundle` enforce the project's mechanical rules, and each failure says how to fix it. Read the failure and fix the code. Never loosen a check to pass it: a change to `gates.json` or `lint-exemptions.json` needs a reviewer's sign-off.

## Setup

- Use bun for every package and script command.
- `bun install`, then `bun run setup`, which writes `.env.local` for this worktree with Clerk development keys and a local `file:` database.

## What no check catches

- A view module takes its host element and the stores it needs as arguments, and keeps its pure logic in a separate module that `bun test` can run without a DOM.
- Put tests next to the code as `*.test.ts`. Pass dependencies in as arguments instead of mocking modules.
- Every API handler takes the user from `locals`, validates its input with zod, and only changes rows that user owns. A marks handler answers with its typed result, never a redirect or a page.
- Model each business operation once. Prefer one configurable component over near-copies once a third copy appears.
- Use `cn` from `@/shared/cn` for conditional class names in TypeScript, and `class:list` in a template.
- Use descriptive names, and `T` for a single generic. When you want to write a comment, put the constraint in a name, a type or a test instead.
- After a UI change, run `bun run verify:server start` and `bun run verify:shots`, look at every affected page at 375, 768 and 1440 px, and fix overlap, clipped text and low contrast. If you cannot run the server, say so.
- Measure performance only with `bun run perf -- --baseline <ref>`.
- Before you report a task as done, run `bun run fix` (every lint autofix, then the formatter), then `bun run check`, then `bun run fallow`, and fix what they report.
