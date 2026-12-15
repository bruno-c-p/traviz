import { spawnSync } from "node:child_process";
import { parseArgs } from "node:util";
import { repoRoot } from "@/shared/testing/verify/instance";

const { values: options } = parseArgs({
  options: { "fixed-user": { type: "boolean", default: false } },
});

const journeys = ["verify:mark-from-list", "verify:globe-search", "verify:shots"] as const;

function runScript(script: string, extraArguments: readonly string[] = []): boolean {
  console.log(`\n$ bun run ${[script, ...extraArguments].join(" ")}`);

  const result = spawnSync(process.execPath, ["run", script, ...extraArguments], {
    cwd: repoRoot,
    stdio: "inherit",
  });

  return result.status === 0;
}

const startArguments = options["fixed-user"] ? ["start", "--fixed-user"] : ["start"];

if (!runScript("verify:server", startArguments)) {
  runScript("verify:server", ["stop"]);
  console.error("\nThe verify server did not start, so no journey ran. See .data/verify/*.log.");
  process.exit(1);
}

const failed: string[] = [];

try {
  for (const journey of journeys) if (!runScript(journey)) failed.push(journey);
} finally {
  runScript("verify:server", ["stop"]);
}

if (failed.length > 0) {
  console.error(
    `\n${failed.join(", ")} failed. Each FAIL line above names the step, and the evidence folder holds its screenshots. Fix the app, or the journey if the page changed on purpose.`,
  );
  process.exit(1);
}

console.log(`\nall ${journeys.length} journeys passed`);
