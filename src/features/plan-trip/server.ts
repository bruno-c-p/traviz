import "server-only";
import { z } from "zod";
import { planTripUrl } from "@/features/plan-trip/plan-trip";
import { env } from "@/shared/server/env";

const planTripQuerySchema = z.object({ country: z.string().regex(/^[A-Z]{3}$/) });

export function answerPlanTrip(url: URL, rotaUrl: string | undefined): Response {
  const query = planTripQuerySchema.safeParse(Object.fromEntries(url.searchParams));

  const tripUrl =
    query.success && rotaUrl !== undefined ? planTripUrl(rotaUrl, query.data.country) : null;

  if (tripUrl === null) return new Response(null, { status: 404 });

  return new Response(null, { status: 302, headers: { location: tripUrl } });
}

export function planTripResponse(url: URL): Response {
  return answerPlanTrip(url, env.ROTA_URL);
}
