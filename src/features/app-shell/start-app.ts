import { reloadWhenStale } from "@/features/app-shell/resume-reload";
import { mountUpdateBanner } from "@/features/app-shell/update-banner";
import { startViewRouter } from "@/features/app-shell/view-router";
import { keepClerkSession, startAccountButton } from "@/features/auth";
import { mountListView } from "@/features/country-list";
import { mountGlobeView } from "@/features/globe";
import {
  MARKS_SNAPSHOT_ID,
  marksStore,
  replayEarlyTaps,
  startMarksSession,
  takeEarlyTaps,
  waitForSavesInBrowser,
  tappedChoices,
} from "@/features/marks";
import { mountStatsView } from "@/features/stats";

const INSTALLED_QUERY = "(display-mode: standalone)";

function reloadAfterSaves() {
  void waitForSavesInBrowser(marksStore).then(() => window.location.reload());
}

function reloadInstalledAppWhenStale() {
  if (!window.matchMedia(INSTALLED_QUERY).matches) return;

  reloadWhenStale({
    now: () => Date.now(),
    isVisible: () => document.visibilityState === "visible",
    isOnline: () => navigator.onLine,
    onVisibilityChange: (listener) => {
      document.addEventListener("visibilitychange", listener);

      return () => document.removeEventListener("visibilitychange", listener);
    },
    reload: reloadAfterSaves,
  });
}

export function startApp() {
  startMarksSession(marksStore, document.getElementById(MARKS_SNAPSHOT_ID)?.textContent);
  replayEarlyTaps(marksStore.getState(), takeEarlyTaps(window));

  startViewRouter({
    globe: (host) =>
      mountGlobeView(
        host,
        marksStore,
        tappedChoices,
        document.querySelector<HTMLElement>("[data-top-bar-globe-tools]"),
      ),
    list: (host) => mountListView(host, marksStore, tappedChoices),
    stats: (host) => mountStatsView(host, marksStore),
  });

  reloadInstalledAppWhenStale();
  mountUpdateBanner(document.querySelector<HTMLElement>("[data-update-banner]"), reloadAfterSaves);
  startAccountButton();
  keepClerkSession();
}
