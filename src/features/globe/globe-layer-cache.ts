export type DeviceRect = { x: number; y: number; width: number; height: number };

export type LayerCache = {
  key: string | null;
  canvas: HTMLCanvasElement | null;
  isPainted: boolean;
};

export function createLayerCache(): LayerCache {
  return { key: null, canvas: null, isPainted: false };
}

export function deviceBounds(
  [centerX, centerY]: [number, number],
  radius: number,
  pixelRatio: number,
  { width, height }: { width: number; height: number },
): DeviceRect {
  const left = Math.max(Math.floor((centerX - radius) * pixelRatio), 0);
  const top = Math.max(Math.floor((centerY - radius) * pixelRatio), 0);
  const right = Math.min(Math.ceil((centerX + radius) * pixelRatio), width);
  const bottom = Math.min(Math.ceil((centerY + radius) * pixelRatio), height);

  return { x: left, y: top, width: Math.max(right - left, 0), height: Math.max(bottom - top, 0) };
}

function paintedLayer(
  target: CanvasRenderingContext2D,
  cache: LayerCache,
  region: DeviceRect,
  paint: (context: CanvasRenderingContext2D) => void,
): HTMLCanvasElement | null {
  const canvas = cache.canvas ?? document.createElement("canvas");
  const layerContext = canvas.getContext("2d");

  if (layerContext === null) return null;

  canvas.width = region.width;
  canvas.height = region.height;
  layerContext.setTransform(
    new DOMMatrix([1, 0, 0, 1, -region.x, -region.y]).multiply(target.getTransform()),
  );
  paint(layerContext);
  cache.canvas = canvas;
  cache.isPainted = true;

  return canvas;
}

export function paintThroughCache(
  target: CanvasRenderingContext2D,
  cache: LayerCache,
  key: string,
  region: DeviceRect,
  paint: (context: CanvasRenderingContext2D) => void,
) {
  if (cache.key !== key) {
    cache.key = key;
    cache.isPainted = false;
    paint(target);

    return;
  }

  if (region.width === 0 || region.height === 0) return;

  const layer = cache.isPainted ? cache.canvas : paintedLayer(target, cache, region, paint);

  if (layer === null) {
    paint(target);

    return;
  }

  target.save();
  target.setTransform(1, 0, 0, 1, 0, 0);
  target.drawImage(layer, region.x, region.y);
  target.restore();
}
