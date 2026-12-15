import { expect, test } from "bun:test";
import { createMarksTransport, createPostWithFetch } from "@/features/marks/marks-transport";
import { applyMarkChangePath, readMarksPath } from "@/paths";

function recordingPost(reply: string) {
  const posts: [string, string][] = [];

  const post = (path: string, body: string) => {
    posts.push([path, body]);

    return Promise.resolve(reply);
  };

  const transport = createMarksTransport(post, post);

  return { transport, posts };
}

test("a change is posted to the apply route with its owner, and the reply is decoded", async () => {
  const { transport, posts } = recordingPost("other-account");

  const result = await transport.applyMarkChange("user_a", {
    kind: "set",
    code: "ZMB",
    state: "want",
  });

  expect(posts).toEqual([[applyMarkChangePath(), "owner=user_a&kind=set&code=ZMB&state=want"]]);
  expect(result).toEqual({ ok: false, reason: "other-account" });
});

test("a read is posted to the read route and decodes the snapshot", async () => {
  const { transport, posts } = recordingPost("owner=user_a&status=ok&ZMB=want");

  expect(await transport.readMarks("user_a")).toEqual({
    ok: true,
    ownerId: "user_a",
    marks: { ZMB: "want" },
  });
  expect(posts).toEqual([[readMarksPath(), "owner=user_a"]]);
});

test("a reply that is no snapshot reads as a failed snapshot for the expected owner", async () => {
  const { transport } = recordingPost("<html>Bad gateway</html>");

  expect(await transport.readMarks("user_a")).toEqual({ ok: false, ownerId: "user_a" });
});

function hangingSend(sentSignals: AbortSignal[]) {
  return (_path: string, init: RequestInit) =>
    new Promise<Response>((_resolve, reject) => {
      const { signal } = init;

      if (signal === null || signal === undefined) return;

      sentSignals.push(signal);
      signal.addEventListener("abort", () => reject(signal.reason));
    });
}

test("a request that never answers is aborted after the timeout and rejects", async () => {
  const signals: AbortSignal[] = [];
  const post = createPostWithFetch(hangingSend(signals), 10);

  const outcome = await post(applyMarkChangePath(), "owner=user_a").then(
    () => "answered",
    (cause: unknown) => (cause instanceof DOMException ? cause.name : "other"),
  );

  expect(outcome).toBe("TimeoutError");
  expect(signals.map((signal) => signal.aborted)).toEqual([true]);
});

test("a request that answers in time is not aborted", async () => {
  const post = createPostWithFetch(() => Promise.resolve(new Response("ok")), 1000);

  expect(await post(applyMarkChangePath(), "owner=user_a")).toBe("ok");
});

test("a change goes through the change post and a read through the read post", async () => {
  const used: string[] = [];

  const transport = createMarksTransport(
    () => {
      used.push("change");

      return Promise.resolve("saved");
    },
    () => {
      used.push("read");

      return Promise.resolve("");
    },
  );

  await transport.applyMarkChange("user_a", { kind: "clear", code: "FRA" });
  await transport.readMarks("user_a");

  expect(used).toEqual(["change", "read"]);
});
