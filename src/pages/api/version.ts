import type { APIRoute } from "astro";
import { handleAppVersion } from "@/features/app-shell/server";

export const POST: APIRoute = ({ request }) => handleAppVersion(request);
