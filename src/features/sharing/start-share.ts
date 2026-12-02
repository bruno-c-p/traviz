import { loadPreviewGlobe } from "@/features/globe/core";
import { decodeShareMarks } from "@/features/sharing/share-wire";

function readCenter(text: string): [longitude: number, latitude: number] {
  const [longitude = 0, latitude = 0] = text.split(",").map(Number);

  return [Number.isFinite(longitude) ? longitude : 0, Number.isFinite(latitude) ? latitude : 0];
}

export function startShare() {
  const container = document.querySelector<HTMLElement>("[data-globe]");

  if (!container) return;

  const marks = decodeShareMarks(container.dataset.marks ?? "");

  loadPreviewGlobe(container, {
    initialCenter: readCenter(container.dataset.center ?? ""),
    marks: () => marks,
  }).catch((cause: unknown) => {
    console.error("The shared globe could not start.", cause);
  });
}
