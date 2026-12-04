import { defineRule } from "@oxlint/plugins";

import { moduleSource, projectPath } from "./project-path.ts";

import type { ModuleSourceNode } from "./project-path.ts";

const relativeSourcePattern = /^\.\.?\//;

export const aliasImportRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Require the @/ alias for local modules, so a file can move without breaking its imports.",
    },
    messages: {
      relativeImport:
        'Import "{{source}}" through the @/ alias: @/paths for paths.ts, and @/<path under src> for everything else. Only CSS may be imported by a relative path.',
    },
  },
  create(context) {
    if (projectPath(context).startsWith("tools/")) return {};

    function check(node: ModuleSourceNode) {
      const source = moduleSource(node);

      if (source === null || !relativeSourcePattern.test(source) || source.endsWith(".css")) return;

      context.report({ node, messageId: "relativeImport", data: { source } });
    }

    return {
      ImportDeclaration: check,
      ExportNamedDeclaration: check,
      ExportAllDeclaration: check,
      ImportExpression: check,
      TSImportType: check,
    };
  },
});
