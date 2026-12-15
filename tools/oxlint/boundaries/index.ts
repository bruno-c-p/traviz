import { eslintCompatPlugin } from "@oxlint/plugins";

import { aliasImportRule } from "./alias-import.ts";
import { apiRouteRule } from "./api-route.ts";
import { featureEntryRule } from "./feature-entry.ts";
import { noAwaitPromiseResolveRule } from "./no-await-promise-resolve.ts";
import { noCommentsRule } from "./no-comments.ts";
import { noEmptyImportRule } from "./no-empty-import.ts";
import { serverOnlyModuleRule } from "./server-only-module.ts";
import { viewHostOnlyRule } from "./view-host-only.ts";

export default eslintCompatPlugin({
  meta: { name: "boundaries" },
  rules: {
    "alias-import": aliasImportRule,
    "api-route": apiRouteRule,
    "feature-entry": featureEntryRule,
    "no-await-promise-resolve": noAwaitPromiseResolveRule,
    "no-comments": noCommentsRule,
    "no-empty-import": noEmptyImportRule,
    "server-only-module": serverOnlyModuleRule,
    "view-host-only": viewHostOnlyRule,
  },
});
