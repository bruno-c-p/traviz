import { expect, test } from "bun:test";
import {
  VERSION_CHECK_EVERY_MS,
  VERSION_CHECK_MIN_GAP_MS,
  parseAppVersion,
  watchForNewVersion,
} from "@/features/app-shell/new-version";

function createApp({ latest = "v1", startsVisible = true } = {}) {
  const visibilityListeners = new Set<() => void>();
  const timers = new Set<{ every: number; listener: () => void }>();
  let time = 0;
  let visible = startsVisible;
  let online = true;
  let latestVersion: string | null | Error = latest;
  let fetches = 0;
  let newVersions = 0;

  const stop = watchForNewVersion({
    currentVersion: "v1",
    fetchLatestVersion: () => {
      fetches += 1;

      return latestVersion instanceof Error
        ? Promise.reject(latestVersion)
        : Promise.resolve(latestVersion);
    },
    now: () => time,
    isVisible: () => visible,
    isOnline: () => online,
    onVisibilityChange: (listener) => {
      visibilityListeners.add(listener);

      return () => {
        visibilityListeners.delete(listener);
      };
    },
    every: (milliseconds, listener) => {
      const timer = { every: milliseconds, listener };

      timers.add(timer);

      return () => {
        timers.delete(timer);
      };
    },
    onNewVersion: () => {
      newVersions += 1;
    },
  });

  const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

  return {
    stop,
    settle,
    deploy: (version: string | null | Error) => {
      latestVersion = version;
    },
    wait: (milliseconds: number) => {
      time += milliseconds;
    },
    setVisible: (isShown: boolean) => {
      visible = isShown;

      for (const listener of visibilityListeners) listener();
    },
    tick: () => {
      for (const timer of timers) {
        time += timer.every;
        timer.listener();
      }
    },
    goOffline: () => {
      online = false;
    },
    listenerCount: () => visibilityListeners.size + timers.size,
    fetches: () => fetches,
    newVersions: () => newVersions,
  };
}

test("tells the app about a version that was deployed before the page loaded", async () => {
  const app = createApp({ latest: "v2" });

  await app.settle();

  expect(app.newVersions()).toBe(1);
});

test("stays quiet while the server runs the same version", async () => {
  const app = createApp();

  await app.settle();
  app.tick();
  await app.settle();

  expect(app.fetches()).toBe(2);
  expect(app.newVersions()).toBe(0);
});

test("finds a new deploy when the installed app comes back to the front", async () => {
  const app = createApp();

  await app.settle();
  app.setVisible(false);
  app.deploy("v2");
  app.wait(VERSION_CHECK_MIN_GAP_MS);
  app.setVisible(true);
  await app.settle();

  expect(app.newVersions()).toBe(1);
});

test("finds a new deploy while the app stays open, on the regular check", async () => {
  const app = createApp();

  await app.settle();
  app.deploy("v2");
  app.tick();
  await app.settle();

  expect(VERSION_CHECK_EVERY_MS).toBeGreaterThanOrEqual(VERSION_CHECK_MIN_GAP_MS);
  expect(app.newVersions()).toBe(1);
});

test("keeps checking after the device clock is set back", async () => {
  const app = createApp();

  await app.settle();
  app.wait(-60 * 60_000);
  app.deploy("v2");
  app.tick();
  await app.settle();

  expect(app.fetches()).toBe(2);
  expect(app.newVersions()).toBe(1);
});

test("asks the server at most once a minute when the app flips back and forth", async () => {
  const app = createApp();

  await app.settle();
  app.setVisible(false);
  app.wait(VERSION_CHECK_MIN_GAP_MS - 1);
  app.setVisible(true);
  await app.settle();

  expect(app.fetches()).toBe(1);
});

test("does not ask while the app is hidden or offline", async () => {
  const hidden = createApp({ startsVisible: false });

  hidden.tick();
  await hidden.settle();

  expect(hidden.fetches()).toBe(0);

  const offline = createApp();

  await offline.settle();
  offline.goOffline();
  offline.tick();
  await offline.settle();

  expect(offline.fetches()).toBe(1);
});

test("ignores an answer it cannot read or a request that fails", async () => {
  const app = createApp({ latest: "v1" });

  await app.settle();
  app.deploy(null);
  app.tick();
  await app.settle();
  app.deploy(new Error("offline"));
  app.tick();
  await app.settle();

  expect(app.newVersions()).toBe(0);
});

test("reports a new version once and then stops watching", async () => {
  const app = createApp({ latest: "v2" });

  await app.settle();
  app.tick();
  await app.settle();

  expect(app.newVersions()).toBe(1);
  expect(app.listenerCount()).toBe(0);
});

test("stops watching when it is stopped", async () => {
  const app = createApp();

  await app.settle();
  app.stop();
  app.deploy("v2");
  app.tick();
  await app.settle();

  expect(app.newVersions()).toBe(0);
  expect(app.listenerCount()).toBe(0);
});

test("reads a version id and rejects anything else, such as a sign-in page", () => {
  expect(parseAppVersion("3f2a9c1\n")).toBe("3f2a9c1");
  expect(parseAppVersion("<!doctype html><html>")).toBeNull();
  expect(parseAppVersion("")).toBeNull();
});
