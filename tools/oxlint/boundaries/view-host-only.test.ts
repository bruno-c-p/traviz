import { viewHostOnlyRule } from "./view-host-only.ts";
import { at, tester } from "./rule-tester.ts";

const documentLookup = { messageId: "documentLookup" };

const globeViewAt4dee7e8 = `
function moveSearchToTopBar(host: HTMLElement) {
  const tools = host.querySelector("[data-globe-top-tools]");
  const slot = document.querySelector("[data-top-bar-globe-tools]");
  if (tools === null || slot === null) return;
  slot.append(...tools.children);
}

export function mountGlobeView(host: HTMLElement) {
  moveSearchToTopBar(host);
}
`;

tester.run("boundaries/view-host-only", viewHostOnlyRule, {
  valid: [
    at(
      "src/features/stats/stats-view.ts",
      "export function mountStatsView(host: HTMLElement) { return host.querySelector('[data-stat]'); }",
    ),
    at(
      "src/features/app-shell/start-app.ts",
      "export function startApp() { return document.querySelector('[data-view]'); }",
    ),
    at(
      "src/features/stats/stats-view.test.ts",
      "export function mountFixture() { return document.querySelector('main'); }",
    ),
  ],
  invalid: [
    {
      name: "globe-view.ts at 4dee7e8: a helper of mountGlobeView reaches into the top bar",
      ...at("src/features/globe/globe-view.ts", globeViewAt4dee7e8),
      errors: [documentLookup],
    },
    {
      ...at(
        "src/features/stats/stats-view.ts",
        "export function mountStatsView() { return document.getElementById('stats'); }",
      ),
      errors: [documentLookup],
    },
  ],
});
