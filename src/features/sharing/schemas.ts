import "server-only";
import { z } from "zod";
import { COUNTRIES_BY_CODE } from "@/features/countries";
import { COUNTRY_STATES } from "@/features/marks/core";

export const SHARE_ID_BYTES = 16;

export const shareIdSchema = z.string().regex(/^[A-Za-z0-9_-]{22}$/);

export const shareRequestSchema = z.object({ owner: z.string().min(1) });

export const sharedMarkSchema = z.object({
  code: z.string().refine((code) => COUNTRIES_BY_CODE.has(code)),
  state: z.literal(COUNTRY_STATES),
});

export const shareRowSchema = z.object({
  id: shareIdSchema,
  marks: z.string(),
  created_at: z.string(),
});
