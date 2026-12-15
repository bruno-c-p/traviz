export function clerkScriptUrl(publishableKey: string) {
  const frontendApi = atob(publishableKey.split("_")[2] ?? "").slice(0, -1);

  return `https://${frontendApi}/npm/@clerk/clerk-js@6/dist/clerk.browser.js`;
}

export function clerkScriptAttemptUrl(publishableKey: string, attempt: number) {
  const url = clerkScriptUrl(publishableKey);

  return attempt === 1 ? url : `${url}?attempt=${attempt}`;
}
