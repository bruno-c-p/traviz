import { aliasImportRule } from "./alias-import.ts";
import { at, tester } from "./rule-tester.ts";

const error = { messageId: "relativeImport" };

tester.run("boundaries/alias-import", aliasImportRule, {
  valid: [
    at("src/shared/cn.ts", 'import { clsx } from "clsx";'),
    at("src/features/marks/index.ts", 'export { STATE_COLORS } from "@/features/marks/colors";'),
    at("src/features/app-shell/app-layout.ts", 'import "./app.css";'),
    at("src/features/stats/stats-view.ts", 'import { homePath } from "@/paths";'),
    at("tools/oxlint/boundaries/index.ts", 'import { apiRouteRule } from "./api-route.ts";'),
  ],
  invalid: [
    {
      name: "a sibling import",
      ...at("src/features/stats/stats-view.ts", 'import { statsModel } from "./stats-model";'),
      errors: [error],
    },
    {
      name: "a parent import",
      ...at("src/features/stats/stats-view.ts", 'import { cn } from "../../shared/cn";'),
      errors: [error],
    },
    {
      name: "a relative re-export",
      ...at("src/features/marks/index.ts", 'export * from "./colors";'),
      errors: [error],
    },
    {
      name: "a relative dynamic import",
      ...at("src/features/globe/globe-view.ts", 'const engine = import("./globe-engine");'),
      errors: [error],
    },
    {
      name: "a relative import in a script",
      ...at("scripts/check-docs.ts", 'import { paths } from "./doc-paths";'),
      errors: [error],
    },
  ],
});
