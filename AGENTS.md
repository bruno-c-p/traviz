# traviz

traviz is one Astro 7 app, rendered on the server with no client framework, for marking countries on a globe as visited, want to go or not interested. Clerk signs users in and Turso (libSQL) stores each user's marks. `CLAUDE.md` is a symlink to this file.

CI runs `bun run check`, `bun run fallow` and `bun run verify --fixed-user`, and `bun run check:regression` on a pull request whose title starts with fix. The lints, the type checks, the tests, `check:gates` and `check:bundle` enforce the project's mechanical rules, and each failure says how to fix it. Read the failure and fix the code. Never loosen a check to pass it: a change to `gates.json` or `lint-exemptions.json` needs a reviewer's sign-off.

## Setup

- Use bun for every package and script command.
- `bun install`, then `bun run setup`, which writes `.env.local` for this worktree with Clerk development keys and a local `file:` database.

## What no check catches

- A view module keeps its pure logic in a separate module that `bun test` can run without a DOM.
- Put tests next to the code as `*.test.ts`. Pass dependencies in as arguments instead of mocking modules.
- Build an API handler that takes a user on `answerOwnedAction` in `src/shared/server/owned-action.ts`. It checks the origin, the user, the zod input and the owner before your code runs.
- Model each business operation once. Prefer one configurable component over near-copies once a third copy appears.
- Use `cn` from `@/shared/cn` for conditional class names in TypeScript, and `class:list` in a template.
- Use descriptive names, and `T` for a single generic. When you want to write a comment, put the constraint in a name, a type or a test instead.
- After a UI change, run `bun run verify` (add `--fixed-user` without Clerk keys), look at every affected screenshot at 375, 768 and 1440 px, and fix overlap, clipped text and low contrast. If you cannot run the server, say so.
- When you fix a bug, add a test that fails without the fix. If a lint rule could catch the whole class of bug, add it under `tools/oxlint` with the bug's code as a test case instead.
- Measure performance only with `bun run perf -- --baseline <ref>`.
- Before you report a task as done, run `bun run fix` (every lint autofix, then the formatter), then `bun run check`, then `bun run fallow`, and fix what they report.
