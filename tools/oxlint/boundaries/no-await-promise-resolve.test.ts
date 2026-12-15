import { RuleTester } from "oxlint/plugins-dev";

import { noAwaitPromiseResolveRule } from "./no-await-promise-resolve.ts";

const tester = new RuleTester({ languageOptions: { parserOptions: { lang: "ts" } } });
const awaitResolve = { messageId: "awaitResolve" };

tester.run("boundaries/no-await-promise-resolve", noAwaitPromiseResolveRule, {
  valid: [
    "const userId = findSeededUserId();",
    "const read = () => Promise.resolve(userId);",
    "async function load() { return await fetchUser(); }",
    "async function load() { return await Promise.all([first, second]); }",
    "async function flush() { for (let tick = 0; tick < 3; tick += 1) await Promise.resolve(); }",
  ],
  invalid: [
    {
      name: "browser.ts at 4dee7e8: a sync lookup wrapped to satisfy an await",
      code: "async function signIn() { const userId = await Promise.resolve(findSeededUserId()); }",
      errors: [awaitResolve],
    },
    {
      name: "doctor.ts at 4dee7e8: the same wrap inside a comparison",
      code: "async function probe() { return (await Promise.resolve(findSeededUserId())) !== undefined; }",
      errors: [awaitResolve],
    },
  ],
});
