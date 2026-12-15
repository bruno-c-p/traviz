const SPIN_DEGREES_PER_SECOND = 1.5;
const MAX_SPIN_FRAME_MS = 100;
const SPIN_STEP_MS = 50;

export type SpinnableMap = {
  getCenter: () => { lng: number; lat: number };
  jumpTo: (options: { center: [number, number] }) => void;
  onUserInteraction: (listener: () => void) => void;
};

export type FrameScheduler = Pick<Window, "requestAnimationFrame" | "cancelAnimationFrame">;

type GlobeSpinOptions = {
  startsStopped: boolean;
  frames: FrameScheduler;
};

export function createGlobeSpin(map: SpinnableMap, { startsStopped, frames }: GlobeSpinOptions) {
  let spinFrameId: number | null = null;
  let lastFrameTime: number | null = null;
  let unspunMs = 0;
  let stopped = startsStopped;

  function spinFrame(now: number) {
    spinFrameId = frames.requestAnimationFrame(spinFrame);

    if (lastFrameTime !== null) unspunMs += Math.min(now - lastFrameTime, MAX_SPIN_FRAME_MS);

    lastFrameTime = now;

    if (unspunMs < SPIN_STEP_MS) return;

    const { lng, lat } = map.getCenter();
    const spunDegrees = (SPIN_DEGREES_PER_SECOND * unspunMs) / 1000;

    unspunMs = 0;
    map.jumpTo({ center: [lng - spunDegrees, lat] });
  }

  function start() {
    if (stopped || spinFrameId !== null) return;

    spinFrameId = frames.requestAnimationFrame(spinFrame);
  }

  function pause() {
    if (spinFrameId !== null) frames.cancelAnimationFrame(spinFrameId);

    spinFrameId = null;
    lastFrameTime = null;
    unspunMs = 0;
  }

  function stop() {
    if (stopped) return;
    stopped = true;
    pause();
  }

  function allowSpin() {
    stopped = false;
  }

  function stopOnUserInteraction() {
    map.onUserInteraction(stop);
  }

  return { start, stop, pause, allowSpin, stopOnUserInteraction, isStopped: () => stopped };
}
