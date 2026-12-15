import "server-only";
import { z } from "zod";

export type ActionFailure = "signed-out" | "other-account" | "rejected" | "unavailable";

export type ActionAnswer = { readonly body: string; readonly failure: ActionFailure | null };

export type OwnedAction<Input extends { readonly owner: string }> = {
  readonly input: z.ZodType<Input>;
  readonly run: (userId: string, input: Input) => Promise<ActionAnswer>;
  readonly refusal: (failure: ActionFailure, requestedOwner: string | null) => string;
};

export const ownerRequestSchema = z.object({ owner: z.string().min(1) });

export const TEXT_HEADERS = {
  "content-type": "text/plain; charset=utf-8",
  "cache-control": "no-store",
} as const;

const FAILURE_STATUS: Record<ActionFailure, number> = {
  "signed-out": 401,
  "other-account": 409,
  rejected: 400,
  unavailable: 503,
};

const CROSS_ORIGIN_STATUS = 403;

export function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  const fetchSite = request.headers.get("sec-fetch-site");

  if (origin === null || host === null || !URL.canParse(origin)) return false;

  return new URL(origin).host === host && (fetchSite === null || fetchSite === "same-origin");
}

function textResponse(body: string, status: number): Response {
  return new Response(body, { status, headers: TEXT_HEADERS });
}

function answerToResponse(answer: ActionAnswer): Response {
  return textResponse(answer.body, answer.failure === null ? 200 : FAILURE_STATUS[answer.failure]);
}

export async function answerOwnedAction<Input extends { readonly owner: string }>(
  request: Request,
  userId: string | null,
  action: OwnedAction<Input>,
): Promise<Response> {
  if (!isSameOrigin(request))
    return textResponse(action.refusal("rejected", null), CROSS_ORIGIN_STATUS);

  const fields = Object.fromEntries(new URLSearchParams(await request.text()));
  const requestedOwner = fields.owner === undefined || fields.owner === "" ? null : fields.owner;

  const refuse = (failure: ActionFailure) =>
    answerToResponse({ body: action.refusal(failure, requestedOwner), failure });

  if (userId === null) return refuse("signed-out");

  const input = action.input.safeParse(fields);

  if (!input.success) return refuse("rejected");

  if (input.data.owner !== userId) return refuse("other-account");

  return answerToResponse(await action.run(userId, input.data));
}
