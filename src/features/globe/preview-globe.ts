import type { LngLat } from "@/features/globe/globe-camera";
import type { Marks } from "@/features/marks";

type PreviewOptions = { initialCenter: LngLat; marks: () => Marks };

type PreviewModule = typeof import("@/features/globe/mount-preview-globe");

let previewModulePromise: Promise<PreviewModule | null> | null = null;

function loadPreviewModule() {
  previewModulePromise ??= import("@/features/globe/mount-preview-globe").catch(
    (cause: unknown) => {
      console.error("The globe could not load.", cause);
      previewModulePromise = null;

      return null;
    },
  );

  return previewModulePromise;
}

export async function loadPreviewGlobe(container: HTMLElement, options: PreviewOptions) {
  const preview = await loadPreviewModule();

  if (!preview) return null;

  return preview.mountPreviewGlobe(container, {
    initialCenter: options.initialCenter,
    marks: options.marks(),
  });
}
