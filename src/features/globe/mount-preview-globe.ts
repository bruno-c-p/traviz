import type { LngLat } from "@/features/globe/globe-camera";
import { LIGHT_COUNTRY_TOPOLOGY } from "@/features/globe/country-topology-light.generated";
import { createGlobe } from "@/features/globe/create-globe";
import { startPreviewGlobe } from "@/features/globe/preview-globe-driver";
import { placeCenter } from "@/features/globe/globe-places";
import type { Marks } from "@/features/marks";

type PreviewOptions = { initialCenter: LngLat; marks: Marks };

export function mountPreviewGlobe(
  container: HTMLElement,
  { initialCenter, marks }: PreviewOptions,
) {
  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const globe = createGlobe(container, LIGHT_COUNTRY_TOPOLOGY, {
    camera: { center: initialCenter, zoom: 1 },
    prefersReducedMotion,
    isInteractive: false,
  });

  const driver = startPreviewGlobe(globe, { frames: window, timers: window, prefersReducedMotion });

  globe.setMarks(marks);

  return {
    setMarks: globe.setMarks,
    focus: (code: string) => {
      const center = placeCenter(code);

      if (center) driver.focus(center);
    },
    stop: driver.stop,
  };
}
