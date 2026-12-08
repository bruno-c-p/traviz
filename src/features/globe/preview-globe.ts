import type { LngLat } from "@/features/globe/globe-camera";
import type { GlobeEngine } from "@/features/globe/globe-engine-contract";
import { GLOBE_ENGINE_SCRIPT_NAME, whenLazyScriptRuns } from "@/features/globe/lazy-script";
import type { Marks } from "@/features/marks";

type PreviewOptions = { initialCenter: LngLat; marks: () => Marks };

async function registeredGlobeEngine(): Promise<GlobeEngine | undefined> {
  if (window.travizGlobeEngine === undefined)
    await whenLazyScriptRuns(document, GLOBE_ENGINE_SCRIPT_NAME);

  return window.travizGlobeEngine;
}

export async function loadPreviewGlobe(container: HTMLElement, options: PreviewOptions) {
  const engine = await registeredGlobeEngine();

  if (engine === undefined) {
    console.error("The globe could not load.");

    return null;
  }

  return engine.preview(container, {
    initialCenter: options.initialCenter,
    marks: options.marks(),
  });
}
