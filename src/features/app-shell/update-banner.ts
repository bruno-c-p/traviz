import { parseAppVersion, watchForNewVersion } from "@/features/app-shell/new-version";
import { appVersionPath } from "@/paths";

const VERSION_REQUEST_TIMEOUT_MS = 10_000;

async function fetchLatestVersion(): Promise<string | null> {
  const response = await fetch(appVersionPath(), {
    method: "POST",
    cache: "no-store",
    credentials: "same-origin",
    signal: AbortSignal.timeout(VERSION_REQUEST_TIMEOUT_MS),
  });

  return response.ok ? parseAppVersion(await response.text()) : null;
}

export function mountUpdateBanner(host: HTMLElement | null) {
  const currentVersion = host?.dataset.appVersion;

  if (host === null || currentVersion === undefined) return;

  host.querySelector("[data-update-banner-reload]")?.addEventListener("click", () => {
    window.location.reload();
  });

  watchForNewVersion({
    currentVersion,
    fetchLatestVersion,
    now: () => Date.now(),
    isVisible: () => document.visibilityState === "visible",
    isOnline: () => navigator.onLine,
    onVisibilityChange: (listener) => {
      document.addEventListener("visibilitychange", listener);

      return () => document.removeEventListener("visibilitychange", listener);
    },
    every: (milliseconds, listener) => {
      const timer = setInterval(listener, milliseconds);

      return () => clearInterval(timer);
    },
    onNewVersion: () => {
      host.hidden = false;
    },
  });
}
