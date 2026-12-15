import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { z } from "zod";
import { nodeServerScript, type Environment } from "@/shared/testing/perf/builds";

export const repoRoot = resolve(import.meta.dirname, "../../../..");

export const verifyDirectory = join(repoRoot, ".data", "verify");

export const instanceFile = join(verifyDirectory, "server.json");

export const serverLogFile = join(verifyDirectory, "server.log");

export const buildLogFile = join(verifyDirectory, "build.log");

const serverEntry = join("dist", "server", "entry.mjs");

const signInModeSchema = z.enum(["clerk", "fixed-user"]);

const instanceSchema = z.object({
  pid: z.number(),
  port: z.number(),
  startedAt: z.string(),
  signIn: signInModeSchema,
});

export type Instance = z.infer<typeof instanceSchema>;

export function readInstance(): Instance | undefined {
  if (!existsSync(instanceFile)) return undefined;

  const parsed = z
    .string()
    .transform((text, context) => {
      try {
        return z.unknown().parse(JSON.parse(text));
      } catch {
        context.addIssue({ code: "custom", message: "not JSON" });

        return z.NEVER;
      }
    })
    .pipe(instanceSchema)
    .safeParse(readFileSync(instanceFile, "utf8"));

  if (!parsed.success)
    throw new Error(
      `${instanceFile} is not a valid server record, so the server it named cannot be found safely. Read the file, stop that process group by hand, then delete the file.`,
    );

  return parsed.data;
}

export function requireInstance(): Instance {
  const instance = readInstance();

  if (!instance || !isAlive(instance.pid))
    throw new Error(
      "No verify server is running in this worktree. Run bun run verify:server start first.",
    );

  return instance;
}

export function requireBaseUrl(): string {
  return `http://localhost:${requireInstance().port}`;
}

export function isAlive(pid: number): boolean {
  try {
    return execFileSync("ps", ["-o", "command=", "-p", String(pid)], {
      encoding: "utf8",
    }).includes(nodeServerScript);
  } catch {
    return false;
  }
}

const publishableKeyPattern = /pk_(?:test|live)_[A-Za-z0-9]+/;

export function buildMatchesEnvironment(environment: Environment): boolean {
  if (!existsSync(join(repoRoot, serverEntry))) return false;

  const publishableKey = environment.PUBLIC_CLERK_PUBLISHABLE_KEY ?? "";

  const builtKeys = ["client", "server"].flatMap((side) => {
    const directory = join(repoRoot, "dist", side);

    if (!existsSync(directory)) return [];

    return readdirSync(directory, { recursive: true, encoding: "utf8" })
      .filter((file) => /\.m?js$/.test(file))
      .flatMap(
        (file) => publishableKeyPattern.exec(readFileSync(join(directory, file), "utf8")) ?? [],
      );
  });

  return publishableKey === ""
    ? builtKeys.length === 0
    : builtKeys.length > 0 && builtKeys.every((builtKey) => builtKey === publishableKey);
}

export function evidenceDirectory(label: string): string {
  const stateHome = process.env.XDG_STATE_HOME ?? join(homedir(), ".local", "state");
  const stamp = new Date().toISOString().replaceAll(":", "-").slice(0, 19);
  const safeLabel = label.replaceAll(/[^A-Za-z0-9-]/g, "-");
  const directory = join(stateHome, "traviz", "verify", `${stamp}-${safeLabel}`);

  mkdirSync(directory, { recursive: true });

  return directory;
}
