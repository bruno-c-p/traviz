import type { GlobeStores } from "@/features/globe/globe-stores";
import type { mountPreviewGlobe } from "@/features/globe/mount-preview-globe";

export type RunningGlobe = {
  readonly pause: () => void;
  readonly resume: () => void;
  readonly zoomIn: () => void;
  readonly zoomOut: () => void;
};

export type GlobeEngine = {
  readonly start: (container: HTMLElement, stores: GlobeStores) => Promise<RunningGlobe>;
  readonly preview: typeof mountPreviewGlobe;
};

type GlobeEngineRegistry = { travizGlobeEngine?: GlobeEngine };

export const GLOBE_ENGINE_EVENT = "traviz:globe-engine";

declare global {
  interface Window extends GlobeEngineRegistry {}
}
