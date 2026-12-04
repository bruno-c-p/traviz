import {
  changeScope,
  INITIAL_MARKS_SYNC_STATE,
  lastSavedChangeId,
  reduceMarksSync,
  type MarkChange,
  type MarkChangeResult,
  type MarksSnapshot,
  type MarksSyncEvent,
  type MarksSyncState,
  type PendingChange,
  type SyncProblem,
} from "@/features/marks/marks-sync";

export type MarksTransport = {
  readonly applyMarkChange: (
    expectedOwnerId: string,
    change: MarkChange,
  ) => Promise<MarkChangeResult>;
  readonly readMarks: (expectedOwnerId: string) => Promise<MarksSnapshot>;
};

export type MarksDeadline = (onExpired: () => void) => void;

export type MarksOwner = {
  readonly getState: () => MarksSyncState;
  readonly startSession: (ownerId: string) => void;
  readonly endSession: () => void;
  readonly receiveSnapshot: (snapshot: MarksSnapshot) => void;
  readonly requestChange: (change: MarkChange) => void;
  readonly dismissProblem: (scope: string) => void;
  readonly subscribe: (listener: () => void) => () => void;
};

const UNAVAILABLE: MarkChangeResult = { ok: false, reason: "unavailable" };

export function createMarksOwner(
  transport: MarksTransport,
  startDeadline: MarksDeadline,
): MarksOwner {
  let state = INITIAL_MARKS_SYNC_STATE;
  let requestInFlight = false;
  let session = 0;
  let nextSnapshotRead = 1;
  let newestSnapshotRead = 0;
  let newestFailedRead = 0;
  let serverSnapshotRead = 0;
  let readInFlight = false;
  let queuedSnapshotRead: string | null = null;
  const listeners = new Set<() => void>();

  const dispatch = (event: MarksSyncEvent) => {
    const previous = state;
    state = reduceMarksSync(state, event);

    if (state === previous) return;

    listeners.forEach((listener) => listener());
  };

  const beginSession = () => {
    session += 1;
    nextSnapshotRead = 1;
    newestSnapshotRead = 0;
    newestFailedRead = 0;
    readInFlight = false;
    queuedSnapshotRead = null;
  };

  const takeSnapshotRead = () => {
    const read = nextSnapshotRead;
    nextSnapshotRead += 1;

    return read;
  };

  const acceptSnapshot = (snapshot: MarksSnapshot, read: number, savedThrough: number) => {
    if (read < newestSnapshotRead) return;

    if (snapshot.ok) newestSnapshotRead = read;
    else newestFailedRead = Math.max(newestFailedRead, read);

    handle({ type: "snapshot-received", snapshot, savedThrough });

    if (snapshot.ok && read < newestFailedRead) {
      handle({ type: "snapshot-received", snapshot: { ok: false, ownerId: snapshot.ownerId } });
    }
  };

  const startSnapshotRead = (ownerId: string) => {
    const readSession = session;
    const read = takeSnapshotRead();
    const savedThrough = lastSavedChangeId(state);

    const finish = (snapshot: MarksSnapshot) => {
      if (readSession !== session) return;

      acceptSnapshot(snapshot, read, savedThrough);

      const next = queuedSnapshotRead;
      queuedSnapshotRead = null;
      readInFlight = false;

      if (next !== null) readFreshSnapshot(next);
    };

    readInFlight = true;

    try {
      transport.readMarks(ownerId).then(finish, () => finish({ ok: false, ownerId }));
    } catch {
      readInFlight = false;
      acceptSnapshot({ ok: false, ownerId }, read, savedThrough);
    }
  };

  const readFreshSnapshot = (ownerId: string) => {
    if (readInFlight) {
      queuedSnapshotRead = ownerId;

      return;
    }

    startSnapshotRead(ownerId);
  };

  const settleLateReply = (
    ownerId: string,
    sentSession: number,
    sent: PendingChange,
    result: MarkChangeResult,
    deadlineProblem: SyncProblem,
  ) => {
    if (sentSession !== session) return;

    if (result.ok) {
      handle({
        type: "late-change-confirmed",
        id: sent.id,
        change: sent.change,
        problem: deadlineProblem,
      });
    }

    readFreshSnapshot(ownerId);
  };

  const applyMarkChange = (ownerId: string, change: MarkChange): Promise<MarkChangeResult> => {
    try {
      return transport.applyMarkChange(ownerId, change).catch(() => UNAVAILABLE);
    } catch {
      return Promise.resolve(UNAVAILABLE);
    }
  };

  const sendOldestUnsaved = () => {
    const { ownerId } = state;
    const entry = state.pending.find((candidate) => candidate.phase !== "saved");

    if (requestInFlight || ownerId === null || entry === undefined) return;

    requestInFlight = true;
    dispatch({ type: "change-sent", id: entry.id });

    const sentSession = session;
    let deadlineProblem: SyncProblem | undefined;

    const settle = (result: MarkChangeResult) =>
      handle({ type: "change-settled", id: entry.id, result });

    startDeadline(() => {
      settle(UNAVAILABLE);
      deadlineProblem = state.problems.find(
        (problem) => problem.scope === changeScope(entry.change),
      );
    });

    void applyMarkChange(ownerId, entry.change).then((result) => {
      requestInFlight = false;
      settle(result);

      if (deadlineProblem !== undefined) {
        settleLateReply(ownerId, sentSession, entry, result, deadlineProblem);
      } else if (!result.ok && result.reason === "unavailable" && sentSession === session) {
        readFreshSnapshot(ownerId);
      }
    });
  };

  const handle = (event: MarksSyncEvent) => {
    dispatch(event);
    sendOldestUnsaved();
  };

  return {
    getState: () => state,
    startSession: (ownerId) => {
      if (state.ownerId !== ownerId) beginSession();

      serverSnapshotRead = takeSnapshotRead();
      handle({ type: "session-started", ownerId });
    },
    endSession: () => {
      beginSession();
      handle({ type: "session-ended" });
    },
    receiveSnapshot: (snapshot) => {
      acceptSnapshot(snapshot, serverSnapshotRead, 0);
    },
    requestChange: (change) => handle({ type: "change-requested", change }),
    dismissProblem: (scope) => handle({ type: "problem-dismissed", scope }),
    subscribe: (listener) => {
      listeners.add(listener);

      return () => {
        listeners.delete(listener);
      };
    },
  };
}
