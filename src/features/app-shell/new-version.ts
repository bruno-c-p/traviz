export const VERSION_CHECK_EVERY_MS = 10 * 60_000;
export const VERSION_CHECK_MIN_GAP_MS = 60_000;

const VERSION_PATTERN = /^[\w.-]{1,64}$/;

export function parseAppVersion(text: string): string | null {
  const version = text.trim();

  return VERSION_PATTERN.test(version) ? version : null;
}

type NewVersionDependencies = {
  readonly currentVersion: string;
  readonly fetchLatestVersion: () => Promise<string | null>;
  readonly now: () => number;
  readonly isVisible: () => boolean;
  readonly isOnline: () => boolean;
  readonly onVisibilityChange: (listener: () => void) => () => void;
  readonly every: (milliseconds: number, listener: () => void) => () => void;
  readonly onNewVersion: () => void;
};

export function watchForNewVersion({
  currentVersion,
  fetchLatestVersion,
  now,
  isVisible,
  isOnline,
  onVisibilityChange,
  every,
  onNewVersion,
}: NewVersionDependencies) {
  let lastCheckAt: number | null = null;
  let isStopped = false;
  const stopListening: (() => void)[] = [];

  const stop = () => {
    isStopped = true;

    for (const stopOne of stopListening.splice(0)) stopOne();
  };

  const isCheckGapOver = () => {
    if (lastCheckAt === null) return true;

    const sinceLastCheckMs = now() - lastCheckAt;
    const hasClockGoneBack = sinceLastCheckMs < 0;

    return hasClockGoneBack || sinceLastCheckMs >= VERSION_CHECK_MIN_GAP_MS;
  };

  const isDue = () => !isStopped && isVisible() && isOnline() && isCheckGapOver();

  const check = async () => {
    if (!isDue()) return;

    lastCheckAt = now();

    const latestVersion = await fetchLatestVersion().catch(() => null);

    if (isStopped || latestVersion === null || latestVersion === currentVersion) return;

    stop();
    onNewVersion();
  };

  const checkInBackground = () => {
    void check();
  };

  stopListening.push(
    onVisibilityChange(checkInBackground),
    every(VERSION_CHECK_EVERY_MS, checkInBackground),
  );
  checkInBackground();

  return stop;
}
