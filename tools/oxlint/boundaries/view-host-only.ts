import { defineRule } from "@oxlint/plugins";

import { isTestPath, projectPath } from "./project-path.ts";

import type { ESTree } from "@oxlint/plugins";

const documentLookups = new Set([
  "querySelector",
  "querySelectorAll",
  "getElementById",
  "getElementsByClassName",
  "getElementsByTagName",
  "getElementsByName",
]);

const mountNamePattern = /^mount[A-Z]/;

function exportsMount(program: ESTree.Program): boolean {
  return program.body.some(
    (statement) =>
      statement.type === "ExportNamedDeclaration" &&
      statement.declaration?.type === "FunctionDeclaration" &&
      mountNamePattern.test(statement.declaration.id?.name ?? ""),
  );
}

export const viewHostOnlyRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "A module that exports a mount* function finds its elements inside the host it is given, never in the whole document.",
    },
    messages: {
      documentLookup:
        "A view module finds its elements inside the host element it is given. Take the element you need as a parameter of the mount function, and query the document in the entry that calls it (start-*.ts).",
    },
  },
  create(context) {
    const path = projectPath(context);

    if (!path.startsWith("src/") || isTestPath(path)) return {};

    const lookups: ESTree.MemberExpression[] = [];

    return {
      MemberExpression(node) {
        if (
          node.object.type === "Identifier" &&
          node.object.name === "document" &&
          !node.computed &&
          node.property.type === "Identifier" &&
          documentLookups.has(node.property.name)
        )
          lookups.push(node);
      },
      "Program:exit"(node) {
        if (!exportsMount(node)) return;

        for (const lookup of lookups) context.report({ node: lookup, messageId: "documentLookup" });
      },
    };
  },
});
