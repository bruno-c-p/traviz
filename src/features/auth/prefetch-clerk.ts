import { clerkScriptUrl } from "@/features/auth/clerk-script-url";
import { prefetchScript } from "@/shared/intent";

export function prefetchClerkScript() {
  const publishableKey = import.meta.env.PUBLIC_CLERK_PUBLISHABLE_KEY;

  if (publishableKey) prefetchScript(clerkScriptUrl(publishableKey));
}
