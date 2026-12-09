import type { MarksTransport } from "@/features/marks/marks-owner";
import {
  decodeMarkChangeResult,
  decodeMarksSnapshot,
  encodeMarkChangeRequest,
  encodeOwner,
} from "@/features/marks/marks-wire";
import { applyMarkChangePath, readMarksPath } from "@/paths";

export type PostText = (path: string, body: string) => Promise<string>;

export function createMarksTransport(postText: PostText): MarksTransport {
  return {
    applyMarkChange: async (expectedOwnerId, change) =>
      decodeMarkChangeResult(
        await postText(applyMarkChangePath(), encodeMarkChangeRequest({ expectedOwnerId, change })),
      ),
    readMarks: async (expectedOwnerId) =>
      decodeMarksSnapshot(await postText(readMarksPath(), encodeOwner(expectedOwnerId))) ?? {
        ok: false,
        ownerId: expectedOwnerId,
      },
  };
}

const REQUEST_TIMEOUT_MS = 20_000;

type SendRequest = (path: string, init: RequestInit) => Promise<Response>;

export function createPostWithFetch(send: SendRequest, timeoutMs: number): PostText {
  return async (path, body) => {
    const response = await send(path, {
      method: "POST",
      body: new URLSearchParams(body),
      credentials: "same-origin",
      keepalive: true,
      signal: AbortSignal.timeout(timeoutMs),
    });

    return response.text();
  };
}

export const postWithFetch: PostText = createPostWithFetch(
  (path, init) => fetch(path, init),
  REQUEST_TIMEOUT_MS,
);
