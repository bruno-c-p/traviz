import { COUNTRY_STATES } from "@/features/marks/core";
import type { Marks } from "@/features/marks/core";

export type ShareFailure = "signed-out" | "other-account" | "rejected" | "unavailable";

export type ShareCreateResult =
  | { readonly ok: true; readonly shareId: string }
  | { readonly ok: false; readonly reason: ShareFailure };

const OWNER_FIELD = "owner";
const STATUS_FIELD = "status";
const SHARE_ID_FIELD = "id";
const CREATED_STATUS = "ok";

const FAILURES: readonly ShareFailure[] = [
  "signed-out",
  "other-account",
  "rejected",
  "unavailable",
];

export function encodeShareRequest(ownerId: string): string {
  return new URLSearchParams({ [OWNER_FIELD]: ownerId }).toString();
}

export function encodeShareCreateResult(result: ShareCreateResult): string {
  return new URLSearchParams(
    result.ok
      ? { [STATUS_FIELD]: CREATED_STATUS, [SHARE_ID_FIELD]: result.shareId }
      : { [STATUS_FIELD]: result.reason },
  ).toString();
}

export function decodeShareCreateResult(text: string): ShareCreateResult {
  const fields = new URLSearchParams(text);
  const status = fields.get(STATUS_FIELD);
  const shareId = fields.get(SHARE_ID_FIELD);

  if (status === CREATED_STATUS && shareId !== null && shareId !== "") return { ok: true, shareId };

  return { ok: false, reason: FAILURES.find((failure) => failure === status) ?? "unavailable" };
}

export function encodeShareMarks(marks: Marks): string {
  return new URLSearchParams(Object.entries(marks)).toString();
}

export function decodeShareMarks(text: string): Marks {
  const marks: Marks = {};

  for (const [code, mark] of new URLSearchParams(text)) {
    const state = COUNTRY_STATES.find((countryState) => countryState === mark);

    if (state !== undefined) marks[code] = state;
  }

  return marks;
}
