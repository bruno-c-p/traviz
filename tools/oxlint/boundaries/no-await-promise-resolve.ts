import { defineRule } from "@oxlint/plugins";

import type { ESTree } from "@oxlint/plugins";

function isPromiseResolveCall(node: ESTree.Expression): boolean {
  return (
    node.type === "CallExpression" &&
    node.arguments.length > 0 &&
    node.callee.type === "MemberExpression" &&
    !node.callee.computed &&
    node.callee.object.type === "Identifier" &&
    node.callee.object.name === "Promise" &&
    node.callee.property.type === "Identifier" &&
    node.callee.property.name === "resolve"
  );
}

export const noAwaitPromiseResolveRule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Disallow await Promise.resolve(value). Use the value, or make the called function async if it really waits. A bare await Promise.resolve() that yields one microtask stays allowed.",
    },
    messages: {
      awaitResolve:
        "await Promise.resolve(...) waits for nothing. Use the value directly. If a lint rule asked for the await, the called function is not async: drop the await instead.",
    },
  },
  create(context) {
    return {
      AwaitExpression(node) {
        if (isPromiseResolveCall(node.argument))
          context.report({ node, messageId: "awaitResolve" });
      },
    };
  },
});
