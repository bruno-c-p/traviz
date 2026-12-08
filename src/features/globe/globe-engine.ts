import { LIGHT_COUNTRY_TOPOLOGY } from "@/features/globe/country-topology-light.generated";
import { createGlobe } from "@/features/globe/create-globe";
import { GLOBE_ENGINE_EVENT } from "@/features/globe/globe-engine-contract";
import type { GlobeEngine, RunningGlobe } from "@/features/globe/globe-engine-contract";
import type { GlobeStores } from "@/features/globe/globe-stores";
import { DEFAULT_CAMERA, startGlobe } from "@/features/globe/mount-globe";
import { mountPreviewGlobe } from "@/features/globe/mount-preview-globe";

function afterNextPaint(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => setTimeout(resolve, 0));
  });
}

const IDLE_TIMEOUT_MS = 2000;

function whenIdle(): Promise<void> {
  return new Promise((resolve) => {
    if ("requestIdleCallback" in window)
      requestIdleCallback(() => resolve(), { timeout: IDLE_TIMEOUT_MS });
    else setTimeout(resolve, 0);
  });
}

async function swapInDetailedOutlines(map: ReturnType<typeof createGlobe>) {
  try {
    const { COUNTRY_TOPOLOGY } = await import("@/features/globe/country-topology.generated");

    map.setTopology(COUNTRY_TOPOLOGY);
  } catch (cause) {
    console.error(
      "The detailed country outlines could not load, so the globe keeps the light ones.",
      cause,
    );
  }
}

async function start(container: HTMLElement, stores: GlobeStores): Promise<RunningGlobe> {
  await afterNextPaint();

  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const map = createGlobe(container, LIGHT_COUNTRY_TOPOLOGY, {
    camera: DEFAULT_CAMERA,
    prefersReducedMotion,
  });

  const globe = startGlobe(map, { frames: window, stores, prefersReducedMotion });

  void afterNextPaint()
    .then(whenIdle)
    .then(() => swapInDetailedOutlines(map));

  return { pause: globe.pause, resume: globe.resume, zoomIn: map.zoomIn, zoomOut: map.zoomOut };
}

export function registerGlobeEngine() {
  const engine: GlobeEngine = { start, preview: mountPreviewGlobe };

  window.travizGlobeEngine = engine;
  document.dispatchEvent(new Event(GLOBE_ENGINE_EVENT));
}
