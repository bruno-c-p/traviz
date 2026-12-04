import type { LngLat } from "@/features/globe/globe-camera";
import type { Marks } from "@/features/marks";

type PreviewOptions = { initialCenter: LngLat; marks: () => Marks };

type MountPreviewGlobe = typeof import("@/features/globe/mount-preview-globe").mountPreviewGlobe;

let mountPromise: Promise<MountPreviewGlobe | null> | null = null;

function loadMountPreviewGlobe() {
  mountPromise ??= import("@/features/globe/mount-preview-globe").then(
    ({ mountPreviewGlobe }) => mountPreviewGlobe,
    (cause: unknown) => {
      console.error("The globe could not load.", cause);
      mountPromise = null;

      return null;
    },
  );

  return mountPromise;
}

export async function loadPreviewGlobe(container: HTMLElement, options: PreviewOptions) {
  const mountPreviewGlobe = await loadMountPreviewGlobe();

  if (!mountPreviewGlobe) return null;

  return mountPreviewGlobe(container, {
    initialCenter: options.initialCenter,
    marks: options.marks(),
  });
}
